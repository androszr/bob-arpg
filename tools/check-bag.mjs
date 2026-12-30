// The backpack, in Chrome, with real keys and pointer. Builds first, serves
// build/web on 127.0.0.1 and starts Chrome with a throwaway profile inside
// build/.
//
//   node tools/check-bag.mjs pause    B in a fight with D and 1 held stops it;
//                                     B again goes on, no tick made up
//   node tools/check-bag.mjs change   wear, swap, drop a carried and a worn find,
//                                     by keys and by mouse
//   node tools/check-bag.mjs full     twelve carried: E says so and the find
//                                     stays; after a drop it is taken; every
//                                     row fits at two sizes
//   node tools/check-bag.mjs replay   a dungeon run with changes, and
//                                     replays/loot-4.json, played back the same
//
// Pictures in build/bag-check/. Exit 0 or 1.
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { startChrome, unlessGone } from './chrome.mjs';
import { address, serve } from './serve.mjs';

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
  d: ['KeyD', 'd', 68], 1: ['Digit1', '1', 49], space: ['Space', ' ', 32], escape: ['Escape', 'Escape', 27],
  up: ['ArrowUp', 'ArrowUp', 38], down: ['ArrowDown', 'ArrowDown', 40],
};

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
  return { draw, hold, letGo, tap, click };
}

// The panel as the page shows it.
const panel = (chrome) => chrome.run(`(() => {
  const at = document.getElementById('bag');
  const rows = [...at.querySelectorAll('.bag-row')].map((row) => ({
    row: Number(row.dataset.row), kind: row.classList.contains('bag-c') ? 'c' : row.classList.contains('bag-w') ? 'w' : 'e',
    name: row.querySelector('.bag-name')?.textContent ?? '', does: row.querySelector('.bag-does')?.textContent ?? '',
    rank: /rank-(\\d)/.exec(row.className)?.[1] ?? '', chosen: row.classList.contains('chosen'),
  }));
  return { open: !at.hidden, rows, text: at.textContent };
})()`);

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

// Whether every row of the panel lies inside the window, at the left, and the
// panel holds them without scrolling.
const fits = (chrome) => chrome.run(`(() => {
  const at = document.getElementById('bag');
  const rows = [...at.querySelectorAll('.bag-row, .bag-n, .bag-k')].map((r) => r.getBoundingClientRect());
  const box = at.getBoundingClientRect();
  const cut = [...at.querySelectorAll('.bag-name, .bag-does')].filter((n) => n.scrollWidth > n.clientWidth).length;
  return { count: at.querySelectorAll('.bag-row').length, width: Math.round(box.width),
    bottom: Math.round(Math.max(...rows.map((r) => r.bottom))), height: window.innerHeight,
    scrolls: at.scrollHeight > at.clientHeight + 1, cut };
})()`);

const fitsOk = (f, [width]) => f.bottom <= f.height && !f.scrolls && f.width <= Math.floor(width * 0.36) + 1
  && f.cut === 0;

async function pause(chrome, base) {
  const page = await game(chrome, base, '?arena=1&tutorial=0');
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

const rowsWell = (rows) => rows.filter((r) => r.kind !== 'e').every((r) => /· (Pebble|Shell|Pearl)/.test(r.name)
  && r.does.length > 5 && r.rank !== '');

async function change(chrome, base) {
  // Three Pebbles are worn in five places, three finds carried.
  const page = await game(chrome, base, '?take=1&carried=3');
  let at = await page.draw(5);
  await page.tap('b');
  at = await page.draw(1);
  let p = await panel(chrome);
  report('B opens the panel with what is worn and carried', at.open && p.open && p.rows.length === 8
    && rowsWell(p.rows) && p.text.includes('3 of 12 carried'),
  p.rows.map((r) => `${r.name} (${r.does})`).join('; '));
  await shot(chrome, 'open');

  const chosen = () => p.rows.find((r) => r.chosen);
  const settle = async () => {
    at = await page.draw(1);
    p = await panel(chrome);
  };
  const first = chosen().name;
  await page.tap('e');
  await settle();
  report('E wears the chosen find, shown at once', p.rows[3].name.startsWith('Shoes: Ink Wake') && p.rows.length === 7,
    `${first} -> ${p.rows[3].name}`);
  await page.tap('e');
  await settle();
  report('E swaps with what is worn', p.rows[0].name.startsWith('Sword: Twin Cut')
    && p.rows[5].name.startsWith('Whetstone'), `${p.rows[0].name}; carried row now ${p.rows[5].name}`);

  const quiet = at.tick;
  await page.tap('space');
  await page.tap('1');
  await page.click([900, 400]);
  await settle();
  report('Space, 1 and the mouse beside the panel do nothing', at.tick === quiet && p.rows.length === 7,
    `tick ${at.tick}`);

  await page.tap('w');
  await settle();
  const up = chosen().row;
  await page.tap('down');
  await page.tap('s');
  await settle();
  report('W, S and the arrows move the chosen row', up === 4 && chosen().row === 6, `W to ${up}, then to ${chosen().row}`);
  const gone = chosen().name;
  await page.tap('x');
  await settle();
  report('X drops the chosen carried find', p.rows.length === 6 && !p.text.includes(gone) && p.text.includes('1 of 12'),
    `dropped ${gone}`);
  await page.tap('up');
  await page.tap('up');
  await settle();
  const worn = chosen().name;
  await page.tap('x');
  await settle();
  report('X drops the chosen worn find', chosen().kind === 'e', `dropped ${worn}; now ${chosen().name}`);

  const carried = p.rows.find((r) => r.kind === 'c');
  await page.click(await middle(chrome, `[data-row="${carried.row}"] .bag-words`));
  await settle();
  const place = carried.name.split(' · ').at(-1);
  report('a click on a carried find wears it', p.rows.some((r) => r.kind === 'w'
    && r.name.startsWith(`${place}: ${carried.name.split(' · ')[0]}`)), `clicked ${carried.name}`);
  const second = p.rows.find((r) => r.kind === 'c');
  const rowsBefore = p.rows.length;
  await page.click(await middle(chrome, `[data-row="${second.row}"] button`));
  await settle();
  report('the Drop button drops a carried find', p.rows.length === rowsBefore - 1, `dropped ${second.name}`);
  const wornRow = p.rows.find((r) => r.kind === 'w');
  await page.click(await middle(chrome, `[data-row="${wornRow.row}"] button`));
  await settle();
  report('the Drop button drops a worn find', p.rows[wornRow.row].kind === 'e', `dropped ${wornRow.name}`);

  await page.tap('space');
  await settle();
  report('Space presses no button', p.open && at.tick === quiet, 'the panel did not change');
  const said = p.text;
  const places = p.rows.filter((r) => r.row < 5);
  const names = p.rows.filter((r) => r.kind === 'c').map((r) => r.name.split(' · ')[0]);
  await page.tap('escape');
  at = await page.draw(30);
  const bag = await panel(chrome);
  const wornHeld = places.every((r) => (r.kind === 'e') === (at.worn[r.row] === 0));
  report('after closing the changes hold', !at.open && !bag.open && wornHeld && at.carried.length === names.length
    && at.ground.length >= 3, `worn ${at.worn.join(',')}, carried ${at.carried.join(',')}, ${at.ground.length} lying`);
  console.log(said);
}

async function full(chrome, base) {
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
    const f = await fits(chrome);
    report(`${size.join(' x ')}: all rows fit`, f.count === 17 && fitsOk(f, size), JSON.stringify(f));
    // The finds roll their least here: a number of two digits must fit too.
    await chrome.run(`document.querySelectorAll('#bag .bag-does').forEach((n) => {
      n.textContent = n.textContent.replace(/\\d+/, '88');
    })`);
    const long = await fits(chrome);
    report(`${size.join(' x ')}: every line fits with the highest roll`, long.cut === 0, JSON.stringify(long));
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

    // The page's own words function with six places and twelve carried.
    await page.tap('b');
    await page.draw(1);
    await chrome.run(`(async () => {
      const { showText } = await import('./words.js');
      const lines = [];
      for (let i = 0; i < 6; i += 1) lines.push('w|' + i + '|2|0|Charm: Echo Throat · Pearl|your flare sounds a second time');
      for (let j = 0; j < 12; j += 1) {
        lines.push('c|' + (6 + j) + '|1|0|Nicked Edge · Shell · Blade|Adds 12 in 100 to the chance of a heavy hit');
      }
      lines.push('n|12 of 12 carried', 'k|W S choose · E wear or swap · X drop · B or Esc close');
      showText({ slot: 5, text: lines.join('\\n') });
    })()`);
    const six = await fits(chrome);
    report(`${size.join(' x ')}: six worn and twelve carried fit`, six.count === 18 && fitsOk(six, size),
      JSON.stringify(six));
    await shot(chrome, `six-${size[0]}`);
  }

  // The finds that twelve carried do not reach, worn: a row with its Drop.
  for (const finds of ['13,15', '14,16', '17']) {
    const page = await game(chrome, base, `?arena=1&quiet=1&tutorial=0&dress=${finds}`);
    await page.draw(5);
    await page.tap('b');
    await page.draw(1);
    const f = await fits(chrome);
    report(`finds ${finds} worn: every line fits`, f.cut === 0, JSON.stringify(f));
  }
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
  for (let i = 0; i < 20; i += 1) await page.tap('up');
  let p = await panel(chrome);
  const row = p.rows.findIndex((r) => r.kind === 'w');
  for (let i = 0; i < row; i += 1) await page.tap('down');
  await page.tap('x');
  await page.draw(1);
  p = await panel(chrome);
  const loose = p.rows.find((r) => r.kind === 'c');
  if (loose) await page.click(await middle(chrome, `[data-row="${loose.row}"] button`));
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

const CASES = { pause, change, full, replay };
const asked = process.argv[2];
if (!Object.hasOwn(CASES, asked ?? '')) {
  console.error('use: node tools/check-bag.mjs pause|change|full|replay');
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
