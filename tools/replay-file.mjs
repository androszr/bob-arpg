// The Node reader of the recording format, docs/replay-format.md. The rules
// read the same format in src/rules/replay.blood, and check more: they play it.
//
// A missing optional key takes its default, an unknown key is left alone, and a
// higher format is refused. 64-bit numbers are text in the file and BigInt here.

export const FORMAT = 1;
// The first set of numbers: what a recording that names none was made with. It
// never changes, whatever set the rules hold now.
export const FIRST_CONTENT = 'crowd-1';

const isU32 = (n) => Number.isInteger(n) && n >= 0 && n <= 0xffffffff;

export function u64(text, what) {
  if (typeof text !== 'string' || !/^\d{1,20}$/.test(text) || BigInt(text) !== BigInt.asUintN(64, BigInt(text))) {
    throw new Error(`${what} is not a whole number written as text`);
  }
  return BigInt(text);
}

function known(format) {
  if (Number.isInteger(format) && format > FORMAT) {
    throw new Error(`a newer format than this reader knows (${FORMAT})`);
  }
  if (format !== FORMAT) throw new Error(`no format this reader knows (${FORMAT})`);
}

function parsed(text) {
  const file = JSON.parse(text);
  if (file === null || typeof file !== 'object' || Array.isArray(file)) throw new Error('not an object');
  return file;
}

const MOST_LISTED = 12;
const whole = (n) => n === undefined || Number.isInteger(n);
const findList = (list) => Array.isArray(list) && list.length <= MOST_LISTED
  && list.every((f) => f !== null && typeof f === 'object' && whole(f.at) && Number.isInteger(f.no) && whole(f.roll));

// One recording, with every optional key filled in. Keys it does not know stay.
export function readRecording(text) {
  const file = parsed(text);
  known(file.format);
  const got = {
    name: '', content: FIRST_CONTENT, heap: false, dungeon: 0, worn: [], carried: [], inputs: [], expect: [], ...file,
  };
  got.seed = u64(got.seed, 'seed');
  // The dungeon's number; 0, or left out, is no dungeon.
  for (const key of ['ticks', 'bodies', 'dungeon']) {
    if (!isU32(got[key])) throw new Error(`${key} is not a whole number`);
  }
  // The finds the run starts with; what a find may be is the rules' to say.
  for (const key of ['worn', 'carried']) {
    if (!findList(got[key])) throw new Error(`${key} is not a list of finds`);
  }
  if (!Array.isArray(got.inputs)) throw new Error('inputs is not a list');
  if (!Array.isArray(got.expect)) throw new Error('expect is not a list');
  return got;
}

// The probe cases (replays/probe.json). A file with no format is format 1.
export function readProbes(text) {
  const file = parsed(text);
  known(file.format ?? FORMAT);
  if (!Array.isArray(file.cases)) throw new Error('cases is not a list');
  return file.cases;
}

// The file's text: one input and one expected fingerprint a line, so that a
// change reads well.
export function writeRecording(recording) {
  const { inputs = [], expect = [], ...head } = recording;
  const list = (items) => (items.length
    ? `[\n    ${items.map((item) => JSON.stringify(item)).join(',\n    ')}\n  ]` : '[]');
  const lines = Object.entries(head).map(([key, value]) => `  ${JSON.stringify(key)}: ${JSON.stringify(value)},`);
  return `{\n${lines.join('\n')}\n  "inputs": ${list(inputs)},\n  "expect": ${list(expect)}\n}\n`;
}
