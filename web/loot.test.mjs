// The two loot events (web/facts.js) and the recordings with loot on.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { readRecording } from '../tools/replay-file.mjs';
import { KEY } from './analytics.js';
import {
  FACT_BAG_CLOSED, FACT_BAG_DROPS, FACT_BAG_OPEN_MS, FACT_BAG_CHANGED, FACT_BAG_SWAPS, FACT_FIND_COLLECTED, FACT_FIND_DROPPED,
  FACT_RUN_STARTED, FACT_RUN_TICKS, factFound,
} from './facts.js';

// One fact's number: the find, its rank, whether it changes a move, how many
// are worn (src/web/scene.blood).
const value = (no, rank, moves, held, by = 0) => no + 32 * rank + 128 * moves + 256 * held + 4096 * by;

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

test('a pick-up says who asked for it, and the worn places stay right', () => {
  const held = new Map();
  globalThis.localStorage = {
    getItem: (key) => held.get(key) ?? null,
    setItem: (key, text) => held.set(key, text),
    removeItem: (key) => held.delete(key),
  };
  factFound(FACT_RUN_STARTED, 1, 0);
  for (const by of [0, 1, 2]) factFound(FACT_FIND_COLLECTED, value(7, 0, 0, 3, by), 0);
  const got = JSON.parse(held.get(KEY)).recent.filter((r) => r.event === 'find_collected').slice(-3);
  assert.deepEqual(got.map((r) => [r.props.taken_by, r.props.held_count, r.props.rarity]),
    [['tongue', 3, 'pebble'], ['key', 3, 'pebble'], ['press', 3, 'pebble']]);
});

test('the new finds and five worn are told apart', () => {
  const held = new Map();
  globalThis.localStorage = {
    getItem: (key) => held.get(key) ?? null,
    setItem: (key, text) => held.set(key, text),
    removeItem: (key) => held.delete(key),
  };
  factFound(FACT_RUN_STARTED, 1, 0);
  factFound(FACT_FIND_COLLECTED, value(17, 2, 0, 5, 1), 0);
  const got = JSON.parse(held.get(KEY)).recent.filter((r) => r.event === 'find_collected').at(-1);
  assert.deepEqual([got.props.find_id, got.props.rarity, got.props.held_count, got.props.taken_by],
    [17, 'pearl', 5, 'key']);
});

test('ten: a thirtieth find with ten worn is told apart from who asked', () => {
  const held = new Map();
  globalThis.localStorage = {
    getItem: (key) => held.get(key) ?? null,
    setItem: (key, text) => held.set(key, text),
    removeItem: (key) => held.delete(key),
  };
  factFound(FACT_RUN_STARTED, 1, 0);
  factFound(FACT_FIND_COLLECTED, value(30, 2, 0, 10, 2), 0);
  const got = JSON.parse(held.get(KEY)).recent.filter((r) => r.event === 'find_collected').at(-1);
  assert.deepEqual([got.props.find_id, got.props.rarity, got.props.held_count, got.props.taken_by],
    [30, 'pearl', 10, 'press']);
});

test('the page draws each rank in the palette\'s colour', () => {
  const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
  const palette = read('../src/web/palette.blood');
  const css = read('./page.css');
  ['PEBBLE', 'SHELL', 'PEARL'].forEach((name, rank) => {
    const found = palette.match(new RegExp(`${name}_COLOUR: \\[f32; 3\\] = \\[([^\\]]+)\\]`));
    assert.ok(found, `${name}_COLOUR`);
    const hex = found[1].split(',').map((v) => Math.round(Number(v) * 255).toString(16).padStart(2, '0')).join('');
    assert.ok(css.includes(`.rank-${rank} { --rank: #${hex}; }`), `rank-${rank} is #${hex}`);
  });
});

test('closing the backpack becomes one catalogued event', () => {
  const held = new Map();
  globalThis.localStorage = {
    getItem: (key) => held.get(key) ?? null,
    setItem: (key, text) => held.set(key, text),
    removeItem: (key) => held.delete(key),
  };
  factFound(FACT_RUN_STARTED, 1, 0);
  factFound(FACT_RUN_TICKS, 600, 0);
  factFound(FACT_BAG_OPEN_MS, 4200, 0);
  factFound(FACT_BAG_SWAPS, 2, 0);
  factFound(FACT_BAG_DROPS, 1, 0);
  factFound(FACT_BAG_CHANGED, 3, 0);
  factFound(FACT_BAG_CLOSED, 7, 0);
  const got = JSON.parse(held.get(KEY)).recent.filter((r) => r.event === 'backpack_closed');
  assert.deepEqual(got.map((r) => [r.props.open_ms, r.props.swaps, r.props.drops, r.props.carried_count, r.props.run_ms]),
    [[4200, 2, 1, 7, 10000]]);
  assert.equal(got[0].props.places_changed, 3);
});
