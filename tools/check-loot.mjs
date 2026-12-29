// Finds, in Chrome. Builds first, serves build/web on 127.0.0.1 and starts
// Chrome with a throwaway profile inside build/.
//
//   node tools/check-loot.mjs play     with real mouse and keys: a kill drops a
//                                      find, running over it takes it, the dash
//                                      of Ink Wake cuts, a fall clears them; and
//                                      one picture of each rank
//   node tools/check-loot.mjs smooth   the crowd's frame rate with 6 finds on
//                                      the ground and every move change on
//                                      (tools/check-feel.mjs, in a visible window)
//   node tools/check-loot.mjs events   the two counted events, nothing sent out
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
const WIDTH = 1280;
const HEIGHT = 800;
const INK_WAKE = 1;

let failed = 0;
function report(name, ok, detail) {
  if (!ok) failed += 1;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}: ${detail}`);
}

const rankOf = (no) => ([1, 2, 4, 6].includes(no) ? 2 : [3, 5, 8, 12].includes(no) ? 1 : 0);
const placeOf = (no) => ([2, 3, 7, 8].includes(no) ? 0 : [1, 5, 9, 10].includes(no) ? 1 : 2);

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
  const worn = a.slice(at, at + 3);
  at += 4;
  const ground = [];
  const lying = a[at];
  at += 1;
  for (let i = 0; i < lying; i += 1, at += 4) ground.push({ serial: a[at], no: a[at + 1], x: a[at + 2], y: a[at + 3] });
  return {
    enemies, worn, ground, wakes: a[at], waked: a[at + 1], tick: a[1], x: a[2], y: a[3], matrix: a.slice(12, 28),
    width: a[30], height: a[31], kills: a[34], life: a[35], state: a[36], flareWait: a[40],
  };
}

// Where a spot of the ground (rules' units) is on the canvas, held inside it.
function onScreen(at, x, y, high = 0) {
  const m = at.matrix;
  const [wx, wz] = [(x - ARENA / 2) / UNIT, (y - ARENA / 2) / UNIT];
  const part = (row) => m[row] * wx + m[row + 4] * high + m[row + 8] * wz + m[row + 12];
  const held = (v, most) => Math.max(5, Math.min(most - 5, v));
  return [held((part(0) / part(3) + 1) / 2 * at.width, at.width),
    held((1 - part(1) / part(3)) / 2 * at.height, at.height)];
}

const far = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

async function game(chrome, base, query) {
  await chrome.goto(`${base}${query}`);
  await unlessGone(chrome.run('window.ready'), chrome.gone);
  await chrome.run(`(window.game.stop(), window.game.setSize(${WIDTH}, ${HEIGHT}), window.clockMs = 0, window.game.draw(0))`);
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
const wanted = (at, f) => !at.worn[placeOf(f.no)] || rankOf(f.no) > rankOf(at.worn[placeOf(f.no)]);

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
      const said = await page.words();
      const gained = at.worn.some((no, i) => no && no !== now.worn[i]);
      if (gained) {
        return { at, said, dropped: Math.max(dropped, 1), count: at.worn.filter(Boolean).length, start };
      }
    } else {
      at = await fight(page, at);
    }
  }
  return { at, said: await page.words(), dropped, count: start, start, none: true };
}

async function play(base) {
  rmSync(OUT, { recursive: true, force: true });
  mkdirSync(OUT, { recursive: true });
  const chrome = await startChrome({ args: [`--window-size=${WIDTH},${HEIGHT + 100}`] });
  try {
    const page = await game(chrome, base, '?worn=1');
    let at = await page.draw(1);
    let said = await page.words();
    report('1 Ink Wake starts worn', at.worn[1] === INK_WAKE && said.list.join() === 'Band: Ink Wake',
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
  const chrome = await startChrome({ args: [`--window-size=${WIDTH},${HEIGHT + 100}`] });
  try {
    const asked = [];
    chrome.listen((method, params) => {
      if (method === 'Network.requestWillBeSent') asked.push(params.request.url);
      if (method === 'Network.webSocketCreated') asked.push(params.url);
    });
    await chrome.send('Network.enable');
    const page = await game(chrome, base, '?arena=1');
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

const CASES = { play, events };
const asked = process.argv[2];
if (asked === 'smooth') {
  // The measured arena of check-feel is this one: six finds lie there and every
  // move change is on.
  const run = spawnSync(process.execPath, ['tools/check-feel.mjs', 'smooth'], { cwd: ROOT, stdio: 'inherit' });
  process.exit(run.status ?? 1);
}
if (!Object.hasOwn(CASES, asked ?? '')) {
  console.error('use: node tools/check-loot.mjs play|smooth|events');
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
