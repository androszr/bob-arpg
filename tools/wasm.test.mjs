// The loader's buffer helper, against a stand-in module whose memory grows
// during a call, which is when an old view would stop working.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withBytes } from './wasm.mjs';

test('bytes are read back after memory grows during the call', () => {
  const memory = new WebAssembly.Memory({ initial: 1 });
  const freed = [];
  const exports = {
    memory,
    blood_alloc: () => 64,
    blood_free: (ptr, len) => freed.push([ptr, len]),
  };
  const out = withBytes(exports, Uint8Array.of(1, 2, 3), (ptr) => {
    memory.grow(1);
    new Uint8Array(memory.buffer)[ptr] = 9;
    return 'done';
  });
  assert.equal(out.result, 'done');
  assert.deepEqual([...out.bytes], [9, 2, 3]);
  assert.deepEqual(freed, [[64, 3]]);
});

test('a refused buffer is an error', () => {
  const exports = { memory: new WebAssembly.Memory({ initial: 1 }), blood_alloc: () => 0 };
  assert.throws(() => withBytes(exports, Uint8Array.of(1), () => {}), /no room/);
});
