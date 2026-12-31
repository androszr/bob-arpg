// The walk through what the game was promised to do, once, in a hidden Chrome
// with a throwaway profile inside build/ and real mouse and key events. Builds
// first and serves build/web on 127.0.0.1. It asks nothing of the rules: it
// reads window.game.state() and the words on the page, and draws the pictures a
// tick apart itself, so that each run is the same. Parts of it start the page
// with the check addresses the other checks use (?quiet, ?measure, ?take,
// ?carried, ?dress); the rest is the game as a player opens it.
//
//   node tools/walk.mjs
//
// One line an item. Three checks run as programs of their own:
// tools/check-walls.mjs (the walls), tools/check-gear.mjs looks (the clothes'
// shape) and, where src/web/sway.blood exists, tools/check-gear.mjs trail (the
// clothes that move after him; without the source its line begins `--` and says
// `not built`, which is neither ok nor a miss). Exit 0, or 1 on any miss.
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { startChrome, unlessGone } from './chrome.mjs';
import { address, serve } from './serve.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const UNIT = 1024;
const ARENA = 40 * UNIT;
const WIDTH = 1280;
const HEIGHT = 800;
const BESIDE = [WIDTH / 2 + 260, HEIGHT / 2];
// docs/fight.md: from the fall to control again, 1.0 s.
const BACK_TICKS = 60;
// src/web/moves.blood: which of the movements are sweeps, which flares.
const SWEEP_KINDS = [1, 2, 3, 4];
const FLARE_KINDS = [5, 6, 7];
// src/web/steps.blood.
const [STANDING, STARTING, RUNNING, STOPPING, TURNING, DASHING] = [0, 2, 3, 4, 5, 6];

let failed = 0;
function report(name, ok, detail) {
  if (!ok) failed += 1;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}: ${detail}`);
}

// The read-out of src/web/scene.blood.
function decode(a) {
  if (a[0] !== 2) throw new Error(`the read-out has version ${a[0]}, this walk reads 2`);
  const count = a[42];
  const enemies = [];
  for (let i = 0; i < count; i += 1) {
    const [id, kind, x, y, life] = a.slice(43 + 5 * i, 48 + 5 * i);
    enemies.push({ id, kind, x, y, life });
  }
  let at = 43 + 5 * count + 12;
  const worn = a.slice(at + 1, at + 1 + a[at]);
  at += a[at] + 2;
  const lying = a[at];
  at += 1;
  const ground = [];
  for (let i = 0; i < lying; i += 1, at += 4) ground.push({ serial: a[at], no: a[at + 1], x: a[at + 2], y: a[at + 3] });
  const bagOpen = a[at + 3] === 1;
  at += 6;
  const carried = a.slice(at + 1, at + 1 + a[at]);
  const n = a.length;
  return {
    enemies, worn, ground, carried, bagOpen, tick: a[1], x: a[2], y: a[3], dashLeft: a[10], matrix: a.slice(12, 28),
    inPicture: a[33], kills: a[34], life: a[35], state: a[36], sweeps: a[37], flares: a[38], wait: a[40],
    shut: a[n - 18] === 1, act: a[n - 17], height: a[n - 13], kind: a[n - 10],
    dungeon: a[n - 7], place: `${a[n - 3]}:${a[n - 2]}`,
  };
}

// --- real input ---------------------------------------------------------------

const KEYS = {
  w: ['KeyW', 'w', 87], a: ['KeyA', 'a', 65], s: ['KeyS', 's', 83], d: ['KeyD', 'd', 68], e: ['KeyE', 'e', 69],
  b: ['KeyB', 'b', 66], x: ['KeyX', 'x', 88], 1: ['Digit1', '1', 49], 2: ['Digit2', '2', 50],
  space: ['Space', ' ', 32], escape: ['Escape', 'Escape', 27],
};
const BUTTONS = { left: 1, right: 2 };

function hands(chrome) {
  const key = (type, name) => {
    const [code, text, number] = KEYS[name];
    return chrome.send('Input.dispatchKeyEvent', { type, code, key: text, windowsVirtualKeyCode: number });
  };
  const mouse = (type, [x, y], button = 'left') => chrome.send('Input.dispatchMouseEvent', {
    // 'held' is a move with the left button still down.
    type, x, y, button: button === 'held' ? 'left' : type === 'mouseMoved' ? 'none' : button,
    buttons: button === 'held' ? 1 : type === 'mousePressed' ? BUTTONS[button] : 0, clickCount: 1,
  });
  return {
    down: (name) => key('rawKeyDown', name),
    up: (name) => key('keyUp', name),
    async tap(name) { await key('rawKeyDown', name); await key('keyUp', name); },
    point: (spot) => mouse('mouseMoved', spot),
    drag: (spot) => mouse('mouseMoved', spot, 'held'),
    press: (spot, button = 'left') => mouse('mousePressed', spot, button),
    release: (spot, button = 'left') => mouse('mouseReleased', spot, button),
    async click(spot, button = 'left') {
      await mouse('mouseMoved', spot);
      await mouse('mousePressed', spot, button);
      await mouse('mouseReleased', spot, button);
    },
  };
}

// --- the page -----------------------------------------------------------------

// Draws `n` pictures a tick apart and answers a few numbers of each.
const STEPPER = `(() => {
  window.step = (n) => {
    const out = [];
    for (let i = 0; i < n; i += 1) {
      window.clockMs += 1000 / 60;
      window.game.draw(window.clockMs);
      const a = window.game.state();
      const m = a.length;
      out.push({ tick: a[1], x: a[2], y: a[3], dashLeft: a[10], state: a[36], sweeps: a[37], flares: a[38],
        shut: a[m - 18] === 1, act: a[m - 17], height: a[m - 13], kind: a[m - 10] });
    }
    return out;
  };
})()`;

async function open(chrome, base, query) {
  await chrome.goto(`${base}${query}`);
  await unlessGone(chrome.run('window.ready'), chrome.gone);
  await chrome.run(`(window.game.stop(), window.game.setSize(${WIDTH}, ${HEIGHT}),
    window.clockMs = performance.now(), window.game.draw(window.clockMs),
    window.clockMs += 1000, window.game.draw(window.clockMs))`);
  await chrome.run(STEPPER);
  const at = async () => decode(await chrome.run('window.game.state()'));
  return {
    ...hands(chrome),
    at,
    each: (n) => chrome.run(`window.step(${n})`),
    async step(n = 1) {
      await chrome.run(`(window.step(${n}), true)`);
      return at();
    },
    // Draws until `done` answers yes, at most `most` ticks; null if it never did.
    async until(done, most, by = 1) {
      for (let drawn = 0; drawn <= most; drawn += by) {
        const now = await at();
        if (await done(now)) return now;
        await chrome.run(`(window.step(${by}), true)`);
      }
      return null;
    },
    words: (id) => chrome.run(`(() => { const el = document.getElementById('${id}');
      return el.hidden ? '' : el.textContent; })()`),
  };
}

// Where a spot of the ground (rules' units) is on the canvas, held inside it.
function onScreen(at, x, y, high = 0) {
  const m = at.matrix;
  const [wx, wz] = [(x - ARENA / 2) / UNIT, (y - ARENA / 2) / UNIT];
  const part = (row) => m[row] * wx + m[row + 4] * high + m[row + 8] * wz + m[row + 12];
  const [px, py] = [(part(0) / part(3) + 1) / 2 * WIDTH, (1 - part(1) / part(3)) / 2 * HEIGHT];
  return [Math.max(5, Math.min(WIDTH - 5, px)), Math.max(5, Math.min(HEIGHT - 5, py))];
}
const far = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const nearest = (at, list) => [...list].sort((a, b) => far(at, a) - far(at, b));
// How he went on the picture, from `from` to `to`: pixels right and down.
function went(from, to) {
  const [ax, ay] = onScreen(from, from.x, from.y);
  const [bx, by] = onScreen(from, to.x, to.y);
  return [bx - ax, by - ay];
}
const WAYS = { w: [0, -1], a: [-1, 0], s: [0, 1], d: [1, 0] };
function toward([dx, dy], [wx, wy]) {
  const along = dx * wx + dy * wy;
  return along > 40 && Math.abs(dx * wy - dy * wx) < along / 4;
}
const metres = (units) => (units / UNIT).toFixed(2);

async function shot(chrome, clip) {
  const got = await chrome.send('Page.captureScreenshot', { format: 'png', ...(clip ? { clip } : {}) });
  return got.data;
}
// Bob and what is round him, without the backpack's panel: it lies over a part
// of the box, and a changed panel is not a changed Bob.
async function bob(chrome, at) {
  const [x, y] = onScreen(at, at.x, at.y, 0.8);
  const hide = (value) => chrome.run(`document.getElementById('bag').style.visibility = '${value}'`);
  await hide('hidden');
  const picture = await shot(chrome, { x: Math.round(x - 110), y: Math.round(y - 110), width: 220, height: 200, scale: 1 });
  await hide('');
  return picture;
}

// --- the items ----------------------------------------------------------------

const FIRST = ['Move:', 'Attack', 'Flare', 'Dash'];

// In the new profile, before anything else is opened.
async function tutorial(chrome, base) {
  let page = await open(chrome, base, '?dungeon=1&seed=1');
  const acts = [
    async () => { await page.down('w'); },
    () => page.tap('1'),
    () => page.tap('2'),
    () => page.tap('space'),
  ];
  const seen = [];
  for (let i = 0; i < FIRST.length; i += 1) {
    const shown = await page.until(async () => (await page.words('lesson')).startsWith(FIRST[i]), 180);
    if (!shown) break;
    await acts[i]();
    const gone = await page.until(async () => !(await page.words('lesson')).startsWith(FIRST[i]), 180);
    if (i === 0) await page.up('w');
    if (!gone || gone.tick <= shown.tick) break;
    seen.push(FIRST[i].replace(':', ''));
  }
  await page.step(60);
  const after = await page.words('lesson');
  report('tutorial', seen.length === 4 && after === '',
    `${seen.join(', ') || 'no line'} came in turn and went once done, the ticks going on; after them "${after}"`);
  page = await open(chrome, base, '?dungeon=1&seed=1');
  await page.step(60);
  const again = await page.words('lesson');
  report('tutorial, second opening', again === '', `shows "${again}"`);
}

async function mouseRun(chrome, base) {
  const page = await open(chrome, base, '?quiet=1');
  let from = await page.step(1);
  const goal = { x: from.x + 4000, y: from.y - 2000 };
  await page.click(onScreen(from, goal.x, goal.y));
  let to = await page.step(90);
  report('a click moves him', far(from, to) > 3000 && far(to, goal) < 200,
    `${metres(far(from, to))} m, ${metres(far(to, goal))} m from the spot clicked`);
  from = to;
  const right = [WIDTH - 200, HEIGHT / 2];
  await page.press(right);
  const half = await page.step(60);
  await page.drag([WIDTH / 2, HEIGHT - 100]);
  to = await page.step(60);
  await page.release([WIDTH / 2, HEIGHT - 100]);
  const [first, second] = [went(from, half), went(half, to)];
  report('holding keeps him moving, after the pointer', far(from, half) > 6000 && toward(first, WAYS.d)
    && second[1] > 40, `${metres(far(from, half))} m to the right, then ${metres(far(half, to))} m downward`);
}

async function dash(chrome, base) {
  const page = await open(chrome, base, '?quiet=1');
  await page.step(1);
  await page.down('d');
  let from = await page.step(20);
  let to = await page.step(10);
  await page.up('d');
  const ran = far(from, to);
  from = await page.step(60);
  await page.point([WIDTH - 200, HEIGHT / 2]);
  await page.tap('space');
  const ticks = await page.each(11);
  to = ticks.at(-1);
  const dashed = far(from, to);
  report('dash', ticks.some((t) => t.dashLeft > 0) && dashed > 3 * ran,
    `${metres(dashed)} m in the time a run makes ${metres(ran)} m`);
}

async function keyboard(chrome, base) {
  for (const [name, way] of Object.entries(WAYS)) {
    const page = await open(chrome, base, '?quiet=1');
    const from = await page.step(1);
    await page.down(name);
    const to = await page.step(30);
    await page.up(name);
    const stopped = await page.step(2);
    const later = await page.step(30);
    const [dx, dy] = went(from, to);
    report(`keyboard ${name.toUpperCase()}`, toward([dx, dy], way) && far(stopped, later) === 0,
      `${dx.toFixed(0)} pixels right, ${dy.toFixed(0)} down; ${far(stopped, later)} units after letting go`);
  }
  const page = await open(chrome, base, '?quiet=1');
  let at = await page.step(1);
  await page.down('w');
  at = await page.step(20);
  const goal = { x: at.x + 4000, y: at.y + 1000 };
  await page.click(onScreen(at, goal.x, goal.y));
  let to = await page.step(60);
  report('keyboard: a click takes over', far(to, goal) < 200, `${metres(far(to, goal))} m from the spot clicked`);
  await page.up('w');
  at = await page.step(30);
  const right = [WIDTH - 200, HEIGHT / 2];
  await page.press(right);
  at = await page.step(20);
  await page.down('w');
  at = await page.step(2);
  to = await page.step(30);
  await page.up('w');
  await page.release(right);
  report('keyboard: a key takes over', toward(went(at, to), WAYS.w),
    `${went(at, to).map((v) => v.toFixed(0)).join(', ')} pixels with the button still held to the right`);

  at = await page.step(60);
  await page.point(BESIDE);
  await page.tap('1');
  to = await page.step(30);
  report('keyboard: 1 sweeps', to.sweeps === at.sweeps + 1, `${to.sweeps - at.sweeps} sweep`);
  await page.tap('2');
  const rung = await page.step(30);
  report('keyboard: 2 flares', rung.flares === to.flares + 1, `${rung.flares - to.flares} flare`);
}

// The enemies a stretch of ticks took life from, or felled.
function hurt(before, after) {
  const now = new Map(after.enemies.map((e) => [e.id, e.life]));
  return before.enemies.filter((e) => !now.has(e.id) || now.get(e.id) < e.life).length;
}

async function skills(chrome, base) {
  // The crowd's own arena, where nothing can harm him.
  const page = await open(chrome, base, '?measure=1&seed=1');
  let most = 0;
  let least = Infinity;
  for (let i = 0; i < 10; i += 1) {
    const at = await page.step(30);
    most = Math.max(most, at.inPicture);
    least = Math.min(least, at.inPicture);
  }
  report('a crowd in view', least >= 100, `from ${least} to ${most} enemies in the picture over 5 s`);
  const near = (now) => nearest(now, now.enemies)[0];
  const ready = await page.until((now) => far(now, near(now)) < 3 * UNIT, 1200, 10);
  if (!ready) {
    report('the sweep hurts', false, 'no enemy came near');
    return;
  }
  const aim = near(ready);
  await page.point(onScreen(ready, aim.x, aim.y));
  await page.tap('1');
  const swept = await page.step(12);
  report('the sweep hurts', swept.flares === ready.flares && swept.sweeps === ready.sweeps + 1 && hurt(ready, swept) > 0,
    `${hurt(ready, swept)} enemies hurt by ${swept.sweeps - ready.sweeps} sweep`);
  const before = await page.step(30);
  await page.tap('2');
  const flared = await page.step(12);
  report('the flare hurts', flared.sweeps === before.sweeps && flared.flares === before.flares + 1
    && hurt(before, flared) > 0, `${hurt(before, flared)} enemies hurt by ${flared.flares - before.flares} flare`);
}

async function dungeons(chrome, base) {
  const one = await (await open(chrome, base, '')).step(2);
  const two = await (await open(chrome, base, '?dungeon=2')).step(2);
  report('the dungeon', one.dungeon === 1 && two.dungeon === 2 && one.place !== two.place,
    `the page opens number ${one.dungeon} (place ${one.place}), ?dungeon=2 another (${two.place})`);
}

// Real presses until a find drops and Bob has it.
async function find(chrome, base) {
  const page = await open(chrome, base, '?arena=1&seed=1');
  let at = await page.step(1);
  const held = (now) => now.worn.filter(Boolean).length + now.carried.length;
  let dropped = 0;
  for (let tries = 0; tries < 900 && !(dropped > 0 && held(at) > 0); tries += 1) {
    dropped = Math.max(dropped, at.ground.length);
    const lies = nearest(at, at.ground)[0];
    const close = nearest(at, at.enemies);
    if (lies && at.state === 0 && far(at, lies) < 5 * UNIT) {
      await page.tap('e');
    } else if (lies && at.state === 0 && far(at, lies) < 12 * UNIT) {
      await page.click(onScreen(at, lies.x, lies.y, 0.45));
    } else if (at.state === 0 && close.length) {
      if (at.wait === 0 && close.filter((e) => far(at, e) < 5 * UNIT).length >= 3) {
        await page.click(onScreen(at, close[0].x, close[0].y), 'right');
      }
      await page.click(onScreen(at, close[0].x, close[0].y, 0.3));
    }
    at = await page.step(8);
  }
  report('a find drops and is picked up', held(at) > 0,
    `after ${at.kills} kills he has ${held(at)} find(s): worn ${at.worn.join(',')}`);
}

async function fall(chrome, base) {
  const page = await open(chrome, base, '?dungeon=1&seed=1');
  let at = await page.step(1);
  const lamp = { x: at.x, y: at.y };
  for (let tries = 0; tries < 200; tries += 1) {
    const close = nearest(at, at.enemies);
    if (close.filter((e) => far(at, e) < 2.5 * UNIT).length >= 4) break;
    const pack = close[Math.min(3, close.length - 1)];
    const long = far(at, pack) || 1;
    await page.click(onScreen(at, pack.x + (at.x - pack.x) / long * 1.6 * UNIT,
      pack.y + (at.y - pack.y) / long * 1.6 * UNIT));
    at = await page.step(15);
  }
  const fallen = await page.until((now) => now.state !== 0, 12000, 1);
  if (!fallen) {
    report('he dies and comes back', false, `he never fell (life ${(await page.at()).life})`);
    return;
  }
  // The button held from the fall on, over a spot to his side.
  await page.point(BESIDE);
  await page.press(BESIDE);
  let stood = null;
  let back = null;
  for (let i = 0; i < 180 && !back; i += 1) {
    const [now] = await page.each(1);
    if (now.state === 2 && !stood) stood = now;
    if (stood && now.state === 0 && far(now, stood) > 0) back = now;
  }
  await page.release(BESIDE);
  const ticks = back ? back.tick - fallen.tick : Infinity;
  report('he dies and comes back', ticks <= BACK_TICKS && far(stood, lamp) === 0,
    `moving again ${ticks} ticks after the fall (target ${BACK_TICKS}), from the lit lamp`);
}

const repeats = (list) => list.filter((kind, i) => i > 0 && kind === list[i - 1]).length;

async function attacks(chrome, base) {
  const page = await open(chrome, base, '?quiet=1');
  await page.point(BESIDE);
  let last = await page.step(2);
  const sweeps = [];
  await page.down('1');
  for (let tries = 0; sweeps.length < 24 && tries < 100; tries += 1) {
    for (const now of await page.each(8)) {
      if (now.sweeps > last.sweeps) sweeps.push(now.kind);
      last = now;
    }
  }
  await page.up('1');
  await page.step(30);
  const flares = [];
  for (let i = 0; i < 6; i += 1) {
    await page.until((now) => now.wait === 0, 400, 10);
    await page.tap('2');
    const [first] = await page.each(1);
    flares.push(first.kind);
    await page.step(40);
  }
  const s = new Set(sweeps);
  const f = new Set(flares);
  report('attacks vary', sweeps.length === 24 && s.size >= 3 && f.size >= 2 && repeats(sweeps) + repeats(flares) === 0
    && sweeps.every((k) => SWEEP_KINDS.includes(k)) && flares.every((k) => FLARE_KINDS.includes(k)),
  `${s.size} movements over ${sweeps.length} sweeps, ${f.size} over ${flares.length} flares, `
    + `${repeats(sweeps) + repeats(flares)} twice in a row`);
}

async function movements(chrome, base) {
  const page = await open(chrome, base, '?quiet=1&seed=1');
  await page.step(30);
  const acts = async (n) => (await page.each(n)).map((t) => t.act);
  const still = await acts(60);
  await page.down('d');
  const run = await acts(60);
  await page.up('d');
  await page.down('a');
  const turn = await acts(60);
  await page.up('a');
  const stop = await acts(60);
  await page.tap('space');
  const dashed = await acts(40);
  const has = (list, act) => list.includes(act);
  report('he stands, runs, stops, turns and dashes', has(still, STANDING) && has(run, STARTING) && has(run, RUNNING)
    && has(turn, TURNING) && has(stop, STOPPING) && has(stop, STANDING) && has(dashed, DASHING),
  `standing ${has(still, STANDING)}, start ${has(run, STARTING)}, run ${has(run, RUNNING)}, `
    + `turn ${has(turn, TURNING)}, stop ${has(stop, STOPPING)}, dash ${has(dashed, DASHING)}`);

  // Times his eyes shut.
  const blinks = (list) => list.filter((t, i) => t.shut && !list[i - 1]?.shut).length;
  const standing = blinks(await page.each(900));
  let running = 0;
  for (let i = 0; i < 10; i += 1) {
    const name = i % 2 ? 'a' : 'd';
    await page.down(name);
    running += blinks((await page.each(90)).filter((t) => t.act === RUNNING));
    await page.up(name);
  }
  report('he blinks standing and running', standing > 0 && running > 0,
    `${standing} blinks in 15 s standing, ${running} while running`);
}

// What a player reads of a find in the backpack: its rank's word, mark and colour.
async function ranks(chrome, base) {
  const page = await open(chrome, base, '?quiet=1&tutorial=0&dress=7,13,17');
  await page.step(5);
  await page.tap('b');
  await page.step(1);
  // A filled slot says its rank's word and shows its mark on its colour.
  const rows = await chrome.run(`[...document.querySelectorAll('#bag .bag-slot.full')]
    .map((r) => ({ name: r.getAttribute('aria-label'), mark: getComputedStyle(r, '::before').content,
      colour: getComputedStyle(r, '::before').backgroundColor }))`);
  const word = (r) => (/Pebble|Shell|Pearl/.exec(r.name) ?? [''])[0];
  const green = (c) => {
    const [r, g, b] = c.match(/\d+/g).map(Number);
    return g > 80 && g > r * 1.2 && g > b * 1.2;
  };
  const distinct = (of) => new Set(rows.map(of)).size;
  report('three ranks told apart', rows.length === 3 && distinct(word) === 3 && !rows.map(word).includes('')
    && distinct((r) => r.mark) === 3 && distinct((r) => r.colour) === 3 && !rows.some((r) => green(r.colour)),
  rows.map((r) => `${word(r)} ${r.mark} ${r.colour}`).join('; '));
}

async function taking(chrome, base) {
  for (const how of ['by key', 'by mouse']) {
    const page = await open(chrome, base, '?take=1');
    await page.step(2);
    await page.down('w');
    const before = await page.step(5);
    if (how === 'by key') await page.tap('e');
    else await page.click(onScreen(before, before.ground[0].x, before.ground[0].y, 0.45));
    const after = await page.step(10);
    await page.up('w');
    report(`a find taken ${how} on the run`, after.worn[0] === before.ground[0].no && far(before, after) > UNIT,
      `find ${before.ground[0].no} ${after.worn[0] === before.ground[0].no ? 'worn' : 'NOT taken'}, `
        + `${metres(far(before, after))} m run while it was taken`);
  }
}

// What the backpack's panel shows: a slot for each of the ten places, then the
// twelve of the backpack. Changes show here at once; the rules hear of them on
// closing.
const rowsShown = (chrome) => chrome.run(`[...document.querySelectorAll('#bag [data-slot]')].map((r) => ({
  kind: !r.classList.contains('full') ? 'empty' : Number(r.dataset.slot) >= 10 ? 'carried' : 'worn',
  name: r.getAttribute('aria-label') }))`);

async function backpack(chrome, base) {
  const page = await open(chrome, base, '?take=1&carried=3&seed=1');
  await page.step(60);
  await page.tap('b');
  let at = await page.step(1);
  const tick = at.tick;
  const count = (rows) => ['worn', 'carried'].map((kind) => rows.filter((r) => r.kind === kind).length);
  const change = async (name) => {
    await page.tap(name);
    await page.step(1);
    return rowsShown(chrome);
  };
  const start = await rowsShown(chrome);
  const bare = await bob(chrome, at);
  const wore = await change('e');
  const dressed = await bob(chrome, await page.at());
  const swapped = await change('e');
  const dropped = await change('x');
  const still = (await page.at()).tick === tick;
  await page.tap('b');
  at = await page.step(10);
  const [w0, c0] = count(start);
  const [w1, c1] = count(wore);
  const [w2, c2] = count(swapped);
  const [w3, c3] = count(dropped);
  const names = (rows) => rows.map((r) => r.name).join();
  report('the backpack opens, wears, swaps, drops and closes',
    start.length > 0 && still && !at.bagOpen && at.tick > tick && w1 === w0 + 1 && c1 === c0 - 1
    && w2 === w1 && c2 === c1 && names(swapped) !== names(wore) && w3 + c3 === w2 + c2 - 1
    && at.worn.filter(Boolean).length === w3 && at.carried.length === c3,
    `worn and carried ${w0},${c0}, then ${w1},${c1} worn one, ${w2},${c2} swapped, ${w3},${c3} dropped; `
      + `the fight stood still while open and on closing has ${at.worn.filter(Boolean).length},${at.carried.length}`);
  report('a find worn from the backpack shows on him', bare !== dressed,
    bare !== dressed ? 'his picture changed' : 'no change');

  const full = await open(chrome, base, '?take=1&carried=12');
  await full.step(5);
  await full.tap('e');
  at = await full.step(10);
  const line = await full.words('line');
  report('a full backpack says so', at.carried.length === 12 && at.ground.length > 0
    && line.includes('Backpack full'), `"${line}", ${at.carried.length} carried`);
}

// A find in each of the five places, and another in its stead: how he looks.
async function looks(chrome, base) {
  const stand = async (dress) => {
    const page = await open(chrome, base, `?quiet=1&tutorial=0&seed=1${dress ? `&dress=${dress}` : ''}`);
    const at = await page.until((now) => now.tick >= 90, 200);
    return bob(chrome, at);
  };
  const bare = await stand('');
  const same = bare === await stand('');
  for (const [place, one, two] of [['sword', 7, 3], ['armor', 10, 13], ['gloves', 15, 16], ['shoes', 9, 1],
    ['charm', 11, 4]]) {
    const [a, b] = [await stand(one), await stand(two)];
    report(`${place} shows on him`, same && a !== bare && b !== bare && a !== b,
      `finds ${one} and ${two} against none: ${[a !== bare, b !== bare, a !== b].map((v) => (v ? 'differ' : 'SAME')).join(', ')}`
        + `${same ? '' : '; the bare picture does not repeat'}`);
  }
}

// What he wears, felt: how far he runs and dashes, how high he hops, how he swings.
async function felt(chrome, base) {
  const measure = async (dress) => {
    const page = await open(chrome, base, `?quiet=1&tutorial=0&seed=1${dress ? `&dress=${dress}` : ''}`);
    await page.step(30);
    await page.down('d');
    const from = await page.step(10);
    const run = await page.each(60);
    await page.up('d');
    const rested = await page.step(60);
    await page.point([WIDTH - 200, HEIGHT / 2]);
    await page.tap('space');
    const flew = await page.each(20);
    await page.step(60);
    let last = await page.at();
    const kinds = [];
    let sweeps = 0;
    await page.down('1');
    for (const now of await page.each(600)) {
      if (now.sweeps > last.sweeps) { sweeps += 1; kinds.push(now.kind); }
      last = now;
    }
    await page.up('1');
    return {
      run: far(from, run.at(-1)), dash: far(rested, flew.at(-1)), sweeps,
      hop: Math.max(...run.map((t) => t.height)), kinds: [...new Set(kinds)].sort((a, b) => a - b).join(' '),
    };
  };
  const none = await measure('');
  const [reed, spring, hide, wasp, twin] = [await measure(9), await measure(5), await measure(10), await measure(17),
    await measure(2)];
  report('shoes change his step and dash', reed.run > none.run && spring.dash > none.dash,
    `run ${metres(none.run)} to ${metres(reed.run)} m a second, dash ${metres(none.dash)} to ${metres(spring.dash)} m`);
  report('armor changes his step', hide.hop !== none.hop,
    `highest hop ${none.hop.toFixed(3)} bare, ${hide.hop.toFixed(3)} in Old Hide`);
  report('gloves change his strikes', wasp.sweeps > none.sweeps, `${none.sweeps} to ${wasp.sweeps} sweeps in 10 s`);
  report('another sword swings its own way', twin.kinds !== none.kinds,
    `movements ${none.kinds} bare, ${twin.kinds} with Twin Cut`);
  const slower = [reed, spring, hide, wasp, twin].filter((m) => m.run < none.run
    || m.dash < none.dash || m.sweeps < none.sweeps).length;
  report('no outfit of these makes him slower', slower === 0, `${slower} of 5 slower`);
}

async function counted(chrome, base, asked) {
  // Leaving the page ends the run; the counts page then reads what was kept.
  await chrome.goto(`${base}counts.html`);
  const stored = JSON.parse(await chrome.run("localStorage.getItem('arpg-blood.counts') ?? '{}'"));
  const names = new Set((stored.recent ?? []).map((e) => e.event));
  const totals = JSON.stringify(stored);
  report('counted on this Mac', totals.includes('tutorial_ended'),
    `the counts page holds tutorial_ended and ${names.size} event(s) among the latest`);
  const out = asked.filter((url) => !url.startsWith(base) && !/^(data|blob|about):/.test(url));
  report('the page asks for nothing from elsewhere', asked.length > 0 && out.length === 0,
    out.join(' | ') || `${asked.length} requests, all to ${base}`);
  report('no error in Chrome', chrome.errors.length === 0, chrome.errors.join(' | ') || 'none');
}

const built = spawnSync('bash', ['tools/build.sh'], { cwd: ROOT, stdio: 'inherit' });
if (built.status !== 0) process.exit(1);
const server = await serve(`${ROOT}build/web`);
const base = address(server);
const chrome = await startChrome({ args: [`--window-size=${WIDTH},${HEIGHT + 200}`] });
try {
  const asked = [];
  chrome.listen((method, params) => {
    if (method === 'Network.requestWillBeSent') asked.push(params.request.url);
    if (method === 'Network.webSocketCreated') asked.push(params.url);
  });
  await chrome.send('Network.enable');
  // The tutorial first: the profile is new.
  for (const item of [tutorial, mouseRun, dash, keyboard, skills, dungeons, find, fall, attacks, movements, ranks,
    taking, backpack, looks, felt]) {
    try {
      await item(chrome, base);
    } catch (error) {
      report(item.name, false, error.message.split('\n')[0]);
    }
  }
  await counted(chrome, base, asked);
} finally {
  await chrome.close();
  server.close();
}

// A check of its own, run as a program: its FAIL lines, and one line for all of
// it.
function own(name, args = [], what = name) {
  const file = `tools/check-${name}.mjs`;
  const run = spawnSync('node', [file, ...args], { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  // Its check lines only: the build it starts with also begins with `ok`.
  const lines = (run.stdout ?? '').split('\n').filter((l) => /^(ok|FAIL) +/.test(l));
  for (const line of lines.filter((l) => l.startsWith('FAIL'))) console.log(`     ${line}`);
  // A check that stopped before its lines says why only there.
  if (run.status !== 0) {
    for (const line of (run.stderr ?? '').trimEnd().split('\n').slice(-12)) console.log(`     ${line}`);
  }
  report(`${what} (${[file, ...args].join(' ')})`, run.status === 0,
    `${lines.filter((l) => l.startsWith('ok')).length} ok, ${lines.filter((l) => l.startsWith('FAIL')).length} failed`);
}

// Walls never cover him: their own check, which also looks at bugs and finds.
own('walls');
// What he wears looks worn: outline and ink, every outfit in every pose.
own('gear', ['looks'], 'clothes that look worn');
// The loose parts follow him, where that was built.
if (existsSync(`${ROOT}src/web/sway.blood`)) own('gear', ['trail'], 'clothes that move after him');
else console.log('--   clothes that move after him: not built');

process.exitCode = failed === 0 ? 0 : 1;
