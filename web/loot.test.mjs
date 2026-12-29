// The two loot events (web/facts.js) and the recordings with loot on.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { readRecording } from '../tools/replay-file.mjs';
import { KEY } from './analytics.js';
import {
  FACT_FIND_COLLECTED, FACT_FIND_DROPPED, FACT_RUN_STARTED, FACT_RUN_TICKS, factFound,
} from './facts.js';

// One fact's number: the find, its rank, whether it changes a move, how many
// are worn (src/web/scene.blood).
const value = (no, rank, moves, held) => no + 16 * rank + 64 * moves + 128 * held;

test('a drop and a pick-up become the two catalogued events', () => {
  const held = new Map();
  globalThis.localStorage = {
    getItem: (key) => held.get(key) ?? null,
    setItem: (key, text) => held.set(key, text),
    removeItem: (key) => held.delete(key),
  };
  factFound(FACT_RUN_STARTED, 1, 0);
  factFound(FACT_RUN_TICKS, 600, 0);
  factFound(FACT_FIND_DROPPED, value(7, 0, 0, 0), 0);
  factFound(FACT_FIND_COLLECTED, value(1, 2, 1, 2), 0);
  const got = JSON.parse(held.get(KEY)).recent.filter((r) => r.event.startsWith('find_'));
  assert.deepEqual(got.map(({ event, props }) => [event, props.find_id, props.rarity, props.run_ms]),
    [['find_dropped', 7, 'pebble', 10000], ['find_collected', 1, 'pearl', 10000]]);
  assert.equal(got[1].props.changes_move, true);
  assert.equal(got[1].props.held_count, 2);
});

test('the two recordings with loot say so, and keep their answers', () => {
  for (const name of ['loot-1', 'loot-2']) {
    const text = readFileSync(new URL(`../replays/${name}.json`, import.meta.url), 'utf8');
    const got = readRecording(text);
    assert.equal(got.loot, true);
    assert.equal(got.expect.at(-1).tick, got.ticks);
  }
});
