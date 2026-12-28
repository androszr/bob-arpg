// What the Chrome checks may call a pass.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { passes, recordingsPassed, runA } from './check-rules.mjs';

const awake = { locked: false, asleep: false, hidden: false };
const fast = { fps: 120, gap99: 10 };

test('pictures that stop in a visible window on an awake screen fail', () => {
  const a = runA({ stopped: true }, awake);
  assert.match(a.failed, /pictures stopped/);
  assert.equal(a.notMeasured, undefined);
  assert.equal(passes(a, { fps: 500 }), false);
});

test('a locked or sleeping screen, or a hidden window, is not measured', () => {
  for (const state of ['locked', 'asleep', 'hidden']) {
    const a = runA({ stopped: true }, { ...awake, [state]: true });
    assert.ok(a.notMeasured, state);
    assert.equal(a.failed, undefined, state);
    assert.equal(passes(a, { fps: 90 }), true);
    assert.equal(passes(a, { fps: 89 }), false);
  }
});

test('a measured run needs both runs fast enough', () => {
  assert.deepEqual(runA(fast, awake), fast);
  assert.equal(passes(fast, { fps: 60 }), true);
  assert.equal(passes(fast, { fps: 59 }), false);
  assert.equal(passes({ fps: 59.4, gap99: 10 }, { fps: 500 }), false);
  assert.equal(passes({ fps: 120, gap99: 21 }, { fps: 500 }), false);
});

test('no recordings, or no probe cases, is not a pass', () => {
  assert.equal(recordingsPassed({ files: 4, probes: 9, wrong: [] }), true);
  assert.equal(recordingsPassed({ files: 0, probes: 9, wrong: [] }), false);
  assert.equal(recordingsPassed({ files: 4, probes: 0, wrong: [] }), false);
  assert.equal(recordingsPassed({ files: 4, probes: 9, wrong: ['crowd-chase.json'] }), false);
});
