// Whether a picture in a full slot of the backpack reaches into its rank's
// frame, for tools/check-bag.mjs and tools/check-touch.mjs items. The frame is
// taken away and the panel is pictured with and without the finds' pictures:
// inside the frame's lines and pointed corners the two must be the same.

// Put in through the page's own sheet: its policy allows no new style.
const rules = (chrome, list) => chrome.run(`(() => {
  const sheet = document.styleSheets[0];
  (window.bare ??= []).push(...${JSON.stringify(list)}.map((rule) => sheet.cssRules[sheet.insertRule(rule, sheet.cssRules.length)]));
})()`);
const restore = (chrome) => chrome.run(`(() => {
  const sheet = document.styleSheets[0];
  for (const rule of window.bare ?? []) sheet.deleteRule([...sheet.cssRules].indexOf(rule));
  window.bare = [];
})()`);
const png = async (chrome) => (await chrome.send('Page.captureScreenshot', { format: 'png' })).data;

/// The full slots measured, and the finds whose picture lies in the frame.
export async function artInFrame(chrome) {
  await rules(chrome, ['#bag .bag-slot::after, #bag .bag-slot::before, #bag .bag-drop { visibility: hidden }']);
  const drawn = await png(chrome);
  await rules(chrome, ['#bag .bag-slot.full > svg { visibility: hidden }',
    '#bag .bag-ink { object-position: -9999px 0 }']);
  const bare = await png(chrome);
  await restore(chrome);
  return chrome.run(`(async () => {
    const read = async (data) => {
      const image = new Image();
      image.src = 'data:image/png;base64,' + data;
      await image.decode();
      const canvas = document.createElement('canvas');
      [canvas.width, canvas.height] = [image.width, image.height];
      const paint = canvas.getContext('2d', { willReadFrequently: true });
      paint.drawImage(image, 0, 0);
      return paint;
    };
    const drawn = await read(${JSON.stringify(drawn)});
    const bare = await read(${JSON.stringify(bare)});
    const scale = drawn.canvas.width / window.innerWidth;
    const bag = document.getElementById('bag');
    const sheet = bag.classList.contains('sheet');
    const slots = [...bag.querySelectorAll('.bag-slot.full')];
    const inFrame = [];
    let seen = 0;
    for (const one of slots) {
      const box = one.getBoundingClientRect();
      const u = sheet ? 1 : box.width / (one.classList.contains('bag-worn') ? 46 : 58);
      const [x, y] = [Math.ceil(box.x * scale), Math.ceil(box.y * scale)];
      const [w, h] = [Math.floor(box.right * scale) - x, Math.floor(box.bottom * scale) - y];
      const a = drawn.getImageData(x, y, w, h).data;
      const b = bare.getImageData(x, y, w, h).data;
      const line = Math.floor(4.3 * u * scale);
      const pearl = one.classList.contains('rank-2');
      const corner = pearl ? (sheet && box.height < 48 ? 7 : 9) * u * scale : 0;
      const mark = 17 * u * scale;
      let in_ = 0;
      let out = 0;
      for (let row = 0; row < h; row += 1) {
        for (let col = 0; col < w; col += 1) {
          const at = (row * w + col) * 4;
          if (Math.max(...[0, 1, 2].map((c) => Math.abs(a[at + c] - b[at + c]))) <= 12) continue;
          out += 1;
          const [right, below] = [w - 1 - col, h - 1 - row];
          // Under the rank's mark nothing of the frame shows.
          if (right < mark && row < mark) continue;
          if (Math.min(col, row, right, below) < line
            || Math.min(col + row, col + below, right + below) < corner - 1) in_ += 1;
        }
      }
      if (out > 0) seen += 1;
      if (in_ > 0) inFrame.push(one.dataset.find + ' (' + in_ + ')');
    }
    return { slots: slots.length, seen, inFrame };
  })()`);
}

// One slot pictured as each rank in turn, in grey, with its find, mark and
// colour taken away: the pixels that differ between each two frames.
export async function framesApart(chrome) {
  await rules(chrome, ['.rank-0, .rank-1, .rank-2 { --rank: #555 }',
    '#bag .bag-slot > *, #bag .bag-slot::before { visibility: hidden }', 'html { filter: grayscale(1) }']);
  const box = await chrome.run(`(() => {
    const one = document.querySelector('#bag .bag-slot.full:not(.chosen):not(.bag-worn)');
    window.framed = { one, was: one.className };
    const r = one.getBoundingClientRect();
    return { x: r.x, y: r.y, width: r.width, height: r.height, scale: 1 };
  })()`);
  const made = [];
  for (const rank of [0, 1, 2]) {
    await chrome.run(`window.framed.one.className = window.framed.was.replace(/rank-\\d/, 'rank-${rank}')`);
    made.push((await chrome.send('Page.captureScreenshot', { format: 'png', clip: box })).data);
  }
  await chrome.run('window.framed.one.className = window.framed.was');
  await restore(chrome);
  return chrome.run(`(async () => {
    const read = async (data) => {
      const image = new Image();
      image.src = 'data:image/png;base64,' + data;
      await image.decode();
      const canvas = document.createElement('canvas');
      [canvas.width, canvas.height] = [image.width, image.height];
      const paint = canvas.getContext('2d');
      paint.drawImage(image, 0, 0);
      return paint.getImageData(0, 0, image.width, image.height).data;
    };
    const [a, b, c] = await Promise.all(${JSON.stringify(made)}.map(read));
    const apart = (p, q) => {
      let count = 0;
      for (let i = 0; i < p.length; i += 4) if (Math.abs(p[i] - q[i]) > 24) count += 1;
      return count;
    };
    return [apart(a, b), apart(b, c), apart(a, c)];
  })()`);
}
