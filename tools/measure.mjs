// Pictures a second in Chrome on this Mac. Builds first.
//
//   node tools/measure.mjs               100, 300, 600 and 1,200 bodies
//   node tools/measure.mjs --bodies 300  one size
//   ... --take-the-screen                Run A too: it opens a window and takes
//                                        the screen and keyboard, so only the
//                                        person asks for it
//
// Run A: a visible window at the display's own rate. Run B: no window, Chrome's
// rate limit off, each picture finished by reading one pixel. The canvas is
// 1600 by 1000 at the display's pixel density. Run A is made only when asked for.
// Exits 1 unless 300 bodies (or the size asked for) pass: Run A averages at
// least 59.5 with a 99th percentile gap of at most 20 ms and Run B averages at
// least 60; if Run A was not asked for, the screen is locked or asleep, or the
// window hidden, Run A is not measured and Run B alone must reach 90. Pictures
// that stop for any other reason fail the run.
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { HIDDEN_NOTE, passes, runA } from './check-rules.mjs';
import { startChrome, TAKE_SCREEN } from './chrome.mjs';
import { address, serve } from './serve.mjs';
import { graphics } from './smooth.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const WIDTH = 1600;
const HEIGHT = 1000;
const WARM_MS = 5000;
const COUNT_MS = 20000;

const { values: options } = parseArgs({
  options: { bodies: { type: 'string' }, 'take-the-screen': { type: 'boolean' } },
});
const onScreen = options['take-the-screen'] === true;
const sizes = options.bodies === undefined ? [100, 300, 600, 1200] : [Number(options.bodies)];
if (!sizes.every((n) => Number.isInteger(n) && n >= 0 && n <= 5000)) {
  console.error('measure: --bodies is a whole number up to 5000');
  process.exit(1);
}
const gate = options.bodies === undefined ? 300 : sizes[0];

const built = spawnSync('bash', ['tools/build.sh'], { cwd: ROOT, stdio: 'inherit' });
if (built.status !== 0) process.exit(1);

const read = (command, args) => execFileSync(command, args, { encoding: 'utf8' }).trim();
const chip = read('/usr/sbin/sysctl', ['-n', 'machdep.cpu.brand_string']);
const power = read('/usr/bin/pmset', ['-g', 'batt']).split('\n')[0].replace(/^Now drawing from /, '');
const locked = () => /CGSSessionScreenIsLocked<\/key>\s*<true\/>/.test(
  read('/usr/sbin/ioreg', ['-n', 'Root', '-d1', '-a']));
const asleep = () => /Display Asleep: Yes/.test(
  read('/usr/sbin/system_profiler', ['SPDisplaysDataType']));
const screen = (hidden = false) => ({ locked: locked(), asleep: asleep(), hidden });

// Keeps this Mac awake while we measure, and its display too for Run A.
const awake = spawn('/usr/bin/caffeinate', [onScreen ? '-di' : '-i', '-w', String(process.pid)], { stdio: 'ignore' });

const server = await serve(`${ROOT}build/web`);

const PAGE = `
  window.summary = (gaps, blood, browser, seconds) => {
    const sorted = (a) => [...a].sort((x, y) => x - y);
    const at = (a, q) => sorted(a)[Math.min(a.length - 1, Math.floor(a.length * q))];
    return {
      fps: gaps.length / seconds, gap99: at(gaps, 0.99), over20: gaps.filter((g) => g > 20).length,
      pictures: gaps.length, blood: at(blood, 0.5), browser: at(browser, 0.5),
    };
  };
`;

// Run A, inside the page: the game's own loop is stopped and drawn from ours, so
// each picture's times are known.
const VISIBLE = `new Promise((done) => {
  const gaps = [], blood = [], browser = [];
  let first, last, from, hidden = false, latest = performance.now();
  const end = (stalled) => {
    clearInterval(watch);
    hidden ||= document.visibilityState !== 'visible';
    if (stalled || gaps.length === 0) return done({ stopped: true, hidden });
    done({ ...window.summary(gaps, blood, browser, (last - from) / 1000), hidden });
  };
  const watch = setInterval(() => { if (performance.now() - latest > 2000) end(true); }, 500);
  const step = (now) => {
    latest = performance.now();
    hidden ||= document.visibilityState !== 'visible';
    first ??= now;
    const times = window.game.draw(now);
    if (now - first >= ${WARM_MS}) {
      if (from === undefined) from = now;
      else { gaps.push(now - last); blood.push(times.blood); browser.push(times.browser); }
    }
    last = now;
    if (from !== undefined && now - from >= ${COUNT_MS}) return end(false);
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
})`;

// Run B: as fast as the Mac allows. Page time moves one tick a picture, so every
// picture pays for a tick of the rules.
const UNBOUND = `new Promise((done) => {
  const gaps = [], blood = [], browser = [];
  const gl = window.game.context();
  const pixel = new Uint8Array(4);
  const channel = new MessageChannel();
  const start = performance.now();
  let simulated = 0, last, from;
  channel.port1.onmessage = () => {
    simulated += 1000 / 60;
    const times = window.game.draw(simulated);
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
    const now = performance.now();
    if (now - start >= ${WARM_MS}) {
      if (from === undefined) from = now;
      else { gaps.push(now - last); blood.push(times.blood); browser.push(times.browser); }
    }
    last = now;
    if (from !== undefined && now - from >= ${COUNT_MS}) return done(window.summary(gaps, blood, browser, (now - from) / 1000));
    channel.port2.postMessage(0);
  };
  channel.port2.postMessage(0);
})`;

// The display's rate, from an empty page's own picture requests.
const DISPLAY = `new Promise((done) => {
  const gaps = [];
  let last;
  setTimeout(() => done({ stopped: true, hidden: document.visibilityState !== 'visible' }), 4000);
  const step = (now) => {
    if (last !== undefined) gaps.push(now - last);
    last = now;
    if (gaps.length < 60) return requestAnimationFrame(step);
    done({ hz: Math.round(1000 / gaps.sort((a, b) => a - b)[30]) });
  };
  requestAnimationFrame(step);
})`;

async function open(chrome, bodies) {
  await chrome.goto(`${address(server)}?bodies=${bodies}`);
  await chrome.run(`(async () => {
    await window.ready;
    window.game.stop();
    window.game.setSize(${WIDTH}, ${HEIGHT});
    ${PAGE}
    window.game.draw(0);
  })()`);
}

const facts = () => `({ inner: innerWidth + 'x' + innerHeight, density: devicePixelRatio,
  canvas: window.game.canvas.width + 'x' + window.game.canvas.height })`;

async function visible(bodies) {
  if (!onScreen) return runA({ stopped: true }, { asked: false });
  const before = screen();
  if (before.locked || before.asleep) return runA({ stopped: true }, before);
  const chrome = await startChrome({
    window: 'measure', args: ['--window-position=0,0', `--window-size=${WIDTH},${HEIGHT + 100}`],
  });
  try {
    await chrome.goto(address(server) + '?bodies=0&freeze=0');
    await chrome.run('window.ready.then(() => window.game.stop())');
    await chrome.front();
    const display = await chrome.run(DISPLAY);
    if (display.stopped) return runA(display, screen(display.hidden));
    await open(chrome, bodies);
    const renderer = await graphics(chrome);
    const result = await chrome.run(VISIBLE);
    if (chrome.errors.length) throw new Error(chrome.errors.join(' | '));
    const counted = runA(result, screen(result.hidden));
    if (counted.failed || counted.notMeasured) return counted;
    return { ...counted, display: display.hz, renderer, ...await chrome.run(facts()) };
  } finally {
    await chrome.close();
  }
}

async function unbound(bodies, density) {
  const chrome = await startChrome({ args: ['--disable-frame-rate-limit', '--disable-gpu-vsync'] });
  try {
    await chrome.send('Emulation.setDeviceMetricsOverride',
      { width: WIDTH, height: HEIGHT, deviceScaleFactor: density, mobile: false });
    await open(chrome, bodies);
    const renderer = await graphics(chrome);
    const result = await chrome.run(UNBOUND);
    if (chrome.errors.length) throw new Error(chrome.errors.join(' | '));
    return { ...result, renderer, ...await chrome.run(facts()) };
  } finally {
    await chrome.close();
  }
}

const ms = (n) => n.toFixed(2);
const times = (r) => `Blood ${ms(r.blood)} ms, browser side ${ms(r.browser)} ms (medians)`;
let passed = false;
let stopped = false;
try {
  console.log(`measure: ${chip}, power ${power}`);
  if (onScreen) {
    console.log(`This run takes the screen and the keyboard for about ${sizes.length * 30} seconds: leave this Mac alone.`);
  }
  let density = 2;
  for (const bodies of sizes) {
    const a = await visible(bodies);
    if (a.density) density = a.density;
    const b = await unbound(bodies, density);
    console.log(`\n${bodies} bodies`);
    if (a.failed) {
      stopped = true;
      console.log(`  Run A: FAILED (${a.failed})`);
    } else if (a.notMeasured) {
      console.log(`  Run A: not measured (${a.notMeasured})`);
    } else {
      console.log(`  Run A: ${a.fps.toFixed(1)} pictures a second, 99th percentile gap ${ms(a.gap99)} ms, `
        + `${a.over20} gaps over 20 ms of ${a.pictures}; ${times(a)}; window ${a.inner}, canvas ${a.canvas}, `
        + `density ${a.density}, display ${a.display} Hz`);
    }
    console.log(`  Run B: ${b.fps.toFixed(1)} finished a second, hidden, 99th percentile gap ${ms(b.gap99)} ms; `
      + `${times(b)}; canvas ${b.canvas}, density ${b.density}`);
    console.log(`  graphics: ${b.renderer}`);
    if (bodies === gate) passed = passes(a, b);
  }
  if (!onScreen) console.log(`\n${HIDDEN_NOTE}`);
  passed &&= !stopped;
  console.log(`\n${gate} bodies: ${passed ? 'passed' : 'FAILED'}`);
} finally {
  server.close();
  awake.kill();
}
process.exitCode = passed ? 0 : 1;
