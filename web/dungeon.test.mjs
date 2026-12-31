// The four dungeon events (web/facts.js) and the closing words' place.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { KEY } from './analytics.js';
import {
  FACT_DUNGEON_FINISHED, FACT_DUNGEON_NUMBER, FACT_DUNGEON_STARTED, FACT_END_FALLS, FACT_END_FINDS,
  FACT_END_KILLS, FACT_FELL, FACT_FELL_NEAR, FACT_FELL_ROOM, FACT_HERO_FELL, FACT_HERO_RETURNED, FACT_REVIVED,
  FACT_KEY_ORDERS, FACT_MOUSE_ORDERS, FACT_RUN_STARTED, FACT_START_CARRIED, FACT_START_WORN, FACT_TOUCH_ORDERS,
  factFound, runEnded, runResumed,
} from './facts.js';
import { joinRecord, keepRecord, newRecord } from './gap.js';

test('a dungeon run becomes the four catalogued events, and ends once', () => {
  const held = new Map();
  globalThis.localStorage = {
    getItem: (key) => held.get(key) ?? null,
    setItem: (key, text) => held.set(key, text),
    removeItem: (key) => held.delete(key),
  };
  const facts = [
    [FACT_RUN_STARTED, 2], [FACT_DUNGEON_NUMBER, 12], [FACT_START_WORN, 4], [FACT_START_CARRIED, 7], [FACT_DUNGEON_STARTED, 1],
    [FACT_FELL_ROOM, 3], [FACT_FELL_NEAR, 9], [FACT_HERO_FELL, 600], [FACT_HERO_RETURNED, 60],
    [FACT_END_FALLS, 1], [FACT_END_KILLS, 180], [FACT_END_FINDS, 4], [FACT_DUNGEON_FINISHED, 3600],
  ];
  for (const [code, value] of facts) factFound(code, value, 0);
  runResumed();
  const got = JSON.parse(held.get(KEY)).recent;
  const props = (name) => {
    const { app, app_version: version, platform, build, ...rest } = got.find((r) => r.event === name).props;
    return rest;
  };
  assert.deepEqual(props('dungeon_started'),
    { dungeon_number: 12, started_by: 'next', worn_count: 4, carried_count: 7 });
  assert.deepEqual(props('hero_fell'), { dungeon_number: 12, room_index: 3, run_ms: 10000, enemies_near: 9 });
  assert.deepEqual(props('hero_returned'), { return_ms: 1000 });
  assert.deepEqual(props('dungeon_finished'),
    { dungeon_number: 12, duration_ms: 60000, falls: 1, kills: 180, finds: 4 });
  assert.equal(got.filter((r) => r.event === 'run_started').length, 1);
  assert.equal(got.find((r) => r.event === 'run_ended').props.reason, 'finished');
});

test('a fall on the tick the last lamp lights starts no run after the finish', () => {
  const held = new Map();
  globalThis.localStorage = {
    getItem: (key) => held.get(key) ?? null,
    setItem: (key, text) => held.set(key, text),
    removeItem: (key) => held.delete(key),
  };
  // The order of src/web/scene.blood: the finish is told before the fall.
  const facts = [
    [FACT_RUN_STARTED, 2], [FACT_DUNGEON_NUMBER, 3], [FACT_DUNGEON_STARTED, 0],
    [FACT_DUNGEON_FINISHED, 600], [FACT_FELL, 1], [FACT_REVIVED, 60],
  ];
  for (const [code, value] of facts) factFound(code, value, 0);
  runEnded();
  const got = JSON.parse(held.get(KEY)).recent;
  assert.equal(got.filter((r) => r.event === 'hero_revived').length, 1);
  assert.equal(got.filter((r) => r.event === 'run_started').length, 1);
  assert.deepEqual(got.filter((r) => r.event === 'run_ended').map((r) => r.props.reason), ['finished']);
});

test('another head starts the recording again', () => {
  const kept = newRecord();
  keepRecord(kept, { stream: 0, text: '"a":1' });
  keepRecord(kept, { stream: 1, text: '{"tick":0}' });
  keepRecord(kept, { stream: 0, text: '"a":2' });
  keepRecord(kept, { stream: 3, text: '{"tick":5,"fingerprint":"0000000000000000"}' });
  const joined = joinRecord(kept);
  assert.ok(joined.startsWith('{"a":2'));
  assert.ok(!joined.includes('"tick":0'));
});

test('the finds he starts with are counted for one dungeon only', () => {
  const held = new Map();
  globalThis.localStorage = {
    getItem: (key) => held.get(key) ?? null,
    setItem: (key, text) => held.set(key, text),
    removeItem: (key) => held.delete(key),
  };
  for (const [code, value] of [
    [FACT_DUNGEON_NUMBER, 2], [FACT_START_WORN, 5], [FACT_START_CARRIED, 12], [FACT_DUNGEON_STARTED, 1],
    [FACT_DUNGEON_STARTED, 0],
  ]) factFound(code, value, 0);
  const counts = JSON.parse(held.get(KEY)).recent.filter((r) => r.event === 'dungeon_started')
    .map((r) => [r.props.worn_count, r.props.carried_count]);
  assert.deepEqual(counts, [[5, 12], [0, 0]]);
});

test('a run says what steered it: the kind that gave most orders, stretch by stretch', () => {
  const held = new Map();
  globalThis.localStorage = {
    getItem: (key) => held.get(key) ?? null,
    setItem: (key, text) => held.set(key, text),
    removeItem: (key) => held.delete(key),
  };
  const tell = (keys, mouse, touch) => {
    factFound(FACT_KEY_ORDERS, keys, 0);
    factFound(FACT_MOUSE_ORDERS, mouse, 0);
    factFound(FACT_TOUCH_ORDERS, touch, 0);
  };
  factFound(FACT_RUN_STARTED, 2, 0);
  tell(1, 0, 9);
  factFound(FACT_FELL, 1, 0);
  factFound(FACT_REVIVED, 60, 0);
  // Since the fall: 8 by keys, none by touch.
  tell(9, 2, 9);
  factFound(FACT_FELL, 2, 0);
  factFound(FACT_REVIVED, 60, 0);
  tell(9, 5, 9);
  factFound(FACT_FELL, 3, 0);
  factFound(FACT_REVIVED, 60, 0);
  // No order at all: it is left out.
  runEnded();
  const got = JSON.parse(held.get(KEY)).recent.filter((r) => r.event === 'run_ended');
  assert.deepEqual(got.map((r) => r.props.steered_by), ['touch', 'keys', 'mouse', undefined]);
});
