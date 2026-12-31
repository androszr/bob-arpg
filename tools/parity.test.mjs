// Tests for the answer check (tools/parity.mjs) and for the expected answers.
//
// The SplitMix64 below is the independent reference: it is written here in
// BigInt, not taken from Blood, and replays/probe.json is checked against it.
//
// The check's own exit codes are tested against a hand-assembled WebAssembly
// file, so these tests need no compiler. The real build is checked by
// `node tools/parity.mjs` itself.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readProbes, readRecording } from './replay-file.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const parity = join(root, 'tools', 'parity.mjs');
const u64 = (x) => BigInt.asUintN(64, x);

function splitmix(seed) {
  let state = u64(seed);
  return () => {
    state = u64(state + 0x9e3779b97f4a7c15n);
    let z = state;
    z = u64((z ^ (z >> 30n)) * 0xbf58476d1ce4e5b9n);
    z = u64((z ^ (z >> 27n)) * 0x94d049bb133111ebn);
    return z ^ (z >> 31n);
  };
}

// The same fold as src/rules/probe.blood.
function reference(seed, draws) {
  const next = splitmix(seed);
  let total = 0n;
  for (let i = 0; i < draws; i += 1) total = u64(total * 31n + next());
  return total;
}

// (module (func (export "probe") (param i64 i32) (result i64) local.get 0))
const echoWasm = Uint8Array.from([
  0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00,
  0x01, 0x07, 0x01, 0x60, 0x02, 0x7e, 0x7f, 0x01, 0x7e,
  0x03, 0x02, 0x01, 0x00,
  0x07, 0x09, 0x01, 0x05, 0x70, 0x72, 0x6f, 0x62, 0x65, 0x00, 0x00,
  0x0a, 0x06, 0x01, 0x04, 0x00, 0x20, 0x00, 0x0b,
]);

// Runs the check in a scratch folder. `cases` is written as the replay file.
function check(cases, { wasm = echoWasm, replays } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'parity-'));
  try {
    const wasmPath = join(dir, 'game.wasm');
    const replayPath = join(dir, 'probe.json');
    if (wasm) writeFileSync(wasmPath, wasm);
    if (replays !== null) writeFileSync(replayPath, JSON.stringify({ cases }));
    return spawnSync(process.execPath, [parity, '--wasm', wasmPath, '--replays', replayPath, '--no-crowd'], {
      encoding: 'utf8',
    });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const echoCases = [
  { name: 'small', seed: '7', draws: 0, answer: '7' },
  { name: 'largest', seed: '18446744073709551615', draws: 1, answer: '18446744073709551615' },
];

test('the expected answers match the version written outside Blood', () => {
  const { cases } = JSON.parse(readFileSync(join(root, 'replays', 'probe.json'), 'utf8'));
  assert.ok(cases.length >= 8, `only ${cases.length} cases`);
  for (const c of cases) {
    assert.equal(typeof c.seed, 'string', `${c.name}: seed is stored as text`);
    assert.equal(typeof c.answer, 'string', `${c.name}: answer is stored as text`);
    assert.equal(c.answer, reference(BigInt(c.seed), c.draws).toString(), c.name);
  }
});

test('equal answers pass, one line per case', () => {
  const run = check(echoCases);
  assert.equal(run.status, 0, run.stdout + run.stderr);
  assert.match(run.stdout, /^same +small/m);
  assert.match(run.stdout, /^same +largest/m);
});

test('a tampered expected answer makes the check fail', () => {
  const run = check([echoCases[0], { ...echoCases[1], answer: '18446744073709551614' }]);
  assert.equal(run.status, 1, run.stdout + run.stderr);
  assert.match(run.stdout, /^DIFFERENT +largest/m);
});

test('an empty case list makes the check fail', () => {
  const run = check([]);
  assert.equal(run.status, 1);
  assert.match(run.stderr, /no cases/);
});

test('a missing browser file makes the check fail', () => {
  const run = check(echoCases, { wasm: null });
  assert.equal(run.status, 1);
  assert.match(run.stderr, /cannot read/);
});

test('a missing replay file makes the check fail', () => {
  const run = check(echoCases, { replays: null });
  assert.equal(run.status, 1);
  assert.match(run.stderr, /cannot read/);
});

// The crowd recordings are played by the real browser file, so these need
// tools/build.sh to have run (tools/test.sh runs it first).
const built = join(root, 'build', 'web', 'game.wasm');
const chase = readFileSync(join(root, 'replays', 'crowd-chase.json'), 'utf8');

// `files` maps a file name to its text; a value of null makes a folder of that
// name, which cannot be read as a file.
function crowd(files) {
  const dir = mkdtempSync(join(tmpdir(), 'crowd-'));
  try {
    for (const [name, text] of Object.entries(files)) {
      if (text === null) mkdirSync(join(dir, name));
      else writeFileSync(join(dir, name), text);
    }
    return spawnSync(process.execPath, [parity, '--wasm', built, '--crowd', dir], { encoding: 'utf8' });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const edited = (change) => {
  const recording = JSON.parse(chase);
  change(recording);
  return JSON.stringify(recording);
};

test('an untouched recording passes', () => {
  const run = crowd({ 'crowd-chase.json': chase });
  assert.equal(run.status, 0, run.stdout + run.stderr);
  assert.match(run.stdout, /^same +crowd-chase\.json/m);
});

test('a tampered expected fingerprint fails and is named', () => {
  const text = edited((r) => {
    r.expect[2].fingerprint = '0000000000000000';
  });
  const run = crowd({ 'crowd-chase.json': text });
  assert.equal(run.status, 1, run.stdout + run.stderr);
  assert.match(run.stdout, /^DIFFERENT +crowd-chase\.json: first at tick 600\b/m);
});

test('a tampered input fails at the first checkpoint after it', () => {
  const text = edited((r) => {
    r.inputs[0].x += 1024;
  });
  const run = crowd({ 'crowd-chase.json': text });
  assert.equal(run.status, 1, run.stdout + run.stderr);
  assert.match(run.stdout, /^DIFFERENT +crowd-chase\.json: first at tick 300\b/m);
});

test('a recording with its expected fingerprints removed fails', () => {
  const run = crowd({ 'crowd-chase.json': edited((r) => { r.expect = []; }) });
  assert.equal(run.status, 1, run.stdout + run.stderr);
});

test('a folder with no recordings fails', () => {
  const run = crowd({});
  assert.equal(run.status, 1, run.stdout + run.stderr);
  assert.match(run.stderr, /no recordings/);
});

test('an unreadable recording fails', () => {
  const run = crowd({ 'crowd-chase.json': null });
  assert.equal(run.status, 1, run.stdout + run.stderr);
  assert.match(run.stderr, /cannot read/);
});

test('a recording the rules refuse fails and says why', () => {
  const run = crowd({ 'crowd-chase.json': edited((r) => { r.format = 2; }) });
  assert.equal(run.status, 1, run.stdout + run.stderr);
  assert.match(run.stdout, /newer format than this reader knows/);
});

test('a missing optional key and an unknown key change nothing', () => {
  const run = crowd({ 'crowd-chase.json': edited((r) => { delete r.name; delete r.content; r.later = [1]; }) });
  assert.equal(run.status, 0, run.stdout + run.stderr);
});

test('the reader gives defaults, ignores unknown keys and reads a large seed exactly', () => {
  const got = readRecording('{"format":1,"seed":"9007199254740993","bodies":1,"ticks":5,"later":1}');
  assert.equal(got.seed, 9007199254740993n);
  assert.deepEqual([got.name, got.content, got.heap, got.inputs, got.expect], ['', 'crowd-1', false, [], []]);
});

test('the reader gives the finds a run starts with, and refuses what is not a list of them', () => {
  const bare = { format: 1, seed: '1', ticks: 1, bodies: 0 };
  const read = (more) => readRecording(JSON.stringify({ ...bare, ...more }));
  assert.deepEqual([read({}).worn, read({}).carried], [[], []]);
  const worn = [{ at: 0, no: 7, roll: 3 }];
  assert.deepEqual(read({ worn }).worn, worn);
  assert.throws(() => read({ worn: 7 }), /worn/);
  assert.throws(() => read({ carried: [{ no: 'seven' }] }), /carried/);
  assert.throws(() => read({ carried: [{}] }), /carried/);
  assert.throws(() => read({ carried: Array(13).fill({ no: 2 }) }), /carried/);
});

test('the reader refuses a higher format and a number where text belongs', () => {
  assert.throws(() => readRecording('{"format":2}'), /newer format than this reader knows \(1\)/);
  assert.throws(() => readRecording('{"format":1,"seed":1,"bodies":1,"ticks":5}'), /seed/);
  assert.throws(() => readRecording('{"seed":"1","bodies":1,"ticks":5}'), /format/);
  assert.throws(() => readProbes('{"format":2,"cases":[]}'), /newer format/);
});

test('a probe file of a higher format makes the check fail', () => {
  const dir = mkdtempSync(join(tmpdir(), 'probe-'));
  try {
    writeFileSync(join(dir, 'game.wasm'), echoWasm);
    writeFileSync(join(dir, 'probe.json'), JSON.stringify({ format: 2, cases: echoCases }));
    const run = spawnSync(process.execPath, [parity, '--wasm', join(dir, 'game.wasm'),
      '--replays', join(dir, 'probe.json'), '--no-crowd'], { encoding: 'utf8' });
    assert.equal(run.status, 1);
    assert.match(run.stderr, /newer format/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
