// web/analytics.test.mjs: the event wrapper, with a stand-in for the browser's
// storage.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createTracker, KEY, OFF_KEY, RECENT_CAP } from './analytics.js';
import {
  FACT_DASHES, FACT_FELL, FACT_FIRST_PICTURE, FACT_FLARES, FACT_KILLS, FACT_MOVE_ORDERS, FACT_REVIVED,
  FACT_SWEEPS, FACT_RUN_STARTED, FACT_RUN_TICKS,
  factFound, loadFailed, runEnded, runResumed,
} from './facts.js';

function memory(start = {}) {
  const held = new Map(Object.entries(start));
  return {
    held,
    getItem: (key) => (held.has(key) ? held.get(key) : null),
    setItem: (key, value) => { held.set(key, String(value)); },
    removeItem: (key) => { held.delete(key); },
  };
}

const day = (text) => () => new Date(`${text}T12:00:00`);
const stored = (store) => JSON.parse(store.held.get(KEY));

test('web/analytics: the first event is counted, with what every event carries', () => {
  const store = memory();
  createTracker({ store, now: day('2026-12-29') }).track('game_opened', { load_ms: 41 });
  const got = stored(store);
  assert.equal(got.format, 1);
  assert.deepEqual(got.counts.game_opened, { total: 1, last_day: '2026-12-29' });
  assert.deepEqual(got.recent, [{
    event: 'game_opened',
    day: '2026-12-29',
    props: { load_ms: 41, app: 'arpg-blood', app_version: '0.1.0', platform: 'web', build: 'release' },
  }]);
});

test('a repeated event adds to the total and moves the last day', () => {
  const store = memory();
  createTracker({ store, now: day('2026-12-29') }).track('game_opened');
  createTracker({ store, now: day('2026-12-30') }).track('game_opened');
  assert.deepEqual(stored(store).counts.game_opened, { total: 2, last_day: '2026-12-30' });
});

test('the recent list holds 500 and lets the oldest go', () => {
  const store = memory();
  const tracker = createTracker({ store });
  for (let i = 0; i < RECENT_CAP + 3; i += 1) tracker.track('game_opened', { load_ms: i });
  const got = stored(store);
  assert.equal(RECENT_CAP, 500);
  assert.equal(got.recent.length, 500);
  assert.equal(got.recent[0].props.load_ms, 3);
  assert.equal(got.counts.game_opened.total, 503);
});

test('long strings and values of other kinds are dropped', () => {
  const store = memory();
  createTracker({ store }).track('game_opened', {
    long: 'x'.repeat(65), just: 'x'.repeat(64), nan: NaN, endless: Infinity,
    list: [1], thing: { a: 1 }, nothing: null, gone: undefined, yes: false, app: 'someone-else',
  });
  const { props } = stored(store).recent[0];
  assert.deepEqual(Object.keys(props).sort(), ['app', 'app_version', 'build', 'just', 'platform', 'yes']);
  assert.equal(props.app, 'arpg-blood');
});

test('data that cannot be read is set aside, not deleted', () => {
  const store = memory({ [KEY]: '{broken' });
  createTracker({ store }).track('game_opened');
  assert.equal(store.held.get(`${KEY}.unreadable`), '{broken');
  assert.equal(stored(store).counts.game_opened.total, 1);
  // A second damaged value does not write over the first.
  store.held.set(KEY, '[1]');
  createTracker({ store }).track('game_opened');
  assert.equal(store.held.get(`${KEY}.unreadable`), '{broken');
  assert.equal(store.held.get(`${KEY}.unreadable-2`), '[1]');
});

test('unknown keys are kept and missing keys get a default', () => {
  const store = memory({
    [KEY]: JSON.stringify({ later: { a: 1 }, counts: { old_event: { total: 4, note: 'kept' } } }),
  });
  createTracker({ store, now: day('2026-12-29') }).track('old_event');
  const got = stored(store);
  assert.deepEqual(got.later, { a: 1 });
  assert.deepEqual(got.counts.old_event, { total: 5, note: 'kept', last_day: '2026-12-29' });
  assert.equal(got.format, 1);
  assert.equal(got.recent.length, 1);
});

test('data of a later format is left as it is', () => {
  const later = JSON.stringify({ format: 2, counts: 'another shape' });
  const store = memory({ [KEY]: later });
  createTracker({ store }).track('game_opened');
  assert.equal(store.held.get(KEY), later);
  assert.equal(store.held.size, 1);
});

test('the opt-out flag stops the counting, and clearing keeps the flag', () => {
  const store = memory();
  const tracker = createTracker({ store });
  tracker.setOff(true);
  tracker.track('game_opened');
  assert.equal(store.held.has(KEY), false);
  tracker.clear();
  assert.equal(store.held.get(OFF_KEY), '1');
  tracker.setOff(false);
  tracker.track('game_opened');
  assert.equal(stored(store).counts.game_opened.total, 1);
  tracker.clear();
  assert.equal(store.held.has(KEY), false);
});

test('storage that refuses, or is not there, never reaches the caller', () => {
  const refuses = () => { throw new Error('refused'); };
  const tracker = createTracker({ store: { getItem: refuses, setItem: refuses, removeItem: refuses } });
  assert.doesNotThrow(() => {
    tracker.track('game_opened');
    tracker.setOff(true);
    tracker.clear();
  });
  assert.doesNotThrow(() => createTracker({ store: null }).track('game_opened'));
  assert.doesNotThrow(() => createTracker({ store: memory() }).track('game_opened', 7));
});

test('a fact and a failure become the two catalogued events', () => {
  const held = memory();
  globalThis.localStorage = held;
  factFound(FACT_FIRST_PICTURE, 300, 12.6);
  factFound(99, 1, 1);
  loadFailed('no_webgl');
  loadFailed('something else');
  const got = JSON.parse(held.held.get(KEY));
  assert.deepEqual(got.recent.map((r) => [r.event, r.props.load_ms ?? r.props.reason]),
    [['game_opened', 13], ['game_load_failed', 'no_webgl'], ['game_load_failed', 'start_failed']]);
});

test('a page restored after it was left counts the rest of the run as its own', () => {
  const held = memory();
  globalThis.localStorage = held;
  const said = (ticks, orders, dashes) => {
    factFound(FACT_RUN_TICKS, ticks, 0);
    factFound(FACT_MOVE_ORDERS, orders, 0);
    factFound(FACT_DASHES, dashes, 0);
  };
  factFound(FACT_RUN_STARTED, 1, 0);
  said(600, 4, 2);
  runEnded();
  runEnded();
  runResumed();
  said(900, 7, 3);
  runEnded();
  const got = JSON.parse(held.held.get(KEY)).recent;
  assert.deepEqual(got.map((r) => r.event), ['run_started', 'run_ended', 'run_started', 'run_ended']);
  assert.deepEqual(got.filter((r) => r.event === 'run_ended')
    .map((r) => [r.props.duration_ms, r.props.move_orders, r.props.dashes]), [[10000, 4, 2], [5000, 3, 1]]);
});

test('a fall ends the run as died, and getting up again starts the next one', () => {
  const held = memory();
  globalThis.localStorage = held;
  const said = (ticks, kills, sweeps, flares) => {
    factFound(FACT_RUN_TICKS, ticks, 0);
    factFound(FACT_KILLS, kills, 0);
    factFound(FACT_SWEEPS, sweeps, 0);
    factFound(FACT_FLARES, flares, 0);
  };
  factFound(FACT_RUN_STARTED, 1, 0);
  said(600, 9, 20, 1);
  factFound(FACT_FELL, 1, 0);
  // Leaving the page while he is down counts nothing again.
  runEnded();
  runResumed();
  said(636, 9, 20, 1);
  factFound(FACT_REVIVED, 60, 0);
  said(1236, 14, 29, 1);
  runEnded();
  const got = JSON.parse(held.held.get(KEY)).recent;
  assert.deepEqual(got.map((r) => r.event),
    ['run_started', 'run_ended', 'hero_revived', 'run_started', 'run_ended']);
  assert.deepEqual(got.filter((r) => r.event === 'run_ended')
    .map((r) => [r.props.reason, r.props.duration_ms, r.props.kills, r.props.sweeps, r.props.flares]),
  [['died', 10000, 9, 20, 1], ['closed', 10000, 5, 9, 0]]);
  assert.equal(got[2].props.wait_ms, 1000);
});

test('the sound key and a finished fight are counted with their figures', async () => {
  const store = memory();
  globalThis.localStorage = store;
  const {
    factFound: found, runEnded: left, pictureShown, pictureHidden, FACT_RUN_STARTED: started,
    FACT_SOUND, FACT_IN_VIEW, FACT_FELL: fell, FACT_REVIVED: revived,
  } = await import('./facts.js?feel');
  found(started, 1, 0);
  found(FACT_SOUND, 0, 0);
  found(FACT_IN_VIEW, 120, 0);
  found(FACT_IN_VIEW, 40, 0);
  for (const at of [0, 10, 20, 50, 60]) pictureShown(at);
  pictureHidden();
  for (const at of [9000, 9010]) pictureShown(at);
  found(fell, 1, 0);
  pictureShown(9100);
  found(revived, 60, 0);
  for (const at of [20000, 20020]) pictureShown(at);
  left();
  const got = stored(store).recent;
  assert.deepEqual(got.find((r) => r.event === 'sound_toggled').props.on, false);
  const samples = got.filter((r) => r.event === 'frame_rate_sampled').map((r) => r.props);
  assert.equal(samples.length, 2);
  assert.deepEqual([samples[0].average_fps, samples[0].slow_frames, samples[0].enemies_in_view_max,
    samples[0].duration_ms], [71.4, 1, 120, 70]);
  assert.deepEqual([samples[1].average_fps, samples[1].slow_frames, samples[1].duration_ms], [50, 1, 20]);
});

test('the first-run words ending is one event with its figures', async () => {
  const store = memory();
  globalThis.localStorage = store;
  const {
    factFound: found, FACT_RUN_STARTED: started, FACT_RUN_TICKS: ticks, FACT_TUTORIAL_LINES: lines,
    FACT_TUTORIAL_ENDED: ended,
  } = await import('./facts.js?tutorial');
  found(started, 2, 0);
  found(ticks, 600, 0);
  found(lines, 4, 0);
  found(ended, 0, 0);
  found(ticks, 660, 0);
  found(lines, 1, 0);
  found(ended, 3, 0);
  const got = stored(store).recent.filter((r) => r.event === 'tutorial_ended').map((r) => r.props);
  assert.deepEqual(got.map((p) => [p.ending, p.started_by, p.lines_done, p.run_ms]),
    [['finished', 'first_run', 4, 10000], ['skipped', 'key', 1, 11000]]);
});

test('a run says how long the keys and the mouse moved him, also after a fall', async () => {
  const store = memory();
  globalThis.localStorage = store;
  const {
    factFound: found, runEnded: left, FACT_RUN_STARTED: started, FACT_RUN_TICKS: ticks, FACT_KEY_TICKS: keys,
    FACT_MOUSE_TICKS: mouse, FACT_FELL: fell, FACT_REVIVED: revived,
  } = await import('./facts.js?moved');
  const said = (tick, byKeys, byMouse) => {
    found(ticks, tick, 0);
    found(keys, byKeys, 0);
    found(mouse, byMouse, 0);
  };
  found(started, 1, 0);
  said(600, 120, 0);
  found(fell, 1, 0);
  said(660, 120, 0);
  found(revived, 60, 0);
  said(900, 120, 180);
  left();
  const got = stored(store).recent.filter((r) => r.event === 'run_ended').map((r) => r.props);
  assert.deepEqual(got.map((p) => [p.key_move_ms, p.mouse_move_ms]), [[2000, 0], [0, 3000]]);
});
