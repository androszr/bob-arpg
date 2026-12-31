// tools/chip-time.mjs on made-up numbers: the line, its refusals and the
// verdict. No Chrome.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { judgeLine, lineThrough, middleRun, roomOf, utilization } from './chip-time.mjs';

const points = (f) => [1, 2, 4, 8].map((n) => [n, f(n)]);

test('a clean line gives its slope', () => {
  const line = lineThrough(points((n) => 0.5 + 3 * n));
  assert.ok(Math.abs(line.slope - 3) < 1e-9 && Math.abs(line.base - 0.5) < 1e-9);
  const got = judgeLine(points((n) => 0.5 + 3 * n), 0.3);
  assert.ok(Math.abs(got.ms - 3) < 1e-9);
  assert.equal(got.not, undefined);
});

test('a bent line is refused', () => {
  const got = judgeLine([[1, 3], [2, 6], [4, 24], [8, 24]], 0.3);
  assert.match(got.not, /off the line/);
  assert.equal(got.ms, undefined);
});

test('our own code too slow is refused', () => {
  const got = judgeLine(points((n) => 3 * n), 1.6);
  assert.match(got.not, /our code/);
});

test('roomOf at 5.9, 6.2, 6.3 and 6.6 ms gives three, two, one and no yes', () => {
  const yes = (ms) => roomOf(ms).verdicts.filter((v) => v === 'yes').length;
  assert.deepEqual([5.9, 6.2, 6.3, 6.6].map(yes), [3, 2, 1, 0]);
  assert.deepEqual(roomOf(6.3).verdicts, ['yes', 'no', 'no']);
  assert.equal(roomOf(5.9).room, 0.6);
});

test('a busy scene gives not settled, never a yes', () => {
  assert.deepEqual(roomOf(1, true).verdicts, ['not settled', 'not settled', 'not settled']);
  assert.deepEqual(roomOf(null).verdicts, ['not settled', 'not settled', 'not settled']);
});

test('the middle of three runs counts, and one refused run is left out', () => {
  assert.equal(middleRun([{ ms: 5 }, { ms: 3 }, { ms: 4 }]).ms, 4);
  assert.equal(middleRun([{ ms: 5 }, { not: 'x' }, { ms: 4 }]).ms, 5);
  assert.equal(middleRun([{ ms: 5 }, { not: 'x' }, { not: 'y' }]).not, 'x');
});

test("the chip's load is read from what ioreg prints", () => {
  assert.equal(utilization('  "PerformanceStatistics" = {"Device Utilization %"=17,"Other"=3}'), 17);
  assert.equal(utilization('nothing here'), null);
});
