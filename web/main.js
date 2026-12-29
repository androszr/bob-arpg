// The page: asks Blood for each picture and carries it out. Nothing here knows
// about the game; facts.js only names what to count.
import { applyGpu } from './blood-gpu.js';
import { factFound, loadFailed } from './facts.js';
import { FACT, readFact, runGap, splitFrame } from './gap.js';

const ROOM = 2 * 1024 * 1024;
const canvas = document.getElementById('scene');
const note = document.getElementById('note');

const query = new URLSearchParams(location.search);
function held(name, fallback, lo, hi) {
  const asked = Number.parseInt(query.get(name) ?? '', 10);
  return Number.isNaN(asked) ? fallback : Math.min(hi, Math.max(lo, asked));
}
const bodies = held('bodies', 300, 0, 5000);
const freeze = held('freeze', -1, -1, 3600);
const flags = (held('reverse', 0, 0, 1) === 1 ? 1 : 0) | (held('glow', 1, 0, 1) === 0 ? 2 : 0);

let running = true;
// Whether a picture has been drawn; a failure before that is a failed load.
let opened = false;
let size = null;
let gl = null;
const targets = new Map();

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

// An error that says why the game could not start (web/facts.js).
function because(reason, error) {
  return Object.assign(error, { reason });
}

function failedToStart(error) {
  if (!opened) loadFailed(error.reason);
  console.error(error);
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
  const scene = game.scene_open(1n, bodies, freeze, flags);
  const room = game.blood_alloc(ROOM, 16) >>> 0;
  if (scene === 0n || room === 0) throw new Error('The scene could not be opened.');

  // One picture. Answers the milliseconds spent in Blood and in the browser.
  function draw(now) {
    const css = size ?? { width: window.innerWidth, height: window.innerHeight };
    const before = performance.now();
    const length = Number(game.scene_frame(scene, now, css.width, css.height,
      window.devicePixelRatio, room, ROOM));
    const between = performance.now();
    if (length < 0) throw new Error(`The scene gave no picture (${length}).`);
    // A new view each time: the memory may have grown during the call.
    const facts = [];
    for (const part of splitFrame(new Uint8Array(game.memory.buffer, room, length))) {
      if (part.kind === FACT) {
        facts.push(readFact(part.bytes));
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
    for (const { code, value } of facts) factFound(code, value, done);
    return { blood: between - before, browser: done - between };
  }

  function loop(now) {
    if (!running) return;
    try {
      draw(now);
    } catch (error) {
      failedToStart(error);
      return;
    }
    requestAnimationFrame(loop);
  }

  requestAnimationFrame(loop);

  // For the picture checks and the measurement (tools/).
  return {
    draw,
    context: () => gl ?? canvas.getContext('webgl2'),
    canvas,
    stop: () => { running = false; },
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
