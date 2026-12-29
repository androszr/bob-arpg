// The dungeon, in Chrome. Builds first, serves build/web on 127.0.0.1 and starts
// Chrome with a throwaway profile inside build/.
//
//   node tools/check-dungeon.mjs play     number 1 twice gives one place and
//                                         number 2 another; a recording of
//                                         number 1 runs to the closing words;
//                                         N opens number 2; pictures of both
//   node tools/check-dungeon.mjs fall     with a find worn he falls among
//                                         enemies; the button held, the real
//                                         time until he moves again
//   node tools/check-dungeon.mjs smooth   pictures a second in the full hall,
//                                         three runs of 20 s in a visible window
//   node tools/check-dungeon.mjs events   the four counted events, nothing sent
//
// Exit 0 or 1.
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { startChrome, unlessGone } from './chrome.mjs';
import { address, serve } from './serve.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const OUT = `${ROOT}build/dungeon-check`;
const UNIT = 1024;
const ARENA = 40 * UNIT;
const WIDTH = 1280;
const HEIGHT = 800;
const WHETSTONE = 7;
// docs/fight.md, "Falling and coming back": 60 ticks, 1.0 s. The clock sees a
// fall and the first step only when a picture is drawn, so the time read may be
// some pictures out.
const FALL_TICKS = 60;
const FALL_MS = 1000;
const GRAIN_MS = 50;
const PLAN_MS = 2000;

const wait = (ms) => new Promise((done) => setTimeout(done, ms));

let failed = 0;
function report(name, ok, detail) {
  if (!ok) failed += 1;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}: ${detail}`);
}

// The read-out of src/web/scene.blood; the dungeon's seven numbers are last.
function decode(a) {
  if (a[0] !== 2) throw new Error(`the read-out has version ${a[0]}, this check reads 2`);
  const count = a[42];
  const enemies = [];
  for (let i = 0; i < count; i += 1) {
    const [id, kind, x, y, life] = a.slice(43 + 5 * i, 48 + 5 * i);
    enemies.push({ id, kind, x, y, life });
  }
  const worn = a.slice(43 + 5 * count + 12, 43 + 5 * count + 15);
  const [number, finished, lamps, falls, low, high, doneAt] = a.slice(-7);
  return {
    enemies, worn, number, finished: finished === 1, lamps, falls, doneAt, tick: a[1], x: a[2], y: a[3],
    matrix: a.slice(12, 28), width: a[30], height: a[31], state: a[36],
    place: (BigInt(high) * 4294967296n + BigInt(low)).toString(16).padStart(16, '0'),
  };
}

// Where a spot of the ground (rules' units) is on the canvas, held inside it.
function onScreen(at, x, y) {
  const m = at.matrix;
  const [wx, wz] = [(x - ARENA / 2) / UNIT, (y - ARENA / 2) / UNIT];
  const part = (row) => m[row] * wx + m[row + 8] * wz + m[row + 12];
  const held = (v, most) => Math.max(5, Math.min(most - 5, v));
  return [held((part(0) / part(3) + 1) / 2 * at.width, at.width),
    held((1 - part(1) / part(3)) / 2 * at.height, at.height)];
}

const mouse = (chrome) => (type, [x, y]) => chrome.send('Input.dispatchMouseEvent', {
  type, x, y, button: type === 'mouseMoved' ? 'none' : 'left', buttons: type === 'mousePressed' ? 1 : 0,
  clickCount: 1,
});

async function click(chrome, spot) {
  const send = mouse(chrome);
  await send('mouseMoved', spot);
  await send('mousePressed', spot);
  await send('mouseReleased', spot);
}

async function press(chrome, code, text, number) {
  for (const type of ['rawKeyDown', 'keyUp']) {
    await chrome.send('Input.dispatchKeyEvent', { type, code, key: text, windowsVirtualKeyCode: number });
  }
}

async function open(chrome, base, query) {
  await chrome.goto(`${base}${query}`);
  await unlessGone(chrome.run('window.ready'), chrome.gone);
}

// Opens a page and draws it from here, a tick at a time or `n`.
async function stopped(chrome, base, query) {
  await open(chrome, base, query);
  await chrome.run(`(window.game.stop(), window.game.setSize(${WIDTH}, ${HEIGHT}), window.clockMs = 0, window.game.draw(0))`);
  return async (n = 1, ms = 1000 / 60) => decode(await chrome.run(`(() => {
    for (let i = 0; i < ${n}; i += 1) { window.clockMs += ${ms}; window.game.draw(window.clockMs); }
    return window.game.state();
  })()`));
}

async function picture(chrome, name) {
  const shot = await chrome.send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(`${OUT}/${name}.png`, Buffer.from(shot.data, 'base64'));
  console.log(`picture ${OUT}/${name}.png`);
}

const recording = (number) => readFileSync(`${ROOT}replays/dungeon-${number}.json`, 'utf8');

// Plays a recording in the page to its closing words; answers the last read-out.
async function playThrough(chrome, draw, number) {
  const taken = await chrome.run(`window.game.play(${JSON.stringify(recording(number))})`);
  if (!taken) throw new Error(`the page would not play replays/dungeon-${number}.json`);
  const { ticks } = JSON.parse(recording(number));
  let at = await draw(1);
  // A hit holds the ticks back for a moment, so count the ticks, not pictures.
  for (let tries = 0; !at.finished && at.tick < ticks && tries < 100; tries += 1) at = await draw(60, 80);
  return draw(2);
}

const summary = () => "document.getElementById('summary').hidden ? '' : document.getElementById('summary').textContent";

async function play(base) {
  const chrome = await startChrome({ args: [`--window-size=${WIDTH},${HEIGHT + 100}`] });
  try {
    let draw = await stopped(chrome, base, '?dungeon=1');
    const first = await draw(30);
    await picture(chrome, 'dungeon-1');
    draw = await stopped(chrome, base, '?dungeon=1');
    const again = await draw(30);
    draw = await stopped(chrome, base, '?dungeon=2');
    const second = await draw(30);
    await picture(chrome, 'dungeon-2');
    report('1 number 1 twice gives one place, number 2 another',
      first.number === 1 && second.number === 2 && first.place === again.place && first.place !== second.place,
      `1: ${first.place}, 1 again: ${again.place}, 2: ${second.place}`);

    draw = await stopped(chrome, base, '?dungeon=999999999');
    const held = await draw(1);
    const shown = await chrome.run('location.search');
    report('2 a number out of range opens number 1', held.number === 1 && shown === '?dungeon=1',
      `opened ${held.number}, address ${shown}`);

    draw = await stopped(chrome, base, '?dungeon=1');
    const made = await chrome.run(`(() => {
      const from = performance.now();
      window.game.play(${JSON.stringify(recording(1))});
      return performance.now() - from;
    })()`);
    // docs/fight.md aims at 2.0 ms; this also reads the recording.
    console.log(`making a dungeon from a recording took ${made.toFixed(1)} ms`);
    const end = await playThrough(chrome, draw, 1);
    const words = await chrome.run(summary());
    await picture(chrome, 'finished');
    report('3 a recording of number 1 runs to the closing words',
      end.finished && end.number === 1 && words.includes('Dungeon 1 finished') && words.includes('Kills '),
      words.replaceAll('\n', ' | ') || 'no words');

    await press(chrome, 'KeyN', 'n', 78);
    const next = await draw(10);
    const address2 = await chrome.run('location.search');
    const left = await chrome.run(summary());
    report('4 N opens number 2',
      next.number === 2 && !next.finished && next.place === second.place && address2 === '?dungeon=2' && left === '',
      `number ${next.number}, address ${address2}, place ${next.place}`);
    report('errors', chrome.errors.length === 0, chrome.errors.join(' | ') || 'none');
  } finally {
    await chrome.close();
  }
}

// Watches the page's own pictures: when he is first down, and when he first
// moves after standing again.
const WATCH = `(() => {
  window.fall = { at: null, tick: null, stood: null, moved: null, movedTick: null };
  const look = () => {
    const a = window.game.state();
    const [tick, x, y, state] = [a[1], a[2], a[3], a[36]];
    const f = window.fall;
    if (f.at === null && state !== 0) { f.at = performance.now(); f.tick = tick; }
    if (f.at !== null && state === 2 && f.stood === null) f.stood = { x, y };
    if (f.stood && state === 0 && f.moved === null && (x !== f.stood.x || y !== f.stood.y)) {
      f.moved = performance.now();
      f.movedTick = tick;
    }
    if (f.moved === null) requestAnimationFrame(look);
  };
  requestAnimationFrame(look);
})()`;

async function fall(base) {
  const chrome = await startChrome({ args: [`--window-size=${WIDTH},${HEIGHT + 100}`] });
  try {
    await open(chrome, base, `?dungeon=1&seed=1&worn=${WHETSTONE}`);
    await chrome.run(`(window.game.setSize(${WIDTH}, ${HEIGHT}))`);
    await wait(500);
    const state = async () => decode(await chrome.run('window.game.state()'));
    const lamp = await state();
    await chrome.run(WATCH);
    const far = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

    // To the nearest pack with real clicks, on the ground beside it, so that he
    // strikes at nothing; then he stands.
    let at = lamp;
    let among = false;
    for (let tries = 0; tries < 200 && !among; tries += 1) {
      at = await state();
      const near = [...at.enemies].sort((a, b) => far(at, a) - far(at, b));
      if (near.filter((e) => far(at, e) < 2.5 * UNIT).length >= 4) {
        among = true;
      } else if (near.length) {
        const spot = near[Math.min(3, near.length - 1)];
        const long = far(at, spot) || 1;
        await click(chrome, onScreen(at, spot.x + (at.x - spot.x) / long * 1.6 * UNIT,
          spot.y + (at.y - spot.y) / long * 1.6 * UNIT));
        await wait(250);
      }
    }
    report('1 he stands among enemies with a find', among && at.worn[0] === WHETSTONE,
      `${at.enemies.filter((e) => far(at, e) < 2.5 * UNIT).length} within 2.5 m, worn ${at.worn.join(',')}`);

    let fallen = false;
    for (let tries = 0; tries < 6000 && !fallen; tries += 1) {
      fallen = await chrome.run('window.fall.at !== null');
      if (!fallen) await wait(10);
    }
    if (!fallen) {
      report('2 he falls', false, 'he never fell');
      return;
    }
    // The button held from the fall on, over a spot to his side.
    const send = mouse(chrome);
    const spot = [WIDTH / 2 + 260, HEIGHT / 2];
    await send('mouseMoved', spot);
    await send('mousePressed', spot);
    let seen = null;
    for (let tries = 0; tries < 500 && !seen?.moved; tries += 1) {
      await wait(20);
      seen = await chrome.run('window.fall');
    }
    await send('mouseReleased', spot);
    const after = await state();
    const ms = seen?.moved ? seen.moved - seen.at : Infinity;
    const ticks = seen?.moved ? seen.movedTick - seen.tick : Infinity;
    report('2 back in play', ms <= Math.min(PLAN_MS, FALL_MS + GRAIN_MS) && ticks <= FALL_TICKS,
      `${Math.round(ms)} ms (${ticks} ticks) from the last blow to his first movement; the limit is `
        + `${FALL_MS} ms (${FALL_TICKS} ticks), read to within ${GRAIN_MS} ms`);
    report('3 at the last lit lamp', seen?.stood !== null && seen.stood.x === lamp.x && seen.stood.y === lamp.y
      && after.falls === 1, `stood at ${seen?.stood?.x},${seen?.stood?.y}; the lamp is at ${lamp.x},${lamp.y}`);
    report('4 the find still held', after.worn[0] === WHETSTONE, `worn ${after.worn.join(',')}`);
    report('errors', chrome.errors.length === 0, chrome.errors.join(' | ') || 'none');
  } finally {
    await chrome.close();
  }
}

// --- smooth ----------------------------------------------------------------

const read = (command, args) => execFileSync(command, args, { encoding: 'utf8' }).trim();
const locked = () => /CGSSessionScreenIsLocked<\/key>\s*<true\/>/.test(
  read('/usr/sbin/ioreg', ['-n', 'Root', '-d1', '-a']));
const asleep = () => /Display Asleep: Yes/.test(read('/usr/sbin/system_profiler', ['SPDisplaysDataType']));

const WARM_MS = 3000;
const COUNT_MS = 20000;
// The kinds of input, src/web/input.blood: standing sweeps a second out of every
// four, a turn further each time, and a flare every eight seconds, by the
// rules' tick.
const MEASURE = `new Promise((done) => {
  const game = window.game;
  const middle = [game.canvas.clientWidth / 2, game.canvas.clientHeight / 2];
  const toward = (turn) => [middle[0] + 220 * Math.cos(turn), middle[1] + 220 * Math.sin(turn)];
  let asked = -1;
  let tick = 0;
  const give = () => {
    while (asked < tick) {
      asked += 1;
      const turn = Math.floor(asked / 240) * 1.9;
      if (asked % 240 === 0) { game.input(11, 0, 0); game.input(1, ...toward(turn)); }
      if (asked % 240 === 60) { game.input(3, ...toward(turn)); game.input(12, 0, 0); }
      if (asked % 480 === 150) game.input(9, ...toward(turn));
      if (asked % 480 === 152) game.input(10, ...toward(turn));
    }
  };
  const gaps = [], inside = [];
  let first, last, from, hidden = false, latest = performance.now();
  const end = (stalled) => {
    clearInterval(watch);
    hidden ||= document.visibilityState !== 'visible';
    if (stalled || gaps.length === 0) return done({ stopped: true, hidden });
    const sorted = [...gaps].sort((a, b) => a - b);
    done({
      hidden, fps: gaps.length / ((last - from) / 1000),
      gap99: sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.99))],
      within: gaps.filter((g) => g <= 18).length / gaps.length, inLow: Math.min(...inside),
      canvas: game.canvas.width + 'x' + game.canvas.height,
    });
  };
  const watch = setInterval(() => { if (performance.now() - latest > 2000) end(true); }, 500);
  const step = (now) => {
    latest = performance.now();
    hidden ||= document.visibilityState !== 'visible';
    first ??= now;
    give();
    game.draw(now);
    const a = game.state();
    tick = a[1];
    if (now - first >= ${WARM_MS}) {
      if (from === undefined) from = now;
      else { gaps.push(now - last); inside.push(a[33]); }
    }
    last = now;
    if (from !== undefined && now - from >= ${COUNT_MS}) return end(false);
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
})`;

async function smooth(base) {
  if (locked() || asleep()) {
    report('smooth', false, 'NOT MEASURED: the screen is locked or the display asleep');
    return;
  }
  console.log(`power ${read('/usr/bin/pmset', ['-g', 'batt']).split('\n')[0].replace(/^Now drawing from /, '')}`);
  const awake = spawn('/usr/bin/caffeinate', ['-di', '-w', String(process.pid)], { stdio: 'ignore' });
  const runs = [];
  const [width, height] = [1600, 1000];
  try {
    for (let n = 1; n <= 3; n += 1) {
      const chrome = await startChrome({
        headless: false, args: ['--window-position=0,0', `--window-size=${width},${height + 100}`],
      });
      try {
        await open(chrome, base, '?dungeon=1&seed=1&measure=1');
        await chrome.send('Page.bringToFront');
        await chrome.run(`(window.game.stop(), window.game.setSize(${width}, ${height}), window.game.draw(performance.now()))`);
        const got = await chrome.run(MEASURE);
        if (chrome.errors.length) throw new Error(chrome.errors.join(' | '));
        if (got.stopped || got.hidden || locked() || asleep()) {
          const why = got.hidden ? 'the window was hidden' : got.stopped ? 'pictures stopped for 2 s' : 'the screen slept';
          report('smooth', false, `run ${n} NOT MEASURED: ${why}`);
          return;
        }
        runs.push(got);
        console.log(`run ${n}: drawn ${got.canvas} pixels; enemies in view lowest ${got.inLow}; `
          + `${got.fps.toFixed(1)} pictures a second; 99th percentile between pictures ${got.gap99.toFixed(1)} ms, `
          + `${(got.within * 100).toFixed(2)}% within 18 ms`);
      } finally {
        await chrome.close();
      }
    }
  } finally {
    awake.kill();
  }
  const middle = [...runs].sort((a, b) => a.fps - b.fps)[1];
  report('crowd', middle.inLow >= 100, `middle run never fewer than ${middle.inLow} enemies in view`);
  report('rate', Math.round(middle.fps) >= 60, `middle run ${Math.round(middle.fps)} pictures a second`);
  report('steady', middle.within >= 0.99, `${(middle.within * 100).toFixed(2)}% of pictures within 18 ms`);
  console.log(`aim 120: ${Math.round(middle.fps) >= 120 ? 'met' : 'not met'}`);
}

// --- events -----------------------------------------------------------------

async function events(base) {
  const chrome = await startChrome({ args: [`--window-size=${WIDTH},${HEIGHT + 100}`] });
  try {
    const asked = [];
    chrome.listen((method, params) => {
      if (method === 'Network.requestWillBeSent') asked.push(params.request.url);
      if (method === 'Network.webSocketCreated') asked.push(params.url);
    });
    await chrome.send('Network.enable');
    // The second recording falls, comes back and finishes.
    const draw = await stopped(chrome, base, '?dungeon=1');
    const end = await playThrough(chrome, draw, 2);
    report('the recording with a fall finishes', end.finished && end.falls >= 1, `${end.falls} fall(s)`);
    await press(chrome, 'KeyN', 'n', 78);
    await draw(10);
    await chrome.goto(`${base}counts.html`);
    const keys = await chrome.run('Object.keys(localStorage)');
    report('no run is saved', keys.every((key) => key === 'arpg-blood.counts' || /sound|calm|setting/i.test(key)),
      `kept in the browser: ${keys.join(', ')}`);
    const stored = JSON.parse(await chrome.run("localStorage.getItem('arpg-blood.counts') ?? '{}'"));
    const found = (name) => (stored.recent ?? []).filter((e) => e.event === name).map((e) => e.props);
    const started = found('dungeon_started');
    report('dungeon_started', started.some((p) => p.dungeon_number === 2 && p.started_by === 'opened')
      && started.some((p) => p.dungeon_number === 3 && p.started_by === 'next'),
    JSON.stringify(started.map((p) => [p.dungeon_number, p.started_by])));
    const [fell] = found('hero_fell');
    report('hero_fell', fell?.dungeon_number === 2 && fell.run_ms > 0 && fell.enemies_near >= 1 && fell.room_index >= 0,
      JSON.stringify(fell));
    const [returned] = found('hero_returned');
    report('hero_returned', returned?.return_ms > 0 && returned.return_ms <= PLAN_MS, JSON.stringify(returned));
    const [finished] = found('dungeon_finished');
    report('dungeon_finished', finished?.dungeon_number === 2 && finished.duration_ms > 0 && finished.falls >= 1
      && finished.kills >= 100, JSON.stringify(finished));
    const elsewhere = asked.filter((url) => !url.startsWith(base) && !url.startsWith('data:'));
    report('nothing sent out', asked.length > 0 && elsewhere.length === 0,
      `${asked.length} requests, all to this Mac${elsewhere.length ? `; NOT: ${elsewhere.join(' ')}` : ''}`);
    report('errors', chrome.errors.length === 0, chrome.errors.join(' | ') || 'none');
  } finally {
    await chrome.close();
  }
}

const CASES = { play, fall, smooth, events };
const asked = process.argv[2];
if (!Object.hasOwn(CASES, asked ?? '')) {
  console.error('use: node tools/check-dungeon.mjs play|fall|smooth|events');
  process.exit(1);
}
const built = spawnSync('bash', ['tools/build.sh'], { cwd: ROOT, stdio: 'inherit' });
if (built.status !== 0) process.exit(1);
rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
const server = await serve(`${ROOT}build/web`);
try {
  await CASES[asked](address(server));
} finally {
  server.close();
}
process.exitCode = failed === 0 ? 0 : 1;
