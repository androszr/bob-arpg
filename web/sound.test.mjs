// web/sound.js with a stand-in for Chrome's sound output.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createSound } from './sound.js';

const made = [];
const node = () => ({ gain: { value: 1 }, connect: (to) => to });
class FakeContext {
  constructor(options) {
    made.push(this);
    this.options = options;
    this.sinks = [];
    this.state = 'running';
  }

  setSinkId(id) { this.sinks.push(id); return Promise.resolve(); }

  createWaveShaper() { return node(); }

  createGain() { return node(); }

  createBuffer() { return { copyToChannel() {} }; }
}

test('the first press makes the context without opening the device in the press itself', () => {
  globalThis.AudioContext = FakeContext;
  globalThis.document = { visibilityState: 'visible' };
  const sound = createSound(new Map([['0:0', { rate: 22050, samples: new Float32Array(4) }]]));
  assert.equal(made.length, 0, 'no context before a press');
  sound.unlock();
  // Opening the device blocks the page for a tenth of a second or more, so the
  // context starts with none and is moved to the usual one afterwards.
  assert.deepEqual(made[0].options, { sinkId: { type: 'none' } });
  assert.deepEqual(made[0].sinks, ['']);
  sound.unlock();
  assert.equal(made.length, 1);
});
