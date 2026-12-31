// tools/public.test.mjs: the public copy holds what a player needs and nothing
// private, and the publishing workflow keeps its safety rules. As in
// skeleton.test.mjs, each check also runs against a planted fault.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { gameAddresses, HEADERS, LEFT_OUT, lay, live, PUBLIC } from './public.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const read = (path) => readFileSync(join(ROOT, path), 'utf8');

const WORKFLOW = '.github/workflows/deploy.yml';

// A project folder with a built game in build/web/, removed after the test.
function project(t, changes = {}) {
  const root = mkdtempSync(join(tmpdir(), 'public-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, 'build', 'web'), { recursive: true });
  const files = Object.fromEntries([...PUBLIC, ...LEFT_OUT].map((name) => [name, `the file ${name}\n`]));
  for (const [name, content] of Object.entries({ ...files, ...changes })) {
    if (content !== null) writeFileSync(join(root, 'build', 'web', name), content);
  }
  return root;
}

// --- the layout ---------------------------------------------------------------

test('layout: the public files, the config and no totals page', (t) => {
  const root = project(t);
  mkdirSync(join(root, 'build', 'public', 'static'), { recursive: true });
  writeFileSync(join(root, 'build', 'public', 'static', 'old.js'), 'old');
  lay(root);
  assert.deepEqual(readdirSync(join(root, 'build', 'public')).sort(), ['config.json', 'static']);
  assert.deepEqual(readdirSync(join(root, 'build', 'public', 'static')).sort(), [...PUBLIC].sort());
  for (const name of PUBLIC) {
    assert.equal(readFileSync(join(root, 'build', 'public', 'static', name), 'utf8'), `the file ${name}\n`);
  }
  const config = JSON.parse(readFileSync(join(root, 'build', 'public', 'config.json'), 'utf8'));
  assert.deepEqual(config, { version: 3, routes: [{ src: '/(.*)', headers: HEADERS, continue: true }] });
  assert.deepEqual(HEADERS, {
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'Content-Security-Policy': "frame-ancestors 'none'",
  });
});

test('layout planted: an unknown, a missing and an empty file each stop it', (t) => {
  const cases = [
    [{ 'notes.txt': 'x' }, /notes\.txt.*delete build\/web/],
    [{ 'main.js': null }, /main\.js is missing/],
    [{ 'game.wasm': '' }, /game\.wasm is empty/],
  ];
  for (const [changes, why] of cases) {
    const root = project(t, changes);
    assert.throws(() => lay(root), why);
    assert.equal(existsSync(join(root, 'build', 'public')), false, 'nothing is left to upload');
  }
});

test('layout planted: a home path in a text file and in a binary one stop it, unrepeated', (t) => {
  const found = ['', 'Users', 'somebody', 'game.blood'].join('/');
  const binary = Buffer.concat([Buffer.from([0, 97, 115, 109, 255, 0]), Buffer.from(found), Buffer.from([0, 200])]);
  for (const [name, content] of [['words.js', `// ${found}\n`], ['game.wasm', binary]]) {
    const root = project(t, { [name]: content });
    assert.throws(() => lay(root), (error) => {
      assert.match(error.message, new RegExp(`${name.replace('.', '\\.')} holds a home folder path`));
      assert.doesNotMatch(error.message, /somebody/);
      return true;
    });
  }
});

// --- the two lists -------------------------------------------------------------

// The names tools/build.sh puts in build/web/, from its `cp` lines.
function copied(script) {
  const names = [];
  for (const line of script.replace(/\\\n/g, ' ').split('\n')) {
    const words = line.trim().split(/\s+/);
    if (words[0] !== 'cp') continue;
    const to = words.at(-1);
    names.push(...(to.endsWith('/') ? words.slice(1, -1) : [to]).map((word) => basename(word)));
  }
  return names;
}

const listFaults = (script, shown = PUBLIC, left = LEFT_OUT) => [...copied(script), 'game.wasm']
  .filter((name) => Number(shown.includes(name)) + Number(left.includes(name)) !== 1)
  .map((name) => `${name} is not on exactly one list`);

test('lists: every file of the build is on exactly one list', () => {
  const script = read('tools/build.sh');
  assert.ok(copied(script).length >= 14);
  assert.deepEqual(listFaults(script), []);
  assert.deepEqual([...PUBLIC, ...LEFT_OUT].sort(), [...copied(script), 'game.wasm'].sort());
  assert.deepEqual([...LEFT_OUT].sort(), ['counts.css', 'counts.html', 'counts.js']);
});

test('lists planted: a new file in the build and one on both lists', () => {
  assert.deepEqual(listFaults('cp web/new.js \\\n  web/main.js build/web/\n', ['main.js', 'game.wasm'], []),
    ['new.js is not on exactly one list']);
  assert.equal(listFaults('cp a build/web/x.js\n', ['x.js', 'game.wasm'], ['x.js']).length, 1);
});

// What a page or a script of ours loads.
function loads(text) {
  const patterns = [
    /<(?:script|link|img)\b[^>]*?\b(?:src|href)="([^":]+)"/g,
    /^\s*(?:import|export)\b[^'";]*?from\s*'\.\/([^']+)'/gm,
    /^\}\s*from\s*'\.\/([^']+)'/gm,
    /\bimport\s*(?:\(\s*)?'\.\/([^']+)'/g,
    /\bfetch\('([^']+)'\)/g,
    /url\(['"]?([^'")]+)['"]?\)/g,
  ];
  return patterns.flatMap((pattern) => [...text.matchAll(pattern)].map(([, at]) => at));
}

const source = (name) => read(name === 'blood-gpu.js' ? `vendor/blood-web/js/${name}` : `web/${name}`);
const loadFaults = (text, shown = PUBLIC) => loads(text)
  .filter((name) => !shown.includes(name)).map((name) => `${name} is loaded and not public`);

test('lists: everything the public pages and scripts load is public', () => {
  const texts = PUBLIC.filter((name) => /\.(html|js|css)$/.test(name)).map(source);
  const all = texts.flatMap(loads);
  for (const name of ['page.css', 'main.js', 'blood-gpu.js', 'facts.js', 'analytics.js', 'game.wasm']) {
    assert.ok(all.includes(name), `${name} was not seen as loaded`);
  }
  assert.deepEqual(texts.flatMap((text) => loadFaults(text)), []);
});

test('lists planted: a loaded file that is not public is found', () => {
  const text = `<script src="a.js"></script>\nimport { x } from './b.js';\nfetch('c.wasm')\n`;
  assert.equal(loadFaults(text, []).length, 3);
});

// --- the public address ----------------------------------------------------------

const HERE = `https://bob-arpg.vercel.app`;
const OTHER = `https://another-made-up-game.vercel.app`;
const badge = (at) => `[![Play online in your browser](https://img.shields.io/badge/play-online-4b6b52)](${at})`;
const readme = (...addresses) => `# Game\n\n${addresses.map(badge).join('\n')}\n\n[Another Game](${OTHER})\n`;

// A laid-out project and a stand-in for the public address. `spoil` changes one
// answer; it is told the file and how many times that file was asked for.
function published(t, { text = readme(HERE), spoil = () => {} } = {}) {
  const root = project(t);
  lay(root);
  writeFileSync(join(root, 'README.md'), text);
  const asked = {};
  const said = [];
  const waits = [];
  const fetch = async (address) => {
    assert.ok(address.startsWith(`${HERE}/`), `asked for ${address}`);
    const name = address.slice(HERE.length + 1) || 'index.html';
    const key = address.slice(HERE.length);
    asked[key] = (asked[key] ?? 0) + 1;
    const answer = {
      status: 200,
      body: readFileSync(join(root, 'build', 'public', 'static', name)),
      headers: { ...HEADERS, 'content-type': name.endsWith('.wasm') ? 'application/wasm' : 'text/plain' },
    };
    spoil(answer, key, asked[key]);
    return new Response(answer.body, { status: answer.status, headers: answer.headers });
  };
  const run = () => live(root, { fetch, wait: async (ms) => waits.push(ms), log: (line) => said.push(line) });
  return { run, asked, said, waits };
}

test('live: the badge line gives the address, whatever other games the page holds', () => {
  assert.deepEqual(gameAddresses(readme(HERE)), [HERE]);
  assert.deepEqual(gameAddresses(readme(HERE, HERE)), [HERE]);
  assert.deepEqual(gameAddresses(`[Another Game](${OTHER})`), []);
  assert.deepEqual(gameAddresses(read('README.md')).length, 1);
});

test('live: no address is a notice and not a failure; two different ones fail', async (t) => {
  const none = published(t, { text: `[Another Game](${OTHER})\n` });
  assert.equal(await none.run(), 0);
  assert.match(none.said.join('\n'), /^::notice::.*address not in the README yet, not checked/);
  assert.deepEqual(none.asked, {});
  const two = published(t, { text: readme(HERE, OTHER) });
  assert.equal(await two.run(), 1);
  assert.match(two.said.join('\n'), /two different/i);
  assert.deepEqual(two.asked, {});
});

test('live: all equal passes at once, the front page included', async (t) => {
  const site = published(t);
  assert.equal(await site.run(), 0);
  assert.deepEqual(Object.keys(site.asked).sort(), ['/', ...PUBLIC.map((name) => `/${name}`)].sort());
  assert.equal(site.waits.length, 0);
});

test('live planted: one byte, a wrong type, a missing header, a missing file and no network', async (t) => {
  const cases = [
    [(a, key) => { if (key === '/main.js') a.body = Buffer.from(`${a.body}!`); }, /main\.js differs/],
    [(a, key) => { if (key === '/') a.body = Buffer.from('other'); }, /\/ differs/],
    [(a, key) => { if (key === '/game.wasm') a.headers['content-type'] = 'text/plain'; }, /game\.wasm.*application\/wasm/],
    [(a, key) => { if (key === '/page.css') delete a.headers['Referrer-Policy']; }, /page\.css.*Referrer-Policy/],
    [(a, key) => { if (key === '/gap.js') a.status = 404; }, /gap\.js.*404/],
    [() => { throw new Error('offline'); }, /offline/],
  ];
  for (const [spoil, why] of cases) {
    const site = published(t, { spoil });
    assert.equal(await site.run(), 1);
    assert.match(site.said.join('\n'), why);
    const waited = site.waits.reduce((sum, ms) => sum + ms, 0);
    assert.ok(waited >= 50_000 && waited <= 90_000, `waited ${waited} ms`);
  }
});

test('live: wrong at first and right on the second try passes', async (t) => {
  const site = published(t, { spoil: (a, key, time) => { if (key === '/main.js' && time === 1) a.status = 503; } });
  assert.equal(await site.run(), 0);
  assert.equal(site.asked['/main.js'], 2);
  assert.equal(site.waits.length, 1);
});

test('live: nothing laid out is a failure', async (t) => {
  const root = project(t);
  writeFileSync(join(root, 'README.md'), readme(HERE));
  const said = [];
  assert.equal(await live(root, { fetch: async () => new Response(''), wait: async () => {}, log: (l) => said.push(l) }), 1);
  assert.match(said.join(), /node tools\/public\.mjs/);
});

// --- the workflow, read as text -------------------------------------------------

const bare = (text) => text.split('\n').filter((line) => !/^\s*#/.test(line)).join('\n');

// The text of each job, by name.
function jobs(text) {
  const after = text.split(/^jobs:\n/m)[1] ?? '';
  const parts = after.split(/^ {2}([\w-]+):\n/m);
  const found = {};
  for (let i = 1; i < parts.length; i += 2) found[parts[i]] = parts[i + 1];
  return found;
}
const steps = (job = '') => job.split(/^ {6}- /m).slice(1);

// The text of every `run:`, one line or a block.
function runs(text) {
  const lines = text.split('\n');
  const found = [];
  for (let i = 0; i < lines.length; i += 1) {
    const at = /^(\s*(?:- )?)run:\s*(.*)$/.exec(lines[i]);
    if (!at) continue;
    if (!/^[|>]/.test(at[2])) { found.push(at[2]); continue; }
    const block = [];
    const depth = at[1].length;
    while (i + 1 < lines.length && (lines[i + 1].trim() === '' || lines[i + 1].search(/\S/) > depth)) {
      block.push(lines[i += 1]);
    }
    found.push(block.join('\n'));
  }
  return found;
}

function whoFaults(raw) {
  const text = bare(raw);
  const faults = [];
  const job = jobs(text);
  const need = (ok, why) => { if (!ok) faults.push(why); };
  const trigger = /^on:\n((?: {2}.*\n|\n)+)/m.exec(text)?.[1].trim().replace(/\s+/g, ' ');
  need(trigger === 'push: branches: [main]', 'the only trigger must be a push to main');
  need(/^permissions:\n {2}contents: read\n(?! )/m.test(text), 'the workflow may only read');
  need((text.match(/id-token/g) ?? []).length === 1 && /id-token: write/.test(job.publish ?? ''), 'only publish may ask for a pass');
  need(!/write-all|contents: write/.test(text), 'something may write');
  need(!/actions\/checkout/.test(job.publish ?? '') && !/(node|bash) tools\//.test(job.publish ?? ''), 'publish runs repository code');
  need(!/secrets\.|secrets:/.test(text), 'a stored secret is used');
  for (const [, at] of text.matchAll(/uses:\s*([^\s#]+)/g)) need(/@[0-9a-f]{40}$/.test(at), `${at} is not pinned`);
  const installs = text.match(/npm (?:install|i|add)\b.*/g) ?? [];
  need(installs.length === 1 && installs[0].trim() === 'npm install --global --ignore-scripts vercel@69.10.0',
    'the vercel program must be installed exactly, with no install script');
  need(!/@latest|\bnpx\b|\bpnpm dlx\b/.test(text), 'an unpinned program');
  need(/^concurrency:\n {2}group: deploy-production\n {2}cancel-in-progress: false\n/m.test(text), 'a deploy may be cancelled');
  need(runs(text).every((run) => !run.includes('${{')), 'a run block holds an expression');
  const tokened = [...Object.entries(job)].flatMap(([name, body]) => steps(body)
    .filter((step) => /GH_TOKEN|github\.token/.test(step))
    .map((step) => `${name}:${/install-blood\.sh/.test(step) ? 'install' : /gh api/.test(step) ? 'newest' : 'other'}`));
  need(tokened.join() === 'check:install,publish:newest', `the GitHub token is on ${tokened.join() || 'no step'}`);
  need((text.match(/GH_TOKEN|github\.token/g) ?? []).length === 4, 'the GitHub token is named elsewhere');
  need(text.match(/persist-credentials: false/g)?.length === text.match(/actions\/checkout@/g)?.length,
    'a checkout keeps its pass');
  return faults;
}

// The gate commands of the Identity table, in its order.
const gates = () => [...read('docs/context.md').matchAll(/^\| `\w*_gate` \| `([^`]+)` \|$/gm)].map(([, run]) => run);

function orderFaults(raw, commands = gates()) {
  const text = bare(raw);
  const job = jobs(text);
  const faults = [];
  const need = (ok, why) => { if (!ok) faults.push(why); };
  need(Object.keys(job).join() === 'check,publish,live', 'the jobs are not check, publish, live');
  const check = job.check ?? '';
  const at = [...commands.map((run) => `run: ${run}\n`), 'run: node tools/public.mjs\n', 'actions/upload-artifact@']
    .map((words) => check.indexOf(words));
  need(commands.length === 4 && at.every((place, i) => place >= 0 && (i === 0 || place > at[i - 1])),
    'check does not run the four gates, the layout and the upload in order');
  need(!/continue-on-error|if: always|if: failure/.test(text), 'a failure may be passed over');
  // With no test cache, some cases take longer than Blood's own 30 s.
  const tests = steps(check).find((step) => step.includes('run: bash tools/test.sh\n')) ?? '';
  const limit = /^ {8}env:\n {10}BLOOD_TEST_TIMEOUT_MS: (\d+)$/m.exec(tests)?.[1];
  need(Number(limit) >= 120_000 && text.match(/BLOOD_TEST_TIMEOUT_MS/g)?.length === 1,
    'the test step alone must give Blood a longer time limit');
  need(/^ {4}needs: check$/m.test(job.publish ?? ''), 'publish does not need check');
  need(/^ {4}needs: publish$/m.test(job.live ?? ''), 'live does not need publish');
  need(/^ {4}if: needs\.publish\.outputs\.published == 'true'$/m.test(job.live ?? ''), 'live may run unpublished');
  const publish = job.publish ?? '';
  const install = publish.indexOf('npm install');
  const sign = publish.indexOf('vercel/authenticate-cli-action@');
  const deploy = publish.indexOf('vercel deploy --prebuilt --prod');
  need(install >= 0 && install < sign && sign < deploy, 'the order is not install, sign in, deploy');
  const named = ['check', 'publish', 'live'].map((name) => steps(job[name])
    .filter((step) => /actions\/(upload|download)-artifact@/.test(step))
    .map((step) => /^\s*name: (\S+)$/m.exec(step)?.[1]).join());
  need(named.join() === 'site,site,site', 'the three jobs do not share one artifact');
  for (const step of steps(publish).slice(1)) {
    need(/if: steps\.gate\.outputs\.configured == 'true'/.test(step), 'a step runs before the set-up is done');
  }
  for (const step of steps(publish).slice(2)) {
    need(/steps\.current\.outputs\.stale != 'true'/.test(step), 'an old version may be published');
  }
  return faults;
}

// The workflow with one thing changed, which must be there to change.
function broken(from, to) {
  const text = read(WORKFLOW);
  assert.ok(text.includes(from), `the workflow has no ${from}`);
  return text.replace(from, to);
}

test('workflow: who can start it and what each job may do', () => {
  assert.deepEqual(readdirSync(join(ROOT, '.github', 'workflows')), ['deploy.yml']);
  assert.deepEqual(whoFaults(read(WORKFLOW)), []);
});

test('workflow planted: each loosened rule is found', () => {
  const cases = [
    ['on:\n  push:', 'on:\n  workflow_dispatch:\n  push:'],
    ['branches: [main]', 'branches: ["**"]'],
    ['permissions:\n  contents: read\n', 'permissions:\n  contents: write\n'],
    ['    timeout-minutes: 45\n', '    timeout-minutes: 45\n    permissions:\n      id-token: write\n'],
    ['    steps:\n      - name: Is Vercel set up', '    steps:\n      - uses: actions/checkout@0000000000000000000000000000000000000000\n      - name: Is Vercel set up'],
    ['team: ${{ vars.VERCEL_ORG_ID }}', 'team: ${{ secrets.VERCEL_ORG_ID }}'],
    ['8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce', 'v7'],
    ['--ignore-scripts ', ''],
    ['vercel@69.10.0', 'vercel@latest'],
    ['cancel-in-progress: false', 'cancel-in-progress: true'],
    ['--meta githubCommitSha="$GITHUB_SHA"', '--meta githubCommitSha="${{ github.sha }}"'],
    ['run: bash tools/lint.sh', 'env:\n          GH_TOKEN: ${{ github.token }}\n        run: bash tools/lint.sh'],
    ['persist-credentials: false', 'persist-credentials: true'],
  ];
  for (const [from, to] of cases) assert.notDeepEqual(whoFaults(broken(from, to)), [], `${from} -> ${to}`);
});

test('workflow: the gates, the order and the one artifact', () => {
  assert.deepEqual(gates(), ['bash tools/lint.sh', 'bash tools/typecheck.sh', 'bash tools/test.sh', 'bash tools/build.sh']);
  assert.deepEqual(orderFaults(read(WORKFLOW)), []);
});

test('workflow planted: a test step with Blood\'s own time limit is found', () => {
  for (const [from, to] of [
    ['        env:\n          BLOOD_TEST_TIMEOUT_MS: 300000\n', ''],
    ['BLOOD_TEST_TIMEOUT_MS: 300000', 'BLOOD_TEST_TIMEOUT_MS: 30000'],
  ]) assert.deepEqual(orderFaults(broken(from, to)), ['the test step alone must give Blood a longer time limit']);
});

test('workflow planted: a skipped gate, a swapped order and a broken chain are found', () => {
  const cases = [
    ['run: bash tools/test.sh\n', 'run: "true"\n'],
    ['run: bash tools/lint.sh\n', 'run: bash tools/build.sh\n'],
    ['needs: check', 'needs: []'],
    ["if: needs.publish.outputs.published == 'true'", 'if: always()'],
    ['name: site\n', 'name: other\n'],
    ['vercel deploy --prebuilt --prod', 'vercel deploy --prod'],
    ["if: steps.gate.outputs.configured == 'true' && steps.current.outputs.stale != 'true'",
      "if: steps.gate.outputs.configured == 'true'"],
  ];
  for (const [from, to] of cases) assert.notDeepEqual(orderFaults(broken(from, to)), [], `${from} -> ${to}`);
});

test('workflow: the first step of publish says whether Vercel is set up', (t) => {
  const step = steps(jobs(bare(read(WORKFLOW))).publish)[0];
  assert.match(step, /id: gate/);
  const script = runs(step)[0];
  const folder = mkdtempSync(join(tmpdir(), 'gate-'));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  for (const [team, id] of [['', ''], ['a', ''], ['', 'b'], ['a', 'b']]) {
    const out = join(folder, `out-${team}-${id}`);
    const summary = join(folder, `summary-${team}-${id}`);
    writeFileSync(out, '');
    writeFileSync(summary, '');
    const done = spawnSync('bash', ['-e', '-c', script], {
      encoding: 'utf8',
      env: {
        PATH: process.env.PATH, VERCEL_ORG_ID: team, VERCEL_PROJECT_ID: id, GITHUB_OUTPUT: out, GITHUB_STEP_SUMMARY: summary,
      },
    });
    assert.equal(done.status, 0, done.stderr);
    const set = team !== '' && id !== '';
    assert.equal(readFileSync(out, 'utf8'), `configured=${set}\n`);
    assert.equal(/Not published: Vercel is not set up.*docs\/deploy\.md/.test(readFileSync(summary, 'utf8')), !set);
    assert.equal(/^::notice::/m.test(done.stdout), !set);
  }
});

// --- the pass --------------------------------------------------------------------

// What the documented policy must tie the pass to. Vercel matches each exactly.
const CLAIMS = [
  'aud=https://github.com/androszr',
  'repository=androszr/bob-arpg',
  'ref=refs/heads/main',
  'event_name=push',
  `workflow_ref=androszr/bob-arpg/${WORKFLOW}@refs/heads/main`,
];
const passCommand = (verb) => new RegExp(`^ *vercel oidc-policies ${verb}\\b.*$`, 'gm');

// `update --claim` replaces every claim, so both commands must hold all of them.
function passFaults(docs) {
  return ['create', 'update'].flatMap((verb) => {
    const lines = docs.match(passCommand(verb)) ?? [];
    if (lines.length !== 1) return [`${lines.length} ${verb} commands, not one`];
    const claims = [...lines[0].matchAll(/--claim[ =](\S+)/g)].map(([, claim]) => claim);
    return claims.sort().join() === [...CLAIMS].sort().join() ? [] : [`the ${verb} command has other claims`];
  });
}

test('documented pass: both commands name the one workflow file', () => {
  assert.deepEqual(passFaults(read('docs/deploy.md')), []);
});

test('documented pass planted: a wrong or missing claim is found', () => {
  const docs = read('docs/deploy.md');
  const [aud, , , , file] = CLAIMS;
  const cases = [
    ['create', ` --claim ${file}`, ''],
    ['update', ` --claim ${file}`, ''],
    ['update', WORKFLOW, '.github/workflows/other.yml'],
    ['create', `${WORKFLOW}@refs/heads/main`, `${WORKFLOW}@refs/heads/other`],
    ['update', ` --claim ${aud}`, ''],
  ];
  for (const [verb, from, to] of cases) {
    const spoilt = docs.replace(passCommand(verb), (line) => line.replace(from, to));
    assert.notEqual(spoilt, docs, `the ${verb} command has no ${from}`);
    assert.deepEqual(passFaults(spoilt), [`the ${verb} command has other claims`], `${verb}: ${from} -> ${to}`);
  }
});

// --- rows ------------------------------------------------------------------------

const rowFaults = (workflow, dependencies) => [...new Set([...bare(workflow).matchAll(/uses:\s*([^\s@]+)@/g)]
  .map(([, name]) => name))]
  .filter((name) => !dependencies.split('\n').some((line) => line.startsWith('|') && line.includes(`\`${name}\``)))
  .map((name) => `${name} has no row in docs/dependencies.md`);

test('rows: every outside action has one', () => {
  assert.deepEqual(rowFaults(read(WORKFLOW), read('docs/dependencies.md')), []);
});

test('rows planted: an action with no row is found', () => {
  assert.equal(rowFaults('uses: a/b@123\nuses: c/d@456\n', '| `a/b` | x |\n').length, 1);
});

// Both refuse a word they do not know; started through a link, they must still run.
test('the scripts run when started through a symlinked folder', (t) => {
  const folder = mkdtempSync(join(tmpdir(), 'linked-'));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  symlinkSync(join(ROOT, 'tools'), join(folder, 'tools'));
  for (const [script, words] of [['public.mjs', ['nonsense']], ['public-commit.mjs', []]]) {
    const done = spawnSync('node', [join(folder, 'tools', script), ...words], { encoding: 'utf8' });
    assert.equal(done.status, 1, `${script} did nothing`);
    assert.match(done.stderr, /use/);
  }
});

test('git does not hold the public copy', () => {
  assert.equal(execFileSync('git', ['ls-files', 'build'], { cwd: ROOT, encoding: 'utf8' }), '');
});
