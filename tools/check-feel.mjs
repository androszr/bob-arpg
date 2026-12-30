// What a fight feels like, in Chrome. Builds first, serves build/web on
// 127.0.0.1 and starts Chrome with a throwaway profile inside build/.
//
//   node tools/check-feel.mjs smooth     the full crowd, three runs, hidden: how
//                                        fast pictures are finished, not the
//                                        screen's rate (tools/smooth.mjs).
//                                        --take-the-screen after it opens a window
//                                        for three runs of 20 s and takes the
//                                        screen and keyboard: only the person asks
//                                        for that
//   node tools/check-feel.mjs feedback   flash, sparks, sound, its key, reduced
//                                        motion, a click during a hit pause
//   node tools/check-feel.mjs events     the two counted events, nothing sent out
//
// Exit 0 or 1.
import { spawnSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { screenAsked, startChrome, TAKE_SCREEN, unlessGone } from './chrome.mjs';
import { address, serve } from './serve.mjs';
import { smooth as measureSmooth } from './smooth.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const WIDTH = 1600;
const HEIGHT = 1000;
const TICK_MS = 1000 / 60;
// What the first press may cost, in milliseconds.
const FIRST_PRESS_MS = 30;
const STALL_MS = 60;
const UNIT = 1024;
const ARENA = 40 * UNIT;

const wait = (ms) => new Promise((done) => setTimeout(done, ms));

let failed = 0;
function report(name, ok, detail) {
  if (!ok) failed += 1;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}: ${detail}`);
}

// The read-out of src/web/scene.blood; what the feel adds follows the enemies.
function decode(a) {
  if (a[0] !== 2) throw new Error(`the read-out has version ${a[0]}, this check reads 2`);
  const count = a[42];
  const enemies = [];
  for (let i = 0; i < count; i += 1) {
    const [id, kind, x, y, life] = a.slice(43 + 5 * i, 48 + 5 * i);
    enemies.push({ id, kind, x, y, life });
  }
  const [flashes, sparks, marks, bodies, trail, shakeX, shakeZ, pause, holds, on, calm, starts] = a.slice(43 + 5 * count);
  return {
    enemies, tick: a[1], x: a[2], y: a[3], goalX: a[6], goalY: a[7], running: a[8] === 1,
    matrix: a.slice(12, 28), width: a[30], height: a[31], inside: a[33], kills: a[34], life: a[35],
    state: a[36], sweeps: a[37],
    print: (BigInt(a[29]) * 4294967296n + BigInt(a[28])).toString(16).padStart(16, '0'),
    flashes, sparks, marks, bodies, trail, shake: Math.hypot(shakeX, shakeZ), pause, holds,
    on: on === 1, calm: calm === 1, starts,
  };
}

// Where a spot of the ground (rules' units) is on the canvas.
function onScreen(at, x, y) {
  const m = at.matrix;
  const [wx, wz] = [(x - ARENA / 2) / UNIT, (y - ARENA / 2) / UNIT];
  const part = (row) => m[row] * wx + m[row + 8] * wz + m[row + 12];
  return [(part(0) / part(3) + 1) / 2 * at.width, (1 - part(1) / part(3)) / 2 * at.height];
}

const mouse = (chrome) => (type, x, y, more = {}) => chrome.send('Input.dispatchMouseEvent',
  { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1, ...more });

async function click(chrome, x, y) {
  const send = mouse(chrome);
  await send('mouseMoved', x, y, { button: 'none', buttons: 0 });
  await send('mousePressed', x, y);
  await send('mouseReleased', x, y);
}

const key = (chrome, type, code, text, number) => chrome.send('Input.dispatchKeyEvent',
  { type, code, key: text, windowsVirtualKeyCode: number });
const pressM = async (chrome) => {
  await key(chrome, 'rawKeyDown', 'KeyM', 'm', 77);
  await key(chrome, 'keyUp', 'KeyM', 'm', 77);
};

async function open(chrome, base, query = '') {
  await chrome.goto(`${base}${query}`);
  await unlessGone(chrome.run('window.ready'), chrome.gone);
}

// --- smooth ----------------------------------------------------------------

let takeScreen = false;
const smooth = (base) => measureSmooth(base,
  { scene: '?measure=1', dashes: true, press: true, finds: true, feel: true, onScreen: takeScreen, report });

// --- feedback ---------------------------------------------------------------

// The page stopped, and drawn from here a tick at a time, so that each picture
// can be asked what it showed.
async function feedback(base) {
  const out = `${ROOT}build/feel-check`;
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  // A window that holds the whole canvas set below: a press outside the window
  // reaches nothing, and the window Chrome opens by itself is smaller.
  const chrome = await startChrome({ args: ['--window-size=1280,900'] });
  try {
    await open(chrome, base, '?arena=1');
    await chrome.run('(window.game.stop(), window.game.setSize(1280, 800), window.clockMs = 0, window.game.draw(0))');
    // One picture, or `n`; answers the last read-out.
    const draw = async (n = 1) => decode(await chrome.run(`(() => {
      for (let i = 0; i < ${n}; i += 1) { window.clockMs += ${TICK_MS}; window.game.draw(window.clockMs); }
      return window.game.state();
    })()`));
    const sound = () => chrome.run(`({ made: window.game.sound.context !== null, played: window.game.sound.played,
      gain: window.game.sound.level(), state: window.game.sound.context?.state ?? 'none' })`);
    const send = mouse(chrome);
    const shift = (type) => key(chrome, type, 'ShiftLeft', 'Shift', 16);

    let now = await draw();
    for (let i = 0; i < 100 && now.life >= 100; i += 1) now = await draw(60);
    let heard = await sound();
    report('1 silent before the first click', now.life < 100 && !heard.made && heard.played === 0 && now.starts === 0,
      `Bob was hurt (life ${now.life}); sounds started ${heard.played}, audio ${heard.state}`);

    // The first press makes the page able to sound, and must not hold it up:
    // how long that took inside the press, and the longest the page then stood
    // still. Chrome is muted here, so its sound device is a stand-in and the
    // figure can only be smaller: this checks the order of our own calls.
    await chrome.run(`(() => {
      const sound = window.game.sound;
      const unlock = sound.unlock.bind(sound);
      window.first = null;
      sound.unlock = () => {
        if (window.first) return unlock();
        const from = performance.now();
        unlock();
        window.first = { inPress: performance.now() - from, stall: 0 };
        let last = performance.now();
        const tick = () => {
          const now = performance.now();
          window.first.stall = Math.max(window.first.stall, now - last);
          last = now;
          if (now - from < 600) setTimeout(tick, 0);
        };
        setTimeout(tick, 0);
      };
    })()`);
    // The first click, then a ring round the middle until bugs are at hand.
    await click(chrome, 640, 300);
    await wait(900);
    const first = await chrome.run('({ ...window.first, sink: window.game.sound.context?.sinkId })');
    report('1b the first press does not hold the page', first.inPress < FIRST_PRESS_MS && first.stall < STALL_MS
      && first.sink === '',
    `${first.inPress?.toFixed(1)} ms inside the press, longest stand after it ${first.stall?.toFixed(1)} ms; `
      + `${first.sink === '' ? 'the usual sound device' : `sound device ${JSON.stringify(first.sink)}`}`);
    const near = (at) => at.enemies.filter((e) => Math.hypot(e.x - at.x, e.y - at.y) < 3 * UNIT)
      .sort((a, b) => Math.hypot(a.x - at.x, a.y - at.y) - Math.hypot(b.x - at.x, b.y - at.y));
    const gather = async (least) => {
      let at = await draw(20);
      for (let i = 0; i < 600 && (at.state !== 0 || near(at).length < least); i += 1) {
        if (i % 3 === 0 && at.state === 0) {
          const turn = i * 0.35;
          await click(chrome, ...onScreen(at, ARENA / 2 + Math.cos(turn) * 5 * UNIT,
            ARENA / 2 + Math.sin(turn) * 5 * UNIT));
        }
        at = await draw(8);
      }
      if (near(at).length < least) throw new Error('no pack came within reach');
      return at;
    };
    // Shift and the button held toward the nearest enemy.
    let aim = [0, 0];
    const startSweeping = async (at) => {
      aim = onScreen(at, near(at)[0].x, near(at)[0].y);
      await shift('rawKeyDown');
      await send('mouseMoved', ...aim, { button: 'none', buttons: 0 });
      await send('mousePressed', ...aim);
    };
    const stopSweeping = async () => {
      await send('mouseReleased', ...aim);
      await shift('keyUp');
    };

    now = await gather(4);
    await draw(20);
    now = await gather(4);
    // Count what each picture starts.
    let before = now;
    let played = (await sound()).played;
    await startSweeping(now);
    let swept = null;
    let struck = null;
    for (let i = 0; i < 90 && !struck; i += 1) {
      const at = await draw();
      const total = (await sound()).played;
      if (!swept && at.sweeps > before.sweeps) swept = total - played;
      const lives = new Map(before.enemies.map((e) => [e.id, e.life]));
      const hurt = at.enemies.some((e) => lives.has(e.id) && e.life < lives.get(e.id)) || at.kills > before.kills;
      if (hurt) struck = { flashes: at.flashes, sparks: at.sparks, sounds: total - played };
      before = at;
      played = total;
    }
    const picture = await chrome.send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(`${out}/struck.png`, Buffer.from(picture.data, 'base64'));
    heard = await sound();
    report('2 a sweep is seen and heard', swept > 0 && struck !== null && struck.flashes > 0 && struck.sparks > 0
      && struck.sounds > 0 && heard.state === 'running',
    `in its own picture: ${swept} sound(s) for the sweep; at the first hit ${struck?.flashes} flashing, `
      + `${struck?.sparks} sparks, ${struck?.sounds} sound(s); audio ${heard.state}`);
    await stopSweeping();

    // The sound key.
    const sweepFor = async (pictures) => {
      const at = await gather(3);
      await startSweeping(at);
      const from = { played: (await sound()).played, sweeps: at.sweeps };
      let shake = 0;
      let calm = false;
      let last = at;
      for (let i = 0; i < pictures; i += 4) {
        last = await draw(4);
        shake = Math.max(shake, last.shake);
        calm ||= last.calm;
      }
      await stopSweeping();
      return { sounds: (await sound()).played - from.played, sweeps: last.sweeps - from.sweeps, shake, calm, kills: last.kills - at.kills };
    };
    await pressM(chrome);
    const muted = await sweepFor(60);
    const off = await sound();
    await pressM(chrome);
    const back = await sweepFor(60);
    const on = await sound();
    report('3 the sound key', muted.sweeps > 0 && muted.sounds === 0 && off.gain === 0 && back.sounds > 0 && on.gain > 0,
      `off: ${muted.sweeps} sweeps, ${muted.sounds} sounds, level ${off.gain}; on again: ${back.sounds} sounds`);

    // Reduced motion.
    const moving = await sweepFor(120);
    await chrome.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    await wait(200);
    await draw(30);
    const still = await sweepFor(120);
    await chrome.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: '' }] });
    report('4 reduced motion', moving.shake > 0 && still.calm && still.shake === 0 && still.kills > 0,
      `shake ${moving.shake.toFixed(3)} m without the setting; with it ${still.shake} m over ${still.kills} kills`);

    // A click during a hit pause.
    await wait(200);
    let paused = null;
    for (let tries = 0; tries < 10 && !paused; tries += 1) {
      const at = await gather(3);
      await startSweeping(at);
      for (let i = 0; i < 120; i += 1) {
        const next = await draw();
        if (next.pause > 0 && next.state === 0) { paused = next; break; }
      }
      await stopSweeping();
    }
    if (!paused) throw new Error('no hit pause came');
    // On bare ground, so that the click is a place to run to and no attack: the
    // spot, a few metres from Bob, that is farthest from every bug.
    const places = [];
    for (let turn = 0; turn < 16; turn += 1) {
      const x = paused.x + Math.cos(turn * Math.PI / 8) * 4 * UNIT;
      const y = paused.y + Math.sin(turn * Math.PI / 8) * 4 * UNIT;
      if (x < UNIT || y < UNIT || x > ARENA - UNIT || y > ARENA - UNIT) continue;
      places.push({ x, y, room: Math.min(...paused.enemies.map((e) => Math.hypot(e.x - x, e.y - y))) });
    }
    const bare = places.sort((a, b) => b.room - a.room)[0];
    await click(chrome, ...onScreen(paused, bare.x, bare.y));
    const during = await draw();
    let after = during;
    let pictures = 1;
    while (pictures < 30 && after.tick === paused.tick) { after = await draw(); pictures += 1; }
    report('5 a click during a hit pause', during.tick === paused.tick && during.goalX === paused.goalX
      && after.tick > paused.tick && Math.hypot(after.goalX - bare.x, after.goalY - bare.y) < UNIT / 2,
    `held at tick ${paused.tick} with ${paused.pause.toFixed(0)} ms to go; taken at tick ${after.tick}, `
      + `${pictures} pictures later; target ${after.goalX},${after.goalY} for a click at `
      + `${bare.x.toFixed(0)},${bare.y.toFixed(0)}`);

    // The same inputs through the rules alone, which have no feel code.
    const end = decode(await chrome.run('window.game.state()'));
    const text = await chrome.run('window.game.record()');
    writeFileSync(`${out}/fight-live.json`, text);
    const last = JSON.parse(text).expect.at(-1);
    const replayed = spawnSync(process.execPath, ['tools/parity.mjs', '--crowd', out], { cwd: ROOT, encoding: 'utf8' });
    report('6 the same fight without the feel', replayed.status === 0 && last.tick === end.tick
      && last.fingerprint === end.print && end.holds > 0,
    `live ${end.print} at tick ${end.tick} after ${end.holds} hit pauses and ${end.kills} kills; `
      + `the rules alone, on the recording: ${replayed.status === 0 ? 'the same' : replayed.stdout + replayed.stderr}`);
    report('errors', chrome.errors.length === 0, chrome.errors.join(' | ') || 'none');
  } finally {
    await chrome.close();
  }
}

// --- events -----------------------------------------------------------------

async function events(base) {
  const chrome = await startChrome();
  try {
    const asked = [];
    chrome.listen((method, params) => {
      if (method === 'Network.requestWillBeSent') asked.push(params.request.url);
      if (method === 'Network.webSocketCreated') asked.push(params.url);
    });
    await chrome.send('Network.enable');
    await open(chrome, base, '?arena=1');
    await wait(800);
    await click(chrome, 700, 300);
    await wait(800);
    await pressM(chrome);
    await wait(500);
    await chrome.goto(`${base}counts.html`);
    const stored = JSON.parse(await chrome.run("localStorage.getItem('arpg-blood.counts') ?? '{}'"));
    const found = (name) => (stored.recent ?? []).filter((e) => e.event === name);
    const rate = found('frame_rate_sampled');
    const toggled = found('sound_toggled');
    report('frame_rate_sampled', rate.length === 1 && rate[0].props.average_fps > 0 && rate[0].props.duration_ms > 0,
      JSON.stringify(rate.map((e) => e.props)));
    report('sound_toggled', toggled.length === 1 && toggled[0].props.on === false,
      JSON.stringify(toggled.map((e) => e.props)));
    const elsewhere = asked.filter((url) => !url.startsWith(base) && !url.startsWith('data:'));
    report('nothing sent out', asked.length > 0 && elsewhere.length === 0,
      `${asked.length} requests, all to this Mac${elsewhere.length ? `; NOT: ${elsewhere.join(' ')}` : ''}`);
    report('errors', chrome.errors.length === 0, chrome.errors.join(' | ') || 'none');
  } finally {
    await chrome.close();
  }
}

const CASES = { smooth, feedback, events };
const asked = process.argv[2];
const usage = (why = '') => {
  console.error(`use: node tools/check-feel.mjs smooth [${TAKE_SCREEN}]|feedback|events${why}`);
  process.exit(1);
};
if (!Object.hasOwn(CASES, asked ?? '')) usage();
const more = process.argv.slice(3);
if (asked === 'smooth') {
  try {
    takeScreen = screenAsked(more);
  } catch (error) {
    usage(` (${error.message})`);
  }
} else if (more.length) usage();
const built = spawnSync('bash', ['tools/build.sh'], { cwd: ROOT, stdio: 'inherit' });
if (built.status !== 0) process.exit(1);
const server = await serve(`${ROOT}build/web`);
try {
  await CASES[asked](address(server));
} finally {
  server.close();
}
process.exitCode = failed === 0 ? 0 : 1;
