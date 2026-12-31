// web/sound.js with a stand-in for Chrome's sound output.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createSound, HUM } from './sound.js';

const made = [];
// A level that can be set at once or along a line in time.
const param = () => ({
  value: 1,
  ramps: [],
  setValueAtTime(value) { this.value = value; },
  linearRampToValueAtTime(value, at) { this.ramps.push([value, at]); },
});
const node = () => ({ gain: param(), into: null, connect(to) { this.into = to; return to; } });
class FakeContext {
  constructor(options) {
    made.push(this);
    this.options = options;
    this.sinks = [];
    this.sources = [];
    this.gains = [];
    this.currentTime = 5;
    this.state = 'running';
  }

  setSinkId(id) { this.sinks.push(id); return Promise.resolve(); }

  createWaveShaper() { return node(); }

  createGain() {
    const gain = node();
    this.gains.push(gain);
    return gain;
  }

  createBuffer() { return { copyToChannel() {} }; }

  createBufferSource() {
    const source = {
      ...node(), buffer: null, loop: false, playbackRate: param(), started: 0,
      start() { this.started += 1; },
    };
    this.sources.push(source);
    return source;
  }

  suspend() { this.state = 'suspended'; }

  resume() { this.state = 'running'; }
}

const sample = () => ({ rate: 22050, samples: new Float32Array(4) });
const fresh = (names = ['0:0', `${HUM}:0`]) => {
  globalThis.AudioContext = FakeContext;
  globalThis.document = { visibilityState: 'visible' };
  made.length = 0;
  return createSound(new Map(names.map((name) => [name, sample()])));
};

test('the first press makes the context without opening the device in the press itself', () => {
  const sound = fresh();
  assert.equal(made.length, 0, 'no context before a press');
  sound.unlock();
  // Opening the device blocks the page for a tenth of a second or more, so the
  // context starts with none and is moved to the usual one afterwards.
  assert.deepEqual(made[0].options, { sinkId: { type: 'none' } });
  assert.deepEqual(made[0].sinks, ['']);
  sound.unlock();
  assert.equal(made.length, 1);
});

test('the hum starts once, looped, after the first press, rising over two seconds', () => {
  const sound = fresh();
  assert.ok(!sound.humming, 'no hum before a press');
  sound.unlock();
  sound.unlock();
  assert.ok(sound.humming);
  const { sources } = made[0];
  assert.equal(sources.length, 1);
  assert.equal(sources[0].loop, true);
  assert.equal(sources[0].started, 1);
  const [rise] = [sources[0].into];
  assert.deepEqual(rise.gain.ramps, [[1, 7]]);
  assert.equal(rise.into, made[0].gains[0], 'into the master level, which the sound key sets');
  assert.equal(sound.played, 0, 'it is not counted as a sound played');
});

test('the sound key and a hidden tab silence the hum, and it is not started again', () => {
  const sound = fresh();
  sound.unlock();
  sound.set(false);
  assert.equal(sound.level(), 0);
  sound.set(true);
  assert.equal(sound.level(), 1);
  sound.hidden(true);
  assert.equal(made[0].state, 'suspended');
  sound.hidden(false);
  sound.unlock();
  assert.equal(made[0].sources.length, 1);
});

test('a bank without a hum starts none', () => {
  const sound = fresh(['0:0']);
  sound.unlock();
  assert.ok(!sound.humming);
  assert.equal(made[0].sources.length, 0);
});

test('the hum has the same number here and in Blood', () => {
  const blood = readFileSync(new URL('../src/web/sound.blood', import.meta.url), 'utf8');
  assert.equal(HUM, Number(/^pub const SOUND_HUM: u32 = (\d+)$/m.exec(blood)?.[1]));
});
