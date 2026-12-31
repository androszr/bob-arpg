// Fingers to inputs: the stick under the left thumb and the buttons. Nothing
// here knows about the game.
import { fitNames } from './words.js';

// A finger this far left of the picture, as a share of its width, is the
// stick's.
const SPLIT = 0.55;
// The thumb's travel in pixels: up to DEAD is nothing, at FULL the knob stops.
const DEAD = 12;
const FULL = 56;
// The buttons that are held, and the ones that ask once.
const HELD = { strike: ['hitDown', 'hitUp'], dash: ['dashDown', 'dashUp'], flare: ['croakDown', 'croakUp'] };
const TAPPED = { backpack: 'bag', take: 'take', next: 'next', again: 'again', skip: 'lesson' };

// The thumb's way from where it landed: x to the right and y up, of length 0 or
// 1. Bob has one speed, so only the way counts.
export function stickAt(origin, at) {
  const dx = at.x - origin.x;
  const dy = origin.y - at.y;
  const far = Math.hypot(dx, dy);
  return far <= DEAD ? [0, 0] : [dx / far, dy / far];
}

// The fingers now down, each by its pointer's number. `send(kind, x, y)` takes
// an input; `kinds` names their numbers.
export function createFingers(send, kinds) {
  let stick = null;
  const buttons = new Map();
  const held = (name) => [...buttons.values()].includes(name);
  const push = ([x, y]) => {
    if (x === stick.way[0] && y === stick.way[1]) return;
    stick.way = [x, y];
    send(kinds.stick, x, y);
  };
  const end = (id) => {
    if (stick?.id === id) {
      push([0, 0]);
      stick = null;
    }
    const name = buttons.get(id);
    if (name === undefined) return;
    buttons.delete(id);
    if (!held(name)) send(kinds[HELD[name][1]], 0, 0);
  };
  return {
    end,
    // A finger on the picture: the stick's at the left, else it asks for the
    // find under it.
    down(id, x, y, width) {
      if (x >= width * SPLIT) send(kinds.down, x, y);
      else stick ??= { id, x, y, way: [0, 0] };
    },
    move(id, x, y) {
      if (stick?.id === id) push(stickAt(stick, { x, y }));
    },
    press(id, name) {
      const first = !held(name);
      buttons.set(id, name);
      if (first) send(kinds[HELD[name][0]], 0, 0);
    },
    tap(name) {
      send(kinds[TAPPED[name]], 0, 0);
    },
    letGo() {
      if (stick) end(stick.id);
      for (const id of [...buttons.keys()]) end(id);
    },
    // Where the stick is drawn: its middle and the knob's place from it.
    stick(x, y) {
      if (!stick) return null;
      const dx = x - stick.x;
      const dy = y - stick.y;
      const share = Math.min(1, FULL / (Math.hypot(dx, dy) || 1));
      return { id: stick.id, x: stick.x, y: stick.y, dx: dx * share, dy: dy * share };
    },
  };
}

// Listens to the page. Fingers take over at the first touch; a mouse or a key
// gives the game back to them. Only pointer events are heard: a finger's click
// would count twice.
export function attachTouch(canvas, send, kinds) {
  const fingers = createFingers(send, kinds);
  const ring = document.getElementById('t-stick');
  let on = false;

  const draw = (event) => {
    const box = canvas.getBoundingClientRect();
    const at = fingers.stick(event.clientX - box.left, event.clientY - box.top);
    if (!at) {
      ring.hidden = true;
    } else if (at.id === event.pointerId) {
      ring.hidden = false;
      ring.style.left = `${at.x + box.left}px`;
      ring.style.top = `${at.y + box.top}px`;
      ring.firstElementChild.style.transform = `translate(${at.dx}px, ${at.dy}px)`;
    }
  };
  const letGo = () => {
    fingers.letGo();
    ring.hidden = true;
  };
  const end = (event) => {
    fingers.end(event.pointerId);
    if (!fingers.stick(0, 0)) ring.hidden = true;
  };
  const turn = (to) => {
    if (on === to) return;
    if (!to) letGo();
    on = to;
    document.body.classList.toggle('touch', to);
    fitNames();
    send(kinds.touch, to ? 1 : 0, 0);
  };

  window.addEventListener('pointerdown', (event) => {
    if (event.pointerType === 'touch') turn(true);
    else if (event.pointerType === 'mouse') turn(false);
  }, true);
  window.addEventListener('keydown', () => turn(false), true);

  const at = (event) => {
    const box = canvas.getBoundingClientRect();
    return [event.clientX - box.left, event.clientY - box.top, box.width];
  };
  canvas.addEventListener('pointerdown', (event) => {
    // With the backpack open a finger on the picture does nothing.
    if (event.pointerType !== 'touch' || !document.getElementById('bag').hidden) return;
    canvas.setPointerCapture(event.pointerId);
    fingers.down(event.pointerId, ...at(event));
    draw(event);
  });
  canvas.addEventListener('pointermove', (event) => {
    if (event.pointerType !== 'touch') return;
    fingers.move(event.pointerId, ...at(event));
    draw(event);
  });

  for (const button of document.querySelectorAll('[data-touch]')) {
    const name = button.dataset.touch;
    // No click, no mouse events after it, no double-tap zoom.
    // While another finger slides, Chrome does not let this one be stopped.
    button.addEventListener('touchstart', (event) => { if (event.cancelable) event.preventDefault(); }, { passive: false });
    if (HELD[name]) {
      button.addEventListener('pointerdown', (event) => {
        button.setPointerCapture(event.pointerId);
        fingers.press(event.pointerId, name);
      });
    } else {
      button.addEventListener('pointerup', () => {
        // The backpack opening lets go of the thumbs.
        if (name === 'backpack') letGo();
        fingers.tap(name);
      });
    }
  }

  // Every end of a finger: lifted, taken by the system, or lost.
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) window.addEventListener(name, end, true);
  window.addEventListener('resize', () => fitNames());
  window.addEventListener('blur', letGo);
  window.addEventListener('pagehide', letGo);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') letGo();
  });
}
