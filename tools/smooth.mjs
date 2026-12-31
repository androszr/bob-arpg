// The smoothness run of the arena and of the great hall, for
// tools/check-feel.mjs and tools/check-dungeon.mjs: three runs of one loop
// inside the page, hidden or on the screen. Hidden, each picture is finished as
// fast as this Mac can and the screen's own rate is not measured. On the screen
// (only when the command asked for it) a window is opened and pulled to the
// front, and the pictures follow the display.
import { execFileSync, spawn } from 'node:child_process';
import { judgeSmooth } from './check-rules.mjs';
import { startChrome, unlessGone } from './chrome.mjs';

const WIDTH = 1600;
const HEIGHT = 1000;
// On the screen, by the clock; hidden, by pictures.
const WARM_MS = 3000;
const COUNT_MS = 20000;
const WARM_PICTURES = 180;
const COUNT_PICTURES = 1200;
// The kinds of input, src/web/input.blood.
const IN = {
  down: 1, move: 2, up: 3, dashDown: 4, dashUp: 5, flareDown: 9, flareUp: 10, standDown: 11, standUp: 12,
};

// --- this Mac ----------------------------------------------------------------

const read = (command, args) => execFileSync(command, args, { encoding: 'utf8' }).trim();
const locked = () => /CGSSessionScreenIsLocked<\/key>\s*<true\/>/.test(
  read('/usr/sbin/ioreg', ['-n', 'Root', '-d1', '-a']));
const asleep = () => /Display Asleep: Yes/.test(read('/usr/sbin/system_profiler', ['SPDisplaysDataType']));

// The graphics Chrome draws the game with, which must be this Mac's chip.
export async function graphics(chrome) {
  const chip = read('/usr/sbin/sysctl', ['-n', 'machdep.cpu.brand_string']);
  const name = await chrome.run(`(() => {
    const gl = window.game.context();
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    return gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER);
  })()`);
  if (!name.includes(chip) || /swiftshader|software|llvmpipe/i.test(name)) {
    throw new Error(`the graphics Chrome uses are not this Mac's ${chip}: ${name}`);
  }
  return name;
}

// --- the loop inside the page ------------------------------------------------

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

// The fight, told by the rules' tick so that each run is told the same: a second
// of standing sweeps out of every four, a turn further each time, and a flare
// every eight seconds; in the arena (`dashes`) also a dash there and back now and
// then. On the screen the next picture comes when the display asks for it, and
// the counting goes by the clock. Hidden it comes from a message to ourselves,
// page time moves one tick a picture, one pixel is read back so that the picture
// is finished, and the counting goes by pictures.
export function pageLoop({ dashes, onScreen, warmMs = WARM_MS, countMs = COUNT_MS }) {
  return `new Promise((done) => {
  const IN = ${JSON.stringify(IN)};
  const onScreen = ${onScreen};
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
      if (${Boolean(dashes)} && asked % 600 === 420) {
        game.input(IN.move, ...toward(Math.floor(asked / 600) * Math.PI, 90));
        game.input(IN.dashDown, 0, 0);
        game.input(IN.dashUp, 0, 0);
      }
    }
  };
  const gaps = [], ours = [], browser = [], inside = [], lying = [];
  const gl = game.context();
  const pixel = new Uint8Array(4);
  const channel = new MessageChannel();
  const next = () => (onScreen ? requestAnimationFrame(step) : channel.port2.postMessage(0));
  let first, last, from, simulated = 0, pictures = 0;
  let hidden = false, holds = 0, kills = 0, starts = 0, latest = performance.now();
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
  const step = (stamp) => {
    latest = performance.now();
    hidden ||= document.visibilityState !== 'visible';
    give();
    const times = game.draw(onScreen ? stamp : (simulated += 1000 / 60));
    if (!onScreen) gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
    const now = onScreen ? stamp : performance.now();
    const a = game.state();
    tick = a[1];
    first ??= now;
    pictures += 1;
    if (onScreen ? now - first >= ${warmMs} : pictures > ${WARM_PICTURES}) {
      if (from === undefined) from = now;
      else {
        gaps.push(now - last);
        ours.push(times.blood);
        browser.push(times.browser);
        inside.push(a[33]);
        const tail = 43 + 5 * a[42];
        // After the feel's twelve: how many places, each find, the most life.
        lying.push(a[tail + 14 + a[tail + 12]]);
        kills = a[34];
        holds = a[tail + 8] ?? 0;
        starts = a[tail + 11] ?? 0;
      }
    }
    last = now;
    if (from !== undefined && (onScreen ? now - from >= ${countMs} : gaps.length >= ${COUNT_PICTURES})) return end(false);
    next();
  };
  channel.port1.onmessage = () => step();
  next();
})`;
}

// --- the three runs ----------------------------------------------------------

async function open(chrome, url) {
  await chrome.goto(url);
  await unlessGone(chrome.run('window.ready'), chrome.gone);
}

// One run: its figures, or a word for why there are none.
async function one(base, { scene, dashes, press, onScreen, look }) {
  const chrome = await startChrome(onScreen
    ? { window: 'measure', args: ['--window-position=0,0', `--window-size=${WIDTH},${HEIGHT + 100}`] }
    : { args: ['--disable-frame-rate-limit', '--disable-gpu-vsync'] });
  try {
    let hz;
    if (onScreen) {
      await open(chrome, `${base}?bodies=0&freeze=0`);
      await chrome.run('window.game.stop()');
      await chrome.front();
      hz = await chrome.run(DISPLAY);
    } else {
      await chrome.send('Emulation.setDeviceMetricsOverride',
        { width: WIDTH, height: HEIGHT, deviceScaleFactor: 2, mobile: false });
    }
    await open(chrome, `${base}${scene}`);
    if (!onScreen) await graphics(chrome);
    await chrome.run(`(window.game.stop(), window.game.setSize(${WIDTH}, ${HEIGHT}), `
      + `window.game.draw(${onScreen ? 'performance.now()' : '0'}))`);
    // A dungeon's look is asked before counting (src/web/input.blood, INPUT_LOOK).
    if (look) await chrome.run(`window.game.input(32, ${look}, 0)`);
    // The first press, so that the sound plays while we measure.
    if (press) {
      const at = { x: WIDTH / 2, y: 400, button: 'left', clickCount: 1 };
      await chrome.send('Input.dispatchMouseEvent', { ...at, type: 'mouseMoved', button: 'none', buttons: 0 });
      await chrome.send('Input.dispatchMouseEvent', { ...at, type: 'mousePressed', buttons: 1 });
      await chrome.send('Input.dispatchMouseEvent', { ...at, type: 'mouseReleased', buttons: 0 });
    }
    const got = await chrome.run(pageLoop({ dashes, onScreen }));
    if (chrome.errors.length) throw new Error(chrome.errors.join(' | '));
    const slept = onScreen && (locked() || asleep());
    if (got.stopped || got.hidden || slept) {
      const why = got.hidden ? 'the window was hidden' : got.stopped ? 'pictures stopped for 2 s' : 'the screen slept';
      return { not: why };
    }
    return { ...got, hz };
  } finally {
    await chrome.close();
  }
}

// Three runs of `scene`, a line for each, then what tools/check-rules.mjs makes
// of them, told to `report`. `feel` also prints what only the feel check counts.
export async function smooth(base, { scene, dashes = false, press = false, finds = false, feel = false, look = 0, onScreen, report }) {
  if (onScreen && (locked() || asleep())) {
    report('smooth', false, 'NOT MEASURED: the screen is locked or the display asleep');
    return;
  }
  const power = read('/usr/bin/pmset', ['-g', 'batt']).split('\n')[0].replace(/^Now drawing from /, '');
  // macOS writes `lowpowermode 0|1`, or `powermode 0|1|2` where a Mac also has
  // a high power mode.
  const mode = read('/usr/bin/pmset', ['-g']).match(/\b(?:low)?powermode\s+(\d+)/)?.[1];
  const means = { 0: 'normal', 1: 'low power', 2: 'high power' }[mode] ?? 'unknown';
  console.log(`power ${power}, power mode ${means}`);
  if (onScreen) console.log('This run takes the screen and the keyboard for about two minutes: leave this Mac alone.');
  else console.log('Hidden: no window opens.');
  // Keeps this Mac awake, and its display too when the display is measured.
  const awake = spawn('/usr/bin/caffeinate', [onScreen ? '-di' : '-i', '-w', String(process.pid)], { stdio: 'ignore' });
  const runs = [];
  try {
    for (let n = 1; n <= 3; n += 1) {
      const got = await one(base, { scene, dashes, press, onScreen, look });
      if (got.not) {
        report('smooth', false, `run ${n} NOT MEASURED: ${got.not}`);
        return;
      }
      runs.push(got);
      const pace = onScreen
        ? `${got.fps.toFixed(1)} pictures a second; 99th percentile between pictures ${got.gap99.toFixed(1)} ms, `
          + `${(got.within * 100).toFixed(2)}% within 18 ms`
        : `${got.fps.toFixed(1)} finished a second, hidden; 99th percentile between finished pictures `
          + `${got.gap99.toFixed(1)} ms, ${(got.within * 100).toFixed(2)}% within 18 ms`;
      console.log(`run ${n}: drawn ${got.canvas} pixels${onScreen ? `, display ${got.hz} Hz` : ''}; enemies in view `
        + `lowest ${got.inLow}, average ${got.inMean.toFixed(0)}; ${pace}`
        + (feel ? `; our code a picture ${got.ours.toFixed(2)} ms (99th ${got.ours99.toFixed(2)}), browser side `
          + `${got.browser.toFixed(2)} ms; ${got.kills} kills, ${got.holds} hit pauses, ${got.starts} sounds` : ''));
    }
  } finally {
    awake.kill();
  }
  const { lines, notes } = judgeSmooth(runs, { onScreen, finds });
  for (const { name, ok, detail } of lines) report(name, ok, detail);
  for (const note of notes) console.log(note);
}
