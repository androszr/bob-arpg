// tools/readme.test.mjs: the front page stays true and nothing private stands in
// the project's files. As in skeleton.test.mjs, every check takes a project, so
// that each can also be run against a planted fault.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { posix } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { readGif } from './gif.mjs';
import { SECRETS } from './private.mjs';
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

// Every address a Markdown page points to: links, pictures and HTML tags. A
// linked picture gives two: the picture, and the link around it.
function targets(text) {
  return [
    ...[...text.matchAll(/!\[([^\]]*)\]\(\s*<?([^)\s>]+)>?[^)]*\)/g)]
      .map(([, words, at]) => ({ at, picture: true, words })),
    ...[...text.matchAll(/(?<!!)\[((?:!\[[^\]]*\]\([^)]*\)|[^\]])*)\]\(\s*<?([^)\s>]+)>?[^)]*\)/g)]
      .map(([, words, at]) => ({ at, picture: false, words })),
    ...[...text.matchAll(/<img\b[^>]*>/g)].map(([tag]) => ({
      at: /\bsrc="([^"]*)"/.exec(tag)?.[1] ?? '', picture: true, words: /\balt="([^"]*)"/.exec(tag)?.[1] ?? '',
    })),
    ...[...text.matchAll(/<a\b[^>]*\bhref="([^"]*)"/g)].map(([, at]) => ({ at, picture: false, words: '' })),
  ];
}

const outside = (at) => /^[a-z][a-z0-9+.-]*:/i.test(at);
const BADGES = 'https://img.shields.io/';
const local = (at) => posix.normalize(decodeURI(at.split('#')[0])).replace(/\/$/, '');

function linkFaults(project) {
  const faults = [];
  for (const { at, picture, words } of targets(project.read('README.md'))) {
    if (picture && words.trim().length < 10) faults.push(`${at} has no words for people who cannot see it`);
    if (outside(at)) {
      if (picture && !at.startsWith(BADGES)) faults.push(`${at} is a picture from outside`);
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

// The one picture that moves, with rules of its own in place of the PNG rule.
const ANIMATION = 'docs/pictures/frame-by-frame.gif';

function animationFaults(path, bytes) {
  let gif;
  try {
    gif = readGif(bytes);
  } catch (fault) {
    return [`${path} is not a GIF that can be read: ${fault.message}`];
  }
  const faults = [];
  const { width, height, frames, repeats } = gif;
  if (width !== 744 || height !== 684) faults.push(`${path} is ${width} by ${height}, not 744 by 684`);
  if (frames.length !== 48) faults.push(`${path} has ${frames.length} frames, not 48`);
  if (repeats !== 0) faults.push(`${path} does not repeat for ever`);
  const short = frames.filter((f) => f.delay < 10).length;
  if (short) faults.push(`${path} has ${short} frames shorter than 0.1 s`);
  return faults;
}

function pictureFaults(project) {
  const faults = [];
  const there = project.files.filter((f) => f.startsWith('docs/pictures/'));
  // The four of the game, the small one of "Play online" and the moving one.
  if (there.length !== 6) faults.push(`there are ${there.length} pictures, not 6`);
  if (!there.includes(ANIMATION)) faults.push(`${ANIMATION} is missing`);
  let all = 0;
  for (const path of there) {
    const bytes = project.bytes(path);
    all += bytes.length;
    if (path === ANIMATION) faults.push(...animationFaults(path, bytes));
    else if (!path.endsWith('.png') || !bytes.subarray(0, 8).equals(PNG)) faults.push(`${path} is not a PNG`);
    if (bytes.length > MOST_EACH) faults.push(`${path} is ${bytes.length} bytes, over ${MOST_EACH}`);
  }
  if (all > MOST_ALL) faults.push(`the pictures are ${all} bytes together, over ${MOST_ALL}`);
  const shown = targets(project.read('README.md')).filter((t) => t.picture && !outside(t.at)).map((t) => local(t.at));
  for (const path of there) if (!shown.includes(path)) faults.push(`${path} is not on the front page`);
  for (const path of shown) if (!path.startsWith('docs/pictures/')) faults.push(`${path} is not in docs/pictures/`);
  return faults;
}

// --- frame by frame ---------------------------------------------------------

// Every line about a check in "Frame by frame" names one that exists.
function frameFaults(project) {
  const text = project.read('README.md');
  const section = /^## Frame by frame\n([\s\S]*?)(?=^## |(?![\s\S]))/m.exec(text)?.[1];
  if (section === undefined) return ['there is no section "Frame by frame"'];
  const faults = [];
  if (!targets(section).some((t) => t.picture && !outside(t.at) && local(t.at) === ANIMATION)) {
    faults.push(`"Frame by frame" does not show ${ANIMATION}`);
  }
  // A list item is its first line and the indented ones under it.
  const items = [...section.matchAll(/^- .*(?:\n {2,}.*)*/gm)].map(([item]) => item.replace(/\s+/g, ' '));
  if (!items.length) faults.push('"Frame by frame" names no check');
  for (const item of items) {
    const commands = [...item.matchAll(/`node (tools\/[\w.-]+\.mjs) ([\w-]+)`/g)];
    if (!commands.length) faults.push(`"${item}" names no command`);
    for (const [, script, asked] of commands) {
      if (!project.files.includes(script)) {
        faults.push(`${script} does not exist`);
        continue;
      }
      const cases = /\brunCase\(\{([^}]*)\}/.exec(project.read(script))?.[1] ?? '';
      if (!cases.split(',').map((c) => c.split(':')[0].trim()).includes(asked)) {
        faults.push(`${script} has no case "${asked}"`);
      }
    }
  }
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

// --- badges, sections and the way to play -----------------------------------

// Why a badge leads nowhere, by its words.
const NO_LINK = {
  'Drawn with WebGL2': 'it names what the browser has to offer, not a page',
  'Played in Chrome, on a computer or a phone': 'it says where the game runs, not a page',
  'Build on macOS with Apple silicon': 'it says what a build needs; the steps are under "Play it"',
  'This is the first version': 'the words are all there is to say',
};

function badgeFaults(project) {
  const text = project.read('README.md');
  const faults = [];
  const linked = new Set([...text.matchAll(/\[!\[[^\]]*\]\(([^)\s]+)[^)]*\)\]\([^)\s]+[^)]*\)/g)].map(([, at]) => at));
  const badges = targets(text).filter((t) => t.picture && t.at.startsWith(BADGES));
  for (const { at, words } of badges) {
    if (words.trim().length < 10) faults.push(`${at} has no words for people who cannot see it`);
    if (!linked.has(at) && !NO_LINK[words]) faults.push(`the badge "${words}" has no link and no reason for none`);
  }
  const pinned = /toolchain:\s*"([^"]+)"/.exec(project.read('workspace.blood'))?.[1];
  const said = badges.map((t) => /\/badge\/Blood-([0-9.]+)-/.exec(t.at)?.[1]).filter(Boolean);
  if (said.length !== 1 || said[0] !== pinned) {
    faults.push(`the Blood badge says ${said.join(', ') || 'nothing'}; workspace.blood pins ${pinned}`);
  }
  return faults;
}

// The page's headings as GitHub names them, code blocks left out.
function headings(text) {
  const prose = text.replace(/^```[\s\S]*?^```/gm, '');
  return [...prose.matchAll(/^(#{1,6}) +(.+?) *$/gm)].map(([, marks, words]) => ({
    level: marks.length,
    words,
    anchor: words.toLowerCase().replace(/[^\p{L}\p{N} _-]/gu, '').replace(/ /g, '-'),
  }));
}

function sectionFaults(project) {
  const text = project.read('README.md');
  const anchors = new Set(headings(text).map((h) => h.anchor));
  const faults = [];
  for (const { at } of targets(text)) {
    if (at.startsWith('#') && !anchors.has(at.slice(1))) faults.push(`${at} reaches no heading`);
  }
  const contents = /^## Contents\n([\s\S]*?)(?=^## |(?![\s\S]))/m.exec(text)?.[1] ?? '';
  if (!/\]\(#/.test(contents)) faults.push('there is no table of contents');
  if (/no version to play on the web/i.test(text)) faults.push('README.md says there is no web version');
  return faults;
}

const ONLINE = 'https://bob-arpg.vercel.app';
// The other game has its own page; this one neither links to it nor names it.
const OTHER_GAME = /model[ -]?trains/i;

function onlineFaults(project) {
  const text = project.read('README.md');
  const first = headings(text).find((h) => h.level === 2)?.words;
  if (first !== 'Play online') return [`the first section is "${first}", not "Play online"`];
  const section = text.slice(text.indexOf('\n## Play online') + 1).split(/\n## /)[0];
  const faults = section.includes(ONLINE) ? [] : [`"Play online" does not hold ${ONLINE}`];
  for (const at of new Set(text.match(/https:\/\/[a-z0-9.-]+\.vercel\.app/gi))) {
    if (at !== ONLINE) faults.push(`README.md holds another game's address, ${at}`);
  }
  if (OTHER_GAME.test(text)) faults.push('README.md names the other game');
  return faults;
}

// --- no long list of programs -----------------------------------------------

const MOST_IN_A_ROW = 20;
// A program and its version or versions, as `brew list --versions` writes them.
const VERSIONED = /^[a-z0-9][a-z0-9@._+-]* [a-z]?\d[A-Za-z0-9._+-]*(?: \d[A-Za-z0-9._+-]*)*$/;

function listFaults(project) {
  const faults = [];
  for (const path of project.files.filter((f) => f.endsWith('.md'))) {
    let fenced = false;
    let run = 0;
    let longest = 0;
    for (const line of project.read(path).split('\n')) {
      if (/^\s*(```|~~~)/.test(line)) {
        fenced = !fenced;
        run = 0;
      } else if (fenced && VERSIONED.test(line.trim())) {
        run += 1;
        longest = Math.max(longest, run);
      } else {
        run = 0;
      }
    }
    if (longest > MOST_IN_A_ROW) faults.push(`${path} lists ${longest} programs with their versions in a row`);
  }
  return faults;
}

// --- nothing private --------------------------------------------------------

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

test('readme: the pictures are PNGs and one GIF, small enough and all shown', () => {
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

// A GIF of a few bytes: its size, its frames of one pixel each and how often it
// repeats (null: it says nothing, so it plays once).
function gif({ width = 744, height = 684, frames = 48, delay = 12, repeats = 0, pad = 0 } = {}) {
  const two = (n) => [n & 255, n >> 8];
  const out = [...Buffer.from('GIF89a'), ...two(width), ...two(height), 0x80, 0, 0, 0, 0, 0, 255, 255, 255];
  if (repeats !== null) out.push(0x21, 0xff, 11, ...Buffer.from('NETSCAPE2.0'), 3, 1, ...two(repeats), 0);
  for (let i = 0; i < frames; i += 1) {
    out.push(0x21, 0xf9, 4, 0, ...two(delay), 0, 0);
    out.push(0x2c, 0, 0, 0, 0, 1, 0, 1, 0, 0, 2, 2, 0x44, 0x01, 0);
  }
  // A long comment, to make it as big as wanted.
  if (pad) {
    out.push(0x21, 0xfe);
    for (let left = pad; left > 0; left -= 255) out.push(255, ...Array(255).fill(32));
    out.push(0);
  }
  return Buffer.from([...out, 0x3b]);
}

const moving = (bytes, name = ANIMATION, page = `![The frames of Bob, one by one](${name})`) => pictureFaults(planted({
  'README.md': page, ...(bytes ? { [name]: bytes } : {}),
})).filter((fault) => !/^there are \d+ pictures/.test(fault));

test('readme: a GIF is read for its size, frames, delays and repeats', () => {
  const got = readGif(gif({ frames: 2, delay: 100 }));
  assert.deepEqual(got, { width: 744, height: 684, repeats: 0, frames: [{ delay: 100 }, { delay: 100 }] });
  assert.equal(readGif(gif({ repeats: null })).repeats, null);
  const good = gif({ frames: 2 });
  for (let end = 0; end < good.length; end += 1) assert.throws(() => readGif(good.subarray(0, end)), `cut at ${end}`);
  assert.throws(() => readGif(Buffer.concat([good.subarray(0, -1), Buffer.from([0x99, 0x3b])])), /unknown/);
});

test('readme planted: the named animation is taken when right in every way', () => {
  assert.deepEqual(moving(gif()), []);
});

test('readme planted: what is wrong with the animation, each in its own words', () => {
  const png = Buffer.concat([PNG, Buffer.alloc(20)]);
  const wrong = [
    [png, /frame-by-frame\.gif is not a GIF that can be read/],
    [gif().subarray(0, 200), /cut short/],
    [gif({ frames: 1 }), /has 1 frames, not 48/],
    [gif({ repeats: 1 }), /does not repeat for ever/],
    [gif({ delay: 9 }), /48 frames shorter than 0\.1 s/],
    [gif({ width: 743 }), /is 743 by 684, not 744 by 684/],
    [gif({ pad: 900_000 }), /bytes, over 900000/],
    [null, /frame-by-frame\.gif is missing/],
  ];
  for (const [bytes, words] of wrong) {
    const faults = moving(bytes);
    assert.equal(faults.length, 1, faults.join(' | '));
    assert.match(faults[0], words);
  }
  assert.match(moving(gif(), ANIMATION, 'No picture.').join(), /frame-by-frame\.gif is not on the front page/);
});

test('readme planted: a good GIF under any other name is still not a PNG', () => {
  assert.match(moving(gif(), 'docs/pictures/other.gif').join('\n'), /other\.gif is not a PNG/);
});

test('readme: every line of "Frame by frame" names a check that exists', () => {
  assert.deepEqual(frameFaults(real), []);
});

test('readme planted: no section, no picture, no command, no script and no case', () => {
  const faults = (page) => frameFaults(planted({
    'README.md': page,
    'tools/check-a.mjs': 'await runCase({ feet, open: opened }, \'check-a.mjs\', OUT);',
  }));
  const shown = `## Frame by frame\n\n![Four boxes of Bob](${ANIMATION})\n\n`;
  assert.match(faults('## Another\n').join(), /no section/);
  assert.match(faults('## Frame by frame\n\n- **A:** `node tools/check-a.mjs feet`\n').join(), /does not show/);
  assert.match(faults(`${shown}- **A:** nothing named.\n\n## B\n`).join(), /names no command/);
  assert.match(faults(`${shown}- **A:** \`node tools/check-b.mjs feet\`\n`).join(), /check-b\.mjs does not exist/);
  assert.match(faults(`${shown}- **A:** \`node tools/check-a.mjs hop\`\n`).join(), /has no case "hop"/);
  assert.deepEqual(faults(`${shown}- **A:** on\n  two lines. \`node tools/check-a.mjs open\`\n- **B:**\n`
    + '  `node tools/check-a.mjs feet`\n\nAfter.\n'), []);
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

test('readme: every badge leads somewhere or says why not, and Blood is the pinned one', () => {
  assert.deepEqual(badgeFaults(real), []);
});

test('readme planted: a badge with no link, one with no words and an old Blood', () => {
  const badge = (name) => `https:/${'/'}img.shields.io/badge/${name}`;
  const faults = badgeFaults(planted({
    'README.md': `![A badge that leads nowhere](${badge('a-b-555')})\n`
      + `[![](${badge('Blood-0.0.1-555')})](docs/a.md)\n![Drawn with WebGL2](${badge('c-d-555')})`,
    'workspace.blood': 'toolchain: "0.0.26"',
  })).join('\n');
  assert.match(faults, /"A badge that leads nowhere" has no link/);
  assert.match(faults, /no words/);
  assert.match(faults, /Blood badge says 0\.0\.1; workspace\.blood pins 0\.0\.26/);
  assert.doesNotMatch(faults, /WebGL2/);
});

test('readme: the contents reach their headings and the web version is not denied', () => {
  assert.deepEqual(sectionFaults(real), []);
});

test('readme planted: a contents entry to nowhere and a denied web version', () => {
  const faults = sectionFaults(planted({
    'README.md': '## Contents\n\n- [Here](#the-same-run-every-time)\n- [Gone](#gone)\n\n'
      + '## The same run, every time\n\nThere is no version to play on the web.\n',
  }));
  assert.equal(faults.length, 2);
  assert.match(faults.join('\n'), /#gone reaches no heading/);
  assert.match(faults.join('\n'), /no web version/);
  assert.match(sectionFaults(planted({ 'README.md': '## A\n' })).join(), /no table of contents/);
});

test('readme: "Play online" comes first and the page holds only this game', () => {
  assert.deepEqual(onlineFaults(real), []);
});

test('readme planted: another first section, this game missing and not only this game', () => {
  const page = (body) => onlineFaults(planted({ 'README.md': body })).join('\n');
  const right = `## Play online\n\n${ONLINE}\n`;
  assert.match(page('# T\n\n## What it is\n\n## Play online\n'), /first section is "What it is"/);
  assert.match(page(`## Play online\n\n## B\n${ONLINE}\n`), /does not hold .*bob-arpg/);
  assert.match(page(`${right}\n## B\nhttps://another-made-up-game.vercel.app\n`), /address, .*another-made-up-game/);
  assert.match(page(`${right}\n## B\nModel Trains is also a game.\n`), /names the other game/);
  assert.equal(page(right), '');
});

test('readme: no Markdown file holds a long list of programs', () => {
  assert.deepEqual(listFaults(real), []);
});

test('readme planted: a list of 21 programs, not one of 20 or one outside a fence', () => {
  const list = (n) => Array.from({ length: n }, (_, i) => `program-${i} 1.${i}.0`).join('\n');
  const faults = listFaults(planted({
    'a.md': `\`\`\`\n${list(19)}\nx264 r3222\nsqlite 3.54.1 3.55.0\n\`\`\`\n`,
    'b.md': `\`\`\`\n${list(20)}\n\`\`\`\n`,
    'c.md': list(30),
    'd.txt': `\`\`\`\n${list(30)}\n\`\`\`\n`,
  }));
  assert.equal(faults.length, 1);
  assert.match(faults[0], /a\.md lists 21 programs/);
});
