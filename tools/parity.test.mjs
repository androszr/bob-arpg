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
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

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
    return spawnSync(process.execPath, [parity, '--wasm', wasmPath, '--replays', replayPath], {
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
