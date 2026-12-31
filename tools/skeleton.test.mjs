// tools/skeleton.test.mjs: the tree follows the documents. It reads two tables:
// the folders in docs/architecture.md and the packages in docs/dependencies.md.
//
// Every check takes a project (a list of files and a way to read one), so that
// each can also be run against a small planted bad example. A check that can
// never fail would otherwise go unnoticed.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { basename, posix } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { readProbes, readRecording } from './replay-file.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));

const real = {
  files: execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'],
    { cwd: ROOT, encoding: 'utf8' }).split('\0').filter((path) => path && existsSync(ROOT + path)),
  read: (path) => readFileSync(ROOT + path, 'utf8'),
};

// A small project made of the given files.
const planted = (files) => ({
  files: Object.keys(files),
  read: (path) => {
    if (!(path in files)) throw new Error(`no ${path}`);
    return files[path];
  },
});

// The real project with some files changed or added.
const changed = (files) => ({
  files: [...new Set([...real.files, ...Object.keys(files)])],
  read: (path) => files[path] ?? real.read(path),
});

const isTest = (path) => /\.test\.mjs$|_tests\.blood$/.test(path);
const under = (project, pattern) => project.files.filter((path) => pattern.test(path) && !isTest(path));

// The rows of the first table after `heading`, as lists of cells.
function table(text, heading) {
  const start = text.indexOf(heading);
  if (start < 0) return [];
  const rows = [];
  for (const line of text.slice(start + heading.length).split('\n')) {
    if (line.startsWith('|')) rows.push(line.slice(1, line.lastIndexOf('|')).split('|').map((c) => c.trim()));
    else if (rows.length > 0) break;
  }
  return rows.slice(2);
}

// --- 1. folders -------------------------------------------------------------

function folderFaults(project) {
  const rows = table(project.read('docs/architecture.md'), '## Folders')
    .map((cells) => ({ path: cells[0].replace(/`/g, '').replace(/\/$/, ''), now: cells.at(-1) }));
  if (rows.length === 0) return ['docs/architecture.md has no table of folders'];
  const faults = [];
  const there = (path) => project.files.some((f) => f === path || f.startsWith(`${path}/`));
  for (const { path, now } of rows) {
    if (now.startsWith('yes') && !there(path)) faults.push(`${path} is in the table and not in the project`);
    if (now.startsWith('no') && there(path)) faults.push(`${path} is there now; the table says it is not`);
  }
  const folders = new Set();
  for (const file of project.files) {
    const parts = file.split('/');
    if (parts.length > 1 && !parts[0].startsWith('.') && parts[0] !== 'design') folders.add(parts[0]);
    if (parts.length > 2 && parts[0] === 'src') folders.add(`src/${parts[1]}`);
  }
  for (const folder of folders) {
    const listed = rows.some(({ path }) => path === folder || path.startsWith(`${folder}/`));
    if (!listed) faults.push(`${folder}/ is not in the table of folders in docs/architecture.md`);
  }
  return faults;
}

test('1 the folders are the ones the architecture names', () => {
  assert.deepEqual(folderFaults(real), []);
});

test('1 planted: a folder outside the table, and a table row with no folder', () => {
  const doc = '## Folders\n\n| Path | Holds | May use | There now |\n|---|---|---|---|\n'
    + '| `src/rules/` | a | b | yes |\n| `web/` | a | b | yes |\n';
  const faults = folderFaults(planted({
    'docs/architecture.md': doc, 'src/rules/a.blood': '', 'src/extra/a.blood': '', 'junk/a': '',
  }));
  assert.match(faults.join('\n'), /web is in the table and not in the project/);
  assert.match(faults.join('\n'), /src\/extra\/ is not in the table/);
  assert.match(faults.join('\n'), /junk\/ is not in the table/);
});

// --- source reading ---------------------------------------------------------

// Blood source with comments and string contents blanked, line numbers kept.
function code(text) {
  return text.replace(/r#"[\s\S]*?"#|r"[^"]*"|"""[\s\S]*?"""|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])+'|\/\/[^\n]*/g,
    (found) => (found.startsWith('//') ? '' : `""${'\n'.repeat(found.split('\n').length - 1)}`));
}

function lines(project, pattern, faultAt) {
  const faults = [];
  for (const path of under(project, pattern)) {
    const raw = project.read(path).split('\n');
    code(project.read(path)).split('\n').forEach((line, i) => {
      const why = faultAt(line, raw[i] ?? '', path);
      if (why) faults.push(`${path}:${i + 1}: ${why}`);
    });
  }
  return faults;
}

const RULES = /^src\/rules\/.*\.blood$/;
const DRAWING = /^src\/web\/.*\.blood$/;
const BLOOD = /^src\/.*\.blood$/;

// --- 2 and 3. the rules package ---------------------------------------------

function capsFaults(project) {
  const manifest = code(project.read('src/rules/package.blood'));
  const faults = [];
  if (!/^\s*caps:\s*\[\s*\]/m.test(manifest)) faults.push('src/rules/package.blood does not declare caps: []');
  if (/\bdeps\b/.test(manifest) && /name:\s*""/.test(manifest)) {
    faults.push('src/rules/package.blood depends on another package');
  }
  return faults.concat(lines(project, RULES, (line) => /\bgame\.\w/.test(line) && 'uses the drawing package'));
}

test('2 the rules declare no host access and use nothing from the drawing', () => {
  assert.deepEqual(capsFaults(real), []);
});

test('2 planted: a capability, a dependency and a call into the drawing', () => {
  const faults = capsFaults(planted({
    'src/rules/package.blood': 'Package {\n  caps: [.Fs]\n  deps: [Dep { name: "game" }]\n}',
    'src/rules/a.blood': 'fn a() { game.draw() }',
  }));
  assert.equal(faults.length, 3, faults.join('\n'));
});

const forbidden = (project) => lines(project, RULES, (line) => {
  const found = line.match(/std\.ffi|std\.hot\.with_box|std\.hot\.try_with_box|std\.rand\.below/);
  return found && `uses ${found[0]}`;
});

test('3 the rules use none of the forbidden calls', () => {
  assert.deepEqual(forbidden(real), []);
});

test('3 planted: each forbidden call is found, and a comment naming one is not', () => {
  const faults = forbidden(planted({
    'src/rules/a.blood': '// std.ffi is banned\nstd.ffi.x()\nstd.hot.with_box(h)\nstd.rand.below(3)\n',
  }));
  assert.equal(faults.length, 3, faults.join('\n'));
});

// --- 4 and 5. outside packages ----------------------------------------------

function packageRows(project) {
  return table(project.read('docs/dependencies.md'), '## Packages and programs');
}

// What the shell words of a script are. Quoted text is data, except for what a
// `$( … )` inside double quotes runs.
function shellCommands(text) {
  let flat = '';
  const stack = [];
  const top = () => stack.at(-1);
  for (let i = 0; i < text.length; i += 1) {
    const c = text[i];
    if (top() === "'") {
      if (c === "'") stack.pop();
    } else if (c === '\\') {
      i += 1;
      if (text[i] !== '\n') flat += ' _ ';
    } else if (c === '$' && text.startsWith('((', i + 1)) {
      // Arithmetic, not a command.
      i = text.indexOf('))', i) + 1;
      flat += '_';
    } else if (c === '$' && text[i + 1] === '(') {
      stack.push('(');
      flat += '\n';
      i += 1;
    } else if (top() === '"') {
      if (c === '"') stack.pop();
    } else if (c === '#' && /(^|\s)$/.test(flat)) {
      while (i + 1 < text.length && text[i + 1] !== '\n') i += 1;
    } else if (c === "'" || c === '"') {
      stack.push(c);
      flat += '_';
    } else if (c === '(') {
      stack.push('(');
      flat += '\n';
    } else if (c === ')') {
      if (top() === '(') stack.pop();
      flat += '\n';
    } else {
      flat += c;
    }
  }
  const functions = new Set([...text.matchAll(/^\s*(\w+)\(\)\s*\{/gm)].map((m) => m[1]));
  const words = new Set();
  for (const segment of flat.replace(/\[\[[^\]]*\]\]/g, ' ').split(/[\n;|&{}]+/)) {
    const rest = segment.trim().split(/\s+/);
    while (rest.length && (/^[A-Za-z_]\w*(\[[^\]]*\])?\+?=/.test(rest[0])
      || /^(then|do|else|elif|if|while|until|!|exec|time|command)$/.test(rest[0]))) {
      // `command -v name` only asks whether a program is there.
      if (rest.shift() === 'command' && rest[0] === '-v') rest.length = 0;
    }
    const word = rest[0] ?? '';
    if (/^(\/[\w.+-]+)+$|^[a-z][\w.+-]*$/.test(word) && !functions.has(word)) words.add(basename(word));
  }
  const builtins = new Set(['cd', 'echo', 'printf', 'read', 'set', 'unset', 'export', 'source', 'exit',
    'return', 'shift', 'trap', 'local', 'for', 'case', 'esac', 'fi', 'done', 'in', 'true', 'false',
    'test', 'break', 'continue', 'wait', 'eval', 'pwd']);
  // A program named by its full path anywhere (env.sh keeps them in variables).
  for (const found of text.matchAll(/(?:\/(?:opt|usr|bin|sbin)\/[\w.@/-]*\/|(?<![\w./}])\/bin\/)([\w.+-]+)/g)) {
    words.add(found[1]);
  }
  return [...words].filter((word) => !builtins.has(word));
}

function moduleCommands(text) {
  const words = new Set();
  for (const found of text.matchAll(/\b(?:spawn|spawnSync|execFile|execFileSync|exec|execSync)\(\s*['"]([^'" ]+)/g)) {
    words.add(basename(found[1]));
  }
  for (const found of text.matchAll(/['"](\/(?:usr|bin|sbin|opt|Applications)\/[^'"\n]+)['"]/g)) {
    words.add(basename(found[1]));
  }
  return [...words];
}

function programsUsed(project) {
  const used = new Map();
  for (const path of under(project, /^tools\/.*\.(sh|mjs)$/)) {
    const found = path.endsWith('.sh') ? shellCommands(project.read(path)) : moduleCommands(project.read(path));
    for (const word of found) used.set(word, path);
  }
  return used;
}

// The words a row's name covers: its text outside and inside backticks.
const namesIn = (cell) => new Set([...cell.matchAll(/`([^`]+)`/g)].map((m) => m[1])
  .concat(cell.replace(/`[^`]*`|\(.*\)/g, ' ').trim()));

function unlisted(project) {
  const covered = new Set(packageRows(project).flatMap((row) => [...namesIn(row[0])]));
  const faults = [];
  const need = (name, why) => {
    if (!covered.has(name)) faults.push(`${name} (${why}) has no row in docs/dependencies.md`);
  };
  const vendored = new Set(project.files.filter((f) => f.startsWith('vendor/')).map((f) => f.split('/')[1]));
  for (const folder of vendored) need(folder, 'vendor/');
  const manifests = project.files.filter((f) => /(^|\/)package\.blood$/.test(f) && !f.startsWith('tools/fault-'));
  const ours = new Set(manifests.filter((f) => !f.startsWith('vendor/'))
    .map((f) => project.read(f).match(/^\s*name:\s*"([^"]+)"/m)?.[1]));
  for (const path of manifests) {
    for (const found of project.read(path).matchAll(/Dep\s*\{\s*name:\s*"([^"]+)"/g)) {
      if (!ours.has(found[1])) need(found[1], `named in ${path}`);
    }
  }
  for (const [word, path] of programsUsed(project)) need(word, `run by ${path}`);
  return faults;
}

test('4 everything from outside that is used has a row', () => {
  assert.ok(packageRows(real).length >= 8);
  assert.deepEqual(unlisted(real), []);
});

test('4 planted: an unlisted folder, package and program are each found', () => {
  const faults = unlisted(planted({
    'docs/dependencies.md': '## Packages and programs\n\n| Name | a | b | c | Why | d |\n|---|---|---|---|---|---|\n'
      + '| Node (`node`) | 1 | run | MIT | why | never |\n',
    'vendor/left-pad/index.js': '',
    'src/web/package.blood': 'Package {\n name: "game"\n deps: [Dep { name: "math" }]\n}',
    'tools/a.sh': 'node x.mjs\nX="$(curl -s y)"\n',
    'tools/b.mjs': "spawnSync('ffmpeg', []);",
  }));
  const text = faults.join('\n');
  for (const name of ['left-pad', 'math', 'curl', 'ffmpeg']) assert.match(text, new RegExp(`^${name} `, 'm'));
  assert.equal(faults.length, 4, text);
});

const noReason = (project) => packageRows(project)
  .filter((row) => !/[A-Za-z]{3}/.test(row[4] ?? ''))
  .map((row) => `${row[0]} has no reason`);

test('5 every row says why Blood cannot do it', () => {
  assert.deepEqual(noReason(real), []);
});

test('5 planted: an empty reason and a dash are found', () => {
  const doc = '## Packages and programs\n\n| Name | a | b | c | Why | d |\n|---|---|---|---|---|---|\n'
    + '| one | 1 | run | MIT |  | never |\n| two | 1 | run | MIT | - | never |\n';
  assert.equal(noReason(planted({ 'docs/dependencies.md': doc })).length, 2);
});

// --- 6. no outside packages in our own code ---------------------------------

function packageFaults(project) {
  const faults = project.files
    .filter((f) => /(^|\/)(package\.json|package-lock\.json|pnpm-lock\.yaml|yarn\.lock|requirements\.txt)$/.test(f))
    .map((f) => `${f} is a package file`);
  for (const path of project.files.filter((f) => /^(web|tools)\/.*\.(mjs|js)$/.test(f))) {
    const found = project.read(path).matchAll(
      /(?:^\s*(?:(?:import|export)\b[^'"\n;]*?\bfrom|import)\s*|\bimport\(\s*|\brequire\(\s*|^\}\s*from\s*)['"]([^'"\n]+)['"]/gm);
    for (const [, name] of found) {
      if (!name.startsWith('.') && !name.startsWith('node:')) faults.push(`${path} imports ${name}`);
    }
  }
  return faults;
}

test('6 no npm or pip file, and every import is our own or Node\'s', () => {
  assert.deepEqual(packageFaults(real), []);
});

test('6 planted: a package file and a package import are found', () => {
  const load = 'imp' + 'ort';
  const faults = packageFaults(planted({
    'package.json': '{}',
    'web/a.js': `${load} * as three from 'three';\n${load} './b.js';\n`,
    'tools/a.mjs': `const x = await ${load}('left-pad');\n${load} fs from 'node:fs';\n`,
  }));
  assert.equal(faults.length, 3, faults.join('\n'));
});

function scriptFaults(project) {
  const listed = table(project.read('docs/dependencies.md'), '## Our own JavaScript')
    .map((cells) => cells[0].replace(/`/g, ''));
  const scripts = under(project, /^web\/.*\.js$/);
  return [
    ...scripts.filter((f) => !listed.includes(f))
      .map((f) => `${f} has no row under "Our own JavaScript" in docs/dependencies.md`),
    ...listed.filter((f) => !project.files.includes(f))
      .map((f) => `${f} has a row under "Our own JavaScript" and does not exist`),
  ];
}

test('6 every script of ours has a row, and every row has its script', () => {
  assert.deepEqual(scriptFaults(real), []);
});

test('6 planted: a script with no row, and a row left over', () => {
  const doc = '## Our own JavaScript\n\n| File | Why |\n|---|---|\n| `web/a.js` | why |\n| `web/gone.js` | why |\n';
  const faults = scriptFaults(planted({
    'docs/dependencies.md': doc, 'web/a.js': '', 'web/b.js': '', 'web/a.test.mjs': '',
  }));
  assert.equal(faults.length, 2, faults.join('\n'));
  assert.match(faults.join('\n'), /^web\/b\.js has no row/m);
  assert.match(faults.join('\n'), /^web\/gone\.js has a row/m);
});

// --- 7. the Blood rules for agents ------------------------------------------

function agentFaults(project) {
  const text = project.read('AGENTS.md');
  const pin = project.read('workspace.blood').match(/toolchain:\s*"([\d.]+)"/)?.[1];
  const end = text.indexOf('<!-- END DARK ARMY PACK -->');
  const at = text.search(/^## Blood$/m);
  const restore = 'restore the `## Blood` section below the END marker from `git log -p -- AGENTS.md`';
  if (end < 0 || at < end) return [`AGENTS.md has no ## Blood section below the END marker: ${restore}`];
  if (!pin || !text.slice(at).includes(pin)) return [`the ## Blood section does not name Blood ${pin}`];
  return [];
}

test('7 the working agreement carries the Blood rules with the pinned version', () => {
  assert.deepEqual(agentFaults(real), []);
});

test('7 planted: a section a resync dropped, one inside the block, and an old version', () => {
  const pin = { 'workspace.blood': 'toolchain: "9.9.9"' };
  const end = '<!-- END DARK ARMY PACK -->\n';
  for (const text of [end, `## Blood\n9.9.9\n${end}`, `${end}## Blood\n0.0.1\n`]) {
    assert.equal(agentFaults(planted({ ...pin, 'AGENTS.md': text })).length, 1, text);
  }
  assert.deepEqual(agentFaults(planted({ ...pin, 'AGENTS.md': `${end}## Blood\n9.9.9\n` })), []);
});

// --- 8. recordings and the counting code ------------------------------------

const SENDS = /\bfetch\b|sendBeacon|XMLHttpRequest|WebSocket|EventSource/;

function recordingFaults(project) {
  const faults = [];
  const files = project.files.filter((f) => f.startsWith('replays/'));
  if (files.length === 0) faults.push('there are no recordings');
  for (const path of files) {
    try {
      const text = project.read(path);
      if (!('format' in JSON.parse(text))) throw new Error('no format key');
      if (posix.basename(path) === 'probe.json') {
        readProbes(text);
      } else {
        const r = readRecording(text);
        if (r.expect.at(-1)?.tick !== r.ticks) throw new Error('nothing is expected at the last tick');
      }
    } catch (error) {
      faults.push(`${path}: ${error.message}`);
    }
  }
  if (SENDS.test(project.read('web/analytics.js'))) faults.push('web/analytics.js can send');
  return faults;
}

test('8 the recordings follow the format and the counting code cannot send', () => {
  assert.deepEqual(recordingFaults(real), []);
});

test('8 planted: a recording of no format, one with no last tick, and a sender', () => {
  const faults = recordingFaults(planted({
    'replays/crowd-a.json': '{"seed":"1","ticks":5,"bodies":1}',
    'replays/crowd-b.json': '{"format":1,"seed":"1","ticks":5,"bodies":1,"expect":[]}',
    'web/analytics.js': 'navigator.sendBeacon("/x")',
  }));
  assert.equal(faults.length, 3, faults.join('\n'));
});

// --- R2 to R14 of docs/architecture.md --------------------------------------

const clocks = (project) => lines(project, RULES, (line) => /std\.perf|std\.time|\bClock\b/.test(line) && 'reads a clock');

test('R2 the rules read no clock', () => {
  assert.deepEqual(clocks(real), []);
});

test('R2 planted: the clock the typecheck lets through', () => {
  assert.equal(clocks(planted({ 'src/rules/a.blood': 'let t = std.perf.now_ns()' })).length, 1);
});

// What drawing and app may name from the rules (docs/architecture.md, "Who does
// what"): start, step, view, fingerprint, the constants, and the answer check's
// probe.
const RULES_NAMES = new Set(['start', 'start_heap', 'step', 'Order', 'World', 'fingerprint', 'play',
  'ReplayError', 'probe', 'ARENA', 'UNIT', 'MAX_BODIES', 'TICKS_PER_SECOND', 'EVERY',
  // Bob's arena, and what the recording of a run needs.
  'start_arena', 'Player', 'MOVE_CONTENT', 'hex16', 'clamp_i32',
  // The fight: the arena without enemies, what the view reads, and its numbers.
  'start_quiet', 'Enemy', 'ANT', 'WASP', 'BEETLE', 'WARNING', 'STRIKING', 'enemy_radius', 'SWEEP_REACH',
  'SWEEP_SLOW', 'RISE_AT', 'CONTROL_AT', 'SWEPT', 'FLARED', 'FALL', 'FELL', 'ROSE',
  'DASHED',
  // What the feel and the sound read of a tick, and the measuring arena.
  'Event', 'HIT', 'HURT', 'WARNED', 'start_measure',
  // Finds: what the picture, the sound and the words read of them.
  'start_loot', 'start_worn', 'DROPPED', 'PICKED', 'ECHOED', 'WAKED', 'Lying', 'Worn', 'Wake', 'MOST_LYING',
  'PEBBLE', 'SHELL', 'PEARL', 'find_rank', 'find_name', 'find_line', 'place_name', 'changes_move', 'most_life',
  'sweep_shape', 'in_reach', 'nearest_find', 'start_take',
  // What the thumbs' aim reads: how far a bug is and whether Bob sees it.
  'length', 'sees',
  // The dungeon: its start, what the view reads of it and its events.
  'start_dungeon_loot', 'start_dungeon_worn', 'start_dungeon_from', 'place_for', 'start_dungeon_measure', 'dungeon_number', 'place_print', 'solid',
  'TILES', 'CELL_TILES', 'MOST_NUMBER', 'Lamp', 'BACK', 'DONE',
  // The backpack: what the panel and the lines read, the one change the tick and
  // the panel share, and the scene of tools/check-bag.mjs.
  'rearrange', 'place_in', 'no_room', 'MOST_CARRIED', 'BAG_WEAR', 'BAG_DROP', 'BAG_DROP_WORN', 'FULL', 'GONE',
  'WHETSTONE', 'NICKED_EDGE', 'REED_CORD', 'OLD_HIDE', 'DEEP_BREATH', 'HIGH_WATER', 'start_carried',
  // A recording played back in the picture, for tools/check-dungeon.mjs.
  'Recording', 'read', 'begin', 'orders_at',
  // What he wears: the set of places, the finds the picture draws, and the start
  // of tools/check-gear.mjs.
  'GEAR_WORN', 'gear_place', 'finds_of', 'place_name_in', 'start_dressed', 'SWORD', 'ARMOR', 'GLOVES', 'SHOES',
  'TWIN_CUT', 'LONG_REED', 'BEETLE_BACK', 'EBB_MAIL', 'REED_WRAPS', 'STONE_FISTS', 'WASP_HANDS', 'SPRING_LEG',
  'INK_WAKE',
  // What he wears is felt: the set it begins with, a find's line in a set and the
  // width of Twin Cut's arc.
  'GEAR_FELT', 'find_line_in', 'TWIN_COS',
  // Ten places: the finds the panel words, the places the picture draws or leaves out and
  // the blow that was turned.
  'ACORN_CAP', 'SNAIL_BROW', 'HERON_BROW', 'FLY_STRING', 'RAIN_BEADS', 'STILL_POND', 'ROOT_BELT', 'SNAP_BELT',
  'BREAKWATER', 'GRIT_RING', 'DEW_RING', 'SPARK_RING', 'SPLINTER_RING', 'HELMET', 'NECKLACE', 'BELT', 'RING', 'TURNED',
  // Champions: what the picture, the sound and the count read of them, and the
  // scene of tools/check-champions.mjs.
  'HARD_SHELL', 'QUICK', 'BURSTING', 'Burst', 'BURST', 'CHAMPION_FELL', 'BURST_REACH', 'BURST_AFTER', 'make_champion',
  'start_champions',
  // The panel's pictures and slots: the finds that have new drawings and their
  // number, a find's place in a run, and the third ring that asks which comes off.
  'ECHO_THROAT', 'UNDERTOW', 'FINDS', 'RING_TWO', 'GEAR_TEN', 'place_for', 'place_for_worn', 'BAG_WEAR_RING',
  'BAG_WEAR_RING_TWO',
  // The finds tools/check-bag.mjs asks to carry, with the least they roll.
  'roll_low',
  // What the panel asks place_for_worn about.
  'Loot',
  ]);

const reaches = (project) => lines(project, DRAWING, (line) => {
  for (const [, name] of line.matchAll(/\brules\.(\w+)/g)) {
    if (!RULES_NAMES.has(name)) return `uses rules.${name}`;
  }
  if (/\bworld(\.\w+|\[[^\]]*\])+\s*([-+*/%]?=)(?!=)/.test(line)) return 'writes into the rules\' state';
  if (/\bworld(\.\w+|\[[^\]]*\])*\.(push|pop|clear|insert|remove)\(/.test(line)) return 'changes the rules\' state';
  if (/\bmut (\w+\.)*world\b/.test(line) && !/rules\.step\(|run_tick\(|^\s*(pub )?(priv )?fn /.test(line)) {
    return 'hands the state out to be changed';
  }
  return null;
});

test('R4 drawing reads the rules\' state and changes it only by a tick', () => {
  assert.deepEqual(reaches(real), []);
});

test('R4 planted: a write, a push, a hand-out and a private helper', () => {
  const faults = reaches(planted({
    'src/web/a.blood': 's.world.tick = 0\nworld.bodies.push(b)\nshove(mut s.world)\nrules.separate(w)\nif world.tick == 0 {}',
  }));
  assert.equal(faults.length, 4, faults.join('\n'));
});

// Generic brackets would read as shifts, so they are taken out first.
function withoutGenerics(line) {
  let out = line;
  for (let before = ''; before !== out;) {
    before = out;
    out = out.replace(/\b[A-Za-z_][\w.]*<[\w\s,.;[\]]*>/g, 'T');
  }
  return out;
}

const shifts = (project) => lines(project, BLOOD, (line, raw) => (
  /<<|>>/.test(withoutGenerics(line)) && !raw.includes('// masked u32') && 'a shift not marked as masked 32-bit'));

test('R5 no shift in src/ without the masked 32-bit mark', () => {
  assert.deepEqual(shifts(real), []);
});

test('R5 planted: shifts are found, generics and marked lines are not', () => {
  const faults = shifts(planted({
    'src/web/a.blood': 'let a = b<<2\nlet c = d >> 3\nlet v: Vec<Option<u8>> = []\nlet e = (f << 1) & m // masked u32',
  }));
  assert.equal(faults.length, 2, faults.join('\n'));
});

// Closures written with parameters, and trailing ones after a call. A closure
// with no parameters inside an `if` header is left to review.
function closureTries(project) {
  const faults = [];
  for (const path of under(project, BLOOD)) {
    const text = code(project.read(path));
    const open = /\{\s*(?:mut |move )?\w+(?:\s*:\s*[\w.<>]+)?(?:\s*,\s*\w+(?:\s*:\s*[\w.<>]+)?)*\s*=>|\b\w+(?:<[\w.]+>)?\([^(){}\n]*\)\s+\{/g;
    for (const found of text.matchAll(open)) {
      const before = text.slice(text.lastIndexOf('\n', found.index) + 1, found.index);
      if (/\b(match|catch)\b[^{}]*$/.test(before)) continue;
      if (!found[0].startsWith('{') && /\b(fn|if|while|for|match|else|test|loop|catch|try|provide|struct|impl)\b/.test(before)) continue;
      let depth = 0;
      let i = found.index + found[0].indexOf('{');
      for (; i < text.length; i += 1) {
        if (text[i] === '{') depth += 1;
        if (text[i] === '}' && (depth -= 1) === 0) break;
      }
      const body = text.slice(found.index, i).replace(/\?\?/g, '');
      if (body.includes('?')) faults.push(`${path}:${text.slice(0, found.index).split('\n').length}: ? in a closure`);
    }
  }
  return faults;
}

test('R6 no ? inside a closure', () => {
  assert.deepEqual(closureTries(real), []);
});

test('R6 planted: with a parameter and trailing; ?? and a plain ? are fine', () => {
  const faults = closureTries(planted({
    'src/web/a.blood': 'let a = xs.map { x => parse(x)? }\nretry() {\n  read()?\n}\n'
      + 'fn b() {\n  let c = read()?\n  let d = xs.map { x => x ?? 0 }\n}',
  }));
  assert.equal(faults.length, 2, faults.join('\n'));
});

// A `mut` argument written inside a call that is itself an argument, or a draw
// (`.next()`, which changes its generator) written inside any call's arguments.
function nestedChanges(project) {
  const faults = [];
  for (const path of under(project, BLOOD)) {
    const text = code(project.read(path));
    const calls = [];
    for (let i = 0; i < text.length; i += 1) {
      if (text[i] === '(') calls.push(/[\w>]$/.test(text.slice(0, i)) && !/\b(if|while|match|for)$/.test(text.slice(0, i)));
      else if (text[i] === ')') calls.pop();
      else if (/^mut\s/.test(text.slice(i, i + 4)) && /[(,\s]/.test(text[i - 1] ?? '')
        && calls.filter(Boolean).length >= 2) {
        faults.push(`${path}:${text.slice(0, i).split('\n').length}: a value is changed inside another call's arguments`);
      } else if (text.startsWith('.next()', i) && calls.some(Boolean)) {
        faults.push(`${path}:${text.slice(0, i).split('\n').length}: a draw is taken inside a call's arguments`);
      }
    }
  }
  return faults;
}

test('R7 no value is changed inside another call\'s arguments', () => {
  assert.deepEqual(nestedChanges(real), []);
});

test('R7 planted: a draw inside a call or its record; one kept first is fine', () => {
  const faults = nestedChanges(planted({
    'src/web/a.blood': 'put(mut c, d.next())\nadd(mut c, Piece {\n  shade: d.next(),\n})\n'
      + 'let shade = 0.3 * (d.next() - 0.5)\nput(mut c, shade)',
  }));
  assert.equal(faults.length, 2, faults.join('\n'));
});

test('R7 planted: a nested mut argument; a plain one is fine', () => {
  const faults = nestedChanges(planted({ 'src/web/a.blood': 'f(v, g(mut v))\nrules.step(mut world, orders)' }));
  assert.equal(faults.length, 1, faults.join('\n'));
});

// The loader may call only these, so it cannot drive the rules.
const LOADER_EXPORTS = new Set(['__wasm_call_ctors', 'blood_alloc', 'memory', 'scene_open', 'scene_frame',
  'scene_ask', 'scene_input', 'scene_state', 'sound_bank',
  // Plays a recording in the picture, for tools/check-dungeon.mjs.
  'scene_play',
  // Makes the inked pictures of the finds, a slice at a time.
  'items_open', 'items_make', 'items_close']);
const LOADER = /^web\/.*\.(js|html)$/;

function loaderFaults(project) {
  const faults = [];
  for (const path of under(project, LOADER)) {
    const text = project.read(path);
    for (const [, name] of text.matchAll(/\b(?:game|exports)\.([a-z_]\w*)\b(?!['"])/g)) {
      if (path.endsWith('.js') && !LOADER_EXPORTS.has(name) && /\bgame = instance\.exports\b/.test(text)) {
        faults.push(`${path} reaches game.${name}`);
      }
    }
    if (/Math\.random|getRandomValues/.test(text)) faults.push(`${path} draws random numbers`);
  }
  return faults;
}

test('R10 the loader makes no game decision', () => {
  assert.deepEqual(loaderFaults(real), []);
});

test('R10 planted: a loader that drives the crowd and rolls dice', () => {
  const faults = loaderFaults(planted({
    'web/a.js': 'const game = instance.exports;\ngame.crowd_tick(1, 2, 3);\nMath.random();',
  }));
  assert.equal(faults.length, 2, faults.join('\n'));
});

// Orders are the only way to decide anything in a fight. They come from the
// pointer and keys (input.blood), and from the timing export. Only the scene
// hands them to a tick.
const MAY_ORDER = new Set(['src/web/input.blood', 'src/web/root.blood']);
const MAY_STEP = new Set(['src/web/scene.blood', 'src/web/root.blood']);

const decisions = (project) => lines(project, DRAWING, (line, raw, path) => {
  if (/std\.rand/.test(line)) return 'draws random numbers';
  if (/rules\.Order(\.to\(|\s*\{)/.test(line) && !/->|:\s*rules\.Order/.test(line) && !MAY_ORDER.has(path)) {
    return 'gives the rules an order';
  }
  if (/rules\.step\(/.test(line) && !MAY_STEP.has(path)) return 'steps the rules';
  return null;
});

test('R11 drawing and app makes no game decision', () => {
  assert.deepEqual(decisions(real), []);
});

test('R11 planted: an order and a die outside the two places', () => {
  const faults = decisions(planted({
    'src/web/a.blood': 'rules.Order { x: 1, y: 2 }\nrules.Order.to(1, 2)\nrules.step(mut w, o)\nstd.rand.seeded(1)',
  }));
  assert.equal(faults.length, 4, faults.join('\n'));
});

test('R12 is cases 4 and 5: an added package with no row fails', () => {
  assert.equal(unlisted(changed({ 'vendor/three/LICENSE': 'MIT' })).length, 1);
});

// What each directive of a page's policy may allow. A directive not listed here
// is a fault too: loosening the policy means changing this list and saying why.
const POLICY = {
  'default-src': ["'self'"],
  'script-src': ["'self'", "'wasm-unsafe-eval'"],
  'style-src': ["'self'"],
  'connect-src': ["'self'"],
  'img-src': ["'self'", 'data:'],
  'object-src': ["'none'"],
  'base-uri': ["'none'"],
  'form-action': ["'none'"],
};

function policyFaults(path, text) {
  // A policy inside a comment is no policy.
  const live = text.replace(/<!--[\s\S]*?(-->|$)/g, '');
  const policies = [...live.matchAll(/http-equiv="Content-Security-Policy"\s+content="([^"]*)"/g)];
  if (policies.length === 0 || !policies.every(([, policy]) => /default-src 'self'/.test(policy))) {
    return [`${path} has no content policy`];
  }
  return policies.flatMap(([, policy]) => {
    const parts = policy.split(';').map((part) => part.trim().split(/\s+/)).filter(([name]) => name);
    const named = new Set(parts.map(([name]) => name));
    return [
      ...Object.keys(POLICY).filter((name) => !named.has(name))
        .map((name) => `${path} leaves ${name} out of its content policy`),
      ...parts.flatMap(([name, ...sources]) => sources.filter((source) => !POLICY[name]?.includes(source))
        .map((source) => `${path} loosens its content policy: ${name} ${source}`)),
    ];
  });
}

// Nothing is sent: the page and what it loads ask only for their own files, and
// no address outside this Mac is written in the game or the tools. The one
// exception is nobody's address (set aside for documents, RFC 5737), which
// tools/check-network.mjs asks a check's Chrome for to see it refused.
const REFUSED = { 'tools/check-network.mjs': '192.0.2.1' };
function sendFaults(project) {
  const faults = [];
  for (const path of under(project, /^(web|src|tools)\/.*\.(js|mjs|html|css|blood|sh)$/)) {
    const text = project.read(path);
    if (path !== 'tools/install-blood.sh') {
      for (const [, host] of text.matchAll(/(?:https?|wss?):\/\/([\w.$\-{}]*)/g)) {
        if (host !== '127.0.0.1' && host !== REFUSED[path]) faults.push(`${path} names an address: ${host}`);
      }
    }
    if (path.startsWith('web/')) {
      if (/sendBeacon|XMLHttpRequest|WebSocket|EventSource|RTCPeerConnection/.test(text)) faults.push(`${path} can send`);
      for (const [call] of text.matchAll(/\bfetch\([^)]*\)?/g)) {
        if (!/^fetch\('(?!\/\/)[\w./-]+'\)/.test(call)) faults.push(`${path} fetches something not written out: ${call}`);
      }
    }
    if (path.endsWith('.html')) faults.push(...policyFaults(path, text));
    if (BLOOD.test(path) && /std\.net|std\.sys\.Net/.test(code(text))) faults.push(`${path} opens the network`);
  }
  return faults;
}

test('R13 nothing in the game or the tools sends anything out', () => {
  assert.deepEqual(sendFaults(real), []);
});

test("R13 planted: nobody's address is excused in the network check alone, and no other one there", () => {
  assert.deepEqual(sendFaults(planted({
    'tools/check-network.mjs': "goto('http://192.0.2.1/'); goto('http://192.0.2.2/');",
    'tools/a.mjs': "goto('http://192.0.2.1/');",
  })).sort(), [
    'tools/a.mjs names an address: 192.0.2.1',
    'tools/check-network.mjs names an address: 192.0.2.2',
  ]);
});

test('R13 planted: an address, a socket, a built-up fetch and a page with no policy', () => {
  const faults = sendFaults(planted({
    'tools/a.mjs': "const at = 'https://example.com/x';",
    'web/a.js': "new WebSocket(u);\nfetch(target);\nfetch('game.wasm');",
    'web/a.html': '<html></html>',
  }));
  assert.equal(faults.length, 4, faults.join('\n'));
});

// A whole policy, with some directives replaced (null leaves one out).
const page = (changes = {}) => {
  const policy = Object.entries({ ...Object.fromEntries(Object.entries(POLICY)
    .map(([name, sources]) => [name, sources.join(' ')])), ...changes })
    .filter(([, sources]) => sources !== null).map(([name, sources]) => `${name} ${sources}`).join('; ');
  return `<meta http-equiv="Content-Security-Policy"\n  content="${policy}">`;
};

test('R13 planted: loosened policies, one fault for each source that is not allowed', () => {
  const faults = sendFaults(planted({
    'web/a.html': page({ 'script-src': "'self' data:" }),
    'web/b.html': page({ 'script-src': "'self' blob:" }),
    'web/c.html': page({ 'connect-src': "'self' wss:" }),
    'web/d.html': page({ 'connect-src': "'self' evil.example" }),
    'web/e.html': page({ 'img-src': '*' }),
    'web/f.html': page({ 'worker-src': "'self'" }),
  }));
  assert.equal(faults.length, 6, faults.join('\n'));
  assert.deepEqual(sendFaults(planted({ 'web/a.html': page() })), []);
});

test('R13 planted: each directive left out, and a policy that is only a comment', () => {
  for (const name of Object.keys(POLICY).filter((key) => key !== 'default-src')) {
    const faults = sendFaults(planted({ 'web/a.html': page({ [name]: null }) }));
    assert.deepEqual(faults, [`web/a.html leaves ${name} out of its content policy`]);
  }
  for (const text of [page({ 'default-src': null }), `<!-- ${page()} -->`, `<!-- ${page()}`]) {
    assert.deepEqual(sendFaults(planted({ 'web/a.html': text })), ['web/a.html has no content policy']);
  }
});

// Every mesh and place buffer has its own number: two that share one draw each
// other's data. ANT_MESH_FOE is the one second name, for the ant's mesh.
const SECOND_NAMES = new Map([['ANT_MESH_FOE', 'ANT_MESH']]);

function sharedNumbers(project) {
  const holders = new Map();
  const faults = [];
  for (const path of under(project, DRAWING)) {
    for (const [, name, number] of project.read(path)
      .matchAll(/\bconst (\w+_(?:MESH|PLACES|FOES|MESH_FOE))\s*:\s*u32\s*=\s*(\d+)/g)) {
      const other = holders.get(number);
      if (other === undefined) holders.set(number, name);
      else if (SECOND_NAMES.get(name) !== other && SECOND_NAMES.get(other) !== name) {
        faults.push(`${other} and ${name} are both buffer ${number}`);
      }
    }
  }
  return faults;
}

test('look: no buffer number is used twice', () => {
  assert.deepEqual(sharedNumbers(real), []);
});

test('look planted: a clash between two files is found, and the ant\'s second name is not one', () => {
  const faults = sharedNumbers(planted({
    'src/web/a.blood': 'priv const ANT_MESH: u32 = 1\nconst REED_ARC_MESH: u32 = 56',
    'src/web/b.blood': 'priv const ANT_MESH_FOE: u32 = 1\nconst WALL_MESH: u32 = 56',
  }));
  assert.deepEqual(faults, ['REED_ARC_MESH and WALL_MESH are both buffer 56']);
});

// Colours live in src/web/palette.blood; no shader writes one of its own: a
// colour a shader draws is amounts of light or a value handed over from the
// palette. Bob's own files carry their colours.
const colours = (project) => under(project, DRAWING)
  .filter((path) => path !== 'src/web/palette.blood' && !/^src\/web\/bob(\/|\.blood)/.test(path))
  .flatMap((path) => project.read(path).split('\n').flatMap((line, i) => {
    const at = `${path}:${i + 1}`;
    if (/#[0-9a-fA-F]{6}\b/.test(line) && !/r#"/.test(line)) return [`${at}: a colour written here`];
    if (/\bconst (INK|PAPER|GLOW_WHITE)\b/.test(line)) return [`${at}: a palette colour set here`];
    if (/\b(out_light|o)\s*=/.test(line)) {
      for (const [, r, g, b] of line.matchAll(/vec[34]\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)/g)) {
        if (r !== g || g !== b) return [`${at}: a shader writes a colour`];
      }
    }
    return [];
  }));

test('R14 the picture\'s colours are set only in the palette', () => {
  assert.deepEqual(colours(real), []);
});

test('R14 planted: a shader that writes red and a second ink', () => {
  const faults = colours(planted({
    'src/web/a.blood': 'o = vec4(1.0, 0.0, 0.0, 1.0);\npub const INK: f32 = 0.1\no = vec4(4.0, 4.0, 4.0, 1.0);',
  }));
  assert.equal(faults.length, 2, faults.join('\n'));
});

// docs/look.md, "How the look is checked": the order of brightness and the
// contrast relations, worked out from the palette, and every palette value a
// grey (one number for red, green and blue), but for the three ranks of finds
// and the levels' sets. A rank is never green, which is Bob's, is clear against
// paper and ink, and apart from the others. A level's colours lie within 30
// degrees of its main one and are never green. Bob's own colours are in
// bob.blood.
const LEVEL_HUES = { CELLARS: 38, ROOTS: 206, COMB: 6 };
const LEVEL_NAMES = ['FLOOR', 'FLOOR_2', 'TOP', 'SIDE', 'INK', 'FOG', 'SUN', 'SKY', 'LAMP', 'PROP', 'PALE', 'GLOW'];
const LEVEL_VALUE = new RegExp(`^(${Object.keys(LEVEL_HUES).join('|')})_(${LEVEL_NAMES.join('|')})$`);
const apart = (a, b) => Math.min(Math.abs(a - b), 360 - Math.abs(a - b));
const RANKS = ['PEBBLE_COLOUR', 'SHELL_COLOUR', 'PEARL_COLOUR'];
const MATTER_VALUE = /^(MATTER_\w+|ITEM_INK)$/;

// The hue of a colour in degrees; a grey has none.
function hueOf([r, g, b]) {
  const top = Math.max(r, g, b);
  const span = top - Math.min(r, g, b);
  if (span === 0) return null;
  const part = top === r ? ((g - b) / span) % 6 : top === g ? (b - r) / span + 2 : (r - g) / span + 4;
  return (part * 60 + 360) % 360;
}

function paletteFaults(project) {
  const text = project.read('src/web/palette.blood');
  const faults = [];
  const values = {};
  const ranks = {};
  const levels = {};
  const matter = {};
  for (const [, name, type, value] of text.matchAll(/^pub const (\w+): ([^=]+?)\s*=\s*(.+)$/gm)) {
    const three = value.startsWith('[') ? value.slice(1, -1).split(',').map(Number) : [];
    if (RANKS.includes(name) && type === '[f32; 3]' && three.length === 3 && three.every(Number.isFinite)) {
      ranks[name] = three;
    } else if (LEVEL_VALUE.test(name) && type === '[f32; 3]' && three.length === 3 && three.every(Number.isFinite)) {
      levels[name] = three;
    } else if (MATTER_VALUE.test(name) && type === '[f32; 3]' && three.length === 3 && three.every(Number.isFinite)) {
      matter[name] = three;
    } else if (type === 'f32' && Number.isFinite(Number(value))) values[name] = Number(value);
    else faults.push(`${name} is not one number, so it may not be a grey`);
  }
  const { INK, PAPER, GLOW_WHITE } = values;
  if ([INK, PAPER, GLOW_WHITE].includes(undefined)) return [...faults, 'INK, PAPER or GLOW_WHITE is missing'];
  // The picture's values reach the screen as they are, so they are sRGB.
  const light = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  if ((light(PAPER) + 0.05) / (light(INK) + 0.05) < 8) faults.push('paper against ink is under 8 to 1');
  if (!(INK < PAPER && PAPER < GLOW_WHITE)) faults.push('the order of brightness is not ink, paper, white');
  const luminance = ([r, g, b]) => 0.2126 * light(r) + 0.7152 * light(g) + 0.0722 * light(b);
  const contrast = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  // What the finds are made of, and their ink and light: any quiet colour, never
  // green. Near greys have no hue worth holding to.
  for (const [name, value] of Object.entries(matter)) {
    const hue = hueOf(value);
    if (Math.max(...value) - Math.min(...value) >= 0.08 && hue > 60 && hue < 190) faults.push(`${name} is green`);
  }
  const hues = [];
  for (const name of RANKS) {
    if (!ranks[name]) {
      faults.push(`${name} is missing`);
      continue;
    }
    const hue = hueOf(ranks[name]);
    if (hue === null) faults.push(`${name} has no hue`);
    else {
      if (hue > 60 && hue < 190) faults.push(`${name} is green`);
      if (hues.some((other) => Math.min(Math.abs(hue - other), 360 - Math.abs(hue - other)) < 45)) {
        faults.push(`${name} is too near another rank`);
      }
      hues.push(hue);
    }
    const at = luminance(ranks[name]);
    if (contrast(at, light(PAPER)) < 3) faults.push(`${name} against paper is under 3 to 1`);
    if (contrast(at, light(INK)) < 3) faults.push(`${name} against ink is under 3 to 1`);
  }
  for (const [level, main] of Object.entries(LEVEL_HUES)) {
    // A palette with none of a level's values is an older one, or a planted one.
    if (!LEVEL_NAMES.some((part) => levels[`${level}_${part}`])) continue;
    const of = (part) => levels[`${level}_${part}`];
    for (const part of LEVEL_NAMES) {
      const value = of(part);
      if (!value) {
        faults.push(`${level}_${part} is missing`);
        continue;
      }
      // Near greys have no hue worth holding to.
      if (Math.max(...value) - Math.min(...value) < 0.08) continue;
      const hue = hueOf(value);
      if (hue > 60 && hue < 190) faults.push(`${level}_${part} is green`);
      else if (apart(hue, main) > 30) faults.push(`${level}_${part} is not of its level's colour`);
    }
    if (LEVEL_NAMES.some((part) => !of(part))) continue;
    const at = (part) => luminance(of(part));
    if (contrast(at('FLOOR'), at('INK')) < 8) faults.push(`${level}_FLOOR against ${level}_INK is under 8 to 1`);
    if (!(at('SIDE') < at('TOP'))) faults.push(`${level}_SIDE is not darker than ${level}_TOP`);
    if (at('TOP') > at('FLOOR')) faults.push(`${level}_TOP is lighter than ${level}_FLOOR`);
  }
  return faults;
}

test('look: the palette is grey but for three ranks and the levels, in order, and paper stands out from ink', () => {
  assert.deepEqual(paletteFaults(real), []);
  for (const level of Object.keys(LEVEL_HUES)) {
    for (const part of LEVEL_NAMES) {
      assert.match(real.read('src/web/palette.blood'), new RegExp(`^pub const ${level}_${part}:`, 'm'));
    }
  }
});

test('look planted: a colour, a pale ink and white below paper', () => {
  const ranks = 'pub const PEBBLE_COLOUR: [f32; 3] = [0.357, 0.471, 0.588]\n'
    + 'pub const SHELL_COLOUR: [f32; 3] = [0.722, 0.376, 0.039]\n'
    + 'pub const PEARL_COLOUR: [f32; 3] = [0.541, 0.31, 0.847]\n';
  const greys = 'pub const INK: f32 = 0.6\npub const PAPER: f32 = 0.88\npub const GLOW_WHITE: f32 = 0.7\n';
  const faults = paletteFaults(planted({ 'src/web/palette.blood': greys + ranks
    + 'pub const GREEN: [f32; 3] = [0.0, 1.0, 0.0]\n' }));
  assert.ok(faults.includes('GREEN is not one number, so it may not be a grey'), faults.join('\n'));
  const green = paletteFaults(planted({
    'src/web/palette.blood': 'pub const INK: f32 = 0.035\npub const PAPER: f32 = 0.88\npub const GLOW_WHITE: f32 = 1.0\n'
      + ranks.replace('[0.357, 0.471, 0.588]', '[0.1, 0.5, 0.1]'),
  }));
  assert.deepEqual(green, ['PEBBLE_COLOUR is green']);
});

test('look planted: a green matter of a find', () => {
  const base = real.read('src/web/palette.blood');
  assert.match(base, /^pub const MATTER_STRAW: \[f32; 3\]/m);
  assert.match(base, /^pub const ITEM_INK: \[f32; 3\]/m);
  const green = base.replace(/^(pub const MATTER_STRAW: \[f32; 3\] = ).*$/m, '$1[0.3, 0.6, 0.2]');
  assert.deepEqual(paletteFaults(planted({ 'src/web/palette.blood': green })), ['MATTER_STRAW is green']);
});

test('look planted: a green level, a colour of another level, a pale ink and walls out of order', () => {
  const base = real.read('src/web/palette.blood');
  const faults = (name, value) => paletteFaults(planted({
    'src/web/palette.blood': base.replace(new RegExp(`^(pub const ${name}: \\[f32; 3\\] = ).*$`, 'm'), `$1${value}`),
  }));
  assert.deepEqual(faults('ROOTS_PROP', '[0.2, 0.6, 0.2]'), ['ROOTS_PROP is green']);
  assert.deepEqual(faults('ROOTS_PROP', '[0.6, 0.2, 0.2]'), ['ROOTS_PROP is not of its level\'s colour']);
  assert.deepEqual(faults('CELLARS_INK', '[0.6, 0.55, 0.5]'), ['CELLARS_FLOOR against CELLARS_INK is under 8 to 1']);
  assert.deepEqual(faults('COMB_SIDE', '[0.95, 0.6, 0.55]'), ['COMB_SIDE is not darker than COMB_TOP']);
  assert.ok(faults('COMB_TOP', '[1.0, 0.99, 0.98]').includes('COMB_TOP is lighter than COMB_FLOOR'));
});

// --- the read-out's places ---------------------------------------------------

// A tool that reads past the enemies meets the worn finds: how many places there
// are comes first, so none may take them for three.
const READS_PAST = /43 \+ 5 \* (?:count|a\[42\]) \+ 12|43 \+ 5 \* a\[42\];/;
const READS_PLACES = /a\[(?:at|places)\]\)|a\[tail \+ 12\]/;

function readOutFaults(project) {
  return under(project, /^tools\/.*\.mjs$/)
    .filter((path) => READS_PAST.test(project.read(path)) && !READS_PLACES.test(project.read(path)))
    .map((path) => `${path} reads the worn finds without reading how many places there are`);
}

test('every tool that reads past the enemies reads how many places there are', () => {
  assert.ok(under(real, /^tools\/.*\.mjs$/).filter((path) => READS_PAST.test(real.read(path))).length >= 5);
  assert.deepEqual(readOutFaults(real), []);
});

test('a tool that takes the worn finds for three is found', () => {
  const old = 'let at = 43 + 5 * count + 12;\nconst worn = a.slice(at, at + 3);\n';
  assert.match(readOutFaults(planted({ 'tools/x.mjs': old })).join(), /tools\/x\.mjs reads the worn finds/);
});
