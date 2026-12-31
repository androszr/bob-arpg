// What a fight feels like, in Chrome. Builds first, serves build/web on
// 127.0.0.1 and starts Chrome with a throwaway profile inside build/.
//
//   node tools/check-feel.mjs smooth     the full crowd, three runs, hidden: how
//                                        fast pictures are finished, not the
//                                        screen's rate (tools/smooth.mjs).
//                                        --take-the-screen after it opens a window
//                                        for three runs of 20 s and takes the
//                                        screen and keyboard: only the person asks
//                                        for that
//   node tools/check-feel.mjs feedback   flash, sparks, sound, its key, reduced
//                                        motion, a click during a hit pause
//   node tools/check-feel.mjs events     the two counted events, nothing sent out
//   node tools/check-feel.mjs effects    the numbers over heavy hits, the click
//                                        before a bug strikes, the hum and the
//                                        flare's white flash, with pictures in
//                                        build/feel-effects/
//
// Exit 0 or 1.
import { spawnSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { screenAsked, startChrome, TAKE_SCREEN, unlessGone } from './chrome.mjs';
import { address, serve } from './serve.mjs';
import { smooth as measureSmooth } from './smooth.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const WIDTH = 1600;
const HEIGHT = 1000;
const TICK_MS = 1000 / 60;
// What the first press may cost, in milliseconds.
const FIRST_PRESS_MS = 30;
const STALL_MS = 60;
const UNIT = 1024;
const ARENA = 40 * UNIT;

const wait = (ms) => new Promise((done) => setTimeout(done, ms));

let failed = 0;
function report(name, ok, detail) {
  if (!ok) failed += 1;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}: ${detail}`);
}

// The read-out of src/web/scene.blood; what the feel adds follows the enemies.
function decode(a) {
  if (a[0] !== 2) throw new Error(`the read-out has version ${a[0]}, this check reads 2`);
  const count = a[42];
  const enemies = [];
  for (let i = 0; i < count; i += 1) {
    const [id, kind, x, y, life] = a.slice(43 + 5 * i, 48 + 5 * i);
    enemies.push({ id, kind, x, y, life });
  }
  const [flashes, sparks, marks, bodies, trail, shakeX, shakeZ, pause, holds, on, calm, starts] = a.slice(43 + 5 * count);
  return {
    enemies, tick: a[1], x: a[2], y: a[3], goalX: a[6], goalY: a[7], running: a[8] === 1,
    matrix: a.slice(12, 28), width: a[30], height: a[31], inside: a[33], kills: a[34], life: a[35],
    state: a[36], sweeps: a[37], flares: a[38],
    print: (BigInt(a[29]) * 4294967296n + BigInt(a[28])).toString(16).padStart(16, '0'),
    flashes, sparks, marks, bodies, trail, shake: Math.hypot(shakeX, shakeZ), pause, holds,
    on: on === 1, calm: calm === 1, starts,
  };
}

// Where a spot of the ground (rules' units) is on the canvas.
function onScreen(at, x, y) {
  const m = at.matrix;
  const [wx, wz] = [(x - ARENA / 2) / UNIT, (y - ARENA / 2) / UNIT];
  const part = (row) => m[row] * wx + m[row + 8] * wz + m[row + 12];
  return [(part(0) / part(3) + 1) / 2 * at.width, (1 - part(1) / part(3)) / 2 * at.height];
}

const mouse = (chrome) => (type, x, y, more = {}) => chrome.send('Input.dispatchMouseEvent',
  { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1, ...more });

async function click(chrome, x, y) {
  const send = mouse(chrome);
  await send('mouseMoved', x, y, { button: 'none', buttons: 0 });
  await send('mousePressed', x, y);
  await send('mouseReleased', x, y);
}

const key = (chrome, type, code, text, number) => chrome.send('Input.dispatchKeyEvent',
  { type, code, key: text, windowsVirtualKeyCode: number });
const pressM = async (chrome) => {
  await key(chrome, 'rawKeyDown', 'KeyM', 'm', 77);
  await key(chrome, 'keyUp', 'KeyM', 'm', 77);
};

async function open(chrome, base, query = '') {
  await chrome.goto(`${base}${query}`);
  await unlessGone(chrome.run('window.ready'), chrome.gone);
}

// --- smooth ----------------------------------------------------------------

let takeScreen = false;
const smooth = (base) => measureSmooth(base,
  { scene: '?measure=1', dashes: true, press: true, finds: true, feel: true, onScreen: takeScreen, report });

// --- feedback ---------------------------------------------------------------

// The page stopped, and drawn from here a tick at a time, so that each picture
// can be asked what it showed.
async function feedback(base) {
  const out = `${ROOT}build/feel-check`;
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  // A window that holds the whole canvas set below: a press outside the window
  // reaches nothing, and the window Chrome opens by itself is smaller.
  const chrome = await startChrome({ args: ['--window-size=1280,900'] });
  try {
    await open(chrome, base, '?arena=1&seed=1');
    await chrome.run('(window.game.stop(), window.game.setSize(1280, 800), window.clockMs = 0, window.game.draw(0))');
    // One picture, or `n`; answers the last read-out.
    const draw = async (n = 1) => decode(await chrome.run(`(() => {
      for (let i = 0; i < ${n}; i += 1) { window.clockMs += ${TICK_MS}; window.game.draw(window.clockMs); }
      return window.game.state();
    })()`));
    const sound = () => chrome.run(`({ made: window.game.sound.context !== null, played: window.game.sound.played,
      gain: window.game.sound.level(), state: window.game.sound.context?.state ?? 'none' })`);
    const send = mouse(chrome);
    const shift = (type) => key(chrome, type, 'ShiftLeft', 'Shift', 16);

    let now = await draw();
    for (let i = 0; i < 100 && now.life >= 100; i += 1) now = await draw(60);
    let heard = await sound();
    report('1 silent before the first click', now.life < 100 && !heard.made && heard.played === 0 && now.starts === 0,
      `Bob was hurt (life ${now.life}); sounds started ${heard.played}, audio ${heard.state}`);

    // The first press makes the page able to sound, and must not hold it up:
    // how long that took inside the press, and the longest the page then stood
    // still. Chrome is muted here, so its sound device is a stand-in and the
    // figure can only be smaller: this checks the order of our own calls.
    await chrome.run(`(() => {
      const sound = window.game.sound;
      const unlock = sound.unlock.bind(sound);
      window.first = null;
      sound.unlock = () => {
        if (window.first) return unlock();
        const from = performance.now();
        unlock();
        window.first = { inPress: performance.now() - from, stall: 0 };
        let last = performance.now();
        const tick = () => {
          const now = performance.now();
          window.first.stall = Math.max(window.first.stall, now - last);
          last = now;
          if (now - from < 600) setTimeout(tick, 0);
        };
        setTimeout(tick, 0);
      };
    })()`);
    // The first click, then a ring round the middle until bugs are at hand.
    await click(chrome, 640, 300);
    await wait(900);
    const first = await chrome.run('({ ...window.first, sink: window.game.sound.context?.sinkId })');
    report('1b the first press does not hold the page', first.inPress < FIRST_PRESS_MS && first.stall < STALL_MS
      && first.sink === '',
    `${first.inPress?.toFixed(1)} ms inside the press, longest stand after it ${first.stall?.toFixed(1)} ms; `
      + `${first.sink === '' ? 'the usual sound device' : `sound device ${JSON.stringify(first.sink)}`}`);
    const near = (at) => at.enemies.filter((e) => Math.hypot(e.x - at.x, e.y - at.y) < 3 * UNIT)
      .sort((a, b) => Math.hypot(a.x - at.x, a.y - at.y) - Math.hypot(b.x - at.x, b.y - at.y));
    const gather = async (least) => {
      let at = await draw(20);
      for (let i = 0; i < 600 && (at.state !== 0 || near(at).length < least); i += 1) {
        if (i % 3 === 0 && at.state === 0) {
          const turn = i * 0.35;
          await click(chrome, ...onScreen(at, ARENA / 2 + Math.cos(turn) * 5 * UNIT,
            ARENA / 2 + Math.sin(turn) * 5 * UNIT));
        }
        at = await draw(8);
      }
      if (near(at).length < least) throw new Error('no pack came within reach');
      return at;
    };
    // Shift and the button held toward the nearest enemy.
    let aim = [0, 0];
    const startSweeping = async (at) => {
      aim = onScreen(at, near(at)[0].x, near(at)[0].y);
      await shift('rawKeyDown');
      await send('mouseMoved', ...aim, { button: 'none', buttons: 0 });
      await send('mousePressed', ...aim);
    };
    const stopSweeping = async () => {
      await send('mouseReleased', ...aim);
      await shift('keyUp');
    };

    now = await gather(4);
    await draw(20);
    now = await gather(4);
    // Count what each picture starts.
    let before = now;
    let played = (await sound()).played;
    await startSweeping(now);
    let swept = null;
    let struck = null;
    for (let i = 0; i < 90 && !struck; i += 1) {
      const at = await draw();
      const total = (await sound()).played;
      if (!swept && at.sweeps > before.sweeps) swept = total - played;
      const lives = new Map(before.enemies.map((e) => [e.id, e.life]));
      const hurt = at.enemies.some((e) => lives.has(e.id) && e.life < lives.get(e.id)) || at.kills > before.kills;
      if (hurt) struck = { flashes: at.flashes, sparks: at.sparks, sounds: total - played };
      before = at;
      played = total;
    }
    const picture = await chrome.send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(`${out}/struck.png`, Buffer.from(picture.data, 'base64'));
    heard = await sound();
    report('2 a sweep is seen and heard', swept > 0 && struck !== null && struck.flashes > 0 && struck.sparks > 0
      && struck.sounds > 0 && heard.state === 'running',
    `in its own picture: ${swept} sound(s) for the sweep; at the first hit ${struck?.flashes} flashing, `
      + `${struck?.sparks} sparks, ${struck?.sounds} sound(s); audio ${heard.state}`);
    await stopSweeping();

    // The sound key.
    const sweepFor = async (pictures) => {
      const at = await gather(3);
      await startSweeping(at);
      const from = { played: (await sound()).played, sweeps: at.sweeps };
      let shake = 0;
      let calm = false;
      let last = at;
      for (let i = 0; i < pictures; i += 4) {
        last = await draw(4);
        shake = Math.max(shake, last.shake);
        calm ||= last.calm;
      }
      await stopSweeping();
      return { sounds: (await sound()).played - from.played, sweeps: last.sweeps - from.sweeps, shake, calm, kills: last.kills - at.kills };
    };
    await pressM(chrome);
    const muted = await sweepFor(60);
    const off = await sound();
    await pressM(chrome);
    const back = await sweepFor(60);
    const on = await sound();
    report('3 the sound key', muted.sweeps > 0 && muted.sounds === 0 && off.gain === 0 && back.sounds > 0 && on.gain > 0,
      `off: ${muted.sweeps} sweeps, ${muted.sounds} sounds, level ${off.gain}; on again: ${back.sounds} sounds`);

    // Reduced motion.
    const moving = await sweepFor(120);
    await chrome.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    await wait(200);
    await draw(30);
    const still = await sweepFor(120);
    await chrome.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: '' }] });
    report('4 reduced motion', moving.shake > 0 && still.calm && still.shake === 0 && still.kills > 0,
      `shake ${moving.shake.toFixed(3)} m without the setting; with it ${still.shake} m over ${still.kills} kills`);

    // A click during a hit pause.
    await wait(200);
    let paused = null;
    for (let tries = 0; tries < 10 && !paused; tries += 1) {
      const at = await gather(3);
      await startSweeping(at);
      for (let i = 0; i < 120; i += 1) {
        const next = await draw();
        if (next.pause > 0 && next.state === 0) { paused = next; break; }
      }
      await stopSweeping();
    }
    if (!paused) throw new Error('no hit pause came');
    // On bare ground, so that the click is a place to run to and no attack: the
    // spot, a few metres from Bob, that is farthest from every bug.
    const places = [];
    for (let turn = 0; turn < 16; turn += 1) {
      const x = paused.x + Math.cos(turn * Math.PI / 8) * 4 * UNIT;
      const y = paused.y + Math.sin(turn * Math.PI / 8) * 4 * UNIT;
      if (x < UNIT || y < UNIT || x > ARENA - UNIT || y > ARENA - UNIT) continue;
      places.push({ x, y, room: Math.min(...paused.enemies.map((e) => Math.hypot(e.x - x, e.y - y))) });
    }
    const bare = places.sort((a, b) => b.room - a.room)[0];
    await click(chrome, ...onScreen(paused, bare.x, bare.y));
    const during = await draw();
    let after = during;
    let pictures = 1;
    while (pictures < 30 && after.tick === paused.tick) { after = await draw(); pictures += 1; }
    report('5 a click during a hit pause', during.tick === paused.tick && during.goalX === paused.goalX
      && after.tick > paused.tick && Math.hypot(after.goalX - bare.x, after.goalY - bare.y) < UNIT / 2,
    `held at tick ${paused.tick} with ${paused.pause.toFixed(0)} ms to go; taken at tick ${after.tick}, `
      + `${pictures} pictures later; target ${after.goalX},${after.goalY} for a click at `
      + `${bare.x.toFixed(0)},${bare.y.toFixed(0)}`);

    // The same inputs through the rules alone, which have no feel code.
    const end = decode(await chrome.run('window.game.state()'));
    const text = await chrome.run('window.game.record()');
    writeFileSync(`${out}/fight-live.json`, text);
    const last = JSON.parse(text).expect.at(-1);
    const replayed = spawnSync(process.execPath, ['tools/parity.mjs', '--crowd', out], { cwd: ROOT, encoding: 'utf8' });
    report('6 the same fight without the feel', replayed.status === 0 && last.tick === end.tick
      && last.fingerprint === end.print && end.holds > 0,
    `live ${end.print} at tick ${end.tick} after ${end.holds} hit pauses and ${end.kills} kills; `
      + `the rules alone, on the recording: ${replayed.status === 0 ? 'the same' : replayed.stdout + replayed.stderr}`);
    report('errors', chrome.errors.length === 0, chrome.errors.join(' | ') || 'none');
  } finally {
    await chrome.close();
  }
}

// --- events -----------------------------------------------------------------

async function events(base) {
  const chrome = await startChrome();
  try {
    const asked = [];
    chrome.listen((method, params) => {
      if (method === 'Network.requestWillBeSent') asked.push(params.request.url);
      if (method === 'Network.webSocketCreated') asked.push(params.url);
    });
    await chrome.send('Network.enable');
    await open(chrome, base, '?arena=1');
    await wait(800);
    await click(chrome, 700, 300);
    await wait(800);
    await pressM(chrome);
    await wait(500);
    await chrome.goto(`${base}counts.html`);
    const stored = JSON.parse(await chrome.run("localStorage.getItem('arpg-blood.counts') ?? '{}'"));
    const found = (name) => (stored.recent ?? []).filter((e) => e.event === name);
    const rate = found('frame_rate_sampled');
    const toggled = found('sound_toggled');
    report('frame_rate_sampled', rate.length === 1 && rate[0].props.average_fps > 0 && rate[0].props.duration_ms > 0,
      JSON.stringify(rate.map((e) => e.props)));
    report('sound_toggled', toggled.length === 1 && toggled[0].props.on === false,
      JSON.stringify(toggled.map((e) => e.props)));
    const elsewhere = asked.filter((url) => !url.startsWith(base) && !url.startsWith('data:'));
    report('nothing sent out', asked.length > 0 && elsewhere.length === 0,
      `${asked.length} requests, all to this Mac${elsewhere.length ? `; NOT: ${elsewhere.join(' ')}` : ''}`);
    report('errors', chrome.errors.length === 0, chrome.errors.join(' | ') || 'none');
  } finally {
    await chrome.close();
  }
}

// --- effects ----------------------------------------------------------------

// The kinds of src/web/sound.blood.
const WARN = 13;
const HUM_KIND = 14;
// A pixel as white as only a flash, this many at least in one, and never more
// than this part of the picture.
const WHITE = 240;
const FLASH_LEAST = 5000;
const FLASH_MOST_PART = 0.1;

// A page stopped and drawn a tick at a time.
async function stoppedAt(chrome, base, query) {
  await open(chrome, base, query);
  await chrome.run('(window.game.stop(), window.game.setSize(1280, 800), window.clockMs = 0, window.game.draw(0))');
  return async (n = 1) => decode(await chrome.run(`(() => {
    for (let i = 0; i < ${n}; i += 1) { window.clockMs += ${TICK_MS}; window.game.draw(window.clockMs); }
    return window.game.state();
  })()`));
}

const shot = async (chrome, path) => {
  const picture = await chrome.send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(path, Buffer.from(picture.data, 'base64'));
};

// Draws one picture and counts its white pixels, read right after it is drawn.
// With `keep`, the canvas itself as a PNG too: a screenshot of a stopped page
// can show an older picture.
const whites = (chrome, keep = false) => chrome.run(`(() => {
  window.clockMs += ${TICK_MS};
  window.game.draw(window.clockMs);
  const gl = window.game.context();
  const { width, height } = window.game.canvas;
  const png = ${keep} ? window.game.canvas.toDataURL('image/png').split(',')[1] : '';
  const pixels = new Uint8Array(width * height * 4);
  gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
  let n = 0;
  for (let i = 0; i < pixels.length; i += 4) {
    if (pixels[i] >= ${WHITE} && pixels[i + 1] >= ${WHITE} && pixels[i + 2] >= ${WHITE}) n += 1;
  }
  return { n, of: width * height, png };
})()`);
const savePng = (path, png) => writeFileSync(path, Buffer.from(png, 'base64'));

const flareAt = async (chrome, x, y) => {
  const send = mouse(chrome);
  await send('mouseMoved', x, y, { button: 'none', buttons: 0 });
  await send('mousePressed', x, y, { button: 'right', buttons: 2 });
  await send('mouseReleased', x, y, { button: 'right', buttons: 0 });
};

// One flare: the white pixels before it and in each of 40 pictures from it on,
// with a picture saved in the flash's third.
async function flare(chrome, base, query, save) {
  const draw = await stoppedAt(chrome, base, query);
  await draw(90);
  const before = await whites(chrome);
  await flareAt(chrome, 900, 300);
  const after = [];
  const pngs = [];
  for (let i = 0; i < 40; i += 1) {
    const seen = await whites(chrome, save !== undefined);
    after.push(seen.n - before.n);
    pngs.push(seen.png);
  }
  // The pictures running in which the ground is white.
  const first = after.findIndex((n) => n >= FLASH_LEAST);
  let long = 0;
  while (first >= 0 && after[first + long] >= FLASH_LEAST) long += 1;
  // The third picture of the flash.
  if (save !== undefined && long > 2) savePng(save, pngs[first + 2]);
  return {
    before: before.n, of: before.of, long, most: Math.max(...after),
    rest: Math.max(0, ...after.slice(first + long)), stray: after.filter((n) => n >= FLASH_LEAST).length - long,
  };
}

const flashed = (seen, from, to) => seen.long >= from && seen.long <= to && seen.stray === 0
  && seen.most <= seen.of * FLASH_MOST_PART;
const told = (seen) => `${seen.before} white before; ${seen.long} pictures running with at least ${FLASH_LEAST} more, `
  + `most ${seen.most} of ${seen.of}, then ${seen.rest}`;

async function effects(base) {
  const out = `${ROOT}build/feel-effects`;
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  const chrome = await startChrome({ args: ['--window-size=1280,900'] });
  try {
    // The flash, in the empty arena, and on the painted floors of the three looks.
    const arena = await flare(chrome, base, '?arena=1&quiet=1', `${out}/flare.png`);
    report('1 a flare lights the ground white for a moment',
      arena.before === 0 && arena.rest === 0 && flashed(arena, 6, 9), told(arena));
    for (const [name, number] of [['cellars', 1], ['roots', 2], ['comb', 3]]) {
      const floor = await flare(chrome, base, `?dungeon=${number}&seed=1`, `${out}/flare-${name}.png`);
      report(`2 the flash on the floor of the ${name}`, flashed(floor, 6, 9) && floor.rest < FLASH_LEAST / 5,
        told(floor));
    }
    const calm = (value) => chrome.send('Emulation.setEmulatedMedia',
      { features: [{ name: 'prefers-reduced-motion', value }] });
    await calm('reduce');
    const still = await flare(chrome, base, '?arena=1&quiet=1');
    await calm('');
    report('3 with reduced motion it lasts half as long',
      still.before === 0 && still.rest === 0 && flashed(still, 3, 5), told(still));

    // The crowd: the numbers, the clicks and the hum.
    const draw = await stoppedAt(chrome, base, '?measure=1');
    await chrome.run(`(() => {
      const sound = window.game.sound;
      const play = sound.play.bind(sound);
      window.heard = [];
      sound.play = (starts) => {
        for (const { kind } of starts) window.heard.push({ kind, at: window.clockMs });
        play(starts);
      };
    })()`);
    const sound = () => chrome.run(`({ made: window.game.sound.context !== null,
      humming: window.game.sound.humming, level: window.game.sound.level() })`);
    // `n` pictures, each with its read-out and the numbers over it.
    const watch = async (n) => (await chrome.run(`(() => {
      const seen = [];
      for (let i = 0; i < ${n}; i += 1) {
        window.clockMs += ${TICK_MS};
        window.game.draw(window.clockMs);
        const shown = [...document.querySelectorAll('#hits span')].filter((s) => !s.hidden).map((s) => s.textContent);
        seen.push({ state: window.game.state(), shown });
      }
      return seen;
    })()`)).map(({ state, shown }) => ({ at: decode(state), shown }));

    let now = await draw(60);
    const before = await sound();
    const send = mouse(chrome);
    const shift = (type) => key(chrome, type, 'ShiftLeft', 'Shift', 16);
    const nearest = (at) => [...at.enemies].sort((a, b) => Math.hypot(a.x - at.x, a.y - at.y)
      - Math.hypot(b.x - at.x, b.y - at.y))[0];
    let aim = onScreen(now, nearest(now).x, nearest(now).y);
    await shift('rawKeyDown');
    await send('mouseMoved', ...aim, { button: 'none', buttons: 0 });
    await send('mousePressed', ...aim);
    now = await draw(3);
    const after = await sound();

    const pictures = [];
    let saved = 0;
    for (let i = 0; i < 180; i += 1) {
      const seen = await watch(5);
      pictures.push(...seen);
      now = seen.at(-1).at;
      if (seen.at(-1).shown.length > saved) {
        saved = seen.at(-1).shown.length;
        await shot(chrome, `${out}/numbers.png`);
      }
      aim = onScreen(now, nearest(now).x, nearest(now).y);
      await send('mouseMoved', ...aim, { button: 'left', buttons: 1 });
    }
    await flareAt(chrome, ...aim);
    // The third picture of the flash: two after the one that shows the flare.
    for (let i = 0; i < 30 && (await draw()).flares === now.flares; i += 1);
    await draw();
    const lit = await whites(chrome, true);
    savePng(`${out}/flare-crowd.png`, lit.png);
    await send('mouseReleased', ...aim);
    await shift('keyUp');

    // After the button is let go: when the last blow fell, and what still shows.
    const rest = await watch(180);
    let blow = -1;
    let lives = new Map(now.enemies.map((e) => [e.id, e.life]));
    let kills = now.kills;
    rest.forEach(({ at }, i) => {
      if (at.kills > kills || at.enemies.some((e) => lives.has(e.id) && e.life < lives.get(e.id))) blow = i;
      lives = new Map(at.enemies.map((e) => [e.id, e.life]));
      kills = at.kills;
    });
    const late = rest.slice(blow + 62);
    const all = pictures.concat(rest);
    const most = Math.max(...all.map((p) => p.shown.length));
    const wrong = all.flatMap((p) => p.shown).filter((text) => !/^[1-9]\d*$/.test(text));
    report('4 a number on each heavy hit', most > 0 && most <= 12 && wrong.length === 0
      && late.length > 0 && late.every((p) => p.shown.length === 0),
    `${all.filter((p) => p.shown.length > 0).length} of ${all.length} pictures with numbers, most ${most} at once, `
      + `${wrong.length} not a whole number above 0; ${late.length} pictures from 1 s after the last blow, `
      + `${late.filter((p) => p.shown.length > 0).length} with a number`);

    const heard = await chrome.run('window.heard');
    const clicks = heard.filter((h) => h.kind === WARN).map((h) => h.at);
    const crowded = Math.max(0, ...clicks.map((at) => clicks.filter((t) => t >= at && t - at < 499).length));
    report('5 a click before a bug strikes', clicks.length > 0 && crowded <= 3,
      `${clicks.length} clicks, at most ${crowded} in 0.5 s; at ${clicks.slice(0, 12).map((t) => (t / 1000).toFixed(2)).join(' ')}`
      + `${clicks.length > 12 ? ' ...' : ''} s`);

    await pressM(chrome);
    await draw(5);
    const off = await sound();
    await pressM(chrome);
    await draw(5);
    const on = await sound();
    report('6 a hum behind everything', !before.made && !before.humming && after.humming && after.level === 1
      && off.level === 0 && on.humming && on.level === 1 && !heard.some((h) => h.kind === HUM_KIND),
    `before the first press ${before.humming ? 'humming' : 'none'}; after it ${after.humming ? 'humming' : 'none'} `
      + `at level ${after.level}; after M level ${off.level}; after M again ${on.level}`);
    report('errors', chrome.errors.length === 0, chrome.errors.join(' | ') || 'none');
  } finally {
    await chrome.close();
  }
}

const CASES = { smooth, feedback, events, effects };
const asked = process.argv[2];
const usage = (why = '') => {
  console.error(`use: node tools/check-feel.mjs smooth [${TAKE_SCREEN}]|feedback|events|effects${why}`);
  process.exit(1);
};
if (!Object.hasOwn(CASES, asked ?? '')) usage();
const more = process.argv.slice(3);
if (asked === 'smooth') {
  try {
    takeScreen = screenAsked(more);
  } catch (error) {
    usage(` (${error.message})`);
  }
} else if (more.length) usage();
const built = spawnSync('bash', ['tools/build.sh'], { cwd: ROOT, stdio: 'inherit' });
if (built.status !== 0) process.exit(1);
const server = await serve(`${ROOT}build/web`);
try {
  await CASES[asked](address(server));
} finally {
  server.close();
}
process.exitCode = failed === 0 ? 0 : 1;
