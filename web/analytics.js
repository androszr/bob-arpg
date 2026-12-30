// The one event wrapper: track(event, props). It counts only in the playing
// browser's local storage, and holds no way to send anything anywhere.
//
// It is JavaScript, not Blood, because the project's catalogue check
// (.claude/skills/analytics/analytics_check.py) reads literal track("…") calls
// only in such files. Events are listed in analytics/events.md.
//
// Stored under one key:
//   { format: 1, counts: { <event>: { total, last_day } }, recent: [ … ] }
// Unknown keys are kept, a missing key gets its default, data that cannot be
// read is set aside under another key, and data of a later format is left alone.

export const KEY = 'arpg-blood.counts';
export const OFF_KEY = 'arpg-blood.counts.off';
export const RECENT_CAP = 500;

const FORMAT = 1;
const LONGEST = 64;
const ASIDE_PLACES = 10;
const ALWAYS = { app: 'arpg-blood', app_version: '0.1.0', platform: 'web', build: 'release' };

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);

const allowed = (value) => (typeof value === 'string' && value.length <= LONGEST)
  || (typeof value === 'number' && Number.isFinite(value))
  || typeof value === 'boolean';

// The day where the game is played, as YYYY-MM-DD.
function dayOf(date) {
  const two = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}

// Keeps a damaged value under the first free key. False when there is none, and
// then nothing is written over it.
function setAside(store, text) {
  for (let n = 1; n <= ASIDE_PLACES; n += 1) {
    const key = n === 1 ? `${KEY}.unreadable` : `${KEY}.unreadable-${n}`;
    const there = store.getItem(key);
    if (there === text) return true;
    if (there === null) {
      store.setItem(key, text);
      return true;
    }
  }
  return false;
}

const empty = () => ({ format: FORMAT, counts: {}, recent: [] });

// The stored value with its defaults filled in; null when it must be left alone.
function load(store) {
  const text = store.getItem(KEY);
  if (text === null) return empty();
  let held;
  try {
    held = JSON.parse(text);
  } catch {
    held = undefined;
  }
  if (isObject(held) && held.format > FORMAT) return null;
  if (!isObject(held) || (held.counts !== undefined && !isObject(held.counts))
    || (held.recent !== undefined && !Array.isArray(held.recent))) {
    return setAside(store, text) ? empty() : null;
  }
  return { ...empty(), ...held };
}

// `store` is a Storage, or anything with getItem, setItem and removeItem.
export function createTracker({ store, now = () => new Date() }) {
  // Nothing here may reach the caller as an error: full, refused or missing
  // storage is ignored.
  const quietly = (work, otherwise) => {
    try {
      return work();
    } catch {
      return otherwise;
    }
  };
  const isOff = () => quietly(() => store.getItem(OFF_KEY) === '1', false);

  return {
    isOff,
    setOff: (off) => quietly(() => (off ? store.setItem(OFF_KEY, '1') : store.removeItem(OFF_KEY))),
    // The stored value, or an empty one.
    read: () => quietly(() => load(store) ?? empty(), empty()),
    clear: () => quietly(() => store.removeItem(KEY)),
    track(event, props = {}) {
      quietly(() => {
        if (typeof event !== 'string' || event.length === 0 || event.length > LONGEST || isOff()) return;
        const held = load(store);
        if (held === null) return;
        const day = dayOf(now());
        const before = isObject(held.counts[event]) ? held.counts[event] : {};
        const total = Number.isFinite(before.total) ? before.total : 0;
        held.counts[event] = { ...before, total: total + 1, last_day: day };
        const kept = Object.fromEntries(Object.entries(isObject(props) ? props : {})
          .filter(([, value]) => allowed(value)));
        held.recent = [...held.recent, { event, day, props: { ...kept, ...ALWAYS } }].slice(-RECENT_CAP);
        store.setItem(KEY, JSON.stringify(held));
      });
    },
  };
}

// The browser's own storage, asked for only when used: it can refuse.
const browserStore = {
  getItem: (key) => globalThis.localStorage.getItem(key),
  setItem: (key, value) => globalThis.localStorage.setItem(key, value),
  removeItem: (key) => globalThis.localStorage.removeItem(key),
};

export const tracker = createTracker({ store: browserStore });

export function track(event, props) {
  tracker.track(event, props);
}
