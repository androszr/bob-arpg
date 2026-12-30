// Whether the speed checks really stay in the background, asked of macOS itself.
// By hand, not a gate; a few minutes, and no window opens.
//
//   node tools/check-background.mjs
//
// Runs the four speed checks one after the other, without the word for the
// screen, and every quarter of a second asks macOS (lsappinfo) what kind of
// program each of their Chromes is and which program is in front. Only Chromes
// whose profile is under this tree's build/ are looked at. The first one that is
// not in the background stops the run that was started here, and no other run
// is begun. Then the loop of the on-screen run is tried once inside a hidden
// Chrome, so that it is not left untried until somebody asks for the screen; it
// gives no rate.
//
// Exit 0 or 1.
import { execFileSync, spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { inBackground } from './check-rules.mjs';
import { startChrome, unlessGone } from './chrome.mjs';
import { address, serve } from './serve.mjs';
import { pageLoop } from './smooth.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const PROFILES = fileURLToPath(new URL('../build/chrome-profile-', import.meta.url));
const EVERY_MS = 250;
const RUNS = [
  ['tools/check-feel.mjs', 'smooth'],
  ['tools/check-dungeon.mjs', 'smooth'],
  ['tools/check-loot.mjs', 'smooth'],
  ['tools/measure.mjs', '--bodies', '300'],
];
const LOOP = 'the on-screen loop, hidden';

const read = (command, args) => execFileSync(command, args, { encoding: 'utf8' }).trim();

// The Chromes of this tree's checks, not their helper programs.
const ours = () => read('/bin/ps', ['-axww', '-o', 'pid=,command=']).split('\n')
  .filter((line) => line.includes(`--user-data-dir=${PROFILES}`) && line.includes('--use-mock-keychain') && line.includes('--password-store=basic')
    && !line.includes(' --type='))
  .map((line) => Number.parseInt(line, 10));

// What lsappinfo says of one program; empty when it does not list it.
const said = (asn) => (asn ? read('/usr/bin/lsappinfo', ['info', '-only', 'pid,ApplicationType', asn]) : '');

function frontPid() {
  const pid = said(read('/usr/bin/lsappinfo', ['front'])).match(/"?pid"?\s*=\s*(\d+)/)?.[1];
  return pid === undefined ? null : Number(pid);
}

function typeOf(pid) {
  const text = said(read('/usr/bin/lsappinfo', ['find', `pid=${pid}`]));
  if (!text) return null;
  return text.match(/(?:type|"LSApplicationType")\s*=\s*"(\w+)"/)?.[1] ?? 'unknown';
}

const samples = [];
let wrong = false;
// Looks at every Chrome of ours once; false when one is not in the background.
function look(run) {
  const pids = ours();
  if (!pids.length) return true;
  const front = frontPid();
  // Without the program in front a sample proves nothing, so none is kept.
  if (front === null) return true;
  const seen = pids.map((pid) => ({ run, pid, type: typeOf(pid), front: pid === front }));
  samples.push(...seen);
  const verdict = inBackground(seen, [run]);
  if (!verdict.ok) {
    wrong = true;
    console.log(`FAIL ${verdict.faults.join('; ')}`);
  }
  return verdict.ok;
}

// Looks every quarter second until `stop` is called; `bad` is told once.
function watch(run, bad) {
  const timer = setInterval(() => {
    let fine = false;
    try {
      fine = look(run);
    } catch (error) {
      wrong = true;
      console.log(`FAIL macOS could not be asked: ${error.message}`);
    }
    if (!fine) {
      clearInterval(timer);
      bad();
    }
  }, EVERY_MS);
  return () => clearInterval(timer);
}

// One check as a program of its own, in a process group of its own, so that
// stopping it stops what it started and nothing else.
let running = null;
const stopRunning = () => {
  try {
    if (running) process.kill(-running.pid, 'SIGTERM');
  } catch (error) {
    if (error.code !== 'ESRCH') throw error;
  }
};
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
  process.once(signal, () => {
    stopRunning();
    process.exit(130);
  });
}

async function program(args) {
  const run = args.join(' ');
  console.log(`\n--- node ${run}`);
  running = spawn(process.execPath, args, { cwd: ROOT, stdio: 'inherit', detached: true });
  const stop = watch(run, stopRunning);
  const status = await new Promise((done) => {
    running.once('exit', (code) => done(code));
    running.once('error', () => done(null));
  });
  stop();
  running = null;
  if (status !== 0) console.log(`FAIL node ${run}: exit ${status}`);
  return status === 0;
}

// The on-screen form of the loop, for a moment, hidden: it must come back with
// its figures and no page error.
async function loop() {
  console.log(`\n--- ${LOOP}`);
  const server = await serve(`${ROOT}build/web`);
  let chrome;
  let stop = () => {};
  try {
    chrome = await startChrome({ args: ['--window-size=1600,1100'] });
    stop = watch(LOOP, () => { chrome.close(); });
    await chrome.goto(`${address(server)}?measure=1`);
    await unlessGone(chrome.run('window.ready'), chrome.gone);
    await chrome.run('(window.game.stop(), window.game.setSize(1600, 1000), window.game.draw(performance.now()))');
    const got = await chrome.run(pageLoop({ dashes: true, onScreen: true, warmMs: 500, countMs: 1500 }));
    const filled = !got.stopped && got.pictures > 0 && got.canvas
      && ['fps', 'gap99', 'within', 'inLow', 'findsLow', 'inMean', 'ours', 'browser']
        .every((key) => Number.isFinite(got[key]));
    const ok = Boolean(filled) && chrome.errors.length === 0;
    console.log(`${ok ? 'ok  ' : 'FAIL'} on-screen loop: ${ok ? 'came back with its figures, no page error'
      : `${JSON.stringify(got)} ${chrome.errors.join(' | ')}`}`);
    return ok;
  } finally {
    stop();
    await chrome?.close();
    server.close();
  }
}

let passed = true;
const tried = [];
for (const args of RUNS) {
  tried.push(args.join(' '));
  passed = await program(args) && passed;
  if (wrong) break;
}
if (!wrong) {
  tried.push(LOOP);
  passed = await loop() && passed;
}

const verdict = inBackground(samples, tried);
const listed = samples.filter((s) => s.type === 'BackgroundOnly').length;
console.log(`\n${verdict.ok ? 'ok  ' : 'FAIL'} background: ${samples.length} looks at our Chromes, `
  + `${listed} listed as a background program${verdict.ok ? ', none in front' : `; ${[...new Set(verdict.faults)].join('; ')}`}`);
process.exitCode = passed && verdict.ok && !wrong ? 0 : 1;
