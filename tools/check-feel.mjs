// What a fight feels like, in Chrome. Builds first, serves build/web on
// 127.0.0.1 and starts Chrome with a throwaway profile inside build/.
//
//   node tools/check-feel.mjs smooth     pictures a second in a full crowd, three
//                                        runs of 20 s in a visible window
//   node tools/check-feel.mjs feedback   flash, sparks, sound, its key, reduced
//                                        motion, a click during a hit pause
//   node tools/check-feel.mjs events     the two counted events, nothing sent out
//
// Exit 0 or 1.
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { startChrome, unlessGone } from './chrome.mjs';
import { address, serve } from './serve.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const WIDTH = 1600;
const HEIGHT = 1000;
const WARM_MS = 3000;
const COUNT_MS = 20000;
const TICK_MS = 1000 / 60;
// What the first press may cost, in milliseconds.
const FIRST_PRESS_MS = 30;
const STALL_MS = 60;
const UNIT = 1024;
const ARENA = 40 * UNIT;
// The kinds of input, src/web/input.blood.
const IN = {
  down: 1, move: 2, up: 3, dashDown: 4, dashUp: 5, flareDown: 9, flareUp: 10, standDown: 11, standUp: 12,
};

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

const read = (command, args) => execFileSync(command, args, { encoding: 'utf8' }).trim();
const locked = () => /CGSSessionScreenIsLocked<\/key>\s*<true\/>/.test(
  read('/usr/sbin/ioreg', ['-n', 'Root', '-d1', '-a']));
const asleep = () => /Display Asleep: Yes/.test(read('/usr/sbin/system_profiler', ['SPDisplaysDataType']));

// The display's rate, from an empty page's own picture requests.
const DISPLAY = `new Promise((done) => {
  const gaps = [];
  let last;
  setTimeout(() => done(0), 5000);
  const step = (now) => {
    if (last !== undefined) gaps.push(now - last);
    last = now;
    if (gaps.length < 90) return requestAnimationFrame(step);
    done(Math.round(1000 / gaps.sort((a, b) => a - b)[45]));
  };
  requestAnimationFrame(step);
})`;

// The fight's inputs, by the rules' tick, so that each run is told the same: a
// second of standing sweeps out of every four, a turn further each time, a flare
// every eight seconds and a dash there and back now and then.
const MEASURE = `new Promise((done) => {
  const IN = ${JSON.stringify(IN)};
  const game = window.game;
  const middle = [game.canvas.clientWidth / 2, game.canvas.clientHeight / 2];
  const toward = (turn, far) => [middle[0] + far * Math.cos(turn), middle[1] + far * Math.sin(turn)];
  let tick = 0;
  let asked = -1;
  const give = () => {
    while (asked < tick) {
      asked += 1;
      const turn = Math.floor(asked / 240) * 1.9;
      if (asked % 240 === 0) {
        game.input(IN.standDown, 0, 0);
        game.input(IN.down, ...toward(turn, 220));
      }
      if (asked % 240 === 60) {
        game.input(IN.up, ...toward(turn, 220));
        game.input(IN.standUp, 0, 0);
      }
      if (asked % 480 === 150) game.input(IN.flareDown, ...toward(turn, 220));
      if (asked % 480 === 152) game.input(IN.flareUp, ...toward(turn, 220));
      if (asked % 600 === 420) {
        game.input(IN.move, ...toward(Math.floor(asked / 600) * Math.PI, 90));
        game.input(IN.dashDown, 0, 0);
        game.input(IN.dashUp, 0, 0);
      }
    }
  };
  const gaps = [], ours = [], browser = [], inside = [], lying = [];
  let first, last, from, hidden = false, holds = 0, kills = 0, starts = 0, latest = performance.now();
  const end = (stalled) => {
    clearInterval(watch);
    hidden ||= document.visibilityState !== 'visible';
    if (stalled || gaps.length === 0) return done({ stopped: true, hidden });
    const sorted = (a) => [...a].sort((x, y) => x - y);
    const at = (a, q) => sorted(a)[Math.min(a.length - 1, Math.floor(a.length * q))];
    done({
      hidden, pictures: gaps.length, fps: gaps.length / ((last - from) / 1000), gap99: at(gaps, 0.99),
      within: gaps.filter((g) => g <= 18).length / gaps.length,
      findsLow: Math.min(...lying), inLow: Math.min(...inside), inMean: inside.reduce((a, b) => a + b, 0) / inside.length,
      ours: at(ours, 0.5), ours99: at(ours, 0.99), browser: at(browser, 0.5), holds, kills, starts,
      canvas: game.canvas.width + 'x' + game.canvas.height,
    });
  };
  const watch = setInterval(() => { if (performance.now() - latest > 2000) end(true); }, 500);
  const step = (now) => {
    latest = performance.now();
    hidden ||= document.visibilityState !== 'visible';
    first ??= now;
    give();
    const times = game.draw(now);
    const a = game.state();
    tick = a[1];
    if (now - first >= ${WARM_MS}) {
      if (from === undefined) from = now;
      else {
        gaps.push(now - last);
        ours.push(times.blood);
        browser.push(times.browser);
        inside.push(a[33]);
        const tail = 43 + 5 * a[42];
        lying.push(a[tail + 16]);
        kills = a[34];
        holds = a[tail + 8] ?? 0;
        starts = a[tail + 11] ?? 0;
      }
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
  const power = read('/usr/bin/pmset', ['-g', 'batt']).split('\n')[0].replace(/^Now drawing from /, '');
  // macOS writes `lowpowermode 0|1`, or `powermode 0|1|2` where a Mac also has
  // a high power mode.
  const mode = read('/usr/bin/pmset', ['-g']).match(/\b(?:low)?powermode\s+(\d+)/)?.[1];
  const means = { 0: 'normal', 1: 'low power', 2: 'high power' }[mode] ?? 'unknown';
  console.log(`power ${power}, power mode ${means}`);
  const awake = spawn('/usr/bin/caffeinate', ['-di', '-w', String(process.pid)], { stdio: 'ignore' });
  const runs = [];
  try {
    for (let n = 1; n <= 3; n += 1) {
      const chrome = await startChrome({
        headless: false, args: ['--window-position=0,0', `--window-size=${WIDTH},${HEIGHT + 100}`],
      });
      try {
        await chrome.goto(`${base}?bodies=0&freeze=0`);
        await chrome.run('window.ready.then(() => window.game.stop())');
        await chrome.send('Page.bringToFront');
        const hz = await chrome.run(DISPLAY);
        await open(chrome, base, '?measure=1');
        await chrome.run(`(window.game.stop(), window.game.setSize(${WIDTH}, ${HEIGHT}), window.game.draw(performance.now()))`);
        // The first press, so that the sound plays while we measure.
        await click(chrome, WIDTH / 2, 400);
        const got = await chrome.run(MEASURE);
        if (chrome.errors.length) throw new Error(chrome.errors.join(' | '));
        if (got.stopped || got.hidden || locked() || asleep()) {
          const why = got.hidden ? 'the window was hidden' : got.stopped ? 'pictures stopped for 2 s' : 'the screen slept';
          report('smooth', false, `run ${n} NOT MEASURED: ${why}`);
          return;
        }
        runs.push(got);
        console.log(`run ${n}: drawn ${got.canvas} pixels, display ${hz} Hz; enemies in view lowest ${got.inLow}, `
          + `average ${got.inMean.toFixed(0)}; ${got.fps.toFixed(1)} pictures a second; 99th percentile between `
          + `pictures ${got.gap99.toFixed(1)} ms, ${(got.within * 100).toFixed(2)}% within 18 ms; our code a `
          + `picture ${got.ours.toFixed(2)} ms (99th ${got.ours99.toFixed(2)}), browser side ${got.browser.toFixed(2)} ms; `
          + `${got.kills} kills, ${got.holds} hit pauses, ${got.starts} sounds`);
      } finally {
        await chrome.close();
      }
    }
  } finally {
    awake.kill();
  }
  const middle = [...runs].sort((a, b) => a.fps - b.fps)[1];
  report('crowd', middle.inLow >= 100, `middle run never fewer than ${middle.inLow} enemies in view`);
  report('finds', middle.findsLow >= 6, `middle run never fewer than ${middle.findsLow} finds on the ground, every move change on`);
  report('rate', Math.round(middle.fps) >= 60, `middle run ${Math.round(middle.fps)} pictures a second`);
  report('steady', middle.within >= 0.99, `${(middle.within * 100).toFixed(2)}% of pictures within 18 ms`);
  console.log(`aim 120: ${Math.round(middle.fps) >= 120 ? 'met' : 'not met'}`);
}

// --- feedback ---------------------------------------------------------------

// The page stopped, and drawn from here a tick at a time, so that each picture
// can be asked what it showed.
async function feedback(base) {
  const out = `${ROOT}build/feel-check`;
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  const chrome = await startChrome();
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
    // still.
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
if (!Object.hasOwn(CASES, asked ?? '')) {
  console.error('use: node tools/check-feel.mjs smooth|feedback|events');
  process.exit(1);
}
const built = spawnSync('bash', ['tools/build.sh'], { cwd: ROOT, stdio: 'inherit' });
if (built.status !== 0) process.exit(1);
const server = await serve(`${ROOT}build/web`);
try {
  await CASES[asked](address(server));
} finally {
  server.close();
}
process.exitCode = failed === 0 ? 0 : 1;
