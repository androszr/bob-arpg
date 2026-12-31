// The dungeon, in Chrome. Builds first, serves build/web on 127.0.0.1 and starts
// Chrome with a throwaway profile inside build/.
//
//   node tools/check-dungeon.mjs play     number 1 twice gives one place and
//                                         number 2 another; a recording of
//                                         number 1 runs to the closing words;
//                                         N opens number 2, where he wears what he
//                                         wore at the finish; pictures of both
//   node tools/check-dungeon.mjs fall     with a find worn he falls among
//                                         enemies; the button held, the real
//                                         time until he moves again
//   node tools/check-dungeon.mjs looks    each look on its own number and in
//                                         the great hall: the floor stands out
//                                         from Bob, finds and ink, nothing is
//                                         green, a number twice gives one
//                                         picture, a level starts quickly, Bob
//                                         stands out in the Roots' water, what
//                                         stands along the walls is far brighter
//                                         than a bug, and a warning's ink stands
//                                         out beside the Comb's glowing cells
//   node tools/check-dungeon.mjs smooth [cellars|roots|comb]
//                                         the full hall in that look, or in all
//                                         three in turn: three runs, hidden: how
//                                         fast pictures are finished, not the
//                                         screen's rate (tools/smooth.mjs).
//                                         --take-the-screen after it opens a window
//                                         for three runs of 20 s and takes the
//                                         screen and keyboard: only the person
//                                         asks for that
//   node tools/check-dungeon.mjs events   the four counted events, nothing sent
//
// Exit 0 or 1.
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { screenAsked, startChrome, TAKE_SCREEN, unlessGone } from './chrome.mjs';
import { address, serve } from './serve.mjs';
import { smooth as measureSmooth } from './smooth.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const OUT = `${ROOT}build/dungeon-check`;
const UNIT = 1024;
const ARENA = 40 * UNIT;
const WIDTH = 1280;
const HEIGHT = 800;
const WHETSTONE = 7;
// docs/fight.md, "Falling and coming back": 60 ticks, 1.0 s. The clock sees a
// fall and the first step only when a picture is drawn, so the time read may be
// some pictures out.
const FALL_TICKS = 60;
const FALL_MS = 1000;
const GRAIN_MS = 50;
const PLAN_MS = 2000;

const wait = (ms) => new Promise((done) => setTimeout(done, ms));

let failed = 0;
function report(name, ok, detail) {
  if (!ok) failed += 1;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}: ${detail}`);
}

// The read-out of src/web/scene.blood; the dungeon's seven numbers are last.
function decode(a) {
  if (a[0] !== 2) throw new Error(`the read-out has version ${a[0]}, this check reads 2`);
  const count = a[42];
  const enemies = [];
  for (let i = 0; i < count; i += 1) {
    const [id, kind, x, y, life] = a.slice(43 + 5 * i, 48 + 5 * i);
    enemies.push({ id, kind, x, y, life });
  }
  const places = 43 + 5 * count + 12;
  const worn = a.slice(places + 1, places + 1 + a[places]);
  const [number, finished, lamps, falls, low, high, doneAt] = a.slice(-7);
  return {
    enemies, worn, number, finished: finished === 1, lamps, falls, doneAt, tick: a[1], x: a[2], y: a[3],
    matrix: a.slice(12, 28), width: a[30], height: a[31], state: a[36],
    place: (BigInt(high) * 4294967296n + BigInt(low)).toString(16).padStart(16, '0'),
  };
}

// Where a spot of the ground (rules' units) is on the canvas, held inside it.
function onScreen(at, x, y) {
  const m = at.matrix;
  const [wx, wz] = [(x - ARENA / 2) / UNIT, (y - ARENA / 2) / UNIT];
  const part = (row) => m[row] * wx + m[row + 8] * wz + m[row + 12];
  const held = (v, most) => Math.max(5, Math.min(most - 5, v));
  return [held((part(0) / part(3) + 1) / 2 * at.width, at.width),
    held((1 - part(1) / part(3)) / 2 * at.height, at.height)];
}

const mouse = (chrome) => (type, [x, y]) => chrome.send('Input.dispatchMouseEvent', {
  type, x, y, button: type === 'mouseMoved' ? 'none' : 'left', buttons: type === 'mousePressed' ? 1 : 0,
  clickCount: 1,
});

async function click(chrome, spot) {
  const send = mouse(chrome);
  await send('mouseMoved', spot);
  await send('mousePressed', spot);
  await send('mouseReleased', spot);
}

async function press(chrome, code, text, number) {
  for (const type of ['rawKeyDown', 'keyUp']) {
    await chrome.send('Input.dispatchKeyEvent', { type, code, key: text, windowsVirtualKeyCode: number });
  }
}

async function open(chrome, base, query) {
  await chrome.goto(`${base}${query}`);
  await unlessGone(chrome.run('window.ready'), chrome.gone);
}

// Opens a page and draws it from here, a tick at a time or `n`.
async function stopped(chrome, base, query) {
  await open(chrome, base, query);
  await chrome.run(`(window.game.stop(), window.game.setSize(${WIDTH}, ${HEIGHT}), window.clockMs = 0, window.game.draw(0))`);
  return async (n = 1, ms = 1000 / 60) => decode(await chrome.run(`(() => {
    for (let i = 0; i < ${n}; i += 1) { window.clockMs += ${ms}; window.game.draw(window.clockMs); }
    return window.game.state();
  })()`));
}

async function picture(chrome, name) {
  const shot = await chrome.send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(`${OUT}/${name}.png`, Buffer.from(shot.data, 'base64'));
  console.log(`picture ${OUT}/${name}.png`);
}

const recording = (number) => readFileSync(`${ROOT}replays/dungeon-${number}.json`, 'utf8');

// Plays a recording in the page to its closing words; answers the last read-out.
async function playThrough(chrome, draw, number) {
  const taken = await chrome.run(`window.game.play(${JSON.stringify(recording(number))})`);
  if (!taken) throw new Error(`the page would not play replays/dungeon-${number}.json`);
  const { ticks } = JSON.parse(recording(number));
  let at = await draw(1);
  // A hit holds the ticks back for a moment, so count the ticks, not pictures.
  for (let tries = 0; !at.finished && at.tick < ticks && tries < 100; tries += 1) at = await draw(60, 80);
  return draw(2);
}

// The finds in his places, whatever their order.
const wearing = (at) => at.worn.filter((no) => no > 0).sort((a, b) => a - b).join(',');

const summary = () => "document.getElementById('summary').hidden ? '' : document.getElementById('summary').textContent";

async function play(base) {
  const chrome = await startChrome({ args: [`--window-size=${WIDTH},${HEIGHT + 200}`] });
  try {
    let draw = await stopped(chrome, base, '?dungeon=1');
    const first = await draw(30);
    await picture(chrome, 'dungeon-1');
    draw = await stopped(chrome, base, '?dungeon=1');
    const again = await draw(30);
    draw = await stopped(chrome, base, '?dungeon=2');
    const second = await draw(30);
    await picture(chrome, 'dungeon-2');
    report('1 number 1 twice gives one place, number 2 another',
      first.number === 1 && second.number === 2 && first.place === again.place && first.place !== second.place,
      `1: ${first.place}, 1 again: ${again.place}, 2: ${second.place}`);

    draw = await stopped(chrome, base, '?dungeon=999999999');
    const held = await draw(1);
    const shown = await chrome.run('location.search');
    report('2 a number out of range opens number 1', held.number === 1 && shown === '?dungeon=1',
      `opened ${held.number}, address ${shown}`);

    draw = await stopped(chrome, base, '?dungeon=1');
    const made = await chrome.run(`(() => {
      const from = performance.now();
      window.game.play(${JSON.stringify(recording(1))});
      return performance.now() - from;
    })()`);
    // docs/fight.md aims at 2.0 ms; this also reads the recording.
    console.log(`making a dungeon from a recording took ${made.toFixed(1)} ms`);
    const end = await playThrough(chrome, draw, 1);
    const words = await chrome.run(summary());
    await picture(chrome, 'finished');
    report('3 a recording of number 1 runs to the closing words',
      end.finished && end.number === 1 && words.includes('Dungeon 1 finished') && words.includes('Kills '),
      words.replaceAll('\n', ' | ') || 'no words');

    await press(chrome, 'KeyN', 'n', 78);
    const next = await draw(10);
    const address2 = await chrome.run('location.search');
    const left = await chrome.run(summary());
    report('4 N opens number 2',
      next.number === 2 && !next.finished && next.place === second.place && address2 === '?dungeon=2' && left === '',
      `number ${next.number}, address ${address2}, place ${next.place}`);
    report('5 what he wore at the finish he wears in number 2', wearing(end) !== '' && wearing(next) === wearing(end),
      `at the finish ${wearing(end) || 'nothing'}, in number 2 ${wearing(next) || 'nothing'}`);
    report('errors', chrome.errors.length === 0, chrome.errors.join(' | ') || 'none');
  } finally {
    await chrome.close();
  }
}

// Watches the page's own pictures: when he is first down, and when he first
// moves after standing again.
const WATCH = `(() => {
  window.fall = { at: null, tick: null, stood: null, moved: null, movedTick: null };
  const look = () => {
    const a = window.game.state();
    const [tick, x, y, state] = [a[1], a[2], a[3], a[36]];
    const f = window.fall;
    if (f.at === null && state !== 0) { f.at = performance.now(); f.tick = tick; }
    if (f.at !== null && state === 2 && f.stood === null) f.stood = { x, y };
    if (f.stood && state === 0 && f.moved === null && (x !== f.stood.x || y !== f.stood.y)) {
      f.moved = performance.now();
      f.movedTick = tick;
    }
    if (f.moved === null) requestAnimationFrame(look);
  };
  requestAnimationFrame(look);
})()`;

async function fall(base) {
  const chrome = await startChrome({ args: [`--window-size=${WIDTH},${HEIGHT + 200}`] });
  try {
    await open(chrome, base, `?dungeon=1&seed=1&worn=${WHETSTONE}`);
    await chrome.run(`(window.game.setSize(${WIDTH}, ${HEIGHT}))`);
    await wait(500);
    const state = async () => decode(await chrome.run('window.game.state()'));
    const lamp = await state();
    await chrome.run(WATCH);
    const far = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

    // To the nearest pack with real clicks, on the ground beside it, so that he
    // strikes at nothing; then he stands.
    let at = lamp;
    let among = false;
    for (let tries = 0; tries < 200 && !among; tries += 1) {
      at = await state();
      const near = [...at.enemies].sort((a, b) => far(at, a) - far(at, b));
      if (near.filter((e) => far(at, e) < 2.5 * UNIT).length >= 4) {
        among = true;
      } else if (near.length) {
        const spot = near[Math.min(3, near.length - 1)];
        const long = far(at, spot) || 1;
        await click(chrome, onScreen(at, spot.x + (at.x - spot.x) / long * 1.6 * UNIT,
          spot.y + (at.y - spot.y) / long * 1.6 * UNIT));
        await wait(250);
      }
    }
    report('1 he stands among enemies with a find', among && at.worn[0] === WHETSTONE,
      `${at.enemies.filter((e) => far(at, e) < 2.5 * UNIT).length} within 2.5 m, worn ${at.worn.join(',')}`);

    let fallen = false;
    for (let tries = 0; tries < 6000 && !fallen; tries += 1) {
      fallen = await chrome.run('window.fall.at !== null');
      if (!fallen) await wait(10);
    }
    if (!fallen) {
      report('2 he falls', false, 'he never fell');
      return;
    }
    // The button held from the fall on, over a spot to his side.
    const send = mouse(chrome);
    const spot = [WIDTH / 2 + 260, HEIGHT / 2];
    await send('mouseMoved', spot);
    await send('mousePressed', spot);
    let seen = null;
    for (let tries = 0; tries < 500 && !seen?.moved; tries += 1) {
      await wait(20);
      seen = await chrome.run('window.fall');
    }
    await send('mouseReleased', spot);
    const after = await state();
    const ms = seen?.moved ? seen.moved - seen.at : Infinity;
    const ticks = seen?.moved ? seen.movedTick - seen.tick : Infinity;
    report('2 back in play', ms <= Math.min(PLAN_MS, FALL_MS + GRAIN_MS) && ticks <= FALL_TICKS,
      `${Math.round(ms)} ms (${ticks} ticks) from the last blow to his first movement; the limit is `
        + `${FALL_MS} ms (${FALL_TICKS} ticks), read to within ${GRAIN_MS} ms`);
    report('3 at the last lit lamp', seen?.stood !== null && seen.stood.x === lamp.x && seen.stood.y === lamp.y
      && after.falls === 1, `stood at ${seen?.stood?.x},${seen?.stood?.y}; the lamp is at ${lamp.x},${lamp.y}`);
    report('4 the find still held', after.worn[0] === WHETSTONE, `worn ${after.worn.join(',')}`);
    report('errors', chrome.errors.length === 0, chrome.errors.join(' | ') || 'none');
  } finally {
    await chrome.close();
  }
}

// --- smooth ----------------------------------------------------------------

let takeScreen = false;
const LOOKS = { cellars: 1, roots: 2, comb: 3 };
let smoothLooks = Object.keys(LOOKS);
const smooth = async (base) => {
  for (const name of smoothLooks) {
    console.log(`--- the great hall in the look of the ${name}`);
    await measureSmooth(base, {
      scene: '?dungeon=1&seed=1&measure=1', look: LOOKS[name], onScreen: takeScreen,
      report: (what, ok, detail) => report(`${name} ${what}`, ok, detail),
    });
  }
};

// --- looks -----------------------------------------------------------------

const palette = () => readFileSync(`${ROOT}src/web/palette.blood`, 'utf8');
const value = (name) => {
  const found = palette().match(new RegExp(`^pub const ${name}: \\[f32; 3\\] = \\[([^\\]]+)\\]`, 'm'));
  if (!found) throw new Error(`palette.blood has no ${name}`);
  return found[1].split(',').map(Number);
};
const light = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const luminance = ([r, g, b]) => 0.2126 * light(r) + 0.7152 * light(g) + 0.0722 * light(b);
const contrast = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
// src/web/bob.blood: the green of his body.
const BOB_GREEN = [46, 125, 58].map((v) => v / 255);
const MOST_GREEN = 50;
const MOST_MS = 100;
const NEAR_METRES = 5;
// The fight and Bob left out, and then the ground too (INPUT_SHOW).
const PLACE = 9;
const BARE = 25;

// Put into the page: pictures at a standing clock, and what they hold.
const LOOKING = `(() => {
  const game = window.game;
  const gl = game.context();
  const [W, H] = [${WIDTH}, ${HEIGHT}];
  const read = () => {
    const out = new Uint8Array(W * H * 4);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, out);
    return out;
  };
  let t = 0;
  const draw = () => {
    const from = performance.now();
    game.draw(t);
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    t += 1000 / 60;
    return performance.now() - from;
  };
  // The pieces as sent to the graphics, twelve numbers each (pieces.blood),
  // kept when the whole buffer is made, so that a kind of thing can be left out.
  const PIECES_BYTES = 6000 * 48;
  let pieces = null;
  const changed = gl.bufferSubData;
  // A look asked for later is written over the first one's pieces.
  gl.bufferSubData = function (target, offset, data, ...more) {
    if (pieces && gl.getParameter(gl.ARRAY_BUFFER_BINDING) === pieces.buffer) {
      const bytes = data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength);
      pieces.numbers.set(new Float32Array(bytes), offset / 4);
    }
    return changed.call(this, target, offset, data, ...more);
  };
  // The two 320 by 320 pictures of a level: the rock's heights, then the
  // distances (level.blood).
  const pictures = [];
  const texture = gl.texImage2D;
  gl.texImage2D = function (...args) {
    if (args[3] === 320 && args[4] === 320 && args[8]) pictures.push(args[8].slice());
    return texture.apply(this, args);
  };
  // For the pool reading's second run: the same place with no water in it.
  const source = gl.shaderSource;
  gl.shaderSource = function (shader, text) {
    return source.call(this, shader,
      window.dry ? text.replace('const float WATER = 1.0;', 'const float WATER = 0.0;') : text);
  };
  const made = gl.bufferData;
  gl.bufferData = function (target, data, ...more) {
    if (data && data.byteLength === PIECES_BYTES) {
      pieces = {
        buffer: gl.getParameter(gl.ARRAY_BUFFER_BINDING),
        numbers: new Float32Array(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength)),
      };
    }
    return made.call(this, target, data, ...more);
  };
  const put = (numbers) => {
    gl.bindBuffer(gl.ARRAY_BUFFER, pieces.buffer);
    changed.call(gl, gl.ARRAY_BUFFER, 0, numbers);
  };
  // A warning, planted as check-walls.mjs plants one: the game's own mesh and
  // shader, drawn into the scene just before it is resolved. No input can place
  // a bug, so this is how a ring or a charge is aimed.
  let plant = null;
  let scene = null;
  const use = gl.useProgram;
  gl.useProgram = function (program) {
    if (program && gl.getUniformLocation(program, 'u_lift')) scene = program;
    return use.call(this, program);
  };
  const places = gl.createBuffer();
  const which = (f) => {
    let [low, high, side, up, inner, outer] = [1e9, -1e9, 0, 0, 1e9, 0];
    for (let i = 0; i < f.length; i += 7) {
      [low, high] = [Math.min(low, f[i]), Math.max(high, f[i])];
      [side, up] = [Math.max(side, Math.abs(f[i + 2])), Math.max(up, Math.abs(f[i + 1]))];
      const out = Math.hypot(f[i], f[i + 2]);
      [inner, outer] = [Math.min(inner, out), Math.max(outer, out)];
    }
    if (low === 0 && high === 7 && Math.abs(side - 0.5) < 1e-6 && up < 0.011) return 'charge';
    if (up === 0 && Math.abs(inner - 0.88) < 1e-4 && Math.abs(outer - 1) < 1e-4 && low < -0.99) return 'ring';
    return null;
  };
  const planted = () => {
    const mesh = window.meshes.find((f) => which(f) === plant.what);
    if (!mesh) throw new Error('a mesh was not found: ' + plant.what);
    const corners = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, corners);
    gl.bufferData(gl.ARRAY_BUFFER, mesh, gl.STATIC_DRAW);
    const [read_, write] = [gl.getParameter(gl.READ_FRAMEBUFFER_BINDING), gl.getParameter(gl.DRAW_FRAMEBUFFER_BINDING)];
    gl.bindFramebuffer(gl.FRAMEBUFFER, read_);
    use.call(gl, scene);
    const at = (name) => gl.getUniformLocation(scene, name);
    // Not lifted over the walls: it lies on the floor.
    gl.uniform3f(at('u_lift'), 0, 0, 0);
    gl.uniform2f(at('u_squash'), 1, 1);
    gl.uniform3f(at('u_lean'), 0, Math.sin(0.7), Math.cos(0.7));
    gl.enable(gl.DEPTH_TEST);
    for (const [slot, size, offset] of [[0, 3, 0], [1, 3, 12], [2, 1, 24]]) {
      gl.enableVertexAttribArray(slot);
      gl.vertexAttribPointer(slot, size, gl.FLOAT, false, 28, offset);
      gl.vertexAttribDivisor(slot, 0);
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, places);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(plant.place), gl.DYNAMIC_DRAW);
    for (const [slot, size, offset] of [[3, 4, 0], [4, 2, 16]]) {
      gl.enableVertexAttribArray(slot);
      gl.vertexAttribPointer(slot, size, gl.FLOAT, false, 24, offset);
      gl.vertexAttribDivisor(slot, 1);
    }
    gl.drawArraysInstanced(gl.TRIANGLES, 0, mesh.length / 7, 1);
    gl.disable(gl.DEPTH_TEST);
    for (let slot = 0; slot <= 4; slot += 1) gl.disableVertexAttribArray(slot);
    gl.deleteBuffer(corners);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, read_);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, write);
  };
  const blit = gl.blitFramebuffer;
  gl.blitFramebuffer = function (...args) {
    if (plant) planted();
    return blit.apply(this, args);
  };
  window.looking = {
    // Where the Comb's glowing cells are, and which tiles are wall.
    glowing() {
      const out = [];
      for (let i = 0; i < pieces.numbers.length; i += 12) {
        const n = pieces.numbers;
        if (Math.abs(n[i + 9] - 2.3) < 0.02 && n[i + 4] > 0.4 && n[i + 4] < 0.5) out.push([n[i], n[i + 2]]);
      }
      const field = pictures[pictures.length - 1];
      const solid = Array.from({ length: 1600 }, (_, t) => {
        const [x, y] = [t % 40 * 8 + 4, Math.floor(t / 40) * 8 + 4];
        return field[4 * (y * 320 + x)] < 128;
      });
      return { cells: out, solid };
    },
    // Each warning planted on the ground: for each pair of a spot of its ink and
    // a spot of floor right beside it, the two colours, where the ink shows and
    // the floor is not hidden by a wall.
    beside(asked) {
      const shot = (mask, one) => {
        plant = one;
        game.input(13, mask, 0);
        game.draw(t);
        plant = null;
        return read();
      };
      const place = shot(${PLACE}, null);
      const bare = shot(${BARE}, null);
      const unwalled = shot(${PLACE} | 4, null);
      const apart = (a, b, i) => Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]),
        Math.abs(a[i + 2] - b[i + 2]));
      const index = ([x, y]) => {
        const [px, py] = [Math.round(x), H - 1 - Math.round(y)];
        return px < 0 || py < 0 || px >= W || py >= H ? -1 : 4 * (py * W + px);
      };
      const pairs = asked.map(({ what, place: at, spots }) => {
        const drawn = shot(${PLACE}, { what, place: at });
        const out = [];
        // The ink is a few pixels wide and lies 2 to 3 cm over the ground: its
        // pixel is the darkest one at the spot or beside it.
        const dark = (i) => {
          if (i < 0) return i;
          const sum = (k) => drawn[k] + drawn[k + 1] + drawn[k + 2];
          return [-1, 0, 1].flatMap((dy) => [-1, 0, 1].map((dx) => i + 4 * (dy * W + dx)))
            .filter((k) => k >= 0 && k < drawn.length).reduce((a, b) => (sum(b) < sum(a) ? b : a), i);
        };
        let unseen = 0;
        for (const [ink, floor] of spots) {
          const [i, f] = [dark(index(ink)), index(floor)];
          if (i < 0 || f < 0 || apart(drawn, place, f) > 8) continue;
          if (apart(place, bare, f) <= 8 || apart(place, unwalled, f) > 8) continue;
          // The ink's own spot is open floor too: no wall stands before it.
          if (apart(place, bare, i) <= 8 || apart(place, unwalled, i) > 8) continue;
          // Ink that hardly changes the floor there cannot be read: a failure.
          if (apart(drawn, place, i) <= 24) {
            unseen += 1;
            continue;
          }
          out.push([[drawn[i] / 255, drawn[i + 1] / 255, drawn[i + 2] / 255],
            [drawn[f] / 255, drawn[f + 1] / 255, drawn[f + 2] / 255]]);
        }
        return { out, unseen };
      });
      game.input(13, 0, 0);
      game.draw(t);
      return { pairs, error: gl.getError() };
    },
    // The colours of the pixels that are there only with the pieces of these
    // surfaces, in the picture without the fight and Bob.
    thing(surfaces) {
      if (!pieces) return null;
      const shot = () => {
        game.input(13, ${PLACE}, 0);
        game.draw(t);
        return read();
      };
      const whole = shot();
      const without = pieces.numbers.slice();
      for (let i = 0; i < without.length; i += 12) {
        // Its size, and a limb's two radii (the fourth and eighth numbers), so
        // that a limb does not only move its far end.
        if (surfaces.some((v) => Math.abs(without[i + 9] - v) < 0.02)) without.fill(0, i + 3, i + 8);
      }
      put(without);
      const bare = shot();
      put(pieces.numbers);
      game.input(13, 0, 0);
      game.draw(t);
      const out = [];
      for (let i = 0; i < whole.length; i += 4) {
        const apart = Math.max(Math.abs(whole[i] - bare[i]), Math.abs(whole[i + 1] - bare[i + 1]),
          Math.abs(whole[i + 2] - bare[i + 2]));
        if (apart > 24) out.push([whole[i] / 255, whole[i + 1] / 255, whole[i + 2] / 255]);
      }
      return out;
    },
    // The colour of the ground at each spot with the fight and Bob left out, or
    // null where no floor shows or a wall or its edge is in the way.
    ground(spots) {
      const shot = (mask) => {
        game.input(13, mask, 0);
        game.draw(t);
        return read();
      };
      const place = shot(${PLACE});
      const bare = shot(${BARE});
      const unwalled = shot(${PLACE} | 4);
      shot(0);
      const apart = (a, b, i) => Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]),
        Math.abs(a[i + 2] - b[i + 2]));
      return spots.map(([x, y]) => {
        const [px, py] = [Math.round(x), H - 1 - Math.round(y)];
        if (px < 0 || py < 0 || px >= W || py >= H) return null;
        const i = 4 * (py * W + px);
        if (apart(place, bare, i) <= 8 || apart(place, unwalled, i) > 8) return null;
        return [place[i] / 255, place[i + 1] / 255, place[i + 2] / 255];
      });
    },
    // The largest pool of the dungeon, and which tiles are wall.
    pools() {
      const [high, field] = pictures;
      const f = Math.fround;
      const fract = (v) => f(v - Math.floor(v));
      const hash = (x, y) => {
        let a = fract(f(x * f(123.34)));
        let b = fract(f(y * f(456.21)));
        const d = f(f(a * f(a + f(45.32))) + f(b * f(b + f(45.32))));
        a = f(a + d);
        b = f(b + d);
        return fract(f(a * b));
      };
      const mix = (a, b, t) => a + (b - a) * t;
      const soft = (t) => t * t * (3 - 2 * t);
      const noise = (x, y) => {
        const [i, j] = [Math.floor(x), Math.floor(y)];
        const [u, v] = [soft(x - i), soft(y - j)];
        return mix(mix(hash(i, j), hash(i + 1, j), u), mix(hash(i, j + 1), hash(i + 1, j + 1), u), v);
      };
      const wet = new Uint8Array(320 * 320);
      for (let j = 0; j < 320; j += 1) {
        for (let i = 0; i < 320; i += 1) {
          const [x, z, at] = [(i + 0.5) / 8 - 20, (j + 0.5) / 8 - 20, 4 * (j * 320 + i)];
          const wall = field[at] / 255 * 6 - 3;
          const gate = soft(Math.min(1, Math.max(0, (noise(x * 0.42 + 17, z * 0.42 + 17) - 0.45) / 0.17)));
          const wide = 0.72 * gate * (0.6 + 0.5 * noise(x * 1.6, z * 1.6));
          if (wide >= 0.02 && wall > 0 && wall < wide && high[at] === 0 && high[at + 1] === 0) wet[j * 320 + i] = 1;
        }
      }
      let best = [];
      let count = 0;
      for (let k = 0; k < wet.length; k += 1) {
        if (wet[k] !== 1) continue;
        count += 1;
        const patch = [k];
        wet[k] = 2;
        for (let n = 0; n < patch.length; n += 1) {
          for (const d of [1, -1, 320, -320]) {
            if (wet[patch[n] + d] === 1) {
              wet[patch[n] + d] = 2;
              patch.push(patch[n] + d);
            }
          }
        }
        if (patch.length > best.length) best = patch;
      }
      // Its middle: the spot of its own nearest the mean of them all.
      const mean = (of) => best.reduce((sum, q) => sum + of(q), 0) / best.length;
      const [mx, my] = [mean((q) => q % 320), mean((q) => Math.floor(q / 320))];
      const off = (q) => Math.hypot(q % 320 - mx, Math.floor(q / 320) - my);
      const middle = best.reduce((a, b) => (off(b) < off(a) ? b : a), best[0]);
      const solid = Array.from({ length: 1600 }, (_, t) => {
        const [x, y] = [t % 40 * 8 + 4, Math.floor(t / 40) * 8 + 4];
        return field[4 * (y * 320 + x)] < 128;
      });
      return {
        solid,
        largest: {
          count, spots: best, x: (middle % 320 + 0.5) / 8 - 20, z: (Math.floor(middle / 320) + 0.5) / 8 - 20,
        },
      };
    },
    draw: (n) => Array.from({ length: n }, draw),
    ask: (look) => game.input(32, look, 0),
    // The picture as played, as one number.
    mark() {
      game.input(13, 0, 0);
      game.draw(t);
      let h = 2166136261;
      for (const byte of read()) h = Math.imul(h ^ byte, 16777619);
      return h >>> 0;
    },
    // The middle brightness of the floor within reach of Bob, and the green
    // pixels of the place.
    measure(spots) {
      game.input(13, ${PLACE}, 0);
      game.draw(t);
      const place = read();
      game.input(13, ${BARE}, 0);
      game.draw(t);
      const bare = read();
      // Without the walls: where the floor looks the same, no wall nor drawn
      // edge is in the way.
      game.input(13, ${PLACE} | 4, 0);
      game.draw(t);
      const unwalled = read();
      game.input(13, 0, 0);
      game.draw(t);
      const floor = [];
      const open = [];
      for (const [x, y] of spots) {
        const [px, py] = [Math.round(x), H - 1 - Math.round(y)];
        if (px < 0 || py < 0 || px >= W || py >= H) continue;
        const i = 4 * (py * W + px);
        const apart = Math.max(Math.abs(place[i] - bare[i]), Math.abs(place[i + 1] - bare[i + 1]),
          Math.abs(place[i + 2] - bare[i + 2]));
        if (apart > 8) {
          floor.push([place[i] / 255, place[i + 1] / 255, place[i + 2] / 255]);
          const walled = Math.max(Math.abs(place[i] - unwalled[i]), Math.abs(place[i + 1] - unwalled[i + 1]),
            Math.abs(place[i + 2] - unwalled[i + 2]));
          if (walled <= 8) open.push(floor[floor.length - 1]);
        }
      }
      let green = 0;
      for (let i = 0; i < place.length; i += 4) {
        const [r, g, b] = [place[i], place[i + 1], place[i + 2]];
        const top = Math.max(r, g, b);
        const span = top - Math.min(r, g, b);
        // Clearly coloured: far enough from a grey to be seen as a colour.
        if (span < 24 || span < 0.2 * top) continue;
        const part = top === r ? ((g - b) / span) % 6 : top === g ? (b - r) / span + 2 : (r - g) / span + 4;
        const hue = (part * 60 + 360) % 360;
        if (hue >= 65 && hue <= 185) green += 1;
      }
      return { floor, open, green, error: gl.getError() };
    },
  };
})()`;

// Spots of the ground within reach of Bob, on the canvas.
function around(at) {
  const spots = [];
  for (let dx = -NEAR_METRES; dx <= NEAR_METRES; dx += 0.1) {
    for (let dz = -NEAR_METRES; dz <= NEAR_METRES; dz += 0.1) {
      // Beyond the arena is the dark, not floor.
      const inside = [at.x + dx * UNIT, at.y + dz * UNIT].every((v) => v >= 0 && v <= ARENA);
      if (inside && Math.hypot(dx, dz) <= NEAR_METRES) spots.push(onScreen(at, at.x + dx * UNIT, at.y + dz * UNIT));
    }
  }
  return spots;
}

// A page whose own loop never draws (looks() sees to that), so that every
// picture is one of ours at our clock and a number gives one picture.
async function looking(chrome, base, query) {
  await open(chrome, base, `${query}&seed=1`);
  await chrome.run(`(window.game.stop(), window.game.setSize(${WIDTH}, ${HEIGHT}))`);
  await chrome.run(LOOKING);
  await chrome.run('window.looking.draw(5)');
}

async function measured(chrome, name, where) {
  const at = decode(await chrome.run('window.game.state()'));
  const got = await chrome.run(`window.looking.measure(${JSON.stringify(around(at))})`);
  if (got.error !== 0) chrome.errors.push(`WebGL error ${got.error}`);
  const sorted = got.floor.map((c) => ({ c, l: luminance(c) })).sort((a, b) => a.l - b.l);
  const middle = sorted[Math.floor(sorted.length / 2)];
  const inkName = `${name.toUpperCase()}_INK`;
  // A charge's ring or wedge is ink, so the darkest floor near him has to stand
  // out against it too: the foot of a wall, in a shadow, under the pen. One spot
  // in a hundred is left out: a drawn edge or a speck on the way.
  const bared = got.open.map((c) => ({ c, l: luminance(c) })).sort((a, b) => a.l - b.l);
  const dark = bared[Math.floor(bared.length * 0.01)];
  const darkest = dark ? contrast(dark.l, luminance(value(inkName))) : 0;
  report(`${name} ${where}: a warning shows on the darkest floor`, bared.length > 500 && darkest >= 3,
    `darkest floor ${dark ? dark.c.map((v) => Math.round(v * 255)).join(',') : 'none'} of ${bared.length} spots; ink ${darkest.toFixed(2)} (at least 3)`);
  const against = [
    ['Bob', BOB_GREEN, 3], ['Pebble', value('PEBBLE_COLOUR'), 3], ['Shell', value('SHELL_COLOUR'), 3],
    ['Pearl', value('PEARL_COLOUR'), 3], ['ink', value(inkName), 8],
  ].map(([what, colour, least]) => ({ what, least, got: middle ? contrast(middle.l, luminance(colour)) : 0 }));
  report(`${name} ${where}: the floor stands out`, sorted.length > 500 && against.every((a) => a.got >= a.least),
    `middle floor ${middle ? middle.c.map((v) => Math.round(v * 255)).join(',') : 'none'} over ${sorted.length} spots; `
      + against.map((a) => `${a.what} ${a.got.toFixed(2)} (at least ${a.least})`).join(', '));
  report(`${name} ${where}: nothing but Bob is green`, got.green <= MOST_GREEN,
    `${got.green} green pixels of the place (at most ${MOST_GREEN})`);
}

// The pool reading. The pools of the whole dungeon are worked out from the
// pictures the game sends the graphics (distances and heights), by the formula
// of ROOTS_SURFACE (level_shaders.blood); that the spots read really are water
// is proven by drawing them once more with WATER at 0.
const POOL_STEP = 0.05;
const IN_WATER = 1.5;
// The dark spot under his feet (0.55 m) is in the ground with him away too.
const UNDER_HIM = 0.7;
// Within 6 m of him the floor is never darker than stands 3 to 1 against ink
// (level_shaders.blood): anything darker is deep rock, not floor.
const LEAST_FLOOR = 0.12;
// The fewest spots of the distance picture (1/64 m2 each) in the largest pool,
// the fewest readings in it, and of those the fewest that change without water;
// near him shallow water over lit mud often clips to the same colour. Outside
// the pool at most STRAY of the readings may change, or the formula is wrong.
const LEAST_POOL = 200;
const LEAST_WET = 150;
const LEAST_CHANGED = 50;
const STRAY = 0.1;
// How far a colour moves (of 255) where there is water.
const WATER_SHOWS = 6;

// Spots of the ground a step apart, `reach` metres round (x, y) in the rules' units.
function grid(at, reach, step) {
  const out = [];
  const steps = Math.floor(reach / step);
  for (let i = -steps; i <= steps; i += 1) {
    for (let j = -steps; j <= steps; j += 1) {
      const [x, y] = [at.x + i * step * UNIT, at.y + j * step * UNIT];
      if (Math.hypot(i, j) * step > reach || x < 0 || y < 0 || x > ARENA || y > ARENA) continue;
      out.push({ x, y, spot: onScreen(at, x, y) });
    }
  }
  return out;
}

const state = async (chrome) => decode(await chrome.run('window.game.state()'));

// The tiles to walk over from (x, y) to the tile of `to`, round the walls.
function way(solid, at, to) {
  const tile = (p) => Math.floor(p.y / UNIT) * 40 + Math.floor(p.x / UNIT);
  const [from, goal] = [tile(at), tile(to)];
  const back = new Map([[goal, goal]]);
  const queue = [goal];
  for (let n = 0; n < queue.length && !back.has(from); n += 1) {
    for (const d of [1, -1, 40, -40]) {
      const next = queue[n] + d;
      if (next >= 0 && next < 1600 && !solid[next] && !back.has(next)) {
        back.set(next, queue[n]);
        queue.push(next);
      }
    }
  }
  const out = [];
  for (let t = from; back.has(t) && t !== goal;) {
    t = back.get(t);
    out.push({ x: (t % 40 + 0.5) * UNIT, y: (Math.floor(t / 40) + 0.5) * UNIT });
  }
  return [...out, to];
}

// Walks him to `to` with the walking keys, which never strike a bug.
async function walkTo(chrome, solid, to) {
  const held = new Set();
  const key = (type, letter) => chrome.send('Input.dispatchKeyEvent',
    { type, code: `Key${letter}`, key: letter.toLowerCase(), windowsVirtualKeyCode: letter.charCodeAt(0) });
  const hold = async (wanted) => {
    for (const letter of [...held]) {
      if (!wanted.includes(letter)) { await key('keyUp', letter); held.delete(letter); }
    }
    for (const letter of wanted) {
      if (!held.has(letter)) { await key('rawKeyDown', letter); held.add(letter); }
    }
  };
  let at = await state(chrome);
  const points = way(solid, at, to);
  for (const [n, point] of points.entries()) {
    const near = n + 1 === points.length ? 0.15 : 0.45;
    for (let tries = 0; tries < 60 && Math.hypot(at.x - point.x, at.y - point.y) > near * UNIT; tries += 1) {
      const [from, toward] = [onScreen(at, at.x, at.y), onScreen(at, point.x, point.y)];
      const [dx, dy] = [toward[0] - from[0], toward[1] - from[1]];
      const long = Math.hypot(dx, dy) || 1;
      await hold([...(dx / long > 0.38 ? ['D'] : dx / long < -0.38 ? ['A'] : []),
        ...(dy / long > 0.38 ? ['S'] : dy / long < -0.38 ? ['W'] : [])]);
      await chrome.run(`window.looking.draw(${Math.hypot(at.x - point.x, at.y - point.y) > UNIT ? 4 : 1})`);
      at = await state(chrome);
    }
  }
  await hold([]);
  await chrome.run('window.looking.draw(90)');
  return state(chrome);
}

// He walks, in a fight that cannot harm him, to the middle of the largest pool
// of dungeon 2, and the ground round him is read; `dry` draws it without water.
async function poolRun(chrome, base, dry) {
  await open(chrome, base, '?dungeon=2&measure=1&seed=1');
  await chrome.run(`(window.game.stop(), window.game.setSize(${WIDTH}, ${HEIGHT}), window.dry = ${dry})`);
  await chrome.run(LOOKING);
  await chrome.run('window.looking.draw(5)');
  const found = await chrome.run('window.looking.pools()');
  const pool = found.largest;
  const to = { x: (pool.x + 20) * UNIT, y: (pool.z + 20) * UNIT };
  const at = await walkTo(chrome, found.solid, to);
  const near = grid(at, IN_WATER, POOL_STEP);
  const colours = await chrome.run(`window.looking.ground(${JSON.stringify(near.map((s) => s.spot))})`);
  if (!dry) await picture(chrome, 'roots-pool');
  return { pool, at, to, near, colours };
}

async function atPool(chrome, base) {
  const wet = await poolRun(chrome, base, false);
  const dry = await poolRun(chrome, base, true);
  const { pool, at, to, near, colours } = wet;
  const off = Math.hypot(at.x - to.x, at.y - to.y) / UNIT;
  report('roots: he stands in the largest pool', pool.spots.length >= LEAST_POOL && off <= 0.8
    && dry.at.x === at.x && dry.at.y === at.y,
  `the largest of ${pool.count} pools has ${pool.spots.length} spots (at least ${LEAST_POOL}); `
    + `${off.toFixed(2)} m from its middle (at most 0.8)`);
  const inPool = new Set(pool.spots);
  const spotOf = (s) => Math.floor(s.y / UNIT * 8) * 320 + Math.floor(s.x / UNIT * 8);
  const floor = [];
  const water = [];
  let changed = 0;
  let stray = 0;
  let outside = 0;
  for (const [n, s] of near.entries()) {
    const c = colours[n];
    if (!c || Math.hypot(s.x - at.x, s.y - at.y) <= UNDER_HIM * UNIT || luminance(c) < LEAST_FLOOR) continue;
    floor.push(c);
    const other = dry.colours[n];
    const moved = other !== null && c.some((v, i) => Math.abs(v - other[i]) * 255 >= WATER_SHOWS);
    if (inPool.has(spotOf(s))) {
      water.push(c);
      if (moved) changed += 1;
    } else {
      outside += 1;
      if (moved) stray += 1;
    }
  }
  const against = (list) => {
    const sorted = list.map((c) => luminance(c)).sort((a, b) => a - b);
    return sorted.length ? contrast(sorted[Math.floor(sorted.length / 2)], luminance(BOB_GREEN)) : 0;
  };
  report('roots: the spots read as water are water', water.length >= LEAST_WET && changed >= LEAST_CHANGED
    && stray <= STRAY * outside,
  `${changed} of ${water.length} readings in the pool change without water (at least ${LEAST_CHANGED} of ${LEAST_WET}), `
    + `${stray} of ${outside} outside it (at most one in ${1 / STRAY})`);
  report('roots: Bob stands out in the water', floor.length > 800 && against(floor) >= 3 && against(water) >= 3,
    `within ${IN_WATER} m: floor ${against(floor).toFixed(2)} over ${floor.length} spots, `
      + `the water's ${against(water).toFixed(2)} over ${water.length} (each at least 3)`);
}

// What stands along the walls of a level, by the surfaces of its pieces
// (pieces.blood), and the fewest pixels of each that have to be seen in all.
const THINGS = {
  cellars: [['barrels', [1.2]], ['jars', [1.3]], ['candles', [1.35, 2.3]], ['rubble', [2.2]]],
  roots: [['reeds', [1.3]], ['pebbles', [1.35]]],
  comb: [['eggs', [1.45]], ['run wax and stumps', [1.35]], ['cell bottoms', [1.2]]],
};
const LEAST_THING = 200;
// src/web/palette.blood, INK: a bug is drawn in it.
const BUG_INK = [0.035, 0.035, 0.035];

// Each thing along the walls is never dark like a bug: its middle brightness is
// at least twice a bug's ink, over the starts of three dungeons and the hall.
async function alongWalls(chrome, base, name) {
  const things = THINGS[name];
  const look = LOOKS[name];
  const seen = things.map(() => []);
  for (const query of [`?dungeon=${look}`, `?dungeon=${look + 3}`, `?dungeon=${look + 6}`, '?dungeon=1&measure=1']) {
    await looking(chrome, base, query);
    await chrome.run(`(window.looking.ask(${look}), window.looking.draw(5))`);
    for (const [at, [, surfaces]] of things.entries()) {
      const got = await chrome.run(`window.looking.thing(${JSON.stringify(surfaces)})`);
      if (got === null) throw new Error('the pieces were not seen on their way to the graphics');
      for (const colour of got) seen[at].push(luminance(colour));
    }
  }
  const ink = luminance(BUG_INK);
  for (const [at, [what]] of things.entries()) {
    const sorted = seen[at].sort((a, b) => a - b);
    const middle = sorted[Math.floor(sorted.length / 2)] ?? 0;
    report(`${name}: ${what} along the walls are not dark like a bug`,
      sorted.length >= LEAST_THING && middle >= 2 * ink,
      `${sorted.length} pixels (at least ${LEAST_THING}), middle ${(middle / ink).toFixed(1)} times a bug's ink (at least 2)`);
  }
}

// A beetle's charge line and an ant's warning ring (src/web/foes.blood), planted
// on the ground beside glowing cells of the great hall: the ink of each against
// the floor right beside it, all along, within reach of Bob.
const CELL_REACH = 5.5;
const INK_REACH = 6;
const RING_SIZE = 0.65;
const LEAST_PAIRS = 300;

async function besideGlow(chrome, base) {
  await looking(chrome, base, '?dungeon=1&measure=1');
  await chrome.run(`(window.looking.ask(${LOOKS.comb}), window.looking.draw(5))`);
  const at = await state(chrome);
  const { cells, solid } = await chrome.run('window.looking.glowing()');
  const [bx, bz] = [at.x / UNIT - 20, at.y / UNIT - 20];
  const floor = (x, z) => x > -20 && z > -20 && x < 20 && z < 20 && !solid[Math.floor(z + 20) * 40 + Math.floor(x + 20)];
  const spot = (x, z) => onScreen(at, (x + 20) * UNIT, (z + 20) * UNIT);
  const near = (x, z) => Math.hypot(x - bx, z - bz) <= INK_REACH;
  const asked = [];
  let used = 0;
  for (const [cx, cz] of cells) {
    if (Math.hypot(cx - bx, cz - bz) > CELL_REACH) continue;
    // The way from the cell out onto the floor.
    const way = [[1, 0], [-1, 0], [0, 1], [0, -1]].find(([x, z]) => floor(cx + x * 0.8, cz + z * 0.8));
    if (!way) continue;
    used += 1;
    const [ox, oz] = way;
    const [rx, rz] = [cx + ox * (RING_SIZE + 0.3), cz + oz * (RING_SIZE + 0.3)];
    const ring = [];
    for (let a = 0; a < 2 * Math.PI; a += 0.05) {
      const on = (r) => [rx + Math.cos(a) * r, rz + Math.sin(a) * r];
      for (const beside of [RING_SIZE * 1.12, RING_SIZE * 0.76]) {
        const [ink, by] = [on(RING_SIZE * 0.94), on(beside)];
        if (near(...ink) && floor(...by)) ring.push([spot(...ink), spot(...by)]);
      }
    }
    asked.push({ what: 'ring', place: [rx, rz, 1, 0, RING_SIZE, 0.03], spots: ring });
    // The line runs along the wall, its near edge 0.4 m from the cell's middle.
    const [ux, uz] = [Math.abs(oz), Math.abs(ox)];
    const [sx, sz] = [cx + ox * 0.9 - ux * 3.5, cz + oz * 0.9 - uz * 3.5];
    const line = [];
    for (let along = 0.1; along < 6.9; along += 0.08) {
      const on = (across) => [sx + ux * along - uz * across, sz + uz * along + ux * across];
      for (const edge of [-1, 1]) {
        for (const beside of [0.57, 0.37]) {
          const [ink, by] = [on(edge * 0.47), on(edge * beside)];
          if (near(...ink) && floor(...by)) line.push([spot(...ink), spot(...by)]);
        }
      }
    }
    asked.push({ what: 'charge', place: [sx, sz, ux, uz, 1, 0.02], spots: line });
  }
  const got = await chrome.run(`window.looking.beside(${JSON.stringify(asked)})`);
  if (got.error !== 0) chrome.errors.push(`WebGL error ${got.error}`);
  for (const what of ['ring', 'charge']) {
    const mine = got.pairs.filter((_, i) => asked[i].what === what);
    const all = mine.flatMap((one) => one.out);
    const unseen = mine.reduce((n, one) => n + one.unseen, 0);
    const least = all.reduce((low, [ink, by]) => Math.min(low, contrast(luminance(by), luminance(ink))), Infinity);
    report(`comb: a ${what === 'ring' ? "warning's ring" : "beetle's charge line"} shows beside a glowing cell`,
      used >= 2 && all.length >= LEAST_PAIRS && unseen === 0 && least >= 3,
      `${used} cells (at least 2), ${all.length} spots (at least ${LEAST_PAIRS}), ${unseen} where the ink does not show (none); least ${least.toFixed(2)} against the floor beside it (at least 3)`);
  }
}

// The longest of the ten pictures after a level starts: the look is sent again.
async function started(chrome, name, look, back) {
  await chrome.run(`(window.looking.ask(${look % 3 + 1}), window.looking.draw(3), window.looking.ask(${back}))`);
  const times = await chrome.run('window.looking.draw(10)');
  const worst = Math.max(...times);
  report(`${name}: a level starts quickly`, worst < MOST_MS,
    `longest of ten pictures ${worst.toFixed(1)} ms (under ${MOST_MS})`);
}

async function looks(base) {
  const chrome = await startChrome({ args: [`--window-size=${WIDTH},${HEIGHT}`] });
  try {
    await chrome.send('Emulation.setDeviceMetricsOverride',
      { width: WIDTH, height: HEIGHT, deviceScaleFactor: 1, mobile: false });
    await chrome.send('Page.addScriptToEvaluateOnNewDocument', { source: 'window.requestAnimationFrame = () => 0;' });
    // The meshes the game sends, kept for the planted warnings.
    await chrome.send('Page.addScriptToEvaluateOnNewDocument', { source: `(() => {
      window.meshes = [];
      const send = WebGL2RenderingContext.prototype.bufferData;
      WebGL2RenderingContext.prototype.bufferData = function (target, data, usage, ...more) {
        if (usage === this.STATIC_DRAW && data.byteLength % 28 === 0) {
          window.meshes.push(new Float32Array(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength)));
        }
        return send.call(this, target, data, usage, ...more);
      };
    })()` });
    const marks = {};
    for (const [name, look] of Object.entries(LOOKS)) {
      await looking(chrome, base, `?dungeon=${look}`);
      marks[look] = await chrome.run('window.looking.mark()');
      await picture(chrome, name);
      await measured(chrome, name, `on number ${look}`);
      await started(chrome, name, look, 0);
      await looking(chrome, base, `?dungeon=${look}`);
      const again = await chrome.run('window.looking.mark()');
      report(`${name}: the same number gives the same picture`, again === marks[look], `${marks[look]} and ${again}`);
      await looking(chrome, base, '?dungeon=1&measure=1');
      await chrome.run(`(window.looking.ask(${look}), window.looking.draw(5))`);
      await picture(chrome, `${name}-hall`);
      await measured(chrome, name, 'in the great hall');
      await started(chrome, `${name} great hall`, look, look);
    }
    await alongWalls(chrome, base, 'cellars');
    await alongWalls(chrome, base, 'roots');
    await alongWalls(chrome, base, 'comb');
    await atPool(chrome, base);
    await besideGlow(chrome, base);
    await looking(chrome, base, '?dungeon=4');
    const fourth = await chrome.run('window.looking.mark()');
    await picture(chrome, 'dungeon-4');
    report('number 4 differs from number 1', fourth !== marks[1], `${marks[1]} and ${fourth}`);
    await looking(chrome, base, '?arena=1&seed=1');
    await picture(chrome, 'arena');
    report('errors', chrome.errors.length === 0, chrome.errors.join(' | ') || 'none');
  } finally {
    await chrome.close();
  }
}

// --- events -----------------------------------------------------------------

async function events(base) {
  const chrome = await startChrome({ args: [`--window-size=${WIDTH},${HEIGHT + 200}`] });
  try {
    const asked = [];
    chrome.listen((method, params) => {
      if (method === 'Network.requestWillBeSent') asked.push(params.request.url);
      if (method === 'Network.webSocketCreated') asked.push(params.url);
    });
    await chrome.send('Network.enable');
    // The second recording falls, comes back and finishes.
    const draw = await stopped(chrome, base, '?dungeon=1');
    const end = await playThrough(chrome, draw, 2);
    report('the recording with a fall finishes', end.finished && end.falls >= 1, `${end.falls} fall(s)`);
    await press(chrome, 'KeyN', 'n', 78);
    await draw(10);
    const filled = end.worn.filter((no) => no > 0).length;
    await chrome.goto(`${base}counts.html`);
    const keys = await chrome.run('Object.keys(localStorage)');
    report('no run is saved', keys.every((key) => key === 'arpg-blood.counts' || /sound|calm|setting/i.test(key)),
      `kept in the browser: ${keys.join(', ')}`);
    const stored = JSON.parse(await chrome.run("localStorage.getItem('arpg-blood.counts') ?? '{}'"));
    const found = (name) => (stored.recent ?? []).filter((e) => e.event === name).map((e) => e.props);
    const started = found('dungeon_started');
    report('dungeon_started', started.some((p) => p.dungeon_number === 2 && p.started_by === 'opened')
      && started.some((p) => p.dungeon_number === 3 && p.started_by === 'next'),
    JSON.stringify(started.map((p) => [p.dungeon_number, p.started_by])));
    const next = started.find((p) => p.started_by === 'next');
    report('the finds he starts number 3 with', filled > 0 && next?.worn_count === filled,
      `${filled} places filled at the finish; worn_count ${next?.worn_count}, carried_count ${next?.carried_count}`);
    const [fell] = found('hero_fell');
    report('hero_fell', fell?.dungeon_number === 2 && fell.run_ms > 0 && fell.enemies_near >= 1 && fell.room_index >= 0,
      JSON.stringify(fell));
    const [returned] = found('hero_returned');
    report('hero_returned', returned?.return_ms > 0 && returned.return_ms <= PLAN_MS, JSON.stringify(returned));
    const [finished] = found('dungeon_finished');
    report('dungeon_finished', finished?.dungeon_number === 2 && finished.duration_ms > 0 && finished.falls >= 1
      && finished.kills >= 100, JSON.stringify(finished));
    const elsewhere = asked.filter((url) => !url.startsWith(base) && !url.startsWith('data:'));
    report('nothing sent out', asked.length > 0 && elsewhere.length === 0,
      `${asked.length} requests, all to this Mac${elsewhere.length ? `; NOT: ${elsewhere.join(' ')}` : ''}`);
    report('errors', chrome.errors.length === 0, chrome.errors.join(' | ') || 'none');
  } finally {
    await chrome.close();
  }
}

const CASES = { play, fall, looks, smooth, events };
const asked = process.argv[2];
const usage = (why = '') => {
  console.error(`use: node tools/check-dungeon.mjs play|fall|looks|smooth [cellars|roots|comb] [${TAKE_SCREEN}]|events${why}`);
  process.exit(1);
};
if (!Object.hasOwn(CASES, asked ?? '')) usage();
const more = process.argv.slice(3);
if (asked === 'smooth') {
  const named = more.filter((word) => Object.hasOwn(LOOKS, word));
  if (named.length > 1) usage();
  if (named.length) smoothLooks = named;
  try {
    takeScreen = screenAsked(more.filter((word) => !Object.hasOwn(LOOKS, word)));
  } catch (error) {
    usage(` (${error.message})`);
  }
} else if (more.length) usage();
const built = spawnSync('bash', ['tools/build.sh'], { cwd: ROOT, stdio: 'inherit' });
if (built.status !== 0) process.exit(1);
rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
const server = await serve(`${ROOT}build/web`);
try {
  await CASES[asked](address(server));
} finally {
  server.close();
}
process.exitCode = failed === 0 ? 0 : 1;
