// The game by touch, in a hidden Chrome that acts as a phone, with real finger
// events. Builds first, serves build/web on 127.0.0.1 and starts Chrome with a
// throwaway profile inside build/.
//
//   node tools/check-touch.mjs move     the stick: four ways, letting go, a
//                                       cancel, lost focus, a mouse after it
//   node tools/check-touch.mjs strike   two thumbs: running and striking at once
//   node tools/check-touch.mjs buttons  strike, dash, flare, take and the
//                                       backpack, each by a finger
//   node tools/check-touch.mjs finish   dungeon 1 to its end by a finger, then
//                                       Next
//   node tools/check-touch.mjs record   a run by touch, the same in the native
//                                       program and the browser file
//   node tools/check-touch.mjs sizes    the buttons, upright and on its side
//   node tools/check-touch.mjs backpack the backpack's sheet: choose, wear,
//                                       swap a ring each way, drop and close,
//                                       Bob free of it, and every pair of finds
//                                       of a place without cut words
//   node tools/check-touch.mjs items    the finds drawn in ink, whole in the
//                                       sheet's slots at four sizes, kept when
//                                       the full panel turns into the sheet, and
//                                       ready within a minute on a processor
//                                       four times slower
//
// Pictures go to build/touch-check/. Exit 0 or 1.
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { startChrome, unlessGone } from './chrome.mjs';
import { address, serve } from './serve.mjs';
import { artInFrame } from './slot-art.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const OUT = `${ROOT}build/touch-check`;
const YAW = 0.7;
const UNIT = 1024;
// Exactly one tick a picture (src/web/clock.blood).
const TICK = 1000 / 60;
const UPRIGHT = [390, 844];
const SIDEWAYS = [844, 390];
// On its side with the browser's address bar showing.
const SHORT = [844, 330];
// A low phone on its side, for the backpack's sheet.
const LOW = [844, 340];
// A small phone on its side with the address bar showing.
const LOWEST = [667, 320];

let failed = 0;
function report(name, ok, detail) {
  if (!ok) failed += 1;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}: ${detail}`);
}

// The read-out of src/web/scene.blood.
function decode(a) {
  if (a[0] !== 2) throw new Error(`the read-out has version ${a[0]}, this check reads 2`);
  let at = 43;
  const enemies = [];
  for (let i = 0; i < a[42]; i += 1, at += 5) {
    const [id, kind, x, y, life] = a.slice(at, at + 5);
    enemies.push({ id, kind, x, y, life });
  }
  // What the fight shows, then the finds.
  at += 12;
  const worn = a.slice(at + 1, at + 1 + a[at]);
  at += 1 + a[at];
  const mostLife = a[at];
  at += 1;
  const lying = a[at];
  at += 1 + 4 * a[at];
  at += 2;
  const near = a[at];
  const bag = a[at + 1] === 1;
  // The chosen slot, the places again, then what is carried.
  const carried = a.slice(at + 5, at + 5 + a[at + 4]);
  const dungeon = a.length - 7;
  return {
    enemies, near, bag, mostLife, worn, lying, carried, tick: a[1], x: a[2], y: a[3], dashing: a[9] === 1, low: a[28], high: a[29],
    sweeps: a[37], flares: a[38], wait: a[40], number: a[dungeon], finished: a[dungeon + 1] === 1,
    lit: a[dungeon + 2], falls: a[dungeon + 3],
  };
}

const distance = (from, to) => Math.hypot(to.x - from.x, to.y - from.y);
// The way from `from` to `to` on the screen: x right, y up, of length one.
function screenWay(from, to) {
  const [dx, dy] = [to.x - from.x, to.y - from.y];
  const right = dx * Math.cos(YAW) - dy * Math.sin(YAW);
  const up = -dx * Math.sin(YAW) - dy * Math.cos(YAW);
  const long = Math.hypot(right, up) || 1;
  return [right / long, up / long];
}

// A phone's screen with fingers, and the page on it, drawn from here.
async function phone(chrome, base, query, [width, height] = UPRIGHT) {
  await chrome.send('Emulation.setDeviceMetricsOverride', {
    width, height, deviceScaleFactor: 3, mobile: true,
  });
  await chrome.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  await chrome.goto(`${base}${query}`);
  await unlessGone(chrome.run('window.ready'), chrome.gone);
  await chrome.run('(window.game.stop(), window.clockMs = 0, window.game.draw(0))');

  const draw = async (n = 1) => decode(await chrome.run(`(() => {
    for (let i = 0; i < ${n}; i += 1) { window.clockMs += ${TICK}; window.game.draw(window.clockMs); }
    return window.game.state();
  })()`));

  // The fingers now down, by their numbers. Chrome takes the whole list as a
  // finger lands or moves, and a touchEnd with one point lifts that finger alone.
  const down = new Map();
  const touch = (type, points = [...down.values()]) => chrome.send('Input.dispatchTouchEvent', {
    type, touchPoints: points,
  });
  const fingers = {
    async press(id, x, y) {
      down.set(id, { id, x, y });
      await touch('touchStart');
    },
    async slide(id, x, y) {
      down.set(id, { id, x, y });
      await touch('touchMove');
    },
    async lift(id) {
      const point = down.get(id);
      down.delete(id);
      await touch('touchEnd', down.size === 0 ? [] : [point]);
    },
    async cancel() {
      if (down.size === 0) return;
      down.clear();
      await touch('touchCancel', []);
    },
  };

  const rect = (selector) => chrome.run(`(() => {
    const r = document.querySelector('${selector}').getBoundingClientRect();
    return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height };
  })()`);
  const middle = async (selector) => {
    const r = await rect(selector);
    return [r.left + r.width / 2, r.top + r.height / 2];
  };

  // The left thumb, where it lands and then pushed the way (x right, y up).
  const origin = [Math.min(110, width * 0.2), height - 160];
  const thumb = {
    async push(x, y) {
      if (!down.has(1)) await fingers.press(1, ...origin);
      await fingers.slide(1, origin[0] + x * 56, origin[1] - y * 56);
    },
    async lift() {
      if (down.has(1)) await fingers.lift(1);
    },
  };
  // A finger put on a button and, unless held, taken off at once.
  const tap = async (selector, id = 2) => {
    await fingers.press(id, ...await middle(selector));
    await fingers.lift(id);
  };
  // The first finger turns the buttons on.
  const wake = async () => {
    await thumb.push(0, 0);
    await thumb.lift();
    return draw(2);
  };
  return {
    draw, fingers, thumb, tap, wake, rect, middle, width, height,
  };
}

async function picture(chrome, name) {
  mkdirSync(OUT, { recursive: true });
  const shot = await chrome.send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(`${OUT}/${name}.png`, Buffer.from(shot.data, 'base64'));
  console.log(`picture ${OUT}/${name}.png`);
}

const shown = (chrome, selector) => chrome.run(
  `(() => { const e = document.querySelector('${selector}'); return Boolean(e) && !e.hidden && e.getClientRects().length > 0; })()`,
);

async function move(chrome, base) {
  let page = await phone(chrome, base, '?quiet=1');
  report('before a finger there is no button', !await shown(chrome, '#t-strike'), 'Strike hidden');
  await page.wake();
  report('a finger shows the buttons', await shown(chrome, '#t-strike'), 'Strike shows');
  // Chrome lets a page sound only once the first finger is lifted.
  const sounds = await chrome.run(`(async () => {
    for (let i = 0; i < 40 && window.game.sound.context?.state !== 'running'; i += 1) {
      await new Promise((done) => { setTimeout(done, 50); });
    }
    return window.game.sound.context?.state ?? 'none';
  })()`);
  report('the first finger, once lifted, lets the game sound', sounds === 'running', `the sound is ${sounds}`);
  for (const [name, x, y] of [['right', 1, 0], ['up', 0, 1], ['left', -1, 0], ['down', 0, -1]]) {
    await page.thumb.push(x, y);
    const from = await page.draw(2);
    const to = await page.draw(30);
    const [wx, wy] = screenWay(from, to);
    report(`the thumb pushed ${name}`, wx * x + wy * y > 0.98 && distance(from, to) > 4000,
      `${distance(from, to).toFixed(0)} units, way ${wx.toFixed(2)} ${wy.toFixed(2)}`);
    await page.thumb.lift();
    await page.draw(2);
  }
  await picture(chrome, 'upright');

  const stopsAfter = async (name, how) => {
    await page.thumb.push(1, 0);
    await page.draw(10);
    await how();
    const first = await page.draw(2);
    const later = await page.draw(30);
    report(`${name} leaves him standing`, distance(first, later) === 0, `${distance(first, later)} units afterwards`);
    await page.fingers.cancel();
  };
  await stopsAfter('a thumb lifted', () => page.thumb.lift());
  await stopsAfter('a cancel, as for a call', () => page.fingers.cancel());
  await stopsAfter('lost focus', () => chrome.run("(window.dispatchEvent(new Event('blur')), true)"));
  await stopsAfter('a hidden tab', () => chrome.run(`(() => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
    document.dispatchEvent(new Event('visibilitychange'));
    delete document.visibilityState;
    return true;
  })()`));

  const page0 = await chrome.run('[window.scrollX, window.scrollY, window.visualViewport.scale]');
  report('the page has not scrolled or zoomed', page0.join() === '0,0,1', page0.join(' '));

  await chrome.send('Input.dispatchKeyEvent', {
    type: 'rawKeyDown', code: 'KeyW', key: 'w', windowsVirtualKeyCode: 87,
  });
  const from = await page.draw(2);
  const to = await page.draw(20);
  await chrome.send('Input.dispatchKeyEvent', {
    type: 'keyUp', code: 'KeyW', key: 'w', windowsVirtualKeyCode: 87,
  });
  report('a key puts the buttons away and steers', !await shown(chrome, '#t-strike') && screenWay(from, to)[1] > 0.98,
    `${distance(from, to).toFixed(0)} units up`);
  page = null;
}

async function strike(chrome, base) {
  const page = await phone(chrome, base, '?quiet=1');
  await page.wake();
  await page.thumb.push(1, 0);
  const from = await page.draw(1);
  await page.fingers.press(2, ...await page.middle('#t-strike'));
  const to = await page.draw(60);
  await picture(chrome, 'two-thumbs');
  report('running and striking at once', to.sweeps >= 3 && distance(from, to) > 4000,
    `${to.sweeps} sweeps, ${distance(from, to).toFixed(0)} units in a second`);
  await page.fingers.lift(2);
  const next = await page.draw(20);
  const later = await page.draw(60);
  report('Strike let go while the thumb stays: he runs on and strikes no more',
    later.sweeps === next.sweeps && distance(next, later) > 4000,
    `${later.sweeps - next.sweeps} sweeps, ${distance(next, later).toFixed(0)} units`);
}

async function buttons(chrome, base) {
  let page = await phone(chrome, base, '?quiet=1');
  await page.wake();
  let before = await page.draw(1);
  await page.tap('#t-strike');
  let after = await page.draw(30);
  report('Strike', after.sweeps === before.sweeps + 1, `${after.sweeps - before.sweeps} sweep`);

  await page.tap('#t-dash');
  let dashed = false;
  for (let i = 0; i < 30; i += 1) dashed ||= (await page.draw(1)).dashing;
  report('Dash', dashed, dashed ? 'he dashed' : 'no dash');

  before = await page.draw(30);
  await page.tap('#t-flare');
  after = await page.draw(30);
  const dim = await chrome.run("document.getElementById('t-flare').classList.contains('waiting')");
  report('Flare', after.flares === before.flares + 1 && dim,
    `${after.flares - before.flares} flare, the button ${dim ? 'dim after it' : 'not dim'}`);

  // The quiet arena has no backpack; this one starts with finds carried.
  page = await phone(chrome, base, '?carried=3');
  await page.wake();
  await page.tap('#t-bag');
  after = await page.draw(2);
  await picture(chrome, 'backpack');
  const opened = after.bag && !await shown(chrome, '#t-strike') && await shown(chrome, '#bag .bag-shut');
  await page.tap('#bag .bag-shut');
  after = await page.draw(2);
  report('Backpack opens and closes', opened && !after.bag && await shown(chrome, '#t-strike'),
    `open: ${opened}, closed: ${!after.bag}`);

  // A finger on a slot only chooses it; Wear puts the find on.
  for (const size of [UPRIGHT, SIDEWAYS]) {
    page = await phone(chrome, base, '?carried=3', size);
    await page.wake();
    before = await page.draw(2);
    await page.tap('#t-bag');
    await page.draw(2);
    await page.tap('#bag .bag-slot.chosen');
    await page.draw(2);
    await page.tap('#bag .bag-shut');
    const tapped = await page.draw(10);
    await page.tap('#t-bag');
    await page.draw(2);
    await page.tap('#bag .bag-wear');
    await page.draw(2);
    await page.tap('#bag .bag-shut');
    after = await page.draw(10);
    const [first] = before.carried;
    report(`${size.join(' x ')}: a tap on a slot changes nothing, and Wear puts the find on`,
      !tapped.worn.includes(first) && after.worn.includes(first) && after.lying === before.lying,
      `find ${first} worn after the tap: ${tapped.worn.includes(first)}, after Wear: ${after.worn.includes(first)}`);
  }

  page = await phone(chrome, base, '?take=1');
  await page.wake();
  before = await page.draw(2);
  const offered = before.near !== 0 && await shown(chrome, '#t-take');
  const words = offered ? await chrome.run("document.getElementById('t-take').textContent") : '';
  await picture(chrome, 'take');
  if (offered) await page.tap('#t-take');
  after = await page.draw(30);
  report('Take', offered && after.near !== before.near, `the button said "${words}"`);
}

// Where Bob was, a place every 20 ticks, in the recording of dungeon 1: the way
// through it for the finger below.
async function wayThrough(chrome, base) {
  const recording = readFileSync(`${ROOT}replays/dungeon-1.json`, 'utf8');
  const page = await phone(chrome, base, '?dungeon=1&seed=1&tutorial=0');
  const taken = await chrome.run(`window.game.play(${JSON.stringify(recording)})`);
  if (!taken) throw new Error('the page would not play replays/dungeon-1.json');
  const way = [];
  let at = await page.draw(1);
  for (let i = 0; !at.finished && i < 600; i += 1) {
    at = await page.draw(20);
    way.push({ x: at.x, y: at.y });
  }
  if (!at.finished) throw new Error('the recording did not finish');
  return way;
}

// A finger that walks the recording's way with Strike held, goes to any bug
// close by, flares when it can and dashes out of a stand-still.
async function finish(chrome, base) {
  const way = await wayThrough(chrome, base);
  const page = await phone(chrome, base, '?dungeon=1&seed=1&tutorial=0');
  let at = await page.wake();
  await page.fingers.press(3, ...await page.middle('#t-strike'));
  let next = 0;
  let stood = at;
  let falls = 0;
  let lost = 0;
  for (let step = 0; step < 4000 && !at.finished; step += 1) {
    if (at.falls !== falls) {
      // He is back at a lamp: take the way up from the nearest place of it
      // already walked.
      falls = at.falls;
      next = way.slice(0, next + 1).reduce((best, p, i) => (distance(at, p) < distance(at, way[best]) ? i : best), 0);
    }
    while (next < way.length - 1 && distance(at, way[next]) < 1.2 * UNIT) next += 1;
    const bugs = at.enemies.filter((e) => e.life > 0).map((e) => ({ ...e, far: distance(at, e) }))
      .sort((a, b) => a.far - b.far);
    const close = bugs[0] && bugs[0].far < 4 * UNIT ? bugs[0] : null;
    // A bug a wall hides is given up on after a while, for the way.
    const goal = close && lost < 40 ? close : way[next];
    lost = close && at.sweeps === stood.sweeps ? lost + 1 : Math.max(0, lost - 1);
    if (close && close.far < 2 * UNIT && goal === close) await page.thumb.push(0, 0);
    else await page.thumb.push(...screenWay(at, goal));
    if (at.wait === 0 && close) await page.tap('#t-flare');
    if (step % 20 === 19) {
      if (distance(stood, at) < UNIT / 2 && !close) {
        next = Math.max(0, next - 3);
        await page.tap('#t-dash');
      }
      stood = at;
    }
    at = await page.draw(6);
    if (at.finished) break;
  }
  await page.thumb.lift();
  await page.fingers.lift(3);
  at = await page.draw(2);
  await picture(chrome, 'finished');
  const summary = await chrome.run("document.getElementById('summary').textContent");
  report('dungeon 1 is finished with fingers alone', at.finished,
    `tick ${at.tick}, ${at.lit} lamps lit, ${at.falls} fall(s)`);
  report('the closing words name no key, and two buttons show',
    !summary.includes('N:') && await shown(chrome, '#t-after [data-touch=next]')
    && await shown(chrome, '#t-after [data-touch=again]'), summary.replaceAll('\n', ' / '));
  if (at.finished) {
    await page.tap('#t-after [data-touch=next]');
    at = await page.draw(30);
    report('Next dungeon opens number 2', at.number === 2 && !at.finished
      && await chrome.run('location.search') === '?dungeon=2&seed=1&tutorial=0' && !await shown(chrome, '#t-after'),
    `number ${at.number}, ${await chrome.run('location.search')}`);
  }
}

async function record(chrome, base) {
  const page = await phone(chrome, base, '?dungeon=1&seed=1&tutorial=0');
  await page.wake();
  const run = async (x, y, ticks, held = null, tapped = null) => {
    await page.thumb.push(x, y);
    if (held) await page.fingers.press(3, ...await page.middle(held));
    if (tapped) await page.tap(tapped);
    await page.draw(ticks);
    if (held) await page.fingers.lift(3);
  };
  await run(1, 0, 120);
  await run(0, 1, 120, '#t-strike');
  await run(-1, 0, 120, null, '#t-dash');
  await run(0, -1, 120, '#t-strike', '#t-flare');
  await run(0.7, 0.7, 150);
  await run(-0.7, 0.7, 150, '#t-strike', '#t-dash');
  await run(0.3, -0.95, 150, null, '#t-flare');
  await page.thumb.lift();
  await run(0, 0, 90, '#t-strike');
  await page.thumb.lift();
  const at = await page.draw(30);
  const text = await chrome.run('window.game.record()');
  const made = JSON.parse(text);
  mkdirSync(OUT, { recursive: true });
  writeFileSync(`${OUT}/move-touch.json`, text);
  const pushed = made.inputs.filter((i) => i.gx !== undefined).length;
  const last = made.expect.at(-1);
  const live = (BigInt(at.high) * 4294967296n + BigInt(at.low)).toString(16).padStart(16, '0');
  report('the run', made.ticks >= 900 && pushed >= 8 && last.tick === at.tick && last.fingerprint === live,
    `${made.ticks} ticks, ${pushed} inputs with a push, ${OUT}/move-touch.json`);

  const bash = (command) => spawnSync('bash', ['-c', command], { cwd: ROOT, encoding: 'utf8' });
  const built = bash('source tools/env.sh; mkdir -p build/native; "$BLOOD" build replay.main -o build/native/replay');
  if (built.status !== 0) throw new Error(built.stderr);
  for (const [name, native] of [['the native program', '--native build/native/replay '], ['the browser file', '']]) {
    const got = bash(`node tools/parity.mjs ${native}--crowd build/touch-check`);
    const line = got.stdout.split('\n').find((l) => l.includes('move-touch.json')) ?? got.stderr;
    report(`${name} gives the live run's answers`, got.status === 0 && line.startsWith('same'), line);
  }
}

const over = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

async function sizes(chrome, base) {
  for (const size of [UPRIGHT, SIDEWAYS, SHORT]) {
    const name = size.join(' x ');
    // The take scene for the Take button; the rest are shown by hand.
    const page = await phone(chrome, base, '?take=1', size);
    // The names are up before the first touch, and he stands still: nothing
    // sends them again.
    await page.draw(30);
    await page.thumb.push(0, 0);
    await page.thumb.lift();
    const names = await chrome.run(`[...document.querySelectorAll('#names span')].map((e) => {
      const r = e.getBoundingClientRect();
      return r.left >= -0.5 && r.right <= window.innerWidth + 0.5;
    })`);
    report(`${name}: the names beside finds are whole at the first touch`,
      names.length > 0 && names.every(Boolean), `${names.filter((whole) => !whole).length} of ${names.length} cut off`);
    await page.draw(2);
    const at = await page.draw(2);
    await chrome.run("(document.getElementById('t-after').hidden = false, document.getElementById('t-skip').hidden = false, true)");
    const found = await chrome.run(`[...document.querySelectorAll('.t-button')].map((e) => {
      const r = e.getBoundingClientRect();
      return { name: e.dataset.touch, left: r.left, top: r.top, right: r.right, bottom: r.bottom };
    })`);
    // Life and the tide, as src/web/foes.blood draws them by touch.
    const squares = Math.floor((at.mostLife + 4) / 5);
    const life = {
      left: 10, top: 10, right: 16 + 12 * 14 + 6, bottom: 18 + 12 * Math.ceil(squares / 15) + 6,
    };
    const faults = [];
    for (const [i, a] of found.entries()) {
      if (a.right - a.left < 44 || a.bottom - a.top < 44) {
        faults.push(`${a.name} is ${(a.right - a.left).toFixed(0)} by ${(a.bottom - a.top).toFixed(0)}`);
      }
      if (a.left < 0 || a.top < 0 || a.right > size[0] || a.bottom > size[1]) faults.push(`${a.name} leaves the window`);
      if (over(a, life)) faults.push(`${a.name} is over life`);
      for (const b of found.slice(i + 1)) if (over(a, b)) faults.push(`${a.name} is over ${b.name}`);
    }
    await picture(chrome, `buttons-${size.join('x')}`);
    report(`${name}: every button inside, 44 px or more, none over another or over life`,
      found.length === 8 && faults.length === 0, faults.join('; ') || `${found.length} buttons`);

    // The words over the fight: the longest find line, alone under the first-run
    // words and then with the closing words and their buttons.
    for (const [state, ended] of [['in the fight', false], ['after a dungeon', true]]) {
      const words = await chrome.run(`(() => {
        const at = (id) => document.getElementById(id);
        at('t-after').hidden = ${!ended};
        at('t-skip').hidden = false;
        at('line').textContent = 'Splinter Ring - Pearl: a longer line about what the find does, as long as the longest of them all';
        at('line').className = 'rank-2';
        at('line').hidden = false;
        at('lesson').textContent = 'Flare, all round you: Flare';
        at('lesson').hidden = false;
        at('summary').textContent = 'Dungeon 1 finished\\nTime 12:34\\nFalls 10\\nKills 1234\\nFinds 56\\n';
        at('summary').hidden = ${!ended};
        return [...document.querySelectorAll('#line, #lesson, #summary, .t-button')]
          .filter((e) => e.getClientRects().length > 0)
          .map((e) => {
            const r = e.getBoundingClientRect();
            return { name: e.id || e.dataset.touch, left: r.left, top: r.top, right: r.right, bottom: r.bottom };
          });
      })()`);
      const wrong = [];
      for (const [i, a] of words.entries()) {
        if (a.left < 0 || a.top < 0 || a.right > size[0] || a.bottom > size[1]) wrong.push(`${a.name} leaves the window`);
        for (const b of words.slice(i + 1)) if (over(a, b)) wrong.push(`${a.name} is over ${b.name}`);
      }
      await picture(chrome, `words-${ended ? 'ended-' : ''}${size.join('x')}`);
      report(`${name}, ${state}: the words are inside the window and clear of each other and the buttons`,
        words.some((w) => w.name === 'line') && wrong.length === 0, wrong.join('; ') || `${words.length} boxes`);
    }
    await chrome.run(`(() => {
      for (const id of ['t-after', 't-skip', 'line', 'lesson', 'summary']) document.getElementById(id).hidden = true;
      return true;
    })()`);
    await page.tap('#t-bag');
    await page.draw(2);
    const bag = await page.rect('#bag');
    const button = await page.rect('#bag .bag-shut');
    await picture(chrome, `bag-${size.join('x')}`);
    report(`${name}: the closing mark is inside the window, 44 px or more`,
      bag.width > 0 && bag.left >= 0 && bag.bottom <= size[1] && button.width >= 44 && button.height >= 44
        && button.left >= 0 && button.top >= 0 && button.right <= size[0], `sheet from ${bag.left.toFixed(0)}, mark to ${button.right.toFixed(0)}`);
    const least = 44;
    const slots = await chrome.run(`[...document.querySelectorAll('#bag .bag-slot')].map((e) => {
      const r = e.getBoundingClientRect();
      return Math.min(r.width, r.height);
    })`);
    const smallest = Math.min(...slots);
    report(`${name}: the backpack's slots can be hit by a finger`, slots.length > 0 && smallest >= least,
      `the smallest is ${smallest.toFixed(0)} px, ${least} asked`);
    // The words over the picture do not lie on the panel upright.
    const under = await chrome.run(`['line', 'summary', 'lesson', 'names'].filter((id) => {
      const e = document.getElementById(id);
      e.hidden = false;
      const seen = e.getClientRects().length > 0;
      e.hidden = true;
      return seen;
    })`);
    if (size[0] < size[1]) report(`${name}: no words lie on the open panel`, under.length === 0, under.join(', ') || 'none');
  }
}

// The finds by their numbers, the places of them all dressed in turn.
const EVERY_FIND = ['7,10,15,9,11,18,21,24,27,28', '2,13,16,5,4,19,22,25,29,30', '3,14,17,1,6,20,23,26', '8,12'];
const WORN_PLACES = 10;
// Whetstone, Grit Ring and Dew Ring worn; Old Hide, Spark Ring and Nicked Edge carried.
const OUTFIT = '?arena=1&quiet=1&tutorial=0&dress=7,27,28&pack=10,29,8';

// What the sheet shows: every part by eye, its box and whether its words are cut.
const SHEET = `(() => {
  const at = document.getElementById('bag');
  const rect = (e) => {
    const r = e.getBoundingClientRect();
    return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height };
  };
  const cut = (e) => e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1;
  const say = at.querySelector('.bag-say');
  return {
    sheet: at.classList.contains('sheet'), box: rect(at),
    scrolls: at.scrollHeight > at.clientHeight + 1 || cut(say),
    places: [...at.querySelectorAll('.bag-slot.bag-worn')].map(rect),
    slots: [...at.querySelectorAll('.bag-slot:not(.bag-worn)')].map(rect),
    buttons: [...at.querySelectorAll('.bag-acts button, .bag-shut')].map((e) => ({ ...rect(e), words: e.textContent,
      off: e.disabled, cut: cut(e) })),
    labels: [...at.querySelectorAll('.bag-slot')].map((e) => e.getAttribute('aria-label')),
    hidden: [...at.querySelectorAll('.bag-top, .bag-stand, .bag-lab, .bag-count, .bag-info, .bag-keys, .bag-drop')]
      .every((e) => e.getClientRects().length === 0),
    words: say.textContent,
  };
})()`;

// The pixels that differ between two screenshots, and the box round them, in
// CSS pixels.
async function differ(chrome, a, b) {
  return chrome.run(`(async () => {
    const load = (data) => new Promise((done, lost) => {
      const image = new Image();
      image.onload = () => done(image);
      image.onerror = lost;
      image.src = 'data:image/png;base64,' + data;
    });
    const pixels = (image) => {
      const canvas = new OffscreenCanvas(image.width, image.height);
      const at = canvas.getContext('2d', { willReadFrequently: true });
      at.drawImage(image, 0, 0);
      return at.getImageData(0, 0, image.width, image.height);
    };
    const [one, two] = [pixels(await load('${a}')), pixels(await load('${b}'))];
    const scale = one.width / window.innerWidth;
    const box = { count: 0, left: 1e9, top: 1e9, right: -1e9, bottom: -1e9 };
    for (let i = 0; i < one.data.length; i += 4) {
      const far = Math.abs(one.data[i] - two.data[i]) + Math.abs(one.data[i + 1] - two.data[i + 1])
        + Math.abs(one.data[i + 2] - two.data[i + 2]);
      if (far <= 30) continue;
      const x = (i / 4) % one.width;
      const y = Math.floor(i / 4 / one.width);
      box.count += 1;
      box.left = Math.min(box.left, x / scale);
      box.top = Math.min(box.top, y / scale);
      box.right = Math.max(box.right, (x + 1) / scale);
      box.bottom = Math.max(box.bottom, (y + 1) / scale);
    }
    return box;
  })()`);
}

// The picture alone, the same tick again, with or without Bob: the sheet is
// unseen for the shot, so that all of him shows wherever he stands.
async function bare(chrome, hero) {
  await chrome.run(`(() => {
    document.getElementById('bag').style.visibility = 'hidden';
    window.game.input(13, ${hero ? 0 : 8}, 0);
    window.game.draw(window.clockMs);
    window.game.draw(window.clockMs);
    return true;
  })()`);
  const shot = await chrome.send('Page.captureScreenshot', { format: 'png' });
  await chrome.run(`(() => {
    document.getElementById('bag').style.visibility = '';
    window.game.input(13, 0, 0);
    window.game.draw(window.clockMs);
    return true;
  })()`);
  return shot.data;
}

// What each find reads as in the sheet: its name, what it does and its place.
async function sheetFinds(chrome, base) {
  const finds = [];
  for (const set of EVERY_FIND) {
    const page = await phone(chrome, base, `?arena=1&quiet=1&tutorial=0&dress=${set}`);
    await page.wake();
    await page.tap('#t-bag');
    await page.draw(2);
    for (let slot = 0; slot < WORN_PLACES; slot += 1) {
      await page.tap(`#bag .bag-s${slot}`);
      await page.draw(2);
      const one = await chrome.run(`(() => {
        const at = document.getElementById('bag');
        const slot = at.querySelector('.bag-s${slot}');
        if (!slot.classList.contains('full')) return null;
        return { no: Number(slot.dataset.find), rank: /rank-(\\d)/.exec(slot.className)[1],
          name: at.querySelector('.bag-head span').textContent, does: at.querySelector('.bag-line').textContent };
      })()`);
      if (one) finds.push({ ...one, place: slot === 9 ? 8 : slot });
    }
  }
  return finds;
}

// Every pair of finds that share a place, and every three rings, given to the
// page's own words and measured. A number of two digits must fit too.
async function sheetPairs(chrome, finds) {
  return chrome.run(`(async () => {
    const { showText } = await import('./words.js');
    const finds = ${JSON.stringify(finds)}.map((f) => ({ ...f, does: f.does.replace(/\\d+/, '88') }));
    const at = document.getElementById('bag');
    const bad = [];
    let measured = 0;
    const cut = (e) => e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1;
    const measure = (name, head, lines, off) => {
      const text = ['r|' + (off ? 1 : 0), ['h', head.rank, 'Pearl', head.name].join('|'),
        ...lines.map((line) => 'w|' + line), ...(off ? ['o|' + off.join('|')] : [])];
      showText({ slot: 5, text: text.join('\\n') });
      measured += 1;
      const say = at.querySelector('.bag-say');
      const buttons = [...at.querySelectorAll('.bag-acts button')];
      const box = at.getBoundingClientRect();
      const out = buttons.some((b) => b.getBoundingClientRect().bottom > box.bottom + 1);
      if (cut(say) || buttons.some(cut) || out) bad.push(name + ' ' + say.scrollHeight + ' of ' + say.clientHeight);
    };
    for (const a of finds) {
      for (const b of finds.filter((other) => other.place === a.place)) {
        measure(a.name + ' / ' + b.name, a, a === b ? ['▲ 88 more: ' + a.does] : ['▲ ' + a.does, '▼ ' + b.does]);
      }
    }
    const rings = finds.filter((f) => f.place === 8);
    for (const a of rings) {
      const others = rings.filter((f) => f !== a);
      others.forEach((b, i) => others.slice(i + 1).forEach((c) => measure(a.name + ' / ' + b.name + ' / ' + c.name, a,
        ['Which ring comes off?', '▼ ' + b.name + ': ' + b.does, '▼ ' + c.name + ': ' + c.does], [b.name, c.name])));
    }
    return { measured, rings: rings.length, bad };
  })()`);
}

async function backpack(chrome, base) {
  const finds = await sheetFinds(chrome, base);
  report('all 30 finds were read from the sheet', new Set(finds.map((f) => f.no)).size === 30, `${finds.length} read`);
  for (const size of [UPRIGHT, SIDEWAYS, LOW, LOWEST]) {
    const name = size.join(' x ');
    const page = await phone(chrome, base, OUTFIT, size);
    await page.wake();
    await page.tap('#t-bag');
    await page.draw(2);
    const see = () => chrome.run(SHEET);
    // A finger takes its time: the row of buttons, just changed, hears nothing
    // for a moment (web/main.js).
    const pause = () => new Promise((done) => { setTimeout(done, 450); });
    const press = async (selector) => {
      await pause();
      await page.tap(selector);
      await page.draw(2);
      return see();
    };
    let seen = await see();
    await picture(chrome, `sheet-${size.join('x')}`);

    const parts = [...seen.places, ...seen.slots, ...seen.buttons];
    const inside = (r) => r.left >= -0.5 && r.top >= -0.5 && r.right <= size[0] + 0.5 && r.bottom <= size[1] + 0.5;
    const small = parts.filter((r) => r.width < 44 || r.height < 44);
    const overlap = parts.filter((a, i) => parts.slice(i + 1).some((b) => over(a, b)));
    const side = size[0] < size[1]
      ? seen.box.left === 0 && seen.box.right === size[0] && seen.box.bottom === size[1]
      : seen.box.right === size[0] && seen.box.top === 0 && Math.abs(seen.box.width - size[0] * 0.52) < 2;
    report(`${name}: the sheet holds ten places, twelve slots, two buttons and the closing mark, all in view`,
      seen.sheet && side && seen.places.length === 10 && seen.slots.length === 12 && seen.buttons.length === 3
        && !seen.scrolls && parts.every(inside) && overlap.length === 0 && seen.hidden,
      `sheet ${seen.box.width.toFixed(0)} by ${seen.box.height.toFixed(0)}, scrolls ${seen.scrolls}, ${overlap.length} overlapping`);
    report(`${name}: every slot and button is 44 px or more`, small.length === 0,
      `smallest ${Math.min(...parts.map((r) => Math.min(r.width, r.height))).toFixed(0)} px`);
    if (size[0] < size[1]) {
      report(`${name}: the backpack's slots are 50 px or more`, seen.slots.every((r) => r.width >= 50 && r.height >= 50),
        `${seen.slots[0].width.toFixed(0)} by ${seen.slots[0].height.toFixed(0)}`);
    }
    const rows = [[5, 6, 4, 8, 9], [0, 1, 2, 7, 3]];
    const boxes = await chrome.run(`[...document.querySelectorAll('#bag .bag-worn')].map((e) => {
      const r = e.getBoundingClientRect();
      return [r.left, r.top];
    })`);
    report(`${name}: the places stand five across and two down, in their order`, rows.every((row) => row.every(
      (n, i) => boxes[n][1] === boxes[row[0]][1] && (i === 0 || boxes[n][0] > boxes[row[i - 1]][0]),
    )), 'Helmet to Ring, Sword to Shoes');

    // Bob: all of him, beside the sheet and in the middle of what it leaves.
    const with1 = await bare(chrome, true);
    const without = await bare(chrome, false);
    const bob = await differ(chrome, with1, without);
    const free = size[0] < size[1] ? { x: size[0] / 2, y: seen.box.top / 2 } : { x: seen.box.left / 2, y: size[1] / 2 };
    const mid = { x: (bob.left + bob.right) / 2, y: (bob.top + bob.bottom) / 2 };
    report(`${name}: Bob stands free of the sheet, in the middle of what is left`,
      bob.count > 100 && !over(bob, seen.box) && bob.left >= 0 && bob.top >= 0
        && Math.abs(mid.x - free.x) < 40 && Math.abs(mid.y - free.y) < 40,
      `Bob ${bob.left.toFixed(0)},${bob.top.toFixed(0)} to ${bob.right.toFixed(0)},${bob.bottom.toFixed(0)}, `
        + `middle of the rest ${free.x.toFixed(0)},${free.y.toFixed(0)}`);

    // Choosing changes nothing.
    const at = (s) => s.labels;
    const carried = (s) => at(s).slice(WORN_PLACES).filter((label) => !label.endsWith(': empty')).length;
    const first = at(seen);
    await press('#bag .bag-s12');
    seen = await press('#bag .bag-s10');
    report(`${name}: a tap on a slot chooses and changes nothing`,
      at(seen).join() === first.join() && seen.words.includes('Old Hide'), seen.words);
    seen = await press('#bag .bag-s0');
    report(`${name}: a worn find reads Worn`, seen.buttons[0].words === 'Worn' && seen.buttons[0].off && !seen.buttons[1].off,
      seen.buttons.map((b) => `${b.words}${b.off ? ' (off)' : ''}`).join(', '));
    seen = await press('#bag .bag-s21');
    report(`${name}: on an empty slot both buttons are off`, seen.buttons[0].off && seen.buttons[1].off,
      seen.words);

    await press('#bag .bag-s10');
    seen = await press('#bag .bag-wear');
    const dressed = await differ(chrome, with1, await bare(chrome, true));
    report(`${name}: Wear puts the find on, and it shows on Bob above the sheet`,
      at(seen)[1].startsWith('Armor: Old Hide') && dressed.count > 50 && !over(dressed, seen.box),
      `${at(seen)[1]}; ${dressed.count} pixels of him changed`);

    seen = await press('#bag .bag-wear');
    const offs = () => seen.buttons.map((b) => b.words);
    await picture(chrome, `sheet-rings-${size.join('x')}`);
    report(`${name}: a third ring asks which comes off, by name, with a close mark`,
      offs()[0] === 'Off: Grit Ring' && offs()[1] === 'Off: Dew Ring' && offs().length === 4
        && seen.buttons.every((b) => b.width >= 44 && b.height >= 44 && !b.cut && inside(b)) && !seen.scrolls,
      `${offs().join(', ')}; ${seen.words}`);
    // A finger that taps twice: the second tap falls where the row has just
    // changed, and does nothing there.
    const twice = async (selector, share = 0.5) => {
      await pause();
      const r = await page.rect(selector);
      for (let i = 0; i < 2; i += 1) {
        await page.fingers.press(2, r.left + r.width * share, r.top + r.height / 2);
        await page.fingers.lift(2);
        await page.draw(2);
      }
      return see();
    };
    const all = (s) => at(s).join();
    const asked = all(seen);
    seen = await twice('#bag .bag-keep');
    report(`${name}: a double tap on the close mark keeps both rings and drops nothing`, all(seen) === asked
      && offs()[0] === 'Wear', `${carried(seen)} carried`);
    seen = await twice('#bag .bag-wear', 0.2);
    report(`${name}: a double tap on Wear only asks`, all(seen) === asked && offs()[0] === 'Off: Grit Ring', offs().join(', '));
    seen = await twice('#bag .bag-off[data-row="9"]', 0.9);
    report(`${name}: a double tap on the second Off takes it off once and drops nothing`,
      at(seen)[9].startsWith('Ring: Spark Ring') && carried(seen) === 2, `${at(seen)[9]}; ${carried(seen)} carried`);
    await press('#bag .bag-wear');
    seen = await press('#bag .bag-off[data-row="9"]');
    await press('#bag .bag-s10');
    await press('#bag .bag-wear');
    seen = await press('#bag .bag-keep');
    report(`${name}: the close mark keeps both rings`,
      at(seen)[8].startsWith('Ring: Grit Ring') && at(seen)[9].startsWith('Ring: Dew Ring') && offs()[0] === 'Wear',
      `${at(seen)[8]}; ${at(seen)[9]}`);
    await press('#bag .bag-wear');
    seen = await press('#bag .bag-off[data-row="8"]');
    report(`${name}: the first ring comes off`,
      at(seen)[8].startsWith('Ring: Spark Ring') && at(seen)[9].startsWith('Ring: Dew Ring'), `${at(seen)[8]}; ${at(seen)[9]}`);
    await press('#bag .bag-wear');
    seen = await press('#bag .bag-off[data-row="9"]');
    report(`${name}: the second ring comes off`,
      at(seen)[8].startsWith('Ring: Spark Ring') && at(seen)[9].startsWith('Ring: Grit Ring'), `${at(seen)[8]}; ${at(seen)[9]}`);

    await press('#bag .bag-s11');
    const had = carried(seen);
    seen = await see();
    seen = await press('#bag .bag-let');
    report(`${name}: Drop lets the chosen find go`, carried(seen) === had - 1, `${had} carried to ${carried(seen)}`);

    const pairs = await sheetPairs(chrome, finds);
    report(`${name}: every pair of finds of a place, and every three rings, without cut words`,
      pairs.rings === 4 && pairs.bad.length === 0, pairs.bad.slice(0, 6).join('; ') || `${pairs.measured} measured`);

    const before = await page.draw(1);
    await page.tap('#bag .bag-shut');
    const after = await page.draw(30);
    report(`${name}: the closing mark closes, and its press does nothing else`,
      !after.bag && distance(before, after) === 0 && after.sweeps === before.sweeps
        && !await shown(chrome, '#t-stick') && await shown(chrome, '#t-bag'), `open ${after.bag}`);
    report(`${name}: after closing what was put on holds`,
      [7, 10, 29, 27].every((no) => after.worn.includes(no)) && !after.worn.includes(28), `worn ${after.worn.join(',')}`);
    await doubled(chrome, base, size);
  }
}

// A double tap on Wear or Drop: the next find comes under the same button, and
// the second tap leaves it alone. Taps that take their time each count.
async function doubled(chrome, base, size) {
  const name = size.join(' x ');
  const pause = () => new Promise((done) => { setTimeout(done, 450); });
  for (const [button, pack, what] of [['bag-let', '10,13,2,16', 'Drop'], ['bag-wear', '10,13,2,16', 'Wear for an empty place']]) {
    const page = await phone(chrome, base, `?arena=1&quiet=1&tutorial=0&pack=${pack}`, size);
    await page.wake();
    await page.tap('#t-bag');
    await page.draw(2);
    await page.tap('#bag .bag-s10');
    await page.draw(2);
    const held = async () => {
      const { labels } = await chrome.run(SHEET);
      return {
        carried: labels.slice(WORN_PLACES).filter((label) => !label.endsWith(': empty')).length,
        armor: labels[1],
      };
    };
    const tapped = async () => {
      await page.tap(`#bag .${button}`);
      await page.draw(2);
    };
    await pause();
    await tapped();
    await tapped();
    const once = await held();
    report(`${name}: a double tap on ${what} acts once`,
      once.carried === 3 && (button === 'bag-let' || once.armor.startsWith('Armor: Old Hide')),
      `4 carried to ${once.carried}; ${once.armor}`);
    await pause();
    await tapped();
    await pause();
    await tapped();
    const later = await held();
    // A Wear over a worn find swaps, so only Drop counts down again.
    report(`${name}: ${what} pressed again in its own time counts each press`,
      button === 'bag-let' ? later.carried === 1 : later.carried === 3 && later.armor.startsWith('Armor: Old Hide'),
      `${later.carried} carried; ${later.armor}`);
  }
}

// The ten finds drawn in ink.
const INKED = '7,15,9,19,13,25,29,2,20,1';
const NOT_INKED = ['3,4,5,6,8,10,11,12,14,16', '17,18,21,22,23,24,26,27,28,30'];

// Each slot's inked picture and the slot it lies in.
const INK_SLOTS = `[...document.querySelectorAll('#bag .bag-slot.full')].map((one) => {
  const canvas = one.querySelector('canvas');
  const box = (e) => { const r = e.getBoundingClientRect(); return { left: r.left, top: r.top, right: r.right,
    bottom: r.bottom, width: r.width, height: r.height }; };
  return { find: Number(one.dataset.find), ink: one.dataset.ink, slot: box(one), canvas: canvas && box(canvas),
    fit: canvas && getComputedStyle(canvas).objectFit, square: canvas && canvas.width === canvas.height };
})`;

// Whole inside its slot, square in itself and fitted without stretching.
const whole = (one) => one.ink === '1' && one.canvas && one.square && one.fit === 'contain'
  && one.canvas.left >= one.slot.left - 0.5 && one.canvas.right <= one.slot.right + 0.5
  && one.canvas.top >= one.slot.top - 0.5 && one.canvas.bottom <= one.slot.bottom + 0.5
  && Math.min(one.canvas.width, one.canvas.height) >= 30;

async function items(chrome, base) {
  const query = `?arena=1&quiet=1&tutorial=0&pack=${INKED}`;
  for (const size of [UPRIGHT, SIDEWAYS, LOW, LOWEST]) {
    const name = size.join(' x ');
    const page = await phone(chrome, base, query, size);
    await page.wake();
    await page.tap('#t-bag');
    await page.draw(2);
    await chrome.run('window.game.items(120000)');
    const slots = await chrome.run(INK_SLOTS);
    report(`${name}: all ten are inked, whole and not stretched in their slots`,
      slots.length === 10 && slots.every(whole),
      `${slots.filter(whole).length} of ${slots.length}, slot ${slots[0].slot.width.toFixed(0)} by ${slots[0].slot.height.toFixed(0)}`);
    await picture(chrome, `items-${size.join('x')}`);
    // Every find, the old drawings too, clear of its frame.
    for (const [at, set] of [INKED, ...NOT_INKED].entries()) {
      if (at > 0) {
        const other = await phone(chrome, base, `?arena=1&quiet=1&tutorial=0&pack=${set}`, size);
        await other.wake();
        await other.tap('#t-bag');
        await other.draw(2);
      }
      const art = await artInFrame(chrome);
      report(`${name}: no picture reaches into a frame, finds ${set}`,
        art.slots === 10 && art.seen === 10 && art.inFrame.length === 0, art.inFrame.join(', ') || `${art.seen} of ${art.slots}`);
      if (at > 0 && size === SIDEWAYS) await picture(chrome, `items-old-${at}`);
    }
  }

  // The full panel of a wide screen, open, and then a first finger.
  const wide = await phone(chrome, base, query, [1024, 768]);
  for (const type of ['rawKeyDown', 'keyUp']) {
    await chrome.send('Input.dispatchKeyEvent', { type, code: 'KeyB', key: 'b', windowsVirtualKeyCode: 66 });
  }
  await wide.draw(2);
  await chrome.run('window.game.items(120000)');
  const full = await chrome.run(`(() => {
    window.kept = [...document.querySelectorAll('#bag .bag-slot.full canvas')];
    return { sheet: document.getElementById('bag').classList.contains('sheet'), count: window.kept.length };
  })()`);
  await wide.fingers.press(2, ...await wide.middle('#bag .bag-s12'));
  await wide.fingers.lift(2);
  await wide.draw(2);
  const turned = await chrome.run(`(() => ({ sheet: document.getElementById('bag').classList.contains('sheet'),
    same: window.kept.every((one) => one.isConnected),
    count: document.querySelectorAll('#bag .bag-slot.full canvas').length }))()`);
  report('the full panel turned into the sheet keeps the inked pictures',
    !full.sheet && turned.sheet && full.count === 10 && turned.count === 10 && turned.same,
    `${full.count} before, ${turned.count} after, the same ones ${turned.same}`);

  // A processor four times slower, in play, stands in for a slow phone.
  await chrome.send('Emulation.setDeviceMetricsOverride', {
    width: UPRIGHT[0], height: UPRIGHT[1], deviceScaleFactor: 3, mobile: true,
  });
  await chrome.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  try {
    await chrome.goto(`${base}?tutorial=0`);
    await unlessGone(chrome.run('window.ready'), chrome.gone);
    const done = await chrome.run(`new Promise((done) => {
      const from = performance.now();
      const look = () => {
        const told = window.game.items();
        if (told.over || performance.now() - from > 70000) return done({ ...told, took: performance.now() - from });
        setTimeout(look, 250);
      };
      look();
    })`);
    report('four times slower, all ten are ready within 60 s of play', done.made === 10 && done.took <= 60000,
      `${done.made} in ${(done.took / 1000).toFixed(1)} s, longest slice ${done.longest.toFixed(1)} ms`);
  } finally {
    await chrome.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  }
}

const CASES = {
  move, strike, buttons, finish, record, sizes, backpack, items,
};
const asked = process.argv[2];
if (!Object.hasOwn(CASES, asked ?? '')) {
  console.error('use: node tools/check-touch.mjs move|strike|buttons|finish|record|sizes|backpack|items');
  process.exit(1);
}
const built = spawnSync('bash', ['tools/build.sh'], { cwd: ROOT, stdio: 'inherit' });
if (built.status !== 0) process.exit(1);
const server = await serve(`${ROOT}build/web`);
try {
  const chrome = await startChrome({ args: ['--window-size=900,1000'] });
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
