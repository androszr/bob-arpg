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
export const FACT_SOUND = 11;
export const FACT_IN_VIEW = 12;
export const FACT_FIND_DROPPED = 13;
export const FACT_FIND_COLLECTED = 14;
export const FACT_DUNGEON_NUMBER = 15;
export const FACT_DUNGEON_STARTED = 16;
export const FACT_FELL_ROOM = 17;
export const FACT_FELL_NEAR = 18;
export const FACT_HERO_FELL = 19;
export const FACT_HERO_RETURNED = 20;
export const FACT_END_FALLS = 21;
export const FACT_END_KILLS = 22;
export const FACT_END_FINDS = 23;
export const FACT_DUNGEON_FINISHED = 24;

const STARTED = ['opened', 'next', 'again'];
// The dungeon now shown, and what was said about it for the next event.
const dungeon = {
  number: 0, room: 0, near: 0, falls: 0, kills: 0, finds: 0,
};
// Ticks as milliseconds, at 60 a second.
const tickMs = (ticks) => Math.round((ticks * 1000) / 60);

const RARITIES = ['pebble', 'shell', 'pearl'];
// A find's fact as Blood packs it (find_fact, src/web/treasure.blood).
const find = (value) => ({
  find_id: value % 16,
  rarity: RARITIES[Math.floor(value / 16) % 4],
  changes_move: Math.floor(value / 64) % 2 === 1,
  held_count: Math.floor(value / 128),
});
// Time played in the run, at 60 ticks a second.
const runMs = () => (run ? Math.round(((run.ticks - run.from.ticks) * 1000) / 60) : 0);

// A picture slower than this, in milliseconds, is counted as slow.
const SLOW = 18;

const PLACES = { 1: 'arena', 2: 'dungeon' };
// The run now being played: its ticks and counts, as Blood last said them.
let run = null;
const none = () => ({
  ticks: 0, moveOrders: 0, dashes: 0, kills: 0, sweeps: 0, flares: 0,
});
// The pictures of the fight now being counted.
const noPictures = () => ({ last: null, count: 0, ms: 0, slow: 0, inView: 0 });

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
        pictures: noPictures(),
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
    case FACT_SOUND:
      track("sound_toggled", { on: value === 1 });
      break;
    case FACT_IN_VIEW:
      if (run) run.pictures.inView = Math.max(run.pictures.inView, value);
      break;
    case FACT_FIND_DROPPED: {
      const { find_id, rarity } = find(value);
      track("find_dropped", { find_id, rarity, run_ms: runMs() });
      break;
    }
    case FACT_FIND_COLLECTED:
      track("find_collected", { ...find(value), run_ms: runMs() });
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
        // He may fall on the tick the last lamp lights: that run is over.
        if (!run.finished) resume();
      }
      break;
    case FACT_DUNGEON_NUMBER:
      dungeon.number = value;
      break;
    case FACT_DUNGEON_STARTED:
      track("dungeon_started", { dungeon_number: dungeon.number, started_by: STARTED[value] ?? 'opened' });
      break;
    case FACT_FELL_ROOM:
      dungeon.room = value;
      break;
    case FACT_FELL_NEAR:
      dungeon.near = value;
      break;
    case FACT_HERO_FELL:
      track("hero_fell", {
        dungeon_number: dungeon.number, room_index: dungeon.room, run_ms: tickMs(value), enemies_near: dungeon.near,
      });
      break;
    case FACT_HERO_RETURNED:
      track("hero_returned", { return_ms: tickMs(value) });
      break;
    case FACT_END_FALLS:
      dungeon.falls = value;
      break;
    case FACT_END_KILLS:
      dungeon.kills = value;
      break;
    case FACT_END_FINDS:
      dungeon.finds = value;
      break;
    case FACT_DUNGEON_FINISHED: {
      const { number, falls, kills, finds } = dungeon;
      track("dungeon_finished", {
        dungeon_number: number, duration_ms: tickMs(value), falls, kills, finds,
      });
      ended('finished');
      if (run) run.finished = true;
      break;
    }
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
  sampled();
}

// How smooth the fight that just ended was.
function sampled() {
  const { count, ms, slow, inView } = run.pictures;
  if (count === 0 || ms <= 0) return;
  track("frame_rate_sampled", {
    average_fps: Math.round((count * 10000) / ms) / 10,
    slow_frames: slow,
    enemies_in_view_max: inView,
    duration_ms: Math.round(ms),
  });
}

// A picture was drawn at page time `now`, in milliseconds.
export function pictureShown(now) {
  if (!run || run.ended) return;
  const { pictures } = run;
  if (pictures.last !== null) {
    const gap = now - pictures.last;
    pictures.count += 1;
    pictures.ms += gap;
    if (gap > SLOW) pictures.slow += 1;
  }
  pictures.last = now;
}

// The tab is hidden: the time until the next picture is no frame's.
export function pictureHidden() {
  if (run) run.pictures.last = null;
}

// What is played from here on is counted as a run of its own.
function resume() {
  run.from = counts();
  run.ended = false;
  run.pictures = noPictures();
  track("run_started", { place: run.place });
}

// The page is going away.
export function runEnded() {
  ended('closed');
}

// The page came back from the back/forward cache. While Bob is down the next
// run starts when he stands again.
export function runResumed() {
  if (!run || !run.ended || run.fallen || run.finished) return;
  resume();
}

export function loadFailed(reason) {
  track("game_load_failed", { reason: REASONS.includes(reason) ? reason : 'start_failed' });
}
