// tools/public-commit.mjs: build the one public commit, check it, print its id.
// It sends nothing anywhere: a Lead does that by hand (docs/deploy.md).
//
//   node tools/public-commit.mjs <public repository address> [version] [--message <text>]
//
// The commit holds the files of one version of local main (its tip when none is
// named) and has the public main, fetched now, as its only parent. Author and
// committer are git's usual ones, and both must be GitHub's hidden address. A
// finding names the file and the line, never the text that was found.
import { execFileSync } from 'node:child_process';
import { realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { SECRETS } from './private.mjs';

const MESSAGE = 'Bob: Total Debug, the current version';
const HIDDEN = /^\d+\+[A-Za-z0-9-]+@users\.noreply\.github\.com$/;
const MAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
// In a picture or a program, single bytes can look like a short address.
const MAIL_IN_BYTES = /[A-Za-z0-9._%+-]{2,}@[A-Za-z0-9-]{2,}(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g;
// Addresses that belong to nobody.
const HARMLESS = /^(?:noreply@anthropic\.com|git@github\.com|[^@]+@users\.noreply\.github\.com|[^@]+@example\.(?:com|org|net))$/i;

// Git's own words can hold an address or a path, so a failure names the step only.
function run(repo, env, words) {
  try {
    return execFileSync('git', words, { cwd: repo, env, maxBuffer: 256 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });
  } catch {
    throw new Error(`git ${words[0]} failed`);
  }
}
const line = (repo, env, words) => run(repo, env, words).toString('utf8').trim();

// The public main as it is now, its objects fetched into this repository.
function publicMain(repo, env, remote) {
  if (remote.startsWith('-')) throw new Error('that is not a repository address');
  const [id] = line(repo, env, ['ls-remote', '--', remote, 'refs/heads/main']).split(/\s+/);
  if (!id) throw new Error('the public repository has no main');
  run(repo, env, ['fetch', '--quiet', '--no-tags', '--', remote, 'refs/heads/main']);
  return id;
}

// The commit id of the named version of local main, or why there is none.
function named(repo, env, version) {
  let id;
  try {
    id = line(repo, env, ['rev-parse', '--verify', '--quiet', '--end-of-options', `${version}^{commit}`]);
  } catch {
    return { fault: 'there is no such version here' };
  }
  try {
    run(repo, env, ['merge-base', '--is-ancestor', id, 'refs/heads/main']);
  } catch {
    return { fault: 'the named version is not on local main' };
  }
  return { id };
}

function contentFaults(repo, env, parent, commit) {
  const faults = [];
  const raw = run(repo, env, ['diff-tree', '-r', '-z', '--no-renames', '--diff-filter=AMT', parent, commit])
    .toString('utf8').split('\0');
  for (let i = 0; i + 1 < raw.length; i += 2) {
    const blob = raw[i].split(' ')[3];
    const path = raw[i + 1];
    const bytes = run(repo, env, ['cat-file', 'blob', blob]);
    const mail = bytes.includes(0) ? MAIL_IN_BYTES : MAIL;
    bytes.toString('latin1').split('\n').forEach((text, at) => {
      const where = `${path} line ${at + 1}`;
      if ((text.match(mail) ?? []).some((found) => !HARMLESS.test(found))) faults.push(`${where} holds a mail address`);
      for (const [what, pattern] of Object.entries(SECRETS)) {
        if (pattern.test(text)) faults.push(`${where} holds ${what}`);
      }
    });
  }
  return faults;
}

// Every reason not to send `commit`; none means it is fit.
export function check({ repo = process.cwd(), commit, remote, version = 'refs/heads/main', env = process.env }) {
  const main = publicMain(repo, env, remote);
  const [parents, author, authorName, committer, committerName, message, tree] = line(repo, env,
    ['log', '-1', '--format=%P%x00%ae%x00%an%x00%ce%x00%cn%x00%B%x00%T', commit]).split('\0');
  const faults = [];
  if (parents !== main) faults.push('the parent is not the current public main');
  for (const [who, mail, name] of [['author', author, authorName], ['committer', committer, committerName]]) {
    if (!HIDDEN.test(mail)) faults.push(`the ${who} address is not a hidden GitHub address`);
    if (name.match(MAIL)) faults.push(`the ${who} name holds a mail address`);
  }
  if (message.match(MAIL)) faults.push('the message holds a mail address');
  const from = named(repo, env, version);
  if (from.fault) return [...faults, from.fault];
  if (tree !== line(repo, env, ['rev-parse', `${from.id}^{tree}`])) faults.push('the files differ from the named version');
  return faults.concat(contentFaults(repo, env, main, commit));
}

// { id, faults }: the id only when there is nothing against it.
export function build({
  repo = process.cwd(), remote, version = 'refs/heads/main', message = MESSAGE, env = process.env,
}) {
  const from = named(repo, env, version);
  if (from.fault) return { faults: [from.fault] };
  const main = publicMain(repo, env, remote);
  const commit = line(repo, env, ['commit-tree', `${from.id}^{tree}`, '-p', main, '-m', message]);
  const faults = check({ repo, commit, remote, version: from.id, env });
  return faults.length ? { faults } : { id: commit, faults };
}

function main(words) {
  const at = words.indexOf('--message');
  const message = at < 0 ? MESSAGE : words.splice(at, 2)[1];
  const [remote, version, ...more] = words;
  if (!remote || !message || more.length) {
    console.error('use: node tools/public-commit.mjs <public repository address> [version] [--message <text>]');
    return 1;
  }
  let made;
  try {
    made = build({ remote, version, message });
  } catch (error) {
    made = { faults: [error.message] };
  }
  if (made.faults.length) {
    for (const fault of made.faults) console.error(`public-commit: refused: ${fault}`);
    return 1;
  }
  console.error('public-commit: checked. Nothing was sent. The commit:');
  console.log(made.id);
  return 0;
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = main(process.argv.slice(2));
}
