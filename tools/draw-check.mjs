// Picture checks in real Chrome, on frozen pictures, read straight after they
// are drawn. Builds first. Saves one picture to build/draw-check/scene.png.
//
//   node tools/draw-check.mjs
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { recordingsPassed } from './check-rules.mjs';
import { startChrome } from './chrome.mjs';
import { readProbes } from './replay-file.mjs';
import { address, serve } from './serve.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const WIDTH = 1280;
const HEIGHT = 800;
const FREEZE = 600;

const built = spawnSync('bash', ['tools/build.sh'], { cwd: ROOT, stdio: 'inherit' });
if (built.status !== 0) process.exit(1);

const server = await serve(`${ROOT}build/web`);
const chrome = await startChrome({ args: [`--window-size=${WIDTH},${HEIGHT}`] });
const failures = [];

const report = (name, passed, detail) => {
  console.log(`${name}: ${passed ? 'passed' : 'FAILED'} (${detail})`);
  if (!passed) failures.push(name);
};

// Draws one frozen picture and answers its grey levels, top row first.
async function picture(query, save) {
  await chrome.goto(`${address(server)}?${query}`);
  const got = await chrome.run(`(async () => {
    await window.ready;
    const game = window.game;
    game.stop();
    game.draw(0);
    const gl = game.context();
    const { width, height } = game.canvas;
    const rgba = new Uint8Array(width * height * 4);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, rgba);
    // Both in the same task as the drawing, or the canvas is already cleared.
    const png = ${save ? 'game.canvas.toDataURL("image/png")' : 'null'};
    const error = gl.getError();
    let text = '';
    const row = new Uint8Array(width);
    for (let y = height - 1; y >= 0; y -= 1) {
      for (let x = 0; x < width; x += 1) row[x] = rgba[(y * width + x) * 4];
      text += String.fromCharCode(...row);
    }
    return { width, height, grey: btoa(text), png, error };
  })()`);
  if (got.error !== 0) chrome.errors.push(`${query}: WebGL error ${got.error}`);
  if (save) writeFileSync(save, Buffer.from(got.png.split(',')[1], 'base64'));
  return { width: got.width, height: got.height, grey: Buffer.from(got.grey, 'base64') };
}

const differing = (a, b) => {
  let n = 0;
  for (let i = 0; i < a.grey.length; i += 1) if (Math.abs(a.grey[i] - b.grey[i]) > 8) n += 1;
  return n / a.grey.length;
};

// The mean grey of a box given as shares of the picture.
function mean(p, left, top, right, bottom) {
  let sum = 0;
  let count = 0;
  for (let y = Math.floor(top * p.height); y < bottom * p.height; y += 1) {
    for (let x = Math.floor(left * p.width); x < right * p.width; x += 1) {
      sum += p.grey[y * p.width + x];
      count += 1;
    }
  }
  return sum / count;
}

// The pixels within `reach` of a white pixel that is not the lamp's, and not
// white themselves.
function aroundEyes(flat, empty, reach) {
  const { width, height } = flat;
  const white = (p, i) => p.grey[i] >= 250;
  const eyes = [];
  for (let i = 0; i < flat.grey.length; i += 1) if (white(flat, i) && !white(empty, i)) eyes.push(i);
  const ring = new Set();
  for (const i of eyes) {
    const x = i % width;
    const y = Math.floor(i / width);
    for (let dy = -reach; dy <= reach; dy += 1) {
      for (let dx = -reach; dx <= reach; dx += 1) {
        const [px, py] = [x + dx, y + dy];
        if (px < 0 || py < 0 || px >= width || py >= height) continue;
        const at = py * width + px;
        if (!white(flat, at) && !white(empty, at)) ring.add(at);
      }
    }
  }
  return { eyes: eyes.length, ring: [...ring] };
}

// Plays every recording with the browser file, inside the page.
async function recordings() {
  const replays = `${ROOT}replays/`;
  const crowd = readdirSync(replays).filter((n) => /^(crowd|move|fight)-.*\.json$/.test(n)).sort()
    .map((name) => ({ name, text: readFileSync(replays + name, 'utf8') }));
  const probes = readProbes(readFileSync(`${replays}probe.json`, 'utf8'));
  await chrome.goto(`${address(server)}?bodies=0&freeze=0`);
  return chrome.run(`(async (crowd, probes) => {
    await window.ready;
    window.game.stop();
    const load = async () => {
      const { instance } = await WebAssembly.instantiate(await (await fetch('game.wasm')).arrayBuffer(), {});
      instance.exports.__wasm_call_ctors?.();
      return instance.exports;
    };
    const wrong = [];
    const exports = await load();
    for (const c of probes) {
      const got = BigInt.asUintN(64, exports.probe(BigInt.asIntN(64, BigInt(c.seed)), c.draws)).toString();
      if (got !== c.answer) wrong.push(c.name);
    }
    let checkpoints = 0;
    for (const { name, text } of crowd) {
      const fresh = await load();
      const source = new TextEncoder().encode(text);
      const expected = JSON.parse(text).expect ?? [];
      const room = 16 * (expected.length + 400);
      const src = fresh.blood_alloc(source.length, 16) >>> 0;
      const out = fresh.blood_alloc(room, 16) >>> 0;
      new Uint8Array(fresh.memory.buffer, src, source.length).set(source);
      const count = Number(fresh.replay(src, source.length, out, room));
      const data = new DataView(fresh.memory.buffer, out, room);
      const same = count === expected.length && count > 0 && expected.every((mark, i) =>
        Number(data.getBigUint64(i * 16, true)) === mark.tick
        && data.getBigUint64(i * 16 + 8, true).toString(16).padStart(16, '0') === mark.fingerprint);
      if (!same) wrong.push(name);
      else checkpoints += count;
    }
    return { wrong, checkpoints, files: crowd.length, probes: probes.length };
  })(${JSON.stringify(crowd)}, ${JSON.stringify(probes)})`);
}

try {
  await chrome.send('Emulation.setDeviceMetricsOverride',
    { width: WIDTH, height: HEIGHT, deviceScaleFactor: 1, mobile: false });
  mkdirSync(`${ROOT}build/draw-check`, { recursive: true });
  const base = `bodies=300&freeze=${FREEZE}`;
  const scene = await picture(base, `${ROOT}build/draw-check/scene.png`);
  const reversed = await picture(`${base}&reverse=1`);
  const noGlow = await picture(`${base}&glow=0`);
  const later = await picture(`bodies=300&freeze=${FREEZE + 60}`);
  const empty = await picture(`bodies=0&freeze=${FREEZE}&glow=0`);

  let [lowest, highest] = [255, 0];
  for (const v of scene.grey) {
    lowest = Math.min(lowest, v);
    highest = Math.max(highest, v);
  }
  report('picture', scene.width === WIDTH && lowest < 40 && highest > 200,
    `${scene.width}x${scene.height}, greys ${lowest} to ${highest}`);

  const turned = differing(scene, reversed);
  report('depth', turned <= 0.001, `reversed order differs in ${(turned * 100).toFixed(4)}% of pixels`);

  // The ground alone: in front of the lamp, and the four corners.
  const near = mean(empty, 0.42, 0.52, 0.58, 0.64);
  const far = (mean(empty, 0, 0, 0.1, 0.1) + mean(empty, 0.9, 0, 1, 0.1)
    + mean(empty, 0, 0.9, 0.1, 1) + mean(empty, 0.9, 0.9, 1, 1)) / 4;
  report('lamp', near >= 2 * Math.max(far, 1), `ground near ${near.toFixed(1)}, far ${far.toFixed(1)}`);

  const { eyes, ring } = aroundEyes(noGlow, empty, 4);
  const lit = (p) => ring.reduce((sum, i) => sum + p.grey[i], 0) / ring.length;
  report('glow', eyes >= 100 && lit(scene) >= lit(noGlow) + 5,
    `${eyes} eye pixels; around them ${lit(scene).toFixed(1)} with glow, ${lit(noGlow).toFixed(1)} without`);

  const moved = differing(scene, later);
  report('movement', moved > 0.01, `60 ticks on, ${(moved * 100).toFixed(2)}% of pixels differ`);

  const played = await recordings();
  report('recordings', recordingsPassed(played),
    played.wrong.length === 0
      ? `${played.files} recordings, ${played.checkpoints} checkpoints and ${played.probes} probe cases inside Chrome`
      : `different: ${played.wrong.join(', ')}`);

  report('errors', chrome.errors.length === 0, chrome.errors.join(' | ') || 'no shader, WebGL or page error');
} finally {
  await chrome.close();
  server.close();
}
process.exitCode = failures.length === 0 ? 0 : 1;
