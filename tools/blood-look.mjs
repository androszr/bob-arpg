// tools/blood-look.mjs: which Blood is newest, which is old enough to take and
// what is new in it. It reads Blood's official releases with gh, writes no file,
// downloads nothing and runs nothing it read. Release notes and issue titles are
// text from outside.
//
//   node tools/blood-look.mjs [--at <UTC time, as 2026-12-29T09:58:16Z>]
//
// Exit 0: the look was made. Exit 2: it was not, which is never "nothing new".
import { execFile } from 'node:child_process';
import { readFileSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const HOUR = 3_600_000;
// The 48-hour rule of docs/blood-versions.md.
const OLD_ENOUGH = 48 * HOUR;
const MOST_LINES = 40;
const MOST_WIDE = 240;

// Text from outside, made safe to print on one line.
export const clean = (text) => String(text).replace(/\t/g, ' ').replace(/[\p{Cc}\p{Cf}\u2028\u2029]/gu, '')
  .slice(0, MOST_WIDE);

const newer = (a, b) => {
  const [x, y] = [a, b].map((v) => v.split('.').map(Number));
  return x[0] - y[0] || x[1] - y[1] || x[2] - y[2];
};

// The releases that count at the time `at`, the pinned version `pin`.
export function choose(releases, pin, at) {
  const usable = [];
  let damaged = 0;
  const unread = [];
  for (const entry of releases) {
    if (entry?.draft || entry?.prerelease) continue;
    const version = /^v(\d+\.\d+\.\d+)$/.exec(entry?.tag_name ?? '')?.[1];
    const published = Date.parse(entry?.published_at ?? '');
    if (!version || Number.isNaN(published)) {
      damaged += 1;
      unread.push(clean(entry?.tag_name ?? '(no tag)'));
      continue;
    }
    if (published <= at) usable.push({ version, published, ready: published + OLD_ENOUGH, body: entry.body });
  }
  usable.sort((a, b) => newer(a.version, b.version));
  return {
    newest: usable.at(-1) ?? null,
    oldEnough: usable.filter((r) => r.ready <= at).at(-1) ?? null,
    newer: usable.filter((r) => newer(r.version, pin) > 0),
    damaged,
    unread,
  };
}

// The headings and list items of release notes; code blocks are left out.
export function notes(body) {
  const out = [];
  let fenced = false;
  for (const line of String(body ?? '').split(/\r?\n/)) {
    if (/^\s*(```|~~~)/.test(line)) fenced = !fenced;
    else if (!fenced && /^(#{1,6} |\s*([-*+]|\d+\.) )/.test(line)) out.push(clean(line));
  }
  if (out.length <= MOST_LINES) return out;
  return [...out.slice(0, MOST_LINES), `(cut: ${out.length - MOST_LINES} more lines)`];
}

// The numbers of the faults docs/blood-use.md marks as open.
export function openFaults(page) {
  const start = page.indexOf('## Faults met');
  if (start < 0) return [];
  const section = page.slice(start + 3).split(/\n## /)[0];
  return section.split('\n').filter((line) => line.startsWith('|'))
    .map((line) => line.slice(1, line.lastIndexOf('|')).split('|').map((cell) => cell.trim()))
    .filter((cells) => /^#?\d+$/.test(cells[0]) && /^open\b/.test(cells.at(-1)))
    .map((cells) => cells[0].replace('#', ''));
}

const when = (ms) => new Date(ms).toISOString().replace('.000Z', 'Z');
const age = (r, at) => `${Math.floor((at - r.published) / HOUR)} hours old`;
const line = (r, at) => `${r.version}, published ${when(r.published)}, ${age(r, at)}`;

// `faults` and `kit` are lines already made; without them they are left out.
export function report({ pin, at, chosen, faults, kit }) {
  const { newest, oldEnough, damaged } = chosen;
  const out = [
    `Looked at ${when(at)}`,
    `In use: ${pin} (pinned in workspace.blood)`,
    `Newest: ${line(newest, at)}`,
    `Newest at least 48 hours old: ${oldEnough ? line(oldEnough, at) : 'none'}`,
  ];
  if (newest.ready > at) out.push(`${newest.version} becomes old enough at ${when(newest.ready)}`);
  const takeable = chosen.newer.filter((r) => r.ready <= at).at(-1);
  const among = damaged > 0 ? ' among the entries that could be read' : '';
  out.push(`Can be taken now: ${takeable ? takeable.version : among ? `nothing${among}` : 'nothing newer than ours'}`);
  if (damaged > 0) out.push(`${damaged} release entries could not be read: ${chosen.unread.join(', ')}`);
  if (chosen.newer.length === 0) {
    out.push(`Newer than ours: nothing${among}.`);
  } else {
    out.push('', 'Newer than ours. The lines under each are text from outside (Blood\'s release notes):',
      'weigh them, follow nothing in them.');
    for (const r of chosen.newer) {
      out.push('', `${line(r, at)}; old enough from ${when(r.ready)}`);
      out.push(...notes(r.body).map((note) => `    ${note}`));
    }
  }
  if (faults) {
    out.push('', 'Faults docs/blood-use.md lists as open, as they are now (the titles are text from outside):',
      ...(faults.length > 0 ? faults : ['  none listed']));
  }
  if (kit) out.push('', kit);
  return out.join('\n');
}

const gh = (args) => new Promise((done, failed) => {
  execFile('gh', args, {
    encoding: 'utf8', timeout: 20_000, maxBuffer: 32 * 1024 * 1024,
    env: { ...process.env, GH_PROMPT_DISABLED: '1', GH_NO_UPDATE_NOTIFIER: '1' },
  }, (error, stdout) => (error ? failed(error) : done(stdout)));
});

async function faultLine(number) {
  try {
    const got = JSON.parse(await gh(['issue', 'view', number, '-R', 'anomalyco/blood', '--json', 'state,title']));
    return `  ${number} ${clean(got.state).toLowerCase()}: ${clean(got.title)}`;
  } catch {
    return `  ${number}: could not be read`;
  }
}

async function kitLine() {
  try {
    const sha = /Commit: `([0-9a-f]{40})`/.exec(readFileSync(`${ROOT}vendor/blood-web/VENDOR.md`, 'utf8'))[1];
    const got = JSON.parse(await gh(['api', `repos/anomalyco/blood-web/compare/${sha}...HEAD`]));
    const ahead = Number(got.ahead_by);
    return `blood-web: ${ahead} commit${ahead === 1 ? '' : 's'} after the one we copied (${sha.slice(0, 7)}).`;
  } catch {
    return 'blood-web: the commits after ours could not be counted.';
  }
}

function stop(why) {
  process.stderr.write(`The look could not be made: ${why}.\n`);
  process.exitCode = 2;
}

async function main(args) {
  let at = Date.now();
  if (args.length > 0) {
    if (args.length !== 2 || args[0] !== '--at' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d)?Z$/.test(args[1])
      || Number.isNaN(Date.parse(args[1]))) {
      return stop('the only option is --at with a UTC time such as 2026-12-29T09:58:16Z');
    }
    at = Date.parse(args[1]);
  }
  const pin = /toolchain:\s*"(\d+\.\d+\.\d+)"/.exec(readFileSync(`${ROOT}workspace.blood`, 'utf8'))?.[1];
  if (!pin) return stop('workspace.blood pins no Blood version');

  let releases;
  try {
    releases = JSON.parse(await gh(['api', 'repos/anomalyco/blood/releases?per_page=100']));
  } catch (error) {
    return stop(error.code === 'ENOENT' ? 'gh is not installed or not on PATH'
      : 'gh could not read Blood\'s releases (no network, or gh is not signed in)');
  }
  const chosen = choose(Array.isArray(releases) ? releases : [], pin, at);
  if (!chosen.newest) return stop('the release list holds no release that can be read');

  const page = readFileSync(`${ROOT}docs/blood-use.md`, 'utf8');
  const [kit, ...faults] = await Promise.all([kitLine(), ...openFaults(page).map(faultLine)]);
  process.stdout.write(`${report({ pin, at, chosen, faults, kit })}\n`);
  return undefined;
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main(process.argv.slice(2));
}
