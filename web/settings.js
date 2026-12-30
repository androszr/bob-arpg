// The settings kept in this browser, apart from the counts (web/analytics.js),
// under one key: { format: 1, tutorial_seen: true }. A missing key gets its
// default, unknown keys are kept, a value of a later format is read but not
// written over, and nothing here reaches the caller as an error.

export const KEY = 'arpg-blood.settings';
const FORMAT = 1;

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);

// What is stored, as an object; empty when there is nothing that can be read.
function stored() {
  try {
    const held = JSON.parse(globalThis.localStorage.getItem(KEY) ?? '{}');
    return isObject(held) ? held : {};
  } catch {
    return {};
  }
}

export function readSettings() {
  const held = stored();
  return { ...held, format: held.format ?? FORMAT, tutorial_seen: held.tutorial_seen === true };
}

export function saveSetting(name, value) {
  const held = stored();
  if (held.format > FORMAT) return;
  try {
    globalThis.localStorage.setItem(KEY, JSON.stringify({ ...held, format: FORMAT, [name]: value }));
  } catch {
    // Full or refused storage: the words show again next time.
  }
}
