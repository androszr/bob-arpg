// Walls never cover a fight (docs/look.md), in Chrome with no visible window.
// Builds first, serves build/web on a free port and starts Chrome with a
// throwaway profile inside build/.
//
//   node tools/check-walls.mjs [cellars|roots|comb]
//
// With a word every page is in that look (src/web/looks.blood); without one in
// the look of its number.
//
// It stops the page, drives the clock itself and draws the same moment several
// times with parts left out (src/web/input.blood, INPUT_SHOW, a sum): 4 walls,
// lamps, stones, the edge, splashes and dark spots; 8 Bob, his outline, his sweep's arc and his
// trailing shapes; 16 the ground; 32 the lift that keeps them over walls.
// A pixel is Bob's when the picture without walls differs from the one also
// without Bob, and shows the same without the ground, there and at its eight
// neighbours. It is covered when the picture as played differs from the one
// without walls. It also looks at bugs beside him and far off (`bugs`), proves
// the count by leaving the lift out (`planted`), watches the lift the game has at
// its own ring and charge draws and plants both around him with it (`warnings`) and sweeps with each find that changes the sweep
// (`finds`). Pictures go to build/wall-check/. Exit 0 or 1.
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { startChrome, unlessGone } from './chrome.mjs';
import { address, serve } from './serve.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const OUT = `${ROOT}build/wall-check`;
const WIDTH = 1280;
const HEIGHT = 800;
const UNIT = 1024;
const ARENA = 40 * UNIT;
const LOOKS = { cellars: 1, roots: 2, comb: 3 };
const asked = process.argv[2];
if (asked !== undefined && !Object.hasOwn(LOOKS, asked)) {
  console.error('use: node tools/check-walls.mjs [cellars|roots|comb]');
  process.exit(1);
}
const TICK_MS = 1000 / 60;
// Most covered pixels of Bob a picture may have (splashes stay when the ground
// is left out, so an edge over ink can count), and fewest of Bob it must show.
const MOST_COVERED = 100;
const LEAST_BOB = 1000;
// docs/look.md: bugs this near Bob (in metres) are drawn over walls; past the
// far one walls hide them.
const NEAR = 4;
const FAR = 5.2;
// Where a tile of wall stops him: this far into the floor tile beside it.
const BEFORE = 430;
const AFTER = UNIT - 430;
const AHEAD = 600;
// src/web/input.blood.
const DOWN = 1;
const MOVE = 2;
const UP = 3;
const DASH_DOWN = 4;
const DASH_UP = 5;
const STAND_DOWN = 11;
const STAND_UP = 12;
// The two finds that change his sweep (src/rules/finds.blood), and how far in
// metres the sweep then reaches (docs/fight.md).
const FINDS = [[2, 'Twin Cut', 3.35], [3, 'Long Reed', 4.55]];

const SIDES = [
  ['west', -1, 0], ['east', 1, 0], ['north', 0, -1], ['south', 0, 1],
  ['north-west', -1, -1], ['north-east', 1, -1], ['south-west', -1, 1], ['south-east', 1, 1],
];

let failed = 0;
function report(name, ok, detail) {
  if (!ok) failed += 1;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}: ${detail}`);
}

// Put into the page: draws one moment with parts left out and counts.
const HELPER = `(() => {
  const game = window.game;
  const gl = game.context();
  const [W, H] = [${WIDTH}, ${HEIGHT}];
  const [full, bare, empty, floorless, nobob] = [0, 1, 2, 3, 4].map(() => new Uint8Array(W * H * 4));
  const same = new Uint8Array(W * H);
  const bob = new Uint8Array(W * H);
  // Only ever added to: the page's own loop has drawn before it was stopped.
  let t = performance.now() + 1000;
  const draw = (show) => { game.input(13, show, 0); game.draw(t); };
  const shot = (show, into) => {
    draw(show);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, into);
  };
  const apart = (a, b, i) => Math.max(Math.abs(a[4 * i] - b[4 * i]), Math.abs(a[4 * i + 1] - b[4 * i + 1]),
    Math.abs(a[4 * i + 2] - b[4 * i + 2]));
  // The same there and at the eight neighbours.
  const whole = (i) => same[i] && same[i - 1] && same[i + 1] && same[i - W] && same[i + W]
    && same[i - W - 1] && same[i - W + 1] && same[i + W - 1] && same[i + W + 1];
  const covered = () => {
    let n = 0;
    for (let i = 0; i < bob.length; i += 1) if (bob[i] && apart(full, bare, i) > 24) n += 1;
    return n;
  };
  // The walls of the last picture, as tiles, read from their places on the way
  // to the graphics (x, z, 1, 0, 1, how far sunk).
  let tiles = [];
  const upload = gl.bufferSubData;
  gl.bufferSubData = function (target, offset, data, ...more) {
    if (data.byteLength % 24 === 0 && data.byteLength >= 8 * 24) {
      const f = new Float32Array(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength));
      const found = [];
      for (let i = 0; i < f.length; i += 6) {
        if (f[i + 2] !== 1 || f[i + 3] !== 0 || f[i + 4] !== 1 || f[i + 5] > 0 || Math.abs(f[i] % 1) !== 0.5) break;
        found.push([Math.floor(f[i] + ${ARENA / UNIT / 2}), Math.floor(f[i + 1] + ${ARENA / UNIT / 2})].join());
      }
      if (found.length === f.length / 6) tiles = found;
    }
    return upload.call(this, target, offset, data, ...more);
  };
  // A warning, planted: the game's own mesh and shader, drawn into the scene
  // just before it is resolved, with the lift the game itself had at its own
  // ring or charge draws. No input can place a bug, so this is how one is aimed.
  let plant = null;
  let scene = null;
  const use = gl.useProgram;
  gl.useProgram = function (program) {
    if (program && gl.getUniformLocation(program, 'u_lift')) scene = program;
    return use.call(this, program);
  };
  const places = gl.createBuffer();
  // Which of the game's meshes this is: the line of a charge (7 m by 1 m) or a
  // warning's ring (a flat band from 0.88 to 1, all the way round).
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
  // Every time the game itself draws rings or charges: the lift it had then.
  let own = [];
  const instanced = gl.drawArraysInstanced;
  gl.drawArraysInstanced = function (...args) {
    const mesh = window.meshOf.get(gl.getVertexAttrib(0, gl.VERTEX_ATTRIB_ARRAY_BUFFER_BINDING));
    const what = mesh && which(mesh);
    if (what) {
      const program = gl.getParameter(gl.CURRENT_PROGRAM);
      own.push({ what, lift: Array.from(gl.getUniform(program, gl.getUniformLocation(program, 'u_lift'))) });
    }
    return instanced.apply(this, args);
  };
  const planted = () => {
    const mesh = window.meshes.find((f) => which(f) === plant.what);
    if (!mesh) throw new Error('a mesh was not found: ' + plant.what);
    const corners = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, corners);
    gl.bufferData(gl.ARRAY_BUFFER, mesh, gl.STATIC_DRAW);
    const [read, write] = [gl.getParameter(gl.READ_FRAMEBUFFER_BINDING), gl.getParameter(gl.DRAW_FRAMEBUFFER_BINDING)];
    gl.bindFramebuffer(gl.FRAMEBUFFER, read);
    use.call(gl, scene);
    const at = (name) => gl.getUniformLocation(scene, name);
    gl.uniformMatrix4fv(at('u_view_proj'), false, plant.matrix);
    gl.uniform3f(at('u_lift'), ...plant.lift);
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
    instanced.call(gl, gl.TRIANGLES, 0, mesh.length / 7, 1);
    gl.disable(gl.DEPTH_TEST);
    // The game keeps arrays enabled between draws, and not every program of its
    // rebinds every slot: none may stay on with a buffer deleted or one place long.
    for (let slot = 0; slot <= 4; slot += 1) gl.disableVertexAttribArray(slot);
    gl.deleteBuffer(corners);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, read);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, write);
  };
  const blit = gl.blitFramebuffer;
  gl.blitFramebuffer = function (...args) {
    if (plant) planted();
    return blit.apply(this, args);
  };
  window.walls = {
    // Draws one picture and answers the game's own warning draws in it.
    watch(ms) {
      t += ms;
      own = [];
      draw(0);
      return { own, state: game.state() };
    },
    // For each warning: the spots of its ink that are drawn with the walls left
    // out, and those of them a wall covers in the picture as played.
    warned(asked) {
      shot(4, bare);
      const got = asked.map(({ spots, ...charge }) => {
        plant = charge;
        shot(4, empty);
        shot(0, full);
        plant = null;
        let [drawn, hidden] = [0, 0];
        for (const [sx, sy] of spots) {
          const i = (H - 1 - sy) * W + sx;
          if (apart(empty, bare, i) <= 24) continue;
          drawn += 1;
          if (apart(full, empty, i) > 24) hidden += 1;
        }
        return { drawn, hidden };
      });
      return { got, error: gl.getError() };
    },
    tiles: () => tiles,
    step(ms) {
      t += ms;
      draw(0);
      return game.state();
    },
    // Counts this moment. \`planted\` also counts it with the lift left out;
    // \`spots\` are bugs' middles in canvas pixels, from the top left. \`arc\` are
    // spots where the sweep's arc lies; \`box\` holds all that is his, so what he
    // changes outside it is a blot.
    count({ planted, spots, png, arc, box }) {
      shot(4, bare);
      shot(12, empty);
      shot(20, floorless);
      for (let i = 0; i < same.length; i += 1) same[i] = apart(bare, floorless, i) <= 8 ? 1 : 0;
      let pixels = 0;
      bob.fill(0);
      for (let y = 1; y < H - 1; y += 1) {
        for (let x = 1; x < W - 1; x += 1) {
          const i = y * W + x;
          if (apart(bare, empty, i) > 24 && whole(i)) { bob[i] = 1; pixels += 1; }
        }
      }
      let without = 0;
      if (planted) { shot(32, full); without = covered(); }
      shot(0, full);
      // In the same task as the drawing, or the canvas is already cleared.
      const picture = png ? game.canvas.toDataURL('image/png') : null;
      const bugs = (spots ?? []).map(([sx, sy]) => {
        let seen = 0, hidden = 0;
        for (let dy = -3; dy <= 3; dy += 1) {
          for (let dx = -3; dx <= 3; dx += 1) {
            const [x, y] = [Math.round(sx) + dx, H - 1 - (Math.round(sy) + dy)];
            if (x < 1 || y < 1 || x >= W - 1 || y >= H - 1) continue;
            const i = y * W + x;
            if (!whole(i)) continue;
            seen += 1;
            if (apart(full, bare, i) > 24) hidden += 1;
          }
        }
        return { seen, hidden };
      });
      const hidden = covered();
      let outside = 0;
      if (box) shot(8, nobob);
      // The arc: the picture as played against the same moment without him. It
      // is ink, so it can only show where the picture without him is lighter.
      const near = ([sx, sy], wanted) => {
        for (let dy = -2; dy <= 2; dy += 1) {
          for (let dx = -2; dx <= 2; dx += 1) {
            const [x, y] = [Math.round(sx) + dx, H - 1 - (Math.round(sy) + dy)];
            if (x >= 0 && y >= 0 && x < W && y < H && wanted(y * W + x)) return true;
          }
        }
        return false;
      };
      const light = (arc ?? []).filter((spot) => near(spot, (i) => nobob[4 * i] > 80));
      const drawn = light.filter((spot) => near(spot, (i) => apart(full, nobob, i) > 24)).length;
      if (box) {
        const [left, top, right, bottom] = box;
        for (let y = 0; y < H; y += 1) {
          for (let x = 0; x < W; x += 1) {
            const down = H - 1 - y;
            if (x >= left && x <= right && down >= top && down <= bottom) continue;
            if (apart(full, nobob, y * W + x) > 24) outside += 1;
          }
        }
      }
      return { pixels, covered: hidden, without, bugs, picture, drawn, light: light.length, outside, error: gl.getError() };
    },
  };
})()`;

// The read-out of src/web/scene.blood.
function decode(a) {
  if (a[0] !== 2) throw new Error(`the read-out has version ${a[0]}, this check reads 2`);
  const enemies = [];
  for (let i = 0; i < a[42]; i += 1) {
    const [id, kind, x, y] = a.slice(43 + 5 * i, 47 + 5 * i);
    enemies.push({ id, kind, x, y });
  }
  return {
    sweeps: a[37],
    tick: a[1], x: a[2], y: a[3], drawnX: a[4], drawnY: a[5], matrix: a.slice(12, 28), state: a[36], enemies,
    finished: a[a.length - 6] === 1,
  };
}

// A spot of the rules' ground, `high` metres up, in canvas pixels.
function onScreen(at, x, y, high = 0) {
  const m = at.matrix;
  const [wx, wz] = [(x - ARENA / 2) / UNIT, (y - ARENA / 2) / UNIT];
  const part = (row) => m[row] * wx + m[row + 4] * high + m[row + 8] * wz + m[row + 12];
  return [(part(0) / part(3) + 1) / 2 * WIDTH, (1 - part(1) / part(3)) / 2 * HEIGHT];
}

const held = ([x, y]) => [Math.max(5, Math.min(WIDTH - 5, x)), Math.max(5, Math.min(HEIGHT - 5, y))];
// The height of a bug's middle, as src/web/foes.blood has it: ant, wasp, beetle.
const middle = (kind) => [0.3, 1.15, 0.45][kind] ?? 0.3;

async function open(chrome, base, more = '') {
  await chrome.goto(`${base}?dungeon=1&seed=1&glow=0${more}`);
  await unlessGone(chrome.run('window.ready'), chrome.gone);
  await chrome.run(`(window.game.stop(), window.game.setSize(${WIDTH}, ${HEIGHT}))`);
  if (asked) await chrome.run(`window.game.input(32, ${LOOKS[asked]}, 0)`);
  await chrome.run(HELPER);
  const step = async (ms = TICK_MS) => decode(await chrome.run(`window.walls.step(${ms})`));
  const count = async (asked = {}) => {
    const got = await chrome.run(`window.walls.count(${JSON.stringify(asked)})`);
    if (got.error !== 0) chrome.errors.push(`WebGL error ${got.error}`);
    return got;
  };
  const input = (kind, spot = [0, 0]) => chrome.run(`window.game.input(${kind}, ${spot[0]}, ${spot[1]})`);
  let at;
  for (let i = 0; i < 5; i += 1) at = await step();
  return { step, count, input, at };
}

const save = (name, png) => writeFileSync(`${OUT}/${name}.png`, Buffer.from(png.split(',')[1], 'base64'));

// Holds the button over a spot (dx, dy) from him until he stands still.
async function walk(page, at, dx, dy) {
  const spot = (now) => held(onScreen(now, now.x + dx, now.y + dy));
  await page.input(DOWN, spot(at));
  let still = 0;
  let now = at;
  for (let tries = 0; tries < 900 && still < 20 && now.state === 0; tries += 1) {
    await page.input(MOVE, spot(now));
    const next = await page.step();
    still = next.x === now.x && next.y === now.y && next.tick > now.tick ? still + 1 : still;
    if (next.x !== now.x || next.y !== now.y) still = 0;
    now = next;
  }
  await page.input(UP, spot(now));
  for (let i = 0; i < 30; i += 1) now = await page.step();
  return now;
}

const touches = (place, way) => way === 0 || place % UNIT === (way < 0 ? BEFORE : AFTER);

// Draws `ticks` ticks and counts every one.
async function counted(page, at, ticks, tally, png) {
  let now = at;
  const until = at.tick + ticks;
  for (let pictures = 0; now.tick < until && pictures < 6 * ticks; pictures += 1) {
    now = await page.step();
    const save8 = png && !png.data && now.tick >= at.tick + 8;
    const got = await page.count({ planted: true, png: save8 });
    if (save8) png.data = got.picture;
    tally.worst = Math.max(tally.worst, got.covered);
    tally.planted = Math.max(tally.planted, got.without);
    tally.least = Math.min(tally.least, got.pixels);
  }
  return now;
}

// A beetle's charge (src/web/foes.blood `charge_strip`: two ink edges 7 m long,
// 1 m apart, and a bar across the end, from the beetle) aimed at him from `from`
// metres, and a ring around a bug close enough to strike him (src/web/foes.blood
// `marks`: a band 1.8 bug radii wide, radii from src/rules/content.blood).
const WEDGE_LONG = 7;
const WEDGE_HALF = 0.5;
const WEDGE_EDGE = 0.06;
const WEDGE_END = 0.12;
const CHARGE_FROM = [3, 6, 9];
const HERO_RADIUS = 430;
const RING_BUGS = [['ant', 369], ['beetle', 512]];
const WARNING_RING = 1.8;

// The wedge's ink on open floor within 4 m of him, or none when the charge
// would run into a wall before it reaches him.
function wedge(at, tiles, turn, from) {
  const solid = (x, y) => tiles.has([Math.floor(x / UNIT), Math.floor(y / UNIT)].join());
  const [ux, uy] = [Math.cos(turn), Math.sin(turn)];
  const spot = (along, across) => [at.drawnX + (ux * (from - along) - uy * across) * UNIT,
    at.drawnY + (uy * (from - along) + ux * across) * UNIT];
  for (let along = 0; along <= from; along += 0.1) {
    for (const across of [-0.3, 0, 0.3]) if (solid(...spot(along, across))) return null;
  }
  const pixels = new Map();
  for (let along = 0; along <= WEDGE_LONG; along += 0.02) {
    // Past him the charge ends at the first wall.
    if (along > from && solid(...spot(along, 0))) break;
    for (let across = -WEDGE_HALF; across <= WEDGE_HALF; across += 0.02) {
      const [x, y] = spot(along, across);
      if (Math.abs(across) < WEDGE_HALF - WEDGE_EDGE && along < WEDGE_LONG - WEDGE_END) continue;
      if (Math.hypot(x - at.drawnX, y - at.drawnY) > NEAR * UNIT || solid(x, y)) continue;
      const [sx, sy] = onScreen(at, x, y, 0.02).map(Math.round);
      if (sx >= 0 && sy >= 0 && sx < WIDTH && sy < HEIGHT) pixels.set(sy * WIDTH + sx, [sx, sy]);
    }
  }
  return [...pixels.values()];
}

// The ring's ink on open floor around a bug beside him, or none when the bug
// would stand in a wall.
function ring(at, tiles, turn, radius) {
  const solid = (x, y) => tiles.has([Math.floor(x / UNIT), Math.floor(y / UNIT)].join());
  const away = HERO_RADIUS + radius + 50;
  const bug = [at.drawnX + Math.cos(turn) * away, at.drawnY + Math.sin(turn) * away];
  if (solid(...bug)) return null;
  const size = radius * WARNING_RING;
  const pixels = new Map();
  for (let a = 0; a < 2 * Math.PI; a += 0.01) {
    for (let out = 0.89; out < 1; out += 0.02) {
      const [x, y] = [bug[0] + Math.cos(a) * size * out, bug[1] + Math.sin(a) * size * out];
      if (solid(x, y)) continue;
      const [sx, sy] = onScreen(at, x, y, 0.03).map(Math.round);
      if (sx >= 0 && sy >= 0 && sx < WIDTH && sy < HEIGHT) pixels.set(sy * WIDTH + sx, [sx, sy]);
    }
  }
  return { bug, size: size / UNIT, spots: [...pixels.values()] };
}

// What the game itself does with its rings and charges, over both recordings:
// how often it draws each, the least lift it had while doing so, and how often
// that lift was not around Bob.
async function ownWarnings(chrome, base) {
  const none = () => ({ draws: 0, least: Infinity, astray: 0 });
  const got = { ring: none(), charge: none() };
  for (const number of [1, 2]) {
    const page = await open(chrome, base);
    const text = readFileSync(`${ROOT}replays/dungeon-${number}.json`, 'utf8');
    if (!await chrome.run(`window.game.play(${JSON.stringify(text)})`)) continue;
    const { ticks } = JSON.parse(text);
    let at = page.at;
    for (let pictures = 0; pictures < 2000 && !(at.finished || at.tick >= ticks); pictures += 1) {
      const seen = await chrome.run('window.walls.watch(50)');
      at = decode(seen.state);
      for (const { what, lift } of seen.own) {
        const one = got[what];
        one.draws += 1;
        one.least = Math.min(one.least, lift[2]);
        const [x, z] = [(at.drawnX - ARENA / 2) / UNIT, (at.drawnY - ARENA / 2) / UNIT];
        if (lift[2] > 0 && Math.hypot(lift[0] - x, lift[1] - z) > 0.05) one.astray += 1;
      }
    }
  }
  return got;
}

// How much of a warning near him the walls cover, where he stands.
async function warnings(chrome, page, at, game) {
  const tiles = new Set(await chrome.run('window.walls.tiles()'));
  const metres = (units) => (units - ARENA / 2) / UNIT;
  const lift = (what) => [metres(at.drawnX), metres(at.drawnY), game[what].draws ? game[what].least : 0];
  const asked = [];
  for (let degrees = 0; degrees < 360; degrees += 15) {
    const turn = degrees * Math.PI / 180;
    for (const [bug, radius] of RING_BUGS) {
      const one = ring(at, tiles, turn, radius);
      if (!one) continue;
      const place = [metres(one.bug[0]), metres(one.bug[1]), 1, 0, one.size, 0.03];
      asked.push({ what: 'ring', how: `${bug} at ${degrees}`, spots: one.spots, place, matrix: at.matrix, lift: lift('ring') });
    }
    for (const from of CHARGE_FROM) {
      const spots = wedge(at, tiles, turn, from);
      if (!spots) continue;
      const [ux, uy] = [Math.cos(turn), Math.sin(turn)];
      // The beetle's place, facing him, 2 cm over the ground (foes.blood).
      const place = [metres(at.drawnX) + ux * from, metres(at.drawnY) + uy * from, -ux, -uy, 1, 0.02];
      asked.push({ what: 'charge', how: `from ${from} m at ${degrees}`, spots, place, matrix: at.matrix, lift: lift('charge') });
    }
  }
  const got = await chrome.run(`window.walls.warned(${JSON.stringify(asked)})`);
  if (got.error !== 0) chrome.errors.push(`WebGL error ${got.error}`);
  const none = () => ({ tried: 0, unseen: 0, worst: 0, how: 'none' });
  const found = { tiles: tiles.size, ring: none(), charge: none() };
  got.got.forEach(({ drawn, hidden }, i) => {
    const one = found[asked[i].what];
    one.tried += 1;
    if (drawn === 0) one.unseen += 1;
    if (hidden > one.worst) Object.assign(one, { worst: hidden, how: asked[i].how });
  });
  return found;
}

async function side(chrome, base, [name, wx, wy], game) {
  const page = await open(chrome, base);
  let at = await walk(page, page.at, wx * AHEAD, wy * AHEAD);
  const touching = touches(at.x, wx) && touches(at.y, wy);
  const tallies = [0, 1, 2].map(() => ({ worst: 0, planted: 0, least: Infinity }));
  const [standing, striking, dashing] = tallies;
  const picture = {};
  const toward = () => held(onScreen(at, at.x + wx * AHEAD, at.y + wy * AHEAD));

  const warned = await warnings(chrome, page, at, game);
  at = await counted(page, at, 1, standing);
  await page.input(STAND_DOWN);
  await page.input(DOWN, toward());
  at = await counted(page, at, 16, striking, picture);
  await page.input(UP, toward());
  await page.input(STAND_UP);
  await page.input(MOVE, toward());
  await page.input(DASH_DOWN);
  at = await counted(page, at, 14, dashing);
  await page.input(DASH_UP);
  save(name, picture.data);

  const least = Math.min(...tallies.map((t) => t.least));
  const worst = Math.max(...tallies.map((t) => t.worst));
  report(name, touching && worst <= MOST_COVERED && least >= LEAST_BOB,
    `${touching ? 'against the wall' : 'NOT against the wall'} at ${at.x % UNIT},${at.y % UNIT}; covered standing `
      + `${standing.worst}, striking ${striking.worst}, dashing ${dashing.worst}; Bob at least ${least} pixels`);
  return { name, warned, planted: Math.max(...tallies.map((t) => t.planted)) };
}

async function fall(chrome, base) {
  const page = await open(chrome, base);
  // To the far corner; there he stands until the bugs fell him.
  let at = await walk(page, page.at, -1500, -1500);
  for (let tries = 0; at.state === 0 && tries < 4000; tries += 1) at = await page.step();
  if (at.state === 0) return report('fall', false, `he never fell, by tick ${at.tick}`);
  const from = at.tick;
  let worst = 0;
  let pictures = 0;
  let saved = false;
  for (; at.state !== 0 && pictures < 600; pictures += 1) {
    const png = !saved && at.tick >= from + 30;
    const got = await page.count({ png });
    if (png) { save('fall', got.picture); saved = true; }
    worst = Math.max(worst, got.covered);
    at = await page.step();
  }
  report('fall', at.state === 0 && saved && worst <= MOST_COVERED,
    `felled at tick ${from}, up at ${at.tick}; covered at most ${worst} over ${pictures} pictures`);
}

// A recording, a picture every 50 ms to its last tick.
async function run(chrome, base, number, bugs) {
  const page = await open(chrome, base);
  const text = readFileSync(`${ROOT}replays/dungeon-${number}.json`, 'utf8');
  if (!await chrome.run(`window.game.play(${JSON.stringify(text)})`)) {
    return report(`run ${number}`, false, 'the page would not play the recording');
  }
  const { ticks } = JSON.parse(text);
  let at = await page.step(50);
  let worst = 0;
  let over = 0;
  let least = Infinity;
  let pictures = 0;
  let saved = false;
  let farHidden = 0;
  for (; pictures < 2000; pictures += 1) {
    const about = at.enemies.map((e) => ({
      far: Math.hypot(e.x - at.drawnX, e.y - at.drawnY) / UNIT,
      spot: onScreen(at, e.x, e.y, middle(e.kind)),
    }));
    const png = number === 1 && !saved && at.tick >= ticks / 2;
    const got = await page.count({ spots: about.map((b) => b.spot), png });
    if (png) { save('run', got.picture); saved = true; }
    worst = Math.max(worst, got.covered);
    if (got.covered > MOST_COVERED) over += 1;
    // While he is down there is little of him to see.
    if (at.state === 0) least = Math.min(least, got.pixels);
    got.bugs.forEach((b, i) => {
      if (b.seen === 0) return;
      if (about[i].far <= NEAR) {
        bugs.near += 1;
        if (b.hidden > 0) bugs.nearHidden += 1;
      } else if (about[i].far > FAR && b.hidden > 0) {
        farHidden += 1;
      }
    });
    if (at.finished || at.tick >= ticks) break;
    at = await page.step(50);
  }
  bugs.far.push(farHidden);
  report(`run ${number}`, (at.finished || at.tick >= ticks) && over === 0 && least >= LEAST_BOB,
    `${pictures + 1} pictures to tick ${at.tick}; covered at most ${worst}, ${over} over ${MOST_COVERED}; `
      + `Bob at least ${least} pixels`);
}

// The smallest box of the screen that holds a circle of the ground around him,
// as high as he and his sword.
function around(at, metres) {
  const spots = [];
  for (let i = 0; i < 32; i += 1) {
    const turn = i * Math.PI / 16;
    for (const high of [0, 2.6]) {
      const x = at.drawnX + Math.cos(turn) * metres * UNIT;
      spots.push(onScreen(at, x, at.drawnY + Math.sin(turn) * metres * UNIT, high));
    }
  }
  const [xs, ys] = [spots.map((p) => p[0]), spots.map((p) => p[1])];
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}

// Four sweeps in a row toward (wx, wy), standing; every tick is counted.
async function sweeps(page, start, [wx, wy], reach) {
  let at = start;
  const spot = () => held(onScreen(at, at.x + wx * AHEAD, at.y + wy * AHEAD));
  const facing = Math.atan2(wy, wx);
  const seen = new Map();
  await page.input(STAND_DOWN);
  await page.input(DOWN, spot());
  for (let tries = 0; tries < 400 && at.state === 0; tries += 1) {
    await page.input(MOVE, spot());
    at = await page.step();
    const n = at.sweeps - start.sweeps;
    if (n > 4) break;
    if (n < 1) continue;
    // Along the middle of the arc, a little inside its outer edge.
    const arc = [-30, -20, -10, 0, 10, 20, 30].map((degrees) => {
      const turn = facing + degrees * Math.PI / 180;
      return onScreen(at, at.drawnX + Math.cos(turn) * reach * 0.93 * UNIT,
        at.drawnY + Math.sin(turn) * reach * 0.93 * UNIT, 0.08);
    });
    const got = await page.count({ arc, box: around(at, reach + 0.8) });
    const one = seen.get(n) ?? { drawn: 0, light: 0, covered: 0, outside: 0 };
    seen.set(n, {
      drawn: Math.max(one.drawn, got.drawn), light: Math.max(one.light, got.light), covered: Math.max(one.covered, got.covered),
      outside: Math.max(one.outside, got.outside),
    });
  }
  await page.input(UP, spot());
  await page.input(STAND_UP);
  return [...seen.values()];
}

// With a find that changes the sweep: in the open, then beside the west wall,
// into it and along it. The wall there is the dungeon's outer one: into it the
// arc can lie wholly over what is beyond the dungeon, where a level draws the
// dark and ink has nothing to show on, so only along the wall and in the open
// must there be light for it.
async function finds(chrome, base, [number, name, reach]) {
  const before = chrome.errors.length;
  const page = await open(chrome, base, `&worn=${number}`);
  const open4 = await sweeps(page, page.at, [1, 1], reach);
  const at = await walk(page, await page.step(), -AHEAD, 0);
  const wall4 = await sweeps(page, at, [-1, 0], reach);
  const along4 = await sweeps(page, await page.step(), [0, 1], reach);
  const all = [...open4, ...wall4, ...along4];
  const most = (key) => Math.max(0, ...all.map((s) => s[key]));
  // The sweep that showed least of the spots where it could show.
  const shown = [...open4, ...along4].every((s) => s.light >= 2)
    && all.every((s) => s.drawn * 3 >= s.light * 2);
  const lit = all.filter((s) => s.light > 0);
  const worst = lit.reduce((a, b) => (a.drawn * b.light <= b.drawn * a.light ? a : b), lit[0] ?? { drawn: 0, light: 0 });
  const errors = chrome.errors.length - before;
  report('finds', open4.length === 4 && wall4.length === 4 && along4.length === 4 && touches(at.x, -1) && shown
    && most('covered') <= MOST_COVERED && most('outside') <= MOST_COVERED && errors === 0,
  `${name}: ${open4.length} sweeps in the open, ${wall4.length} into a wall and ${along4.length} along it; `
    + `arc seen at ${worst.drawn} of ${worst.light} light spots at least; `
    + `covered at most ${most('covered')}; ${most('outside')} pixels changed past his reach; ${errors} WebGL errors`);
}

const built = spawnSync('bash', ['tools/build.sh'], { cwd: ROOT, stdio: 'inherit' });
if (built.status !== 0) process.exit(1);
mkdirSync(OUT, { recursive: true });

const server = await serve(`${ROOT}build/web`);
const chrome = await startChrome({ args: [`--window-size=${WIDTH},${HEIGHT}`] });
try {
  await chrome.send('Emulation.setDeviceMetricsOverride',
    { width: WIDTH, height: HEIGHT, deviceScaleFactor: 1, mobile: false });
  const base = address(server);
  // The meshes the game sends, kept for the planted warnings.
  await chrome.send('Page.addScriptToEvaluateOnNewDocument', { source: `(() => {
    window.meshes = [];
    window.meshOf = new WeakMap();
    const send = WebGL2RenderingContext.prototype.bufferData;
    WebGL2RenderingContext.prototype.bufferData = function (target, data, usage, ...more) {
      if (usage === this.STATIC_DRAW && data.byteLength % 28 === 0) {
        const mesh = new Float32Array(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength));
        window.meshes.push(mesh);
        window.meshOf.set(this.getParameter(this.ARRAY_BUFFER_BINDING), mesh);
      }
      return send.call(this, target, data, usage, ...more);
    };
  })()` });
  const sides = [];
  const game = await ownWarnings(chrome, base);
  for (const which of SIDES) sides.push(await side(chrome, base, which, game));
  await fall(chrome, base);
  const bugs = { near: 0, nearHidden: 0, far: [] };
  await run(chrome, base, 1, bugs);
  await run(chrome, base, 2, bugs);
  report('bugs', bugs.near > 0 && bugs.nearHidden === 0 && bugs.far.length === 2 && bugs.far.every((n) => n > 0),
    `within ${NEAR} m ${bugs.nearHidden} of ${bugs.near} covered; past ${FAR} m hidden ${bugs.far.join(' and ')} times`);
  const kinds = ['ring', 'charge'];
  const lifted = kinds.every((k) => game[k].draws > 0 && game[k].least > 0 && game[k].astray === 0);
  const clear = sides.every((s) => s.warned.tiles > 0 && kinds.every((k) => s.warned[k].tried > 0
    && s.warned[k].unseen === 0 && s.warned[k].worst <= MOST_COVERED));
  report('warnings', lifted && clear,
    `${kinds.map((k) => `the game drew ${k}s ${game[k].draws} times, least lift ${+game[k].least.toFixed(3)}`
      + `${game[k].astray ? `, ${game[k].astray} not around Bob` : ''}`).join('; ')}; covered at most: `
      + sides.map((s) => `${s.name} ${kinds.map((k) => `${k} ${s.warned[k].worst} (${s.warned[k].how}, of ${s.warned[k].tried}`
        + `${s.warned[k].unseen ? `, ${s.warned[k].unseen} not drawn` : ''})`).join(' ')}`).join(', '));
  report('planted', sides.every((s) => s.planted > MOST_COVERED),
    `without the lift: ${sides.map((s) => `${s.name} ${s.planted}`).join(', ')}`);
  for (const which of FINDS) await finds(chrome, base, which);
  report('errors', chrome.errors.length === 0, chrome.errors.join(' | ') || 'none');
} finally {
  await chrome.close();
  server.close();
}
process.exitCode = failed === 0 ? 0 : 1;
