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
export const FACT_PACK_SIZE = 25;
export const FACT_PACK_CLEARED = 26;
export const FACT_KEY_TICKS = 27;
export const FACT_MOUSE_TICKS = 28;
export const FACT_TUTORIAL_SEEN = 29;
export const FACT_TUTORIAL_LINES = 30;
export const FACT_TUTORIAL_ENDED = 31;
export const FACT_BAG_OPEN_MS = 32;
export const FACT_BAG_SWAPS = 33;
export const FACT_BAG_DROPS = 34;
export const FACT_BAG_CLOSED = 35;
export const FACT_BAG_CHANGED = 36;
export const FACT_CHAMPION = 37;
export const FACT_START_WORN = 38;
export const FACT_START_CARRIED = 39;
export const FACT_KEY_ORDERS = 40;
export const FACT_MOUSE_ORDERS = 41;
export const FACT_TOUCH_ORDERS = 42;

const STARTED = ['opened', 'next', 'again'];
// What a champion does, by the half of its fact's number.
const CHANGES = ['hard_shell', 'quick', 'bursting'];
// The dungeon now shown, and what was said about it for the next event.
const dungeon = {
  number: 0, room: 0, near: 0, falls: 0, kills: 0, finds: 0, worn: 0, carried: 0,
};
// The size of the pack whose time comes next.
let packSize = 0;
// What was said about the backpack before it closed.
const bag = { openMs: 0, swaps: 0, drops: 0, places: 0 };
// Ticks as milliseconds, at 60 a second.
const tickMs = (ticks) => Math.round((ticks * 1000) / 60);

const RARITIES = ['pebble', 'shell', 'pearl'];
// A find's fact as Blood packs it (find_fact, src/web/treasure.blood).
const find = (value) => ({
  find_id: value % 32,
  rarity: RARITIES[Math.floor(value / 32) % 4],
  changes_move: Math.floor(value / 128) % 2 === 1,
  held_count: Math.floor(value / 256) % 16,
});
// Who asked for a find that was taken, from the same number.
const TAKERS = ['tongue', 'key', 'press'];
// Time played in the run, at 60 ticks a second.
const runMs = () => (run ? Math.round(((run.ticks - run.from.ticks) * 1000) / 60) : 0);

// A picture slower than this, in milliseconds, is counted as slow.
const SLOW = 18;

const PLACES = { 1: 'arena', 2: 'dungeon' };
// The run now being played: its ticks and counts, as Blood last said them.
let run = null;
const none = () => ({
  ticks: 0, moveOrders: 0, dashes: 0, kills: 0, sweeps: 0, flares: 0, keyTicks: 0, mouseTicks: 0,
  keyOrders: 0, mouseOrders: 0, touchOrders: 0,
});
// The lines of the first-run words done, said just before they end.
let linesDone = 0;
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
    case FACT_KEY_TICKS:
      if (run) run.keyTicks = value;
      break;
    case FACT_MOUSE_TICKS:
      if (run) run.mouseTicks = value;
      break;
    case FACT_KEY_ORDERS:
      if (run) run.keyOrders = value;
      break;
    case FACT_MOUSE_ORDERS:
      if (run) run.mouseOrders = value;
      break;
    case FACT_TOUCH_ORDERS:
      if (run) run.touchOrders = value;
      break;
    case FACT_TUTORIAL_LINES:
      linesDone = value;
      break;
    case FACT_TUTORIAL_ENDED:
      track("tutorial_ended", {
        ending: value % 2 === 1 ? 'skipped' : 'finished',
        started_by: value >= 2 ? 'key' : 'first_run',
        lines_done: linesDone,
        run_ms: runMs(),
      });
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
      track("find_collected", { ...find(value), taken_by: TAKERS[Math.floor(value / 4096) % 4], run_ms: runMs() });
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
    case FACT_START_WORN:
      dungeon.worn = value;
      break;
    case FACT_START_CARRIED:
      dungeon.carried = value;
      break;
    case FACT_DUNGEON_STARTED:
      track("dungeon_started", {
        dungeon_number: dungeon.number, started_by: STARTED[value] ?? 'opened',
        worn_count: dungeon.worn, carried_count: dungeon.carried,
      });
      dungeon.worn = 0;
      dungeon.carried = 0;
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
    case FACT_PACK_SIZE:
      packSize = value;
      break;
    case FACT_PACK_CLEARED:
      track("pack_cleared", { enemies: packSize, duration_ms: tickMs(value) });
      break;
    case FACT_CHAMPION:
      track("champion_fought", {
        change: CHANGES[Math.floor(value / 2) % 3], ending: value % 2 === 1 ? 'bob_fell' : 'beaten', run_ms: runMs(),
      });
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
    case FACT_BAG_OPEN_MS:
      bag.openMs = value;
      break;
    case FACT_BAG_SWAPS:
      bag.swaps = value;
      break;
    case FACT_BAG_DROPS:
      bag.drops = value;
      break;
    case FACT_BAG_CHANGED:
      bag.places = value;
      break;
    case FACT_BAG_CLOSED:
      track("backpack_closed", {
        open_ms: bag.openMs, swaps: bag.swaps, drops: bag.drops, carried_count: value, places_changed: bag.places,
        run_ms: runMs(),
      });
      break;
    default:
      break;
  }
}

function counts() {
  const {
    ticks, moveOrders, dashes, kills, sweeps, flares, keyTicks, mouseTicks, keyOrders, mouseOrders, touchOrders,
  } = run;
  return {
    ticks, moveOrders, dashes, kills, sweeps, flares, keyTicks, mouseTicks, keyOrders, mouseOrders, touchOrders,
  };
}

// What gave most orders in the stretch now counted; nothing without an order.
function steeredBy() {
  const given = [
    ['touch', run.touchOrders - run.from.touchOrders],
    ['keys', run.keyOrders - run.from.keyOrders],
    ['mouse', run.mouseOrders - run.from.mouseOrders],
  ];
  const [name, most] = given.reduce((best, one) => (one[1] > best[1] ? one : best));
  return most > 0 ? { steered_by: name } : {};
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
    key_move_ms: tickMs(run.keyTicks - run.from.keyTicks),
    mouse_move_ms: tickMs(run.mouseTicks - run.from.mouseTicks),
    ...steeredBy(),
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
