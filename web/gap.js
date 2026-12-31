// Carries out our own orders (src/web/gap.blood) for what blood-web's kit
// lacks, and splits a frame into its parts. Remove with gap.blood.

const KIT = 0;
const GAP = 1;
// A game fact to count, not a drawing order (web/facts.js).
export const FACT = 2;
// A line of the run's recording to keep (src/web/record.blood).
export const RECORD = 3;
// The sounds that start with this picture (web/sound.js).
export const SOUND = 4;
// Words to show over the picture (web/words.js).
export const TEXT = 5;
// How many 32-bit numbers follow each order's byte.
const OPERANDS = { 1: 4, 2: 3, 3: 1, 4: 4, 5: 2, 6: 2, 7: 2, 8: 2 };

export function splitFrame(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const parts = [];
  let at = 0;
  while (at < bytes.length) {
    if (at + 5 > bytes.length) throw new Error('frame: a part is cut off');
    const kind = bytes[at];
    const length = view.getUint32(at + 1, true);
    if (kind !== KIT && kind !== GAP && kind !== FACT && kind !== RECORD && kind !== SOUND && kind !== TEXT) throw new Error(`frame: unknown part ${kind}`);
    if (at + 5 + length > bytes.length) throw new Error('frame: a part is cut off');
    parts.push({ kind, bytes: bytes.subarray(at + 5, at + 5 + length) });
    at += 5 + length;
  }
  return parts;
}

// A fact part is two 32-bit numbers: the code and its whole number.
export function readFact(bytes) {
  if (bytes.length !== 8) throw new Error('frame: a fact is cut off');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return { code: view.getUint32(0, true), value: view.getUint32(4, true) };
}

// A sound part is one start after another: the kind, the variant, how loud and
// how fast.
export function readSounds(bytes) {
  if (bytes.length % 16 !== 0) throw new Error('frame: a sound is cut off');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return Array.from({ length: bytes.length / 16 }, (_, i) => ({
    kind: view.getUint32(16 * i, true),
    variant: view.getUint32(16 * i + 4, true),
    gain: view.getFloat32(16 * i + 8, true),
    rate: view.getFloat32(16 * i + 12, true),
  }));
}

// A record part is the stream's byte and then text: 0 the head, 1 an input,
// 2 an expected fingerprint, 3 the newest tick and its fingerprint, 4 the tick
// the run is about to reach, sent before those ticks are run.
export function readRecord(bytes) {
  if (bytes.length < 1) throw new Error('frame: a record is cut off');
  return { stream: bytes[0], text: new TextDecoder().decode(bytes.slice(1)) };
}

// A text part is the slot's byte and then the words.
export function readText(bytes) {
  if (bytes.length < 1) throw new Error('frame: a text is cut off');
  return { slot: bytes[0], text: new TextDecoder().decode(bytes.slice(1)) };
}

export const newRecord = () => ({ head: '', inputs: [], marks: [], end: '', until: 0 });

export function keepRecord(kept, { stream, text }) {
  if (stream === 0) {
    // Another head starts another run: the next dungeon, or a recording played.
    if (kept.head) Object.assign(kept, newRecord());
    kept.head = text;
  }
  else if (stream === 1) kept.inputs.push(text);
  else if (stream === 2) kept.marks.push(text);
  else if (stream === 3) kept.end = text;
  else if (stream === 4) kept.until = Number(text);
}

// The lines as one recording (docs/replay-format.md); '' before there is one.
// After a crash in a tick it runs to the ticks that were about to run, so that
// playing it meets the crash; the last expected answer is then before its end.
export function joinRecord({ head, inputs, marks, end, until }) {
  const last = end || marks.at(-1);
  if (!head || !last) return '';
  const reached = JSON.parse(last).tick;
  const ticks = Math.max(reached, until);
  if (ticks === 0) return '';
  const expect = marks.filter((mark) => JSON.parse(mark).tick < reached).concat(last);
  return `{${head},"ticks":${ticks},"inputs":[${inputs.join(',')}],"expect":[${expect.join(',')}]}`;
}

function needFloatTargets(gl) {
  if (!gl.getExtension('EXT_color_buffer_float')) {
    throw new Error('This graphics card cannot draw into high-range pictures (EXT_color_buffer_float is missing).');
  }
}

function drop(gl, targets, id) {
  const old = targets.get(id);
  if (!old) return;
  gl.deleteFramebuffer(old.fbo);
  if (old.tex) gl.deleteTexture(old.tex);
  for (const buffer of old.buffers ?? []) gl.deleteRenderbuffer(buffer);
  targets.delete(id);
}

function complete(gl, id) {
  if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
    throw new Error(`gap: target ${id} is incomplete`);
  }
}

function sceneTarget(gl, targets, id, width, height, asked) {
  needFloatTargets(gl);
  drop(gl, targets, id);
  const samples = Math.min(asked, gl.getParameter(gl.MAX_SAMPLES));
  const fbo = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  const buffers = [[gl.RGBA16F, gl.COLOR_ATTACHMENT0], [gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT]]
    .map(([format, slot]) => {
      const buffer = gl.createRenderbuffer();
      gl.bindRenderbuffer(gl.RENDERBUFFER, buffer);
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, format, width, height);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, slot, gl.RENDERBUFFER, buffer);
      return buffer;
    });
  complete(gl, id);
  targets.set(id, { fbo, buffers, width, height });
}

function plainTarget(gl, targets, id, width, height) {
  needFloatTargets(gl);
  drop(gl, targets, id);
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, width, height, 0, gl.RGBA, gl.HALF_FLOAT, null);
  for (const [name, value] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
    [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) {
    gl.texParameteri(gl.TEXTURE_2D, name, value);
  }
  const fbo = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  complete(gl, id);
  targets.set(id, { fbo, tex, width, height });
}

// A depth picture with no colour, read by comparing against it: the shadow.
function shadowTarget(gl, targets, id, size) {
  drop(gl, targets, id);
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, size, size, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
  for (const [name, value] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
    [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
    [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL]]) {
    gl.texParameteri(gl.TEXTURE_2D, name, value);
  }
  const fbo = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, tex, 0);
  gl.drawBuffers([gl.NONE]);
  gl.readBuffer(gl.NONE);
  complete(gl, id);
  targets.set(id, { fbo, tex, width: size, height: size });
}

function target(targets, id) {
  const found = targets.get(id);
  if (!found) throw new Error(`gap: there is no target ${id}`);
  return found;
}

export function runGap(gl, targets, bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let at = 0;
  while (at < bytes.length) {
    const op = bytes[at];
    at += 1;
    const count = OPERANDS[op];
    if (count === undefined) throw new Error(`gap: unknown order ${op}`);
    if (at + 4 * count > bytes.length) throw new Error(`gap: order ${op} is cut off`);
    const n = Array.from({ length: count }, (_, i) => view.getUint32(at + 4 * i, true));
    const floats = () => Array.from({ length: count }, (_, i) => view.getFloat32(at + 4 * i, true));
    if (op === 1) {
      sceneTarget(gl, targets, n[0], n[1], n[2], n[3]);
    } else if (op === 2) {
      plainTarget(gl, targets, n[0], n[1], n[2]);
    } else if (op === 3) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, n[0] === 0 ? null : target(targets, n[0]).fbo);
    } else if (op === 4) {
      gl.clearColor(...floats());
      // Depth writing must be on here, or depth is not cleared.
      gl.clearDepth(1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    } else if (op === 5) {
      if (n[0]) gl.enable(gl.DEPTH_TEST);
      else gl.disable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LESS);
      gl.depthMask(n[1] !== 0);
    } else if (op === 6) {
      const from = target(targets, n[0]);
      const to = target(targets, n[1]);
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, from.fbo);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, to.fbo);
      gl.blitFramebuffer(0, 0, from.width, from.height, 0, 0, to.width, to.height,
        gl.COLOR_BUFFER_BIT, gl.NEAREST);
    } else if (op === 8) {
      shadowTarget(gl, targets, n[0], n[1]);
    } else {
      gl.activeTexture(gl.TEXTURE0 + n[0]);
      gl.bindTexture(gl.TEXTURE_2D, target(targets, n[1]).tex);
    }
    at += 4 * count;
  }
}
