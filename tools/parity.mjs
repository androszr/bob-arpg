// The answer check: asks the browser file the same questions the Blood tests
// ask, and fails if one answer differs from what replays/ holds.
//
//   node tools/parity.mjs                    the probe cases and every
//                                            recording in replays/, in build/web/game.wasm
//   node tools/parity.mjs --native <binary>  the recordings, in the
//                                            native program (tools/replay)
//   node tools/parity.mjs --timing           how long one crowd tick takes in
//                                            the browser file, under Node
//   Also: --wasm <file>, --replays <probe file>, --crowd <folder>, --no-crowd
//
// 64-bit numbers are stored as text, and travel as BigInt. The recordings are
// played by the rules themselves; this script reads them by the same rules
// (tools/replay-file.mjs, docs/replay-format.md) and compares.
import { spawnSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { readProbes, readRecording, u64 } from './replay-file.mjs';
import { load, withBytes } from './wasm.mjs';

const root = new URL('..', import.meta.url);
const { values: options } = parseArgs({
  options: {
    wasm: { type: 'string', default: fileURLToPath(new URL('build/web/game.wasm', root)) },
    replays: { type: 'string', default: fileURLToPath(new URL('replays/probe.json', root)) },
    crowd: { type: 'string', default: fileURLToPath(new URL('replays/', root)) },
    'no-crowd': { type: 'boolean', default: false },
    native: { type: 'string' },
    timing: { type: 'boolean', default: false },
  },
});

function stop(message) {
  console.error(`parity: ${message}`);
  process.exit(1);
}

const isU32 = (n) => Number.isInteger(n) && n >= 0 && n <= 0xffffffff;

async function browserFile(name) {
  let exports;
  try {
    exports = await load(options.wasm);
  } catch (error) {
    stop(`cannot read ${options.wasm}: ${error.message}`);
  }
  if (typeof exports[name] !== 'function') stop(`${options.wasm} has no ${name} export`);
  return exports;
}

// Returns how many cases differ, and how many there were.
async function probeCases() {
  let cases;
  try {
    cases = readProbes(readFileSync(options.replays, 'utf8'));
  } catch (error) {
    stop(`cannot read ${options.replays}: ${error.message}`);
  }
  if (!Array.isArray(cases) || cases.length === 0) stop(`no cases in ${options.replays}`);

  const exports = await browserFile('probe');
  let different = 0;
  for (const c of cases) {
    let seed;
    let answer;
    try {
      seed = u64(c.seed, 'seed');
      answer = u64(c.answer, 'answer').toString();
      if (!isU32(c.draws)) throw new Error('draws is not a whole number');
    } catch (error) {
      stop(`bad case: ${JSON.stringify(c)}: ${error.message}`);
    }
    let got;
    try {
      got = BigInt.asUintN(64, exports.probe(BigInt.asIntN(64, seed), c.draws)).toString();
    } catch (error) {
      got = `a crash (${error.message})`;
    }
    if (got === answer) {
      console.log(`same       ${c.name}: ${got}`);
    } else {
      different += 1;
      console.log(`DIFFERENT  ${c.name}: expected ${answer}, got ${got}`);
    }
  }
  return { different, total: cases.length };
}

// rules.ReplayError's codes, for the message only.
const refusals = [
  'the output buffer is too small',
  'not a readable recording',
  'a newer format than this reader knows (1)',
  'seed is not a number',
  'too many bodies',
  'too many ticks',
  'inputs out of tick order',
  'input past the end',
  'expected ticks out of order or past the end',
  'made with other numbers than these rules hold',
  'a scene these rules do not know',
];
const hex = (value) => value.toString(16).padStart(16, '0');

// The checkpoints the browser file reaches, as {tick, fingerprint}. A new
// instance each time, because a crash leaves the old one unusable.
async function playInBrowserFile(bytes, listed) {
  const exports = await browserFile('replay');
  // Room for the listed checkpoints and the ones taken every 300 ticks.
  const room = new Uint8Array(16 * (listed + 400));
  const run = withBytes(exports, bytes, (src, srcLength) =>
    withBytes(exports, room, (out, outLength) => exports.replay(src, srcLength, out, outLength)));
  const { result: count, bytes: written } = run.result;
  if (count < 0n) {
    const code = count === -100n ? 0 : Number(-count);
    throw new Error(`refused: ${refusals[code] ?? `code ${code}`}`);
  }
  const data = new DataView(written.buffer);
  return Array.from({ length: Number(count) }, (_, i) => ({
    tick: Number(data.getBigUint64(i * 16, true)),
    fingerprint: hex(data.getBigUint64(i * 16 + 8, true)),
  }));
}

function playNatively(path) {
  const run = spawnSync(resolve(options.native), [path], { encoding: 'utf8' });
  if (run.error) stop(`cannot run ${options.native}: ${run.error.message}`);
  if (run.status !== 0) throw new Error(run.stderr.trim() || `it ended with ${run.status ?? run.signal}`);
  return run.stdout.trim().split('\n').map((line) => {
    const [tick, fingerprint] = line.split(' ');
    return { tick: Number(tick), fingerprint };
  });
}

async function crowdRecordings() {
  let names;
  try {
    names = readdirSync(options.crowd).filter((n) => /^(crowd|move|fight|loot|dungeon)-.*\.json$/.test(n)).sort();
  } catch (error) {
    stop(`cannot read ${options.crowd}: ${error.message}`);
  }
  if (names.length === 0) stop(`no recordings (crowd-*, move-*, fight-*, loot-*, dungeon-*.json) in ${options.crowd}`);

  let different = 0;
  for (const name of names) {
    const path = resolve(join(options.crowd, name));
    let bytes;
    try {
      bytes = readFileSync(path);
    } catch (error) {
      stop(`cannot read ${path}: ${error.message}`);
    }
    let expected;
    try {
      expected = readRecording(bytes.toString('utf8')).expect;
    } catch (error) {
      different += 1;
      console.log(`DIFFERENT  ${name}: refused: ${error.message}`);
      continue;
    }

    let got;
    try {
      got = options.native ? playNatively(path) : await playInBrowserFile(bytes, expected.length);
    } catch (error) {
      different += 1;
      console.log(`DIFFERENT  ${name}: ${error.message}`);
      continue;
    }

    let first = 0;
    while (first < got.length && first < expected.length &&
      got[first].tick === expected[first]?.tick &&
      got[first].fingerprint === expected[first]?.fingerprint) first += 1;
    if (got.length > 0 && first === got.length && first === expected.length) {
      console.log(`same       ${name}: ${got.length} checkpoints`);
    } else {
      different += 1;
      const want = expected[first];
      const have = got[first];
      console.log(`DIFFERENT  ${name}: first at tick ${want?.tick ?? have?.tick}: ` +
        `expected ${want?.fingerprint ?? 'nothing'}, got ${have?.fingerprint ?? 'nothing'}`);
    }
  }
  return { different, total: names.length };
}

// One tick at a time, with the goal moved now and then so the crowd keeps
// pressing together.
async function timing() {
  const exports = await browserFile('crowd_tick');
  const ticks = 1800;
  console.log(`one crowd tick in ${options.wasm} under Node ${process.versions.node}, ${ticks} ticks each`);
  for (const bodies of [100, 300, 600, 1200]) {
    const handle = exports.crowd_new(1n, bodies);
    if (handle === 0n) stop(`could not make a crowd of ${bodies}`);
    const took = [];
    for (let tick = 0; tick < ticks; tick += 1) {
      const goal = Math.floor(tick / 300) % 2 === 0 ? 20 * 1024 : 8 * 1024;
      const before = performance.now();
      const reached = exports.crowd_tick(handle, goal, goal);
      took.push(performance.now() - before);
      if (reached !== tick + 1) stop(`the crowd of ${bodies} stopped at tick ${tick}`);
    }
    exports.crowd_drop(handle);
    took.sort((a, b) => a - b);
    console.log(`${String(bodies).padStart(5)} bodies: median ${took[ticks >> 1].toFixed(3)} ms, ` +
      `slowest ${took[ticks - 1].toFixed(3)} ms`);
  }
}

if (options.timing) {
  await timing();
} else {
  let different = 0;
  let total = 0;
  const parts = [];
  if (!options.native) parts.push(probeCases);
  if (!options['no-crowd']) parts.push(crowdRecordings);
  if (parts.length === 0) stop('nothing to check');
  for (const part of parts) {
    const result = await part();
    different += result.different;
    total += result.total;
  }
  console.log(`${total - different} of ${total} the same`);
  process.exitCode = different === 0 ? 0 : 1;
}
