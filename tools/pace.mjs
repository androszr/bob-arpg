// The table of tools/pace.sh: the four speeds, ours beside the target and the
// Diablo 2 figure. Targets and Diablo 2 figures are read from the one table in
// docs/fight.md; our numbers are the ticks the rules test prints
// (src/rules/pace_tests.blood).
//
//   node tools/pace.mjs table <test log>    the four lines
//   node tools/pace.mjs outfits <test log>  one line for each outfit: speed, time
//                                           between attacks, time for a pack,
//                                           dash length and time between dashes
//   node tools/pace.mjs chrome <test log>   the four lines, then the built game on a
//                                           real clock: a straight run and one
//                                           death to first move, no more than
//                                           10% slower
//
// PACE_PAGE=<file> reads the targets from another copy of docs/fight.md.
// Exit 0, 1 on a miss, 2 when a number could not be had.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const TICKS = 60;
const UNIT = 1024;
const HZ = 60;
// What the rules test prints for a measure it could not take.
const NONE = 4294967295;
// How much slower the real clock may be than the ticks.
const GRACE = 0.1;

// The measures in the order of the table. `more` is true when a larger number is
// the faster one.
const MEASURES = [
  { key: 'move', name: 'Move speed', unit: 'm/s', more: true, value: (n) => n / 2 / UNIT },
  { key: 'attack', name: 'Time between attacks', unit: 's', more: false, value: (n) => n / 1000 / TICKS },
  { key: 'pack', name: 'Time to clear a pack', unit: 's', more: false, value: (n) => n / TICKS },
  { key: 'death', name: 'Death back to play', unit: 's', more: false, value: (n) => n / TICKS },
];

export function readTargets(page) {
  const rows = page.split('\n').filter((line) => line.startsWith('|'))
    .map((line) => line.split('|').slice(1, -1).map((cell) => cell.trim()));
  const head = rows.find((cells) => cells[0] === 'Measure');
  if (!head) throw new Error('docs/fight.md has no table of measures');
  const [ours, d2] = [head.indexOf('Ours'), head.indexOf('Diablo 2')];
  return MEASURES.map((measure) => {
    const cells = rows.find((row) => row[0].replaceAll('`', '') === measure.name);
    const row = { ...measure, ours: Number(cells?.[ours]), d2: Number(cells?.[d2]) };
    if (!(row.ours > 0) || !(row.d2 > 0)) throw new Error(`no target and Diablo 2 figure for ${measure.name}`);
    return row;
  });
}

export function readTicks(log) {
  return Object.fromEntries(MEASURES.map(({ key }) => {
    const found = log.match(new RegExp(`PACE ${key} (\\d+)`));
    if (!found) throw new Error(`the rules test gave no number for ${key}`);
    return [key, Number(found[1])];
  }));
}

export function judge(targets, ticks) {
  return targets.map((row) => {
    const got = ticks[row.key];
    // A clear of 0 ticks is one flare; a run of 0 or the marker is a failure.
    const failed = got === NONE || (row.key !== 'pack' && got === 0);
    const value = failed ? NaN : row.value(got);
    return { ...row, value, met: !failed && (row.more ? value >= row.ours : value <= row.ours) };
  });
}

export function render(rows) {
  const line = (cells) => cells.map((cell, i) => cell.padEnd([22, 10, 10, 10, 0][i])).join(' ');
  return [line(['measure', 'ours', 'target', 'Diablo 2', 'result']),
    ...rows.map((r) => line([r.name, Number.isNaN(r.value) ? 'none' : `${r.value.toFixed(2)} ${r.unit}`,
      `${r.ours} ${r.unit}`, `${r.d2} ${r.unit}`, r.met ? 'met' : 'MISS']))].join('\n');
}

// --- every outfit ----------------------------------------------------------

export function readOutfits(log) {
  const found = [...log.matchAll(/PACEOUTFIT ([^|\n]+)\|(\d+)\|(\d+)\|(\d+)(?:\|(\d+)\|(\d+))?/g)]
    .map(([, name, move, attack, pack, dash, wait]) => ({
      name,
      ticks: { move: +move, attack: +attack, pack: +pack },
      dash: dash === undefined ? null : { far: +dash, wait: +wait },
    }));
  if (found[0]?.name !== 'bare') throw new Error('the rules test gave no line for bare');
  return found;
}

// An outfit is met when its three targets are, it neither runs nor strikes
// slower than the first line, bare, and its dash is no shorter and no later
// ready.
export function judgeOutfits(targets, outfits) {
  const rows = targets.slice(0, 3);
  const bare = judge(rows, outfits[0].ticks);
  const plain = outfits[0].dash;
  return outfits.map(({ name, ticks, dash }) => {
    const got = judge(rows, ticks);
    const [move, attack] = got;
    const slower = !(move.value >= bare[0].value && attack.value <= bare[1].value)
      || (plain !== null && !(dash !== null && dash.far >= plain.far && dash.wait <= plain.wait));
    return { name, values: got, dash, slower, met: !slower && got.every((r) => r.met) };
  });
}

export function renderOutfits(rows) {
  const line = (cells) => cells.map((cell, i) => cell.padEnd([14, 11, 17, 13, 12, 16, 0][i])).join(' ');
  const shown = (r) => (Number.isNaN(r.value) ? 'none' : `${r.value.toFixed(2)} ${r.unit}`);
  const dashed = (d) => (d ? [`${(d.far / UNIT).toFixed(2)} m`, `${(d.wait / HZ).toFixed(2)} s`] : ['none', 'none']);
  return [line(['outfit', 'speed', 'between attacks', 'a pack', 'dash', 'between dashes', 'result']),
    ...rows.map((r) => line([r.name, ...r.values.map(shown), ...dashed(r.dash),
      r.met ? 'met' : r.slower ? 'SLOWER THAN BARE' : 'MISS']))].join('\n');
}

// --- the real clock --------------------------------------------------------

const wait = (ms) => new Promise((done) => setTimeout(done, ms));

// Metres a second of a straight run with the button held, on the page's clock.
async function straightRun() {
  const { startChrome, unlessGone } = await import('./chrome.mjs');
  const { address, serve } = await import('./serve.mjs');
  const server = await serve(`${ROOT}build/web`);
  let chrome;
  try {
    chrome = await startChrome({ args: ['--window-size=1280,900'] });
  } catch (error) {
    server.close();
    throw error;
  }
  try {
    await chrome.goto(`${address(server)}?quiet=1&seed=1`);
    await unlessGone(chrome.run('window.ready'), chrome.gone);
    await chrome.run('window.game.setSize(1280, 800)');
    await wait(500);
    // Each picture's time and where Bob is (the read-out of src/web/scene.blood).
    await chrome.run(`(() => {
      window.pace = [];
      const look = (now) => {
        const a = window.game.state();
        window.pace.push([now, a[2], a[3]]);
        requestAnimationFrame(look);
      };
      requestAnimationFrame(look);
    })()`);
    const mouse = (type) => chrome.send('Input.dispatchMouseEvent', {
      type, x: 1040, y: 400, button: type === 'mouseMoved' ? 'none' : 'left',
      buttons: type === 'mousePressed' ? 1 : 0, clickCount: 1,
    });
    await mouse('mouseMoved');
    await mouse('mousePressed');
    await wait(1600);
    await mouse('mouseReleased');
    const seen = await chrome.run('window.pace');
    if (chrome.errors.length) throw new Error(chrome.errors.join(' | '));
    const moved = seen.findIndex(([, x, y]) => x !== seen[0][1] || y !== seen[0][2]);
    if (moved < 1) throw new Error('Bob did not run');
    // From a quarter of a second after he set off, for one second.
    const from = seen.find(([t]) => t >= seen[moved][0] + 250);
    const to = from && seen.find(([t]) => t >= from[0] + 1000);
    if (!to) throw new Error('the run was too short to time');
    return Math.hypot(to[1] - from[1], to[2] - from[2]) / UNIT / ((to[0] - from[0]) / 1000);
  } finally {
    await chrome.close();
    server.close();
  }
}

// Seconds from the last blow to his first movement, as tools/check-dungeon.mjs
// reads them.
function deathToMove() {
  const got = spawnSync(process.execPath, [`${ROOT}tools/check-dungeon.mjs`, 'fall'], { encoding: 'utf8' });
  const found = got.stdout.match(/(\d+) ms \((\d+) ticks\) from the last blow/);
  if (!found) throw new Error(`the fall check gave no time:\n${got.stdout}${got.stderr}`);
  return Number(found[1]) / 1000;
}

async function onRealClock(rows) {
  const [move, , , death] = rows;
  const run = await straightRun();
  const back = deathToMove();
  const runOk = run >= move.value * (1 - GRACE);
  const backOk = back <= death.value * (1 + GRACE);
  console.log(`${runOk ? 'ok  ' : 'FAIL'} run in Chrome: ${run.toFixed(2)} m/s on the real clock, `
    + `${move.value.toFixed(2)} m/s in ticks`);
  console.log(`${backOk ? 'ok  ' : 'FAIL'} death to move in Chrome: ${back.toFixed(2)} s on the real clock, `
    + `${death.value.toFixed(2)} s in ticks`);
  return runOk && backOk;
}

async function main([mode, file]) {
  const page = readFileSync(process.env.PACE_PAGE || `${ROOT}docs/fight.md`, 'utf8');
  if (mode === 'outfits') {
    const rows = judgeOutfits(readTargets(page), readOutfits(readFileSync(file, 'utf8')));
    console.log(renderOutfits(rows));
    return rows.every((row) => row.met) ? 0 : 1;
  }
  const rows = judge(readTargets(page), readTicks(readFileSync(file, 'utf8')));
  console.log(render(rows));
  const met = rows.every((row) => row.met);
  if (mode === 'chrome') return (await onRealClock(rows)) && met ? 0 : 1;
  return met ? 0 : 1;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main(process.argv.slice(2)).then((code) => process.exit(code), (error) => {
    console.error(`pace: ${error.message}`);
    process.exit(2);
  });
}
