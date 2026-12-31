// How long the graphics chip takes for one picture of the game, and what that
// leaves for more (docs/look.md, "What each part costs"). By hand, in a hidden
// muted Chrome that opens no window:
//
//   node tools/chip-time.mjs
//
// The chip's own clock counts overlapping work on this Mac, so it is not used.
// Instead the page's time stands still and one picture is drawn 1, 2, 4 and 8
// times, finished by reading one spot back: the slope of the straight line
// through the four medians is the time of one picture. Four scenes, three runs
// each (the middle one counts), and the slowest look once more without the
// glow. Exit 0 once every scene is timed or said not to be, 1 on a failure.
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { loadavg } from 'node:os';
import { fileURLToPath } from 'node:url';
import { startChrome, unlessGone } from './chrome.mjs';
import { address, serve } from './serve.mjs';
import { graphics } from './smooth.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const WIDTH = 1600;
const HEIGHT = 1000;
const WARM = 150;
const ROUNDS = 60;
export const TIMES = [1, 2, 4, 8];
const FEWEST_BUGS = 130;
// A point further than this share of the line from it: no straight line.
const OFF_MOST = 0.15;
// The chip's use above which this Mac is busy, and how long that is waited out.
const BUSY_ABOVE = 20;
const WAIT_MOST_MS = 10 * 60 * 1000;
// The time the chip may take for a picture, and what each addition needs.
const CHIP_BUDGET = 6.5;
const NEEDS = [0.2, 0.3, 0.4];
export const ROWS = ['Finds on the floor', 'New monsters, first three', 'New monsters, other three'];
const SCENES = [
  { name: 'arena', query: '?measure=1', look: 0 },
  { name: 'Cellars', query: '?dungeon=1&measure=1', look: 1 },
  { name: 'Roots', query: '?dungeon=1&measure=1', look: 2 },
  { name: 'Comb', query: '?dungeon=1&measure=1', look: 3 },
];

// --- the numbers ---------------------------------------------------------------

export const median = (values) => {
  const sorted = [...values].sort((a, b) => a - b);
  const half = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[half] : (sorted[half - 1] + sorted[half]) / 2;
};

// The straight line through [n, ms] points, by least squares.
export function lineThrough(points) {
  const count = points.length;
  const meanX = points.reduce((sum, [x]) => sum + x, 0) / count;
  const meanY = points.reduce((sum, [, y]) => sum + y, 0) / count;
  const slope = points.reduce((sum, [x, y]) => sum + (x - meanX) * (y - meanY), 0)
    / points.reduce((sum, [x]) => sum + (x - meanX) ** 2, 0);
  const base = meanY - slope * meanX;
  const off = Math.max(...points.map(([x, y]) => Math.abs(y - (base + slope * x)) / Math.abs(base + slope * x)));
  return { slope, base, off };
}

// The chip's time for one picture, or why there is none. `ours` is what our own
// code took for a picture, which must not be what the line shows.
export function judgeLine(points, ours) {
  const line = lineThrough(points);
  if (!(line.slope > 0) || !(line.off <= OFF_MOST)) {
    return { not: `a point lies ${(line.off * 100).toFixed(0)}% off the line` };
  }
  if (ours > line.slope / 2) {
    return { not: `our code took ${ours.toFixed(2)} ms, over half the chip's ${line.slope.toFixed(2)} ms` };
  }
  return { ms: line.slope };
}

// The middle of the runs that were measured; two refused of three refuse all.
export function middleRun(runs) {
  const good = runs.filter((run) => run.not === undefined).sort((a, b) => a.ms - b.ms);
  if (good.length < 2) return runs.find((run) => run.not !== undefined);
  return good[Math.floor(good.length / 2)];
}

// What fits beside the slowest scene. A busy or unmeasured one settles nothing.
export function roomOf(slowest, busy = false) {
  const room = slowest === null ? null : Math.round((CHIP_BUDGET - slowest) * 10) / 10;
  const settled = room !== null && !busy;
  return { room, verdicts: NEEDS.map((need) => (!settled ? 'not settled' : room >= need - 1e-9 ? 'yes' : 'no')) };
}

// The chip's use in 100, out of ioreg's words, or null.
export function utilization(text) {
  const found = /"Device Utilization %"=(\d+)/.exec(text);
  return found ? Number(found[1]) : null;
}

// --- this Mac ------------------------------------------------------------------

const read = (command, args) => execFileSync(command, args, { encoding: 'utf8' }).trim();
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
let waited = 0;

// Waits for a quiet chip, with no Chrome of ours open. Answers whether it is
// busy still, after the whole run's waiting is used up.
async function busyChip() {
  for (;;) {
    await wait(3000);
    const readings = [];
    for (let i = 0; i < 5; i += 1) {
      if (i > 0) await wait(1000);
      const value = utilization(read('/usr/sbin/ioreg', ['-r', '-d', '1', '-w', '0', '-c', 'IOAccelerator']));
      if (value === null) throw new Error('ioreg says nothing of the chip');
      readings.push(value);
    }
    const mean = readings.reduce((a, b) => a + b, 0) / readings.length;
    if (mean <= BUSY_ABOVE) return false;
    if (waited >= WAIT_MOST_MS) return true;
    console.log(`the chip is ${mean.toFixed(0)}% busy with other work; waiting`);
    await wait(30000);
    waited += 37000;
  }
}

// --- one run in the page -------------------------------------------------------

const LOOP = `(() => {
  const game = window.game;
  const gl = game.context();
  const pixel = new Uint8Array(4);
  const finish = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
  let now = 0;
  const step = () => { now += 1000 / 60; return game.draw(now); };
  for (let i = 0; i < ${WARM}; i += 1) { step(); finish(); }
  const took = ${JSON.stringify(TIMES)}.map(() => []);
  const ours = [];
  for (let round = 0; round < ${ROUNDS}; round += 1) {
    ${JSON.stringify(TIMES)}.forEach((n, at) => {
      step();
      finish();
      const from = performance.now();
      for (let i = 0; i < n; i += 1) ours.push(game.draw(now).blood);
      finish();
      took[at].push(performance.now() - from);
    });
  }
  return { took, ours, bugs: game.state()[33], canvas: game.canvas.width + 'x' + game.canvas.height };
})()`;

async function one(base, scene, glow) {
  const chrome = await startChrome({ args: ['--disable-frame-rate-limit', '--disable-gpu-vsync'] });
  try {
    await chrome.send('Emulation.setDeviceMetricsOverride',
      { width: WIDTH, height: HEIGHT, deviceScaleFactor: 2, mobile: false });
    await chrome.goto(`${base}${scene.query}${glow ? '' : '&glow=0'}`);
    await unlessGone(chrome.run('window.ready'), chrome.gone);
    const chip = await graphics(chrome);
    await chrome.run(`(window.game.stop(), window.game.setSize(${WIDTH}, ${HEIGHT}), window.game.draw(0))`);
    if (scene.look) await chrome.run(`window.game.input(32, ${scene.look}, 0)`);
    const got = await chrome.run(LOOP);
    if (chrome.errors.length) throw new Error(chrome.errors.join(' | '));
    return { ...got, chip };
  } finally {
    await chrome.close();
  }
}

// Three runs of a scene, the middle one's figure.
async function timed(base, scene, glow = true) {
  const busy = await busyChip();
  const runs = [];
  let bugs = Infinity;
  for (let n = 1; n <= 3; n += 1) {
    const got = await one(base, scene, glow);
    bugs = Math.min(bugs, got.bugs);
    const ours = median(got.ours);
    const points = TIMES.map((count, at) => [count, median(got.took[at])]);
    const run = judgeLine(points, ours);
    // Each count's quietest tenth, for a busy Mac.
    const quiet = lineThrough(TIMES.map((count, at) => [count,
      [...got.took[at]].sort((a, b) => a - b)[Math.floor(got.took[at].length / 10)]])).slope;
    runs.push({ ...run, quiet, ours });
    console.log(`${scene.name}${glow ? '' : ' without glow'} run ${n}: ${got.canvas} pixels, ${got.bugs} bugs in view, `
      + `medians ${points.map(([count, ms]) => `${count}: ${ms.toFixed(1)}`).join(', ')} ms, our code ${ours.toFixed(2)} ms; `
      + `${run.not ? `NOT MEASURED: ${run.not}` : `${run.ms.toFixed(2)} ms a picture`}`);
  }
  const middle = middleRun(runs);
  const quiet = median(runs.map((run) => run.quiet));
  const row = { name: scene.name, busy, bugs, ms: middle.not ? null : middle.ms, not: middle.not, quiet };
  console.log(`${row.name}${glow ? '' : ' without glow'}: ${row.ms === null ? `NOT MEASURED: ${row.not}` : `${row.ms.toFixed(2)} ms`}`
    + `${busy ? `  BUSY (quietest tenth ${quiet.toFixed(2)} ms)` : ''}, bugs in view ${bugs}`);
  return row;
}

async function main() {
  const built = spawnSync('bash', ['tools/build.sh'], { cwd: ROOT, stdio: 'inherit' });
  if (built.status !== 0) return 1;
  console.log('Hidden: no window opens.');
  console.log(`${read('/usr/sbin/sysctl', ['-n', 'machdep.cpu.brand_string'])}, `
    + `${read('/usr/bin/pmset', ['-g', 'batt']).split('\n')[0]}, load ${loadavg().map((v) => v.toFixed(1)).join(' ')}, `
    + `commit ${read('/usr/bin/git', ['-C', ROOT, 'rev-parse', '--short', 'HEAD'])}, `
    + `${WIDTH} by ${HEIGHT} at density 2`);
  const awake = spawn('/usr/bin/caffeinate', ['-i', '-w', String(process.pid)], { stdio: 'ignore' });
  const server = await serve(`${ROOT}build/web`);
  try {
    const rows = [];
    for (const scene of SCENES) rows.push(await timed(address(server), scene));
    const measured = rows.filter((row) => row.ms !== null);
    const looks = measured.filter((row) => row.name !== 'arena').sort((a, b) => b.ms - a.ms);
    if (looks.length > 0) {
      const slow = SCENES.find((scene) => scene.name === looks[0].name);
      const bare = await timed(address(server), slow, false);
      if (bare.ms !== null) console.log(`the glow costs ${(looks[0].ms - bare.ms).toFixed(2)} ms in the ${slow.name}`);
    }
    const complete = measured.length === rows.length;
    const busy = rows.some((row) => row.busy);
    const slowest = complete ? Math.max(...rows.map((row) => row.ms)) : null;
    const { room, verdicts } = roomOf(slowest, busy);
    console.log(`load after ${loadavg().map((v) => v.toFixed(1)).join(' ')}`);
    console.log(room === null ? 'room: not settled, a scene was not measured' : `room: ${room.toFixed(1)} ms${busy ? ' (BUSY)' : ''}`);
    ROWS.forEach((name, i) => console.log(`${name}: ${verdicts[i]}`));
    const few = rows.filter((row) => row.bugs < FEWEST_BUGS);
    if (few.length > 0) {
      console.log(`FAIL under ${FEWEST_BUGS} bugs in view: ${few.map((row) => `${row.name} ${row.bugs}`).join(', ')}`);
      return 1;
    }
    return 0;
  } finally {
    awake.kill();
    server.close();
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) process.exitCode = await main();
