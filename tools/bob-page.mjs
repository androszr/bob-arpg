// What the two Chrome checks of Bob share (tools/check-moves.mjs and
// tools/check-steps.mjs): the page, real pointer and key events, the read-out,
// pictures of him and sheets of them.
import { spawnSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { startChrome, unlessGone } from './chrome.mjs';
import { address, serve } from './serve.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
export const UNIT = 1024;
export const ARENA = 40 * UNIT;
export const WIDTH = 1280;
export const HEIGHT = 800;
const CROP = [440, 380];
// Beside Bob on the picture, where the pointer strikes.
export const BESIDE = [WIDTH / 2 + 260, HEIGHT / 2];

let failed = 0;
export function report(name, ok, detail) {
  if (!ok) failed += 1;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}: ${detail}`);
}

// --- the page --------------------------------------------------------------

// The read-out of src/web/scene.blood: whether his eyes are shut, seven numbers
// of how he moves or stands, then the attack's three, then the dungeon's seven.
const PAGE = `(() => {
  window.seen = () => {
    const a = window.game.state();
    const n = a.length;
    if (a[0] !== 2) throw new Error('the read-out has version ' + a[0]);
    return {
      tick: a[1], x: a[2], y: a[3], drawnX: a[4], drawnY: a[5], matrix: a.slice(12, 28), enemies: a[32],
      life: a[35], down: a[36] !== 0, sweeps: a[37], flares: a[38], wait: a[40], downs: a[41],
      shut: a[n - 18] !== 0, act: a[n - 17], feetDown: a[n - 16] !== 0, feetX: a[n - 15], feetZ: a[n - 14], height: a[n - 13],
      tall: a[n - 12], turn: a[n - 11], kind: a[n - 10], heard: a[n - 9], croaks: a[n - 8],
    };
  };
  window.step = (n) => {
    const out = [];
    for (let i = 0; i < n; i += 1) {
      window.clockMs += 1000 / 60;
      window.game.draw(window.clockMs);
      out.push(window.seen());
    }
    return out;
  };
})()`;

// The Chromes whose pages never draw by themselves.
const stilled = new WeakSet();

export async function open(chrome, base, query) {
  held.clear();
  // The page draws only when a check asks it to. Its own loop would run a tick
  // or more on the real clock before `stop`, and Bob's breath, which goes by
  // ticks, would differ from run to run by a line of pixels.
  if (!stilled.has(chrome)) {
    stilled.add(chrome);
    await chrome.send('Page.addScriptToEvaluateOnNewDocument', { source: 'window.requestAnimationFrame = () => 0;' });
  }
  await chrome.goto(`${base}${query}`);
  await unlessGone(chrome.run('window.ready'), chrome.gone);
  // The game's clock starts at page time, and ours goes on from there. The
  // second picture, a second later, leaves no part of a tick over, so that each
  // step is one tick.
  await chrome.run(`(window.game.stop(), window.game.setSize(${WIDTH}, ${HEIGHT}),
    window.clockMs = performance.now(), window.game.draw(window.clockMs),
    window.clockMs += 1000, window.game.draw(window.clockMs))`);
  await chrome.run(PAGE);
  let at = (await chrome.run('window.step(2)'))[1];
  const page = {
    chrome,
    // Draws `n` pictures a tick apart and answers what each showed.
    async step(n = 1) {
      const out = await chrome.run(`window.step(${n})`);
      at = out.at(-1);
      return out;
    },
    at: () => at,
  };
  return page;
}

const BUTTONS = { left: 1, right: 2 };
const held = new Set();
export async function mouse(page, type, button, [x, y] = BESIDE) {
  if (type === 'mousePressed') held.add(button);
  if (type === 'mouseReleased') held.delete(button);
  await page.chrome.send('Input.dispatchMouseEvent', {
    type, x, y, button, buttons: [...held].reduce((sum, b) => sum + BUTTONS[b], 0), clickCount: 1,
  });
}
export const point = (page, spot) => page.chrome.send('Input.dispatchMouseEvent', {
  type: 'mouseMoved', x: spot[0], y: spot[1], button: 'none', buttons: 0,
});

const KEYS = {
  shift: { code: 'ShiftLeft', key: 'Shift', windowsVirtualKeyCode: 16 },
  space: { code: 'Space', key: ' ', windowsVirtualKeyCode: 32 },
  1: { code: 'Digit1', key: '1', windowsVirtualKeyCode: 49 },
  2: { code: 'Digit2', key: '2', windowsVirtualKeyCode: 50 },
  w: { code: 'KeyW', key: 'w', windowsVirtualKeyCode: 87 },
  a: { code: 'KeyA', key: 'a', windowsVirtualKeyCode: 65 },
  s: { code: 'KeyS', key: 's', windowsVirtualKeyCode: 83 },
  d: { code: 'KeyD', key: 'd', windowsVirtualKeyCode: 68 },
};
export const key = (page, name, down) => page.chrome.send('Input.dispatchKeyEvent', {
  type: down ? 'rawKeyDown' : 'keyUp', ...KEYS[name],
});

// The two ways of asking for an attack: Shift with the buttons, or keys 1 and 2.
export const BY = {
  buttons: {
    async sweepDown(page) { await key(page, 'shift', true); await mouse(page, 'mousePressed', 'left'); },
    async sweepUp(page) { await mouse(page, 'mouseReleased', 'left'); await key(page, 'shift', false); },
    flareDown: (page) => mouse(page, 'mousePressed', 'right'),
    flareUp: (page) => mouse(page, 'mouseReleased', 'right'),
  },
  keys: {
    sweepDown: (page) => key(page, '1', true),
    sweepUp: (page) => key(page, '1', false),
    flareDown: (page) => key(page, '2', true),
    flareUp: (page) => key(page, '2', false),
  },
};

// --- pictures ----------------------------------------------------------------

// Where a spot of the ground (rules' units) is on the canvas.
export function onScreen(at, x, y, high = 0) {
  const m = at.matrix;
  const [wx, wz] = [(x - ARENA / 2) / UNIT, (y - ARENA / 2) / UNIT];
  const part = (row) => m[row] * wx + m[row + 4] * high + m[row + 8] * wz + m[row + 12];
  return [(part(0) / part(3) + 1) / 2 * WIDTH, (1 - part(1) / part(3)) / 2 * HEIGHT];
}

export async function shot(page, clip) {
  const got = await page.chrome.send('Page.captureScreenshot', { format: 'png', ...(clip ? { clip } : {}) });
  return got.data;
}

// Bob and what is round him.
export async function crop(page) {
  const [x, y] = onScreen(page.at(), page.at().drawnX, page.at().drawnY, 1);
  return shot(page, { x: Math.round(x - CROP[0] / 2), y: Math.round(y - CROP[1] / 2), width: CROP[0],
    height: CROP[1], scale: 1 });
}

// The share of his body's pixels a movement's press must change (with the
// movement left undrawn, at most 11 in 100), and the green an attack's press
// must add. With the attack left undrawn it adds none standing, 1 in 100 while
// running and 8 while turning, where the swing's half speed changes his hop.
export const CHANGED = 0.2;
export const ADDED = { standing: 0.03, running: 0.15, turning: 0.15 };

// His green pixels, placed against his own spot of the screen, so that neither
// the camera's move nor the ink of an attack or a click counts. With `reach` 3
// only his body is left, without the thin green lines (his edge, the shapes
// behind a dash, the sword's); with 0 the sword's edge counts too, which is how
// an attack's answer is told.
export async function green(page, reach) {
  const at = page.at();
  const [sx, sy] = onScreen(at, at.drawnX, at.drawnY);
  return page.chrome.run(`(async (text, left, top, reach) => {
    const image = await createImageBitmap(new Blob([Uint8Array.from(atob(text), (c) => c.charCodeAt(0))],
      { type: 'image/png' }));
    const canvas = new OffscreenCanvas(image.width, image.height);
    const paint = canvas.getContext('2d');
    paint.drawImage(image, 0, 0);
    const [w, h] = [240, 240];
    const got = paint.getImageData(left, top, w, h);
    const green = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i += 1) {
      const [r, g, b] = [got.data[4 * i], got.data[4 * i + 1], got.data[4 * i + 2]];
      green[i] = g > 80 && g > r * 1.6 && g > b * 1.3 ? 1 : 0;
    }
    const thick = [];
    for (let y = reach; y < h - reach; y += 1) {
      for (let x = reach; x < w - reach; x += 1) {
        let all = true;
        for (let dy = -reach; all && dy <= reach; dy += 1) {
          for (let dx = -reach; all && dx <= reach; dx += 1) all = green[(y + dy) * w + x + dx] === 1;
        }
        if (all) thick.push(y * w + x);
      }
    }
    return thick;
  })(${JSON.stringify(await shot(page))}, ${Math.round(sx) - 120}, ${Math.round(sy) - 190}, ${reach})`);
}

// The share of the two pictures' green pixels that only one of them has.
export function differ(a, b) {
  const one = new Set(a);
  const both = b.filter((p) => one.has(p)).length;
  const either = a.length + b.length - both;
  return either ? 1 - both / either : 0;
}

// The green that is in `b` and not in `a`, against `a`. The ink of an attack's
// arc can only take green away, so this counts what the attack itself drew.
export function added(a, b) {
  const one = new Set(a);
  return a.length ? b.filter((p) => !one.has(p)).length / a.length : 0;
}

// Saving, into the folder `out`.
export const saver = (out) => (name, data) => {
  writeFileSync(`${out}/${name}.png`, Buffer.from(data, 'base64'));
  console.log(`picture ${out}/${name}.png`);
};

// Rows of pictures, each with its name, put together in the page.
export async function join(page, rows, scale) {
  return page.chrome.run(`(async (rows) => {
    const picture = async (data) => createImageBitmap(new Blob([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))],
      { type: 'image/png' }));
    const [w, h] = [${CROP[0]} * ${scale}, ${CROP[1]} * ${scale}];
    const sheet = new OffscreenCanvas(w * Math.max(...rows.map((r) => r[1].length)), h * rows.length);
    const paint = sheet.getContext('2d');
    for (let j = 0; j < rows.length; j += 1) {
      const [name, pictures] = rows[j];
      for (let i = 0; i < pictures.length; i += 1) paint.drawImage(await picture(pictures[i]), i * w, j * h, w, h);
      paint.fillStyle = '#000';
      paint.fillRect(0, j * h, 9 * name.length + 12, 22);
      paint.fillStyle = '#fff';
      paint.font = '15px sans-serif';
      paint.fillText(name, 6, j * h + 16);
      paint.fillRect(0, j * h + h - 2, sheet.width, 2);
    }
    const bytes = new Uint8Array(await (await sheet.convertToBlob({ type: 'image/png' })).arrayBuffer());
    let text = '';
    for (let i = 0; i < bytes.length; i += 32768) text += String.fromCharCode(...bytes.subarray(i, i + 32768));
    return btoa(text);
  })(${JSON.stringify(rows)})`);
}

async function withChrome(run) {
  const chrome = await startChrome({ args: [`--window-size=${WIDTH},${HEIGHT + 200}`] });
  try {
    await run(chrome);
    report('errors', chrome.errors.length === 0, chrome.errors.join(' | ') || 'none');
  } finally {
    await chrome.close();
  }
}

// Runs the case asked for on the command line: builds, empties `out`, serves
// build/web and exits 1 if anything failed.
export async function runCase(cases, script, out) {
  const asked = process.argv[2];
  if (!Object.hasOwn(cases, asked ?? '')) {
    console.error(`use: node tools/${script} ${Object.keys(cases).join('|')}`);
    process.exit(1);
  }
  const built = spawnSync('bash', ['tools/build.sh'], { cwd: ROOT, stdio: 'inherit' });
  if (built.status !== 0) process.exit(1);
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  const server = await serve(`${ROOT}build/web`);
  try {
    await withChrome((chrome) => cases[asked](chrome, address(server)));
  } finally {
    server.close();
  }
  process.exitCode = failed === 0 ? 0 : 1;
}
