// The event a champion's end becomes (web/facts.js).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { KEY } from './analytics.js';
import { FACT_CHAMPION, FACT_RUN_STARTED, FACT_RUN_TICKS, factFound } from './facts.js';

test('each code becomes champion_fought with its change, ending and time', () => {
  const held = new Map();
  globalThis.localStorage = {
    getItem: (key) => held.get(key) ?? null,
    setItem: (key, text) => held.set(key, text),
    removeItem: (key) => held.delete(key),
  };
  assert.equal(FACT_CHAMPION, 37);
  factFound(FACT_RUN_STARTED, 2, 0);
  factFound(FACT_RUN_TICKS, 600, 0);
  for (let code = 0; code < 6; code += 1) factFound(FACT_CHAMPION, code, 0);
  const got = JSON.parse(held.get(KEY)).recent.filter((r) => r.event === 'champion_fought');
  assert.deepEqual(got.map(({ props }) => [props.change, props.ending, props.run_ms]), [
    ['hard_shell', 'beaten', 10000], ['hard_shell', 'bob_fell', 10000],
    ['quick', 'beaten', 10000], ['quick', 'bob_fell', 10000],
    ['bursting', 'beaten', 10000], ['bursting', 'bob_fell', 10000],
  ]);
});
