// The movements of an attack (docs/look.md), in Chrome with no visible window.
// Builds first, serves build/web on 127.0.0.1 and starts Chrome with a
// throwaway profile inside build/. Every attack is asked for with real pointer
// and key events.
//
//   node tools/check-moves.mjs show     120 sweeps with the left button and 24
//                                       flares with the right: what showed, how
//                                       often, and pictures of every movement
//   node tools/check-moves.mjs keys     the same with keys 1 and 2, in the same
//                                       order as with the buttons
//   node tools/check-moves.mjs cut      a dash, a flare or a fall in the middle
//                                       of an attack ends its movement
//   node tools/check-moves.mjs fight    pictures in a crowd and beside a wall of
//                                       dungeon 1; the arc with finds 2 and 3
//   node tools/check-moves.mjs replay   a run played back shows the same
//                                       movements
//
// Pictures go to build/moves-check/. Exit 0 or 1.
import { fileURLToPath } from 'node:url';
import {
  BESIDE, BY, HEIGHT, UNIT, WIDTH, crop, join, key, mouse, onScreen, open, point, report, runCase,
  saver, shot,
} from './bob-page.mjs';

const OUT = fileURLToPath(new URL('../build/moves-check', import.meta.url));
const save = saver(OUT);
const NAMES = ['none', 'Wide swing', 'Backhand', 'Overhead chop', 'Spin', 'Big croak', 'Ground stab',
  'Leaping cry', 'Thrust', 'Low mow', 'Upward cut'];
const SWEEPS = [1, 2, 3, 4];
const FLARES = [5, 6, 7];
// Twin Cut's strikes (src/web/moves.blood), its spin every third.
const TWIN_SWEEPS = [1, 2, 4, 9];
// Ticks after an attack began that are pictured.
const SWEEP_TICKS = [0, 2, 4, 6, 9, 12];
const FLARE_TICKS = [0, 3, 6, 9, 14, 20];
// src/rules/finds.blood: the finds that change the arc's shape.
const TWIN_CUT = 2;
const LONG_REED = 3;
// --- asking for attacks -------------------------------------------------------

// What began between `before` and each picture of `got`, onto `began`: the
// kind, the movement that picture showed and its tick. The counts are the
// rules' own: a sweep is counted as it begins, a flare as its ring starts, six
// ticks on.
function note(before, got, began) {
  let last = before;
  for (const at of got) {
    if (at.sweeps > last.sweeps) began.push({ flare: false, kind: at.kind, tick: at.tick });
    if (at.flares > last.flares) began.push({ flare: true, kind: at.kind, tick: at.tick });
    last = at;
  }
}

// Holds a sweep until `many` began; answers them.
async function sweeps(page, by, many) {
  const began = [];
  await BY[by].sweepDown(page);
  for (let tries = 0; began.length < many && tries < many * 3; tries += 1) {
    const before = page.at();
    note(before, await page.step(8), began);
  }
  await BY[by].sweepUp(page);
  await page.step(30);
  return began.slice(0, many);
}

async function ready(page) {
  for (let tries = 0; page.at().wait > 0 && tries < 100; tries += 1) await page.step(60);
}

// One flare; answers what the picture right after the press showed, and whether
// its ring started six ticks after it (src/rules/content.blood, FLARE_WINDUP),
// which makes that picture the one that ran the first tick.
async function flare(page, by) {
  await ready(page);
  const before = page.at();
  await BY[by].flareDown(page);
  const [first] = await page.step(1);
  await BY[by].flareUp(page);
  const got = await page.step(10);
  const ring = got.find((at) => at.flares > before.flares);
  await page.step(30);
  return ring ? [{ flare: true, kind: first.kind, onTime: ring.tick - first.tick === 6 }] : [];
}

async function flares(page, by, many) {
  const began = [];
  for (let i = 0; i < many; i += 1) began.push(...await flare(page, by));
  return began;
}

const repeats = (list) => list.filter((kind, i) => i > 0 && kind === list[i - 1]).length;
const tally = (kinds, list) => kinds.map((k) => `${NAMES[k]} ${list.filter((n) => n === k).length}`).join(', ');

function counted(name, began, kinds, many, least) {
  const list = began.map((b) => b.kind);
  const enough = kinds.every((k) => list.filter((n) => n === k).length >= least);
  const only = list.every((k) => kinds.includes(k));
  report(name, list.length === many && enough && only && repeats(list) === 0,
    `${list.length} of ${many}: ${tally(kinds, list)}; ${repeats(list)} twice in a row`);
}

// Pictures of one attack as it goes, from the picture that began it.
async function filmed(page, ticks) {
  const out = [];
  let at = 0;
  for (const tick of ticks) {
    if (tick > at) await page.step(tick - at);
    at = tick;
    out.push(await crop(page));
  }
  return out;
}

// Asks for attacks until every movement in `kinds` has been pictured.
async function film(page, by, kinds, strips) {
  const flare = kinds[0] >= FLARES[0];
  for (let tries = 0; tries < 80 && !kinds.every((k) => strips.has(k)); tries += 1) {
    if (flare) await ready(page);
    else await page.step(20);
    const before = page.at();
    await (flare ? BY[by].flareDown(page) : BY[by].sweepDown(page));
    // A sweep begins on the next tick or the one after.
    let now = before;
    for (let n = 0; n < 4 && now.sweeps === before.sweeps && !(flare && FLARES.includes(now.kind)); n += 1) {
      now = (await page.step(1))[0];
    }
    await (flare ? BY[by].flareUp(page) : BY[by].sweepUp(page));
    if ((now.sweeps > before.sweeps || flare) && kinds.includes(now.kind)
      && !strips.has(now.kind)) {
      strips.set(now.kind, await filmed(page, flare ? FLARE_TICKS : SWEEP_TICKS));
    }
    await page.step(30);
  }
  return strips;
}

const slug = (kind) => NAMES[kind].toLowerCase().replaceAll(' ', '-');

// --- the cases ----------------------------------------------------------------

async function show(chrome, base) {
  let page = await open(chrome, base, '?quiet=1');
  await point(page, BESIDE);
  const swept = await sweeps(page, 'buttons', 120);
  const flared = await flares(page, 'buttons', 24);
  counted('120 sweeps with the left button', swept, SWEEPS, 120, 18);
  counted('24 flares with the right button', flared, FLARES, 24, 4);
  const all = [...swept, ...flared];
  const late = all.filter((b) => !(b.flare ? FLARES : SWEEPS).includes(b.kind) || b.onTime === false);
  report('each shows in the picture that ran its first tick', all.length === 144 && late.length === 0,
    `${all.length - late.length} of ${all.length}`);
  page = await open(chrome, base, '?quiet=1');
  await point(page, BESIDE);
  const strips = await film(page, 'buttons', SWEEPS, new Map());
  await film(page, 'buttons', FLARES, strips);
  const rows = [...SWEEPS, ...FLARES].filter((k) => strips.has(k)).map((k) => [NAMES[k], strips.get(k)]);
  for (const k of [...SWEEPS, ...FLARES]) {
    if (strips.has(k)) save(slug(k), await join(page, [[NAMES[k], strips.get(k)]], 1));
  }
  save('sheet', await join(page, rows, 0.6));
  report('seven strips and the sheet', rows.length === 7, `${rows.length} movements pictured`);
}

async function keys(chrome, base) {
  const got = {};
  for (const by of ['buttons', 'keys']) {
    const page = await open(chrome, base, '?quiet=1');
    await point(page, BESIDE);
    got[by] = { swept: await sweeps(page, by, 120), flared: await flares(page, by, 24) };
  }
  counted('120 sweeps with key 1', got.keys.swept, SWEEPS, 120, 18);
  counted('24 flares with key 2', got.keys.flared, FLARES, 24, 4);
  for (const [name, part] of [['sweeps', 'swept'], ['flares', 'flared']]) {
    const [a, b] = [got.buttons[part], got.keys[part]].map((l) => l.map((x) => x.kind).join(''));
    report(`the keys give the ${name} of the buttons in order`, a === b && a.length > 0, `${b.length} compared`);
  }
}

// Sweeps until one begins, then `more` ticks.
async function swinging(page, by) {
  await page.step(30);
  const before = page.at();
  await BY[by].sweepDown(page);
  for (let n = 0; n < 6 && page.at().sweeps === before.sweeps; n += 1) await page.step(1);
}

async function cut(chrome, base) {
  let page = await open(chrome, base, '?quiet=1');
  await point(page, BESIDE);
  await swinging(page, 'buttons');
  await page.step(1);
  const swing = page.at().kind;
  await key(page, 'space', true);
  await page.step(1);
  report('a dash in a sweep', SWEEPS.includes(swing) && page.at().kind === 0,
    `${NAMES[swing]}, then ${NAMES[page.at().kind]}`);
  await key(page, 'space', false);
  await BY.buttons.sweepUp(page);
  await page.step(120);

  await ready(page);
  await swinging(page, 'buttons');
  await page.step(1);
  const first = page.at().kind;
  await key(page, '2', true);
  await page.step(1);
  report('a flare in a sweep', SWEEPS.includes(first) && FLARES.includes(page.at().kind),
    `${NAMES[first]}, then ${NAMES[page.at().kind]}`);
  await key(page, '2', false);
  await BY.buttons.sweepUp(page);
  await page.step(120);

  await ready(page);
  await key(page, '2', true);
  await page.step(2);
  await key(page, '2', false);
  const croak = page.at().kind;
  await key(page, 'space', true);
  await page.step(1);
  report('a dash in a flare', FLARES.includes(croak) && page.at().kind === 0,
    `${NAMES[croak]}, then ${NAMES[page.at().kind]}`);
  await key(page, 'space', false);

  // In the arena the same bugs fell him at the same tick each time he only
  // stands. So he begins to sweep a moment before that tick, one way after
  // another, until a fall comes in the middle of a sweep.
  page = await open(chrome, base, '?arena=1&seed=1');
  for (let n = 0; n < 400 && page.at().downs === 0; n += 1) await page.step(60);
  page = await open(chrome, base, '?arena=1&seed=1');
  for (let n = 0; n < 20000 && page.at().downs === 0; n += 1) await page.step(1);
  const fell = page.at().tick;
  let found = null;
  for (let tries = 0; tries < 48 && !found; tries += 1) {
    page = await open(chrome, base, '?arena=1&seed=1');
    await page.step(fell - page.at().tick - 3 - Math.floor(tries / 8));
    await point(page, [WIDTH / 2 + 260 * Math.cos(tries * Math.PI / 4), HEIGHT / 2 + 260 * Math.sin(tries * Math.PI / 4)]);
    await BY.buttons.sweepDown(page);
    let last = page.at();
    for (let i = 0; i < 20 && !found; i += 1) {
      const [at] = await page.step(1);
      if (at.downs > last.downs && last.kind !== 0) found = [last.kind, at.kind, (await page.step(1))[0].kind];
      last = at;
    }
    await BY.buttons.sweepUp(page);
  }
  report('a fall in an attack', found !== null && found[1] === 0 && found[2] === 0,
    found ? `${NAMES[found[0]]}, then ${NAMES[found[1]]} and ${NAMES[found[2]]}` : 'never fell mid-attack');
}

// The share of a part ring round Bob that turned to ink between two pictures, at
// the best radius from 2.8 m (past the blade) to 4.6 m. `turn` is the ring's
// middle on the ground.
async function arcShare(page, before, after, turn) {
  const at = page.at();
  const rings = [];
  for (let radius = 2.8; radius <= 4.6; radius += 0.05) {
    const spots = [];
    for (let a = -40; a <= 40; a += 4) {
      const angle = turn + a * Math.PI / 180;
      spots.push(onScreen(at, at.drawnX + Math.cos(angle) * radius * UNIT,
        at.drawnY + Math.sin(angle) * radius * UNIT, 0.08));
    }
    rings.push(spots);
  }
  return page.chrome.run(`(async (pictures, rings) => {
    const data = async (text) => {
      const image = await createImageBitmap(new Blob([Uint8Array.from(atob(text), (c) => c.charCodeAt(0))],
        { type: 'image/png' }));
      const canvas = new OffscreenCanvas(image.width, image.height);
      const paint = canvas.getContext('2d');
      paint.drawImage(image, 0, 0);
      return paint.getImageData(0, 0, image.width, image.height);
    };
    const [a, b] = [await data(pictures[0]), await data(pictures[1])];
    const light = (p, [x, y]) => p.data[4 * (Math.round(y) * p.width + Math.round(x))];
    return Math.max(...rings.map((spots) => spots.filter((s) => light(a, s) - light(b, s) > 50).length
      / spots.length));
  })(${JSON.stringify([before, after])}, ${JSON.stringify(rings)})`);
}

async function arc(chrome, base, worn, name, sweepNo, behind) {
  const page = await open(chrome, base, `?worn=${worn}&glow=0`);
  await point(page, BESIDE);
  await page.step(20);
  const before = await shot(page);
  // The way he strikes, on the ground, read off the pointer's side of him.
  const at = page.at();
  let turn = 0;
  let near = Infinity;
  for (let a = 0; a < 360; a += 2) {
    const [x, y] = onScreen(at, at.drawnX + Math.cos(a * Math.PI / 180) * 3 * UNIT,
      at.drawnY + Math.sin(a * Math.PI / 180) * 3 * UNIT);
    const far = Math.hypot(x - BESIDE[0], y - BESIDE[1]);
    if (far < near) [near, turn] = [far, a * Math.PI / 180];
  }
  const count = page.at().sweeps;
  await BY.buttons.sweepDown(page);
  for (let n = 0; n < 80 && page.at().sweeps < count + sweepNo; n += 1) await page.step(1);
  await page.step(5);
  const after = await shot(page);
  save(`arc-${name.toLowerCase().replaceAll(' ', '-')}`, after);
  const share = await arcShare(page, before, after, behind ? turn + Math.PI : turn);
  report(`the arc with ${name} (find ${worn})`, share >= 0.6,
    `${Math.round(share * 100)}% of a ring ${behind ? 'behind him' : 'before him'} turned to ink`);
  await BY.buttons.sweepUp(page);
}

async function fight(chrome, base) {
  // A full arena where nothing harms him (tools/check-feel.mjs).
  let page = await open(chrome, base, '?measure=1');
  await point(page, BESIDE);
  await page.step(300);
  // That arena wears every find, and Twin Cut is the sword on him.
  const strips = await film(page, 'buttons', TWIN_SWEEPS, new Map());
  await film(page, 'buttons', FLARES, strips);
  report('all seven movements in a crowd', strips.size === 7, `${strips.size} pictured, ${page.at().enemies} bugs`);
  save('crowd', await join(page, [...strips].sort((a, b) => a[0] - b[0]).map(([k, p]) => [NAMES[k], p]), 0.6));

  await arc(chrome, base, TWIN_CUT, 'Twin Cut', 3, true);
  await arc(chrome, base, LONG_REED, 'Long Reed', 1, false);

  // Down the picture until a wall holds him: it then stands between him and
  // the camera.
  // Dressed in Twin Cut, which no drop takes the place of: a sword taken on the
  // way would change which strikes there are.
  page = await open(chrome, base, `?dungeon=1&seed=1&tutorial=0&dress=${TWIN_CUT}`);
  const spot = [WIDTH / 2 + 60, HEIGHT - 60];
  await point(page, spot);
  await mouse(page, 'mousePressed', 'left', spot);
  let last = page.at();
  for (let n = 0; n < 40; n += 1) {
    await page.step(20);
    if (Math.hypot(page.at().x - last.x, page.at().y - last.y) < 8) break;
    last = page.at();
  }
  await mouse(page, 'mouseReleased', 'left', spot);
  await page.step(60);
  console.log(`beside the wall at ${page.at().x},${page.at().y}`);
  await point(page, BESIDE);
  const walled = await film(page, 'buttons', TWIN_SWEEPS, new Map());
  await film(page, 'buttons', FLARES, walled);
  save('wall', await join(page, [...walled].sort((a, b) => a[0] - b[0]).map(([k, p]) => [NAMES[k], p]), 0.6));
  save('wall-whole', await shot(page));
  report('beside a wall of dungeon 1', walled.size === 7, `${walled.size} movements pictured`);
}

// Fights a dungeon with the real pointer and keys until `many` attacks began.
async function replay(chrome, base) {
  const page = await open(chrome, base, '?dungeon=1&seed=1&tutorial=0');
  const live = [];
  const step = async (n) => {
    const before = page.at();
    note(before, await page.step(n), live);
  };
  let down = false;
  for (let round = 0; live.length < 45 && round < 200; round += 1) {
    const at = page.at();
    const spot = [WIDTH / 2 + 220 * Math.cos(round * 0.7), HEIGHT / 2 + 220 * Math.sin(round * 0.7)];
    if (down) await mouse(page, 'mouseReleased', 'left', spot);
    await point(page, spot);
    await mouse(page, 'mousePressed', 'left', spot);
    down = true;
    // Now and then where he stands, with a flare or a dash.
    await key(page, 'shift', round % 3 !== 0);
    await step(30);
    if (round % 4 === 1 && at.wait === 0) {
      await key(page, '2', true);
      await step(2);
      await key(page, '2', false);
    }
    if (round % 9 === 5) {
      await key(page, 'space', true);
      await step(2);
      await key(page, 'space', false);
    }
    await step(10);
  }
  await key(page, 'shift', false);
  await mouse(page, 'mouseReleased', 'left');
  await step(30);
  const recorded = await chrome.run('window.game.record()');
  const end = JSON.parse(recorded).ticks;
  const taken = await chrome.run(`window.game.play(${JSON.stringify(recorded)})`);
  report('the page plays its own run', taken, `${end} ticks`);
  if (!taken) return;
  const again = [];
  let before = (await page.step(1))[0];
  // The first picture of the playback may already hold an attack.
  note({ sweeps: 0, flares: 0 }, [before], again);
  for (let n = 0; before.tick < end && n < 400; n += 1) {
    const got = await page.step(30);
    note(before, got, again);
    before = got.at(-1);
  }
  const text = (list) => list.map((b) => b.kind).join('');
  report('a run played back shows the same movements', live.length >= 40 && text(again.slice(0, live.length))
    === text(live), `${live.length} attacks live, ${again.length} played back`);
}

await runCase({ show, keys, cut, fight, replay }, 'check-moves.mjs', OUT);
