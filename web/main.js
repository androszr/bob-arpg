// The page: asks Blood for each picture and carries it out. Nothing here knows
// about the game; facts.js only names what to count.
import { applyGpu } from './blood-gpu.js';
import {
  FACT_DUNGEON_NUMBER, FACT_SOUND, FACT_TUTORIAL_SEEN, factFound, loadFailed, pictureHidden, pictureShown, runEnded, runResumed,
} from './facts.js';
import {
  FACT, RECORD, SOUND, TEXT, joinRecord, keepRecord, newRecord, readFact, readRecord, readSounds, readText, runGap,
  splitFrame,
} from './gap.js';
import { readSettings, saveSetting } from './settings.js';
import { createSound } from './sound.js';
import { showText } from './words.js';

const ROOM = 2 * 1024 * 1024;
const canvas = document.getElementById('scene');
const note = document.getElementById('note');

const query = new URLSearchParams(location.search);
function held(name, fallback, lo, hi) {
  const asked = Number.parseInt(query.get(name) ?? '', 10);
  return Number.isNaN(asked) ? fallback : Math.min(hi, Math.max(lo, asked));
}
const bodies = held('bodies', 0, 0, 5000);
const freeze = held('freeze', -1, -1, 3600);
// The address holds the dungeon's number; anything but a whole number from 1 to
// 999999 opens number 1. Without one the game opens dungeon 1, and ?arena=1 (or
// what the checks of the arena ask) opens the arena.
function dungeonAsked() {
  const asked = query.get('dungeon');
  if (asked === null) return ['arena', 'quiet', 'measure', 'worn', 'take', 'carried', 'dress'].some((name) => query.has(name)) ? 0 : 1;
  return /^[1-9][0-9]{0,5}$/.test(asked) ? Number(asked) : 1;
}
// The picture checks and the measurement ask for a crowd; without that it is
// the game.
const play = !query.has('bodies') && !query.has('freeze');
const flags = (held('reverse', 0, 0, 1) === 1 ? 1 : 0) | (held('glow', 1, 0, 1) === 0 ? 2 : 0)
  | (play ? 4 : 0) | (held('quiet', 0, 0, 1) === 1 ? 8 : 0)
  // The full arena that tools/check-feel.mjs measures.
  | (held('measure', 0, 0, 1) === 1 ? 16 : 0)
  // A find worn from the start, for tools/check-loot.mjs.
  | (held('worn', 0, 0, 12) * 256)
  // The two scenes of tools/check-loot.mjs take.
  | (held('take', 0, 0, 2) * 64)
  // Finds carried from the start, for tools/check-bag.mjs.
  | (held('carried', 0, 0, 12) * 4096)
  // The first-run words are not seen yet; ?tutorial=0 leaves them out.
  | (play && !readSettings().tutorial_seen && query.get('tutorial') !== '0' ? 32 : 0);
const dungeon = play ? dungeonAsked() : 0;
// The seed of a dungeon run, for its fights and finds: the time, unless asked.
const seed = dungeon === 0 ? 1 : held('seed', Date.now(), 0, Number.MAX_SAFE_INTEGER);

function showAddress(number) {
  const next = new URL(location.href);
  next.searchParams.set('dungeon', String(number));
  history.replaceState(null, '', next);
}

let running = true;
// Set when a check takes the drawing over; input is still taken.
let driven = false;
// Whether a picture has been drawn; a failure before that is a failed load.
let opened = false;
let size = null;
let gl = null;
const targets = new Map();
const kept = newRecord();
// The events since the last picture that was drawn: what a crash would lose.
let unseen = [];

function fail(message, reload = false) {
  running = false;
  note.textContent = message;
  if (reload) {
    const button = document.createElement('button');
    button.textContent = 'Reload';
    button.addEventListener('click', () => location.reload());
    note.append(' ', button);
  }
  note.hidden = false;
}

// The numbers of the events, as src/web/input.blood reads them.
const INPUT = {
  down: 1, move: 2, up: 3, dashDown: 4, dashUp: 5, release: 6, hidden: 7, pointerLost: 8,
  flareDown: 9, flareUp: 10, standDown: 11, standUp: 12, show: 13, sound: 14, calm: 15, next: 16, again: 17,
  go: 18, hitDown: 19, hitUp: 20, croakDown: 21, croakUp: 22, keysUp: 23, lesson: 24, take: 25,
  bag: 26, bagDrop: 27, bagRow: 28, bagKey: 29, dress: 30,
};

// What each key asks as it goes down and up: the kind and, for the movement
// keys, the way (0 up, 1 left, 2 down, 3 right) and whether it is down. By the
// key's place, so that other keyboard layouts work.
const goKey = (way) => ({ down: [INPUT.go, way, 1], up: [INPUT.go, way, 0] });
const KEYS = {
  KeyW: goKey(0),
  KeyA: goKey(1),
  KeyS: goKey(2),
  KeyD: goKey(3),
  KeyE: { down: [INPUT.take] },
  Digit1: { down: [INPUT.hitDown], up: [INPUT.hitUp] },
  Digit2: { down: [INPUT.croakDown], up: [INPUT.croakUp] },
  Space: { down: [INPUT.dashDown], up: [INPUT.dashUp] },
  ShiftLeft: { down: [INPUT.standDown], up: [INPUT.standUp] },
  ShiftRight: { down: [INPUT.standDown], up: [INPUT.standUp] },
  KeyH: { down: [INPUT.lesson] },
  KeyN: { down: [INPUT.next] },
  KeyR: { down: [INPUT.again] },
  // The backpack; what each means is Blood's to say.
  KeyB: { down: [INPUT.bag] },
  KeyX: { down: [INPUT.bagDrop] },
  Escape: { down: [INPUT.bagKey, 0] },
  ArrowUp: { down: [INPUT.bagKey, 1] },
  ArrowDown: { down: [INPUT.bagKey, 2] },
};

// The samples of every sound, made by Blood once, before anything is drawn.
function soundBank(game, room) {
  const bank = new Map();
  for (let kind = 0; ; kind += 1) {
    for (let variant = 0; ; variant += 1) {
      const count = Number(game.sound_bank(kind, variant, room, ROOM));
      if (count === -1 && variant === 0) return bank;
      if (count === -1) break;
      if (count < 0) throw new Error(`There are no samples for sound ${kind} (${count}).`);
      const numbers = new Float32Array(game.memory.buffer.slice(room, room + 4 * count));
      bank.set(`${kind}:${variant}`, { rate: numbers[0], samples: numbers.subarray(1) });
    }
  }
}

// Command, Control or Option held, those keys themselves included.
const shortcut = (event) => event.metaKey || event.ctrlKey || event.altKey;

// What the Mac asks and the keys say about the look and sound of a fight.
function attend(send, sound) {
  // In the capture phase, so that sound is allowed before the input is taken.
  for (const name of ['pointerdown', 'keydown']) window.addEventListener(name, () => sound.unlock(), true);
  window.addEventListener('keydown', (event) => {
    if (event.code === 'KeyM' && !event.repeat && !shortcut(event)) send(INPUT.sound, 0, 0);
  });
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  const tell = () => send(INPUT.calm, calm.matches ? 1 : 0, 0);
  calm.addEventListener('change', tell);
  tell();
  document.addEventListener('visibilitychange', () => {
    const hidden = document.visibilityState === 'hidden';
    sound.hidden(hidden);
    if (hidden) pictureHidden();
  });
}

function listen(send) {
  const at = (kind, event) => {
    const box = canvas.getBoundingClientRect();
    send(kind, event.clientX - box.left, event.clientY - box.top);
  };
  canvas.addEventListener('pointerdown', (event) => {
    canvas.setPointerCapture(event.pointerId);
    if (event.button === 0) at(INPUT.down, event);
    if (event.button === 2) at(INPUT.flareDown, event);
  });
  // While another button is down, the left one's press and release come as a
  // move that names the button.
  canvas.addEventListener('pointermove', (event) => {
    if (event.button === 0) at((event.buttons & 1) !== 0 ? INPUT.down : INPUT.up, event);
    else if (event.button === 2) at((event.buttons & 2) !== 0 ? INPUT.flareDown : INPUT.flareUp, event);
    else at(INPUT.move, event);
  });
  canvas.addEventListener('pointerup', (event) => {
    if (event.button === 0) at(INPUT.up, event);
    if (event.button === 2) at(INPUT.flareUp, event);
  });
  for (const name of ['pointercancel', 'lostpointercapture']) {
    canvas.addEventListener(name, () => send(INPUT.pointerLost, 0, 0));
  }
  window.addEventListener('contextmenu', (event) => event.preventDefault());
  const tell = ([kind, x = 0, y = 0]) => send(kind, x, y);
  window.addEventListener('keydown', (event) => {
    if (event.code === 'Space' || event.code.startsWith('Arrow')) event.preventDefault();
    // A shortcut lets go of every key: macOS sends no key-up while Command is
    // down, so he would run on by himself.
    if (shortcut(event)) {
      send(INPUT.keysUp, 0, 0);
      return;
    }
    if (!event.repeat && KEYS[event.code]) tell(KEYS[event.code].down);
  });
  // A press on a row of the backpack's panel, or on its Drop button. It takes no
  // focus, so that Space presses nothing, and never reaches the canvas.
  const bag = document.getElementById('bag');
  bag.addEventListener('mousedown', (event) => event.preventDefault());
  bag.addEventListener('click', (event) => {
    const row = event.target.closest('[data-row]');
    if (row) send(INPUT.bagRow, Number(row.dataset.row), event.target.closest('button') ? 1 : 0);
  });
  window.addEventListener('keyup', (event) => {
    if (event.code === 'Space') event.preventDefault();
    if (KEYS[event.code]?.up) tell(KEYS[event.code].up);
  });
  window.addEventListener('blur', () => send(INPUT.release, 0, 0));
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') send(INPUT.hidden, 0, 0);
  });
  window.addEventListener('pagehide', () => runEnded());
  // A page that has stopped (a crash, lost graphics) starts no run again.
  window.addEventListener('pageshow', (event) => { if (event.persisted && running) runResumed(); });
}

// An error that says why the game could not start (web/facts.js).
function because(reason, error) {
  return Object.assign(error, { reason });
}

function failedToStart(error) {
  if (!opened) loadFailed(error.reason);
  console.error(error);
  // A crash in the browser says little, so the run is written out to repeat it.
  if (joinRecord(kept)) console.log('recording', joinRecord(kept), 'then', JSON.stringify(unseen));
  fail(error.message);
}

function contextEvent(lost) {
  if (lost) fail('The graphics stopped.', true);
}

async function start() {
  const { instance } = await WebAssembly.instantiateStreaming(fetch('game.wasm'), {})
    .catch((error) => { throw because('module_failed', error); });
  const game = instance.exports;
  game.__wasm_call_ctors?.();
  if (dungeon !== 0) showAddress(dungeon);
  const scene = game.scene_open(BigInt(seed), bodies, freeze, flags, dungeon);
  const room = game.blood_alloc(ROOM, 16) >>> 0;
  if (scene === 0n || room === 0) throw new Error('The scene could not be opened.');
  // The outfit a run starts in, for tools/check-gear.mjs: up to five finds by
  // their numbers, told before the first picture.
  if (play) {
    for (const part of (query.get('dress') ?? '').split(',').slice(0, 5)) {
      if (/^[0-9]{1,2}$/.test(part)) game.scene_input(scene, INPUT.dress, Number(part), 0);
    }
  }

  const sound = createSound(play ? soundBank(game, room) : new Map());
  if (play) {
    const send = (kind, x, y) => {
      if (!running) return;
      unseen.push([kind, Math.round(x), Math.round(y)]);
      game.scene_input(scene, kind, x, y);
    };
    attend(send, sound);
    listen(send);
  }

  // One picture. Answers the milliseconds spent in Blood and in the browser.
  function draw(now) {
    const css = size ?? { width: window.innerWidth, height: window.innerHeight };
    const before = performance.now();
    // First what this picture's ticks will be told, so that the recording
    // holds it even if one of them crashes.
    const told = Number(game.scene_ask(scene, now, room, ROOM));
    if (told < 0) throw new Error(`The scene could not be asked (${told}).`);
    for (const part of splitFrame(new Uint8Array(game.memory.buffer, room, told))) {
      if (part.kind === RECORD) keepRecord(kept, readRecord(part.bytes));
    }
    const length = Number(game.scene_frame(scene, now, css.width, css.height,
      window.devicePixelRatio, room, ROOM));
    const between = performance.now();
    if (length < 0) throw new Error(`The scene gave no picture (${length}).`);
    // A new view each time: the memory may have grown during the call.
    const facts = [];
    for (const part of splitFrame(new Uint8Array(game.memory.buffer, room, length))) {
      if (part.kind === FACT) {
        facts.push(readFact(part.bytes));
      } else if (part.kind === RECORD) {
        keepRecord(kept, readRecord(part.bytes));
      } else if (part.kind === SOUND) {
        sound.play(readSounds(part.bytes));
      } else if (part.kind === TEXT) {
        showText(readText(part.bytes));
      } else if (part.kind === 0) {
        applyGpu(canvas, part.bytes, contextEvent);
        if (canvas.dataset.bwGpu === 'none') throw because('no_webgl', new Error('This browser has no WebGL2.'));
      } else {
        gl ??= canvas.getContext('webgl2');
        runGap(gl, targets, part.bytes);
      }
    }
    const done = performance.now();
    // Only now is the picture drawn, so only now is a fact about it true.
    opened = true;
    unseen = [];
    for (const { code, value } of facts) {
      if (code === FACT_SOUND) sound.set(value === 1);
      if (code === FACT_DUNGEON_NUMBER) showAddress(value);
      if (code === FACT_TUTORIAL_SEEN) saveSetting('tutorial_seen', true);
      factFound(code, value, done);
    }
    return { blood: between - before, browser: done - between };
  }

  function loop(now) {
    if (!running || driven) return;
    try {
      draw(now);
      if (play && document.visibilityState !== 'hidden') pictureShown(now);
    } catch (error) {
      failedToStart(error);
      return;
    }
    requestAnimationFrame(loop);
  }

  requestAnimationFrame(loop);

  // Blood's read-out for the checks, as numbers; [] without Bob.
  function state() {
    const length = Number(game.scene_state(scene, room, ROOM));
    if (length < 0) throw new Error(`The scene gave no state (${length}).`);
    return Array.from(new Float64Array(game.memory.buffer.slice(room, room + 8 * length)));
  }

  // For the picture checks and the measurement (tools/).
  return {
    draw,
    state,
    record: () => joinRecord(kept),
    context: () => gl ?? canvas.getContext('webgl2'),
    // For the dungeon's check: a recording played in the picture.
    play(text) {
      const bytes = new TextEncoder().encode(text);
      new Uint8Array(game.memory.buffer, room, bytes.length).set(bytes);
      return game.scene_play(scene, room, bytes.length) !== 0;
    },
    // For the fight's check, which gives input to a stopped page (input.blood).
    input: (kind, x, y) => game.scene_input(scene, kind, x, y),
    canvas,
    sound,
    stop: () => { driven = true; },
    // A fixed canvas size in CSS pixels, whatever the window.
    setSize(width, height) {
      size = { width, height };
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
    },
  };
}

window.ready = start().then((game) => { window.game = game; return true; }, (error) => {
  failedToStart(error);
  throw error;
});
