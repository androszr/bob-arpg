// Turns what happened into counted events. Each event is written out as a
// literal track("…") call, so that the catalogue check sees it. No game
// decision is made here.
import { track } from './analytics.js';

// The codes of the facts Blood reports in a frame (src/web/scene.blood).
export const FACT_FIRST_PICTURE = 1;

const REASONS = ['no_webgl', 'module_failed', 'start_failed'];

// `ms` is the time since the page was opened.
export function factFound(code, value, ms) {
  switch (code) {
    case FACT_FIRST_PICTURE:
      track("game_opened", { load_ms: Math.round(ms) });
      break;
    default:
      break;
  }
}

export function loadFailed(reason) {
  track("game_load_failed", { reason: REASONS.includes(reason) ? reason : 'start_failed' });
}
