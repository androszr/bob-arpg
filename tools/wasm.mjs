// The small loader the checks share. A Blood browser file comes with no
// JavaScript of its own and needs no imports.
import { readFileSync } from 'node:fs';

export async function load(path) {
  const { instance } = await WebAssembly.instantiate(readFileSync(path), {});
  // Constructors run once, before any other call.
  instance.exports.__wasm_call_ctors?.();
  return instance.exports;
}

// A view of the module's memory. Take a new one after every call into the
// module: when memory grows, older views stop working.
export function view(exports, ptr, len) {
  return new Uint8Array(exports.memory.buffer, ptr, len);
}

// Copies `bytes` into a buffer inside the module, calls `use(ptr, len)`, and
// returns its result with a copy of what the buffer then holds.
export function withBytes(exports, bytes, use) {
  const ptr = exports.blood_alloc(bytes.length, 16) >>> 0;
  if (ptr === 0) throw new Error(`no room for ${bytes.length} bytes`);
  try {
    view(exports, ptr, bytes.length).set(bytes);
    const result = use(ptr, bytes.length);
    return { result, bytes: view(exports, ptr, bytes.length).slice() };
  } finally {
    exports.blood_free(ptr, bytes.length);
  }
}
