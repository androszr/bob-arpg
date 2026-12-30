// tools/public-commit.test.mjs: the one public commit is built only from a
// version of local main, on top of the public main, with a hidden address and
// nothing private in it. Every case runs in throwaway repositories.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { build, check } from './public-commit.mjs';

const SCRIPT = fileURLToPath(new URL('public-commit.mjs', import.meta.url));

// Built from pieces, so that no file of the project holds them.
const AT = String.fromCharCode(64);
const HIDDEN = `123+someone${AT}users.noreply.github.com`;
const PRIVATE_MAIL = `jane.doe${AT}mail-host.net`;
const HOME = ['', 'Users', 'somebody', 'x'].join('/');

const identity = (mail, name = 'Someone') => ({
  PATH: process.env.PATH,
  GIT_CONFIG_GLOBAL: '/dev/null',
  GIT_CONFIG_NOSYSTEM: '1',
  GIT_AUTHOR_NAME: name,
  GIT_AUTHOR_EMAIL: mail,
  GIT_COMMITTER_NAME: name,
  GIT_COMMITTER_EMAIL: mail,
});

// A "public" repository and a local one that started as its copy and went on.
function world(t, later = { 'game.txt': 'two\n', 'docs/a.md': 'new\n' }) {
  const top = mkdtempSync(join(tmpdir(), 'commit-'));
  t.after(() => rmSync(top, { recursive: true, force: true }));
  const env = identity(HIDDEN);
  const remote = join(top, 'public');
  const repo = join(top, 'local');
  const git = (at, ...words) => execFileSync('git', words, { cwd: at, env, encoding: 'utf8' }).trim();
  const commit = (at, files, message) => {
    for (const [path, content] of Object.entries(files)) {
      mkdirSync(dirname(join(at, path)), { recursive: true });
      writeFileSync(join(at, path), content);
    }
    git(at, 'add', '-A');
    git(at, 'commit', '-qm', message);
    return git(at, 'rev-parse', 'HEAD');
  };
  mkdirSync(remote);
  git(remote, 'init', '-q', '-b', 'main');
  // A line that was already public is not this tool's finding.
  const base = commit(remote, { 'game.txt': 'one\n', 'old.md': `${PRIVATE_MAIL}\n` }, 'first');
  git(top, 'clone', '-q', remote, repo);
  const version = commit(repo, later, 'second');
  return { top, remote, repo, env, git, commit, base, version };
}

const refused = (made, why) => {
  assert.equal(made.id, undefined, 'a commit was given out');
  assert.match(made.faults.join('\n'), why);
  assert.doesNotMatch(made.faults.join('\n'), /jane|mail-host|somebody/, 'the found text is repeated');
};

test('the good case: one commit, on the public main, with the version\'s files', (t) => {
  const w = world(t);
  const before = w.git(w.repo, 'rev-parse', 'main');
  const made = build({ repo: w.repo, remote: w.remote, env: w.env });
  assert.deepEqual(made.faults, []);
  assert.equal(w.git(w.repo, 'rev-list', '--parents', '-n', '1', made.id), `${made.id} ${w.base}`);
  assert.equal(w.git(w.repo, 'rev-parse', `${made.id}^{tree}`), w.git(w.repo, 'rev-parse', `${w.version}^{tree}`));
  assert.equal(w.git(w.repo, 'log', '-1', '--format=%ae %ce', made.id), `${HIDDEN} ${HIDDEN}`);
  assert.equal(w.git(w.repo, 'rev-parse', 'main'), before, 'local main moved');
  assert.equal(w.git(w.remote, 'rev-parse', 'main'), w.base, 'the public main moved');
});

test('the good case: a named version, though main has gone on; harmless addresses pass', (t) => {
  const w = world(t, { 'game.txt': `two, by noreply${AT}anthropic.com and ${HIDDEN}\n` });
  w.commit(w.repo, { 'later.md': `${PRIVATE_MAIL}\n` }, 'third');
  const made = build({ repo: w.repo, remote: w.remote, version: w.version, env: w.env });
  assert.deepEqual(made.faults, []);
  assert.equal(w.git(w.repo, 'rev-parse', `${made.id}^{tree}`), w.git(w.repo, 'rev-parse', `${w.version}^{tree}`));
});

test('refusal: the parent is not the current public main', (t) => {
  const w = world(t);
  const made = build({ repo: w.repo, remote: w.remote, env: w.env });
  w.commit(w.remote, { 'more.txt': 'x\n' }, 'moved on');
  const faults = check({ repo: w.repo, commit: made.id, remote: w.remote, version: w.version, env: w.env });
  assert.match(faults.join('\n'), /parent is not the current public main/);
});

test('refusal: an author or a committer without a hidden address', (t) => {
  const w = world(t);
  refused(build({ repo: w.repo, remote: w.remote, env: identity(PRIVATE_MAIL) }), /author .*hidden GitHub address/);
  refused(build({ repo: w.repo, remote: w.remote, env: { ...w.env, GIT_COMMITTER_EMAIL: PRIVATE_MAIL } }),
    /committer .*hidden GitHub address/);
  refused(build({ repo: w.repo, remote: w.remote, env: { ...w.env, GIT_AUTHOR_EMAIL: PRIVATE_MAIL } }),
    /author .*hidden GitHub address/);
});

test('refusal: a message that holds a mail address', (t) => {
  const w = world(t);
  refused(build({ repo: w.repo, remote: w.remote, message: `from ${PRIVATE_MAIL}`, env: w.env }), /message holds a mail address/);
});

test('refusal: a version that is not on local main', (t) => {
  const w = world(t);
  const tree = w.git(w.repo, 'rev-parse', 'main^{tree}');
  const side = w.git(w.repo, 'commit-tree', tree, '-p', w.base, '-m', 'aside');
  refused(build({ repo: w.repo, remote: w.remote, version: side, env: w.env }), /not on local main/);
  refused(build({ repo: w.repo, remote: w.remote, version: 'no-such-thing', env: w.env }), /no such version/);
});

test('refusal: files that differ from the named version', (t) => {
  const w = world(t);
  const tree = w.git(w.repo, 'rev-parse', `${w.base}^{tree}`);
  const other = w.git(w.repo, 'commit-tree', tree, '-p', w.base, '-m', 'other files');
  const faults = check({ repo: w.repo, commit: other, remote: w.remote, version: w.version, env: w.env });
  assert.match(faults.join('\n'), /files differ from the named version/);
});

test('refusal: a mail address in a new or changed file, by file and line', (t) => {
  const w = world(t, { 'game.txt': `two\nwrite to ${PRIVATE_MAIL}\n` });
  refused(build({ repo: w.repo, remote: w.remote, env: w.env }), /game\.txt line 2 holds a mail address/);
});

test('refusal: a match of the private patterns, a key', (t) => {
  const w = world(t, { 'docs/k.md': `a\nb\n${'AK'}IA${'B'.repeat(16)}\n` });
  refused(build({ repo: w.repo, remote: w.remote, env: w.env }), /docs\/k\.md line 3 holds a key/);
});

test('refusal: a path under a home folder, also in a binary file', (t) => {
  const w = world(t, { 'a.md': `${HOME}\n`, 'b.bin': Buffer.concat([Buffer.from([0, 1, 2]), Buffer.from(HOME)]) });
  const made = build({ repo: w.repo, remote: w.remote, env: w.env });
  refused(made, /a\.md line 1 holds a home folder path/);
  assert.match(made.faults.join('\n'), /b\.bin line 1 holds a home folder path/);
});

test('the command: the good case prints the id alone, a refusal exits 1', (t) => {
  const w = world(t);
  const run = (env, ...words) => spawnSync('node', [SCRIPT, ...words], { cwd: w.repo, env, encoding: 'utf8' });
  const good = run(w.env, w.remote, w.version);
  assert.equal(good.status, 0, good.stderr);
  assert.match(good.stdout, /^[0-9a-f]{40}\n$/);
  const bad = run(identity(PRIVATE_MAIL), w.remote);
  assert.equal(bad.status, 1);
  assert.equal(bad.stdout, '');
  assert.doesNotMatch(bad.stderr, /jane|mail-host/);
  assert.equal(run(w.env).status, 1, 'no address');
  assert.equal(run(w.env, join(w.top, 'nowhere')).status, 1, 'an address with no repository');
});
