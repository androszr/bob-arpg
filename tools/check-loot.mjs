// Finds, in Chrome. Builds first, serves build/web on 127.0.0.1 and starts
// Chrome with a throwaway profile inside build/.
//
//   node tools/check-loot.mjs play     with real mouse and keys: a kill drops a
//                                      find, running over it takes it, the dash
//                                      of Ink Wake cuts, a fall clears them; and
//                                      one picture of each rank
//   node tools/check-loot.mjs smooth   the crowd's frame rate with 6 finds on
//                                      the ground and every move change on
//                                      (tools/check-feel.mjs, which is hidden
//                                      unless the words after `smooth`, handed
//                                      on to it, ask for the screen)
//   node tools/check-loot.mjs events   the two counted events, nothing sent out
//   node tools/check-loot.mjs take     E and a press near a find take it while he
//                                      runs and strikes on, what he wore going
//                                      into the backpack; then a dungeon run
//                                      with E and near and far presses, saved
//                                      as build/loot-check/loot-3.json
//   node tools/check-loot.mjs ranks    the three ranks by colour, mark and word,
//                                      with a picture and one without colour
//
// Exit 0 or 1.
import { spawnSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { startChrome, unlessGone } from './chrome.mjs';
import { address, serve } from './serve.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const OUT = `${ROOT}build/loot-check`;
const UNIT = 1024;
const ARENA = 40 * UNIT;
// The window is opened 200 taller than the picture: the hidden Chrome lays a
// warning bar over the page for the rule that holds it to this Mac, and a press
// below the window is heard by nothing.
const WIDTH = 1280;
const HEIGHT = 800;
const INK_WAKE = 1;

let failed = 0;
function report(name, ok, detail) {
  if (!ok) failed += 1;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}: ${detail}`);
}

const rankOf = (no) => ([1, 2, 4, 6, 14, 17, 20, 23, 26, 30].includes(no) ? 2
  : [3, 5, 8, 12, 13, 16, 19, 22, 25, 29].includes(no) ? 1 : 0);
// Sword, Armor, Gloves, Shoes, Charm (the rest), Helmet, Necklace, Belt and the
// first ring place; the second ring place is the one after it.
const PLACES = [[2, 3, 7, 8], [10, 13, 14], [15, 16, 17], [1, 5, 9], [4, 6, 11, 12], [18, 19, 20], [21, 22, 23],
  [24, 25, 26], [27, 28, 29, 30]];
const RING = 8;
const placeOf = (no) => PLACES.findIndex((p) => p.includes(no));

// The read-out of src/web/scene.blood; the finds follow what the feel shows.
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
  const ground = [];
  const lying = a[at];
  at += 1;
  for (let i = 0; i < lying; i += 1, at += 4) ground.push({ serial: a[at], no: a[at + 1], x: a[at + 2], y: a[at + 3] });
  // Then the backpack: open, the chosen row, the places, the count carried and
  // their numbers.
  const carried = a.slice(at + 7, at + 7 + a[at + 6]);
  return {
    enemies, worn, ground, carried, wakes: a[at], waked: a[at + 1], near: a[at + 2], sweeps: a[37], tick: a[1], x: a[2], y: a[3], matrix: a.slice(12, 28),
    width: a[30], height: a[31], kills: a[34], life: a[35], state: a[36], flareWait: a[40],
  };
}

// Where a spot of the ground (rules' units) falls, on the canvas or off it.
function projected(at, x, y, high) {
  const m = at.matrix;
  const [wx, wz] = [(x - ARENA / 2) / UNIT, (y - ARENA / 2) / UNIT];
  const part = (row) => m[row] * wx + m[row + 4] * high + m[row + 8] * wz + m[row + 12];
  return [(part(0) / part(3) + 1) / 2 * at.width, (1 - part(1) / part(3)) / 2 * at.height];
}

// The same, held inside the canvas.
function onScreen(at, x, y, high = 0) {
  const [px, py] = projected(at, x, y, high);
  const held = (v, most) => Math.max(5, Math.min(most - 5, v));
  return [held(px, at.width), held(py, at.height)];
}

const far = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

async function game(chrome, base, query) {
  await chrome.goto(`${base}${query}`);
  await unlessGone(chrome.run('window.ready'), chrome.gone);
  // Chrome may have drawn pictures at page time before the stop, and the game's
  // clock lets no time go back: ours goes on from page time, and the second
  // picture, a second later, leaves no part of a tick over.
  await chrome.run(`(window.game.stop(), window.game.setSize(${WIDTH}, ${HEIGHT}),
    window.clockMs = performance.now(), window.game.draw(window.clockMs),
    window.clockMs += 1000, window.game.draw(window.clockMs))`);
  const draw = async (n = 1) => decode(await chrome.run(`(() => {
    for (let i = 0; i < ${n}; i += 1) { window.clockMs += 1000 / 60; window.game.draw(window.clockMs); }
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
  const key = (type, code, text, number) => chrome.send('Input.dispatchKeyEvent',
    { type, code, key: text, windowsVirtualKeyCode: number });
  const words = () => chrome.run(`({ line: document.getElementById('line').textContent,
    list: [...document.querySelectorAll('#finds li')].map((li) => li.textContent) })`);
  return { draw, click, mouse, key, words };
}

// Whether the tongue would take it on the way past.
const wanted = (at, f) => {
  const place = placeOf(f.no);
  const better = (no) => !no || rankOf(f.no) > rankOf(no);
  if (place !== RING) return better(at.worn[place]);
  const rings = at.worn.slice(RING, RING + 2);
  return rings.includes(f.no) ? false : rings.some(better);
};

// A moment of fighting with real presses: a flare in a press of bugs, and a
// click on the nearest, which Bob then sweeps.
async function fight(page, at) {
  const near = [...at.enemies].sort((a, b) => far(at, a) - far(at, b));
  if (at.state === 0 && near.length) {
    if (at.flareWait === 0 && near.filter((e) => far(at, e) < 5 * UNIT).length >= 3) {
      await page.click(onScreen(at, near[0].x, near[0].y), 'right');
    }
    await page.click(onScreen(at, near[0].x, near[0].y, 0.3), 'left');
  }
  return page.draw(8);
}

// Fights until a find lies that would be taken, then runs past it by clicking
// the ground beyond. Answers what was seen.
async function takeOne(page) {
  let at = await page.draw(1);
  const start = at.worn.filter(Boolean).length;
  let dropped = 0;
  for (let tries = 0; tries < 900; tries += 1) {
    dropped = Math.max(dropped, at.ground.length);
    const now = at;
    const find = now.ground.filter((f) => wanted(now, f)).sort((a, b) => far(now, a) - far(now, b))[0];
    if (find && now.state === 0 && far(now, find) < 12 * UNIT) {
      const long = far(now, find) || 1;
      const beyond = {
        x: find.x + (find.x - now.x) / long * 1.8 * UNIT, y: find.y + (find.y - now.y) / long * 1.8 * UNIT,
      };
      await page.click(onScreen(now, beyond.x, beyond.y), 'left');
      at = await page.draw(10);
    } else {
      at = await fight(page, at);
    }
    // With ten places the tongue also takes one in the thick of a fight. A take
    // whose line another line has already covered is not the one looked for.
    const gained = at.worn.some((no, i) => no && no !== now.worn[i]);
    const said = gained && await page.words();
    if (said && said.line.includes(' - ')) {
      return { at, said, dropped: Math.max(dropped, 1), count: at.worn.filter(Boolean).length, start };
    }
  }
  return { at, said: await page.words(), dropped, count: start, start, none: true };
}

async function play(base) {
  rmSync(OUT, { recursive: true, force: true });
  mkdirSync(OUT, { recursive: true });
  const chrome = await startChrome({ args: [`--window-size=${WIDTH},${HEIGHT + 200}`] });
  try {
    const page = await game(chrome, base, '?worn=1');
    let at = await page.draw(1);
    let said = await page.words();
    report('1 Ink Wake starts worn', at.worn[3] === INK_WAKE && said.list.join() === 'Shoes: Ink Wake',
      `list: ${said.list.join(', ') || 'empty'}`);

    const got = await takeOne(page);
    ({ at } = got);
    report('2 a kill drops a find', got.dropped > 0, `${at.kills} kills, ${got.dropped} on the ground at most`);
    const record = JSON.parse(await chrome.run('window.game.record()'));
    const clickedOne = record.inputs.some((i) => i.find);
    report('3 running over it takes it, without a click on it',
      !got.none && got.count > got.start && got.said.list.length === got.count && got.said.line.includes(' - ')
        && !clickedOne,
      `list: ${got.said.list.join(', ')}; line: "${got.said.line}"; clicks on a find: ${clickedOne ? 'yes' : 'none'}`);
    const picture = await chrome.send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(`${OUT}/taken.png`, Buffer.from(picture.data, 'base64'));

    // The dash, toward the nearest bug and through it.
    const before = at.waked;
    let wakes = 0;
    for (let tries = 0; tries < 200 && at.waked === before; tries += 1) {
      const now = at;
      const near = [...now.enemies].sort((a, b) => far(now, a) - far(now, b))[0];
      if (now.state === 0 && near && far(now, near) < 6 * UNIT) {
        await page.mouse('mouseMoved', onScreen(now, near.x, near.y));
        await page.key('rawKeyDown', 'Space', ' ', 32);
        await page.key('keyUp', 'Space', ' ', 32);
        at = await page.draw(4);
        wakes = Math.max(wakes, at.wakes);
        at = await page.draw(36);
      } else {
        at = await fight(page, at);
      }
    }
    report('4 the dash of Ink Wake leaves ink that hurts', wakes > 0 && at.waked > before,
      `${wakes} line(s) of ink, ${at.waked - before} strike(s) by ink`);

    // Standing still until he falls; the arena then starts again.
    let fell = false;
    for (let tries = 0; tries < 600 && !(fell && at.state === 0); tries += 1) {
      at = await page.draw(30);
      fell ||= at.state !== 0;
    }
    said = await page.words();
    report('5 starting again empties the list', fell && at.worn.every((no) => no === 0) && said.list.length === 0,
      `${fell ? 'he fell and stood again' : 'he never fell'}; list: ${said.list.join(', ') || 'empty'}`);

    // One picture of each rank, from the arena with six finds lying round him.
    const still = await game(chrome, base, '?measure=1');
    at = await still.draw(30);
    const names = ['pebble', 'shell', 'pearl'];
    for (let rank = 0; rank < 3; rank += 1) {
      const find = at.ground.find((f) => rankOf(f.no) === rank);
      if (!find) {
        report(`6 a picture of a ${names[rank]}`, false, 'none lies there');
        continue;
      }
      const [x, y] = onScreen(at, find.x, find.y, 0.8);
      const shot = await chrome.send('Page.captureScreenshot', {
        format: 'png',
        clip: {
          x: Math.max(0, x - 110), y: Math.max(0, y - 190), width: 220, height: 260, scale: 1,
        },
      });
      writeFileSync(`${OUT}/${names[rank]}.png`, Buffer.from(shot.data, 'base64'));
      console.log(`picture ${OUT}/${names[rank]}.png`);
    }
    const whole = await chrome.send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(`${OUT}/all.png`, Buffer.from(whole.data, 'base64'));
    console.log(`picture ${OUT}/all.png`);
    report('errors', chrome.errors.length === 0, chrome.errors.join(' | ') || 'none');
  } finally {
    await chrome.close();
  }
}

async function events(base) {
  const chrome = await startChrome({ args: [`--window-size=${WIDTH},${HEIGHT + 200}`] });
  try {
    const asked = [];
    chrome.listen((method, params) => {
      if (method === 'Network.requestWillBeSent') asked.push(params.request.url);
      if (method === 'Network.webSocketCreated') asked.push(params.url);
    });
    await chrome.send('Network.enable');
    const page = await game(chrome, base, '?arena=1&seed=1');
    await takeOne(page);
    await chrome.goto(`${base}counts.html`);
    const stored = JSON.parse(await chrome.run("localStorage.getItem('arpg-blood.counts') ?? '{}'"));
    for (const name of ['find_dropped', 'find_collected']) {
      const found = (stored.recent ?? []).filter((e) => e.event === name);
      report(name, found.length > 0 && found[0].props.find_id >= 1 && found[0].props.run_ms > 0,
        `${found.length} counted; first ${JSON.stringify(found[0]?.props)}`);
    }
    const elsewhere = asked.filter((url) => !url.startsWith(base) && !url.startsWith('data:'));
    report('nothing sent out', asked.length > 0 && elsewhere.length === 0,
      `${asked.length} requests, all to this Mac${elsewhere.length ? `; NOT: ${elsewhere.join(' ')}` : ''}`);
    report('errors', chrome.errors.length === 0, chrome.errors.join(' | ') || 'none');
  } finally {
    await chrome.close();
  }
}

// --- taking by E and by a press --------------------------------------------

const KEY_OF = {
  w: ['KeyW', 'w', 87], a: ['KeyA', 'a', 65], s: ['KeyS', 's', 83], d: ['KeyD', 'd', 68],
  1: ['Digit1', '1', 49], e: ['KeyE', 'e', 69], b: ['KeyB', 'b', 66], x: ['KeyX', 'x', 88],
};
const hold = (page, name) => page.key('rawKeyDown', ...KEY_OF[name]);
const letGo = (page, name) => page.key('keyUp', ...KEY_OF[name]);
async function tap(page, name) {
  await hold(page, name);
  await letGo(page, name);
}
const spotOf = (at, f) => onScreen(at, f.x, f.y, 0.45);
// Whether the find itself is in the picture: held at the edge, a press for one
// outside it would be a press on the ground.
const seen = (at, f) => {
  const [x, y] = projected(at, f.x, f.y, 0.45);
  return x >= 5 && x <= at.width - 5 && y >= 5 && y <= at.height - 5;
};
const asks = async (chrome) => JSON.parse(await chrome.run('window.game.record()')).inputs.filter((i) => i.take);
const path = (seen) => seen.map((at) => `${at.x},${at.y}`).join(' ');

// One run of the quiet arena: `way` held, then `how` asks for the find (null
// asks for nothing), and the next ticks are watched.
async function run(chrome, base, way, how) {
  const page = await game(chrome, base, '?take=1');
  await page.draw(2);
  await hold(page, way);
  const before = await page.draw(5);
  if (how === 'E') await tap(page, 'e');
  if (how === 'press') await page.click(spotOf(before, before.ground[0]), 'left');
  const seen = [];
  for (let i = 0; i < (way === '1' ? 60 : 10); i += 1) seen.push(await page.draw(1));
  await letGo(page, way);
  return { before, seen, last: seen.at(-1) };
}

async function unbroken(chrome, base) {
  for (const how of ['E', 'press']) {
    for (const way of ['w', 'a', 's', 'd', '1']) {
      const plain = await run(chrome, base, way, null);
      const asked = await run(chrome, base, way, how);
      const took = asked.seen[0].worn[0] === 8 && plain.last.worn[0] === 7;
      const same = path(plain.seen) === path(asked.seen) && plain.last.sweeps === asked.last.sweeps;
      const went = way === '1' ? asked.last.sweeps > asked.before.sweeps : far(asked.before, asked.last) > UNIT / 4;
      report(`${how} while ${way.toUpperCase()} is held`, took && same && went,
        `${took ? 'taken at once' : 'NOT taken'}; ${same ? 'the same way and sweeps as without it' : 'NOT the same'}; `
          + (way === '1' ? `${asked.last.sweeps - asked.before.sweeps} sweep(s) went on`
            : `${(far(asked.before, asked.last) / UNIT).toFixed(2)} m run`));
    }
  }
}

async function changes(chrome, base) {
  let page = await game(chrome, base, '?take=1');
  let at = await page.draw(5);
  await tap(page, 'e');
  at = await page.draw(30);
  report('a change puts the old one in the backpack', at.worn[0] === 8 && at.ground.length === 0
    && at.carried.join() === '7', `worn ${at.worn[0]}, carried ${at.carried.join()}`);
  // The backpack: the carried one is chosen, so E swaps them back.
  await tap(page, 'b');
  await tap(page, 'e');
  await tap(page, 'b');
  at = await page.draw(30);
  report('the backpack swaps it back', at.worn[0] === 7 && at.carried.join() === '8' && at.ground.length === 0,
    `worn ${at.worn[0]}, carried ${at.carried.join()}`);
  await tap(page, 'b');
  await tap(page, 'x');
  await tap(page, 'b');
  at = await page.draw(30);

  // Farther than E reaches: walk off, then press on it.
  for (let tries = 0; tries < 20 && far(at, at.ground[0]) < 7 * UNIT; tries += 1) {
    await page.click(onScreen(at, at.ground[0].x - 7.5 * UNIT, at.ground[0].y), 'left');
    at = await page.draw(20);
  }
  at = await page.draw(30);
  const long = far(at, at.ground[0]) / UNIT;
  await tap(page, 'e');
  at = await page.draw(10);
  const none = at.worn[0] === 7 && at.near === 0;
  await page.click(spotOf(at, at.ground[0]), 'left');
  at = await page.draw(240);
  report('a press farther off runs there and carries the old one', none && long > 6 && at.worn[0] === 8
    && at.ground.length === 0 && at.carried.join() === '7',
  `${long.toFixed(1)} m away: E ${none ? 'did nothing' : 'DID something'}; worn ${at.worn[0]} after the run`);

  page = await game(chrome, base, '?take=2');
  at = await page.draw(2);
  const behind = at.ground[0];
  await tap(page, 'e');
  at = await page.draw(10);
  const quiet = at.near === 0 && at.worn[0] === 7 && (await asks(chrome)).length === 0;
  await page.click(spotOf(at, behind), 'left');
  at = await page.draw(10);
  report('behind a wall nothing happens', quiet && at.worn[0] === 7 && at.ground.length === 1,
    `${(far(at, behind) / UNIT).toFixed(1)} m away behind a wall: E asked nothing, the press did not take it`);

  // Alt is 1, Control 2, Command 4.
  for (const [name, modifiers] of [['Command', 4], ['Control', 2], ['Option', 1]]) {
    page = await game(chrome, base, '?take=1');
    await page.draw(5);
    for (const type of ['rawKeyDown', 'keyUp']) {
      await chrome.send('Input.dispatchKeyEvent', { type, code: 'KeyE', key: 'e', windowsVirtualKeyCode: 69, modifiers });
    }
    at = await page.draw(20);
    report(`E with ${name} does nothing`, at.worn[0] === 7 && (await asks(chrome)).length === 0, `worn ${at.worn[0]}`);
  }

  page = await game(chrome, base, '?take=1');
  at = await page.draw(5);
  const start = at;
  await page.mouse('mouseMoved', spotOf(at, at.ground[0]));
  await page.mouse('mousePressed', spotOf(at, at.ground[0]), 'left');
  const early = await page.draw(8);
  const late = await page.draw(52);
  await page.mouse('mouseReleased', spotOf(late, late), 'left');
  report('a press held for a second steers', early.worn[0] === 8 && far(start, early) === 0 && far(start, late) > UNIT,
    `after 8 ticks he had moved ${(far(start, early) / UNIT).toFixed(2)} m, after 60 ${(far(start, late) / UNIT).toFixed(2)} m`);
}

// A real dungeon run with every way of asking, kept as a recording.
async function record(chrome, base) {
  // One that lies where a place is already filled, out of the tongue's way.
  const spare = (now) => now.ground.filter((f) => now.worn[placeOf(f.no)])
    .sort((a, b) => far(now, a) - far(now, b))[0];
  // With ten places a dungeon can be cleared before any find drops for a filled
  // one. Which dungeon does so turns on the tick Chrome happens to have reached
  // when the script takes over, so the next seed's dungeon is played then.
  let page;
  let at;
  const tried = [];
  for (let seed = 3; seed < 11 && !(at && spare(at)); seed += 1) {
    page = await game(chrome, base, `?dungeon=1&seed=${seed}&tutorial=0`);
    at = await page.draw(30);
    for (let tries = 0; tries < 2500 && at.enemies.length && !spare(at); tries += 1) at = await fight(page, at);
    tried.push(`seed ${seed}: ${at.tick} ticks, ${at.kills} kills`);
  }
  if (!spare(at)) {
    report('the dungeon run', false, `no spare find (${tried.join('; ')})`);
    return;
  }
  if (tried.length > 1) console.log(`spare find on ${tried.at(-1)}, after ${tried.length - 1} dungeon(s) without one`);
  // What a press or E is for: within reach the find E would take, farther off
  // the nearest, and always one whose place is filled.
  const goal = (high) => (high < 6 ? at.ground.find((f) => f.serial === at.near && at.worn[placeOf(f.no)]) : undefined)
    ?? spare(at);
  // Walks until such a find is between `low` and `high` metres away.
  const to = async (low, high) => {
    const there = () => {
      const f = goal(high);
      const d = far(at, f);
      // A far one is pressed where it shows, so it has to show.
      return d >= low * UNIT && d <= high * UNIT && at.state === 0 && (high > 6 ? seen(at, f) : at.near === f.serial);
    };
    const walk = async (x, y) => {
      await page.click(onScreen(at, x, y), 'left');
      // Long enough to come 8 m.
      at = await page.draw(60);
    };
    for (let tries = 0; tries < 24 && !there(); tries += 1) {
      // Up to it first, so that no wall lies between, then off from it: each
      // try another way round.
      const f = spare(at);
      await walk(f.x, f.y + UNIT);
      const turn = tries * 0.8;
      const d = far(at, f) || 1;
      const [dx, dy] = d < UNIT / 2 ? [1, 0] : [(at.x - f.x) / d, (at.y - f.y) / d];
      const want = (low + high) / 2 * UNIT;
      await walk(f.x + (dx * Math.cos(turn) - dy * Math.sin(turn)) * want,
        f.y + (dx * Math.sin(turn) + dy * Math.cos(turn)) * want);
    }
  };
  const change = async (name, ask, ticks, low = 3.3, high = 5.8) => {
    let done = false;
    let said = 'never in place';
    for (let tries = 0; tries < 6 && !done; tries += 1) {
      // With nothing spare lying, one is let go from the backpack.
      if (!spare(at) && at.carried.length) {
        for (const name of ['b', 'x', 'b']) await tap(page, name);
        at = await page.draw(2);
      }
      for (let i = 0; i < 1500 && !spare(at); i += 1) at = await fight(page, at);
      if (!spare(at)) break;
      await to(low, high);
      if (!goal(high)) break;
      // A bug standing under a press is struck instead: those first.
      const crowded = () => at.enemies.some((e) => far(e, goal(high)) < 2.5 * UNIT);
      if (crowded()) {
        for (let i = 0; i < 120 && crowded(); i += 1) at = await fight(page, at);
        await to(low, high);
      }
      const find = goal(high);
      const place = placeOf(find.no);
      const before = at.worn[place];
      const long = (far(at, find) / UNIT).toFixed(1);
      await ask(find);
      at = await page.draw(ticks);
      // Worn, when better, with the old one carried; else carried.
      done = (high < 6 || Number(long) > 6) && !at.ground.some((f) => f.serial === find.serial)
        && (at.worn[place] === find.no ? at.carried.includes(before) : at.carried.includes(find.no));
      said = `${long} m away; worn ${before} then ${at.worn[place]}`;
    }
    report(`the dungeon run: ${name}`, done, said);
  };
  const byE = () => tap(page, 'e');
  const byPress = (find) => page.click(spotOf(at, find), 'left');
  await change('E takes it', byE, 15);
  await change('E takes another', byE, 15);
  await change('a near press takes it', byPress, 15);
  await change('a near press takes another', byPress, 15);
  await change('a far press runs there', byPress, 300, 6.5, 8.5);
  at = await page.draw(30);
  writeFileSync(`${OUT}/loot-3.json`, `${await chrome.run('window.game.record()')}\n`);
  console.log(`recording ${OUT}/loot-3.json (${at.tick} ticks)`);
}

async function take(base) {
  mkdirSync(OUT, { recursive: true });
  const chrome = await startChrome({ args: [`--window-size=${WIDTH},${HEIGHT + 200}`] });
  try {
    await unbroken(chrome, base);
    await changes(chrome, base);
    await record(chrome, base);
    report('errors', chrome.errors.length === 0, chrome.errors.join(' | ') || 'none');
  } finally {
    await chrome.close();
  }
}

// --- the three ranks -------------------------------------------------------

const RANKS = [['Pebble', [91, 120, 150]], ['Shell', [184, 96, 10]], ['Pearl', [138, 79, 216]]];

// How far from Bob his own green reaches, in pixels of the page: the tip of the
// tallest sword resting beside him is the farthest.
const MINE = 170;

// How many pixels of a picture round each spot are near each rank's colour, and
// how many are green away from Bob.
const count = (chrome, data, spots, bob) => chrome.run(`(async () => {
  // Not fetched: the page's own rules refuse a data address.
  const bytes = Uint8Array.from(atob('${data}'), (c) => c.charCodeAt(0));
  const image = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
  const canvas = new OffscreenCanvas(image.width, image.height);
  const context = canvas.getContext('2d');
  context.drawImage(image, 0, 0);
  const pixels = context.getImageData(0, 0, image.width, image.height).data;
  const scale = image.width / ${WIDTH};
  const at = (x, y) => { const i = 4 * (y * image.width + x); return [pixels[i], pixels[i + 1], pixels[i + 2]]; };
  const near = ${JSON.stringify(spots)}.map(({ x, y, colour }) => {
    let found = 0;
    for (let j = Math.floor((y - 30) * scale); j < (y + 30) * scale; j += 1) {
      for (let i = Math.floor((x - 30) * scale); i < (x + 30) * scale; i += 1) {
        if (i < 0 || j < 0 || i >= image.width || j >= image.height) continue;
        if (Math.hypot(...at(i, j).map((v, c) => v - colour[c])) < 30) found += 1;
      }
    }
    return found;
  });
  let green = 0;
  for (let j = 0; j < image.height; j += 1) {
    for (let i = 0; i < image.width; i += 1) {
      const [r, g, b] = at(i, j);
      if (g - Math.max(r, b) > 30 && Math.hypot(i / scale - ${bob[0]}, j / scale - ${bob[1]}) > ${MINE}) green += 1;
    }
  }
  return { near, green };
})()`);

async function ranks(base) {
  mkdirSync(OUT, { recursive: true });
  const chrome = await startChrome({ args: [`--window-size=${WIDTH},${HEIGHT + 200}`] });
  try {
    const page = await game(chrome, base, '?measure=1');
    let at = await page.draw(30);
    const shoot = async () => (await chrome.send('Page.captureScreenshot', { format: 'png' })).data;
    const spots = at.ground.map((f) => {
      const [x, y] = onScreen(at, f.x, f.y, 0.95);
      return { x, y, colour: RANKS[rankOf(f.no)][1], rank: rankOf(f.no) };
    });
    const picture = await shoot();
    writeFileSync(`${OUT}/ranks.png`, Buffer.from(picture, 'base64'));
    await chrome.run("document.documentElement.style.filter = 'grayscale(1)'");
    writeFileSync(`${OUT}/ranks-grey.png`, Buffer.from(await shoot(), 'base64'));
    await chrome.run("document.documentElement.style.filter = ''");
    const seen = await count(chrome, picture, spots, onScreen(at, at.x, at.y, 0.6));
    RANKS.forEach(([word], rank) => {
      const found = spots.flatMap((s, i) => (s.rank === rank ? [seen.near[i]] : []));
      report(`colour of ${word}`, found.length === 2 && found.every((n) => n >= 20),
        `${found.join(' and ')} pixels of its colour at its two signs`);
    });
    report('no green but Bob', seen.green === 0, `${seen.green} green pixels away from him`);

    // Two names at most show at once, so he walks to each rank in turn.
    const names = () => chrome.run(`[...document.querySelectorAll('#names span')].map((span) => ({
      text: span.textContent, rank: span.className, mark: getComputedStyle(span, '::before').content,
      bar: getComputedStyle(span).borderLeftColor }))`);
    const read = new Map();
    for (let rank = 0; rank < 3; rank += 1) {
      const find = at.ground.find((f) => rankOf(f.no) === rank);
      for (let tries = 0; tries < 30 && !read.has(rank); tries += 1) {
        for (const name of await names()) {
          const r = Number(name.rank.slice(5));
          if (name.text.endsWith(`· ${RANKS[r][0]}`)) read.set(r, name);
        }
        // To it with the keys: a press on it would take it, and its name too.
        const push = [];
        if (Math.abs(find.x - at.x) > UNIT / 2) push.push(find.x > at.x ? 'd' : 'a');
        if (Math.abs(find.y - at.y) > UNIT / 2) push.push(find.y > at.y ? 's' : 'w');
        const send = (type) => Promise.all(push.map((k) => page.key(type, `Key${k.toUpperCase()}`, k,
          k.toUpperCase().charCodeAt(0))));
        await send('rawKeyDown');
        at = await page.draw(12);
        await send('keyUp');
      }
    }
    const got = [...read].sort(([a], [b]) => a - b).map(([, name]) => name);
    report('three words', got.length === 3, got.map((n) => n.text).join(', ') || 'none');
    report('three marks', new Set(got.map((n) => n.mark)).size === 3, got.map((n) => n.mark).join(' '));
    report('three bars of the ranks\' colours', got.length === 3
      && got.every((n, i) => n.bar === `rgb(${RANKS[i][1].join(', ')})`), got.map((n) => n.bar).join(' '));
    console.log(`picture ${OUT}/ranks.png\npicture ${OUT}/ranks-grey.png`);
    report('errors', chrome.errors.length === 0, chrome.errors.join(' | ') || 'none');
  } finally {
    await chrome.close();
  }
}

const CASES = { play, events, take, ranks };
const asked = process.argv[2];
if (asked === 'smooth') {
  // The measured arena of check-feel is this one: six finds lie there and every
  // move change is on.
  const run = spawnSync(process.execPath, ['tools/check-feel.mjs', 'smooth', ...process.argv.slice(3)],
    { cwd: ROOT, stdio: 'inherit' });
  process.exit(run.status ?? 1);
}
if (!Object.hasOwn(CASES, asked ?? '')) {
  console.error('use: node tools/check-loot.mjs play|smooth|events|take|ranks');
  process.exit(1);
}
const built = spawnSync('bash', ['tools/build.sh'], { cwd: ROOT, stdio: 'inherit' });
if (built.status !== 0) process.exit(1);
const server = await serve(`${ROOT}build/web`);
try {
  await CASES[asked](address(server));
} finally {
  server.close();
}
process.exitCode = failed === 0 ? 0 : 1;
