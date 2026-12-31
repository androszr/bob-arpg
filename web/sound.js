// Hands the samples Blood made to Chrome's sound output. Which sound starts, how
// loud and how fast is Blood's choice (src/web/sound.blood).

// No sum of sounds is louder than this part of full scale.
export const PEAK = 0.8;
// The number of the quiet background (SOUND_HUM, src/web/sound.blood), and the
// seconds it takes to come up.
export const HUM = 14;
const HUM_RISE = 2;

// Passes what is under the peak unchanged and holds the rest to it.
function limit() {
  const curve = new Float32Array(2001);
  for (let i = 0; i < curve.length; i += 1) curve[i] = Math.max(-PEAK, Math.min(PEAK, i / 1000 - 1));
  return curve;
}

// `bank` is a Map of "kind:variant" to { rate, samples }.
export function createSound(bank) {
  const buffers = new Map();
  let master = null;
  let wanted = true;
  // The background, looped from the first press on. The sound key and a hidden
  // tab silence it as they do all else.
  function hum(context) {
    const buffer = buffers.get(`${HUM}:0`);
    if (!buffer) return false;
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const rise = context.createGain();
    rise.gain.setValueAtTime(0, context.currentTime);
    rise.gain.linearRampToValueAtTime(1, context.currentTime + HUM_RISE);
    source.connect(rise).connect(master);
    source.start();
    return true;
  }
  const sound = {
    context: null,
    played: 0,
    humming: false,
    // Chrome allows sound only from a press, a key or a finger lifted, so this is
    // called in one.
    unlock() {
      if (!sound.context) {
        // Opening the sound device holds the page up for a tenth of a second or
        // more, and this runs inside the first press. So the context starts with
        // no device and is moved to the usual one, which Chrome does aside.
        const context = new AudioContext({ sinkId: { type: 'none' } });
        context.setSinkId?.('').catch((error) => console.error(error));
        const shaper = context.createWaveShaper();
        shaper.curve = limit();
        master = context.createGain();
        master.gain.value = wanted ? 1 : 0;
        master.connect(shaper).connect(context.destination);
        for (const [name, { rate, samples }] of bank) {
          const buffer = context.createBuffer(1, samples.length, rate);
          buffer.copyToChannel(samples, 0);
          buffers.set(name, buffer);
        }
        sound.context = context;
        sound.humming = hum(context);
      }
      if (sound.context.state === 'suspended' && document.visibilityState !== 'hidden') sound.context.resume();
    },
    play(starts) {
      const { context } = sound;
      if (!context || !wanted) return;
      for (const { kind, variant, gain, rate } of starts) {
        const buffer = buffers.get(`${kind}:${variant}`);
        if (!buffer) continue;
        const source = context.createBufferSource();
        source.buffer = buffer;
        source.playbackRate.value = rate;
        const level = context.createGain();
        level.gain.value = gain;
        source.connect(level).connect(master);
        source.start();
        sound.played += 1;
      }
    },
    set(on) {
      wanted = on;
      if (master) master.gain.value = on ? 1 : 0;
    },
    level: () => master?.gain.value ?? 0,
    // A hidden tab makes no sound.
    hidden(is) {
      if (!sound.context) return;
      if (is) sound.context.suspend();
      else sound.context.resume();
    },
  };
  return sound;
}
