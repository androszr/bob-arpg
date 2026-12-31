// How Bob moves and stands (docs/look.md, "Movement of Bob"), in Chrome with no
// visible window. Builds first, serves build/web on 127.0.0.1 and starts Chrome
// with a throwaway profile inside build/. Everything is asked for with real
// pointer and key events.
//
//   node tools/check-steps.mjs feet     eight ways with keys and with the held
//                                       button, sweeping, with find 9, along an
//                                       edge and a post: in every contact the
//                                       feet stay on one spot
//   node tools/check-steps.mjs quick    the picture right after each press shows
//                                       the answer
//   node tools/check-steps.mjs flow     strips of every movement and change, and
//                                       no jump from one picture to the next
//   node tools/check-steps.mjs stand    a minute of standing, and one with less
//                                       motion asked for
//   node tools/check-steps.mjs replay   a run played back does the same in every
//                                       tick
//   node tools/check-steps.mjs wall     every movement beside a wall of dungeon 1
//                                       and in a crowd
//   node tools/check-steps.mjs blink    how often and how long he blinks, his
//                                       eyes open and shut in each movement,
//                                       and shut while he is down
//   node tools/check-steps.mjs edge     his green outline goes all the way round
//                                       him standing and eight ways, bare and
//                                       dressed, and shows through bugs and a
//                                       wall
//
// Pictures go to build/steps-check/. Exit 0 or 1.
import { fileURLToPath } from 'node:url';
import {
  ADDED, ARENA, BESIDE, CHANGED, HEIGHT, UNIT, WIDTH, added, crop, differ, green, join, key, mouse, onScreen,
  open, point, report, runCase, saver, shot,
} from './bob-page.mjs';

const OUT = fileURLToPath(new URL('../build/steps-check', import.meta.url));
const save = saver(OUT);
const ACTS = ['Standing', 'Touch', 'Start', 'Run', 'Stop', 'Turn', 'Dash', 'Landing'];
const [STANDING, TOUCH, STARTING, RUNNING, STOPPING, TURNING, DASHING, LANDING] = ACTS.keys();
// While he does one of these his feet are planted at each landing.
const HOPPING = [STARTING, RUNNING, TURNING, LANDING];
const WAYS = [['w'], ['w', 'd'], ['d'], ['s', 'd'], ['s'], ['s', 'a'], ['a'], ['w', 'a']];
// src/rules/content.blood, arena_posts(): the post above where he starts.
const POST = [20480, 7168];
const CENTRE = [WIDTH / 2, HEIGHT / 2];
const DEGREES = 180 / Math.PI;
const isBack = (at) => at.turn > 2.5;
const turnOf = (at) => (isBack(at) ? at.turn - 4 : at.turn);

const keys = async (page, names, down) => {
  for (const name of names) await key(page, name, down);
};
const spotAt = (k, far = 300) => [CENTRE[0] + far * Math.cos(k * Math.PI / 4),
  CENTRE[1] + far * 0.8 * Math.sin(k * Math.PI / 4)];

// --- the feet ------------------------------------------------------------

// Where the lowest green of him is near a spot of the picture, against the spot.
async function lowestFoot(page, data, [sx, sy]) {
  return page.chrome.run(`(async (text, sx, sy) => {
    const image = await createImageBitmap(new Blob([Uint8Array.from(atob(text), (c) => c.charCodeAt(0))],
      { type: 'image/png' }));
    const canvas = new OffscreenCanvas(image.width, image.height);
    const paint = canvas.getContext('2d');
    paint.drawImage(image, 0, 0);
    const [left, top] = [Math.round(sx) - 60, Math.round(sy) - 16];
    const got = paint.getImageData(left, top, 120, 30);
    const green = [];
    for (let y = 0; y < got.height; y += 1) {
      for (let x = 0; x < got.width; x += 1) {
        const i = 4 * (y * got.width + x);
        const [r, g, b] = [got.data[i], got.data[i + 1], got.data[i + 2]];
        if (g > 80 && g > r * 1.6 && g > b * 1.3) green.push([x + left, y + top]);
      }
    }
    if (!green.length) return null;
    const low = Math.max(...green.map((p) => p[1]));
    const row = green.filter((p) => p[1] >= low - 3);
    return [row.reduce((s, p) => s + p[0], 0) / row.length - sx, low - sy];
  })(${JSON.stringify(data)}, ${sx}, ${sy})`);
}

const widest = (list) => Math.max(0, ...list.flatMap((a) => list.map((b) => Math.hypot(a[0] - b[0], a[1] - b[1]))));

// Draws `n` pictures and measures each contact of the feet: by the read-out and,
// after the first `settle` pictures, in the picture itself.
async function contacts(page, n, { settle = 25, from = 0, seen = true } = {}) {
  const found = [];
  let now = null;
  for (let i = 0; i < n; i += 1) {
    const [at] = await page.step(1);
    if (!at.feetDown || !HOPPING.includes(at.act) || i < from) {
      now = null;
      continue;
    }
    if (!now) {
      now = { spots: [], seen: [] };
      found.push(now);
    }
    now.spots.push([at.feetX, at.feetZ]);
    if (seen && i >= settle) {
      const where = onScreen(at, at.feetX * UNIT + ARENA / 2, at.feetZ * UNIT + ARENA / 2);
      const foot = await lowestFoot(page, await shot(page), where);
      if (foot) now.seen.push(foot);
    }
  }
  return found;
}

function measured(name, found, { least = 3, pixels = 6 } = {}) {
  const long = found.filter((c) => c.spots.length >= 2);
  const slid = Math.max(0, ...long.map((c) => widest(c.spots)));
  const drawn = Math.max(0, ...long.map((c) => widest(c.seen)));
  const pictured = long.filter((c) => c.seen.length >= 2).length;
  const ok = long.length >= least && slid <= 0.01 && (pixels === null || (pictured >= 2 && drawn <= pixels));
  report(name, ok, `${long.length} contacts, the feet move ${slid.toFixed(4)} m`
    + (pixels === null ? '' : `, ${drawn.toFixed(1)} pixels in ${pictured} pictured`));
}

async function feet(chrome, base) {
  for (let k = 0; k < WAYS.length; k += 1) {
    const page = await open(chrome, base, '?quiet=1');
    await keys(page, WAYS[k], true);
    measured(`keys ${WAYS[k].join('+')}`, await contacts(page, 90));
    await keys(page, WAYS[k], false);
  }
  for (let k = 0; k < 8; k += 1) {
    const page = await open(chrome, base, '?quiet=1');
    await point(page, spotAt(k));
    await mouse(page, 'mousePressed', 'left', spotAt(k));
    measured(`mouse ${k * 45} degrees`, await contacts(page, 90));
    await mouse(page, 'mouseReleased', 'left', spotAt(k));
  }
  for (const [name, way] of [['right', ['d']], ['down', ['s']]]) {
    const page = await open(chrome, base, '?quiet=1');
    await point(page, BESIDE);
    await keys(page, way, true);
    await key(page, '1', true);
    // A sweep turns his body over his planted feet, so that another toe becomes
    // the lowest one: here the spot is judged by the read-out alone.
    measured(`sweeping while running ${name}`, await contacts(page, 120, { seen: false }), { pixels: null });
    await key(page, '1', false);
    await keys(page, way, false);
  }
  let page = await open(chrome, base, '?worn=9');
  await keys(page, ['d'], true);
  measured('with find 9 worn', await contacts(page, 80), { least: 2 });
  await keys(page, ['d'], false);
  // W leads up and to the left of the ground, to its edge; D, up and to the
  // right, then slides him along it.
  page = await open(chrome, base, '?quiet=1');
  await keys(page, ['w'], true);
  await page.step(200);
  await keys(page, ['w'], false);
  await keys(page, ['d'], true);
  const edge = await contacts(page, 120, { from: 20 });
  measured(`sliding along an edge to ${page.at().x},${page.at().y}`, edge, { least: 2 });
  await keys(page, ['d'], false);
  page = await open(chrome, base, '?quiet=1');
  const [px, py] = onScreen(page.at(), POST[0], POST[1]);
  const far = Math.hypot(px - CENTRE[0], py - CENTRE[1]);
  const way = [(px - CENTRE[0]) / far, (py - CENTRE[1]) / far];
  const spot = [CENTRE[0] + 300 * way[0] - 12 * way[1], CENTRE[1] + 300 * way[1] + 12 * way[0]];
  await point(page, spot);
  await mouse(page, 'mousePressed', 'left', spot);
  const post = await contacts(page, 150, { from: 60, settle: 60 });
  // Round a post his way changes every tick, so his body turns about the planted
  // spot and the lowest toe moves with it (about 6 pixels): judged, like the
  // sweeps, by the read-out alone.
  measured(`sliding along a post to ${page.at().x},${page.at().y}`, post, { least: 2, pixels: null });
  await mouse(page, 'mouseReleased', 'left', spot);
}

// --- the first picture ----------------------------------------------------

const PRESSES = {
  'a direction key': { after: ['standing'], press: (p) => key(p, 'd', true), act: STARTING },
  'a mouse click': {
    after: ['standing'],
    press: async (p) => { await mouse(p, 'mousePressed', 'left'); await mouse(p, 'mouseReleased', 'left'); },
    act: STARTING,
  },
  'letting go': { after: ['running', 'turning'], press: (p, held) => key(p, held, false), act: STOPPING },
  'a turn': {
    after: ['running'],
    press: async (p, held) => { await key(p, held, false); await key(p, 'a', true); },
    act: TURNING,
  },
  'a dash': { after: ['standing', 'running', 'turning'], press: (p) => key(p, 'space', true), act: DASHING },
  'a sweep': { after: ['standing', 'running', 'turning'], press: (p) => key(p, '1', true), sweep: true },
  'a flare': { after: ['standing', 'running', 'turning'], press: (p) => key(p, '2', true), flare: true },
};

// A fresh page brought to `state`; answers it and the key held.
async function brought(chrome, base, state) {
  const page = await open(chrome, base, '?quiet=1');
  await point(page, BESIDE);
  let held = null;
  if (state !== 'standing') {
    await key(page, 'd', true);
    held = 'd';
    await page.step(30);
  }
  if (state === 'turning') {
    await key(page, 'd', false);
    await key(page, 'w', true);
    held = 'w';
    await page.step(3);
  } else {
    await page.step(1);
  }
  return { page, held };
}

async function quick(chrome, base) {
  for (const [name, press] of Object.entries(PRESSES)) {
    for (const state of press.after) {
      const attack = press.sweep || press.flare;
      const reach = attack ? 0 : 3;
      let got = await brought(chrome, base, state);
      await got.page.step(1);
      const without = await green(got.page, reach);
      got = await brought(chrome, base, state);
      await press.press(got.page, got.held);
      const [at] = await got.page.step(1);
      const pressed = await green(got.page, reach);
      const shows = press.sweep ? at.kind >= 1 && at.kind <= 4
        : press.flare ? at.kind >= 5 : at.act === press.act && at.kind === 0;
      const share = attack ? added(without, pressed) : differ(without, pressed);
      report(`${name} while ${state}`, shows && without.length > 200 && share >= (attack ? ADDED[state] : CHANGED),
        `${ACTS[at.act]}, attack ${at.kind}, ${(100 * share).toFixed(1)}% `
        + `${attack ? 'more green drawn' : "of his body's pixels changed"}`);
    }
  }
}

// --- the flow ---------------------------------------------------------------

// Every picture of a session, with the jumps between two that no press came
// between. An attack's own movement is left as it was.
function watched(page) {
  const seen = { acts: new Set(), height: 0, turn: 0, last: null };
  const step = page.step.bind(page);
  page.step = async (n = 1) => {
    const out = await step(n);
    for (const at of out) {
      seen.acts.add(at.act);
      const last = seen.last;
      if (last && !(last.kind && at.kind)) {
        seen.height = Math.max(seen.height, Math.abs(at.height - last.height));
        if (isBack(at) === isBack(last)) {
          seen.turn = Math.max(seen.turn, Math.abs(turnOf(at) - turnOf(last)) * DEGREES);
        }
      }
      seen.last = at;
    }
    return out;
  };
  // The next picture answers a press.
  page.pressed = () => { seen.last = null; };
  return seen;
}

// A touch by how long it lasted and the side he turned to.
const touchName = (long, turn) => (long < 45 ? 'Sword shift' : turn > 0 ? 'Glance right' : 'Glance left');
// The farther of two turns from facing the player.
const farther = (a, b) => (Math.abs(b) > Math.abs(a) ? b : a);

// Eight pictures, `every` apart, from the next one on.
async function strip(page, every = 2) {
  const out = [];
  for (let i = 0; i < 8; i += 1) {
    await page.step(i === 0 ? 1 : every);
    out.push(await crop(page));
  }
  return out;
}

async function until(page, act, most = 900) {
  for (let n = 0; n < most; n += 1) {
    if (page.at().act === act) return true;
    await page.step(1);
  }
  return false;
}

// Each movement and change, filmed; `rows` gets one strip for each.
async function everything(page, rows) {
  const pressed = () => page.pressed?.();
  const film = async (name, press, every) => {
    if (press) {
      await press();
      pressed();
    }
    rows.push([name, await strip(page, every)]);
  };
  const press = async (name, down) => {
    await key(page, name, down);
    pressed();
  };
  await point(page, BESIDE);
  await page.step(20);
  await film('Start', () => key(page, 's', true), 1);
  await page.step(20);
  await film('Run', null, 2);
  await film('Stop', () => key(page, 's', false), 2);
  await page.step(20);
  await press('a', true);
  await page.step(30);
  await film('Turn', async () => { await key(page, 'a', false); await key(page, 'd', true); }, 1);
  await page.step(20);
  await film('Dash while running', () => key(page, 'space', true), 1);
  await press('space', false);
  await film('Dash into run', null, 2);
  await page.step(30);
  await film('Run into attack', () => key(page, '1', true), 2);
  await page.step(10);
  await film('Attack into run', () => key(page, '1', false), 2);
  await page.step(20);
  await press('d', false);
  await press('w', true);
  await page.step(3);
  await film('Turn into dash', () => key(page, 'space', true), 1);
  await press('space', false);
  await press('w', false);
  await page.step(60);
  await film('Dash into stand', () => key(page, 'space', true), 2);
  await press('space', false);
  await page.step(40);
  await film('Standing', null, 24);
  // The three touches, told apart by how long they last and where he looks.
  const touches = new Map();
  for (let n = 0; n < 20 && touches.size < 3; n += 1) {
    if (!await until(page, TOUCH)) break;
    const pictures = [await crop(page)];
    let long = 1;
    let turn = 0;
    for (; page.at().act === TOUCH && long < 100; long += 1) {
      await page.step(1);
      if (page.at().act === TOUCH) turn = farther(turn, turnOf(page.at()));
      if (long % 7 === 0 && pictures.length < 8) pictures.push(await crop(page));
    }
    const name = touchName(long, turn);
    if (!touches.has(name)) touches.set(name, pictures);
  }
  for (const [name, pictures] of touches) rows.push([name, pictures]);
  return touches.size;
}

async function flow(chrome, base) {
  const page = await open(chrome, base, '?quiet=1');
  const seen = watched(page);
  const rows = [];
  const touches = await everything(page, rows);
  report('all movements seen', seen.acts.size === ACTS.length && touches === 3,
    `${[...seen.acts].sort().map((a) => ACTS[a]).join(', ')}; ${touches} touches`);
  report('no jump in height', seen.height <= 0.35, `at most ${seen.height.toFixed(3)} m a picture`);
  report('no jump in his turn', seen.turn <= 60, `at most ${seen.turn.toFixed(1)} degrees a picture`);
  for (const [name, pictures] of rows) {
    save(name.toLowerCase().replaceAll(' ', '-'), await join(page, [[name, pictures]], 1));
  }
  save('sheet', await join(page, rows, 0.5));
  report('the strips and the sheet', rows.length === 14, `${rows.length} strips`);
}

// --- standing ---------------------------------------------------------------

async function minute(chrome, base) {
  const page = await open(chrome, base, '?quiet=1');
  const all = [];
  for (let n = 0; n < 60; n += 1) all.push(...await page.step(60));
  let breaths = 0;
  let out = false;
  const touches = [];
  let long = 0;
  let turn = 0;
  for (const at of all) {
    if (at.act === TOUCH) {
      long += 1;
      turn = farther(turn, turnOf(at));
    } else if (long) {
      touches.push(touchName(long, turn).toLowerCase());
      long = 0;
      turn = 0;
    }
    if (at.tall < 0.985) out = true;
    if (at.tall > 0.995 && out) {
      out = false;
      breaths += 1;
    }
  }
  const twice = touches.filter((t, i) => i > 0 && t === touches[i - 1]).length;
  const still = all.every((at) => at.act === STANDING || at.act === TOUCH);
  return { breaths, touches, twice, still };
}

async function stand(chrome, base) {
  const lively = await minute(chrome, base);
  report('a minute of standing', lively.still && lively.breaths >= 10 && lively.touches.length >= 5
    && new Set(lively.touches).size === 3 && lively.twice === 0,
  `${lively.breaths} breaths; ${lively.touches.join(', ')}; ${lively.twice} twice in a row`);
  await chrome.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  const calm = await minute(chrome, base);
  report('with less motion', calm.still && calm.breaths === 0 && calm.touches.length === 0,
    `${calm.breaths} breaths, ${calm.touches.length} touches`);
}

// --- playback ---------------------------------------------------------------

async function replay(chrome, base) {
  const page = await open(chrome, base, '?dungeon=1&seed=1&tutorial=0');
  const live = new Map();
  const done = (at) => `${at.act} ${at.shut}`;
  const step = async (n) => {
    for (const at of await page.step(n)) live.set(at.tick, done(at));
  };
  for (let round = 0; page.at().tick < 960 && round < 100; round += 1) {
    const way = WAYS[(round * 3) % WAYS.length];
    await keys(page, way, true);
    await step(25);
    if (round % 4 === 1) {
      await key(page, 'space', true);
      await step(3);
      await key(page, 'space', false);
    }
    await keys(page, way, false);
    await step(round % 5 === 2 ? 40 : 6);
    if (round % 3 === 0) {
      const spot = spotAt(round, 220);
      await point(page, spot);
      await mouse(page, 'mousePressed', 'left', spot);
      await step(20);
      await mouse(page, 'mouseReleased', 'left', spot);
    }
  }
  const recorded = await chrome.run('window.game.record()');
  const end = JSON.parse(recorded).ticks;
  const taken = await chrome.run(`window.game.play(${JSON.stringify(recorded)})`);
  report('the page plays its own run', taken, `${end} ticks`);
  if (!taken) return;
  const again = new Map();
  for (const at of await page.step(1)) again.set(at.tick, done(at));
  for (let n = 0; page.at().tick < end && n < 500; n += 1) {
    for (const at of await page.step(30)) again.set(at.tick, done(at));
  }
  let compared = 0;
  let other = 0;
  for (const [tick, was] of live) {
    if (tick < 3 || !again.has(tick)) continue;
    compared += 1;
    if (again.get(tick) !== was) other += 1;
  }
  const shut = [...live.values()].filter((v) => v.endsWith('true')).length;
  const acts = new Set([...live.values()].map((v) => v.split(' ')[0]));
  report('a run played back does the same in every tick', compared >= 900 && other === 0 && shut > 0,
    `${compared} ticks compared, ${other} differ, ${acts.size} movements in it, eyes shut in ${shut}`);
}

// --- walls and crowds ---------------------------------------------------------

async function wall(chrome, base) {
  for (const [name, query] of [['wall', '?dungeon=1&seed=1&tutorial=0'], ['crowd', '?measure=1']]) {
    const page = await open(chrome, base, query);
    if (name === 'wall') {
      // Down the picture until a wall holds him.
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
    } else {
      await page.step(300);
    }
    const seen = watched(page);
    const rows = [];
    await everything(page, rows);
    save(name, await join(page, rows, 0.5));
    save(`${name}-whole`, await shot(page));
    report(`every movement ${name === 'wall' ? 'beside a wall of dungeon 1' : 'in a crowd'}`,
      seen.acts.size === ACTS.length, `${seen.acts.size} of ${ACTS.length}, ${rows.length} strips, `
      + `${page.at().enemies} bugs`);
  }
}

// --- blinking ----------------------------------------------------------------

// The blinks in a list of pictures a tick apart: when each began, how long each
// time his eyes were shut, and whether it was a double one. Also the ticks from
// the end of each blink to the start of the next.
function blinksIn(all) {
  const times = [];
  all.forEach((at, i) => {
    if (!at.shut) return;
    if (i > 0 && all[i - 1].shut) times.at(-1).long += 1;
    else times.push({ from: i, tick: at.tick, long: 1 });
  });
  const blinks = [];
  const apart = [];
  for (const time of times) {
    const last = blinks.at(-1);
    const open = last ? time.from - last.end : null;
    if (open === 8 && !last.double) {
      last.double = true;
      last.long.push(time.long);
      last.end = time.from + time.long;
    } else {
      if (last) apart.push(open);
      blinks.push({ tick: time.tick, long: [time.long], double: false, end: time.from + time.long });
    }
  }
  return { blinks, apart };
}

// The pale pixels of his eyes in a picture: light and faintly green, as no other
// thing is. A pixel counts only with all eight round it, so that the soft edges
// of his greens against the paper do not.
async function pale(page, data) {
  return page.chrome.run(`(async (text) => {
    const image = await createImageBitmap(new Blob([Uint8Array.from(atob(text), (c) => c.charCodeAt(0))],
      { type: 'image/png' }));
    const canvas = new OffscreenCanvas(image.width, image.height);
    const paint = canvas.getContext('2d');
    paint.drawImage(image, 0, 0);
    const [w, h] = [image.width, image.height];
    const got = paint.getImageData(0, 0, w, h).data;
    const light = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i += 1) {
      const [r, g, b] = [got[4 * i], got[4 * i + 1], got[4 * i + 2]];
      light[i] = r > 150 && g - r >= 10 && g - b >= 10 ? 1 : 0;
    }
    let count = 0;
    for (let y = 1; y < h - 1; y += 1) {
      for (let x = 1; x < w - 1; x += 1) {
        let all = true;
        for (let dy = -1; all && dy <= 1; dy += 1) {
          for (let dx = -1; all && dx <= 1; dx += 1) all = light[(y + dy) * w + x + dx] === 1;
        }
        if (all) count += 1;
      }
    }
    return count;
  })(${JSON.stringify(data)})`);
}

// Each state he is filmed in: the presses, each so many ticks before (below 0)
// or after the tick the blink begins, and what tells that he is in it.
const STATES = {
  standing: { presses: [], is: (at) => at.act === STANDING || at.act === TOUCH },
  running: { presses: [[-40, 's', true]], is: (at) => at.act === RUNNING },
  turning: { presses: [[-40, 'd', true], [0, 'd', false], [0, 'a', true]], is: (at) => at.act === TURNING },
  dashing: { presses: [[-30, 's', true], [1, 'space', true]], is: (at) => at.act === DASHING },
  striking: { presses: [[0, '1', true]], is: (at) => at.kind > 0 },
};

// A fresh page in `state` round the tick `when`: the first picture from there on
// in which he is in it, seen from the front, with his eyes as asked for.
async function caught(chrome, base, state, when, shut) {
  const page = await open(chrome, base, '?quiet=1');
  await point(page, BESIDE);
  const presses = state.presses.map(([by, name, down]) => [when + by, name, down]);
  while (page.at().tick < when + 40) {
    while (presses.length && page.at().tick >= presses[0][0]) {
      const [, name, down] = presses.shift();
      await key(page, name, down);
    }
    await page.step(1);
    const at = page.at();
    if (at.tick > when && !presses.length && state.is(at) && !isBack(at) && at.shut === shut) {
      return { page, at };
    }
  }
  return null;
}

async function standingMinute(chrome, base) {
  const page = await open(chrome, base, '?quiet=1');
  const all = [];
  for (let n = 0; n < 60; n += 1) all.push(...await page.step(60));
  const { blinks, apart } = blinksIn(all);
  const doubles = blinks.filter((b) => b.double).length;
  report('a minute of standing', blinks.length >= 11 && doubles >= 1
    && blinks.every((b) => b.long.every((n) => n === 12)) && apart.every((n) => n >= 120 && n <= 300),
  `${blinks.length} blinks, ${doubles} double, shut ${[...new Set(blinks.flatMap((b) => b.long))].join(', ')} `
    + `ticks, ${Math.min(...apart)} to ${Math.max(...apart)} ticks apart`);
  return blinks;
}

async function eyesInStates(chrome, base, blinks) {
  const rows = [];
  // The second blink: there is time before it for every press.
  const begins = blinks[1].tick;
  for (const [name, state] of Object.entries(STATES)) {
    const pictures = [];
    const counts = [];
    for (const shut of [false, true]) {
      // The open picture is taken the same way, well before the blink.
      const got = await caught(chrome, base, state, shut ? begins : begins - 60, shut);
      if (!got) break;
      const picture = await crop(got.page);
      pictures.push(picture);
      counts.push(await pale(got.page, picture));
      if (shut) save(`${name}-whole`, await shot(got.page));
    }
    const [open_, closed] = counts;
    report(`his eyes ${name}`, counts.length === 2 && open_ >= 300 && closed <= 0.05 * open_,
      counts.length === 2 ? `${open_} pale pixels open, ${closed} shut` : 'no such picture');
    rows.push([name, pictures]);
  }
  const page = await open(chrome, base, '?quiet=1');
  save('sheet', await join(page, rows, 1));
}

async function fromBehind(chrome, base, blinks) {
  const page = await open(chrome, base, '?quiet=1');
  const begins = blinks[1].tick;
  while (page.at().tick < begins - 30) await page.step(1);
  await key(page, 'w', true);
  const all = await page.step(60);
  const during = all.filter((at) => at.tick > begins && at.tick <= begins + 11);
  const behind = all.filter(isBack);
  report('running up the picture', during.length > 5 && during.every(isBack) && behind.every((at) => !at.shut),
    `${behind.length} pictures from behind, ${behind.filter((at) => at.shut).length} with shut eyes`);
}

async function falls(chrome, base, calm) {
  const page = await open(chrome, base, '?arena=1&seed=1');
  const all = [];
  for (let n = 0; n < 300 && !all.some((at) => at.down); n += 1) all.push(...await page.step(60));
  for (let n = 0; n < 20 && all.at(-1).down; n += 1) all.push(...await page.step(60));
  const first = all.findIndex((at) => at.down);
  const up = first < 0 ? -1 : all.findIndex((at, i) => i > first && !at.down);
  const fall = up < 0 ? [] : all.slice(first, up);
  const before = first < 0 ? [] : all.slice(0, first);
  const early = before.filter((at) => at.shut).length;
  report(calm ? 'a fall with less motion' : 'a fall', fall.length > 0 && fall.every((at) => at.shut) && !all[up].shut
    && (!calm || early === 0),
  `${fall.length} pictures down, ${fall.filter((at) => at.shut).length} shut; the first after it `
    + `${up < 0 ? 'never came' : all[up].shut ? 'shut' : 'open'}; ${early} shut before it`);
}

async function blink(chrome, base) {
  const blinks = await standingMinute(chrome, base);
  if (blinks.length >= 2) {
    await eyesInStates(chrome, base, blinks);
    await fromBehind(chrome, base, blinks);
  }
  await falls(chrome, base, false);
  await chrome.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await falls(chrome, base, true);
}

// --- the outline ---------------------------------------------------------

// Read from the canvas inside the page: one picture as played, without the
// outline and without him tells which pixels are him and which his outline.
const LOOK = `(() => {
  const game = window.game, gl = game.context();
  const [W, H] = [gl.drawingBufferWidth, gl.drawingBufferHeight];
  const take = (show) => { game.input(13, show, 0); game.draw(window.clockMs);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    const p = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, p); return p; };
  // The box is left, top, width, height on the canvas. Show 1 keeps the outline,
  // 2 leaves it out, 8 leaves him out, 4 the walls, 32 the lift, 64 the sword.
  window.edgeOf = ([x0, y0, w, h], extra, front) => {
    const apart = (a, b, x, y) => { const i = 4 * ((H - 1 - y - y0) * W + x + x0);
      return Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2])) > 24; };
    const lined = take(1 | 4 | extra), body = take(2 | 4 | extra), none = take(2 | 4 | 8 | extra);
    const played = front === undefined ? null : take(front);
    const B = new Uint8Array(w * h), E = new Uint8Array(w * h), O = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      B[y * w + x] = apart(body, none, x, y) ? 1 : 0; E[y * w + x] = apart(lined, body, x, y) ? 1 : 0; }
    const at = (M, x, y) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : M[y * w + x]);
    const queue = [0]; O[0] = 1;
    while (queue.length) { const k = queue.pop(), x = k % w, y = (k - x) / w;
      for (const [X, Y] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]) { const j = Y * w + X;
        if (X < 0 || Y < 0 || X >= w || Y >= h || O[j] || B[j] || E[j]) continue; O[j] = 1; queue.push(j); } }
    let rim = 0, bare = 0, edge = 0, loose = 0, covered = 0, shows = 0, drawn = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const k = y * w + x;
      if (!O[k] && (at(O, x - 1, y) || at(O, x + 1, y) || at(O, x, y - 1) || at(O, x, y + 1))) { rim++; if (!E[k]) bare++; }
      if (E[k]) { edge++; let near = false;
        for (let dy = -5; !near && dy <= 5; dy++) for (let dx = -5; !near && dx <= 5; dx++) near = at(B, x + dx, y + dy) === 1;
        if (!near) loose++; }
      if (played) { const i = 4 * ((H - 1 - y - y0) * W + x + x0);
        if (B[k] && !E[k] && apart(played, lined, x, y)) covered++;
        if (E[k] && lined[i + 1] - lined[i] >= 30) { drawn++; if (played[i + 1] - played[i] >= 20) shows++; } } }
    take(0);
    return { edge, loose, rim, bare, covered, drawn, shows };
  };
})()`;
const boxRound = (page) => { const at = page.at(); const [x, y] = onScreen(at, at.drawnX, at.drawnY, 1);
  return [Math.round(x) - 150, Math.round(y) - 170, 300, 320]; };
const outlineOf = (page, extra, front) => page.chrome.run(`window.edgeOf(${JSON.stringify(boxRound(page))}, ${extra}, ${front})`);
const percent = (a, b) => `${(100 * a / b).toFixed(1)}%`;
async function edge(chrome, base) {
  for (const calm of [false, true]) {
    if (calm) await chrome.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    for (const [name, more] of [['bare', ''], ['dressed', '&dress=7,10,15,9,11']]) {
      const row = [];
      for (const way of [[], ...WAYS]) {
        const page = await open(chrome, base, `?quiet=1&tutorial=0&seed=1${more}`);
        await chrome.run(LOOK);
        await keys(page, way, true); await page.step(41);
        const got = await outlineOf(page, calm ? 0 : 64);
        report(`${name}${calm ? ', sword in hand' : ''}, ${way.join('+') || 'standing'}`, got.rim > 200 && got.bare <= 0.01 * got.rim && got.loose === 0,
          `rim ${got.rim}, no outline ${percent(got.bare, got.rim)}, outline ${got.edge}, loose ${got.loose}`);
        row.push(await crop(page));
        await keys(page, way, false);
      }
      const page = await open(chrome, base, '?quiet=1');
      save(`${name}${calm ? '-blade' : ''}`, await join(page, [[name, row]], 1));
    }
  }
  await chrome.send('Emulation.setEmulatedMedia', { features: [] });
  const page = await open(chrome, base, '?measure=1');
  await chrome.run(LOOK);
  await page.step(300);
  let most = null, least = 1;
  const row = [];
  for (const way of WAYS) {
    await keys(page, way, true);
    for (let n = 0; n < 6; n += 1) {
      await page.step(8);
      const got = await outlineOf(page, 0, 0);
      least = Math.min(least, got.shows / got.drawn);
      if (!most || got.covered > most.covered) { most = got; row[0] = await crop(page); }
    }
    await keys(page, way, false);
  }
  save('crowd', await join(page, [['crowd', row]], 2));
  report('bugs in front', most.covered >= 2000 && least >= 0.9, `most of him covered ${most.covered} pixels, there ${percent(most.shows, most.drawn)} of ${most.drawn} shows; least ${(100 * least).toFixed(1)}%`);
  // Held by a wall, whichever way hides most of him; the lift is left out of both pictures.
  let best = null;
  for (const way of WAYS) {
    const w = await open(chrome, base, '?dungeon=1&seed=1&tutorial=0');
    await chrome.run(LOOK);
    await keys(w, way, true);
    let last = w.at();
    for (let n = 0; n < 40; n += 1) { await w.step(20); if (Math.hypot(w.at().x - last.x, w.at().y - last.y) < 8) break; last = w.at(); }
    await keys(w, way, false);
    await w.step(30);
    const got = await outlineOf(w, 32, 1 | 32);
    if (!best || got.covered > best.covered) {
      best = got;
      await chrome.run('(window.game.input(13, 33, 0), window.game.draw(window.clockMs))');
      best.picture = await crop(w);
    }
  }
  report('a wall in front, the lift off', best.covered >= 2000 && best.shows >= 0.9 * best.drawn, `him covered ${best.covered}, ${percent(best.shows, best.drawn)} of ${best.drawn} shows`);
  const p2 = await open(chrome, base, '?quiet=1');
  save('wall', await join(p2, [['wall', [best.picture]]], 2));
}
await runCase({ feet, quick, flow, stand, replay, wall, blink, edge }, 'check-steps.mjs', OUT);
