// The cleared-pack event (web/facts.js).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { KEY } from './analytics.js';
import { FACT_PACK_CLEARED, FACT_PACK_SIZE, factFound } from './facts.js';

test('a cleared pack becomes one event with its size and time', () => {
  const held = new Map();
  globalThis.localStorage = {
    getItem: (key) => held.get(key) ?? null,
    setItem: (key, text) => held.set(key, text),
    removeItem: (key) => held.delete(key),
  };
  factFound(FACT_PACK_SIZE, 12, 0);
  factFound(FACT_PACK_CLEARED, 150, 0);
  const got = JSON.parse(held.get(KEY)).recent.filter((r) => r.event === 'pack_cleared');
  assert.equal(got.length, 1);
  assert.equal(got[0].props.enemies, 12);
  assert.equal(got[0].props.duration_ms, 2500);
});
