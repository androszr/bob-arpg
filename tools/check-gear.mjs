// What Bob wears, seen in Chrome with real keys. Builds first, serves build/web
// on 127.0.0.1 and starts Chrome with a throwaway profile inside build/.
//
//   node tools/check-gear.mjs looks    bare, each find alone, four outfits and
//                                      two of ten, each of the helmets and
//                                      belts seen from behind too:
//                                      standing, running, dashing and every
//                                      sweep and flare, with a sheet of each;
//                                      each armor, gloves and shoes also how
//                                      far past bare Bob's outline it reaches
//                                      and how much ink lies on his green
//   node tools/check-gear.mjs compare [<folder>]
//                                      the sheets of looks and move, each under
//                                      the sheet of the same name in <folder>;
//                                      with no folder, looks alone, which tells
//                                      any two finds of a place apart
//   node tools/check-gear.mjs swap     E puts a find of each place on while D
//                                      and 1 are held; a fall leaves him bare
//   node tools/check-gear.mjs open     each change with the backpack open
//   node tools/check-gear.mjs move     bare, each sword, armor, gloves and
//                                      shoes and four outfits: hop, brake and
//                                      dash heights, the feet, the jumps and the
//                                      swings of the sword, with a sheet of each
//   node tools/check-gear.mjs trail    bare, each armor, gloves and shoes, a
//                                      charm and four outfits, the same keys with
//                                      less motion and without: what he wears
//                                      trails him in the start, the dash, the
//                                      stop and a strike, bare Bob does not, and
//                                      it comes to rest; a sheet of each
//   node tools/check-gear.mjs press    in the same outfits, each press changes
//                                      him in the first picture that knows it
//   node tools/check-gear.mjs replay   a dungeon run with swaps, dashes and
//                                      strikes, and replays/loot-5.json and
//                                      loot-6.json, played back the same
//
// Pictures in build/gear-check/. Exit 0 or 1.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  ADDED, ARENA, BESIDE, BY, CHANGED, HEIGHT, UNIT, WIDTH, added, crop, differ, green, join, key, mouse, onScreen, open,
  point, report, runCase, saver, shot,
} from './bob-page.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const OUT = `${ROOT}build/gear-check`;
const write = saver(OUT);
// Every sheet saved, for compare.
const sheets = [];
const save = (name, data) => {
  sheets.push(name);
  write(name, data);
};
// An armor, gloves or shoes reaches this many pixels past bare Bob's outline, and
// lays this many of ink on what was his green.
const PAST = 300;
const INKED = 250;

// The finds by place: sword, armor, gloves, shoes, charm.
const PLACES = [[7, 8, 2, 3], [10, 13, 14], [15, 16, 17], [9, 5, 1], [4, 6, 11, 12]];
const NAMES = {
  1: 'Ink Wake', 2: 'Twin Cut', 3: 'Long Reed', 4: 'Echo Throat', 5: 'Spring Leg', 6: 'Undertow', 7: 'Whetstone',
  8: 'Nicked Edge', 9: 'Reed Cord', 10: 'Old Hide', 11: 'Deep Breath', 12: 'High Water', 13: 'Beetle Back',
  14: 'Ebb Mail', 15: 'Reed Wraps', 16: 'Stone Fists', 17: 'Wasp Hands', 18: 'Acorn Cap', 19: 'Snail Brow',
  20: 'Heron Brow', 21: 'Fly String', 22: 'Rain Beads', 23: 'Still Pond', 24: 'Root Belt', 25: 'Snap Belt',
  26: 'Breakwater',
};
const OUTFITS = {
  'outfit 1': [7, 10, 15, 9, 11], 'outfit 2': [8, 13, 16, 5, 4], 'outfit 3': [2, 14, 17, 1, 6],
  'outfit 4': [3, 13, 17, 1, 12],
};
// The places whose finds lie within his outline or above it: helmet, necklace
// and belt.
const HEAD_AND_MIDDLE = [[18, 19, 20], [21, 22, 23], [24, 25, 26]];
const OF_TEN = {
  'ten 1': [7, 10, 15, 9, 11, 18, 21, 24, 27, 28], 'ten 2': [3, 13, 16, 1, 4, 20, 23, 26, 29, 30],
};
// The movements each sword's strikes show (src/web/moves.blood); Twin Cut's
// spin is every third strike.
const SWINGS = { 0: [1, 2, 3, 4], 7: [1, 3, 9], 8: [2, 3, 10], 3: [3, 8, 10], 2: [1, 2, 4, 9] };
const isFlare = (kind) => kind >= 5 && kind <= 7;
// What shoes and armor multiply (src/web/gear.blood); the others change nothing.
const GAIT = {
  9: { hop: 0.7, brake: 1, dash: 0.8 }, 5: { hop: 1.6, brake: 0.9, dash: 1 }, 1: { hop: 0.45, brake: 1, dash: 0.45 },
  10: { hop: 0.9, brake: 1.1, dash: 1 }, 13: { hop: 0.7, brake: 1.35, dash: 0.85 },
  14: { hop: 1.15, brake: 0.8, dash: 1 },
};
// The show input that leaves the bugs, the finds and the display out; with 8
// added Bob is left out too, and only the ground is drawn.
const INPUT_SHOW = 13;
const [SHOWN, GROUND_ONLY] = [1, 9];
// Two finds of a place differ in at least this many of his pixels.
const APART = 60;
const COLOURS = [[91, 120, 150], [184, 96, 10], [138, 79, 216]];

// The read-out of src/web/scene.blood.
function decode(a) {
  if (a[0] !== 2) throw new Error(`the read-out has version ${a[0]}, this check reads 2`);
  const count = a[42];
  let at = 43 + 5 * count + 12;
  const worn = a.slice(at + 1, at + 1 + a[at]);
  at += a[at] + 2;
  const lying = a[at];
  at += 1 + 4 * lying + 3;
  const open = a[at] === 1;
  const carried = a.slice(at + 4, at + 4 + a[at + 3]);
  return {
    worn, lying, open, carried, tick: a[1], x: a[2], y: a[3], drawnX: a[4], drawnY: a[5], matrix: a.slice(12, 28),
    print: `${a[29]}:${a[28]}`, state: a[36], sweeps: a[37], shut: a[a.length - 18] !== 0,
    kind: a[a.length - 10], wait: a[40], act: a[a.length - 17], feetX: a[a.length - 15], feetZ: a[a.length - 14],
    height: a[a.length - 13], tall: a[a.length - 12],
  };
}
const read = async (page) => decode(await page.chrome.run('window.game.state()'));

// Reads a picture in the page: counts of colours, and how two differ.
const LOOK = `(() => {
  const data = async (png) => {
    const map = await createImageBitmap(new Blob([Uint8Array.from(atob(png), (c) => c.charCodeAt(0))],
      { type: 'image/png' }));
    const paint = new OffscreenCanvas(map.width, map.height).getContext('2d');
    paint.drawImage(map, 0, 0);
    return paint.getImageData(0, 0, map.width, map.height);
  };
  const green = (r, g, b) => g > r + 25 && g > b + 25;
  window.seenIn = async (png, at, colours) => {
    const p = await data(png);
    const out = { green: 0, far: 0, head: 0, eyesLeft: 0, eyesRight: 0, ranks: colours.map(() => 0) };
    for (let y = 0; y < p.height; y += 1) {
      for (let x = 0; x < p.width; x += 1) {
        const i = 4 * (y * p.width + x);
        const [r, g, b] = [p.data[i], p.data[i + 1], p.data[i + 2]];
        const [dx, dy] = [x - at[0], y - at[1]];
        if (Math.abs(r - 212) < 10 && Math.abs(g - 238) < 10 && Math.abs(b - 212) < 10) {
          if (dx < 0) out.eyesLeft += 1; else out.eyesRight += 1;
        }
        colours.forEach(([cr, cg, cb], k) => {
          if (Math.abs(r - cr) < 8 && Math.abs(g - cg) < 8 && Math.abs(b - cb) < 8) out.ranks[k] += 1;
        });
        if (!green(r, g, b)) continue;
        out.green += 1;
        if (Math.hypot(dx, dy) > 230) out.far += 1;
        if (dy < -20) out.head += 1;
      }
    }
    return out;
  };
  // What a dressed picture has over a bare one, each beside its own ground:
  // pixels that were ground and are not now, and that were green and are ink.
  window.shaped = async (bare, dressed) => {
    const [a, ga, b, gb] = [await data(bare[0]), await data(bare[1]), await data(dressed[0]), await data(dressed[1])];
    const unlike = (p, q, i, by) => [0, 1, 2].some((k) => Math.abs(p.data[i + k] - q.data[i + k]) > by);
    let [past, inked] = [0, 0];
    for (let i = 0; i < a.data.length; i += 4) {
      if (!unlike(a, ga, i, 12) && unlike(b, gb, i, 24)) past += 1;
      if (green(a.data[i], a.data[i + 1], a.data[i + 2]) && Math.max(b.data[i], b.data[i + 1], b.data[i + 2]) < 60) {
        inked += 1;
      }
    }
    return { past, inked };
  };
  window.apart = async (one, two) => {
    const [a, b] = [await data(one), await data(two)];
    const light = (p, i) => 0.2126 * p.data[i] + 0.7152 * p.data[i + 1] + 0.0722 * p.data[i + 2];
    let [colour, grey] = [0, 0];
    for (let i = 0; i < a.data.length; i += 4) {
      if ([0, 1, 2].some((k) => Math.abs(a.data[i + k] - b.data[i + k]) > 24)) colour += 1;
      if (Math.abs(light(a, i) - light(b, i)) > 20) grey += 1;
    }
    return { colour, grey };
  };
})()`;

// A page of the arena without enemies, Bob dressed in `finds`.
async function dressed(chrome, base, finds, extra = '&quiet=1') {
  const page = await open(chrome, base, `?arena=1&tutorial=0&seed=1${extra}&dress=${finds.join(',')}`);
  await chrome.run(`window.game.input(${INPUT_SHOW}, ${SHOWN}, 0)`);
  await chrome.run(LOOK);
  await page.step(20);
  return page;
}

// Bob cut out of the picture at his own height, and the same cut of the ground
// alone, so that a hop does not move one outfit against another.
async function cut(page) {
  const at = page.at();
  const [x, y] = onScreen(at, at.drawnX, at.drawnY, 1 + at.height);
  const clip = { x: Math.round(x) - 160, y: Math.round(y) - 150, width: 320, height: 300, scale: 1 };
  const draw = (show) => page.chrome.run(`(window.game.input(${INPUT_SHOW}, ${show}, 0), window.game.draw(window.clockMs))`);
  const him = await shot(page, clip);
  await draw(GROUND_ONLY);
  const ground = await shot(page, clip);
  await draw(SHOWN);
  return [him, ground];
}

// Standing, and running up the picture, which shows his back.
async function shapes(chrome, base, finds) {
  const page = await dressed(chrome, base, finds);
  for (let i = 0; i < 120 && page.at().shut; i += 1) await page.step();
  const standing = await cut(page);
  await point(page, BESIDE);
  await key(page, 'w', true);
  await page.step(14);
  const behind = await cut(page);
  await key(page, 'w', false);
  return { standing, behind };
}

// Where his middle is on the picture.
const middle = (page) => onScreen(page.at(), page.at().drawnX, page.at().drawnY, 1);

// The whole picture, read.
async function looked(page) {
  return page.chrome.run(`window.seenIn(${JSON.stringify(await shot(page))}, ${JSON.stringify(middle(page))}, ${JSON.stringify(COLOURS)})`);
}

// One outfit in every pose. Answers its standing picture.
async function poses(chrome, base, label, finds) {
  const page = await dressed(chrome, base, finds);
  const worn = (await read(page)).worn;
  const faults = [];
  const front = async (name) => {
    const got = await looked(page);
    if (got.head < 40) faults.push(`${name}: his head is not green (${got.head})`);
    if (got.far > 0) faults.push(`${name}: green away from him (${got.far})`);
    return got;
  };
  const eyes = async (name) => {
    for (let i = 0; i < 120 && page.at().shut; i += 1) await page.step();
    const got = await front(name);
    if (got.eyesLeft < 20 || got.eyesRight < 20) faults.push(`${name}: eyes ${got.eyesLeft} and ${got.eyesRight}`);
  };
  for (let i = 0; i < 120 && page.at().shut; i += 1) await page.step();
  await eyes('standing');
  const standing = await crop(page);
  const moving = [standing];
  if (PLACES[1].includes(finds[0])) {
    for (let i = 0; i < 1200 && !page.at().shut; i += 1) await page.step();
    const got = await front('eyes shut');
    if (got.eyesLeft + got.eyesRight > 4) faults.push('the lids do not lie over his eyes');
    moving.push(await crop(page));
    for (let i = 0; i < 120 && page.at().shut; i += 1) await page.step();
  }
  await point(page, BESIDE);
  for (const [name, held] of [['down', 's'], ['up', 'w'], ['side', 'd']]) {
    await key(page, held, true);
    await page.step(14);
    if (name === 'up') await front(name); else await eyes(name);
    moving.push(await crop(page));
    await key(page, held, false);
    await page.step(10);
  }
  await key(page, 'd', true);
  await page.step(6);
  await key(page, 'space', true);
  await page.step(4);
  moving.push(await crop(page));
  await front('dash');
  await key(page, 'space', false);
  await key(page, 'd', false);
  await page.step(60);
  const attacks = [];
  const seen = new Set();
  const swings = SWINGS[finds.find((no) => PLACES[0].includes(no)) ?? 0];
  const all = swings.length + 3;
  for (let tries = 0; tries < 60 && seen.size < all; tries += 1) {
    const flare = swings.every((k) => seen.has(k));
    const down = flare ? BY.keys.flareDown : BY.keys.sweepDown;
    const up = flare ? BY.keys.flareUp : BY.keys.sweepUp;
    for (let i = 0; i < 600 && flare && page.at().wait > 0; i += 1) await page.step(10);
    await down(page);
    await page.step(1);
    await up(page);
    await page.step(5);
    const kind = page.at().kind;
    if (kind > 0 && !seen.has(kind)) {
      seen.add(kind);
      attacks.push(await crop(page));
      await front(`movement ${kind}`);
    }
    await page.step(flare ? 40 : 20);
  }
  if (seen.size < all) faults.push(`only movements ${[...seen].join(',')}`);
  save(label.replaceAll(' ', '-').toLowerCase(), await join(page, [[label, moving], ['', attacks]], 0.5));
  report(label, faults.length === 0, faults.join('; ') || `worn ${worn.join(',')}, ${moving.length + attacks.length} pictures`);
  return standing;
}

async function looks(chrome, base) {
  const stands = { 0: await poses(chrome, base, 'bare', [0]) };
  for (const place of PLACES) {
    for (const no of place) stands[no] = await poses(chrome, base, NAMES[no], [no]);
  }
  for (const no of HEAD_AND_MIDDLE.flat()) stands[no] = await poses(chrome, base, NAMES[no], [no]);
  for (const [name, finds] of Object.entries({ ...OUTFITS, ...OF_TEN })) await poses(chrome, base, name, finds);
  const bare = await shapes(chrome, base, [0]);
  for (const no of PLACES.slice(1, 4).flat()) {
    const worn = await shapes(chrome, base, [no]);
    for (const [side, words] of [['standing', 'standing'], ['behind', 'from behind']]) {
      const got = await chrome.run(`window.shaped(${JSON.stringify(bare[side])}, ${JSON.stringify(worn[side])})`);
      report(`${NAMES[no]}, ${words}, has its own outline and edge`, got.past >= PAST && got.inked >= INKED,
        `${got.past} pixels past bare Bob's outline, ${got.inked} of ink on his green`);
    }
  }
  // A necklace is not seen from behind.
  for (const no of HEAD_AND_MIDDLE.flat()) {
    const worn = await shapes(chrome, base, [no]);
    await chrome.run(LOOK);
    const sides = HEAD_AND_MIDDLE[1].includes(no) ? ['standing'] : ['standing', 'behind'];
    for (const side of sides) {
      const got = await chrome.run(`window.apart(${JSON.stringify(bare[side][0])}, ${JSON.stringify(worn[side][0])})`);
      report(`${NAMES[no]} shows on him ${side === 'behind' ? 'from behind' : 'standing'}`, got.colour >= APART,
        `${got.colour} pixels unlike bare Bob`);
    }
  }
  // Each belt also lies on top of each armor, and shows there.
  for (const armor of PLACES[1]) {
    const without = await shapes(chrome, base, [armor]);
    const belted = [];
    for (const no of HEAD_AND_MIDDLE[2]) {
      const worn = await shapes(chrome, base, [armor, no]);
      await chrome.run(LOOK);
      for (const side of ['standing', 'behind']) {
        const got = await chrome.run(`window.apart(${JSON.stringify(without[side][0])}, ${JSON.stringify(worn[side][0])})`);
        report(`${NAMES[no]} shows over ${NAMES[armor]} ${side === 'behind' ? 'from behind' : 'standing'}`,
          got.colour >= APART, `${got.colour} pixels changed`);
        write(`belt-${no}-${armor}-${side}`, worn[side][0]);
      }
      // And from the others on the same armor.
      for (const [other, picture] of belted) {
        const got = await chrome.run(`window.apart(${JSON.stringify(picture)}, ${JSON.stringify(worn.standing[0])})`);
        report(`${NAMES[other]} and ${NAMES[no]} are told apart over ${NAMES[armor]}`,
          got.colour >= APART && got.grey >= APART, `${got.colour} pixels in colour, ${got.grey} in grey`);
      }
      belted.push([no, worn.standing[0]]);
    }
  }
  await chrome.run(LOOK);
  // The charms share one look: they are left out.
  for (const place of [...PLACES.slice(0, 4), ...HEAD_AND_MIDDLE]) {
    for (let i = 0; i < place.length; i += 1) {
      for (let j = i + 1; j < place.length; j += 1) {
        const got = await chrome.run(`window.apart(${JSON.stringify(stands[place[i]])}, ${JSON.stringify(stands[place[j]])})`);
        report(`${NAMES[place[i]]} and ${NAMES[place[j]]} are told apart`, got.colour >= APART && got.grey >= APART,
          `${got.colour} pixels in colour, ${got.grey} in grey`);
      }
    }
  }
}

// Bare, each sword, armor, gloves and shoes alone, and the four outfits.
function outfits() {
  const out = [['bare', [0]]];
  for (const place of PLACES.slice(0, 4)) for (const no of place) out.push([NAMES[no], [no]]);
  return [...out, ...Object.entries(OUTFITS)];
}

const degrees = (turn) => (turn > 2.5 ? turn - 4 : turn) * 180 / Math.PI;
const HOPPING = [2, 3, 5, 7];
const [STOPPING, DASHING, RUNNING] = [4, 6, 3];

// One outfit running, stopping, turning, dashing and striking: what was
// measured, its faults and its sheet.
async function moved(chrome, base, label, finds) {
  const page = await dressed(chrome, base, finds);
  const got = { hop: 0, brake: 0, dash: 0, slid: 0, jump: 0, turn: 0, faults: [] };
  let last = null;
  let spot = null;
  const step = async (n = 1) => {
    for (let i = 0; i < n; i += 1) {
      const [at] = await page.step(1);
      if (last && !(last.kind && at.kind)) {
        got.jump = Math.max(got.jump, Math.abs(at.height - last.height));
        if ((at.turn > 2.5) === (last.turn > 2.5)) {
          got.turn = Math.max(got.turn, Math.abs(degrees(at.turn) - degrees(last.turn)));
        }
      }
      last = at;
      if (at.feetDown && HOPPING.includes(at.act)) {
        spot ??= [at.feetX, at.feetZ];
        got.slid = Math.max(got.slid, Math.hypot(at.feetX - spot[0], at.feetZ - spot[1]));
      } else spot = null;
      if (at.act === RUNNING) got.hop = Math.max(got.hop, at.height);
      if (at.act === STOPPING) got.brake = Math.max(got.brake, 1 - at.tall);
      if (at.act === DASHING) got.dash = Math.max(got.dash, at.height);
    }
  };
  const film = async (every, count = 8) => {
    const out = [];
    for (let i = 0; i < count; i += 1) {
      await step(i === 0 ? 1 : every);
      out.push(await crop(page));
    }
    return out;
  };
  const rows = [];
  await point(page, BESIDE);
  await step(5);
  await key(page, 'd', true);
  await step(20);
  rows.push([`${label}: run`, await film(2)]);
  await step(60);
  await key(page, 'd', false);
  rows.push(['stop', await film(2)]);
  await step(20);
  await key(page, 'd', true);
  await step(30);
  await key(page, 'd', false);
  await key(page, 'a', true);
  rows.push(['turn', await film(1)]);
  await step(20);
  await key(page, 'a', false);
  await step(30);
  await key(page, 'space', true);
  rows.push(['dash', await film(1)]);
  await key(page, 'space', false);
  await step(60);

  // Strikes until every swing of the sword has shown, three of them filmed.
  const sword = finds.find((no) => PLACES[0].includes(no)) ?? 0;
  const shown = new Set();
  const strikes = [];
  for (let n = 0; n < 40 && (n < 3 || shown.size < SWINGS[sword].length); n += 1) {
    await BY.keys.sweepDown(page);
    await step(1);
    await BY.keys.sweepUp(page);
    if (page.at().kind > 0) shown.add(page.at().kind);
    if (n < 3) {
      for (const wait of [0, 4, 5]) {
        if (wait) await step(wait);
        strikes.push(await crop(page));
      }
    }
    await step(30);
  }
  rows.push(['strikes', strikes]);
  save(`move-${label.replaceAll(' ', '-').toLowerCase()}`, await join(page, rows, 0.5));
  const swings = [...shown].sort((a, b) => a - b).join(',');
  if (swings !== SWINGS[sword].join(',')) got.faults.push(`swings ${swings}, not ${SWINGS[sword].join(',')}`);
  if (got.slid > 0.02) got.faults.push(`feet slide ${got.slid.toFixed(3)} m`);
  if (got.jump > 0.35) got.faults.push(`height jumps ${got.jump.toFixed(3)} m`);
  if (got.turn > 60) got.faults.push(`turns ${got.turn.toFixed(0)} degrees a picture`);
  got.swings = swings;
  return got;
}

const factor = (finds, what) => {
  const value = finds.reduce((all, no) => all * (GAIT[no]?.[what] ?? 1), 1);
  return what === 'dash' ? Math.min(1, value) : value;
};

async function move(chrome, base) {
  const all = [];
  for (const [name, finds] of outfits()) all.push({ name, finds, got: await moved(chrome, base, name, finds) });
  // Each measure stands in the order of what the outfit multiplies it by.
  for (const what of ['hop', 'brake', 'dash']) {
    const order = [...all].sort((a, b) => factor(a.finds, what) - factor(b.finds, what));
    for (let i = 1; i < order.length; i += 1) {
      const [one, two] = [order[i - 1], order[i]];
      const apart = factor(two.finds, what) - factor(one.finds, what);
      const by = two.got[what] - one.got[what];
      const ok = apart < 0.001 ? Math.abs(by) <= 0.015 : apart >= 0.05 ? by > 0.002 : by > -0.005;
      if (!ok) two.got.faults.push(`${what} ${two.got[what].toFixed(3)} against ${one.name} ${one.got[what].toFixed(3)}`);
    }
  }
  for (const { name, got } of all) {
    report(name, got.faults.length === 0, got.faults.join('; ')
      || `hop ${got.hop.toFixed(3)} m, brake ${got.brake.toFixed(3)}, dash ${got.dash.toFixed(3)} m, feet ${got.slid.toFixed(3)} m, `
      + `jump ${got.jump.toFixed(3)} m, turn ${got.turn.toFixed(0)} degrees, swings ${got.swings}`);
  }
}

// The inputs a check sends the game: less motion, and the show with his blade
// and streaks left out (src/web/input.blood, scene.blood).
const INPUT_CALM = 15;
const NO_BLADE = SHOWN + 64;

// How many pixels differ below his eyes, so that a blink does not count. The
// eyes are found in `one`; seen from behind there are none and no blink either.
const BELOW_EYES = `window.below = async (one, two) => {
  const data = async (png) => {
    const map = await createImageBitmap(new Blob([Uint8Array.from(atob(png), (c) => c.charCodeAt(0))],
      { type: 'image/png' }));
    const paint = new OffscreenCanvas(map.width, map.height).getContext('2d');
    paint.drawImage(map, 0, 0);
    return paint.getImageData(0, 0, map.width, map.height);
  };
  const [a, b] = [await data(one), await data(two)];
  let eyes = -1;
  for (let i = 0; i < a.data.length; i += 4) {
    if ([212, 238, 212].every((c, k) => Math.abs(a.data[i + k] - c) < 10)) eyes = Math.floor(i / 4 / a.width);
  }
  let count = 0;
  // A lid reaches a little below the eye it shuts.
  for (let i = 4 * a.width * (eyes + 4); i < a.data.length; i += 4) {
    if ([0, 1, 2].some((k) => Math.abs(a.data[i + k] - b.data[i + k]) > 24)) count += 1;
  }
  return count;
}`;

// One run of the keys, with less motion (`calm`) or without: a picture at each
// moment, with its name.
async function ran(chrome, base, finds, calm) {
  const page = await dressed(chrome, base, finds);
  await chrome.run(`(window.game.input(${INPUT_SHOW}, ${NO_BLADE}, 0), window.game.input(${INPUT_CALM}, ${calm ? 1 : 0}, 0))`);
  const got = [];
  const take = async (name) => {
    const full = await looked(page);
    got.push({ name, sheet: await crop(page), far: full.far });
  };
  await point(page, BESIDE);
  await page.step(5);
  await key(page, 'd', true);
  await page.step(4);
  await take('start');
  await page.step(30);
  await key(page, 'space', true);
  await page.step(4);
  await take('dash');
  await key(page, 'space', false);
  await page.step(40);
  await key(page, 'd', false);
  await page.step(3);
  await take('stop 3');
  await page.step(5);
  await take('stop 8');
  await page.step(40);
  const sword = finds.find((no) => PLACES[0].includes(no)) ?? 0;
  const swings = SWINGS[sword];
  const seen = new Set();
  for (let tries = 0; tries < 60 && seen.size < swings.length + 3; tries += 1) {
    const flare = swings.every((k) => seen.has(k));
    for (let i = 0; i < 600 && flare && page.at().wait > 0; i += 1) await page.step(10);
    await (flare ? BY.keys.flareDown : BY.keys.sweepDown)(page);
    await page.step(1);
    await (flare ? BY.keys.flareUp : BY.keys.sweepUp)(page);
    await page.step(4);
    const kind = page.at().kind;
    if (kind > 0 && !seen.has(kind)) {
      seen.add(kind);
      await take(`strike ${kind}`);
    }
    if (seen.size < swings.length + 3) await page.step(flare ? 40 : 20);
  }
  // 60 ticks after the last key. He struck where he stands, so the camera has
  // long been still.
  await page.step(56);
  await take('rest');
  // His breath comes round again here, so that only what he wears can differ.
  await page.step(192);
  await take('long after');
  return { got, strikes: seen.size, all: swings.length + 3 };
}

async function trail(chrome, base) {
  const apart = (one, two) => chrome.run(`window.below(${JSON.stringify(one)}, ${JSON.stringify(two)})`);
  const armors = new Set(PLACES[1]);
  const shoes = new Set(PLACES[3]);
  const cases = [['bare', [0]], ...[...PLACES[1], ...PLACES[2], ...PLACES[3], 4].map((no) => [NAMES[no], [no]]),
    ...Object.entries(OUTFITS)];
  for (const [name, finds] of cases) {
    const still = await ran(chrome, base, finds, true);
    const swung = await ran(chrome, base, finds, false);
    await chrome.run(BELOW_EYES);
    const faults = [];
    const by = {};
    const names = swung.got.map((p) => p.name);
    if (names.join() !== still.got.map((p) => p.name).join()) faults.push('the two runs took different pictures');
    if (swung.strikes < swung.all) faults.push(`only ${swung.strikes} of ${swung.all} strikes`);
    for (const [i, one] of swung.got.entries()) {
      if (one.far > 0) faults.push(`${one.name}: green away from him (${one.far})`);
      // At rest his breath would be counted: that is judged below.
      if (one.name !== 'rest' && one.name !== 'long after') by[one.name] = await apart(still.got[i].sheet, one.sheet);
    }
    // His breath shows without less motion: at rest the two moments of the
    // same run that breathe alike are held against each other. That the swing
    // is then exactly nothing, not settled to one side, is held by
    // src/web/sway_tests.blood.
    const [rest, late] = ['rest', 'long after'].map((n) => swung.got.find((p) => p.name === n));
    const resting = await apart(rest.sheet, late.sheet);
    const strike = Math.max(0, ...names.filter((n) => n.startsWith('strike')).map((n) => by[n]));
    const stop = Math.max(by['stop 3'], by['stop 8']);
    if (finds.length === 1 && finds[0] === 0) {
      for (const [n, v] of Object.entries(by)) {
        if (v > 20) faults.push(`${n}: bare Bob differs by ${v}`);
      }
    } else {
      const outfit = finds.length > 1;
      const shoe = !outfit && shoes.has(finds[0]);
      const need = (what, got, least) => {
        if (got < least) faults.push(`${what}: ${got} pixels, not ${least}`);
      };
      if (shoe) need('dash', by.dash, 40);
      else {
        need('dash', by.dash, 100);
        need('start', by.start, 40);
        need('stop', stop, 40);
      }
      if (outfit || armors.has(finds[0])) need('strike', strike, 40);
    }
    if (resting > 20) faults.push(`at rest ${resting} pixels differ`);
    const row = (run) => run.got.filter((p) => p.name !== 'long after').map((p) => p.sheet);
    save(`trail-${name.replaceAll(' ', '-').toLowerCase()}`,
      await join({ chrome }, [[`${name}: still`, row(still)], ['swinging', row(swung)]], 0.5));
    report(name, faults.length === 0, faults.join('; ')
      || `start ${by.start}, dash ${by.dash}, stop ${by['stop 3']} and ${by['stop 8']}, strike ${strike}, at rest ${resting}`);
  }
}

// Every sheet of looks and move under the one of the same name in the folder.
async function compare(chrome, base) {
  const folder = process.argv[3];
  if (folder && !existsSync(folder)) throw new Error('use: node tools/check-gear.mjs compare [<folder of sheets>]');
  await looks(chrome, base);
  if (!folder) return;
  await move(chrome, base);
  mkdirSync(`${OUT}/compare`, { recursive: true });
  const keep = saver(`${OUT}/compare`);
  const file = (name) => name.replaceAll(' ', '-').toLowerCase();
  const worn = PLACES.slice(1, 4).flat().map((no) => file(NAMES[no]));
  const mustChange = new Set([...worn, ...worn.map((name) => `move-${name}`)]);
  const faults = [];
  for (const name of sheets) {
    const before = `${folder.replace(/\/$/, '')}/${name}.png`;
    // The sheets of the finds and outfits added since have nothing to be held to.
    const added = [...HEAD_AND_MIDDLE.flat().map((no) => file(NAMES[no])), ...Object.keys(OF_TEN).map(file)];
    if (!existsSync(before)) {
      if (added.includes(name)) continue;
      faults.push(`${name}: no sheet of that name before`);
      continue;
    }
    const got = await chrome.run(`(async (one, two) => {
      const picture = async (text) => createImageBitmap(new Blob([Uint8Array.from(atob(text), (c) => c.charCodeAt(0))],
        { type: 'image/png' }));
      const [a, b] = [await picture(one), await picture(two)];
      const pixels = (map) => {
        const paint = new OffscreenCanvas(map.width, map.height).getContext('2d');
        paint.drawImage(map, 0, 0);
        return paint.getImageData(0, 0, map.width, map.height).data;
      };
      let [most, changed] = [255, 0];
      if (a.width === b.width && a.height === b.height) {
        const [p, q] = [pixels(a), pixels(b)];
        most = 0;
        for (let i = 0; i < p.length; i += 4) {
          const by = Math.max(Math.abs(p[i] - q[i]), Math.abs(p[i + 1] - q[i + 1]), Math.abs(p[i + 2] - q[i + 2]));
          if (by > most) most = by;
          if (by > 24) changed += 1;
        }
      }
      const head = 30;
      const sheet = new OffscreenCanvas(Math.max(a.width, b.width), a.height + b.height + 2 * head);
      const paint = sheet.getContext('2d');
      paint.fillStyle = '#000';
      paint.fillRect(0, 0, sheet.width, sheet.height);
      paint.font = '20px sans-serif';
      paint.fillStyle = '#fff';
      paint.fillText('before', 8, 22);
      paint.drawImage(a, 0, head);
      paint.fillText('after', 8, a.height + head + 22);
      paint.drawImage(b, 0, a.height + 2 * head);
      const bytes = new Uint8Array(await (await sheet.convertToBlob({ type: 'image/png' })).arrayBuffer());
      let text = '';
      for (let i = 0; i < bytes.length; i += 32768) text += String.fromCharCode(...bytes.subarray(i, i + 32768));
      return { most, changed, png: btoa(text) };
    })(${JSON.stringify(readFileSync(before).toString('base64'))}, ${JSON.stringify(readFileSync(`${OUT}/${name}.png`).toString('base64'))})`);
    keep(name, got.png);
    if ((name === 'bare' || name === 'move-bare') && got.most > 24) faults.push(`${name}: bare Bob differs by ${got.most}`);
    if (mustChange.has(name) && got.changed === 0) faults.push(`${name}: nothing changed`);
  }
  report('the sheets before and after', faults.length === 0, faults.join('; ')
    || `${sheets.length} pairs, bare Bob unchanged, every armor, gloves and shoes changed`);
}

// The presses of one outfit; `before` is what he was doing.
const PRESSES = [
  { name: 'move', before: 'standing', press: (p) => key(p, 'd', true), shows: (at) => at.act === 2 },
  {
    name: 'turn back', before: 'running', shows: (at) => at.act === 5,
    press: async (p) => { await key(p, 'd', false); await key(p, 'a', true); },
  },
  { name: 'dash', before: 'standing', press: (p) => key(p, 'space', true), shows: (at) => at.act === DASHING },
  { name: 'dash while running', before: 'running', press: (p) => key(p, 'space', true), shows: (at) => at.act === DASHING },
  {
    name: 'sweep', before: 'standing', attack: true, press: (p) => key(p, '1', true),
    shows: (at) => at.kind > 0 && !isFlare(at.kind),
  },
  { name: 'flare', before: 'standing', attack: true, press: (p) => key(p, '2', true), shows: (at) => isFlare(at.kind) },
];

async function press(chrome, base) {
  for (const [name, finds] of outfits()) {
    const faults = [];
    const shares = [];
    for (const one of PRESSES) {
      const reach = one.attack ? 0 : 3;
      const brought = async () => {
        const page = await dressed(chrome, base, finds);
        await point(page, BESIDE);
        if (one.before === 'running') {
          await key(page, 'd', true);
          await page.step(30);
        }
        return page;
      };
      // Chrome holds a key down across pages until it is let go.
      const let_go = async (page) => {
        for (const held of ['d', 'a', 'space', '1', '2']) await key(page, held, false);
      };
      let page = await brought();
      await page.step(1);
      const without = await green(page, reach);
      await let_go(page);
      page = await brought();
      await one.press(page);
      const [at] = await page.step(1);
      const pressed = await green(page, reach);
      await let_go(page);
      const share = one.attack ? added(without, pressed) : differ(without, pressed);
      shares.push(`${one.name} ${(100 * share).toFixed(0)}%`);
      if (!one.shows(at) || without.length <= 200 || share < (one.attack ? ADDED.standing : CHANGED)) {
        faults.push(`${one.name}: act ${at.act}, attack ${at.kind}, ${(100 * share).toFixed(1)}% of ${without.length}`);
      }
    }
    report(name, faults.length === 0, faults.join('; ') || shares.join(', '));
  }
}

const PANEL_KEYS = {
  b: ['KeyB', 'b', 66], e: ['KeyE', 'e', 69], x: ['KeyX', 'x', 88], up: ['ArrowUp', 'ArrowUp', 38],
  down: ['ArrowDown', 'ArrowDown', 40], left: ['ArrowLeft', 'ArrowLeft', 37],
};
async function tap(page, name) {
  const [code, text, number] = PANEL_KEYS[name];
  for (const type of ['rawKeyDown', 'keyUp']) {
    await page.chrome.send('Input.dispatchKeyEvent', { type, code, key: text, windowsVirtualKeyCode: number });
  }
}

// His box, as bytes of a picture, without the panel: it lies over a part of the
// box, and a changed panel is not a changed Bob.
async function box(page) {
  const hide = (value) => page.chrome.run(`document.getElementById('bag').style.visibility = '${value}'`);
  await hide('hidden');
  const picture = await crop(page);
  await hide('');
  return picture;
}

// A press on a slot of the panel: 0 to 9 a place, 10 and on the backpack.
async function pressSlot(page, slot) {
  const spot = await page.chrome.run(`(() => {
    const b = document.querySelector('#bag .bag-s${slot}').getBoundingClientRect();
    return [b.x + b.width / 2, b.y + b.height / 2];
  })()`);
  await point(page, spot);
  await mouse(page, 'mousePressed', 'left', spot);
  await mouse(page, 'mouseReleased', 'left', spot);
}

async function swap(chrome, base) {
  // A find of each place with its own rank's colour: Whetstone (slate), Beetle
  // Back (amber), Wasp Hands (violet), Spring Leg (amber).
  const finds = [7, 13, 17, 5];
  const page = await dressed(chrome, base, finds);
  const rank = { 7: 0, 13: 1, 17: 2, 5: 1 };
  await tap(page, 'b');
  await page.step(1);
  // Drop what is in the four places: it lies at his feet.
  for (let place = 0; place < 4; place += 1) {
    await pressSlot(page, place);
    await tap(page, 'x');
    await page.step(1);
  }
  await tap(page, 'b');
  await page.step(2);
  let at = await read(page);
  report('he drops all four and is bare', at.worn.every((no) => no === 0) && at.lying === 4,
    `worn ${at.worn.join(',')}, ${at.lying} lying`);
  await point(page, BESIDE);
  await key(page, 'd', true);
  await BY.keys.sweepDown(page);
  await page.step(2);
  const began = await read(page);
  for (let n = 1; n <= 4; n += 1) {
    const before = await looked(page);
    const was = await read(page);
    await tap(page, 'e');
    await page.step(1);
    const now = await read(page);
    const after = await looked(page);
    const put = now.worn.find((no, i) => no !== was.worn[i] && no !== 0);
    const colour = rank[put];
    report(`take ${n}: ${NAMES[put] ?? 'nothing'} is on him in the next picture`,
      put !== undefined && after.ranks[colour] > before.ranks[colour] + 5,
      put === undefined ? `worn ${now.worn.join(',')}` : `its colour ${before.ranks[colour]} then ${after.ranks[colour]} pixels`);
    save(`swap-${n}`, await box(page));
  }
  await page.step(30);
  at = await read(page);
  report('he runs and strikes on', at.x > began.x + UNIT && at.sweeps > began.sweeps,
    `${((at.x - began.x) / UNIT).toFixed(1)} m, ${at.sweeps - began.sweeps} sweeps`);
  await BY.keys.sweepUp(page);
  await key(page, 'd', false);

  // In the arena with enemies he falls when nothing is done.
  const other = await dressed(chrome, base, finds, '');
  let now = await read(other);
  for (let i = 0; i < 600 && now.state === 0; i += 1) {
    await other.step(60);
    now = await read(other);
  }
  const fell = now.state !== 0;
  await other.step(400);
  now = await read(other);
  const bare = await looked(other);
  report('after a fall in the arena he is bare again', fell && now.worn.every((no) => no === 0)
    && bare.ranks.every((n) => n < 5), `fell ${fell}; worn ${now.worn.join(',')}; rank pixels ${bare.ranks.join(',')}`);
}

// The camera's turn about the upright axis (src/web/view.blood).
const YAW = 0.70;

// The panel's left edge, how wide it is and his right edge.
async function beside(page) {
  const panel = await page.chrome.run(`(() => {
    const b = document.getElementById('bag').getBoundingClientRect();
    return { left: b.left, width: b.width };
  })()`);
  const at = page.at();
  const m = at.matrix;
  const size = await page.chrome.run('({ w: window.innerWidth, h: window.innerHeight })');
  // His grid is 15 pixels of 0.15 m, drawn at his normal size. Facing the
  // camera, his right edge lies along the screen's right, turned by its yaw.
  const half = 7.5 * 0.15 + 0.1;
  const x = (at.drawnX - ARENA / 2) / UNIT + half * Math.cos(YAW);
  const z = (at.drawnY - ARENA / 2) / UNIT - half * Math.sin(YAW);
  const part = (row) => m[row] * x + m[row + 4] * 1.0 + m[row + 8] * z + m[row + 12];
  return { edge: panel.left, width: panel.width, right: (part(0) / part(3) + 1) / 2 * size.w };
}

const clear = (room) => room.right < room.edge;
const where = (room) => `the panel begins at ${room.edge.toFixed(0)}, he ends at ${room.right.toFixed(0)}`;

// Opened in the middle of a run or a strike, he holds still.
async function held(chrome, base, name, start) {
  const page = await dressed(chrome, base, [3, 14, 16, 1, 12]);
  await point(page, BESIDE);
  await start(page);
  await tap(page, 'b');
  await page.step(2);
  const before = await box(page);
  await page.step(60);
  const after = await box(page);
  const got = await chrome.run(`window.apart(${JSON.stringify(before)}, ${JSON.stringify(after)})`);
  report(`opened in the middle of a ${name}, his pictures 60 pictures apart are the same`,
    (await read(page)).open && got.colour === 0, `${got.colour} pixels changed`);
  await save(`held-${name}`, after);
}

async function opened(chrome, base) {
  const page = await dressed(chrome, base, [7, 13, 15, 9, 11]);
  await tap(page, 'b');
  await page.step(2);
  await save('open-1280', await shot(page));
  let room = await beside(page);
  report('1280 x 800: the panel and he do not overlap', clear(room), where(room));
  const first = await read(page);
  // The sword's place is chosen; by the table of ways, down to the armor and
  // the gloves, down to the ring and left to the shoes.
  const ways = [[], ['down'], ['down'], ['down', 'left']];
  for (const [place, name] of ['sword', 'armor', 'gloves', 'shoes'].entries()) {
    for (const way of ways[place]) await tap(page, way);
    await page.step(1);
    const before = await box(page);
    await tap(page, 'x');
    await page.step(1);
    const after = await box(page);
    const got = await chrome.run(`window.apart(${JSON.stringify(before)}, ${JSON.stringify(after)})`);
    const now = await read(page);
    report(`dropping the ${name} shows on him in the next picture`, got.colour >= APART
      && now.tick === first.tick && now.print === first.print, `${got.colour} pixels changed; worn in place ${place} ${now.worn[place]} until the next tick`);
  }
  await tap(page, 'b');
  await page.step(5);

  // Carried finds put on from the backpack.
  const other = await open(chrome, base, '?take=1&carried=3&tutorial=0');
  await chrome.run(`window.game.input(${INPUT_SHOW}, 1, 0)`);
  await chrome.run(LOOK);
  await other.step(5);
  await tap(other, 'b');
  await other.step(2);
  const start = await read(other);
  // Ink Wake into the empty shoes, then Twin Cut for the Whetstone.
  for (const name of ['boots', 'sword']) {
    const before = await box(other);
    await tap(other, 'e');
    await other.step(1);
    const after = await box(other);
    const got = await chrome.run(`window.apart(${JSON.stringify(before)}, ${JSON.stringify(after)})`);
    const now = await read(other);
    report(`putting on the ${name} shows on him in the next picture`, got.colour >= APART
      && now.tick === start.tick && now.print === start.print, `${got.colour} pixels changed`);
  }
  await save('open-swapped', await shot(other));

  await chrome.send('Emulation.setDeviceMetricsOverride',
    { width: 1024, height: 640, deviceScaleFactor: 1, mobile: false });
  await chrome.run('window.game.setSize(1024, 640)');
  await other.step(3);
  await save('open-1024', (await chrome.send('Page.captureScreenshot', { format: 'png' })).data);
  room = await beside(other);
  report('1024 x 640: the panel and he do not overlap', clear(room) && room.width <= 370, where(room));
  await chrome.send('Emulation.clearDeviceMetricsOverride');
  await chrome.run(`window.game.setSize(${WIDTH}, ${HEIGHT})`);

  // B with a movement key held: the camera led toward where he ran.
  for (const [width, height] of [[1280, 800], [1024, 640]]) {
    for (const way of ['d', 'a', 'w', 's']) {
      const running = await dressed(chrome, base, [3, 14, 16, 1, 12]);
      if (width !== WIDTH) {
        await chrome.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
        await chrome.run(`window.game.setSize(${width}, ${height})`);
      }
      await point(running, BESIDE);
      await key(running, way, true);
      await running.step(60);
      await tap(running, 'b');
      await running.step(2);
      room = await beside(running);
      report(`${width} x ${height}, B while running with ${way}: the panel and he do not overlap`,
        (await read(running)).open && clear(room), where(room));
      if (way === 'd') {
        await save(`open-running-${width}`, (await chrome.send('Page.captureScreenshot', { format: 'png' })).data);
      }
      await key(running, way, false);
      await chrome.send('Emulation.clearDeviceMetricsOverride');
    }
  }

  await held(chrome, base, 'run', async (on) => {
    await key(on, 'd', true);
    await on.step(30);
  });
  await held(chrome, base, 'strike', async (on) => {
    await BY.keys.sweepDown(on);
    await on.step(8);
  });
}

// Plays `text` in a fresh picture up to the tick `ticks`.
async function replayed(chrome, base, text, ticks) {
  const page = await open(chrome, base, '?dungeon=1&tutorial=0');
  if (!await chrome.run(`window.game.play(${JSON.stringify(text)})`)) return null;
  let at = await read(page);
  while (at.tick < ticks) {
    await page.step(Math.min(ticks - at.tick, 200));
    at = await read(page);
  }
  return at;
}

// Fights the nearest with real presses until two finds or more are carried.
async function gather(page) {
  let at = await read(page);
  for (let tries = 0; tries < 3000 && !(at.carried.length >= 2 && at.worn.filter(Boolean).length >= 2); tries += 1) {
    if (tries % 12 === 5) await key(page, 'space', true);
    if (tries % 12 === 6) await key(page, 'space', false);
    const state = await page.chrome.run('window.game.state()');
    const enemies = [];
    for (let i = 0; i < state[42]; i += 1) enemies.push({ x: state[45 + 5 * i], y: state[46 + 5 * i] });
    const far = (e) => Math.hypot(e.x - at.x, e.y - at.y);
    const near = enemies.sort((a, b) => far(a) - far(b));
    if (at.state === 0 && near.length) {
      if (at.lying) await tap(page, 'e');
      const [x, y] = onScreen(page.at(), near[0].x, near[0].y, 0.3);
      const spot = [Math.max(5, Math.min(WIDTH - 5, x)), Math.max(5, Math.min(HEIGHT - 5, y))];
      await point(page, spot);
      await mouse(page, 'mousePressed', 'left', spot);
      await mouse(page, 'mouseReleased', 'left', spot);
    }
    await page.step(8);
    at = await read(page);
  }
  return at;
}

async function replay(chrome, base) {
  let at;
  let page;
  for (const seed of [3, 11, 23, 41]) {
    page = await open(chrome, base, `?dungeon=1&seed=${seed}&tutorial=0`);
    await page.step(30);
    at = await gather(page);
    if (at.carried.length >= 2) break;
  }
  report('a dungeon run with finds carried', at.carried.length >= 1, `carries ${at.carried.join(', ') || 'none'}`);
  if (at.carried.length === 0) return;
  await tap(page, 'b');
  await page.step(1);
  // Wear a carried find, and then the next, by presses on the first slot.
  for (let i = 0; i < 2; i += 1) {
    await pressSlot(page, 10);
    await page.step(1);
  }
  await tap(page, 'b');
  // Strikes and a dash with what is on now, and the last strike still showing.
  await key(page, 'space', false);
  await page.step(30);
  await point(page, BESIDE);
  await key(page, 'd', true);
  await key(page, 'space', true);
  await page.step(30);
  await key(page, 'space', false);
  await key(page, 'd', false);
  await BY.keys.sweepDown(page);
  await page.step(64);
  await BY.keys.sweepUp(page);
  await page.step(4);
  at = await read(page);
  const text = await chrome.run('window.game.record()');
  writeFileSync(`${OUT}/swap.json`, `${text}\n`);
  const made = JSON.parse(text);
  const swaps = made.inputs.filter((i) => i.bag === 1).length;
  const dashes = made.inputs.filter((i) => i.dash).length;
  report('the swaps and dashes are in the recording', swaps >= 1 && dashes >= 1 && made.gear === 3,
    `${swaps} swap(s), ${dashes} dash(es), ${made.ticks} ticks`);
  const again = await replayed(chrome, base, text, made.ticks);
  report('it plays back the same', again !== null && again.tick === at.tick && again.print === at.print
    && again.worn.join() === at.worn.join(), `tick ${again?.tick} of ${at.tick}; ${again?.print === at.print ? 'the same' : 'DIFFERENT'}`);
  const movements = (a) => [a.sweeps, a.kind, a.act, a.feetX, a.feetZ, a.height, a.tall].join(' ');
  report('with the same movements', again !== null && movements(again) === movements(at),
    `${movements(at)} against ${again && movements(again)}`);

  for (const name of ['loot-5.json', 'loot-6.json']) {
    const golden = readFileSync(`${ROOT}replays/${name}`, 'utf8');
    const file = JSON.parse(golden);
    const run = await replayed(chrome, base, golden, file.ticks);
    const want = BigInt(`0x${file.expect.at(-1).fingerprint}`);
    report(`replays/${name} reaches its last answer in the picture`,
      run !== null && run.print === `${want >> 32n}:${want & 0xffffffffn}`, `tick ${run?.tick}, worn ${run?.worn.join(',')}`);
  }
}

await runCase({ looks, trail, compare, swap, open: opened, move, press, replay }, 'check-gear.mjs', OUT);
