// The table of tools/pace.sh: targets and Diablo 2 figures come from
// docs/fight.md alone, ticks from the rules test.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import {
  judge, judgeOutfits, readOutfits, readTargets, readTicks, render, renderOutfits,
} from './pace.mjs';

const page = readFileSync(new URL('../docs/fight.md', import.meta.url), 'utf8');
const log = 'x:1: PACE move 18480\nx:2: PACE attack 15000\nx:3: PACE pack 138\nx:4: PACE death 60\n';

test('the four targets and Diablo 2 figures are read from the fight page', () => {
  const rows = readTargets(page);
  assert.deepEqual(rows.map((r) => [r.key, r.ours, r.d2]),
    [['move', 9, 5.49], ['attack', 0.25, 0.6], ['pack', 3, 6.6], ['death', 1, 2.22]]);
});

test('ticks become the page units, and all four meet', () => {
  const got = judge(readTargets(page), readTicks(log));
  assert.deepEqual(got.map((r) => r.value.toFixed(2)), ['9.02', '0.25', '2.30', '1.00']);
  assert.ok(got.every((r) => r.met));
  assert.equal(render(got).split('\n').length, 5);
});

test('an unreachable target is a miss on that line alone', () => {
  const hard = page.replace('| 6.6 | 3.0 |', '| 6.6 | 0.1 |');
  const got = judge(readTargets(hard), readTicks(log));
  assert.deepEqual(got.filter((r) => !r.met).map((r) => r.key), ['pack']);
  assert.match(render(got), /Time to clear a pack.*MISS/);
});

test('a measure that could not be taken misses, and a missing one stops', () => {
  const none = readTicks(log.replace('pack 138', 'pack 4294967295'));
  assert.equal(judge(readTargets(page), none)[2].met, false);
  assert.throws(() => readTicks('x: PACE move 18480'));
});

test('an outfit slower than bare, or past a target, is not met', () => {
  const lines = ['bare|18480|15000|138', 'Reed Cord|19000|15000|130', 'Old Hide|18000|15000|138',
    'Reed Wraps|18480|15000|200'].map((line) => `x:1: PACEOUTFIT ${line}`).join('\n');
  const got = judgeOutfits(readTargets(page), readOutfits(lines));
  assert.deepEqual(got.map((r) => [r.name, r.met, r.slower]),
    [['bare', true, false], ['Reed Cord', true, false], ['Old Hide', false, true], ['Reed Wraps', false, false]]);
  assert.match(renderOutfits(got), /Old Hide.*SLOWER THAN BARE/);
  assert.throws(() => readOutfits('nothing'));
});

test('a shorter or later dash than bare\'s is slower than bare', () => {
  const lines = ['bare|18480|15000|138|7480|25', 'Spring Leg|18480|15000|138|8600|25',
    'short|18480|15000|138|7000|25', 'late|18480|15000|138|7480|26'].map((line) => `x:1: PACEOUTFIT ${line}`).join('\n');
  const got = judgeOutfits(readTargets(page), readOutfits(lines));
  assert.deepEqual(got.map((r) => [r.name, r.slower]),
    [['bare', false], ['Spring Leg', false], ['short', true], ['late', true]]);
  assert.match(renderOutfits(got), /between dashes/);
});
