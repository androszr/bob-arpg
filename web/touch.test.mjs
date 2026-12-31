// The thumbs' sums (web/touch.js), without a browser.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createFingers, stickAt } from './touch.js';

const KINDS = {
  down: 1, dashDown: 4, dashUp: 5, hitDown: 19, hitUp: 20, croakDown: 21, croakUp: 22, stick: 33,
  next: 16, again: 17, lesson: 24, take: 25, bag: 26,
};

function made() {
  const sent = [];
  const fingers = createFingers((kind, x = 0, y = 0) => sent.push([kind, x, y]), KINDS);
  return { sent, fingers };
}

test('the middle and 12 px round it are nothing, further is a way of length one', () => {
  const origin = { x: 100, y: 500 };
  assert.deepEqual(stickAt(origin, { x: 100, y: 500 }), [0, 0]);
  assert.deepEqual(stickAt(origin, { x: 112, y: 500 }), [0, 0]);
  assert.deepEqual(stickAt(origin, { x: 113, y: 500 }), [1, 0]);
  // Up on the screen is y up.
  assert.deepEqual(stickAt(origin, { x: 100, y: 300 }), [0, 1]);
  const [x, y] = stickAt(origin, { x: 70, y: 540 });
  assert.ok(Math.abs(x + 0.6) < 1e-9 && Math.abs(y + 0.8) < 1e-9);
});

test('the left thumb steers from where it lands, and letting it go stops him', () => {
  const { sent, fingers } = made();
  fingers.down(1, 100, 600, 390);
  assert.deepEqual(sent, []);
  fingers.move(1, 100, 540);
  fingers.move(1, 100, 530);
  assert.deepEqual(sent, [[33, 0, 1]]);
  fingers.end(1);
  assert.deepEqual(sent.at(-1), [33, 0, 0]);
  fingers.move(1, 200, 530);
  assert.equal(sent.length, 2);
});

test('a finger right of the left 55 in 100 asks for the find under it, and steers nothing', () => {
  const { sent, fingers } = made();
  fingers.down(1, 300, 400, 390);
  fingers.move(1, 100, 400);
  fingers.end(1);
  assert.deepEqual(sent, [[1, 300, 400]]);
});

test('two fingers at once: one runs while the other strikes', () => {
  const { sent, fingers } = made();
  fingers.down(1, 100, 600, 390);
  fingers.move(1, 160, 600);
  fingers.press(2, 'strike');
  fingers.move(1, 100, 660);
  fingers.end(2);
  assert.deepEqual(sent, [[33, 1, 0], [19, 0, 0], [33, 0, -1], [20, 0, 0]]);
  // A second left finger is not another stick.
  fingers.down(3, 50, 600, 390);
  fingers.move(3, 50, 500);
  fingers.end(3);
  assert.equal(sent.length, 4);
});

test('a button held by two fingers goes up when the last one does', () => {
  const { sent, fingers } = made();
  fingers.press(1, 'dash');
  fingers.press(2, 'dash');
  fingers.end(1);
  assert.deepEqual(sent, [[4, 0, 0]]);
  fingers.end(2);
  fingers.end(2);
  assert.deepEqual(sent, [[4, 0, 0], [5, 0, 0]]);
});

test('a cancel, a lost finger and letting go of all leave nothing held', () => {
  const { sent, fingers } = made();
  fingers.down(1, 100, 600, 390);
  fingers.move(1, 100, 500);
  fingers.press(2, 'strike');
  fingers.press(3, 'flare');
  fingers.letGo();
  assert.deepEqual(sent.slice(3).map(([kind, x, y]) => [kind, x, y]), [[33, 0, 0], [20, 0, 0], [22, 0, 0]]);
  const length = sent.length;
  fingers.end(1);
  fingers.end(2);
  fingers.move(1, 0, 0);
  assert.equal(sent.length, length);
});

test('the other buttons ask once', () => {
  const { sent, fingers } = made();
  for (const name of ['backpack', 'take', 'next', 'again', 'skip']) fingers.tap(name);
  assert.deepEqual(sent.map(([kind]) => kind), [26, 25, 16, 17, 24]);
});
