// The answer check: asks the browser file the same questions the Blood tests
// ask, and fails if one answer differs from replays/probe.json.
//
//   node tools/parity.mjs [--wasm <file>] [--replays <file>]
//
// 64-bit numbers are stored as text, and travel as BigInt.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { load } from './wasm.mjs';

const root = new URL('..', import.meta.url);
const { values: options } = parseArgs({
  options: {
    wasm: { type: 'string', default: fileURLToPath(new URL('build/web/game.wasm', root)) },
    replays: { type: 'string', default: fileURLToPath(new URL('replays/probe.json', root)) },
  },
});

function stop(message) {
  console.error(`parity: ${message}`);
  process.exit(1);
}

const isU64 = (text) =>
  typeof text === 'string' && /^\d{1,20}$/.test(text) && BigInt(text) === BigInt.asUintN(64, BigInt(text));
const isU32 = (n) => Number.isInteger(n) && n >= 0 && n <= 0xffffffff;

let cases;
try {
  ({ cases } = JSON.parse(readFileSync(options.replays, 'utf8')));
} catch (error) {
  stop(`cannot read ${options.replays}: ${error.message}`);
}
if (!Array.isArray(cases) || cases.length === 0) stop(`no cases in ${options.replays}`);

let exports;
try {
  exports = await load(options.wasm);
} catch (error) {
  stop(`cannot read ${options.wasm}: ${error.message}`);
}
if (typeof exports.probe !== 'function') stop(`${options.wasm} has no probe export`);

let different = 0;
for (const c of cases) {
  if (!isU64(c.seed) || !isU64(c.answer) || !isU32(c.draws)) stop(`bad case: ${JSON.stringify(c)}`);
  let got;
  try {
    got = BigInt.asUintN(64, exports.probe(BigInt.asIntN(64, BigInt(c.seed)), c.draws)).toString();
  } catch (error) {
    got = `a crash (${error.message})`;
  }
  if (got === c.answer) {
    console.log(`same       ${c.name}: ${got}`);
  } else {
    different += 1;
    console.log(`DIFFERENT  ${c.name}: expected ${c.answer}, got ${got}`);
  }
}
console.log(`${cases.length - different} of ${cases.length} the same`);
process.exitCode = different === 0 ? 0 : 1;
