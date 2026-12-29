// Waiting on a Chrome that may end. No Chrome is started here.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { shutDown, unlessGone } from './chrome.mjs';

const never = new Promise(() => {});

test('waiting for a page fails when Chrome ends first', async () => {
  await assert.rejects(unlessGone(never, Promise.resolve()), /Chrome has ended/);
});

test('waiting for a page gives its answer while Chrome runs', async () => {
  assert.equal(await unlessGone(Promise.resolve('loaded'), never), 'loaded');
});

// A kept Chrome that is killed loses its latest storage. The real thing, with
// signals to the whole process group, is `node tools/play_check.mjs keep`.
function fakeChrome({ closes, reachable = true }) {
  const did = [];
  let leave;
  const gone = new Promise((done) => { leave = done; });
  return {
    did,
    gone,
    ask: () => {
      if (!reachable) return false;
      did.push('asked');
      if (closes) setTimeout(() => { did.push('gone'); leave(); }, 5);
      return true;
    },
    kill: () => { did.push('kill'); leave(); },
  };
}

test('a Chrome asked to close is gone before any kill', async () => {
  const chrome = fakeChrome({ closes: true });
  await shutDown({ ...chrome, ms: 2000 });
  assert.deepEqual(chrome.did, ['asked', 'gone', 'kill']);
});

test('a Chrome that stays, or cannot be asked, is killed', async () => {
  const stays = fakeChrome({ closes: false });
  await shutDown({ ...stays, ms: 10 });
  assert.deepEqual(stays.did, ['asked', 'kill']);
  const unreachable = fakeChrome({ closes: false, reachable: false });
  await shutDown({ ...unreachable, ms: 10 });
  assert.deepEqual(unreachable.did, ['kill']);
});
