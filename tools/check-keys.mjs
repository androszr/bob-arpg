// The keyboard and the first-run words, in a hidden Chrome with real key and
// mouse events. Builds first, serves build/web on 127.0.0.1 and starts Chrome
// with a throwaway profile inside build/.
//
//   node tools/check-keys.mjs keys      W, A, S, D, pairs, letting go, another
//                                       layout, a wall
//   node tools/check-keys.mjs turns     keys against the mouse, focus, the
//                                       hidden tab and shortcuts
//   node tools/check-keys.mjs strikes   1, 2 and the dash
//   node tools/check-keys.mjs tutorial  the four lines of a first run
//   node tools/check-keys.mjs events    what is counted, nothing sent
//   node tools/check-keys.mjs record    a keyboard run of dungeon 1, the same in
//                                       the native program and the browser file
//
// Losing focus and hiding the tab are told to the page as the browser's own
// events, which a hidden Chrome does not raise by itself. Exit 0 or 1.
import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { startChrome, unlessGone } from './chrome.mjs';
import { address, serve } from './serve.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const OUT = `${ROOT}build/keys-check`;
const UNIT = 1024;
const ARENA = 40 * UNIT;
const HERO_RADIUS = 430;
const YAW = 0.7;
const WIDTH = 1280;
const HEIGHT = 800;
// Exactly one tick a picture (src/web/clock.blood).
const TICK = 1000 / 60;

const wait = (ms) => new Promise((done) => setTimeout(done, ms));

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
  return {
    enemies, tick: a[1], x: a[2], y: a[3], goalX: a[6], goalY: a[7], running: a[8] === 1,
    dashing: a[9] === 1, dashLeft: a[10], matrix: a.slice(12, 28), low: a[28], high: a[29],
    width: a[30], height: a[31], life: a[35], sweeps: a[37], flares: a[38],
  };
}

// Where a point of the world (metres, x, up, z) is on the canvas.
function project(at, x, up, z) {
  const m = at.matrix;
  const part = (row) => m[row] * x + m[row + 4] * up + m[row + 8] * z + m[row + 12];
  return [(part(0) / part(3) + 1) / 2 * at.width, (1 - part(1) / part(3)) / 2 * at.height];
}
const metres = (units) => (units - ARENA / 2) / UNIT;
// A spot of the ground (rules' units) on the canvas.
const onScreen = (at, x, y) => project(at, metres(x), 0, metres(y));

const KEYS = {
  w: ['KeyW', 'w', 87], a: ['KeyA', 'a', 65], s: ['KeyS', 's', 83], d: ['KeyD', 'd', 68],
  one: ['Digit1', '1', 49], two: ['Digit2', '2', 50], h: ['KeyH', 'h', 72], space: ['Space', ' ', 32],
  meta: ['MetaLeft', 'Meta', 91], control: ['ControlLeft', 'Control', 17], alt: ['AltLeft', 'Alt', 18],
};
// DevTools' bits for the keys held with another.
const MODIFIERS = { alt: 1, control: 2, meta: 4 };

async function key(chrome, type, name, modifiers = 0, text = null) {
  const [code, letter, number] = KEYS[name];
  await chrome.send('Input.dispatchKeyEvent', {
    type, code, key: text ?? letter, windowsVirtualKeyCode: number, modifiers,
  });
}
const down = async (chrome, ...names) => { for (const name of names) await key(chrome, 'rawKeyDown', name); };
const up = async (chrome, ...names) => { for (const name of names) await key(chrome, 'keyUp', name); };
const tap = async (chrome, name) => { await down(chrome, name); await up(chrome, name); };

const mouse = (chrome, type, [x, y]) => chrome.send('Input.dispatchMouseEvent', {
  type, x, y, button: type === 'mouseMoved' ? 'none' : 'left', buttons: type === 'mousePressed' ? 1 : 0,
  clickCount: 1,
});
async function click(chrome, spot) {
  await mouse(chrome, 'mouseMoved', spot);
  await mouse(chrome, 'mousePressed', spot);
  await mouse(chrome, 'mouseReleased', spot);
}

async function open(chrome, base, query) {
  await chrome.goto(`${base}${query}`);
  await unlessGone(chrome.run('window.ready'), chrome.gone);
}

// Opens a page and draws it from here, a tick at a time or `n`.
async function stopped(chrome, base, query, width = WIDTH, height = HEIGHT) {
  await open(chrome, base, query);
  await chrome.run(`(window.game.stop(), window.game.setSize(${width}, ${height}), window.clockMs = 0, window.game.draw(0))`);
  return async (n = 1) => decode(await chrome.run(`(() => {
    for (let i = 0; i < ${n}; i += 1) { window.clockMs += ${TICK}; window.game.draw(window.clockMs); }
    return window.game.state();
  })()`));
}

async function withChrome(work) {
  const chrome = await startChrome({ args: [`--window-size=${WIDTH},${HEIGHT + 200}`] });
  try {
    await work(chrome);
    report('errors', chrome.errors.length === 0, chrome.errors.join(' | ') || 'none');
  } finally {
    await chrome.close();
  }
}

async function picture(chrome, name) {
  mkdirSync(OUT, { recursive: true });
  const shot = await chrome.send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(`${OUT}/${name}.png`, Buffer.from(shot.data, 'base64'));
  console.log(`picture ${OUT}/${name}.png`);
}

// The way from `from` to `to` on the ground, in degrees: 0 is right on the
// screen and 90 up, by the camera's turn.
function angle(from, to) {
  const [dx, dy] = [to.x - from.x, to.y - from.y];
  const right = dx * Math.cos(YAW) - dy * Math.sin(YAW);
  const ahead = -dx * Math.sin(YAW) - dy * Math.cos(YAW);
  return Math.atan2(ahead, right) * 180 / Math.PI;
}
const distance = (from, to) => Math.hypot(to.x - from.x, to.y - from.y);
const off = (a, b) => Math.abs(((a - b + 540) % 360) - 180);
const said = (from, to, ticks) => `${angle(from, to).toFixed(1)} degrees, ${(distance(from, to) / ticks).toFixed(1)} a tick`;

// Draws `ticks` and answers where he was before and after.
async function span(draw, ticks) {
  const from = await draw(0);
  const to = await draw(ticks);
  return { from, to, ticks: to.tick - from.tick };
}

// The quiet arena, with the keys `names` held for 30 ticks.
async function held(chrome, base, names, text = null) {
  const draw = await stopped(chrome, base, '?quiet=1');
  for (const name of names) await key(chrome, 'rawKeyDown', name, 0, text);
  return { draw, ...await span(draw, 30) };
}

async function keys(base) {
  await withChrome(async (chrome) => {
    const ways = [['W', ['w'], 90], ['A', ['a'], 180], ['S', ['s'], -90], ['D', ['d'], 0],
      ['W+D', ['w', 'd'], 45], ['W+A', ['w', 'a'], 135], ['S+D', ['s', 'd'], -45], ['S+A', ['s', 'a'], -135]];
    for (const [name, names, way] of ways) {
      const { from, to, ticks } = await held(chrome, base, names);
      const speed = distance(from, to) / ticks;
      report(name, off(angle(from, to), way) <= 2 && speed >= 150 && speed <= 154, said(from, to, ticks));
    }
    const none = await held(chrome, base, ['w', 's']);
    report('W+S', distance(none.from, none.to) === 0, `${distance(none.from, none.to)} units`);
    const three = await held(chrome, base, ['w', 'a', 'd']);
    report('W+A+D goes as W', off(angle(three.from, three.to), 90) <= 2, said(three.from, three.to, three.ticks));

    const going = await held(chrome, base, ['w']);
    await up(chrome, 'w');
    const first = await going.draw(1);
    const later = await going.draw(30);
    report('letting go', distance(first, later) === 0,
      `${distance(first, later)} units from the second tick on`);

    const french = await held(chrome, base, ['w'], 'z');
    report('a French layout: the key KeyW with the letter z goes up', off(angle(french.from, french.to), 90) <= 2,
      said(french.from, french.to, french.ticks));

    // Push into dungeon 1 until a wall stops one of the two ways of the floor:
    // that coordinate then stands exactly his radius off a tile's edge.
    let found = null;
    for (const name of ['w', 'a', 's', 'd']) {
      const draw = await stopped(chrome, base, '?dungeon=1&seed=1');
      await down(chrome, name);
      let before = await draw(1);
      for (let i = 0; i < 300 && !found; i += 1) {
        const now = await draw(1);
        const moved = distance(before, now);
        const stuckX = now.x === before.x && now.y !== before.y;
        const stuckY = now.y === before.y && now.x !== before.x;
        const held2 = stuckX ? now.x : now.y;
        const off1 = held2 % UNIT;
        if ((stuckX || stuckY) && moved > 0 && moved < 150
          && (Math.abs(off1 - HERO_RADIUS) <= 2 || Math.abs(off1 - (UNIT - HERO_RADIUS)) <= 2)) {
          found = { name, moved, off1, axis: stuckX ? 'x' : 'y' };
        }
        before = now;
      }
      await up(chrome, name);
      if (found) break;
    }
    report('into a wall of dungeon 1 he stays out of it and slides', found !== null,
      found ? `${found.name.toUpperCase()}: ${found.axis} held ${found.off1} past a tile edge, sliding ${found.moved.toFixed(1)} a tick` : 'no wall met');
  });
}

// Keys held, then something that lets go of them: the units moved after it.
async function letGo(chrome, base, how) {
  const draw = await stopped(chrome, base, '?quiet=1');
  await down(chrome, 'w');
  await draw(10);
  await how();
  const first = await draw(2);
  const later = await draw(30);
  return distance(first, later);
}

async function turns(base) {
  await withChrome(async (chrome) => {
    let draw = await stopped(chrome, base, '?quiet=1');
    await down(chrome, 'w');
    let at = await draw(10);
    const spot = [at.x + 4000, at.y + 1000];
    await click(chrome, onScreen(at, ...spot));
    let after = await span(draw, 10);
    const toward = angle(after.from, { x: after.to.goalX, y: after.to.goalY });
    report('a click while W is held takes over',
      after.to.running && off(angle(after.from, after.to), toward) <= 2 && off(toward, 90) > 20,
      said(after.from, after.to, after.ticks));

    draw = await stopped(chrome, base, '?quiet=1');
    at = await draw(1);
    const right = onScreen(at, at.x + 4000, at.y - 3000);
    await mouse(chrome, 'mouseMoved', right);
    await mouse(chrome, 'mousePressed', right);
    await draw(10);
    await down(chrome, 'w');
    await draw(2);
    after = await span(draw, 10);
    report('W while the left button is held takes over', off(angle(after.from, after.to), 90) <= 2,
      said(after.from, after.to, after.ticks));
    await up(chrome, 'w');
    await draw(2);
    after = await span(draw, 20);
    report('and letting go of W leaves him standing', distance(after.from, after.to) === 0,
      `${distance(after.from, after.to)} units, the button still down`);
    await mouse(chrome, 'mouseReleased', right);

    draw = await stopped(chrome, base, '?quiet=1');
    at = await draw(1);
    const target = [at.x + 2500, at.y + 500];
    await click(chrome, onScreen(at, ...target));
    const ran = await draw(60);
    const arrived = !ran.running && distance(ran, { x: target[0], y: target[1] }) < 100;
    const there = onScreen(ran, ran.x - 3000, ran.y);
    await mouse(chrome, 'mouseMoved', there);
    await mouse(chrome, 'mousePressed', there);
    const holding = await span(draw, 60);
    await mouse(chrome, 'mouseReleased', there);
    await draw(120);
    const still = await span(draw, 20);
    report('the mouse alone runs, holds and stops as before',
      arrived && distance(holding.from, holding.to) > 6000 && distance(still.from, still.to) === 0,
      `click: ${arrived ? 'arrived' : 'did not arrive'}; held: ${distance(holding.from, holding.to).toFixed(0)} units; after: ${distance(still.from, still.to)}`);

    const losses = [
      ['the window loses focus', () => chrome.run("(window.dispatchEvent(new Event('blur')), true)")],
      ['the tab is hidden', () => chrome.run(`(() => {
        Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
        document.dispatchEvent(new Event('visibilitychange'));
        delete document.visibilityState;
        return true;
      })()`)],
      ['Command goes down', () => key(chrome, 'rawKeyDown', 'meta', MODIFIERS.meta)],
      ['Control goes down', () => key(chrome, 'rawKeyDown', 'control', MODIFIERS.control)],
      ['Option goes down', () => key(chrome, 'rawKeyDown', 'alt', MODIFIERS.alt)],
    ];
    for (const [name, how] of losses) {
      const moved = await letGo(chrome, base, how);
      report(`W held, then ${name}`, moved === 0, `${moved} units afterwards`);
    }

    for (const [name, bits] of Object.entries(MODIFIERS)) {
      draw = await stopped(chrome, base, '?quiet=1');
      const before = await draw(1);
      for (const pressed of ['w', 'one', 'two', 'space']) {
        await key(chrome, 'rawKeyDown', pressed, bits);
        await draw(5);
        await key(chrome, 'keyUp', pressed, bits);
      }
      const end = await draw(30);
      report(`W, 1, 2 and Space with ${name} do nothing`,
        distance(before, end) === 0 && end.sweeps === 0 && end.flares === 0,
        `${distance(before, end)} units, ${end.sweeps} sweeps, ${end.flares} flares`);
    }
  });
}

// Space, with the ticks of the dash followed: how far and which way it took him.
async function dash(chrome, draw, letGoAtOnce = []) {
  const from = await draw(0);
  await down(chrome, 'space');
  await up(chrome, 'space', ...letGoAtOnce);
  let to = from;
  let started = false;
  for (let i = 0; i < 30; i += 1) {
    to = await draw(1);
    started ||= to.dashLeft > 0;
    if (started && to.dashLeft === 0) break;
  }
  return { from, to };
}

async function strikes(base) {
  await withChrome(async (chrome) => {
    let draw = await stopped(chrome, base, '?quiet=1');
    let from = await draw(1);
    await tap(chrome, 'one');
    let to = await draw(60);
    report('1 tapped', to.sweeps === 1 && distance(from, to) === 0,
      `${to.sweeps} sweep, ${distance(from, to)} units`);

    draw = await stopped(chrome, base, '?quiet=1');
    from = await draw(1);
    await down(chrome, 'one');
    to = await draw(240);
    await up(chrome, 'one');
    report('1 held', Math.abs(to.sweeps / 4 - 4) <= 1 && distance(from, to) === 0,
      `${(to.sweeps / 4).toFixed(2)} sweeps a second, ${distance(from, to)} units`);

    draw = await stopped(chrome, base, '?quiet=1');
    from = await draw(1);
    await down(chrome, 'w', 'one');
    to = await draw(60);
    await up(chrome, 'w', 'one');
    const speed = distance(from, to) / (to.tick - from.tick);
    report('W with 1', Math.abs(to.sweeps - 4) <= 1 && speed >= 95 && speed <= 110,
      `${to.sweeps} sweeps in a second at ${speed.toFixed(1)} a tick`);

    draw = await stopped(chrome, base, '?quiet=1');
    await tap(chrome, 'two');
    to = await draw(60);
    report('2 tapped', to.flares === 1, `${to.flares} flare`);

    draw = await stopped(chrome, base, '?quiet=1');
    await down(chrome, 'w');
    from = await draw(5);
    await tap(chrome, 'two');
    to = await draw(30);
    await up(chrome, 'w');
    report('2 with W', to.flares === 1 && distance(from, to) > 2000 && off(angle(from, to), 90) <= 2,
      `${to.flares} flare, ${said(from, to, to.tick - from.tick)}`);

    // The pointer lies to the lower right; then it has never been seen.
    for (const pointer of [true, false]) {
      const seen = pointer ? 'pointer elsewhere' : 'pointer never seen';
      const ways = [['W', ['w'], 90], ['A', ['a'], 180], ['S', ['s'], -90], ['D', ['d'], 0],
        ['W+D', ['w', 'd'], 45]];
      for (const [name, names, way] of ways) {
        for (const atOnce of name === 'W' ? [false, true] : [false]) {
          // A new page each time: it has seen no pointer unless one moves.
          draw = await stopped(chrome, base, '?quiet=1');
          if (pointer) await mouse(chrome, 'mouseMoved', [WIDTH - 60, HEIGHT - 60]);
          await draw(1);
          await down(chrome, ...names);
          if (!atOnce) await draw(3);
          const went = await dash(chrome, draw, atOnce ? names : []);
          if (!atOnce) await up(chrome, ...names);
          const far = distance(went.from, went.to);
          // Let go at once, the key counts for the dash's first tick only.
          report(`Space with ${name}${atOnce ? ', let go at once' : ''}, ${seen}`,
            Math.abs(far - 7480) <= 154 && off(angle(went.from, went.to), way) <= 2,
            `${far.toFixed(0)} units at ${angle(went.from, went.to).toFixed(1)} degrees`);
        }
      }
      draw = await stopped(chrome, base, '?quiet=1');
      let at = await draw(1);
      let way = 90 - 180;
      if (pointer) {
        const spot = [at.x + 5000, at.y];
        await mouse(chrome, 'mouseMoved', onScreen(at, ...spot));
        way = angle(at, { x: spot[0], y: spot[1] });
      } else {
        // The way he faces at the start.
        way = angle(at, { x: at.x, y: at.y + 1000 });
      }
      const went = await dash(chrome, draw);
      report(`Space alone, ${seen}`,
        Math.abs(distance(went.from, went.to) - 7480) <= 154 && off(angle(went.from, went.to), way) <= 2,
        `${distance(went.from, went.to).toFixed(0)} units at ${angle(went.from, went.to).toFixed(1)} degrees, asked ${way.toFixed(1)}`);
      if (!pointer) {
        draw = await stopped(chrome, base, '?quiet=1');
        await tap(chrome, 'one');
        await draw(60);
        await tap(chrome, 'two');
        at = await draw(60);
        report('1 and 2, pointer never seen', at.sweeps === 1 && at.flares === 1,
          `${at.sweeps} sweeps, ${at.flares} flare`);
      }
    }
  });
}

const LINES = [
  'Move: W A S D, or click the ground\nH: skip',
  'Attack toward the pointer: 1, or click a bug\nH: skip',
  'Flare, all round you: 2, or right click\nH: skip',
  'Dash: Space\nH: skip',
];
const shownLine = (chrome) => chrome.run(
  "document.getElementById('lesson').hidden ? '' : document.getElementById('lesson').textContent");
const forget = (chrome, base) => open(chrome, base, 'counts.html').catch(() => {})
  .then(() => chrome.run('(localStorage.clear(), true)'));

// Waits for `ticks`, drawing, until the line shown is `want`.
async function until(chrome, draw, want, ticks = 90) {
  for (let i = 0; i < ticks; i += 1) {
    if (await shownLine(chrome) === want) return i;
    await draw(1);
  }
  return null;
}

const FIRST_DUNGEON = '?dungeon=1&seed=1';

async function walkAll(chrome, draw) {
  const results = [];
  const steps = [
    ['line 1: W', LINES[0], () => down(chrome, 'w'), () => up(chrome, 'w')],
    ['line 2: 1', LINES[1], () => tap(chrome, 'one'), async () => {}],
    ['line 3: 2', LINES[2], () => tap(chrome, 'two'), async () => {}],
    ['line 4: Space', LINES[3], () => tap(chrome, 'space'), async () => {}],
  ];
  for (const [name, line, act, after] of steps) {
    const came = await until(chrome, draw, line);
    await act();
    let gone = null;
    for (let i = 1; i <= 120 && gone === null; i += 1) {
      await draw(1);
      if (await shownLine(chrome) !== line) gone = i;
    }
    await after();
    results.push({ name, came, gone });
  }
  return results;
}

async function tutorial(base) {
  await withChrome(async (chrome) => {
    await forget(chrome, base);
    let draw = await stopped(chrome, base, FIRST_DUNGEON);
    await draw(2);
    await picture(chrome, 'tutorial');
    const results = await walkAll(chrome, draw);
    for (const { name, came, gone } of results) {
      // The first line also needs 1.5 m of running, about 10 ticks.
      report(`(success criterion) ${name}`, came !== null && gone !== null && gone <= 30,
        came === null ? 'the line did not show' : `shown, gone ${gone === null ? 'never' : `${(gone * TICK / 1000).toFixed(2)} s after the press`}`);
    }
    await draw(60);
    report('after the fourth no line shows', await shownLine(chrome) === '', JSON.stringify(await shownLine(chrome)));

    draw = await stopped(chrome, base, FIRST_DUNGEON);
    await draw(30);
    report('opened again no line shows', await shownLine(chrome) === '', JSON.stringify(await shownLine(chrome)));
    await tap(chrome, 'h');
    await draw(2);
    report('H brings the first line back', await shownLine(chrome) === LINES[0], JSON.stringify(await shownLine(chrome)));

    await forget(chrome, base);
    await open(chrome, base, FIRST_DUNGEON);
    await wait(300);
    const before = decode(await chrome.run('window.game.state()'));
    await wait(2000);
    const after = decode(await chrome.run('window.game.state()'));
    const ticks = after.tick - before.tick;
    report('the ticks run on while a line stands', await shownLine(chrome) === LINES[0] && Math.abs(ticks - 120) <= 12,
      `${ticks} ticks in 2 s`);

    await forget(chrome, base);
    draw = await stopped(chrome, base, FIRST_DUNGEON);
    const start = await draw(1);
    await draw(1200);
    for (const name of ['w', 's', 'a', 'd']) {
      await down(chrome, name);
      await draw(8);
      await up(chrome, name);
    }
    await tap(chrome, 'one');
    await draw(30);
    await tap(chrome, 'two');
    const end = await draw(60);
    const moved = end.enemies.filter((e) => {
      const was = start.enemies.find((o) => o.id === e.id);
      return !was || was.x !== e.x || was.y !== e.y;
    }).length;
    report('1,200 ticks standing, then moving, 1 and 2 at the start', end.life === 100 && moved === 0,
      `life ${end.life}, ${moved} enemies moved`);

    await forget(chrome, base);
    draw = await stopped(chrome, base, FIRST_DUNGEON);
    await draw(2);
    await tap(chrome, 'h');
    await draw(2);
    report('H skips', await shownLine(chrome) === '', JSON.stringify(await shownLine(chrome)));
    draw = await stopped(chrome, base, FIRST_DUNGEON);
    await draw(30);
    report('a third opening shows none', await shownLine(chrome) === '', JSON.stringify(await shownLine(chrome)));

    await forget(chrome, base);
    draw = await stopped(chrome, base, '?arena=1');
    await draw(30);
    report('no line in the arena', await shownLine(chrome) === '', JSON.stringify(await shownLine(chrome)));

    await forget(chrome, base);
    const script = await chrome.send('Page.addScriptToEvaluateOnNewDocument', {
      source: "Storage.prototype.getItem = Storage.prototype.setItem = () => { throw new Error('refused'); };",
    });
    const errors = chrome.errors.length;
    draw = await stopped(chrome, base, FIRST_DUNGEON);
    await draw(10);
    report('storage that refuses gives the words and no error',
      await shownLine(chrome) === LINES[0] && chrome.errors.length === errors,
      `${JSON.stringify(await shownLine(chrome))}, ${chrome.errors.length - errors} errors`);
    await chrome.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: script.identifier });

    for (const [width, height] of [[1280, 800], [1600, 1000]]) {
      await chrome.send('Emulation.setDeviceMetricsOverride', {
        width, height, deviceScaleFactor: 1, mobile: false,
      });
      await forget(chrome, base);
      draw = await stopped(chrome, base, FIRST_DUNGEON, width, height);
      // Each line in turn, so that the longest is measured too.
      for (let i = 0; i < LINES.length; i += 1) {
        await until(chrome, draw, LINES[i]);
        const at = await draw(1);
        const box = await chrome.run(`(() => {
          const el = document.getElementById('lesson');
          const { left, top, right, bottom } = el.getBoundingClientRect();
          const style = getComputedStyle(el);
          return { left, top, right, bottom, ink: style.color, plate: style.backgroundColor };
        })()`);
        // Bob's box, 1.2 m wide and 1.7 m high; the squares of life, the tide
        // and the flare (src/web/foes.blood, hud).
        const corners = [[-0.6, 0], [0.6, 0], [-0.6, 1.7], [0.6, 1.7]]
          .map(([dx, h]) => project(at, metres(at.x) + dx * Math.cos(YAW), h, metres(at.y) - dx * Math.sin(YAW)));
        const bob = {
          left: Math.min(...corners.map((c) => c[0])), right: Math.max(...corners.map((c) => c[0])),
          top: Math.min(...corners.map((c) => c[1])), bottom: Math.max(...corners.map((c) => c[1])),
        };
        const squares = { left: 12, right: 24 + 16 * 19 + 8, top: height - 90, bottom: height - 16 };
        const meets = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
        const light = (colour) => {
          const [r, g, b] = colour.match(/[\d.]+/g).slice(0, 3).map(Number).map((v) => {
            const c = v / 255;
            return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
          });
          return 0.2126 * r + 0.7152 * g + 0.0722 * b;
        };
        const contrast = (light(box.ink) + 0.05) / (light(box.plate) + 0.05);
        const inside = box.left >= 0 && box.top >= 0 && box.right <= width && box.bottom <= height;
        report(`line ${i + 1} at ${width} by ${height}`,
          inside && !meets(box, bob) && !meets(box, squares) && contrast >= 7,
          `words ${box.left.toFixed(0)},${box.top.toFixed(0)} to ${box.right.toFixed(0)},${box.bottom.toFixed(0)}; Bob ${bob.left.toFixed(0)},${bob.top.toFixed(0)} to ${bob.right.toFixed(0)},${bob.bottom.toFixed(0)}; contrast ${contrast.toFixed(1)} to 1`);
        if (i === 0) await picture(chrome, `tutorial-${width}`);
        if (i === 0) { await down(chrome, 'w'); await draw(20); await up(chrome, 'w'); }
        else await tap(chrome, ['one', 'two', 'space'][i - 1]);
        await draw(2);
      }
    }
  });
}

async function events(base) {
  await withChrome(async (chrome) => {
    const asked = [];
    chrome.listen((method, params) => {
      if (method === 'Network.requestWillBeSent') asked.push(params.request.url);
      if (method === 'Network.webSocketCreated') asked.push(params.url);
    });
    await chrome.send('Network.enable');
    // Leaving the page ends the run; the counts page then reads what was kept.
    const counted = async (name) => {
      await open(chrome, base, 'counts.html').catch(() => {});
      const stored = JSON.parse(await chrome.run("localStorage.getItem('arpg-blood.counts') ?? '{}'"));
      return (stored.recent ?? []).filter((e) => e.event === name).map((e) => e.props);
    };

    await forget(chrome, base);
    let draw = await stopped(chrome, base, FIRST_DUNGEON);
    await walkAll(chrome, draw);
    await draw(5);
    let got = await counted('tutorial_ended');
    report('tutorial_ended, finished',
      got.length === 1 && got[0].ending === 'finished' && got[0].lines_done === 4 && got[0].started_by === 'first_run'
      && got[0].run_ms > 0, JSON.stringify(got));
    let runs = await counted('run_ended');
    let run = runs.at(-1) ?? {};
    report('run_ended after keys alone', run.key_move_ms > 0 && run.mouse_move_ms === 0,
      `key_move_ms ${run.key_move_ms}, mouse_move_ms ${run.mouse_move_ms}`);

    await forget(chrome, base);
    draw = await stopped(chrome, base, FIRST_DUNGEON);
    await draw(2);
    await tap(chrome, 'h');
    await draw(5);
    got = await counted('tutorial_ended');
    report('tutorial_ended, skipped',
      got.length === 1 && got[0].ending === 'skipped' && got[0].lines_done === 0, JSON.stringify(got));

    await forget(chrome, base);
    draw = await stopped(chrome, base, FIRST_DUNGEON);
    const at = await draw(1);
    await click(chrome, onScreen(at, at.x + 2000, at.y));
    await draw(60);
    runs = await counted('run_ended');
    run = runs.at(-1) ?? {};
    report('run_ended after the mouse alone', run.mouse_move_ms > 0 && run.key_move_ms === 0,
      `key_move_ms ${run.key_move_ms}, mouse_move_ms ${run.mouse_move_ms}`);

    const out = asked.filter((url) => !url.startsWith(base) && !url.startsWith('data:'));
    report('nothing is sent out', asked.length > 0 && out.length === 0, out.join(' | ') || `${asked.length} requests, all to ${base}`);
  });
}

async function record(base) {
  await withChrome(async (chrome) => {
    const draw = await stopped(chrome, base, '?dungeon=1&seed=1&tutorial=0');
    let at = await draw(1);
    const run = async (ticks, names, during = []) => {
      await down(chrome, ...names);
      for (const name of during) await tap(chrome, name);
      at = await draw(ticks);
      await up(chrome, ...names);
      at = await draw(2);
    };
    await run(60, ['w']);
    await run(60, ['a']);
    await run(60, ['s']);
    await run(60, ['d']);
    await run(50, ['w', 'd']);
    await run(120, ['s', 'one']);
    await run(60, [], ['two']);
    await run(40, ['a'], ['space']);
    await mouse(chrome, 'mouseMoved', onScreen(at, at.x + 4000, at.y));
    await run(40, [], ['space']);
    await click(chrome, onScreen(at, at.x - 3000, at.y + 1000));
    at = await draw(90);
    await run(60, ['w', 'a'], ['two']);
    await run(60, ['s', 'd']);
    await run(120, [], ['one']);
    await run(60, ['d'], ['one']);

    const text = await chrome.run('window.game.record()');
    const made = JSON.parse(text);
    mkdirSync(OUT, { recursive: true });
    writeFileSync(`${OUT}/move-keys.json`, text);
    const pushed = made.inputs.filter((i) => i.gx !== undefined).length;
    const last = made.expect.at(-1);
    const live = (BigInt(at.high) * 4294967296n + BigInt(at.low)).toString(16).padStart(16, '0');
    report('the run', made.ticks >= 900 && pushed >= 8 && last.tick === at.tick && last.fingerprint === live,
      `${made.ticks} ticks, ${pushed} inputs with a push, ${OUT}/move-keys.json`);

    const bash = (command) => spawnSync('bash', ['-c', command], { cwd: ROOT, encoding: 'utf8' });
    const built = bash('source tools/env.sh; mkdir -p build/native; "$BLOOD" build replay.main -o build/native/replay');
    if (built.status !== 0) throw new Error(built.stderr);
    for (const [name, native] of [['the native program', '--native build/native/replay '], ['the browser file', '']]) {
      const got = bash(`node tools/parity.mjs ${native}--crowd build/keys-check`);
      const line = got.stdout.split('\n').find((l) => l.includes('move-keys.json')) ?? got.stderr;
      report(`${name} gives the live run's answers`, got.status === 0 && line.startsWith('same'), line);
    }
  });
}

const CASES = {
  keys, turns, strikes, tutorial, events, record,
};
const asked = process.argv[2];
if (!Object.hasOwn(CASES, asked ?? '')) {
  console.error('use: node tools/check-keys.mjs keys|turns|strikes|tutorial|events|record');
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
