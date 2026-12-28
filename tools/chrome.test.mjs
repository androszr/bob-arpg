// Waiting on a Chrome that may end. No Chrome is started here.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { unlessGone } from './chrome.mjs';

const never = new Promise(() => {});

test('waiting for a page fails when Chrome ends first', async () => {
  await assert.rejects(unlessGone(never, Promise.resolve()), /Chrome has ended/);
});

test('waiting for a page gives its answer while Chrome runs', async () => {
  assert.equal(await unlessGone(Promise.resolve('loaded'), never), 'loaded');
});
