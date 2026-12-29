// Drives the built game in Chrome. Builds first, serves build/web on 127.0.0.1,
// starts Chrome with a throwaway profile inside build/ (so the person's counts
// are never touched), and stops both, also on failure.
//
//   node tools/play_check.mjs <case>     exit 0 or 1, one line per check
//
// Cases: open, keep (stopping play with Control-C, or by closing its terminal,
// loses nothing that was stored). Steps 08 and 09 add more.
import { spawn, spawnSync } from 'node:child_process';
import { rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { startChrome, unlessGone } from './chrome.mjs';
import { address, serve } from './serve.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));

const wait = (ms) => new Promise((done) => setTimeout(done, ms));

// `promise`'s value, or what `late` gives after `ms`. The timer is cleared either
// way, so that a finished check does not wait for it.
async function within(promise, ms, late) {
  let timer;
  try {
    return await Promise.race([promise, new Promise((done) => { timer = setTimeout(done, ms); }).then(late)]);
  } finally {
    clearTimeout(timer);
  }
}

// What `tools/serve.mjs --open` does with its Chrome, in a process of its own:
// open the page with a kept profile, store a value and wait to be stopped.
const PLAYING = `
  const [chromeModule, url, profile, value] = process.argv.slice(1);
  const { startChrome } = await import(chromeModule);
  const chrome = await startChrome({ profile });
  await chrome.goto(url);
  await chrome.run('localStorage.setItem("arpg-blood.kept-check", ' + JSON.stringify(value) + ')');
  console.log('stored');
  await chrome.gone;
  await chrome.close();
`;

// Starts it in its own process group, stops the whole group with `signal` as a
// terminal would, and waits for it to end.
async function playAndStop(base, profile, value, signal) {
  const playing = spawn(process.execPath, ['--input-type=module', '-e', PLAYING,
    new URL('chrome.mjs', import.meta.url).href, base, profile, value],
  { detached: true, stdio: ['ignore', 'pipe', 'inherit'] });
  const ended = new Promise((done) => playing.once('exit', done));
  await within(Promise.race([
    new Promise((done) => playing.stdout.once('data', done)),
    ended.then(() => { throw new Error('the playing process ended early'); }),
  ]), 30000, () => { throw new Error('the playing process did not start'); }).catch((error) => {
    playing.kill('SIGTERM');
    throw error;
  });
  process.kill(-playing.pid, signal);
  const stopped = await within(ended.then(() => true), 20000, () => false);
  if (!stopped) process.kill(-playing.pid, 'SIGKILL');
  return stopped;
}

const cases = {
  async keep({ base, report }) {
    const profile = `${ROOT}build/kept-check-profile`;
    rmSync(profile, { recursive: true, force: true });
    try {
      for (const signal of ['SIGINT', 'SIGHUP']) {
        const stopped = await playAndStop(base, profile, signal, signal);
        const again = await startChrome({ profile });
        let got;
        try {
          await again.goto(base);
          got = await again.run("localStorage.getItem('arpg-blood.kept-check')");
        } finally {
          await again.close();
        }
        report(`kept after ${signal}`, stopped && got === signal,
          `${stopped ? 'it stopped' : 'it did NOT stop'}; read back ${got}`);
      }
    } finally {
      rmSync(profile, { recursive: true, force: true });
    }
  },

  async open({ chrome, base, report }) {
    const asked = [];
    chrome.listen((method, params) => {
      if (method === 'Network.requestWillBeSent') asked.push(params.request.url);
      if (method === 'Network.webSocketCreated') asked.push(params.url);
    });
    await chrome.send('Network.enable');

    await chrome.goto(base);
    // Ready, then a few pictures of the page's own loop.
    const seen = await unlessGone(chrome.run(`(async () => {
      await window.ready;
      await new Promise((done) => setTimeout(done, 500));
      const game = window.game;
      game.stop();
      game.draw(performance.now());
      const gl = game.context();
      const { width, height } = game.canvas;
      const rgba = new Uint8Array(width * height * 4);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, rgba);
      let lowest = 255;
      let highest = 0;
      for (let i = 0; i < rgba.length; i += 4) {
        lowest = Math.min(lowest, rgba[i]);
        highest = Math.max(highest, rgba[i]);
      }
      return { lowest, highest, width, height };
    })()`), chrome.gone);
    report('loads', chrome.errors.length === 0, chrome.errors.join(' | ') || 'no console error');
    report('canvas', seen.highest - seen.lowest > 64,
      `${seen.width}x${seen.height}, greys ${seen.lowest} to ${seen.highest}`);

    const stored = JSON.parse(await chrome.run("localStorage.getItem('arpg-blood.counts') ?? '{}'"));
    const opened = stored.counts?.game_opened?.total ?? 0;
    const failed = stored.counts?.game_load_failed?.total ?? 0;
    report('counted', opened === 1 && failed === 0, `game_opened ${opened}, game_load_failed ${failed}`);

    await chrome.goto(`${base}counts.html`);
    let row = null;
    for (let tries = 0; row === null && tries < 50; tries += 1) {
      row = await chrome.run(`(() => {
        const found = document.querySelector('tr[data-event="game_opened"]');
        return found && [...found.cells].map((cell) => cell.textContent);
      })()`);
      if (row === null) await wait(100);
    }
    report('counts page', row?.[1] === '1', row ? row.join(', ') : 'no game_opened row');

    // data: is the page's own empty icon; it goes nowhere.
    const elsewhere = asked.filter((url) => !url.startsWith('data:') && new URL(url).hostname !== '127.0.0.1');
    report('requests', asked.some((url) => url.endsWith('/game.wasm')) && elsewhere.length === 0,
      elsewhere.length ? `elsewhere: ${elsewhere.join(' ')}` : `${asked.length} requests, all to 127.0.0.1`);
    report('errors', chrome.errors.length === 0, chrome.errors.join(' | ') || 'none, the counts page included');
  },
};

const name = process.argv[2];
if (!Object.hasOwn(cases, name ?? '')) {
  console.error(`usage: node tools/play_check.mjs <${Object.keys(cases).join('|')}>`);
  process.exit(1);
}

const built = spawnSync('bash', ['tools/build.sh'], { cwd: ROOT, stdio: 'inherit' });
if (built.status !== 0) process.exit(1);

let failures = 0;
const report = (check, passed, detail) => {
  console.log(`${check}: ${passed ? 'passed' : 'FAILED'} (${detail})`);
  if (!passed) failures += 1;
};

const server = await serve(`${ROOT}build/web`);
let chrome;
try {
  chrome = await startChrome({ args: ['--window-size=1280,800'] });
  await cases[name]({ chrome, base: address(server), report });
} catch (error) {
  report(name, false, error.message);
} finally {
  await chrome?.close();
  server.close();
}
process.exitCode = failures === 0 ? 0 : 1;
