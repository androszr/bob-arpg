// The moving picture of the readme, "Frame by frame": four boxes of Bob, each a
// film of 48 ticks of the built game, one picture a tick, with real key presses
// in Chrome with no visible window. Bob and the ground are the game's own
// pixels; the frame of each box, its name and its number are added round them.
//
//   node tools/frame-boxes.mjs make    films the four boxes, puts them together,
//                                      makes docs/pictures/frame-by-frame.gif
//                                      and sheets of its frames to look at
//   node tools/frame-boxes.mjs twice   films everything twice and says how many
//                                      frames are the same; writes nothing to
//                                      docs/
//
// Needs ffmpeg on this Mac, for this picture only; no gate needs it. Not to be
// run while speed is being measured. Pictures go to build/frame-boxes/. Exit 0
// or 1.
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { BESIDE, key, onScreen, open, point, report, runCase, saver, shot } from './bob-page.mjs';
import { readGif } from './gif.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const OUT = fileURLToPath(new URL('../build/frame-boxes', import.meta.url));
const PICTURE = `${ROOT}docs/pictures/frame-by-frame.gif`;
const save = saver(OUT);

const FRAMES = 48;
// The game's own pixels in a box, and where the spot of ground under Bob is in it.
const BOX = [360, 290];
const SPOT = [180, 200];
// The frame round a box, the bar with its words and the words' size.
const EDGE = 8;
const BAR = 40;
const WORDS = 26;
const WIDE = 2 * BOX[0] + 3 * EDGE;
const HIGH = 2 * (BAR + BOX[1]) + 3 * EDGE;
const PHONE = 340;
// ffmpeg: frames a second (0.12 s a frame), and the last frame's hundredths.
const RATE = '25/3';
const DELAY = 12;
const LAST = 100;
const MOST_BYTES = 900_000;
const COLOURS = 128;
// A pixel has changed when a colour of it is more than this many levels off.
const CHANGE = 24;
const [MOST_NEXT, MOST_ROUND] = [20, 15];
// How near the edge of a box Bob's green may come.
const CLEAR = 4;

const QUIET = '?quiet=1&tutorial=0&seed=1';
// Gear check's "outfit 1".
const DRESS = '&dress=7,10,15,9,11';
const RUNNING = 3;
const WIDE_SWING = 1;
// The key he runs with and how long before the film: no rock comes into the box.
const WAY = 'a';
const WARM = 40;
// Frames of a swing's film before its press, and ticks he stands between presses.
const LEAD = 12;
const IDLE = 60;

// The palette file's greys, so that the frames are the game's ink and paper.
function grey(name) {
  const palette = readFileSync(`${ROOT}src/web/palette.blood`, 'utf8');
  const value = new RegExp(`^pub const ${name}: f32 = ([0-9.]+)`, 'm').exec(palette)?.[1];
  if (value === undefined) throw new Error(`src/web/palette.blood has no ${name}`);
  const level = Math.round(Number(value) * 255);
  return `rgb(${level}, ${level}, ${level})`;
}

// --- the films -------------------------------------------------------------

const clip = (at) => {
  const [x, y] = onScreen(at, at.drawnX, at.drawnY);
  return { x: Math.round(x - SPOT[0]), y: Math.round(y - SPOT[1]), width: BOX[0], height: BOX[1], scale: 1 };
};

// 48 pictures a tick apart. The box stands still on the picture, or with
// `follow` goes with the spot of ground Bob is over, never with his body.
// `before(i)` acts before the i-th tick.
async function film(page, { follow = false, before = null } = {}) {
  const still = clip(page.at());
  const frames = [];
  for (let i = 0; i < FRAMES; i += 1) {
    await before?.(i);
    const [at] = await page.step(1);
    frames.push({ at, data: await shot(page, follow ? clip(at) : still) });
  }
  frames.forEach((f, i) => {
    if (i && f.at.tick !== frames[i - 1].at.tick + 1) throw new Error(`frame ${i + 1} is not one tick on`);
  });
  return frames;
}

// The lengths of the unbroken runs of frames that `is` holds for.
function runs(frames, is) {
  const got = [];
  frames.forEach((f, i) => {
    if (!is(f.at)) return;
    if (i && is(frames[i - 1].at)) got[got.length - 1] += 1;
    else got.push(1);
  });
  return got;
}

function proved(name, ok, what) {
  if (!ok) throw new Error(`the film "${name}" does not show it: ${what}`);
}

async function running(chrome, base) {
  const page = await open(chrome, base, QUIET);
  await key(page, WAY, true);
  await page.step(WARM);
  const before = page.at();
  const frames = await film(page, { follow: true });
  await key(page, WAY, false);
  const landings = frames.filter((f, i) => f.at.feetDown && !(i ? frames[i - 1].at : before).feetDown).length;
  proved('Running', frames.every((f) => f.at.act === RUNNING) && landings >= 3,
    `${frames.filter((f) => f.at.act === RUNNING).length} frames of running, ${landings} landings`);
  return frames;
}

async function blinking(chrome, base) {
  // A first pass finds when the second blink begins; a double one is passed by.
  const first = await open(chrome, base, QUIET);
  const all = [];
  for (let n = 0; n < 20; n += 1) all.push(...await first.step(60));
  const starts = all.map((at, i) => (at.shut && !all[i - 1]?.shut ? i : -1)).filter((i) => i >= 0);
  const single = (s, i) => i >= 1 && s - starts[i - 1] > FRAMES && !(starts[i + 1] - s <= FRAMES);
  const start = starts.find(single);
  proved('Blinking', start !== undefined, `${starts.length} blinks in ${all.length} ticks`);
  const page = await open(chrome, base, QUIET);
  const lead = (FRAMES - 12) / 2;
  await page.step(start - lead);
  const frames = await film(page);
  const shut = runs(frames, (at) => at.shut);
  proved('Blinking', shut.length === 1 && shut[0] === 12, `eyes shut in runs of ${shut.join(', ') || 'none'}`);
  return frames;
}

async function swinging(chrome, base, name, query) {
  const aimed = async () => {
    const page = await open(chrome, base, query);
    await point(page, BESIDE);
    return page;
  };
  // A first pass finds which press of key 1 gives the Wide swing.
  const first = await aimed();
  let press = 0;
  for (let n = 1; n <= 20 && !press; n += 1) {
    await first.step(IDLE);
    await key(first, '1', true);
    if ((await first.step(1))[0].kind === WIDE_SWING) press = n;
    await key(first, '1', false);
  }
  proved(name, press > 0, 'no Wide swing in 20 presses');
  const page = await aimed();
  for (let n = 1; n < press; n += 1) {
    await page.step(IDLE);
    await key(page, '1', true);
    await page.step(1);
    await key(page, '1', false);
  }
  await page.step(IDLE - LEAD);
  const frames = await film(page, {
    before: async (i) => {
      if (i === LEAD) await key(page, '1', true);
      if (i === LEAD + 1) await key(page, '1', false);
    },
  });
  const swing = runs(frames, (at) => at.kind === WIDE_SWING);
  proved(name, swing.length === 1 && swing[0] === 13 && frames.every((f) => f.at.kind === 0 || f.at.kind === WIDE_SWING),
    `the Wide swing in runs of ${swing.join(', ') || 'none'}, after press ${press}`);
  return frames;
}

async function films(chrome, base) {
  return [
    { name: 'Running', whole: true, frames: await running(chrome, base) },
    { name: 'Blinking', whole: true, frames: await blinking(chrome, base) },
    { name: 'A wide swing', whole: false, frames: await swinging(chrome, base, 'A wide swing', QUIET) },
    { name: 'The same, dressed', whole: false, frames: await swinging(chrome, base, 'The same, dressed', QUIET + DRESS) },
  ];
}

// --- what the frames show ----------------------------------------------------

// Helpers for the page.
const IN_PAGE = `
  const bytes = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
  const picture = (text) => createImageBitmap(new Blob([bytes(text)], { type: 'image/png' }));
  const png = async (canvas) => {
    const got = new Uint8Array(await (await canvas.convertToBlob({ type: 'image/png' })).arrayBuffer());
    let text = '';
    for (let i = 0; i < got.length; i += 32768) text += String.fromCharCode(...got.subarray(i, i + 32768));
    return btoa(text);
  };`;

// Of one film: the most pixels changed in 100 between neighbours and from the
// last frame to the first, and the frames where Bob's green nears the edge.
async function measured(page, frames) {
  return page.chrome.run(`(async (texts) => {
    ${IN_PAGE}
    const [w, h] = [${BOX[0]}, ${BOX[1]}];
    const paint = new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true });
    const pixels = [];
    for (const text of texts) {
      paint.drawImage(await picture(text), 0, 0);
      pixels.push(paint.getImageData(0, 0, w, h).data);
    }
    const changed = (a, b) => {
      let n = 0;
      for (let i = 0; i < a.length; i += 4) {
        if (Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2])) > ${CHANGE}) n += 1;
      }
      return 100 * n / (w * h);
    };
    const near = [];
    pixels.forEach((d, f) => {
      for (let y = 0; y < h; y += 1) {
        for (let x = 0; x < w; x += 1) {
          if (x >= ${CLEAR} && x < w - ${CLEAR} && y >= ${CLEAR} && y < h - ${CLEAR}) continue;
          const i = 4 * (y * w + x);
          if (d[i + 1] > 80 && d[i + 1] > d[i] * 1.6 && d[i + 1] > d[i + 2] * 1.3) {
            near.push(f + 1);
            return;
          }
        }
      }
    });
    return {
      next: Math.max(...pixels.slice(1).map((d, i) => changed(pixels[i], d))),
      round: changed(pixels.at(-1), pixels[0]),
      near,
    };
  })(${JSON.stringify(frames.map((f) => f.data))})`);
}

// --- putting together ---------------------------------------------------------

// One frame of the whole picture: four boxes on ink, each with its name and number.
async function composed(page, boxes, i) {
  return page.chrome.run(`(async (boxes) => {
    ${IN_PAGE}
    const canvas = new OffscreenCanvas(${WIDE}, ${HIGH});
    const paint = canvas.getContext('2d');
    paint.imageSmoothingEnabled = false;
    paint.fillStyle = '${grey('INK')}';
    paint.fillRect(0, 0, canvas.width, canvas.height);
    paint.fillStyle = '${grey('PAPER')}';
    paint.font = '${WORDS}px sans-serif';
    paint.textBaseline = 'middle';
    for (let k = 0; k < boxes.length; k += 1) {
      const x = ${EDGE} + (k % 2) * ${BOX[0] + EDGE};
      const y = ${EDGE} + Math.floor(k / 2) * ${BAR + BOX[1] + EDGE};
      paint.textAlign = 'left';
      paint.fillText(boxes[k][0], x + 6, y + ${BAR / 2});
      paint.textAlign = 'right';
      paint.fillText('${i + 1}/${FRAMES}', x + ${BOX[0] - 6}, y + ${BAR / 2});
      paint.drawImage(await picture(boxes[k][1]), x, y + ${BAR});
    }
    return png(canvas);
  })(${JSON.stringify(boxes.map((b) => [b.name, b.frames[i].data]))})`);
}

function encode(folder, out) {
  const made = spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-framerate', RATE,
    '-i', `${folder}/%02d.png`, '-filter_complex',
    `split[a][b];[a]palettegen=max_colors=${COLOURS}:reserve_transparent=0[p];[b][p]paletteuse=dither=none:diff_mode=rectangle`,
    '-loop', '0', '-final_delay', String(LAST), out], { stdio: 'inherit' });
  if (made.status !== 0) throw new Error('ffmpeg did not make the picture');
}

// Sheets of the finished GIF, as a browser shows it: every 6th frame at full
// size and at a phone's width, and all 48 of each box, small.
async function sheets(page, gif) {
  return page.chrome.run(`(async (text) => {
    ${IN_PAGE}
    const decoder = new ImageDecoder({ data: bytes(text), type: 'image/gif' });
    await decoder.tracks.ready;
    await decoder.completed;
    const frames = [];
    for (let i = 0; i < ${FRAMES}; i += 1) frames.push((await decoder.decode({ frameIndex: i })).image);
    const sheet = (w, h) => {
      const canvas = new OffscreenCanvas(w, h);
      return [canvas, canvas.getContext('2d')];
    };
    const sixth = frames.filter((_, i) => i % 6 === 0);
    const every = async (w, h, across) => {
      const [canvas, paint] = sheet(w * across, h * Math.ceil(sixth.length / across));
      sixth.forEach((f, i) => paint.drawImage(f, (i % across) * w, Math.floor(i / across) * h, w, h));
      return png(canvas);
    };
    const [w, h] = [${BOX[0] / 2}, ${(BAR + BOX[1]) / 2}];
    const [all, paint] = sheet(12 * w, 16 * h);
    for (let k = 0; k < 4; k += 1) {
      const [x, y] = [${EDGE} + (k % 2) * ${BOX[0] + EDGE}, ${EDGE} + Math.floor(k / 2) * ${BAR + BOX[1] + EDGE}];
      frames.forEach((f, i) => paint.drawImage(f, x, y, 2 * w, 2 * h,
        (i % 12) * w, (4 * k + Math.floor(i / 12)) * h, w, h));
    }
    return {
      wide: await every(${WIDE}, ${HIGH}, 2),
      phone: await every(${PHONE}, ${Math.round(HIGH * PHONE / WIDE)}, 4),
      all: await png(all),
    };
  })(${JSON.stringify(gif.toString('base64'))})`);
}

// --- the cases ---------------------------------------------------------------

async function make(chrome, base) {
  const boxes = await films(chrome, base);
  const page = { chrome };
  for (const box of boxes) {
    const got = await measured(page, box.frames);
    console.log(`${box.name}: at most ${got.next.toFixed(1)} in 100 pixels change between neighbours, `
      + `${got.round.toFixed(1)} from the last frame to the first`);
    if (box.whole && got.near.length) throw new Error(`Bob nears the edge of "${box.name}" in frames ${got.near.join(', ')}`);
    if (got.next > MOST_NEXT || got.round > MOST_ROUND) throw new Error(`the loop of "${box.name}" is not calm`);
  }
  const folder = `${OUT}/frames`;
  mkdirSync(folder);
  for (let i = 0; i < FRAMES; i += 1) {
    writeFileSync(`${folder}/${String(i).padStart(2, '0')}.png`, Buffer.from(await composed(page, boxes, i), 'base64'));
  }
  const made = `${OUT}/frame-by-frame.gif`;
  encode(folder, made);
  const bytes = readFileSync(made);
  const gif = readGif(bytes);
  const seconds = gif.frames.reduce((sum, f) => sum + f.delay, 0) / 100;
  const right = gif.width === WIDE && gif.height === HIGH && gif.frames.length === FRAMES && gif.repeats === 0
    && gif.frames.every((f, i) => f.delay === (i === FRAMES - 1 ? LAST : DELAY));
  if (!right) throw new Error(`the GIF is not as asked: ${gif.width} by ${gif.height}, ${gif.frames.length} frames`);
  if (bytes.length > MOST_BYTES) throw new Error(`the GIF is ${bytes.length} bytes, over ${MOST_BYTES}`);
  copyFileSync(made, PICTURE);
  const got = await sheets(page, bytes);
  save('sheet-wide', got.wide);
  save('sheet-phone', got.phone);
  save('sheet-all', got.all);
  report('the picture', true, `${bytes.length} bytes, ${gif.width} by ${gif.height}, ${gif.frames.length} frames, `
    + `a loop of ${seconds.toFixed(2)} s, words ${(WORDS * PHONE / WIDE).toFixed(1)} px high at ${PHONE} wide`);
}

async function twice(chrome, base) {
  const [one, two] = [await films(chrome, base), await films(chrome, base)];
  let same = 0;
  one.forEach((box, k) => box.frames.forEach((f, i) => {
    if (f.data === two[k].frames[i].data) same += 1;
  }));
  report('filmed twice', same === 4 * FRAMES, `${same} of ${4 * FRAMES} frames are the same`);
}

// Before anything is built or started.
if (spawnSync('ffmpeg', ['-version'], { stdio: 'ignore' }).status !== 0) {
  console.error('ffmpeg is needed, for this picture only, and was not found. Nothing was changed.');
  process.exit(1);
}
await runCase({ make, twice }, 'frame-boxes.mjs', OUT);
