// web/settings.test.mjs: the settings kept in this browser, with a stand-in for
// its storage.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { KEY, readSettings, saveSetting } from './settings.js';

function memory(start = {}) {
  const held = new Map(Object.entries(start));
  return {
    held,
    getItem: (key) => (held.has(key) ? held.get(key) : null),
    setItem: (key, value) => { held.set(key, String(value)); },
  };
}

const use = (store) => { globalThis.localStorage = store; return store; };

test('web/settings: nothing stored reads as not seen, and saving writes format 1', () => {
  const store = use(memory());
  assert.equal(readSettings().tutorial_seen, false);
  assert.equal(store.held.size, 0);
  saveSetting('tutorial_seen', true);
  assert.deepEqual(JSON.parse(store.held.get(KEY)), { format: 1, tutorial_seen: true });
  assert.equal(readSettings().tutorial_seen, true);
});

test('an older value with a missing key gets the default, and unknown keys are kept', () => {
  const store = use(memory({ [KEY]: JSON.stringify({ volume: 3 }) }));
  assert.equal(readSettings().tutorial_seen, false);
  saveSetting('tutorial_seen', true);
  assert.deepEqual(JSON.parse(store.held.get(KEY)), { format: 1, tutorial_seen: true, volume: 3 });
});

test('a later format is read but not written over', () => {
  const later = JSON.stringify({ format: 2, tutorial_seen: true, other: 1 });
  const store = use(memory({ [KEY]: later }));
  assert.equal(readSettings().tutorial_seen, true);
  saveSetting('tutorial_seen', false);
  assert.equal(store.held.get(KEY), later);
});

test('a broken value reads as not seen and never throws', () => {
  for (const text of ['{broken', '[1]', 'null', '7', '"x"', '{"tutorial_seen":"yes"}']) {
    use(memory({ [KEY]: text }));
    assert.equal(readSettings().tutorial_seen, false, text);
    assert.doesNotThrow(() => saveSetting('tutorial_seen', true), text);
    assert.equal(readSettings().tutorial_seen, true, text);
  }
});

test('storage that refuses, or is not there, reads as not seen', () => {
  const refuses = () => { throw new Error('refused'); };
  use({ getItem: refuses, setItem: refuses });
  assert.equal(readSettings().tutorial_seen, false);
  assert.doesNotThrow(() => saveSetting('tutorial_seen', true));
  use(undefined);
  assert.equal(readSettings().tutorial_seen, false);
  assert.doesNotThrow(() => saveSetting('tutorial_seen', true));
});
