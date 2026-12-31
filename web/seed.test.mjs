// Which seed the page opens a run with for each address, and that an arena
// run's recording holds it and plays back the same. Both read the built files,
// so tools/build.sh comes first (tools/test.sh runs it).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { load, withBytes } from '../tools/wasm.mjs';
import {
  RECORD, joinRecord, keepRecord, newRecord, readRecord, splitFrame,
} from './gap.js';

const NOW = 1798534800123;
const WASM = fileURLToPath(new URL('../build/web/game.wasm', import.meta.url));
let count = 0;

// Runs the built page at `address` with stand-ins for the browser, and answers
// the seed it asked scene_open for. The scene is refused, so nothing is drawn.
async function opened(address, now) {
  const element = () => ({ hidden: true, textContent: '', append() {}, addEventListener() {} });
  const location = new URL(`http://127.0.0.1/${address}`);
  const stands = {
    window: { addEventListener() {} },
    location,
    history: { replaceState() {} },
    document: { getElementById: element, createElement: element, addEventListener() {} },
    fetch: () => Promise.resolve(),
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
  };
  const before = Object.keys(stands).map((name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)]);
  const { now: realNow } = Date;
  const { instantiateStreaming } = WebAssembly;
  const { error: realError } = console;
  let seed = null;
  try {
    for (const [name, value] of Object.entries(stands)) {
      Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
    }
    Date.now = () => now;
    console.error = () => {};
    WebAssembly.instantiateStreaming = async () => ({
      instance: {
        exports: {
          scene_open: (asked) => { seed = asked; return 0n; },
          blood_alloc: () => 16,
        },
      },
    });
    count += 1;
    await import(`../build/web/main.js?${count}`);
    await assert.rejects(stands.window.ready, /The scene could not be opened/);
  } finally {
    Date.now = realNow;
    console.error = realError;
    WebAssembly.instantiateStreaming = instantiateStreaming;
    for (const [name, descriptor] of before) {
      if (descriptor) Object.defineProperty(globalThis, name, descriptor);
      else delete globalThis[name];
    }
  }
  assert.equal(typeof seed, 'bigint', `${address} opened no scene`);
  return Number(seed);
}

test('each address opens with its own seed', async () => {
  const cases = [
    ['?arena=1', NOW], ['?arena=1&tutorial=0', NOW], ['?arena=1&seed=x', NOW],
    ['?arena=1&seed=7', 7],
    ['?arena=1&quiet=1', 1], ['?quiet=1', 1], ['?measure=1', 1], ['?worn=1', 1], ['?take=1', 1],
    ['?carried=3', 1], ['?dress=7', 1], ['?pack=2,3', 1], ['?champions=1', 1], ['?bodies=5', 1],
    ['?freeze=0', 1],
    ['?quiet=1&seed=4', 4],
    ['', NOW], ['?dungeon=1&measure=1', NOW],
    ['?dungeon=2&seed=9', 9],
  ];
  const got = [];
  for (const [address] of cases) got.push([address, await opened(address, NOW)]);
  assert.deepEqual(got, cases);
});

// Plays 600 pictures of the built game from `seed`; answers the recording and
// where the enemies are at the end.
async function run(seed) {
  const game = await load(WASM);
  const room = 2 * 1024 * 1024;
  const scene = game.scene_open(BigInt(seed), 0, -1, 4, 0);
  const at = game.blood_alloc(room, 16) >>> 0;
  assert.ok(scene !== 0n && at !== 0, 'the scene did not open');
  const kept = newRecord();
  const keep = (length) => {
    assert.ok(length >= 0, `the scene answered ${length}`);
    for (const part of splitFrame(new Uint8Array(game.memory.buffer, at, length))) {
      if (part.kind === RECORD) keepRecord(kept, readRecord(part.bytes));
    }
  };
  for (let picture = 0; picture < 600; picture += 1) {
    const now = (picture * 1000) / 60;
    keep(Number(game.scene_ask(scene, now, at, room)));
    keep(Number(game.scene_frame(scene, now, 1280, 720, 1, at, room)));
  }
  const length = Number(game.scene_state(scene, at, room));
  assert.ok(length > 43, `the scene gave no state (${length})`);
  const state = new Float64Array(game.memory.buffer.slice(at, at + 8 * length));
  const enemies = Array.from(state.subarray(43, 43 + 5 * state[42]));
  return { text: joinRecord(kept), enemies };
}

// The checkpoints the replay export reaches, as a recording lists them.
async function replayed(text, listed) {
  const game = await load(WASM);
  const room = new Uint8Array(16 * (listed + 400));
  const { result } = withBytes(game, new TextEncoder().encode(text), (src, srcLength) =>
    withBytes(game, room, (out, outLength) => game.replay(src, srcLength, out, outLength)));
  const { result: reached, bytes } = result;
  assert.ok(reached >= 0n, `the replay was refused (${reached})`);
  const data = new DataView(bytes.buffer);
  return Array.from({ length: Number(reached) }, (_, i) => ({
    tick: Number(data.getBigUint64(i * 16, true)),
    fingerprint: data.getBigUint64(i * 16 + 8, true).toString(16).padStart(16, '0'),
  }));
}

test('the recording of an arena run holds its seed and plays back the same', async () => {
  const seeds = [await opened('?arena=1', NOW), await opened('?arena=1', NOW + 1)];
  assert.notEqual(seeds[0], seeds[1]);
  const runs = [];
  for (const seed of seeds) {
    const { text, enemies } = await run(seed);
    const recording = JSON.parse(text);
    assert.equal(recording.seed, String(seed));
    assert.ok(recording.expect.length > 0);
    assert.deepEqual(await replayed(text, recording.expect.length), recording.expect);
    assert.ok(enemies.length > 0, 'no enemies to compare');
    runs.push(enemies);
  }
  assert.notDeepEqual(runs[0], runs[1]);
  assert.deepEqual((await run(seeds[0])).enemies, runs[0]);
});
