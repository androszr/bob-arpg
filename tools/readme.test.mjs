// tools/readme.test.mjs: the front page stays true and nothing private stands in
// the project's files. As in skeleton.test.mjs, every check takes a project, so
// that each can also be run against a planted fault.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { posix } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { LABELS, shares } from './shares.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));

const real = {
  files: execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'],
    { cwd: ROOT, encoding: 'utf8' }).split('\0').filter((path) => path && existsSync(ROOT + path)),
  read: (path) => readFileSync(ROOT + path, 'utf8'),
  bytes: (path) => readFileSync(ROOT + path),
};

const planted = (files) => ({
  files: Object.keys(files),
  read: (path) => {
    if (!(path in files)) throw new Error(`no ${path}`);
    return String(files[path]);
  },
  bytes: (path) => Buffer.from(files[path]),
});

// --- links and pictures -----------------------------------------------------

// Every address a Markdown page points to: links, pictures and HTML tags.
function targets(text) {
  return [
    ...[...text.matchAll(/(!?)\[([^\]]*)\]\(\s*<?([^)\s>]+)>?[^)]*\)/g)]
      .map(([, bang, words, at]) => ({ at, picture: bang === '!', words })),
    ...[...text.matchAll(/<img\b[^>]*>/g)].map(([tag]) => ({
      at: /\bsrc="([^"]*)"/.exec(tag)?.[1] ?? '', picture: true, words: /\balt="([^"]*)"/.exec(tag)?.[1] ?? '',
    })),
    ...[...text.matchAll(/<a\b[^>]*\bhref="([^"]*)"/g)].map(([, at]) => ({ at, picture: false, words: '' })),
  ];
}

const outside = (at) => /^[a-z][a-z0-9+.-]*:/i.test(at);
const local = (at) => posix.normalize(decodeURI(at.split('#')[0])).replace(/\/$/, '');

function linkFaults(project) {
  const faults = [];
  for (const { at, picture, words } of targets(project.read('README.md'))) {
    if (picture && words.trim().length < 10) faults.push(`${at} has no words for people who cannot see it`);
    if (outside(at)) {
      if (picture) faults.push(`${at} is a picture from outside`);
      continue;
    }
    if (at.startsWith('#')) continue;
    const path = local(at);
    if (!project.files.some((f) => f === path || f.startsWith(`${path}/`))) faults.push(`${at} does not exist`);
  }
  return faults;
}

const MOST_EACH = 900_000;
const MOST_ALL = 4_000_000;
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function pictureFaults(project) {
  const faults = [];
  const there = project.files.filter((f) => f.startsWith('docs/pictures/'));
  if (there.length < 4 || there.length > 5) faults.push(`there are ${there.length} pictures, not 4 or 5`);
  let all = 0;
  for (const path of there) {
    const bytes = project.bytes(path);
    all += bytes.length;
    if (!path.endsWith('.png') || !bytes.subarray(0, 8).equals(PNG)) faults.push(`${path} is not a PNG`);
    if (bytes.length > MOST_EACH) faults.push(`${path} is ${bytes.length} bytes, over ${MOST_EACH}`);
  }
  if (all > MOST_ALL) faults.push(`the pictures are ${all} bytes together, over ${MOST_ALL}`);
  const shown = targets(project.read('README.md')).filter((t) => t.picture && !outside(t.at)).map((t) => local(t.at));
  for (const path of there) if (!shown.includes(path)) faults.push(`${path} is not on the front page`);
  for (const path of shown) if (!path.startsWith('docs/pictures/')) faults.push(`${path} is not in docs/pictures/`);
  return faults;
}

// --- the shares and the words -----------------------------------------------

// The page's figures are compared within this, so that a later change of code
// does not turn the test red at once.
const NEAR = 3;

function shareFaults(project, counted) {
  const text = project.read('README.md');
  const faults = [];
  for (const [key, label] of Object.entries(LABELS)) {
    const said = new RegExp(`^\\|\\s*${label}\\s*\\|\\s*(\\d+)%`, 'm').exec(text);
    if (!said) faults.push(`README.md gives no share for ${label}`);
    else if (Math.abs(Number(said[1]) - counted.percent[key]) > NEAR) {
      faults.push(`README.md says ${label} ${said[1]}%; the count says ${counted.percent[key]}%`);
    }
  }
  return faults;
}

function wordFaults(project) {
  const text = project.read('README.md');
  const faults = [];
  if (/diablo/i.test(text)) faults.push('README.md names another game');
  if (!text.includes('All rights reserved')) faults.push('README.md does not say "All rights reserved"');
  return faults;
}

// --- nothing private --------------------------------------------------------

// Built from pieces, so that this file does not find itself.
const SECRETS = {
  'a home folder path': new RegExp(`/(?:${['Us', 'ers'].join('')}|${['ho', 'me'].join('')})/[A-Za-z0-9._-]+`),
  'a private key': new RegExp(`${'-'.repeat(5)}BEGIN [A-Z ]*PRIVATE ${'KEY'}`),
  'a key': new RegExp([
    `${'AK'}IA[0-9A-Z]{16}`,
    `${'gh'}[pousr]_[A-Za-z0-9]{30,}`,
    `${'github'}_pat_[A-Za-z0-9_]{30,}`,
    `\\b${'sk'}-[A-Za-z0-9_-]{32,}`,
    `${'xo'}x[abprs]-[A-Za-z0-9-]{10,}`,
    `${'AI'}za[0-9A-Za-z_-]{35}`,
    `${'ph'}[cx]_[A-Za-z0-9]{32,}`,
  ].join('|')),
};

function privateFaults(project) {
  const faults = [];
  for (const path of project.files) {
    const text = project.read(path);
    for (const [what, pattern] of Object.entries(SECRETS)) {
      if (pattern.test(text)) faults.push(`${path} holds ${what}`);
    }
  }
  return faults;
}

const folderFaults = (project) => project.files
  .filter((f) => /^(goals|plans|manual-check|user-data)\//.test(f))
  .map((f) => `${f} must not be in the project`);

// --- the tests --------------------------------------------------------------

test('readme: every relative link and picture exists', () => {
  assert.deepEqual(linkFaults(real), []);
});

test('readme planted: a missing file, a picture from outside and one with no words', () => {
  const faults = linkFaults(planted({
    'README.md': '![A picture of the dungeon](docs/pictures/gone.png) [there](docs/a.md) [gone](docs/b.md)\n'
      + '![A badge from somewhere](https:/' + '/example.org/x.png) ![](docs/a.md)',
    'docs/a.md': '',
  })).join('\n');
  assert.match(faults, /gone\.png does not exist/);
  assert.match(faults, /docs\/b\.md does not exist/);
  assert.match(faults, /from outside/);
  assert.match(faults, /no words/);
  assert.doesNotMatch(faults, /docs\/a\.md does not exist/);
});

test('readme: the pictures are PNGs, small enough and all shown', () => {
  assert.deepEqual(pictureFaults(real), []);
});

test('readme planted: not a PNG, too big, too many together and one not shown', () => {
  const png = (size) => Buffer.concat([PNG, Buffer.alloc(size - PNG.length)]);
  const faults = pictureFaults(planted({
    'README.md': '![The first picture](docs/pictures/a.png)',
    'docs/pictures/a.png': Buffer.from('GIF89a'),
    'docs/pictures/b.png': png(950_000),
    'docs/pictures/c.png': png(3_200_000),
  })).join('\n');
  assert.match(faults, /3 pictures/);
  assert.match(faults, /a\.png is not a PNG/);
  assert.match(faults, /b\.png is 950000 bytes/);
  assert.match(faults, /together/);
  assert.match(faults, /b\.png is not on the front page/);
});

test('readme: the shares are what tools/shares.mjs counts', () => {
  assert.deepEqual(shareFaults(real, shares(real)), []);
});

test('readme planted: a wrong share and a missing one', () => {
  const faults = shareFaults(planted({ 'README.md': '| Blood | 50% |\n| JavaScript | 14% |\n' }),
    { percent: { blood: 85, javascript: 14, page: 1 } }).join('\n');
  assert.match(faults, /Blood 50%/);
  assert.match(faults, /no share for Page and style/);
  assert.doesNotMatch(faults, /JavaScript/);
});

test('shares: comment lines, tests and other files are left out, vendor apart', () => {
  const got = shares(planted({
    'src/rules/a.blood': '// a comment\n\nlet a\nlet b\nlet c\n',
    'src/rules/a_tests.blood': 'let t\n',
    'web/a.js': '/*\n * a block\n */\nlet a\n',
    'web/a.test.mjs': 'let t\n',
    'web/a.html': '<!-- a\n comment -->\n<p>\n',
    'web/a.css': '/* c */\n',
    'src/web/bob/a.svg': '<svg/>\n',
    'tools/a.mjs': 'let x\n',
    'vendor/blood-web/js/a.js': 'let v\nlet w\n',
  }));
  assert.deepEqual(got.lines, { blood: 3, javascript: 1, page: 1 });
  assert.deepEqual(got.percent, { blood: 60, javascript: 20, page: 20 });
  assert.equal(got.vendor, 2);
});

test('readme: it names no other game and keeps the rights', () => {
  assert.deepEqual(wordFaults(real), []);
});

test('readme planted: another game named and no rights line', () => {
  assert.equal(wordFaults(planted({ 'README.md': 'Faster than diablo.' })).length, 2);
});

test('readme: no file holds a home path or a key', () => {
  assert.deepEqual(privateFaults(real), []);
});

test('readme planted: a home path, a private key and a key shape are found', () => {
  const faults = privateFaults(planted({
    'a.md': ['', 'Users', 'someone', 'x'].join('/'),
    'b.md': ['', 'home', 'someone'].join('/'),
    'c.pem': `${'-'.repeat(5)}BEGIN RSA PRIVATE ${'KEY'}${'-'.repeat(5)}`,
    'd.js': `const k = '${'AK'}IA${'A'.repeat(16)}';`,
    'e.md': '~/.blood and /opt/homebrew/bin are fine',
  }));
  assert.equal(faults.length, 4);
});

test('readme: no goal, plan, check or profile is in the project', () => {
  assert.deepEqual(folderFaults(real), []);
});

test('readme planted: a plan and a profile', () => {
  assert.equal(folderFaults(planted({ 'plans/a.md': '', 'user-data/b': '', 'docs/c.md': '' })).length, 2);
});
