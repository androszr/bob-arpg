// What the Chrome checks may call a pass: tools/measure.mjs and
// tools/draw-check.mjs decide here, so that a test can ask without a browser.

// Run A as it counts. Pictures that stopped are excused only by a locked or
// sleeping screen, or a hidden window; so is a window that was hidden at all.
export function runA(result, { locked, asleep, hidden }) {
  if (locked) return { notMeasured: 'the screen was locked' };
  if (asleep) return { notMeasured: 'the display was asleep' };
  if (hidden) return { notMeasured: 'the window was hidden' };
  if (result.stopped) return { failed: 'pictures stopped in a visible window on an awake screen' };
  return result;
}

export function passes(a, b) {
  if (a.failed) return false;
  if (a.notMeasured) return b.fps >= 90;
  return a.fps >= 59.5 && a.gap99 <= 20 && b.fps >= 60;
}

export const recordingsPassed = ({ files, probes, wrong }) =>
  files > 0 && probes > 0 && wrong.length === 0;
