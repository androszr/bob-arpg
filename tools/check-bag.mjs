// The backpack, in Chrome, with real keys and pointer. Builds first, serves
// build/web on 127.0.0.1 and starts Chrome with a throwaway profile inside
// build/.
//
//   node tools/check-bag.mjs pause    B in a fight with D and 1 held stops it;
//                                     B again goes on, no tick made up
//   node tools/check-bag.mjs change   wear, swap, drop a carried and a worn find,
//                                     by keys and by mouse, and every way of
//                                     the keys through the panel
//   node tools/check-bag.mjs full     twelve carried: E says so and the find
//                                     stays; after a drop it is taken; the whole
//                                     panel shows at two sizes, nothing cut, for
//                                     every pair of finds that share a place
//   node tools/check-bag.mjs rings    a third ring goes only where it was told
//   node tools/check-bag.mjs point    pointing chooses and never undoes a key,
//                                     a click wears, Drop drops; a low click
//                                     never drops, Drop sits small in the top
//                                     left corner, a press that slides off it
//                                     does nothing
//   node tools/check-bag.mjs pictures a picture for each of the 30 finds, all
//                                     different, Bob's changing with each; look
//                                     at the sheet and the panel in grey
//   node tools/check-bag.mjs items    the ten finds drawn in ink: today's
//                                     picture until made, then the inked one in
//                                     the open backpack; the three frames told
//                                     apart without colour; the first picture no
//                                     later for the making and no slice long
//                                     (look at build/bag-check/items.png)
//   node tools/check-bag.mjs replay   a dungeon run with changes, and
//                                     replays/loot-4.json, played back the same
//
// Pictures in build/bag-check/. Exit 0 or 1.
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { startChrome, unlessGone } from './chrome.mjs';
import { address, serve } from './serve.mjs';
import { artInFrame, framesApart } from './slot-art.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const OUT = `${ROOT}build/bag-check`;
const UNIT = 1024;
const ARENA = 40 * UNIT;
const SIZES = [[1280, 800], [1024, 640]];
const BLADE_PLACE = 0;
const NICKED_EDGE = 8;

let failed = 0;
function report(name, ok, detail) {
  if (!ok) failed += 1;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}: ${detail}`);
}

// The read-out of src/web/scene.blood.
function decode(a) {
  if (a[0] !== 2) throw new Error(`the read-out has version ${a[0]}, this check reads 2`);
  const count = a[42];
  const enemies = [];
  for (let i = 0; i < count; i += 1) {
    const [id, kind, x, y, life] = a.slice(43 + 5 * i, 48 + 5 * i);
    enemies.push({ id, kind, x, y, life });
  }
  let at = 43 + 5 * count + 12;
  // How many places there are, then the find in each, then the most life.
  const worn = a.slice(at + 1, at + 1 + a[at]);
  at += a[at] + 2;
  const lying = a[at];
  at += 1;
  const ground = [];
  for (let i = 0; i < lying; i += 1, at += 4) ground.push({ serial: a[at], no: a[at + 1], x: a[at + 2], y: a[at + 3] });
  const near = a[at + 2];
  at += 3;
  const carried = a.slice(at + 4, at + 4 + a[at + 3]);
  return {
    enemies, worn, ground, near, open: a[at] === 1, chosen: a[at + 1], places: a[at + 2], carried,
    tick: a[1], x: a[2], y: a[3], matrix: a.slice(12, 28), print: `${a[29]}:${a[28]}`, width: a[30], height: a[31],
    sweeps: a[37], state: a[36], flareWait: a[40],
  };
}

function onScreen(at, x, y, high = 0) {
  const m = at.matrix;
  const [wx, wz] = [(x - ARENA / 2) / UNIT, (y - ARENA / 2) / UNIT];
  const part = (row) => m[row] * wx + m[row + 4] * high + m[row + 8] * wz + m[row + 12];
  const held = (v, most) => Math.max(5, Math.min(most - 5, v));
  return [held((part(0) / part(3) + 1) / 2 * at.width, at.width),
    held((1 - part(1) / part(3)) / 2 * at.height, at.height)];
}
const far = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

const KEYS = {
  b: ['KeyB', 'b', 66], x: ['KeyX', 'x', 88], e: ['KeyE', 'e', 69], w: ['KeyW', 'w', 87], s: ['KeyS', 's', 83],
  a: ['KeyA', 'a', 65], d: ['KeyD', 'd', 68], 1: ['Digit1', '1', 49], space: ['Space', ' ', 32], escape: ['Escape', 'Escape', 27],
  up: ['ArrowUp', 'ArrowUp', 38], down: ['ArrowDown', 'ArrowDown', 40],
  left: ['ArrowLeft', 'ArrowLeft', 37], right: ['ArrowRight', 'ArrowRight', 39],
};

// Where the keys lead from each slot: up, left, down, right (the plan's table).
const BACKPACK = 10;
const WAYS = (() => {
  const places = [[0, 5, 1, 0], [0, 6, 2, 1], [1, 4, 9, 2], [2, 7, 13, 9], [6, 4, 8, 2], [5, 5, 6, 0], [5, 6, 4, 1],
    [4, 8, 12, 3], [4, 8, 10, 7], [2, 3, 15, 9]];
  const above = [8, 7, 7, 3, 3, 9];
  const line = (at) => {
    const [column, first, slot] = [at % 6, at < 6, BACKPACK + at];
    return [first ? above[column] : slot - 6, column > 0 ? slot - 1 : slot, first ? slot + 6 : slot,
      column < 5 ? slot + 1 : slot];
  };
  return [...places, ...Array.from({ length: 12 }, (_, at) => line(at))];
})();
// Aside of the panel, on the fight.
const BESIDE = [300, 400];

async function viewport(chrome, width, height) {
  await chrome.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
}

async function game(chrome, base, query, [width, height] = SIZES[0]) {
  await viewport(chrome, width, height);
  await chrome.goto(`${base}${query}`);
  await unlessGone(chrome.run('window.ready'), chrome.gone);
  await chrome.run(`(window.game.stop(), window.game.setSize(${width}, ${height}),
    window.clockMs = performance.now(), window.game.draw(window.clockMs),
    window.clockMs += 1000, window.game.draw(window.clockMs))`);
  const draw = async (n = 1) => decode(await chrome.run(`(() => {
    for (let i = 0; i < ${n}; i += 1) { window.clockMs += 1000 / 60; window.game.draw(window.clockMs); }
    return window.game.state();
  })()`));
  const key = (type, name) => {
    const [code, text, number] = KEYS[name];
    return chrome.send('Input.dispatchKeyEvent', { type, code, key: text, windowsVirtualKeyCode: number });
  };
  const hold = (name) => key('rawKeyDown', name);
  const letGo = (name) => key('keyUp', name);
  const tap = async (name) => {
    await hold(name);
    await letGo(name);
  };
  const mouse = (type, [x, y], button = 'left') => chrome.send('Input.dispatchMouseEvent', {
    type, x, y, button: type === 'mouseMoved' ? 'none' : button,
    buttons: type === 'mousePressed' ? 1 : 0, clickCount: 1,
  });
  const click = async (spot) => {
    await mouse('mouseMoved', spot);
    await mouse('mousePressed', spot);
    await mouse('mouseReleased', spot);
  };
  return { draw, hold, letGo, tap, click, mouse };
}

// The panel as the page shows it.
const panel = (chrome) => chrome.run(`(() => {
  const at = document.getElementById('bag');
  const text = (selector) => at.querySelector(selector)?.textContent ?? '';
  const slots = [...at.querySelectorAll('[data-slot]')].map((one) => ({
    slot: Number(one.dataset.slot), label: one.getAttribute('aria-label') ?? '',
    name: (one.getAttribute('aria-label') ?? '').split(': ')[1]?.split(', ')[0] ?? '',
    full: one.classList.contains('full'), rank: /rank-(\\d)/.exec(one.className)?.[1] ?? '',
    chosen: one.classList.contains('chosen'), ask: one.classList.contains('ask'),
    current: one.getAttribute('aria-current') === 'true',
  }));
  return { open: !at.hidden, slots, columns: [...at.querySelectorAll('.bag-column')].map((c) => c.textContent),
    count: text('.bag-count'), live: at.querySelector('.bag-count')?.getAttribute('aria-live'), filled: text('.bag-filled'), text: at.textContent };
})()`);
const carriedIn = (p) => p.slots.filter((s) => s.slot >= BACKPACK && s.full);
const wornIn = (p) => p.slots.filter((s) => s.slot < BACKPACK && s.full);

const middle = (chrome, selector) => chrome.run(`(() => {
  const b = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();
  return [b.x + b.width / 2, b.y + b.height / 2];
})()`);

const words = (chrome) => chrome.run(`({ line: document.getElementById('line').textContent,
  names: [...document.querySelectorAll('#names span')].map((n) => n.textContent) })`);

async function shot(chrome, name) {
  const picture = await chrome.send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(`${OUT}/${name}.png`, Buffer.from(picture.data, 'base64'));
  console.log(`picture ${OUT}/${name}.png`);
}

const spot = (chrome, slot) => middle(chrome, `#bag .bag-slot.bag-s${slot}`);

// The pointer comes to a slot from the fight, so that it is new there.
async function point(chrome, page, slot) {
  await page.mouse('mouseMoved', BESIDE);
  await page.mouse('mouseMoved', await spot(chrome, slot));
}

// Whether all of the panel lies inside itself and the window, at the right,
// with no text cut, no two slots over each other and nothing to scroll.
const FITS = `(() => {
  const at = document.getElementById('bag');
  const box = at.getBoundingClientRect();
  const rect = (one) => one.getBoundingClientRect();
  const inside = (r) => r.left >= box.left - 1 && r.right <= box.right + 1 && r.top >= box.top - 1
    && r.bottom <= box.bottom + 1;
  const parts = [...at.querySelectorAll('.bag-top, .bag-stand, .bag-slot, .bag-lab, .bag-count, .bag-info, '
    + '.bag-column, .bag-keys')];
  const slots = [...at.querySelectorAll('[data-slot]')].map(rect);
  let overlap = 0;
  slots.forEach((a, i) => slots.slice(i + 1).forEach((b) => {
    if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 0.5
      && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 0.5) overlap += 1;
  }));
  let cut = [...at.querySelectorAll('.bag-top span, .bag-lab, .bag-count, .bag-keys, .bag-column *')]
    .filter((n) => n.clientWidth > 0 && n.scrollWidth > n.clientWidth + 1).length;
  const info = at.querySelector('.bag-info');
  const keys = rect(at.querySelector('.bag-keys'));
  if (info.scrollHeight > info.clientHeight + 1) cut += 1;
  if ([...info.children].some((c) => rect(c).bottom > rect(info).bottom + 1)) cut += 1;
  if (rect(info).bottom > keys.top + 1) cut += 1;
  // The ring round a chosen worn slot, 3.5 of the panel's units, stays off its word.
  const labels = [...at.querySelectorAll('.bag-lab')].map(rect);
  if (labels.some((label, i) => label.top < slots[i].bottom + 3.5 * box.width / 400 - 0.5)) cut += 1;
  if (rect(at.querySelector('.bag-count')).bottom > Math.min(...slots.slice(10).map((r) => r.top)) + 1) cut += 1;
  return { slots: slots.length, width: Math.round(box.width), outside: parts.filter((n) => !inside(rect(n))).length,
    overlap, cut, right: Math.round(window.innerWidth - box.right),
    window: box.top >= -1 && box.bottom <= window.innerHeight + 1,
    scrolls: at.scrollHeight > at.clientHeight + 1 || document.documentElement.scrollHeight > window.innerHeight };
})()`;
const fits = (chrome) => chrome.run(FITS);
const well = (f, [width]) => f.width <= Math.floor(width * 0.36) + 1 && f.outside === 0 && f.overlap === 0
  && f.cut === 0 && f.right === 8 && f.window && !f.scrolls;

async function pause(chrome, base) {
  const page = await game(chrome, base, '?arena=1&seed=1&tutorial=0');
  await page.draw(200);
  await page.hold('d');
  await page.hold('1');
  let at = await page.draw(20);
  await page.tap('b');
  const before = await page.draw(1);
  await shot(chrome, 'pause');
  at = await page.draw(300);
  report('300 pictures open are no tick', before.open && at.tick === before.tick && at.print === before.print,
    `tick ${before.tick} then ${at.tick}; fingerprint ${at.print === before.print ? 'the same' : 'CHANGED'}`);
  await page.tap('b');
  const next = await page.draw(1);
  report('the first picture after closing runs one tick', !next.open && next.tick === before.tick + 1,
    `tick ${next.tick}`);
  at = await page.draw(60);
  // A blow that lands holds a few pictures back, so there may be fewer ticks
  // than pictures, never more.
  report('he runs and strikes on', at.x !== next.x && at.sweeps > before.sweeps && at.tick > next.tick + 30
    && at.tick <= next.tick + 60,
    `moved ${(far(next, at) / UNIT).toFixed(2)} m, ${at.sweeps - before.sweeps} sweep(s), ${at.tick - next.tick} ticks in 60 pictures`);
  await page.letGo('d');
  await page.letGo('1');
}

const slotsWell = (p) => p.slots.filter((s) => s.full)
  .every((s) => /, (Pebble|Shell|Pearl)/.test(s.label) && s.rank !== '');

async function change(chrome, base) {
  // Three Pebbles are worn in ten places, five finds carried.
  const page = await game(chrome, base, '?take=1&carried=5');
  let at = await page.draw(5);
  await page.tap('b');
  at = await page.draw(1);
  let p = await panel(chrome);
  report('B opens the panel with what is worn and carried', at.open && p.open && p.slots.length === 22
    && wornIn(p).length === 3 && carriedIn(p).length === 5 && slotsWell(p) && p.count === 'Backpack, 5 of 12'
    && p.filled === '3 of 10 places filled' && p.slots[BACKPACK].chosen && p.columns.length === 2,
  p.slots.filter((s) => s.full).map((s) => s.label).join('; '));
  await shot(chrome, 'open');

  const settle = async () => {
    at = await page.draw(1);
    p = await panel(chrome);
  };
  const first = p.slots[BACKPACK].name;
  await page.tap('e');
  await settle();
  report('E wears the chosen find, shown at once', p.slots[3].label.startsWith('Shoes: Ink Wake')
    && carriedIn(p).length === 4, `${first} -> ${p.slots[3].label}`);
  await page.tap('e');
  await settle();
  report('E swaps with what is worn', p.slots[0].label.startsWith('Sword: Twin Cut')
    && p.slots[BACKPACK].name === 'Whetstone', `${p.slots[0].label}; its slot now ${p.slots[BACKPACK].label}`);

  const quiet = at.tick;
  await page.tap('space');
  await page.tap('1');
  await page.click(BESIDE);
  await settle();
  report('Space, 1 and the mouse beside the panel do nothing', at.tick === quiet && carriedIn(p).length === 4,
    `tick ${at.tick}`);

  const wrong = [];
  for (let from = 0; from < WAYS.length; from += 1) {
    for (let way = 0; way < 4; way += 1) {
      await point(chrome, page, from);
      const name = (from % 2 ? ['w', 'a', 's', 'd'] : ['up', 'left', 'down', 'right'])[way];
      await page.tap(name);
      at = await page.draw(0);
      if (at.chosen !== WAYS[from][way]) wrong.push(`${from} ${name}: ${at.chosen}, not ${WAYS[from][way]}`);
    }
  }
  await settle();
  report('every way of the table by real keys', wrong.length === 0 && at.tick === quiet,
    wrong.join('; ') || `${4 * WAYS.length} presses`);

  await point(chrome, page, BACKPACK);
  const gone = p.slots[BACKPACK].name;
  await page.tap('x');
  await settle();
  report('X drops the chosen carried find', carriedIn(p).length === 3 && !p.text.includes(gone)
    && p.count === 'Backpack, 3 of 12', `dropped ${gone}`);
  await point(chrome, page, 0);
  const worn = p.slots[0].name;
  await page.tap('x');
  await settle();
  report('X drops the chosen worn find', !p.slots[0].full, `dropped ${worn}; now ${p.slots[0].label}`);

  const carried = carriedIn(p)[0];
  await page.click(await spot(chrome, carried.slot));
  await settle();
  report('a click on a carried find wears it', wornIn(p).some((s) => s.name === carried.name),
    `clicked ${carried.label}`);
  const second = carriedIn(p)[0];
  const count = carriedIn(p).length;
  await point(chrome, page, second.slot);
  await settle();
  await page.click(await middle(chrome, `#bag .bag-s${second.slot} button`));
  await settle();
  report('the Drop button drops a carried find', carriedIn(p).length === count - 1, `dropped ${second.name}`);
  const held = wornIn(p)[0];
  await point(chrome, page, held.slot);
  await settle();
  await page.click(await middle(chrome, `#bag .bag-s${held.slot} button`));
  await settle();
  report('the Drop button drops a worn find', !p.slots[held.slot].full, `dropped ${held.name}`);

  await page.tap('space');
  await settle();
  report('Space presses no button', p.open && at.tick === quiet, 'the panel did not change');
  const said = p.text;
  const places = p.slots.slice(0, BACKPACK);
  const names = carriedIn(p);
  await page.tap('escape');
  at = await page.draw(30);
  const bag = await panel(chrome);
  const wornHeld = places.every((s) => s.full === (at.worn[s.slot] !== 0));
  report('after closing the changes hold', !at.open && !bag.open && wornHeld && at.carried.length === names.length
    && at.ground.length >= 3, `worn ${at.worn.join(',')}, carried ${at.carried.join(',')}, ${at.ground.length} lying`);
  console.log(said);
}

// What each of the 30 finds reads as, taken from the panel itself.
async function everyFind(chrome, base) {
  const found = [];
  for (const finds of ['7,10,15,9,11,18,21,24,27,28', '2,13,16,5,4,19,22,25,29,30', '3,14,17,1,6,20,23,26', '8,12']) {
    const page = await game(chrome, base, `?arena=1&quiet=1&tutorial=0&dress=${finds}`);
    await page.draw(5);
    await page.tap('b');
    await page.draw(1);
    for (const one of wornIn(await panel(chrome))) {
      await point(chrome, page, one.slot);
      await page.draw(1);
      found.push(await chrome.run(`(() => {
        const at = document.getElementById('bag');
        const column = at.querySelector('.bag-column');
        const one = at.querySelector('.bag-s${one.slot}');
        return { no: Number(one.dataset.find), rank: /rank-(\\d)/.exec(one.className)[1],
          name: column.querySelector('h3 span').textContent, what: column.querySelectorAll('small')[1].textContent,
          does: column.querySelector('.bag-does').textContent };
      })()`));
    }
  }
  return found;
}

// Every pair of finds that share a place, and every three rings, given to the
// page's own words and measured. The finds roll their least in the game: a
// number of two digits must fit too.
async function details(chrome, base, size, finds) {
  const page = await game(chrome, base, '?arena=1&quiet=1&tutorial=0', size);
  await page.draw(5);
  await page.tap('b');
  await page.draw(1);
  return chrome.run(`(async () => {
    const { showText } = await import('./words.js');
    const finds = ${JSON.stringify(finds)}.map((f) => ({ ...f, does: f.does.replace(/\\d+/, '88'),
      place: f.what.split(' · ')[1] }));
    const line = (heading, f, lead) => ['i', heading, f.rank, f.name, f.what, lead, f.does].join('|');
    const ring = (heading, f) => ['i', heading, f.rank, f.name, '', '', f.does].join('|');
    const bad = [];
    let measured = 0;
    const measure = (name, lines) => {
      showText({ slot: 5, text: lines.join('\\n') });
      const f = ${FITS};
      measured += 1;
      if (f.cut !== 0 || f.outside !== 0 || f.scrolls) bad.push(name + ' ' + JSON.stringify(f));
    };
    const asked = 'n|Which ring comes off? Click one, or A D and E';
    for (const a of finds) {
      for (const b of finds.filter((other) => other.place === a.place)) {
        measure(a.name + ' / ' + b.name, a === b
          ? [asked, line('In the backpack', a, '▲ 88 more'), line('Worn now', b, '')]
          : [asked, line('In the backpack', a, '▲ You gain'), line('Worn now', b, '▼ You lose')]);
      }
    }
    const rings = finds.filter((f) => f.place === 'Ring');
    for (const a of rings) {
      const others = rings.filter((f) => f !== a);
      others.forEach((b, i) => others.slice(i + 1).forEach((c) => measure(a.name + ' / ' + b.name + ' / ' + c.name,
        [line('In the backpack', a, '▲ You gain'), ring('Worn now: ▼ you lose one', b), ring('', c)])));
    }
    return { measured, bad };
  })()`);
}

async function full(chrome, base) {
  const finds = await everyFind(chrome, base);
  report('all 30 finds were read from the panel', new Set(finds.map((f) => f.no)).size === 30, `${finds.length} read`);
  for (const size of SIZES) {
    const page = await game(chrome, base, '?take=1&carried=12', size);
    let at = await page.draw(5);
    const said = await words(chrome);
    report(`${size.join(' x ')}: the find's name says the backpack is full`,
      said.names.some((n) => n.endsWith('· backpack full') && !n.startsWith('E')), said.names.join('; '));
    await page.tap('e');
    at = await page.draw(10);
    const after = await words(chrome);
    report(`${size.join(' x ')}: E says so and the find stays`,
      after.line.includes('Backpack full: press B to make room') && at.ground.some((f) => f.no === NICKED_EDGE)
        && at.carried.length === 12, `line "${after.line}"; ${at.ground.length} lying, ${at.carried.length} carried`);
    await page.tap('b');
    at = await page.draw(1);
    let p = await panel(chrome);
    const f = await fits(chrome);
    report(`${size.join(' x ')}: ten places and twelve carried are all in view`,
      f.slots === 22 && carriedIn(p).length === 12 && well(f, size), JSON.stringify(f));
    const tight = [];
    for (const one of p.slots) {
      await point(chrome, page, one.slot);
      await page.draw(1);
      await chrome.run(`document.querySelectorAll('#bag .bag-does').forEach((n) => {
        n.textContent = n.textContent.replace(/\\d+/, '88');
      })`);
      const seen = await fits(chrome);
      if (!well(seen, size)) tight.push(`${one.label} ${JSON.stringify(seen)}`);
    }
    report(`${size.join(' x ')}: every slot's details fit with the highest roll`, tight.length === 0,
      tight.join('; ') || '22 slots');
    await point(chrome, page, BACKPACK);
    await page.draw(1);
    await shot(chrome, `full-${size[0]}`);
    if (size === SIZES[0]) await shot(chrome, 'full');
    await page.tap('x');
    await page.tap('b');
    at = await page.draw(10);
    await page.tap('e');
    at = await page.draw(10);
    report(`${size.join(' x ')}: after a drop it can be taken`,
      at.worn[BLADE_PLACE] === NICKED_EDGE && at.carried.length === 12,
      `worn blade ${at.worn[BLADE_PLACE]}, ${at.carried.length} carried`);

    const pairs = await details(chrome, base, size, finds);
    report(`${size.join(' x ')}: both columns fit for every pair of a place and every three rings`,
      pairs.bad.length === 0 && pairs.measured > 100, pairs.bad.slice(0, 5).join('; ') || `${pairs.measured} measured`);
  }
}

const RING = 8;
const RING_TWO = 9;
const [GRIT, DEW, SPARK] = [27, 28, 29];
const CHARMS = [4, 6, 11, 12];

async function rings(chrome, base) {
  const open = async (pack = SPARK) => {
    const page = await game(chrome, base, `?arena=1&quiet=1&tutorial=0&dress=${GRIT},${DEW}&pack=${pack}`);
    await page.draw(5);
    await page.tap('b');
    await page.draw(1);
    return page;
  };
  const closed = async (page) => {
    await page.tap('b');
    return page.draw(10);
  };
  const click = async (page, slot) => {
    await page.click(await spot(chrome, slot));
    await page.draw(1);
  };
  const tap = async (page, ...keys) => {
    for (const key of keys) await page.tap(key);
    return page.draw(1);
  };

  let page = await open();
  await tap(page, 'e');
  let p = await panel(chrome);
  report('a third ring asks which comes off', p.count.startsWith('Which ring comes off?') && p.slots[RING].ask
    && p.slots[RING_TWO].ask && p.slots[RING].chosen && p.columns.length === 2
    && p.slots[RING].name === 'Grit Ring' && p.slots[BACKPACK].name === 'Spark Ring' && p.live === 'polite'
    && p.slots[RING].current && !p.slots[RING_TWO].current, `${p.count}; ${p.columns.join(' | ')}`);
  await shot(chrome, 'rings');
  await tap(page, 'x', 'w', 's');
  p = await panel(chrome);
  report('X and the other keys do nothing meanwhile', p.slots[BACKPACK].full && p.slots[RING].chosen
    && p.slots[RING_TWO].full, p.count);

  const gives = [
    ['E gives the left ring', async (on) => tap(on, 'e', 'e'), [SPARK, DEW]],
    ['D and E give the right ring', async (on) => tap(on, 'e', 'd', 'e'), [GRIT, SPARK]],
    ['A click on the left ring gives it', async (on) => { await click(on, BACKPACK); await click(on, RING); }, [SPARK, DEW]],
    ['A click on the right ring gives it', async (on) => { await click(on, BACKPACK); await click(on, RING_TWO); },
      [GRIT, SPARK]],
  ];
  for (const [name, act, want] of gives) {
    page = await open();
    await act(page);
    const at = await closed(page);
    report(name, at.worn[RING] === want[0] && at.worn[RING_TWO] === want[1] && at.carried.length === 1
      && at.carried[0] === (want[0] === SPARK ? GRIT : DEW), `worn ${at.worn[RING]}, ${at.worn[RING_TWO]}; carried ${at.carried}`);
  }

  const keeps = [
    ['Escape keeps both and the panel open', async (on) => tap(on, 'e', 'escape')],
    ['a click beside keeps both and the panel open', async (on) => {
      await tap(on, 'e');
      await on.click(await middle(chrome, '#bag .bag-info'));
      await on.draw(1);
    }],
    ['a click on another slot keeps both', async (on) => { await tap(on, 'e'); await click(on, 0); }],
  ];
  for (const [name, act] of keeps) {
    page = await open();
    await act(page);
    p = await panel(chrome);
    const still = p.open && !p.count.startsWith('Which') && !p.slots[RING].ask;
    const at = await closed(page);
    report(name, still && at.worn[RING] === GRIT && at.worn[RING_TWO] === DEW && at.carried.join() === String(SPARK),
      `worn ${at.worn[RING]}, ${at.worn[RING_TWO]}; carried ${at.carried}`);
  }

  page = await open();
  await tap(page, 'e');
  let at = await closed(page);
  p = await panel(chrome);
  report('B closes and keeps both', !at.open && !p.open && at.worn[RING] === GRIT && at.worn[RING_TWO] === DEW
    && at.carried.join() === String(SPARK), `worn ${at.worn[RING]}, ${at.worn[RING_TWO]}; carried ${at.carried}`);

  // The same ring with a higher number is held by a Blood test; here its twin.
  page = await open(DEW);
  await tap(page, 'e');
  p = await panel(chrome);
  at = await closed(page);
  report('the same ring asks nothing', !p.count.startsWith('Which') && at.worn[RING] === GRIT
    && at.worn[RING_TWO] === DEW && at.carried.join() === String(DEW), `worn ${at.worn[RING]}, ${at.worn[RING_TWO]}`);
}

async function pointing(chrome, base) {
  const page = await game(chrome, base, '?take=1&carried=3');
  let at = await page.draw(5);
  await page.tap('b');
  await page.draw(1);
  const under = await spot(chrome, 12);
  await page.tap('b');
  await page.draw(5);
  // The pointer rests where the panel will open.
  await page.mouse('mouseMoved', under);
  await page.tap('b');
  at = await page.draw(20);
  report('a panel opened under a resting pointer keeps the first choice', at.open && at.chosen === BACKPACK,
    `chosen ${at.chosen}`);
  await point(chrome, page, 0);
  at = await page.draw(1);
  let p = await panel(chrome);
  report('a slot is chosen by pointing', at.chosen === 0 && p.slots[0].chosen && at.carried.length === 3
    && p.slots.filter((one) => one.current).map((one) => one.slot).join() === '0',
    `chosen ${at.chosen}: ${p.slots[0].label}`);
  await page.tap('s');
  at = await page.draw(20);
  report('a key after pointing stays while the pointer rests', at.chosen === 1, `chosen ${at.chosen}`);
  const [x, y] = await spot(chrome, 0);
  await page.mouse('mouseMoved', [x + 1, y]);
  at = await page.draw(1);
  report('and while it stirs inside the slot it was in', at.chosen === 1, `chosen ${at.chosen}`);
  p = await panel(chrome);
  const carried = p.slots[BACKPACK];
  await page.click(await spot(chrome, BACKPACK));
  await page.draw(1);
  p = await panel(chrome);
  report('a click wears', wornIn(p).some((s) => s.name === carried.name), `${carried.label}`);
  await point(chrome, page, BACKPACK);
  await page.draw(1);
  p = await panel(chrome);
  const [count, dropped] = [carriedIn(p).length, p.slots[BACKPACK].name];
  await page.click(await middle(chrome, `#bag .bag-s${BACKPACK} button`));
  await page.draw(1);
  p = await panel(chrome);
  report('Drop on the slot drops', carriedIn(p).length === count - 1, `dropped ${dropped}`);
  const focus = await chrome.run('document.activeElement === document.body');
  report('nothing takes focus', focus, String(focus));
  await dropCorner(chrome, base);
  await sheetByMouse(chrome, base);
}

// Drop is a small X in the chosen slot's corner: a low click puts the find on,
// and a press that slides off the X does nothing.
async function dropCorner(chrome, base) {
  // Whetstone (slot 0) and Heron Brow are worn, four carried (the first Old
  // Hide, in slot 10), and the armor's place is empty.
  const fresh = async (size) => {
    const page = await game(chrome, base, '?arena=1&quiet=1&tutorial=0&dress=7,20&pack=10,2,13,16', size);
    await page.draw(5);
    await page.tap('b');
    await page.draw(1);
    return page;
  };
  const told = async (page) => {
    await page.draw(1);
    const p = await panel(chrome);
    return {
      labels: p.slots.map((s) => s.label),
      worn: wornIn(p).map((s) => s.name),
      carried: carriedIn(p).map((s) => s.name),
      names: [...wornIn(p), ...carriedIn(p)].map((s) => s.name).sort().join(),
      p,
    };
  };
  const box = (selector) => chrome.run(`(() => {
    const b = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();
    return { left: b.left, top: b.top, right: b.right, bottom: b.bottom, width: b.width, height: b.height };
  })()`);
  // The foot's middle and both lower corners, as parts of the slot's box.
  const LOW = [[0.5, 0.85], [0.15, 0.85], [0.85, 0.85]];
  for (const size of [[1280, 800], [760, 480]]) {
    const at = size.join(' x ');
    for (const slot of [BACKPACK, 0]) {
      const wrong = [];
      let find = '';
      for (const [across, down] of LOW) {
        const page = await fresh(size);
        const before = await told(page);
        find = before.p.slots[slot].name;
        const b = await box(`#bag .bag-slot.bag-s${slot}`);
        const where = [b.left + across * b.width, b.top + down * b.height];
        await page.mouse('mouseMoved', BESIDE);
        await page.mouse('mouseMoved', where);
        await page.draw(1);
        await page.click(where);
        const after = await told(page);
        const good = slot === BACKPACK
          ? after.worn.includes(find) && after.names === before.names && before.names.split(',').length === 6
          : after.labels.join() === before.labels.join();
        if (!good) wrong.push(`${across}, ${down}: worn ${after.worn.join()}, carried ${after.carried.join()}`);
      }
      report(`low clicks on a ${slot === BACKPACK ? 'carried' : 'worn'} slot, ${at}`, wrong.length === 0,
        wrong.join('; ') || `${find}, ${LOW.length} spots`);
    }

    let page = await fresh(size);
    const places = [];
    let placed = true;
    for (const slot of [BACKPACK, 0]) {
      await point(chrome, page, slot);
      await page.draw(1);
      const s = await box(`#bag .bag-slot.bag-s${slot}`);
      const d = await box(`#bag .bag-s${slot} button`);
      const covered = (Math.max(0, Math.min(s.right, d.right) - Math.max(s.left, d.left))
        * Math.max(0, Math.min(s.bottom, d.bottom) - Math.max(s.top, d.top))) / (s.width * s.height);
      const [cx, cy] = [s.left + s.width / 2, s.top + s.height / 2];
      const hit = await chrome.run(`(() => {
        const b = document.querySelector('#bag .bag-s${slot} button');
        const r = b.getBoundingClientRect();
        return { self: document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) === b,
          name: b.getAttribute('aria-label') };
      })()`);
      placed &&= Math.abs(d.left - s.left) <= 1.5 && Math.abs(d.top - s.top) <= 1.5
        && d.right <= s.right + 1.5 && d.bottom <= s.bottom + 1.5
        && d.width >= 13.99 && d.height >= 13.99 && covered <= 0.2
        && !(cx >= d.left && cx <= d.right && cy >= d.top && cy <= d.bottom)
        && hit.self && hit.name === 'Drop';
      places.push(`slot ${slot}: ${d.width.toFixed(1)} x ${d.height.toFixed(1)} px of ${s.width.toFixed(1)}, `
        + `${(100 * covered).toFixed(0)} in 100, hit ${hit.self}, named ${hit.name}`);
      await shot(chrome, `drop-${size[0]}-slot-${slot}`);
    }
    report(`Drop sits small in the top left corner, ${at}`, placed, places.join('; '));

    // Pressed at one point, moved with the button down, released at another.
    const slide = async (from, to) => {
      await page.mouse('mousePressed', from);
      await chrome.send('Input.dispatchMouseEvent', {
        type: 'mouseMoved', x: to[0], y: to[1], button: 'left', buttons: 1,
      });
      await page.mouse('mouseReleased', to);
    };
    for (const [name, off] of [['a press that slides off Drop does nothing', true],
      ['a press that slides onto Drop wears', false]]) {
      page = await fresh(size);
      await point(chrome, page, BACKPACK);
      const before = await told(page);
      const find = before.p.slots[BACKPACK].name;
      const drop = await middle(chrome, `#bag .bag-s${BACKPACK} button`);
      const centre = await spot(chrome, BACKPACK);
      await slide(...(off ? [drop, centre] : [centre, drop]));
      const after = await told(page);
      report(`${name}, ${at}`, off ? after.labels.join() === before.labels.join()
        : after.worn.includes(find) && after.names === before.names,
      `${find}: worn ${after.worn.join()}`);
    }
  }
}

// A small window with a mouse has the sheet: a click chooses, and the pointer
// on its way to Drop crosses other finds without choosing one of them.
async function sheetByMouse(chrome, base) {
  const page = await game(chrome, base, '?arena=1&quiet=1&tutorial=0&pack=10,2,13,16,5,4,19,22,25,29,30,3', [700, 900]);
  await page.draw(5);
  await page.tap('b');
  await page.draw(2);
  const before = carriedIn(await panel(chrome)).map((s) => s.name);
  const from = await spot(chrome, BACKPACK);
  await page.click(from);
  await page.draw(2);
  const to = await middle(chrome, '#bag .bag-let');
  for (let i = 1; i <= 30; i += 1) {
    await page.mouse('mouseMoved', [from[0] + ((to[0] - from[0]) * i) / 30, from[1] + ((to[1] - from[1]) * i) / 30]);
    await page.draw(1);
  }
  await page.click(to);
  await page.draw(2);
  const after = carriedIn(await panel(chrome)).map((s) => s.name);
  const gone = before.filter((name) => !after.includes(name));
  report('in the sheet a mouse on its way to Drop drops the clicked find', before.length === 12 && gone.join() === before[0],
    `clicked ${before[0]}, dropped ${gone.join(', ') || 'nothing'}`);
  await mouseAfterFinger(chrome, base);
}

// A large window with a touch screen and a mouse: after a finger the sheet, and
// the mouse's click still lands on what it pressed, then the full panel.
async function mouseAfterFinger(chrome, base) {
  const page = await game(chrome, base, '?arena=1&quiet=1&tutorial=0&pack=10,2,13');
  await page.draw(5);
  await chrome.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  await page.tap('b');
  await page.draw(2);
  const finger = await spot(chrome, BACKPACK);
  await chrome.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: finger[0], y: finger[1] }] });
  await chrome.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.draw(2);
  const sheet = () => chrome.run("document.getElementById('bag').classList.contains('sheet')");
  const was = await sheet();
  await new Promise((done) => { setTimeout(done, 450); });
  const before = carriedIn(await panel(chrome)).length;
  await page.click(await middle(chrome, '#bag .bag-let'));
  await page.draw(2);
  const after = carriedIn(await panel(chrome)).length;
  report('a mouse after a finger: its first click on Drop acts, then the full panel returns',
    was && after === before - 1 && !await sheet(), `sheet ${was}, ${before} carried to ${after}`);
  await chrome.send('Emulation.setTouchEmulationEnabled', { enabled: false });
  await firstFinger(chrome, base);
}

// The full panel open and then the first finger: the sheet comes under it, and
// its tap does nothing there, wherever in the panel it landed.
async function firstFinger(chrome, base) {
  const acted = [];
  let tapped = 0;
  for (const size of [[1024, 640], [1280, 800]]) {
    for (const slot of size[0] === 1024 ? [BACKPACK, BACKPACK + 3] : [3, 7, 8, 9]) {
      const page = await game(chrome, base, '?arena=1&quiet=1&tutorial=0&dress=7&pack=10,2,13,16,5,4,19,22,25,29,30,3', size);
      await page.draw(5);
      await chrome.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
      await page.tap('b');
      await page.draw(2);
      const held = async () => {
        const p = await panel(chrome);
        return `${carriedIn(p).length} carried, ${wornIn(p).length} worn`;
      };
      const before = await held();
      const [x, y] = await spot(chrome, slot);
      await chrome.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
      await chrome.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await new Promise((done) => { setTimeout(done, 80); });
      await page.draw(2);
      const after = await held();
      const sheet = await chrome.run("document.getElementById('bag').classList.contains('sheet')");
      tapped += 1;
      if (!sheet || after !== before) acted.push(`${size.join(' x ')} slot ${slot}: ${before} to ${after}, sheet ${sheet}`);
      await chrome.send('Emulation.setTouchEmulationEnabled', { enabled: false });
    }
  }
  report('the first finger on the full panel turns it to the sheet and changes nothing', acted.length === 0,
    acted.join('; ') || `${tapped} taps`);
}

// A picture of the panel as the browser draws it, as the letters of a PNG.
const PICTURE = `async (svg, size) => {
  if (svg.tagName === 'CANVAS') return svg.toDataURL('image/png');
  const copy = svg.cloneNode(true);
  copy.setAttribute('width', size);
  copy.setAttribute('height', size);
  const image = new Image();
  image.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(copy));
  await image.decode();
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [size, size];
  canvas.getContext('2d').drawImage(image, 0, 0);
  return canvas.toDataURL('image/png');
}`;
const picture = (chrome, selector) => chrome.run(`(${PICTURE})(document.querySelector(${JSON.stringify(selector)}), 96)`);

async function pictures(chrome, base) {
  const made = new Map();
  const names = new Map();
  const same = [];
  const faults = [];
  const marks = new Map();
  const range = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => from + i);
  let page;
  for (const pack of [range(1, 12), range(13, 24), range(25, 30)]) {
    page = await game(chrome, base, `?arena=1&quiet=1&tutorial=0&pack=${pack.join(',')}`);
    await page.draw(5);
    await page.tap('b');
    await page.draw(1);
    let p = await panel(chrome);
    for (const one of carriedIn(p)) {
      const [no, mark] = await chrome.run(`(() => {
        const one = document.querySelector('#bag .bag-s${one.slot}');
        const before = getComputedStyle(one, '::before');
        return [Number(one.dataset.find), before.content + ' ' + before.backgroundColor];
      })()`);
      made.set(no, await picture(chrome, `#bag .bag-s${one.slot} :is(svg, canvas)`));
      names.set(no, one.name);
      marks.set(one.label.split(', ')[1], mark);
    }
    // On him every charm is one framed stone in its rank's colour.
    let stone = '';
    for (const no of pack) {
      const rank = p.slots.find((one) => one.slot >= BACKPACK && one.name === names.get(no))?.label.split(', ')[1];
      const before = await picture(chrome, '#bag .bag-stand svg');
      await page.click(await middle(chrome, `#bag .bag-slot.full[data-find="${no}"]:not(.bag-worn)`));
      await page.draw(1);
      p = await panel(chrome);
      if (p.count.startsWith('Which')) {
        await page.click(await spot(chrome, RING));
        await page.draw(1);
      }
      const after = await picture(chrome, '#bag .bag-stand svg');
      // A ring is under one of his pixels: it shows in its slot alone. A charm
      // of the rank he already wears looks on him as that one did.
      const charm = CHARMS.includes(no);
      const unseen = no >= GRIT || (charm && rank === stone);
      if (charm) stone = rank;
      if (unseen ? before !== after : before === after) faults.push(`${no} ${names.get(no)}`);
    }
    if (pack[0] === 1) {
      await shot(chrome, 'pictures');
      await chrome.run("document.documentElement.style.filter = 'grayscale(1)'");
      await shot(chrome, 'pictures-grey');
      await chrome.run("document.documentElement.style.filter = ''");
    }
  }
  const all = range(1, 30);
  report('each of the 30 finds has a picture in its slot', all.every((no) => made.has(no)), `${made.size} pictures`);
  all.forEach((a) => all.filter((b) => b > a && made.get(a) === made.get(b)).forEach((b) => same.push(`${a} = ${b}`)));
  report('no two pictures are the same in their pixels', same.length === 0, same.join(', ') || '30 differ');
  report('Bob in the panel changes with each find put on, but for rings and a charm of the same rank',
    faults.length === 0, faults.join(', ') || '30 put on');
  report('the three ranks differ in mark and word', marks.size === 3 && new Set(marks.values()).size === 3,
    [...marks].map(([word, mark]) => `${word} ${mark}`).join('; '));
  const sheet = await chrome.run(`(async () => {
    const finds = ${JSON.stringify(all.map((no) => [no, names.get(no) ?? '', made.get(no) ?? '']))};
    const canvas = document.createElement('canvas');
    [canvas.width, canvas.height] = [6 * 130, 5 * 130];
    const paint = canvas.getContext('2d');
    paint.fillStyle = '#e0e0e0';
    paint.fillRect(0, 0, canvas.width, canvas.height);
    paint.fillStyle = '#090909';
    paint.font = '13px system-ui';
    for (const [no, name, url] of finds) {
      const [x, y] = [(no - 1) % 6 * 130, Math.floor((no - 1) / 6) * 130];
      const image = new Image();
      image.src = url;
      if (url) await image.decode();
      if (url) paint.drawImage(image, x + 17, y + 6);
      paint.fillText(no + ' ' + name, x + 8, y + 120);
    }
    return canvas.toDataURL('image/png').split(',')[1];
  })()`);
  writeFileSync(`${OUT}/sheet.png`, Buffer.from(sheet, 'base64'));
  console.log(`picture ${OUT}/sheet.png`);
}

// The ten finds drawn in ink, and ten that are not drawn yet.
const INKED = [7, 15, 9, 19, 13, 25, 29, 2, 20, 1];
const NOT_INKED = [3, 4, 5, 6, 8, 10, 11, 12, 14, 16];
const REST = [17, 18, 21, 22, 23, 24, 26, 27, 28, 30];

// What each slot shows: its number, the find, whether full, in ink, and its
// picture's element.
const SHOWN = `[...document.querySelectorAll('#bag [data-slot]')].map((one) => ({
  slot: Number(one.dataset.slot), find: Number(one.dataset.find), ink: one.dataset.ink,
  full: one.classList.contains('full'), tag: one.firstElementChild.tagName.toLowerCase(),
}))`;

// Times the loop's first picture: the first picture asked of the browser.
const FIRST_PICTURE = `(() => {
  const asked = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (step) => asked((now) => { step(now); window.firstPictureAt ??= performance.now(); });
})()`;

async function openBag(chrome, base, pack) {
  const page = await game(chrome, base, `?arena=1&quiet=1&tutorial=0&pack=${pack.join(',')}`);
  await page.draw(5);
  await page.tap('b');
  await page.draw(1);
  return page;
}

// No picture lies in its frame.
async function clear(chrome, what) {
  const art = await artInFrame(chrome);
  report(`no picture reaches into a frame (${what})`, art.slots >= 10 && art.seen === art.slots && art.inFrame.length === 0,
    art.inFrame.join(', ') || `${art.seen} of ${art.slots} slots`);
}

async function items(chrome, base) {
  let page = await openBag(chrome, base, INKED);
  const before = (await chrome.run(SHOWN)).filter((one) => one.slot >= BACKPACK && one.full);
  report("until a picture is made, today's is shown", before.length === 10
    && before.every((one) => one.ink === '0' && one.tag === 'svg'), `${before.filter((one) => one.tag === 'svg').length} of 10`);
  // No picture of the game is drawn here: the made pictures go in by themselves.
  const told = await chrome.run('window.game.items(120000)');
  const after = (await chrome.run(SHOWN)).filter((one) => one.slot >= BACKPACK && one.full);
  report('all ten are made and shown in the open backpack',
    told.made === 10 && after.every((one) => one.ink === '1' && one.tag === 'canvas'),
    `${told.made} made, ${after.filter((one) => one.ink === '1').length} slots in ink`);
  report('each inked slot keeps its find', after.map((one) => one.find).sort().join() === [...INKED].sort().join(),
    after.map((one) => one.find).join(', '));
  const empty = (await chrome.run(SHOWN)).filter((one) => one.slot < BACKPACK && !one.full);
  report('empty worn slots keep their faint pictures', empty.length > 0 && empty.every((one) => one.ink === '0' && one.tag === 'svg'),
    `${empty.length} empty`);
  const apart = await framesApart(chrome);
  report('the three ranks are told apart by the frame alone, in grey', apart.every((count) => count >= 20),
    `${apart.join(', ')} pixels differ`);
  await clear(chrome, 'the ten inked');
  const drop = await chrome.run(`(() => {
    const one = document.querySelector('#bag .bag-drop');
    const [r, s] = [one.getBoundingClientRect(), one.parentElement.getBoundingClientRect()];
    const u = s.width / (one.parentElement.classList.contains('bag-worn') ? 46 : 58);
    return { inside: r.width > 0 && r.left >= s.left - 0.5 && r.top >= s.top - 0.5 && r.bottom <= s.bottom + 0.5,
      free: (s.right - 17 * u - r.right) / u };
  })()`);
  report("Drop lies inside the slot and leaves the rank's mark free", drop.inside && drop.free >= 0,
    `inside ${drop.inside}, ${drop.free.toFixed(1)} units from the mark`);
  await shot(chrome, 'items');
  await chrome.run("document.documentElement.style.filter = 'grayscale(1)'");
  await shot(chrome, 'items-grey');
  await chrome.run("document.documentElement.style.filter = ''");

  // Put into the empty weapon slot, whose faint picture is the same find, and
  // let go again.
  const weapon = async () => (await chrome.run(SHOWN)).find((one) => one.slot === BLADE_PLACE);
  const faint = await weapon();
  await page.click(await middle(chrome, '#bag .bag-slot.full[data-find="7"]:not(.bag-worn)'));
  await page.draw(1);
  const worn = await weapon();
  await point(chrome, page, BLADE_PLACE);
  await page.draw(1);
  await page.tap('x');
  await page.draw(1);
  const gone = await weapon();
  report('a faint picture turns to ink when its find is put there, and faint again when it goes',
    faint.find === 7 && faint.ink === '0' && !faint.full && worn.find === 7 && worn.ink === '1' && worn.full
      && gone.find === 7 && gone.ink === '0' && !gone.full && gone.tag === 'svg',
    [faint, worn, gone].map((one) => `${one.find}/${one.ink}/${one.full}`).join(' then '));

  page = await openBag(chrome, base, NOT_INKED);
  await chrome.run('window.game.items(120000)');
  const others = (await chrome.run(SHOWN)).filter((one) => one.slot >= BACKPACK && one.full);
  report("the other finds keep today's pictures", others.length === 10
    && others.every((one) => one.ink === '0' && one.tag === 'svg'), `${others.length} slots`);
  await clear(chrome, 'ten not drawn');
  await shot(chrome, 'items-old-1');
  await openBag(chrome, base, REST);
  await clear(chrome, 'the last ten');
  await shot(chrome, 'items-old-2');

  // With the page's own loop: the first picture, and the longest slice.
  await chrome.send('Page.addScriptToEvaluateOnNewDocument', { source: FIRST_PICTURE });
  const load = async (query) => {
    await chrome.goto(`${base}${query}`);
    await unlessGone(chrome.run('window.ready'), chrome.gone);
    return chrome.run(`new Promise((done) => {
      const look = () => (window.firstPictureAt ? done(window.firstPictureAt) : setTimeout(look, 5));
      look();
    })`);
  };
  const plain = `?arena=1&quiet=1&tutorial=0&pack=${INKED.join(',')}`;
  const firsts = { with: [], without: [] };
  for (let n = 0; n < 5; n += 1) {
    firsts.with.push(await load(plain));
    firsts.without.push(await load(`${plain}&items=0`));
  }
  const middleOf = (values) => [...values].sort((a, b) => a - b)[2];
  const [on, off] = [middleOf(firsts.with), middleOf(firsts.without)];
  report('the first picture comes no later for the making', on - off <= 50, `${on.toFixed(0)} ms, ${off.toFixed(0)} ms without`);
  await load(plain);
  const done = await chrome.run(`new Promise((done) => {
    const from = performance.now();
    const look = () => {
      const told = window.game.items();
      if (told.over || performance.now() - from > 60000) return done({ ...told, took: performance.now() - from });
      setTimeout(look, 100);
    };
    look();
  })`);
  report('in play all ten are made', done.made === 10 && done.over, `${done.made} in ${(done.took / 1000).toFixed(1)} s`);
  report('no slice is over 12 ms', done.longest > 0 && done.longest <= 12, `longest ${done.longest.toFixed(1)} ms`);
}

// A moment of fighting with real presses, taking by E what is in reach.
async function fight(page, at) {
  const near = [...at.enemies].sort((a, b) => far(at, a) - far(at, b));
  if (at.state === 0 && near.length) {
    if (at.near !== 0) await page.tap('e');
    await page.click(onScreen(at, near[0].x, near[0].y, 0.3));
  }
  return page.draw(8);
}

// Plays `text` in a fresh picture up to the tick `ticks`.
async function replayed(chrome, base, text, ticks) {
  const page = await game(chrome, base, '?dungeon=1&tutorial=0');
  const played = await chrome.run(`window.game.play(${JSON.stringify(text)})`);
  if (!played) return { played };
  let at = await page.draw(0);
  while (at.tick < ticks) at = await page.draw(Math.min(ticks - at.tick, 200));
  return { played, at };
}

async function replay(chrome, base) {
  const page = await game(chrome, base, '?dungeon=1&seed=3&tutorial=0');
  let at = await page.draw(30);
  for (let tries = 0; tries < 2500 && !(at.carried.length >= 1 && at.worn.some(Boolean)); tries += 1) {
    at = await fight(page, at);
  }
  report('a dungeon run with a find carried', at.carried.length >= 1,
    `carries find(s) number ${at.carried.join(', ') || 'none'}`);
  if (at.carried.length === 0) return;
  await page.tap('b');
  await page.draw(1);
  // Wear the first carried (a swap when its place is taken), drop one worn,
  // and drop a carried one if there is one.
  await page.tap('e');
  await page.draw(1);
  let p = await panel(chrome);
  const worn = wornIn(p)[0];
  if (worn) await page.click(await spot(chrome, worn.slot));
  await page.tap('x');
  await page.draw(1);
  p = await panel(chrome);
  const loose = carriedIn(p)[0];
  if (loose) {
    await point(chrome, page, loose.slot);
    await page.draw(1);
    await page.click(await middle(chrome, `#bag .bag-s${loose.slot} button`));
  }
  await page.tap('b');
  at = await page.draw(120);
  const text = await chrome.run('window.game.record()');
  writeFileSync(`${OUT}/changes.json`, `${text}\n`);
  const made = JSON.parse(text);
  const changes = made.inputs.filter((i) => i.bag).length;
  report('the changes are in the recording', changes >= 2 && made.bag === true, `${changes} change(s), ${made.ticks} ticks`);
  const again = await replayed(chrome, base, text, made.ticks);
  report('it plays back the same', again.played && again.at.tick === at.tick && again.at.print === at.print
    && again.at.carried.join() === at.carried.join() && again.at.worn.join() === at.worn.join(),
  `tick ${again.at?.tick} of ${at.tick}; fingerprint ${again.at?.print === at.print ? 'the same' : 'DIFFERENT'}`);

  const golden = readFileSync(`${ROOT}replays/loot-4.json`, 'utf8');
  const file = JSON.parse(golden);
  const run = await replayed(chrome, base, golden, file.ticks);
  const want = BigInt(`0x${file.expect.at(-1).fingerprint}`);
  const print = `${want >> 32n}:${want & 0xffffffffn}`;
  report('replays/loot-4.json reaches its last answer in the picture', run.played && run.at.print === print,
    `tick ${run.at?.tick}, carried ${run.at?.carried.length}`);
}

const CASES = { pause, change, full, rings, point: pointing, pictures, items, replay };
const asked = process.argv[2];
if (!Object.hasOwn(CASES, asked ?? '')) {
  console.error('use: node tools/check-bag.mjs pause|change|full|rings|point|pictures|items|replay');
  process.exit(1);
}
const built = spawnSync('bash', ['tools/build.sh'], { cwd: ROOT, stdio: 'inherit' });
if (built.status !== 0) process.exit(1);
mkdirSync(OUT, { recursive: true });
const server = await serve(`${ROOT}build/web`);
try {
  const chrome = await startChrome({ args: ['--window-size=1280,900'] });
  try {
    await CASES[asked](chrome, address(server));
    report('errors', chrome.errors.length === 0, chrome.errors.join(' | ') || 'none');
  } finally {
    await chrome.close();
  }
} finally {
  server.close();
}
process.exitCode = failed === 0 ? 0 : 1;
