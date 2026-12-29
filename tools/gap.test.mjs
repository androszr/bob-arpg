// The browser side of our own orders: what it refuses, and what it carries out.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FACT, readFact, runGap, splitFrame } from '../web/gap.js';

const u32 = (n) => [n & 255, (n >>> 8) & 255, (n >>> 16) & 255, (n >>> 24) & 255];
const part = (kind, body) => [kind, ...u32(body.length), ...body];

// A context that records the names of the calls made on it.
function fakeGl() {
  const calls = [];
  const gl = new Proxy({ calls }, {
    get(target, name) {
      if (name in target) return target[name];
      if (typeof name === 'string' && /^[A-Z0-9_]+$/.test(name)) return name;
      return (...args) => {
        calls.push([name, ...args]);
        if (name === 'getExtension') return {};
        if (name === 'getParameter') return 4;
        if (name === 'checkFramebufferStatus') return 'FRAMEBUFFER_COMPLETE';
        return {};
      };
    },
  });
  return gl;
}

test('a frame splits into its parts', () => {
  const parts = splitFrame(new Uint8Array([...part(0, [9, 9]), ...part(1, [3, 0, 0, 0, 0])]));
  assert.deepEqual(parts.map((p) => [p.kind, [...p.bytes]]), [[0, [9, 9]], [1, [3, 0, 0, 0, 0]]]);
});

test('a frame with a cut-off length or an unknown kind throws', () => {
  assert.throws(() => splitFrame(new Uint8Array([1, 5, 0])), /cut off/);
  assert.throws(() => splitFrame(new Uint8Array([1, 9, 0, 0, 0, 1])), /cut off/);
  assert.throws(() => splitFrame(new Uint8Array(part(7, []))), /unknown part/);
});

test('an unknown order throws', () => {
  assert.throws(() => runGap(fakeGl(), new Map(), new Uint8Array([99])), /unknown order 99/);
});

test('an order cut short throws', () => {
  assert.throws(() => runGap(fakeGl(), new Map(), new Uint8Array([3, 1, 0])), /cut off/);
});

test('binding a target that was never made throws', () => {
  assert.throws(() => runGap(fakeGl(), new Map(), new Uint8Array([3, ...u32(4)])), /no target 4/);
});

test('targets are made, cleared with depth, and resolved', () => {
  const gl = fakeGl();
  const targets = new Map();
  runGap(gl, targets, new Uint8Array([
    1, ...u32(1), ...u32(64), ...u32(32), ...u32(4),
    2, ...u32(2), ...u32(64), ...u32(32),
    3, ...u32(1),
    5, ...u32(1), ...u32(1),
    4, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 128, 63,
    6, ...u32(1), ...u32(2),
    7, ...u32(0), ...u32(2),
    3, ...u32(0),
  ]));
  const names = gl.calls.map((c) => c[0]);
  assert.ok(names.includes('renderbufferStorageMultisample'));
  assert.ok(names.includes('blitFramebuffer'));
  assert.ok(gl.calls.some((c) => c[0] === 'clear'));
  assert.equal(targets.size, 2);
});

test('without high-range colour targets it says so', () => {
  const gl = fakeGl();
  const bare = new Proxy(gl, { get: (t, n) => (n === 'getExtension' ? () => null : t[n]) });
  assert.throws(
    () => runGap(bare, new Map(), new Uint8Array([2, ...u32(2), ...u32(4), ...u32(4)])),
    /EXT_color_buffer_float/);
});

test('a fact part gives its code and its number', () => {
  const [part0] = splitFrame(new Uint8Array(part(2, [...u32(1), ...u32(300)])));
  assert.equal(part0.kind, FACT);
  assert.deepEqual(readFact(part0.bytes), { code: 1, value: 300 });
  assert.throws(() => readFact(new Uint8Array(u32(1))), /cut off/);
});
