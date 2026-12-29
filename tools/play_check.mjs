// Drives the built game in Chrome. Builds first, serves build/web on 127.0.0.1,
// starts Chrome with a throwaway profile inside build/ (so the person's counts
// are never touched), and stops both, also on failure.
//
//   node tools/play_check.mjs <case>     exit 0 or 1, one line per check
//
// Cases: open, keep (stopping play with Control-C, or by closing its terminal,
// loses nothing that was stored), move (clicks, the held button, the dash and a
// recorded run, with real pointer and key events). Step 09 adds more.
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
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
  // A run is under way when it is stopped.
  await chrome.run('window.ready.then(() => new Promise((done) => setTimeout(done, 500)))');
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

// The numbers of the arena and of Bob (src/rules/content.blood), in the rules'
// units of 1/1024 m, and the read-out of src/web/scene.blood.
const UNIT = 1024;
const ARENA = 40 * UNIT;
const RUN_A_TICK = 154;
const DASH = 7480;

function decode(a) {
  if (a[0] !== 1) throw new Error(`the read-out has version ${a[0]}, this check reads 1`);
  return {
    tick: a[1], x: a[2], y: a[3], drawnX: a[4], drawnY: a[5], goalX: a[6], goalY: a[7],
    running: a[8] === 1, dashing: a[9] === 1, ready: a[11], matrix: a.slice(12, 28),
    print: (BigInt(a[29]) * 4294967296n + BigInt(a[28])).toString(16).padStart(16, '0'),
    width: a[30], height: a[31],
  };
}

// Where a spot of the ground (rules' units) is on the canvas, by our own maths.
function onScreen(at, x, y) {
  const m = at.matrix;
  const [wx, wz] = [(x - ARENA / 2) / UNIT, (y - ARENA / 2) / UNIT];
  const part = (row) => m[row] * wx + m[row + 8] * wz + m[row + 12];
  return [(part(0) / part(3) + 1) / 2 * at.width, (1 - part(1) / part(3)) / 2 * at.height];
}

async function moving({ chrome, base, report }) {
  const out = `${ROOT}build/move-check`;
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  await chrome.goto(base);
  await unlessGone(chrome.run('window.ready'), chrome.gone);
  await wait(800);

  const state = async () => decode(await chrome.run('window.game.state()'));
  const until = async (what, met) => {
    for (let tries = 0; tries < 600; tries += 1) {
      const now = await state();
      if (met(now)) return now;
      await wait(8);
    }
    throw new Error(`waited too long for ${what}`);
  };
  const ticks = async (n) => {
    const from = (await state()).tick;
    return until(`${n} ticks`, (now) => now.tick >= from + n);
  };
  // Standing, and long enough for the camera to have settled.
  const settled = async () => {
    await until('Bob to stop', (now) => !now.running && !now.dashing);
    return ticks(90);
  };
  const mouse = (type, x, y, more = {}) => chrome.send('Input.dispatchMouseEvent',
    { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1, ...more });
  const hover = (x, y) => mouse('mouseMoved', x, y, { button: 'none', buttons: 0 });
  const press = (x, y) => mouse('mousePressed', x, y);
  const release = (x, y) => mouse('mouseReleased', x, y);
  const click = async (x, y) => { await hover(x, y); await press(x, y); await release(x, y); };
  const space = (type, autoRepeat = false) => chrome.send('Input.dispatchKeyEvent',
    { type, code: 'Space', key: ' ', windowsVirtualKeyCode: 32, autoRepeat });
  const far = (a, b) => Math.hypot(b.x - a.x, b.y - a.y);

  const { width: w, height: h } = await state();

  // 1. A click in each quarter of the picture.
  const clicks = [];
  for (const [sx, sy] of [[0.3, 0.3], [0.7, 0.3], [0.3, 0.7], [0.7, 0.7]]) {
    const before = await settled();
    const [x, y] = [Math.round(sx * w), Math.round(sy * h)];
    await click(x, y);
    const taken = await until('the click', (now) => now.goalX !== before.goalX || now.goalY !== before.goalY);
    const [px, py] = onScreen(before, taken.goalX, taken.goalY);
    const there = await until('the spot', (now) => !now.running);
    const later = await ticks(30);
    clicks.push({
      off: Math.hypot(px - x, py - y),
      exact: there.x === taken.goalX && there.y === taken.goalY,
      stays: later.x === there.x && later.y === there.y,
    });
  }
  report('1 clicks', clicks.every((c) => c.off <= 4 && c.exact && c.stays),
    clicks.map((c) => `${c.off.toFixed(2)} px off, ${c.exact ? 'landed' : 'MISSED'}, `
      + `${c.stays ? 'stayed 30 ticks' : 'MOVED AGAIN'}`).join('; '));

  // 2. A still pointer held off the middle.
  await settled();
  await hover(w * 0.2, h * 0.5);
  await press(w * 0.2, h * 0.5);
  const from = await ticks(3);
  const to = await ticks(60);
  await release(w * 0.2, h * 0.5);
  const share = far(from, to) / (RUN_A_TICK * (to.tick - from.tick));
  report('2 held', share >= 0.9,
    `${(far(from, to) / UNIT).toFixed(2)} m in ${to.tick - from.tick} ticks, ${(share * 100).toFixed(1)}% of speed times time`);

  // 2b. The left button pressed and let go while the right one is down.
  const right = (type, buttons) => mouse(type, w * 0.8, h * 0.5, { button: 'right', buttons });
  const calm = await settled();
  await hover(w * 0.8, h * 0.5);
  await right('mousePressed', 2);
  await mouse('mousePressed', w * 0.8, h * 0.5, { buttons: 3 });
  const both = await ticks(40);
  await mouse('mouseReleased', w * 0.8, h * 0.5, { buttons: 2 });
  await ticks(3);
  const aimed = await state();
  const after = await ticks(60);
  await right('mouseReleased', 0);
  report('2b both buttons', far(calm, both) > 30 * RUN_A_TICK
    && after.goalX === aimed.goalX && after.goalY === aimed.goalY,
  `${(far(calm, both) / UNIT).toFixed(2)} m with the right button down; let go, the target `
    + `${after.goalX === aimed.goalX && after.goalY === aimed.goalY ? 'stays' : 'STILL FOLLOWS the pointer'}`);

  // 3. Space, and Space held down.
  await settled();
  await hover(w * 0.8, h * 0.5);
  const stood = await ticks(5);
  await space('rawKeyDown');
  for (let i = 0; i < 12; i += 1) {
    await ticks(5);
    await space('rawKeyDown', true);
  }
  await space('keyUp');
  const landed = await ticks(30);
  const dashed = far(stood, landed);
  report('3 dash', Math.abs(dashed - DASH) <= RUN_A_TICK && landed.ready > stood.ready
    && landed.ready < stood.tick + 40,
  `${(dashed / UNIT).toFixed(2)} m (the rules give ${(DASH / UNIT).toFixed(2)} m), `
    + `one dash while held for ${landed.tick - stood.tick} ticks`);

  // 4. A straight run, one reading for each picture. A Mac busy with other
  // things may hand out pictures too slowly to judge; then it is run again.
  const straightRun = async () => {
    await settled();
    await chrome.run(`(() => {
      window.pictures = [];
      window.enough = false;
      const read = (time) => {
        const a = window.game.state();
        window.pictures.push([time, a[4], a[5], a[2], a[3], a[8]]);
        if (window.pictures.length < 600 && !window.enough) requestAnimationFrame(read);
      };
      requestAnimationFrame(read);
    })()`);
    // Toward the middle of the arena, around which nothing stands for 8 m.
    const start = await state();
    const [dx, dy] = [ARENA / 2 - start.x, ARENA / 2 - start.y];
    const long = Math.hypot(dx, dy);
    const [ux, uy] = long < 3 * UNIT ? [-1, 0] : [dx / long, dy / long];
    await click(...onScreen(start, start.x + ux * 5 * UNIT, start.y + uy * 5 * UNIT));
    await until('the run', (now) => now.running);
    await until('the end of the run', (now) => !now.running);
    await ticks(5);
    const pictures = await chrome.run('(window.enough = true, window.pictures)');
    await wait(100);
    // Between two pictures that both show him under way.
    const moved = pictures.map((p, i) => ({ p, before: pictures[i - 1] })).slice(1)
      .filter(({ p, before }) => p[5] === 1 && before[5] === 1
        && Math.hypot(p[1] - p[3], p[2] - p[4]) <= RUN_A_TICK + 1);
    const whole = moved.slice(2, -2);
    const between = pictures.slice(1).map((p, i) => p[0] - pictures[i][0]).sort((a, b) => a - b);
    return {
      speeds: whole.map(({ p, before }) => Math.hypot(p[1] - before[1], p[2] - before[2]) / (p[0] - before[0])),
      gap: between[between.length >> 1],
    };
  };
  let straight = await straightRun();
  for (let again = 0; again < 4 && straight.gap > 25; again += 1) {
    console.log(`4 smooth: pictures came ${straight.gap.toFixed(1)} ms apart, too slowly to judge; running again`);
    await wait(5000);
    straight = await straightRun();
  }
  const { speeds } = straight;
  const middle = [...speeds].sort((a, b) => a - b)[speeds.length >> 1];
  const stopped = speeds.filter((v) => v === 0).length;
  const steady = speeds.filter((v) => Math.abs(v - middle) <= 0.15 * middle).length / speeds.length;
  report('4 smooth', straight.gap <= 25 && speeds.length >= 20 && stopped === 0 && steady >= 0.95,
    `${speeds.length} pictures ${straight.gap.toFixed(1)} ms apart, ${stopped} without movement, `
    + `${(steady * 100).toFixed(1)}% within 15% of ${(middle * 1000 / UNIT).toFixed(2)} m a second`);

  // 6 (measured before the run is stopped). Pictures while he runs and dashes.
  await hover(w * 0.8, h * 0.6);
  await press(w * 0.8, h * 0.6);
  const gaps = chrome.run(`new Promise((done) => {
    const gaps = [];
    let last;
    const next = (time) => {
      if (last !== undefined) gaps.push(time - last);
      last = time;
      if (gaps.length < 180) requestAnimationFrame(next);
      else done(gaps);
    };
    requestAnimationFrame(next);
  })`);
  await ticks(20);
  await space('rawKeyDown');
  await space('keyUp');
  const times = (await gaps).sort((a, b) => a - b);
  await release(w * 0.8, h * 0.6);
  await settled();

  // Bob from the front, the side and the back, to be looked at.
  const save = async (name) => {
    const { data } = await chrome.send('Page.captureScreenshot',
      { format: 'png', clip: { x: w / 2 - 160, y: h / 2 - 160, width: 320, height: 260, scale: 2 } });
    writeFileSync(`${out}/${name}.png`, Buffer.from(data, 'base64'));
  };
  // Near the middle, where nothing hides him.
  for (let tries = 0; tries < 8; tries += 1) {
    const now = await settled();
    const [dx, dy] = [ARENA / 2 - now.x, ARENA / 2 - now.y];
    const long = Math.hypot(dx, dy);
    if (long < 2 * UNIT) break;
    const step = Math.min(long, 5 * UNIT);
    await click(...onScreen(now, now.x + dx / long * step, now.y + dy / long * step));
    await ticks(3);
  }
  await settled();
  await save('bob-front');
  // Right of the picture and a little down it, then up it.
  for (const [name, x, y] of [['bob-side', 0.8, 0.62], ['bob-back', 0.5, 0.15]]) {
    await hover(w * x, h * y);
    await press(w * x, h * y);
    await ticks(45);
    await save(name);
    await release(w * x, h * y);
    await settled();
  }
  const whole1 = await chrome.send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(`${out}/arena.png`, Buffer.from(whole1.data, 'base64'));

  // 5. The recorded run, played by the Blood reader and by the browser file.
  const end = decode(await chrome.run('(window.game.stop(), window.game.state())'));
  const text = await chrome.run('window.game.record()');
  writeFileSync(`${out}/move-live.json`, text);
  const recording = JSON.parse(text);
  const last = recording.expect.at(-1);
  const run = (command, args) => spawnSync(command, args, { cwd: ROOT, encoding: 'utf8' });
  const native = run('bash', ['-c', 'source tools/env.sh && cd "$ROOT" && mkdir -p build/native '
    + '&& "$BLOOD" build replay.main -o build/native/replay']);
  const byReader = run(process.execPath, ['tools/parity.mjs', '--crowd', out, '--native', 'build/native/replay']);
  const byBrowser = run(process.execPath, ['tools/parity.mjs', '--crowd', out]);
  process.stdout.write(`native: ${byReader.stdout}${byReader.stderr}browser file: ${byBrowser.stdout}${byBrowser.stderr}`);
  report('5 recorded', native.status === 0 && byReader.status === 0 && byBrowser.status === 0
    && last.tick === end.tick && last.fingerprint === end.print,
  `${recording.ticks} ticks, ${recording.inputs.length} inputs, ${recording.inputs.filter((i) => i.dash).length} dashes; `
    + `live ${end.print} at tick ${end.tick}, recorded ${last.fingerprint}`);

  // 6. How fast the pictures came.
  const median = times[times.length >> 1];
  const slow = times[Math.floor(times.length * 0.99)];
  report('6 pictures', times.length === 180,
    `${(1000 / median).toFixed(1)} a second at the median, slowest 1% ${slow.toFixed(1)} ms `
    + `(${(1000 / slow).toFixed(1)} a second)`);

  // The run is counted once, when the page goes away.
  await chrome.goto(`${base}counts.html`);
  const stored = JSON.parse(await chrome.run("localStorage.getItem('arpg-blood.counts') ?? '{}'"));
  const ended = stored.recent?.filter((e) => e.event === 'run_ended') ?? [];
  report('counted', stored.counts?.run_started?.total === 1 && ended.length === 1,
    `run_started ${stored.counts?.run_started?.total ?? 0}, run_ended ${JSON.stringify(ended[0]?.props ?? null)}`);
  report('errors', chrome.errors.length === 0, chrome.errors.join(' | ') || 'none');
}

const cases = {
  move: moving,

  async keep({ base, report }) {
    const profile = `${ROOT}build/kept-check-profile`;
    rmSync(profile, { recursive: true, force: true });
    try {
      for (const [at, signal] of ['SIGINT', 'SIGHUP'].entries()) {
        const stopped = await playAndStop(base, profile, signal, signal);
        const again = await startChrome({ profile });
        let got;
        let counts;
        try {
          // The counts page starts no run of its own.
          await again.goto(`${base}counts.html`);
          got = await again.run("localStorage.getItem('arpg-blood.kept-check')");
          counts = JSON.parse(await again.run("localStorage.getItem('arpg-blood.counts') ?? '{}'")).counts ?? {};
        } finally {
          await again.close();
        }
        report(`kept after ${signal}`, stopped && got === signal,
          `${stopped ? 'it stopped' : 'it did NOT stop'}; read back ${got}`);
        // Closing Chrome, not leaving the page, still counts the run.
        const ended = counts.run_ended?.total ?? 0;
        report(`run counted after ${signal}`, ended === at + 1, `run_ended ${ended}, expected ${at + 1}`);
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
