// What a GIF says of itself, read from the file's own blocks: its size, each
// frame's delay in hundredths of a second, and how often it repeats (0 is for
// ever, null is that it says nothing, so it plays once). The pictures are not
// decoded. Throws on anything cut short or unknown. No imports, so that the
// readme's test can use it on any machine.

export function readGif(bytes) {
  let at = 0;
  const need = (n) => {
    if (at + n > bytes.length) throw new Error(`cut short at byte ${bytes.length}`);
  };
  const byte = () => {
    need(1);
    at += 1;
    return bytes[at - 1];
  };
  const two = () => byte() + 256 * byte();
  const take = (n) => {
    need(n);
    at += n;
    return String.fromCharCode(...bytes.subarray(at - n, at));
  };
  const table = (flags) => {
    if (flags & 0x80) take(3 * (2 << (flags & 7)));
  };
  // Sub-blocks, each with its length first, until an empty one.
  const blocks = () => {
    const got = [];
    for (let n = byte(); n; n = byte()) got.push(take(n));
    return got;
  };

  const signature = take(6);
  if (signature !== 'GIF87a' && signature !== 'GIF89a') throw new Error('not a GIF');
  const [width, height, flags] = [two(), two(), byte()];
  take(2);
  table(flags);

  const frames = [];
  let repeats = null;
  let delay = 0;
  for (let mark = byte(); mark !== 0x3b; mark = byte()) {
    if (mark === 0x2c) {
      take(8);
      table(byte());
      take(1);
      blocks();
      frames.push({ delay });
      delay = 0;
    } else if (mark === 0x21) {
      const label = byte();
      const got = blocks();
      if (label === 0xf9 && got[0]?.length === 4) {
        delay = got[0].charCodeAt(1) + 256 * got[0].charCodeAt(2);
      } else if (label === 0xff && got[0] === 'NETSCAPE2.0' && got[1]?.length === 3) {
        repeats = got[1].charCodeAt(1) + 256 * got[1].charCodeAt(2);
      } else if (label !== 0xfe && label !== 0xff) {
        throw new Error(`unknown extension ${label} at byte ${at}`);
      }
    } else {
      throw new Error(`unknown block ${mark} at byte ${at - 1}`);
    }
  }
  return { width, height, frames, repeats };
}
