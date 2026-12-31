// tools/pictures.mjs: takes the pictures of the front page (README.md) from the
// built game, in a Chrome with no window and a throwaway profile. Builds first,
// serves build/web on 127.0.0.1 and saves into docs/pictures/.
//
//   node tools/pictures.mjs
//
// The dungeon picture is walked to with real key events (S and D, into a corner
// behind walls); the fight and the find are played with real pointer events. The
// fight is pictured in the middle of a Leaping cry. The closing words come at the
// end of the recorded run replays/dungeon-1.json, which the page plays itself.
// The address names the dungeon and a seed, so that each run gives much the same
// pictures; nothing is painted in or cut out. The small play-bob-total-debug.png is
// made from the fight's picture with sips, part of macOS. Do not run it while a
// check is measuring speed: it takes processor time from it.
//
// Exit 0 or 1.
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { startChrome, unlessGone } from './chrome.mjs';
import { address, serve } from './serve.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const OUT = `${ROOT}docs/pictures`;
const UNIT = 1024;
const ARENA = 40 * UNIT;
const WIDTH = 1600;
const HEIGHT = 1000;
// A find's name shows within 4 m (src/web/treasure.blood); Bob's tongue takes a
// wanted one within 3 m.
const NAMED = 4 * UNIT;
// The Leaping cry among the movements (src/web/moves.blood), pictured this many
// ticks after it began.
const LEAPING_CRY = 7;
const IN_THE_AIR = 9;
// A flare's rings have run out this many ticks after it began.
const RINGS_GONE = 40;
// Where Bob ends up walking down the screen and right from the first lamp of
// dungeon 1: the corner of that room, in rules' units.
const CORNER = { x: 30290, y: 9810 };

// The read-out of src/web/scene.blood, as far as this needs it.
function decode(a) {
  if (a[0] !== 2) throw new Error(`the read-out has version ${a[0]}, this script reads 2`);
  const count = a[42];
  const enemies = [];
  for (let i = 0; i < count; i += 1) {
    const [, , x, y] = a.slice(43 + 5 * i, 48 + 5 * i);
    enemies.push({ x, y });
  }
  let at = 43 + 5 * count + 12;
  // How many places there are, then the find in each, then the most life.
  const worn = a.slice(at + 1, at + 1 + a[at]);
  at += a[at] + 2;
  const ground = [];
  const lying = a[at];
  at += 1;
  for (let i = 0; i < lying; i += 1, at += 4) ground.push({ no: a[at + 1], x: a[at + 2], y: a[at + 3] });
  const finished = a.at(-6) === 1;
  return {
    enemies, worn, ground, finished, kind: a.at(-10), attacks: a.at(-9) + a.at(-8), tick: a[1], x: a[2], y: a[3], matrix: a.slice(12, 28),
    width: a[30], height: a[31], state: a[36], flareWait: a[40],
  };
}

const far = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const nearest = (at, list) => [...list].sort((a, b) => far(at, a) - far(at, b));

// Where a spot of the ground (rules' units) falls on the canvas, or past it.
function project(at, x, y, high) {
  const m = at.matrix;
  const [wx, wz] = [(x - ARENA / 2) / UNIT, (y - ARENA / 2) / UNIT];
  const part = (row) => m[row] * wx + m[row + 4] * high + m[row + 8] * wz + m[row + 12];
  return [(part(0) / part(3) + 1) / 2 * at.width, (1 - part(1) / part(3)) / 2 * at.height];
}

// The same, held inside the canvas: where to click.
function onScreen(at, x, y, high = 0) {
  const [px, py] = project(at, x, y, high);
  return [Math.max(5, Math.min(at.width - 5, px)), Math.max(5, Math.min(at.height - 5, py))];
}

// The bugs well inside the picture, clear of its edges.
function inFrame(at) {
  return at.enemies.filter((e) => {
    const [x, y] = project(at, e.x, e.y, 0.3);
    return x > 200 && x < at.width - 200 && y > 150 && y < at.height - 180;
  }).length;
}

// Opens a page and hands back what drives it: pictures drawn a tick at a time,
// the real mouse and real keys.
async function open(chrome, base, query) {
  await chrome.goto(`${base}${query}`);
  await unlessGone(chrome.run('window.ready'), chrome.gone);
  await chrome.run(`(window.game.stop(), window.game.setSize(${WIDTH}, ${HEIGHT}), window.clockMs = 0, window.game.draw(0))`);
  const draw = async (n = 1, ms = 1000 / 60) => decode(await chrome.run(`(() => {
    for (let i = 0; i < ${n}; i += 1) { window.clockMs += ${ms}; window.game.draw(window.clockMs); }
    return window.game.state();
  })()`));
  const mouse = (type, [x, y], button = 'left') => chrome.send('Input.dispatchMouseEvent', {
    type, x, y, button: type === 'mouseMoved' ? 'none' : button,
    buttons: type === 'mousePressed' ? (button === 'left' ? 1 : 2) : 0, clickCount: 1,
  });
  const click = async (spot, button) => {
    await mouse('mouseMoved', spot);
    await mouse('mousePressed', spot, button);
    await mouse('mouseReleased', spot, button);
  };
  // A letter key going down or up.
  const key = (letter, down) => chrome.send('Input.dispatchKeyEvent', {
    type: down ? 'rawKeyDown' : 'keyUp', code: `Key${letter}`, key: letter.toLowerCase(),
    windowsVirtualKeyCode: letter.charCodeAt(0),
  });
  return { draw, click, key };
}

const shoot = async (chrome) => Buffer.from(
  (await chrome.send('Page.captureScreenshot', { format: 'png' })).data, 'base64');

// Saved 800 by 500: a level's stones and grain make a larger PNG than the
// front page allows (tools/readme.test.mjs).
function save(name, bytes) {
  const out = `${OUT}/${name}.png`;
  writeFileSync(out, bytes);
  const done = spawnSync('sips', ['-z', '500', '800', out], { encoding: 'utf8' });
  if (done.status !== 0) throw new Error(`sips could not shrink ${name}.png: ${(done.stderr || done.error?.message || '').trim()}`);
  console.log(`picture docs/pictures/${name}.png, ${readFileSync(out).length} bytes`);
}

// A copy of a saved picture at 640 by 400, for the front page's small table.
function shrink(from, to) {
  const out = `${OUT}/${to}.png`;
  const done = spawnSync('sips', ['-z', '400', '640', `${OUT}/${from}.png`, '--out', out], { encoding: 'utf8' });
  if (done.status !== 0) throw new Error(`sips could not make ${to}.png: ${(done.stderr || done.error?.message || '').trim()}`);
  console.log(`picture docs/pictures/${to}.png, ${readFileSync(out).length} bytes`);
}

// Bob walks with the keys down the screen and right into a corner of walls.
async function corner(chrome, base) {
  const page = await open(chrome, base, '?dungeon=1&seed=1&tutorial=0');
  await page.draw(30);
  for (const letter of 'SD') await page.key(letter, true);
  // He slides along the walls into the corner, and stops there.
  let at = await page.draw(10);
  for (let tries = 0; far(at, CORNER) > 0 && tries < 60; tries += 1) at = await page.draw(10);
  for (const letter of 'SD') await page.key(letter, false);
  at = await page.draw(30);
  if (at.state !== 0 || far(at, CORNER) > UNIT / 4) {
    throw new Error(`Bob did not come to the corner: he is at ${at.x}, ${at.y}`);
  }
  save('dungeon', await shoot(chrome));
}

// What Bob starts the fight dressed in, so that the pictures of the fight and
// the find show clothes on him: Beetle Back, Stone Fists and Spring Leg
// (src/rules/finds.blood), given by the check address ?dress.
const DRESSED = '13,16,5';

// Plays the first dungeon with real clicks until it has seen a Leaping cry in a
// crowd and a find lying near Bob with its name.
async function fightAndFind(chrome, base) {
  const page = await open(chrome, base, `?dungeon=1&seed=1&tutorial=0&dress=${DRESSED}`);
  let at = await page.draw(30);

  let fight = null;
  let find = null;
  // The tick at which the last sweep or flare began.
  let began = 0;
  const named = () => chrome.run("document.getElementById('names').textContent.trim()");
  for (let tries = 0; tries < 2000 && at.tick < 60 * 200; tries += 1) {
    const now = at;
    const crowd = now.enemies.filter((e) => far(now, e) < 6 * UNIT).length;
    const lying = nearest(now, now.ground)[0];
    // Once the last attack's rings are gone, so that the find is what shows.
    if (now.state === 0 && now.tick - began > RINGS_GONE && lying && far(now, lying) < NAMED && await named()) {
      // The clearest look at it: the fewest bugs about.
      if (!find || crowd < find.crowd) find = { crowd, bytes: await shoot(chrome), words: await named() };
    }
    const near = nearest(now, now.enemies);
    if (now.state !== 0 || !near.length) {
      at = await page.draw(8);
      continue;
    }
    if (lying && (!find || find.crowd > 2) && far(now, lying) < 9 * UNIT) {
      // To 3.4 m short of it: near enough to be named, too far to be taken.
      const long = far(now, lying) || 1;
      await page.click(onScreen(now, lying.x + (now.x - lying.x) / long * 3.4 * UNIT,
        lying.y + (now.y - lying.y) / long * 3.4 * UNIT));
      at = await page.draw(8);
      continue;
    }
    const flare = now.flareWait === 0 && crowd >= 7;
    if (flare) await page.click(onScreen(now, near[0].x, near[0].y), 'right');
    await page.click(onScreen(now, near[0].x, near[0].y, 0.3), 'left');
    // A tick at a time: with Bob in the air, the most bugs well in view.
    for (let i = 0; i < 8; i += 1) {
      const before = at.attacks;
      at = await page.draw(1);
      if (at.attacks !== before) began = at.tick;
      const seen = inFrame(at);
      if (at.state === 0 && crowd >= 5 && at.kind === LEAPING_CRY && at.tick - began === IN_THE_AIR
        && (!fight || seen > fight.seen)) {
        fight = { seen, bytes: await shoot(chrome) };
      }
    }
  }
  if (!fight) throw new Error('no Leaping cry in a crowd was seen');
  if (!find) throw new Error('no find was seen lying near Bob');
  console.log(`the fight: ${fight.seen} bugs well in view; the find: ${find.words}, ${find.crowd} bugs within 6 m`);
  save('fight', fight.bytes);
  shrink('fight', 'play-bob-total-debug');
  save('find', find.bytes);
}

// The closing words, at the end of a recorded run of the first dungeon.
async function finish(chrome, base) {
  const page = await open(chrome, base, '?dungeon=1&tutorial=0');
  const recording = readFileSync(`${ROOT}replays/dungeon-1.json`, 'utf8');
  const { ticks } = JSON.parse(recording);
  if (!await chrome.run(`window.game.play(${JSON.stringify(recording)})`)) {
    throw new Error('the page would not play replays/dungeon-1.json');
  }
  let at = await page.draw(1);
  // A hit holds the ticks back for a moment, so count the ticks, not pictures.
  for (let tries = 0; !at.finished && at.tick < ticks && tries < 100; tries += 1) at = await page.draw(60, 80);
  // Long enough for the last ink to settle.
  await page.draw(40);
  if (!at.finished) throw new Error('the recorded run did not finish the dungeon');
  save('finished', await shoot(chrome));
}

if (spawnSync('bash', ['tools/build.sh'], { cwd: ROOT, stdio: 'inherit' }).status !== 0) process.exit(1);
mkdirSync(OUT, { recursive: true });
const server = await serve(`${ROOT}build/web`);
try {
  for (const scene of [corner, fightAndFind, finish]) {
    const chrome = await startChrome();
    try {
      await chrome.send('Emulation.setDeviceMetricsOverride',
        { width: WIDTH, height: HEIGHT, deviceScaleFactor: 1, mobile: false });
      await scene(chrome, address(server));
      if (chrome.errors.length) throw new Error(chrome.errors.join(' | '));
    } finally {
      await chrome.close();
    }
  }
} finally {
  server.close();
}
