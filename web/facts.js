// Turns what happened into counted events. Each event is written out as a
// literal track("…") call, so that the catalogue check sees it. No game
// decision is made here.
import { track } from './analytics.js';

// The codes of the facts Blood reports in a frame (src/web/scene.blood).
export const FACT_FIRST_PICTURE = 1;
export const FACT_RUN_STARTED = 2;
export const FACT_RUN_TICKS = 3;
export const FACT_MOVE_ORDERS = 4;
export const FACT_DASHES = 5;
export const FACT_KILLS = 6;
export const FACT_SWEEPS = 7;
export const FACT_FLARES = 8;
export const FACT_FELL = 9;
export const FACT_REVIVED = 10;

const PLACES = { 1: 'arena' };
// The run now being played: its ticks and counts, as Blood last said them.
let run = null;
const none = () => ({
  ticks: 0, moveOrders: 0, dashes: 0, kills: 0, sweeps: 0, flares: 0,
});

const REASONS = ['no_webgl', 'module_failed', 'start_failed'];

// `ms` is the time since the page was opened.
export function factFound(code, value, ms) {
  switch (code) {
    case FACT_FIRST_PICTURE:
      track("game_opened", { load_ms: Math.round(ms) });
      break;
    case FACT_RUN_STARTED:
      run = {
        ...none(), place: PLACES[value] ?? 'arena', from: none(), ended: false, fallen: false,
      };
      track("run_started", { place: run.place });
      break;
    case FACT_RUN_TICKS:
      if (run) run.ticks = value;
      break;
    case FACT_MOVE_ORDERS:
      if (run) run.moveOrders = value;
      break;
    case FACT_DASHES:
      if (run) run.dashes = value;
      break;
    case FACT_KILLS:
      if (run) run.kills = value;
      break;
    case FACT_SWEEPS:
      if (run) run.sweeps = value;
      break;
    case FACT_FLARES:
      if (run) run.flares = value;
      break;
    case FACT_FELL:
      if (run) {
        ended('died');
        run.fallen = true;
      }
      break;
    case FACT_REVIVED:
      if (run?.fallen) {
        track("hero_revived", { wait_ms: Math.round((value * 1000) / 60) });
        run.fallen = false;
        resume();
      }
      break;
    default:
      break;
  }
}

function counts() {
  const {
    ticks, moveOrders, dashes, kills, sweeps, flares,
  } = run;
  return {
    ticks, moveOrders, dashes, kills, sweeps, flares,
  };
}

// The stretch now counted is over. `duration_ms` is the time played, at 60 ticks
// a second, so a hidden tab does not count.
function ended(reason) {
  if (!run || run.ended) return;
  track("run_ended", {
    reason,
    duration_ms: Math.round(((run.ticks - run.from.ticks) * 1000) / 60),
    move_orders: run.moveOrders - run.from.moveOrders,
    dashes: run.dashes - run.from.dashes,
    kills: run.kills - run.from.kills,
    sweeps: run.sweeps - run.from.sweeps,
    flares: run.flares - run.from.flares,
  });
  run.ended = true;
}

// What is played from here on is counted as a run of its own.
function resume() {
  run.from = counts();
  run.ended = false;
  track("run_started", { place: run.place });
}

// The page is going away.
export function runEnded() {
  ended('closed');
}

// The page came back from the back/forward cache. While Bob is down the next
// run starts when he stands again.
export function runResumed() {
  if (!run || !run.ended || run.fallen) return;
  resume();
}

export function loadFailed(reason) {
  track("game_load_failed", { reason: REASONS.includes(reason) ? reason : 'start_failed' });
}
