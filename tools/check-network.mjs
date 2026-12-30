// Whether the checks' Chrome reaches anything but this Mac, asked of Chrome's own
// record of its connections. By hand, not a gate; under a minute, no window.
//
//   node tools/check-network.mjs
//
// Builds, serves build/web and starts two Chromes, each with its connection log
// on. The first asks for an address that is nobody's, which must be refused
// before anything is sent, then plays the game with a button held and opens the
// totals page. The second opens the game and then that address as a page, which
// fails, and waits: Chrome asks outside DNS servers why a page failed unless its
// profile says not to. Each log is judged (tools/check-rules.mjs) and removed. A
// log can hold whole web addresses, so only hosts and ports are printed.
//
// Exit 0 or 1.
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { onlyThisMac } from './check-rules.mjs';
import { startChrome, unlessGone } from './chrome.mjs';
import { address, serve } from './serve.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
// Set aside for documents (RFC 5737): nobody's address.
const NOBODY = 'http://192.0.2.1/';
const PLAY_MS = 30000;
// How long a failed page is left, for Chrome to ask why.
const PROBE_MS = 12000;
const [WIDTH, HEIGHT] = [1280, 900];

const wait = (ms) => new Promise((done) => setTimeout(done, ms));

let failed = 0;
function report(name, ok, detail) {
  if (!ok) failed += 1;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}: ${detail}`);
}

// Fetched from the empty first page, never opened as a page: after a page that
// failed, Chrome asks outside DNS servers why, past the rule.
async function control(chrome) {
  let asked;
  let settle;
  const failure = new Promise((done) => { settle = done; });
  chrome.listen((method, params) => {
    if (method === 'Network.requestWillBeSent' && params.request.url === NOBODY) asked = params.requestId;
    if (method === 'Network.loadingFailed' && params.requestId === asked) settle(params.errorText);
    if (method === 'Network.loadingFinished' && params.requestId === asked) settle('it was answered');
  });
  await chrome.send('Network.enable');
  await chrome.run(`void fetch('${NOBODY}', { mode: 'no-cors' }).catch(() => {})`);
  let timer;
  const said = await Promise.race([
    failure,
    new Promise((done) => { timer = setTimeout(done, 10000, 'no answer in 10 s, so it was being reached for'); }),
  ]);
  clearTimeout(timer);
  report('control', said.includes('ERR_NAME_NOT_RESOLVED'), said);
  // Chrome also writes the refusal in its console, a moment later.
  await wait(500);
}

// A page that fails to load, in a Chrome that is then left alone and closed: the
// game in the same page hung after such a failure.
async function failedPage(chrome, base) {
  await chrome.goto(base);
  let timer;
  const said = await Promise.race([
    chrome.goto(NOBODY).then(() => 'it opened', (error) => error.message),
    new Promise((done) => { timer = setTimeout(done, 10000, 'no answer in 10 s, so it was being reached for'); }),
  ]);
  clearTimeout(timer);
  report('a page that fails', said.includes('ERR_NAME_NOT_RESOLVED'), said);
  await wait(PROBE_MS);
}

async function game(chrome, base) {
  await control(chrome);
  const before = chrome.errors.length;
  await play(chrome, base);
  const errors = chrome.errors.slice(before);
  report('no error in Chrome', errors.length === 0, errors.join(' | ') || 'none');
}

// Holds the button down at one side of the picture after another, so Bob runs.
async function play(chrome, base) {
  await chrome.goto(base);
  await unlessGone(chrome.run('window.ready'), chrome.gone);
  const state = () => chrome.run('window.game.state()');
  const before = await state();
  const mouse = (type, x, y) => chrome.send('Input.dispatchMouseEvent',
    { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1 });
  const spots = [[0.8, 0.5], [0.5, 0.8], [0.2, 0.5], [0.5, 0.2]]
    .map(([x, y]) => [Math.round(x * WIDTH), Math.round(y * (HEIGHT - 100))]);
  await mouse('mousePressed', ...spots[0]);
  const started = Date.now();
  for (let i = 1; Date.now() - started < PLAY_MS; i += 1) {
    await wait(2000);
    await mouse('mouseMoved', ...spots[i % spots.length]);
  }
  await mouse('mouseReleased', ...spots[0]);
  const after = await state();
  // The read-out of src/web/scene.blood: 1 is the tick, 2 and 3 where Bob is.
  report('the game was played', after[1] > before[1] && (after[2] !== before[2] || after[3] !== before[3]),
    `${after[1] - before[1]} ticks in ${PLAY_MS / 1000} s`);
  await chrome.goto(`${base}counts.html`);
  await wait(2000);
}

const built = spawnSync('bash', ['tools/build.sh'], { cwd: ROOT, stdio: 'inherit' });
if (built.status !== 0) process.exit(1);

mkdirSync(`${ROOT}build`, { recursive: true });
const folder = mkdtempSync(join(ROOT, 'build', 'connections-'));
const remove = () => rmSync(folder, { recursive: true, force: true });
// Also when the check is stopped from outside.
process.once('exit', remove);

// Drives one Chrome with its connection log on, then judges the log.
async function recorded(name, drive, base) {
  const record = join(folder, `${name}.json`);
  // The default capture mode, which leaves out cookies and sign-ins.
  const chrome = await startChrome({ args: [`--log-net-log=${record}`, `--window-size=${WIDTH},${HEIGHT}`] });
  try {
    await drive(chrome, base);
  } finally {
    await chrome.close();
  }
  // Chrome writes the end of the log as it closes; a cut one cannot be read.
  let log;
  try {
    log = JSON.parse(readFileSync(record, 'utf8'));
  } catch {
    report(`the recording, ${name}`, false, 'missing or cut off, so nothing was proved');
    return;
  }
  const { ok, faults, answered, tried } = onlyThisMac(log);
  console.log(`hosts answered, ${name}: ${answered.join(', ') || 'none'}`);
  console.log(`hosts tried, ${name}: ${tried.join(', ') || 'none'}`);
  report(`only this Mac, ${name}`, ok, ok ? 'no connection, DNS question or answer from anywhere else' : faults.join('; '));
}

let server;
try {
  server = await serve(`${ROOT}build/web`);
  const base = address(server);
  await recorded('game', game, base);
  await recorded('failed page', failedPage, base);
} catch (error) {
  report('the check', false, error.message.split('\n')[0]);
} finally {
  server?.close();
  remove();
}
process.exitCode = failed === 0 ? 0 : 1;
