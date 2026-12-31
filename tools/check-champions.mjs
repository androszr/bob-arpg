// Champions, in Chrome, hidden and muted. Builds first, serves build/web on
// 127.0.0.1 and starts Chrome with a throwaway profile inside build/.
//
//   node tools/check-champions.mjs look    the twelve bugs of ?champions=1, the
//                                          common one and the three champions of
//                                          each kind, saved as one sheet; each
//                                          two of a row differ in shape
//   node tools/check-champions.mjs burst   Bob fells the bursting ant by a real
//                                          press; the mark is there for its whole
//                                          time, costs him 20 when he stays and
//                                          nothing when he dashes out
//   node tools/check-champions.mjs replay  replays/dungeon-4.json played in the
//                                          picture to its last answer
//
// With no word, all three. Pictures go to build/champion-check/. Exit 0 or 1.
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { startChrome, unlessGone } from './chrome.mjs';
import { address, serve } from './serve.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const OUT = `${ROOT}build/champion-check`;
const UNIT = 1024;
const ARENA = 40 * UNIT;
// The window is opened 200 taller than the picture: the hidden Chrome lays a
// warning bar over the page.
const WIDTH = 1280;
const HEIGHT = 800;
const ANT = 0;
const WASP = 1;
const BEETLE = 2;
const BURSTING = 3;
const BURST_AFTER = 36;
// Two in a row differ in at least this share of the pixels of their squares.
const DIFFER = 0.08;
// The middle of the outer ring of a mark, in metres, and the places round it.
const RING_AT = 1.88;
const AROUND = 24;
const RING_SEEN = 18;

let failed = 0;
function report(name, ok, detail) {
  if (!ok) failed += 1;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}: ${detail}`);
}

// The read-out of src/web/scene.blood: the champions and the marks follow what
// is carried.
function decode(a) {
  if (a[0] !== 2) throw new Error(`the read-out has version ${a[0]}, this check reads 2`);
  const count = a[42];
  const enemies = [];
  for (let i = 0; i < count; i += 1) {
    const [id, kind, x, y, life] = a.slice(43 + 5 * i, 48 + 5 * i);
    enemies.push({ id, kind, x, y, life, change: 0 });
  }
  let at = 43 + 5 * count + 12;
  at += a[at] + 2; // the places and the most life
  at += 1 + 4 * a[at]; // what lies on the ground
  at += 7 + a[at + 6]; // ink, the struck, E's find, the backpack
  const led = a[at];
  at += 1;
  for (let i = 0; i < led; i += 1, at += 2) {
    const enemy = enemies.find((e) => e.id === a[at]);
    if (enemy) enemy.change = a[at + 1];
  }
  const marks = [];
  const waiting = a[at];
  at += 1;
  for (let i = 0; i < waiting; i += 1, at += 3) marks.push({ x: a[at], y: a[at + 1], left: a[at + 2] });
  return {
    enemies, marks, led, tick: a[1], x: a[2], y: a[3], matrix: a.slice(12, 28), life: a[35],
    low: a[28], high: a[29], finished: a[a.length - 6] === 1,
  };
}

// Where a spot of the ground (rules' units), `high` metres up, falls on the
// canvas, as shares of its width and height.
function projected(at, x, y, high = 0) {
  const m = at.matrix;
  const [wx, wz] = [(x - ARENA / 2) / UNIT, (y - ARENA / 2) / UNIT];
  const part = (row) => m[row] * wx + m[row + 4] * high + m[row + 8] * wz + m[row + 12];
  return [(part(0) / part(3) + 1) / 2, (1 - part(1) / part(3)) / 2];
}

const spot = (at, x, y, high) => {
  const [u, v] = projected(at, x, y, high);
  return [u * WIDTH, v * HEIGHT];
};

async function picture(chrome, name) {
  const shot = await chrome.send('Page.captureScreenshot', {
    format: 'png', clip: { x: 0, y: 0, width: WIDTH, height: HEIGHT, scale: 1 },
  });
  writeFileSync(`${OUT}/${name}.png`, Buffer.from(shot.data, 'base64'));
  console.log(`picture ${OUT}/${name}.png`);
}

// A page stopped before its first tick: the hook runs as the page is ready,
// ahead of its first animation frame.
async function stopped(chrome, base, query) {
  await chrome.goto(`${base}${query}`);
  await unlessGone(chrome.run('window.ready'), chrome.gone);
  await chrome.run(`(window.game.stop(), window.game.setSize(${WIDTH}, ${HEIGHT}),
    window.clockMs = performance.now(), window.game.draw(window.clockMs))`);
  // `after` runs in the page in the same turn as the picture, so that the
  // canvas still holds it.
  return async (n = 1, after = 'null') => {
    const [state, extra] = await chrome.run(`(() => {
      for (let i = 0; i < ${n}; i += 1) { window.clockMs += 1000 / 60; window.game.draw(window.clockMs); }
      // No time passes: the same picture again, for \`after\` to read.
      if (!${n}) window.game.draw(window.clockMs);
      return [window.game.state(), ${after}];
    })()`);
    return { ...decode(state), extra };
  };
}

const HOLD = `Object.defineProperty(window, 'ready', {
  configurable: true,
  set(promise) { this.held = promise.then((ok) => { window.game?.stop(); return ok; }); },
  get() { return this.held; },
});`;

// The canvas's ink, as 1 and 0, in the square of side `side` canvas pixels
// round each spot (shares of the canvas); and the sheet of those squares, four
// in a row.
const SHEET = (spots, half) => `(() => {
  const canvas = window.game.canvas;
  const side = Math.round(${half} * 2 * canvas.width / ${WIDTH});
  const sheet = document.createElement('canvas');
  sheet.width = side * 4;
  sheet.height = side * 3;
  const to = sheet.getContext('2d', { willReadFrequently: true });
  ${JSON.stringify(spots)}.forEach(([u, v], i) => {
    to.drawImage(canvas, u * canvas.width - side / 2, v * canvas.height - side / 2, side, side,
      (i % 4) * side, Math.floor(i / 4) * side, side, side);
  });
  const ink = [];
  for (let i = 0; i < 12; i += 1) {
    const { data } = to.getImageData((i % 4) * side, Math.floor(i / 4) * side, side, side);
    let text = '';
    for (let at = 0; at < data.length; at += 4) {
      text += 0.3 * data[at] + 0.6 * data[at + 1] + 0.1 * data[at + 2] < 100 ? '1' : '0';
    }
    ink.push(text);
  }
  return { ink, side, sheet: sheet.toDataURL('image/png') };
})()`;

async function look(chrome, base) {
  const draw = await stopped(chrome, base, '?champions=1&tutorial=0');
  const first = await draw(0);
  if (first.tick !== 0) throw new Error(`the sheet is taken before any tick, and this is tick ${first.tick}`);
  await picture(chrome, 'twelve');
  const rows = [BEETLE, ANT, WASP];
  // Twelve bugs, row by row, each row from west to east.
  const bugs = [...first.enemies];
  report('look 1 twelve bugs, three champions of each kind',
    bugs.length === 12 && first.led === 9 && bugs.every((e, i) => e.kind === rows[Math.floor(i / 4)] && e.change === i % 4),
    `${bugs.length} bugs, ${first.led} champions`);
  const height = (kind) => (kind === WASP ? 1.15 : kind === BEETLE ? 0.45 : 0.4);
  const spots = bugs.map((e) => projected(first, e.x, e.y, height(e.kind)));
  const [ax, ay] = spot(first, bugs[0].x, bugs[0].y, 0);
  const [bx, by] = spot(first, bugs[0].x + UNIT, bugs[0].y, 0);
  const half = Math.round(Math.hypot(bx - ax, by - ay) * 1.1);
  const taken = (await draw(0, SHEET(spots, half))).extra;
  writeFileSync(`${OUT}/sheet.png`, Buffer.from(taken.sheet.split(',')[1], 'base64'));
  console.log(`picture ${OUT}/sheet.png`);
  const share = (a, b) => [...taken.ink[a]].filter((bit, i) => bit !== taken.ink[b][i]).length / taken.ink[a].length;
  const names = ['common', 'hard shell', 'quick', 'bursting'];
  ['beetle', 'ant', 'wasp'].forEach((kind, row) => {
    const pairs = [];
    for (let a = 0; a < 4; a += 1) {
      for (let b = a + 1; b < 4; b += 1) pairs.push({ a, b, part: share(row * 4 + a, row * 4 + b) });
    }
    const least = pairs.reduce((x, y) => (y.part < x.part ? y : x));
    report(`look ${row + 2} the four ${kind}s differ by shape`, least.part >= DIFFER,
      `least ${(100 * least.part).toFixed(1)} in 100 of ${taken.side} px squares (${names[least.a]} and ${names[least.b]})`);
  });
}

// How many places round a mark's outer ring are dark in this picture, read in
// the page with the camera of the same picture.
const AROUND_RING = (mark) => `(() => {
  const m = window.game.state().slice(12, 28);
  const canvas = window.game.canvas;
  const one = document.createElement('canvas');
  one.width = canvas.width;
  one.height = canvas.height;
  const to = one.getContext('2d', { willReadFrequently: true });
  to.drawImage(canvas, 0, 0);
  let dark = 0;
  for (let k = 0; k < ${AROUND}; k += 1) {
    const angle = (2 * Math.PI * k) / ${AROUND};
    const x = (${mark.x} - ${ARENA / 2}) / ${UNIT} + Math.cos(angle) * ${RING_AT};
    const z = (${mark.y} - ${ARENA / 2}) / ${UNIT} + Math.sin(angle) * ${RING_AT};
    const part = (row) => m[row] * x + m[row + 4] * 0.03 + m[row + 8] * z + m[row + 12];
    const u = (part(0) / part(3) + 1) / 2;
    const v = (1 - part(1) / part(3)) / 2;
    const { data } = to.getImageData(Math.round(u * canvas.width) - 1, Math.round(v * canvas.height) - 1, 3, 3);
    for (let i = 0; i < data.length; i += 4) {
      // A place off the canvas reads as nothing at all, not as ink.
      if (data[i + 3] > 0 && 0.3 * data[i] + 0.6 * data[i + 1] + 0.1 * data[i + 2] < 100) {
        dark += 1;
        break;
      }
    }
  }
  return dark;
})()`;

const metresApart = (a, b) => Math.hypot(a.x - b.x, a.y - b.y) / UNIT;

// Fells the bursting ant and follows its mark. `then` is what he does while it
// lies: 'stays' in the ring, 'dashes' out of it, or steps 'aside' to where he
// hides none of it.
async function mark(chrome, base, then) {
  const dashes = then === 'dashes';
  const draw = await stopped(chrome, base, '?champions=1&tutorial=0');
  let at = await draw(1);
  const ant = at.enemies.find((e) => e.kind === ANT && e.change === BURSTING);
  const press = spot(at, ant.x, ant.y, 0.3);
  const mouse = (type, [x, y]) => chrome.send('Input.dispatchMouseEvent', {
    type, x, y, button: type === 'mouseMoved' ? 'none' : 'left', buttons: type === 'mousePressed' ? 1 : 0, clickCount: 1,
  });
  await mouse('mouseMoved', press);
  await mouse('mousePressed', press);
  for (let ticks = 0; !at.marks.length && ticks < 500; ticks += 1) at = await draw(1);
  await mouse('mouseReleased', press);
  if (!at.marks.length) throw new Error('the bursting ant did not fall to a held press');
  const laid = at.marks[0];
  const before = at.life;
  // A spot `metres` from the mark's middle, on the side he stands.
  const off = (metres) => {
    const far = Math.max(1, Math.hypot(at.x - laid.x, at.y - laid.y));
    return { x: laid.x + ((at.x - laid.x) / far) * metres * UNIT, y: laid.y + ((at.y - laid.y) / far) * metres * UNIT };
  };
  if (!dashes) {
    // By a press on the ground, clear of the find it left: into the ring, or
    // out past its edge.
    const near = off(then === 'stays' ? 1.2 : 3.5);
    const target = spot(at, near.x, near.y, 0);
    await mouse('mouseMoved', target);
    await mouse('mousePressed', target);
    await mouse('mouseReleased', target);
  } else {
    const to = off(6);
    await mouse('mouseMoved', spot(at, to.x, to.y, 0));
    for (const type of ['keyDown', 'keyUp']) {
      await chrome.send('Input.dispatchKeyEvent', { type, code: 'Space', key: ' ', windowsVirtualKeyCode: 32 });
    }
  }
  const pictures = [];
  let saved = 0;
  // Where he stood in the last picture before the burst.
  let hero = { x: at.x, y: at.y };
  while (at.marks.length && pictures.length < 90) {
    const left = at.marks[0].left;
    at = await draw(1, AROUND_RING(laid));
    if (at.marks.length) {
      pictures.push({ left, dark: at.extra });
      hero = { x: at.x, y: at.y };
    }
    const name = `${then}-${[34, 18, 2].indexOf(left)}`;
    if (at.marks.length && [34, 18, 2].includes(left)) { await picture(chrome, name); saved += 1; }
  }
  // The camera follows him: the places are found again for what comes after.
  const gone = await draw(2, AROUND_RING(laid));
  const later = await draw(1, AROUND_RING(laid));
  await picture(chrome, `${then}-after`);
  return { laid, hero, before, after: later.life, away: metresApart({ x: later.x, y: later.y }, laid), pictures, darkAfter: later.extra, saved };
}

async function burst(chrome, base) {
  const lost = (got) => got.before - got.after;
  const from = (got) => metresApart(got.hero, got.laid).toFixed(1);
  const stayed = await mark(chrome, base, 'stays');
  report('burst 1 staying', lost(stayed) === 20, `he stood ${from(stayed)} m from its middle and lost ${lost(stayed)}`);
  // The first picture with the mark has a tick or more behind it.
  const seen = await mark(chrome, base, 'aside');
  const least = Math.min(...seen.pictures.map((p) => p.dark));
  report('burst 2 the outer ring is there in every picture of the mark, and not after',
    seen.pictures.length >= BURST_AFTER - 2 && least >= RING_SEEN && seen.darkAfter < RING_SEEN,
    `${seen.pictures.length} pictures, dark at ${least} or more of ${AROUND} places; ${seen.darkAfter} after`);
  const dashed = await mark(chrome, base, 'dashes');
  report('burst 3 dashing out', lost(dashed) === 0 && dashed.away > 2,
    `he ended ${dashed.away.toFixed(1)} m from its middle and lost ${lost(dashed)}`);
}

async function replay(chrome, base) {
  const text = readFileSync(`${ROOT}replays/dungeon-4.json`, 'utf8');
  const { ticks, expect } = JSON.parse(text);
  await stopped(chrome, base, '?dungeon=1&tutorial=0');
  const [taken, state] = await chrome.run(`(() => {
    const taken = window.game.play(${JSON.stringify(text)});
    let state = window.game.state();
    // Under a tick a picture, so that the last tick is not stepped over.
    for (let i = 0; taken && state[1] < ${ticks} && i < ${ticks * 3}; i += 1) {
      window.clockMs += 16;
      window.game.draw(window.clockMs);
      state = window.game.state();
    }
    return [taken, state];
  })()`);
  const at = decode(state);
  const print = (BigInt(at.high) * 4294967296n + BigInt(at.low)).toString(16).padStart(16, '0');
  const last = expect[expect.length - 1];
  await picture(chrome, 'replay-end');
  report('replay dungeon-4 ends as written', taken && at.tick === last.tick && print === last.fingerprint && at.finished,
    `tick ${at.tick} of ${ticks}, ${print} (written ${last.fingerprint}), finished ${at.finished}`);
}

const PARTS = { look, burst, replay };
const word = process.argv[2];
if (word !== undefined && !Object.hasOwn(PARTS, word)) {
  console.error('usage: node tools/check-champions.mjs [look | burst | replay]');
  process.exit(1);
}

const built = spawnSync('bash', [`${ROOT}tools/build.sh`], { stdio: 'inherit' });
if (built.status !== 0) process.exit(1);
rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
const served = await serve(`${ROOT}build/web`);
try {
  const base = address(served);
  for (const [name, part] of Object.entries(PARTS)) {
    if (word !== undefined && word !== name) continue;
    const chrome = await startChrome({ args: [`--window-size=${WIDTH},${HEIGHT + 200}`] });
    try {
      await chrome.send('Page.addScriptToEvaluateOnNewDocument', { source: HOLD });
      await part(chrome, base);
      report(`${name} errors`, chrome.errors.length === 0, chrome.errors.join(' | ') || 'none');
    } finally {
      await chrome.close();
    }
  }
} finally {
  served.close();
}
process.exit(failed ? 1 : 0);
