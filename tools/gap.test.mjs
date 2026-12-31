// The browser side of our own orders: what it refuses, and what it carries out.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  FACT, RECORD, SOUND, joinRecord, keepRecord, newRecord, readFact, readRecord, readSounds, runGap, splitFrame,
} from '../web/gap.js';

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

test('a record part gives its stream and its text', () => {
  const [part0] = splitFrame(new Uint8Array(part(3, [1, 123, 125])));
  assert.equal(part0.kind, RECORD);
  assert.deepEqual(readRecord(part0.bytes), { stream: 1, text: '{}' });
});

test('the kept lines join into one recording, with the end mark last and once', () => {
  const kept = newRecord();
  assert.equal(joinRecord(kept), '');
  keepRecord(kept, { stream: 0, text: '"format":1,"seed":"1"' });
  keepRecord(kept, { stream: 1, text: '{"tick":0,"x":1,"y":2}' });
  keepRecord(kept, { stream: 2, text: '{"tick":0,"fingerprint":"a"}' });
  keepRecord(kept, { stream: 2, text: '{"tick":300,"fingerprint":"b"}' });
  keepRecord(kept, { stream: 3, text: '{"tick":300,"fingerprint":"b"}' });
  assert.deepEqual(JSON.parse(joinRecord(kept)), {
    format: 1,
    seed: '1',
    ticks: 300,
    inputs: [{ tick: 0, x: 1, y: 2 }],
    expect: [{ tick: 0, fingerprint: 'a' }, { tick: 300, fingerprint: 'b' }],
  });
});

test('a crash inside a tick: the recording runs to the ticks that were about to run', () => {
  const kept = newRecord();
  keepRecord(kept, { stream: 0, text: '"format":1' });
  keepRecord(kept, { stream: 2, text: '{"tick":0,"fingerprint":"a"}' });
  keepRecord(kept, { stream: 1, text: '{"tick":0,"x":1,"y":2}' });
  keepRecord(kept, { stream: 4, text: '2' });
  // No picture with a tick was finished: the start's mark is the last one.
  assert.deepEqual(JSON.parse(joinRecord(kept)), {
    format: 1, ticks: 2, inputs: [{ tick: 0, x: 1, y: 2 }], expect: [{ tick: 0, fingerprint: 'a' }],
  });
  keepRecord(kept, { stream: 3, text: '{"tick":2,"fingerprint":"b"}' });
  keepRecord(kept, { stream: 4, text: '7' });
  const crashed = JSON.parse(joinRecord(kept));
  assert.equal(crashed.ticks, 7);
  assert.deepEqual(crashed.expect.map((m) => m.tick), [0, 2]);
});

test('a sound part is read as its starts', () => {
  const bytes = new Uint8Array(16);
  const view = new DataView(bytes.buffer);
  view.setUint32(0, 3, true);
  view.setUint32(4, 2, true);
  view.setFloat32(8, 0.5, true);
  view.setFloat32(12, 0.75, true);
  const [only] = splitFrame(new Uint8Array(part(SOUND, [...bytes])));
  assert.equal(only.kind, SOUND);
  assert.deepEqual(readSounds(only.bytes), [{ kind: 3, variant: 2, gain: 0.5, rate: 0.75 }]);
  assert.throws(() => readSounds(new Uint8Array(5)), /cut off/);
});

const shadow = () => new Uint8Array([8, ...u32(7), ...u32(2048)]);

test('a shadow target is a depth texture that compares, with no colour', () => {
  const gl = fakeGl();
  const targets = new Map();
  runGap(gl, targets, shadow());
  const image = gl.calls.find((c) => c[0] === 'texImage2D');
  assert.deepEqual(image.slice(1, 6), ['TEXTURE_2D', 0, 'DEPTH_COMPONENT24', 2048, 2048]);
  const params = gl.calls.filter((c) => c[0] === 'texParameteri').map((c) => c.slice(2));
  assert.ok(params.some(([n, v]) => n === 'TEXTURE_COMPARE_MODE' && v === 'COMPARE_REF_TO_TEXTURE'));
  assert.ok(params.some(([n, v]) => n === 'TEXTURE_MIN_FILTER' && v === 'LINEAR'));
  assert.ok(gl.calls.some((c) => c[0] === 'framebufferTexture2D' && c[2] === 'DEPTH_ATTACHMENT'));
  assert.ok(!gl.calls.some((c) => c[0] === 'framebufferTexture2D' && c[2] === 'COLOR_ATTACHMENT0'));
  assert.ok(!gl.calls.some((c) => c[0] === 'createRenderbuffer'));
  assert.equal(targets.get(7).width, 2048);
});

test('a new shadow target takes the old one\'s place', () => {
  const gl = fakeGl();
  const targets = new Map();
  runGap(gl, targets, shadow());
  runGap(gl, targets, shadow());
  assert.equal(gl.calls.filter((c) => c[0] === 'deleteTexture').length, 1);
  assert.equal(gl.calls.filter((c) => c[0] === 'deleteFramebuffer').length, 1);
  assert.equal(targets.size, 1);
});

test('a shadow target that is not complete is refused', () => {
  const gl = fakeGl();
  const bad = new Proxy(gl, { get: (t, n) => (n === 'checkFramebufferStatus' ? () => 'INCOMPLETE' : t[n]) });
  assert.throws(() => runGap(bad, new Map(), shadow()), /target 7 is incomplete/);
});
