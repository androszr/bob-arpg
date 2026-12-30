// tools/blood-look.test.mjs: the look for new Blood chooses the right version,
// docs/blood-use.md names what the game uses, and two things Blood 0.0.26
// changed without an error stay checked. No network: nothing here calls gh.
// As in skeleton.test.mjs, each check is also run against a planted fault.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { choose, clean, notes, openFaults, report } from './blood-look.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const read = (path) => readFileSync(ROOT + path, 'utf8');
const files = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'],
  { cwd: ROOT, encoding: 'utf8' }).split('\0').filter((path) => path && existsSync(ROOT + path));

// --- the choosing -----------------------------------------------------------

const HOUR = 3_600_000;
const NOW = Date.parse('2027-01-10T12:00:00Z');
const release = (version, hours, more = {}) => ({
  tag_name: `v${version}`, published_at: new Date(NOW - hours * HOUR).toISOString(), ...more,
});

test('choose: an older and an equal version are nothing newer', () => {
  const got = choose([release('0.0.8', 900), release('0.0.9', 800)], '0.0.9', NOW);
  assert.equal(got.newest.version, '0.0.9');
  assert.equal(got.oldEnough.version, '0.0.9');
  assert.deepEqual(got.newer, []);
});

test('choose: a newer one too young is named, and when it is old enough', () => {
  const got = choose([release('0.0.9', 800), release('0.0.10', 3)], '0.0.9', NOW);
  assert.equal(got.newest.version, '0.0.10');
  assert.equal(got.oldEnough.version, '0.0.9');
  assert.deepEqual(got.newer.map((r) => r.version), ['0.0.10']);
  assert.equal(got.newest.ready, NOW + 45 * HOUR);
});

test('choose: a newer one 48 hours old to the second is old enough', () => {
  const got = choose([release('0.0.10', 48), release('0.0.9', 800)], '0.0.9', NOW);
  assert.equal(got.oldEnough.version, '0.0.10');
});

test('choose: versions compare as numbers, drafts and early ones are left out', () => {
  const got = choose([
    release('0.0.9', 200), release('0.0.10', 100),
    release('0.0.11', 90, { draft: true }), release('0.0.12', 90, { prerelease: true }),
  ], '0.0.8', NOW);
  assert.equal(got.newest.version, '0.0.10');
  assert.deepEqual(got.newer.map((r) => r.version), ['0.0.9', '0.0.10']);
});

test('choose: a release published after the time of the look is not there yet', () => {
  const got = choose([release('0.0.9', 100), release('0.0.10', -1)], '0.0.9', NOW);
  assert.equal(got.newest.version, '0.0.9');
});

test('choose: an empty list and damaged entries', () => {
  assert.equal(choose([], '0.0.9', NOW).newest, null);
  const got = choose([null, {}, { tag_name: 'nightly', published_at: 'x' },
    { tag_name: 'v0.0.10', published_at: 'yesterday' }, release('0.0.9', 100)], '0.0.9', NOW);
  assert.equal(got.newest.version, '0.0.9');
  assert.equal(got.damaged, 4);
});

test('the notes are headings and list items, cut to 40 lines, with nothing from a code block', () => {
  const body = ['# Title', 'prose', '```sh', '- rm -rf /', '```', '- one', '  * two', '1. three'].join('\r\n');
  assert.deepEqual(notes(body), ['# Title', '- one', '  * two', '1. three']);
  const long = notes(Array.from({ length: 90 }, (_, i) => `- item ${i}`).join('\n'));
  assert.equal(long.length, 41);
  assert.match(long.at(-1), /cut/);
  assert.deepEqual(notes(null), []);
});

test('control characters are removed from what is printed', () => {
  assert.equal(clean('a\u001b[31mb\u0007c\u202ed\u200be\tf\nrm'), 'a[31mbcde frm');
  const text = report({
    pin: '0.0.9',
    at: NOW,
    chosen: choose([release('0.0.10', 3, { body: '- red \u001b[31m' })], '0.0.9', NOW),
  });
  assert.doesNotMatch(text.replaceAll('\n', ''), /\p{Cc}/u);
  assert.match(text, /from outside/);
  assert.match(text, /0\.0\.10/);
});

test('with entries that could not be read, nothing newer is not a clean answer', () => {
  const chosen = choose([release('0.0.9', 100), { tag_name: 'v0.1\u001b', published_at: 'x' }, {}], '0.0.9', NOW);
  const text = report({ pin: '0.0.9', at: NOW, chosen });
  assert.match(text, /Can be taken now: nothing among the entries that could be read/);
  assert.match(text, /Newer than ours: nothing among the entries that could be read/);
  assert.match(text, /2 release entries could not be read: v0\.1, \(no tag\)/);
});

test('the fault titles are headed as text from outside, and no open fault is said', () => {
  const chosen = choose([release('0.0.9', 100)], '0.0.9', NOW);
  assert.match(report({ pin: '0.0.9', at: NOW, chosen, faults: ['  12 open: x'] }), /text from outside\):\n  12 open: x/);
  assert.match(report({ pin: '0.0.9', at: NOW, chosen, faults: [] }), /text from outside\):\n  none listed/);
});

// A numbered row that ends otherwise would never be asked about again.
const unmarked = (page) => table(page, '## Faults met')
  .filter((row) => /^#?\d+$/.test(row[0]) && !/^(open|closed)\b/.test(row.at(-1)))
  .map((row) => `${row[0]}: ${row.at(-1)}`);

test('every numbered fault on the page is marked open or closed', () => {
  const page = read('docs/blood-use.md');
  assert.ok(table(page, '## Faults met').some((row) => /^\d+$/.test(row[0])));
  assert.deepEqual(unmarked(page), []);
  const planted = '## Faults met\n\n| Number | At the last look |\n|---|---|\n| 1 | Open |\n| 2 | still open |\n'
    + '| 3 | open |\n| 4 | closed |\n| - | not checked |\n';
  assert.deepEqual(unmarked(planted), ['1: Open', '2: still open']);
});

test('the report says so when nothing newer is out', () => {
  const text = report({ pin: '0.0.9', at: NOW, chosen: choose([release('0.0.9', 100)], '0.0.9', NOW) });
  assert.match(text, /Newer than ours: nothing/);
});

test('the open faults are read from the page\'s table', () => {
  const page = '## Faults met\n\n| Number | a | b | At the last look |\n|---|---|---|---|\n'
    + '| 4424 | x | y | open |\n| 12 | x | y | closed |\n| - | x | y | open |\n| #917 | x | y | open, 2027 |\n';
  assert.deepEqual(openFaults(page), ['4424', '917']);
  assert.ok(openFaults(read('docs/blood-use.md')).includes('4424'));
});

test('without gh the look says so in one line and exits 2', () => {
  const run = spawnSync(process.execPath, [join(ROOT, 'tools/blood-look.mjs')],
    { env: { PATH: '/nonexistent' }, encoding: 'utf8' });
  assert.equal(run.status, 2);
  assert.equal(`${run.stdout}${run.stderr}`.trim().split('\n').length, 1);
  assert.match(run.stderr, /could not be made/);
});

// --- the page against the code ----------------------------------------------

// Blood source with comments and string contents blanked, line numbers kept.
function code(text) {
  return text.replace(/r#"[\s\S]*?"#|r"[^"]*"|"""[\s\S]*?"""|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])+'|\/\/[^\n]*/g,
    (found) => (found.startsWith('//') ? '' : `""${'\n'.repeat(found.split('\n').length - 1)}`));
}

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

function unnamed(page, sources) {
  const listed = new Set(table(page, '## What we use')
    .flatMap((row) => [...row[0].matchAll(/\bstd\.(\w+)/g)].map((m) => m[1])));
  const used = new Set(sources.flatMap((text) => [...code(text).matchAll(/\bstd\.(\w+)/g)].map((m) => m[1])));
  return [...used].filter((name) => !listed.has(name)).sort().map((name) => `std.${name}`);
}

const sources = () => files
  .filter((f) => /^(src|tools\/replay)\/.*\.blood$/.test(f) && !/_tests\.blood$/.test(f))
  .map(read);

test('the page names every part of std the game uses', () => {
  assert.deepEqual(unnamed(read('docs/blood-use.md'), sources()), []);
});

test('planted: a part the page does not list is found, one in a comment is not', () => {
  const page = '## What we use\n\n| Part | Where | Gave |\n|---|---|---|\n| `std.f32` | a | b |\n';
  assert.deepEqual(unnamed(page, ['let a = std.f32.PI\nlet b = std.simd.x\n// std.tasks\nlet c = "std.hot"\n']),
    ['std.simd']);
});

test('the page lists five or more parts not used yet, each with its measure', () => {
  const rows = table(read('docs/blood-use.md'), '## What we could use next');
  assert.ok(rows.length >= 5, `${rows.length} rows`);
  for (const row of rows) assert.ok(row.length === 4 && row.every((cell) => cell.length > 3), row.join(' | '));
});

// --- 0.0.26: the changed pattern --------------------------------------------
// In a struct or variant pattern a bare name now binds a new local, even when a
// constant or a variant without fields has that name.

// Where the bracket opened at `i` closes, or the end.
function closing(text, i) {
  let depth = 0;
  for (let j = i; j < text.length; j += 1) {
    if ('({['.includes(text[j])) depth += 1;
    else if (')}]'.includes(text[j]) && (depth -= 1) === 0) return j;
  }
  return text.length;
}

// The parts of `text` between the commas outside any bracket.
function parts(text) {
  const out = [''];
  let depth = 0;
  for (const c of text) {
    if ('({['.includes(c)) depth += 1;
    if (')}]'.includes(c)) depth -= 1;
    if (c === ',' && depth === 0) out.push('');
    else out[out.length - 1] += c;
  }
  return out.map((part) => part.trim()).filter(Boolean);
}

// Constants and variants without fields, by name.
function fixedNames(texts) {
  const names = new Set(['None']);
  for (const text of texts) {
    for (const [, name] of text.matchAll(/\bconst\s+(\w+)/g)) names.add(name);
    for (const found of text.matchAll(/\benum\s+\w+[^{}]*\{/g)) {
      const open = found.index + found[0].length - 1;
      for (const variant of parts(text.slice(open + 1, closing(text, open)))) {
        const unit = /^(?:@\w+(?:\([^)]*\))?\s*)*(\w+)\s*(=[^,]*)?$/.exec(variant);
        if (unit) names.add(unit[1]);
      }
    }
  }
  return names;
}

// The stretches of source that are patterns, as [start, end].
function patterns(text) {
  const spans = [];

  // `match`, `catch` and `quote` arms: back from each `=>` to where it starts.
  for (const arrow of text.matchAll(/=>/g)) {
    let depth = 0;
    let i = arrow.index - 1;
    for (; i >= 0; i -= 1) {
      const c = text[i];
      if (')}]'.includes(c)) depth += 1;
      else if ('({['.includes(c)) {
        if (depth === 0) break;
        depth -= 1;
      } else if (depth === 0 && (c === ',' || c === ';')) break;
      else if (depth === 0 && c === '\n' && !/^\s*(\||if\b)/.test(text.slice(i + 1))
        && !/\|\s*$/.test(text.slice(0, i))) break;
    }
    const arm = text.slice(i + 1, arrow.index);
    const guard = /\sif\s/.exec(arm);
    spans.push([i + 1, guard ? i + 1 + guard.index : arrow.index]);
  }

  // `let`: up to the `=`.
  for (const found of text.matchAll(/\blet\s+/g)) {
    let i = found.index + found[0].length;
    const start = i;
    while (i < text.length && text[i] !== '=' && text[i] !== '\n') {
      i = '({['.includes(text[i]) ? closing(text, i) + 1 : i + 1;
    }
    spans.push([start, i]);
  }

  // `is`: a path and its brackets. In an `if` or `while` header the last braces
  // are the body, unless something follows that shows the header goes on.
  for (const found of text.matchAll(/\bis\s+/g)) {
    const start = found.index + found[0].length;
    let end = start;
    for (;;) {
      const next = /^\s*(?:\|\s*)?(\.?[A-Za-z_]\w*(?:\.\w+)*)?/.exec(text.slice(end));
      end += next[0].length;
      const open = end + /^\s*/.exec(text.slice(end))[0].length;
      if (text[open] !== '{' && text[open] !== '(') break;
      const close = closing(text, open);
      const before = text.slice(text.lastIndexOf('\n', found.index) + 1, found.index);
      if (text[open] === '{' && /\b(if|while)\b[^{}]*$/.test(before)
        && !/^\s*(\{|&&|\|\||\||\)|if\b)/.test(text.slice(close + 1))) break;
      end = close + 1;
      if (!/^\s*\|/.test(text.slice(end))) break;
    }
    spans.push([start, end]);
  }
  return spans;
}

function patternFaults(sourcesByPath) {
  const blanked = Object.entries(sourcesByPath).map(([path, text]) => [path, code(text)]);
  const names = fixedNames(blanked.map(([, text]) => text));
  const faults = new Set();
  for (const [path, text] of blanked) {
    for (const [start, end] of patterns(text)) {
      for (let i = start; i < end; i += 1) {
        if (text[i] !== '{') continue;
        const head = /([A-Za-z_]\w*|>)\s*$/.exec(text.slice(start, i))?.[1];
        if (!head || head === 'else') continue;
        for (const field of parts(text.slice(i + 1, closing(text, i)))) {
          const name = /^(?:(?:mut|move|ref)\s+)?(\w+)$/.exec(field)?.[1];
          if (name && names.has(name)) {
            faults.add(`${path}:${text.slice(0, i).split('\n').length}: bare ${name} in a pattern binds a new local; `
              + `write ${name}: ${name}`);
          }
        }
      }
    }
  }
  return [...faults];
}

test('no struct or variant pattern holds a constant\'s bare name', () => {
  const blood = Object.fromEntries(files.filter((f) => f.endsWith('.blood')).map((f) => [f, read(f)]));
  assert.ok(Object.keys(blood).length > 50);
  assert.deepEqual(patternFaults(blood), []);
});

test('planted pattern: a bare constant and a bare variant are found in each place', () => {
  const head = 'const FIVE: i32 = 5\nenum Way { Up, Down, To { x: i32 } }\n';
  for (const bad of [
    'match s {\n  S { FIVE } => 1,\n  _ => 2,\n}',
    'match s { S { a, FIVE } if a > 0 => 1, _ => 2 }',
    'match s {\n  .To { x: T { Up } }\n  | .Other => 1,\n}',
    'if s is S { FIVE } { go() }',
    'let a = s is .To { FIVE }',
    'let S { FIVE } = s',
    'read() catch {\n  .Bad { Down } => 0,\n}',
  ]) assert.equal(patternFaults({ 'a.blood': head + bad }).length, 1, bad);
});

test('planted pattern: the written-out form, bodies, fails, literals, comments and strings pass', () => {
  const head = 'const FIVE: i32 = 5\nconst BODY: i32 = 6\n';
  for (const good of [
    'match s { S { FIVE: FIVE } => 1, _ => 2 }',
    'if x is .None { BODY } else { BODY }',
    'let v = if a { BODY } else { BODY }',
    'fn f() -> u8 fails { FIVE } {\n  0\n}',
    'let s = S { FIVE }\nmatch k { 1 => S { FIVE }, _ => T { FIVE } }',
    '// match s { S { FIVE } => 1 }\nlet t = "S { FIVE } => 1"',
    'match s { S { other } => other }',
  ]) assert.deepEqual(patternFaults({ 'a.blood': head + good }), [], good);
});

// --- 0.0.26: no silent fetch ------------------------------------------------
// With a lock file that names a package not in the cache, `check` downloads it
// unless BLOOD_OFFLINE is set. tools/env.sh sets it.

const PIN = /toolchain:\s*"([\d.]+)"/.exec(read('workspace.blood'))[1];

const packagesIn = (cache) => (existsSync(cache)
  ? readdirSync(cache, { recursive: true }).filter((path) => path.endsWith('package.blood'))
  : []);

// A scratch project with a made-up package from a folder on this Mac, locked and
// then missing from the cache. `envText` stands in for tools/env.sh. Returns what
// `check` and `build` did wrong.
function fetchFaults(envText, caller) {
  mkdirSync(join(ROOT, 'build'), { recursive: true });
  const scratch = mkdtempSync(join(ROOT, 'build/blood-look-fetch-'));
  try {
    // Blood refuses a cache inside the checkout, so the project is a checkout of
    // its own, beside the package and the cache.
    const project = join(scratch, 'project');
    const write = (path, text) => {
      mkdirSync(join(scratch, path, '..'), { recursive: true });
      writeFileSync(join(scratch, path), text);
    };
    write('dep/package.blood', 'Package {\n    name: "made_up"\n    src: "."\n    caps: []\n}\n');
    write('dep/lib.blood', 'namespace made_up\n\npub fn one() -> i32 {\n    1\n}\n');
    // A git hook sets GIT_DIR and GIT_INDEX_FILE, which would aim these calls
    // at the real project.
    const plain = Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith('GIT_')));
    const git = (...args) => execFileSync('git', ['-c', 'user.name=a', '-c', 'user.email=a@example.com',
      '-c', 'commit.gpgsign=false', ...args], { cwd: join(scratch, 'dep'), env: plain, encoding: 'utf8' });
    git('init', '-q');
    git('add', '.');
    git('commit', '-q', '-m', 'made up');
    const rev = git('rev-parse', 'HEAD').trim();

    write('project/tools/env.sh', envText);
    write('project/workspace.blood', `Workspace {\n    members: ["app"]\n    toolchain: "${PIN}"\n}\n`);
    write('project/app/package.blood', 'Package {\n    name: "app"\n    src: "."\n    entry: "app.main"\n    caps: []\n'
      + `    deps: [Dep { name: "made_up", source: .Git { url: "file://${join(scratch, 'dep')}", rev: "${rev}" }, `
      + 'caps: [] }]\n}\n');
    write('project/app/main.blood', 'namespace app\n\npub fn main() {\n    let _n = made_up.one()\n}\n');

    execFileSync('git', ['init', '-q'], { cwd: project, env: plain });
    const cache = join(scratch, 'cache');
    const run = (script) => {
      const env = { ...plain, BLOOD_PKG_CACHE: cache, BLOOD_PKG_ALLOW_LOCAL: '1', ...caller };
      if (!('BLOOD_OFFLINE' in caller)) delete env.BLOOD_OFFLINE;
      return spawnSync('bash', ['-c', `source tools/env.sh && ${script}`], { cwd: project, env, encoding: 'utf8' });
    };
    const locked = run('BLOOD_OFFLINE=0 "$BLOOD" pkg lock');
    assert.equal(locked.status, 0, `the scratch project could not be locked:\n${locked.stdout}${locked.stderr}`);
    assert.ok(existsSync(join(project, 'package.lock')));

    const commands = [['check', '"$BLOOD" check'], ['build', '"$BLOOD" build app.main -o out']];
    // The control: with the package in the cache both pass, so a failure below
    // is the missing package and nothing else.
    assert.ok(packagesIn(cache).length > 0, 'the lock left no package in the cache');
    for (const [name, script] of commands) {
      const got = run(script);
      assert.equal(got.status, 0, `${name} fails with the package present:\n${got.stdout}${got.stderr}`);
    }

    const faults = [];
    for (const [name, script] of commands) {
      rmSync(cache, { recursive: true, force: true });
      const got = run(script);
      if (got.status === 0) faults.push(`${name} passed with a package missing`);
      if (packagesIn(cache).length > 0) faults.push(`${name} downloaded a package`);
    }
    return faults;
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

test('no silent fetch: check and build stop when a package is missing', () => {
  assert.deepEqual(fetchFaults(read('tools/env.sh'), {}), []);
});

test('no silent fetch: a caller\'s BLOOD_OFFLINE=0 does not open it', () => {
  assert.deepEqual(fetchFaults(read('tools/env.sh'), { BLOOD_OFFLINE: '0' }), []);
});

test('planted fetch: without the line in env.sh, check downloads the package', () => {
  const without = read('tools/env.sh').replace(/^export BLOOD_OFFLINE=1\n/m, '');
  assert.notEqual(without, read('tools/env.sh'));
  assert.deepEqual(fetchFaults(without, {}), ['check passed with a package missing', 'check downloaded a package',
    'build passed with a package missing', 'build downloaded a package']);
});

const outsidePackages = (paths, readFile) => [
  ...paths.filter((path) => /(^|\/)package\.lock$/.test(path)).map((path) => `${path} is a lock file`),
  ...paths.filter((path) => /(^|\/)package\.blood$/.test(path))
    .filter((path) => /\bDep\s*\{[^{}]*\bsource\s*:/.test(code(readFile(path))))
    .map((path) => `${path} names a package from outside`),
];

test('no outside package: no lock file and no dependency with a source', () => {
  assert.deepEqual(outsidePackages(files, read), []);
  const planted = { 'a/package.blood': 'deps: [Dep { name: "x", source: .Blood }]', 'package.lock': '' };
  assert.equal(outsidePackages(Object.keys(planted), (path) => planted[path]).length, 2);
});

// --- Blood only through tools/env.sh ----------------------------------------

const DIRECT = /\b(spawn|spawnSync|exec|execSync|execFile|execFileSync)\(\s*['"`][^'"`]*\bblood\b(?!-)|\.blood\/(toolchains|bin)/;

test('the look and this test run Blood only through tools/env.sh', () => {
  for (const path of ['tools/blood-look.mjs', 'tools/blood-look.test.mjs']) {
    assert.doesNotMatch(read(path).replace(/^const DIRECT = .*$/m, ''), DIRECT, path);
  }
  assert.match(`execFileSync(${"'"}blood', ['check'])`, DIRECT);
  assert.match(`spawn(${"'"}/opt/x/.blood/${'bin'}/blood')`, DIRECT);
});
