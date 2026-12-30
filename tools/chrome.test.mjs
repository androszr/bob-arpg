// Waiting on a Chrome that may end, and that the checks' Chrome is silent and
// never takes the screen or the keyboard by itself. No Chrome is started here.
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { chromeArgs, prepareProfile, screenAsked, shutDown, TAKE_SCREEN, unlessGone, windowFor } from './chrome.mjs';

const never = new Promise(() => {});

test('waiting for a page fails when Chrome ends first', async () => {
  await assert.rejects(unlessGone(never, Promise.resolve()), /Chrome has ended/);
});

test('waiting for a page gives its answer while Chrome runs', async () => {
  assert.equal(await unlessGone(Promise.resolve('loaded'), never), 'loaded');
});

// A kept Chrome that is killed loses its latest storage. The real thing, with
// signals to the whole process group, is `node tools/play_check.mjs keep`.
function fakeChrome({ closes, reachable = true }) {
  const did = [];
  let leave;
  const gone = new Promise((done) => { leave = done; });
  return {
    did,
    gone,
    ask: () => {
      if (!reachable) return false;
      did.push('asked');
      if (closes) setTimeout(() => { did.push('gone'); leave(); }, 5);
      return true;
    },
    kill: () => { did.push('kill'); leave(); },
  };
}

test('a Chrome asked to close is gone before any kill', async () => {
  const chrome = fakeChrome({ closes: true });
  await shutDown({ ...chrome, ms: 2000 });
  assert.deepEqual(chrome.did, ['asked', 'gone', 'kill']);
});

test('a Chrome that stays, or cannot be asked, is killed', async () => {
  const stays = fakeChrome({ closes: false });
  await shutDown({ ...stays, ms: 10 });
  assert.deepEqual(stays.did, ['asked', 'kill']);
  const unreachable = fakeChrome({ closes: false, reachable: false });
  await shutDown({ ...unreachable, ms: 10 });
  assert.deepEqual(unreachable.did, ['kill']);
});

// A check nobody asked to hear makes no sound, with a window or without.
test('Chrome is muted unless sound is asked for', () => {
  for (const window of [null, 'play', 'measure']) {
    for (const profile of ['/a/kept/profile', '/a/throwaway/profile']) {
      const given = { window, profile, args: ['--window-size=1,1'] };
      assert.ok(chromeArgs(given).includes('--mute-audio'), `window ${window}, ${profile}`);
      assert.ok(chromeArgs({ ...given, sound: false }).includes('--mute-audio'));
      assert.ok(!chromeArgs({ ...given, sound: true }).includes('--mute-audio'));
    }
  }
  assert.ok(chromeArgs().includes('--mute-audio'));
});

const [HIDDEN, ...NO_KEYCHAIN] = ['--headless=new', '--use-mock-keychain', '--password-store=basic'];

test('every start is hidden unless a window is asked for by name', () => {
  for (const profile of ['/a/kept/profile', '/a/throwaway/profile']) {
    for (const sound of [true, false]) {
      const hidden = [{}, { window: null }, { window: true }, { window: 'other' }, { headless: false }];
      for (const given of hidden) {
        assert.ok(chromeArgs({ ...given, sound, profile }).includes(HIDDEN), JSON.stringify(given));
      }
      for (const window of ['play', 'measure']) {
        assert.ok(!chromeArgs({ window, sound, profile }).includes(HIDDEN), window);
      }
    }
  }
  assert.ok(chromeArgs().includes(HIDDEN));
  for (const flag of NO_KEYCHAIN) assert.ok(chromeArgs().includes(flag), flag);
});

test('a window needs its word in the command that was typed', () => {
  assert.equal(windowFor(null, []), null);
  assert.equal(windowFor(undefined, ['node', 'a', '--open', TAKE_SCREEN]), null);
  assert.equal(windowFor('play', ['node', 'serve', '--open']), 'play');
  assert.equal(windowFor('measure', ['node', 'check', 'smooth', TAKE_SCREEN]), 'measure');
  assert.throws(() => windowFor('play', ['node', 'serve']), /--open/);
  assert.throws(() => windowFor('play', ['node', 'serve', TAKE_SCREEN]), /--open/);
  assert.throws(() => windowFor('measure', ['node', 'check']), new RegExp(TAKE_SCREEN));
  assert.throws(() => windowFor('measure', ['node', 'check', '--open']), new RegExp(TAKE_SCREEN));
  assert.throws(() => windowFor('other', ['node', '--open', TAKE_SCREEN]), /window/);
  assert.throws(() => windowFor(true, ['node', '--open', TAKE_SCREEN]), /window/);
});

test('the screen is asked for by the whole word and nothing beside it', () => {
  assert.equal(screenAsked([]), false);
  assert.equal(screenAsked([TAKE_SCREEN]), true);
  for (const args of [['--take-screen'], [TAKE_SCREEN, 'x'], ['x'], [TAKE_SCREEN, TAKE_SCREEN]]) {
    assert.throws(() => screenAsked(args), /only/, JSON.stringify(args));
  }
});

// The starts that would be heard: asking for sound anywhere but in the command
// that opens the game for a person, or naming Chrome itself, and so starting it
// some other way than through tools/chrome.mjs.
function loudStarts(project) {
  const faults = [];
  for (const path of project.files.filter((f) => /^(tools|web)\/.*\.(mjs|sh)$/.test(f))) {
    if (path === 'tools/chrome.test.mjs') continue;
    const text = project.read(path);
    if (path !== 'tools/serve.mjs' && /\bsound\s*:\s*true\b/.test(text)) faults.push(`${path} asks for sound`);
    if (path !== 'tools/chrome.mjs' && /google[\\ -]*chrome|chromium/i.test(text)) {
      faults.push(`${path} names Chrome's program`);
    }
  }
  return faults;
}

const ROOT = fileURLToPath(new URL('..', import.meta.url));

test('only playing asks for sound, and only tools/chrome.mjs starts Chrome', () => {
  const files = ['tools', 'web'].flatMap((folder) => readdirSync(ROOT + folder, { recursive: true })
    .map((name) => `${folder}/${name}`));
  assert.ok(files.includes('tools/serve.mjs') && files.includes('tools/play.sh'));
  assert.deepEqual(loudStarts({ files, read: (path) => readFileSync(ROOT + path, 'utf8') }), []);
});

test('planted: a check with sound, and checks that start Chrome themselves', () => {
  const planted = {
    'tools/check-new.mjs': 'await startChrome({ sound: true })',
    'tools/own.mjs': "spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome')",
    'tools/own.sh': 'open -a Google\\ Chrome "$url"',
    'web/own.test.mjs': "spawn('chromium')",
    'tools/serve.mjs': 'await startChrome({ sound: true })',
  };
  assert.deepEqual(loudStarts({ files: Object.keys(planted), read: (path) => planted[path] }), [
    'tools/check-new.mjs asks for sound',
    "tools/own.mjs names Chrome's program",
    "tools/own.sh names Chrome's program",
    "web/own.test.mjs names Chrome's program",
  ]);
});

// What would take the screen or the keyboard: asking for a window anywhere but
// where it belongs, pulling one to the front, handing on the word that allows
// it, starting the game to play, or having macOS open or drive something.
// Comments are not read. A net, not a proof: startChrome also refuses.
const STARTS = String.raw`\b(?:spawn|spawnSync|exec|execSync|execFile|execFileSync|fork)\s*\(`;
function screenTakers(project) {
  const faults = [];
  const files = project.files.filter((f) => /^(tools|web)\/.*\.(mjs|sh)$|^\.github\/workflows\/.*\.yml$/.test(f));
  for (const path of files) {
    if (path === 'tools/chrome.test.mjs') continue;
    const script = path.endsWith('.mjs');
    const comment = script ? /^\s*\/\// : /^\s*#/;
    const text = project.read(path).split('\n').filter((line) => !comment.test(line)).join('\n');
    const fault = (what, found) => { if (found) faults.push(`${path} ${what}`); };
    const inChrome = path === 'tools/chrome.mjs';
    fault('uses the option headless', !inChrome && /(?<![-\w])headless\b/.test(text));
    fault('asks for the playing window', path !== 'tools/serve.mjs' && /\bwindow\s*:\s*(['"`])play\1/.test(text));
    fault('asks for the measuring window', !['tools/smooth.mjs', 'tools/measure.mjs'].includes(path)
      && /\bwindow\s*:\s*(['"`])measure\1/.test(text));
    fault('brings a window forward or makes one',
      !inChrome && /\b(bringToFront|activateTarget|setWindowBounds|createTarget)\b/.test(text));
    fault('writes out the word that takes the screen', !inChrome && text.includes(TAKE_SCREEN));
    fault('hands on the word that takes the screen', new RegExp(`${STARTS}[^;]*\\bTAKE_SCREEN\\b`).test(text));
    fault('starts the game to play', path !== 'tools/play.sh' && (
      /serve\.mjs['"`]?[\s,[\]'"`]*--open/.test(text)
      || (script ? new RegExp(`${STARTS}[^;]*\\bplay\\.sh\\b`).test(text) : /\bplay\.sh\b/.test(text))));
    fault('runs osascript', /\bosascript\b/.test(text));
    fault("runs macOS's open command", script
      ? new RegExp(`${STARTS}\\s*['"\`](\\/usr\\/bin\\/)?open(['"\`]|\\s)`).test(text)
      : /(^\s*|[;&|(]\s*|\brun:\s*)(\/usr\/bin\/)?open\s/m.test(text));
  }
  return faults;
}

const read = (path) => readFileSync(ROOT + path, 'utf8');

test('nothing in the project takes the screen by itself', () => {
  const files = ['tools', 'web', '.github/workflows'].flatMap((folder) => readdirSync(ROOT + folder, { recursive: true })
    .map((name) => `${folder}/${name}`));
  assert.ok(files.includes('tools/serve.mjs') && files.includes('.github/workflows/deploy.yml'));
  assert.deepEqual(screenTakers({ files, read }), []);
});

test('planted: one of each way to take the screen, and a plain hidden check', () => {
  const planted = {
    'tools/a.mjs': 'await startChrome({ headless: false })',
    'tools/b.mjs': "await startChrome({ window: 'play' })",
    'tools/c.mjs': "await startChrome({ window: 'measure' })",
    'tools/d.mjs': "await chrome.send('Page.bringToFront')",
    'tools/e.sh': `node tools/check-feel.mjs smooth ${TAKE_SCREEN}`,
    'tools/f.mjs': "spawnSync(process.execPath, ['tools/check-feel.mjs',\n  'smooth', TAKE_SCREEN]);",
    'tools/g.mjs': "spawn(process.execPath, ['tools/serve.mjs', '--open'])",
    'tools/h.sh': 'bash tools/play.sh',
    'tools/i.mjs': "execFileSync('/usr/bin/osascript', ['-e', 'x'])",
    'web/j.mjs': "spawn('open', [url])",
    '.github/workflows/k.yml': '      - run: open build/web/index.html',
    'tools/plain.mjs': "// window: 'play', bringToFront\nconst chrome = await startChrome({ args: [] });",
  };
  assert.deepEqual(screenTakers({ files: Object.keys(planted), read: (path) => planted[path] }), [
    'tools/a.mjs uses the option headless',
    'tools/b.mjs asks for the playing window',
    'tools/c.mjs asks for the measuring window',
    'tools/d.mjs brings a window forward or makes one',
    'tools/e.sh writes out the word that takes the screen',
    'tools/f.mjs hands on the word that takes the screen',
    'tools/g.mjs starts the game to play',
    'tools/h.sh starts the game to play',
    'tools/i.mjs runs osascript',
    "web/j.mjs runs macOS's open command",
    ".github/workflows/k.yml runs macOS's open command",
  ]);
});

// A check's Chrome reaches nothing but this Mac (tools/check-network.mjs proves
// it by a recording of its connections); this keeps the rule where it is.
const RULE = '--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1';
const OTHER = '--host-resolver-rules=MAP * 192.0.2.1';
const lastRule = (list) => list.filter((a) => a.startsWith('--host-resolver-rules')).at(-1);

test('every start but playing finds no address but this Mac, whatever else it is given', () => {
  const starts = [{}, { window: null }, { window: 'measure' }, { window: true }, { window: 'other' }, { window: 'Play' }];
  for (const profile of ['/a/kept/profile', '/a/throwaway/profile']) {
    for (const sound of [true, false]) {
      for (const args of [[], ['--window-size=1,1'], [OTHER]]) {
        for (const given of starts) {
          const list = chromeArgs({ ...given, sound, profile, args });
          assert.equal(lastRule(list), RULE, JSON.stringify({ ...given, args }));
        }
      }
    }
  }
  assert.equal(lastRule(chromeArgs()), RULE);
});

// A proxy on this Mac would look the outside names up itself. Chrome obeys
// --no-proxy-server over a proxy address or script, in either order (tried).
test('every start but playing uses no proxy, whatever else it is given', () => {
  for (const args of [[], ['--proxy-server=127.0.0.1:9'], ['--proxy-pac-url=data:,x']]) {
    for (const window of [null, 'measure', 'other']) {
      const list = chromeArgs({ window, profile: '/p', args });
      assert.ok(list.includes('--no-proxy-server'), `${window} ${args}`);
      assert.ok(list.lastIndexOf('--no-proxy-server') > list.indexOf(args[0] ?? '--no-pings'));
    }
  }
});

// After a page fails to load, Chrome asks outside DNS servers why, past the
// rule, unless its profile says not to.
function inFolder(work) {
  const build = fileURLToPath(new URL('../build/', import.meta.url));
  mkdirSync(build, { recursive: true });
  const folder = mkdtempSync(`${build}prefs-test-`);
  try {
    work(folder);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}
const prefs = (profile) => JSON.parse(readFileSync(`${profile}/Default/Preferences`, 'utf8'));

test('every profile but the playing one is told not to ask why a page failed', () => inFolder((folder) => {
  for (const window of [null, 'measure']) {
    const profile = `${folder}/new-${window}`;
    prepareProfile(profile, window, folder);
    assert.deepEqual(prefs(profile), { alternate_error_pages: { enabled: false } });
  }
  const kept = `${folder}/kept`;
  mkdirSync(`${kept}/Default`, { recursive: true });
  writeFileSync(`${kept}/Default/Preferences`,
    JSON.stringify({ other: [1], alternate_error_pages: { enabled: true, more: 2 } }));
  prepareProfile(kept, null, folder);
  assert.deepEqual(prefs(kept), { other: [1], alternate_error_pages: { enabled: false, more: 2 } });
  writeFileSync(`${kept}/Default/Preferences`, 'not json');
  assert.throws(() => prepareProfile(kept, null, folder), SyntaxError);
  assert.equal(readFileSync(`${kept}/Default/Preferences`, 'utf8'), 'not json');
}));

test('the playing profile is never written, and a check cannot use a profile outside build/', () => inFolder((folder) => {
  const outside = `${folder}/play`;
  prepareProfile(outside, 'play', `${folder}/build/`);
  assert.equal(existsSync(outside), false);
  for (const profile of [outside, `${folder}/build/../play`, `${folder}/build-other`]) {
    assert.throws(() => prepareProfile(profile, null, `${folder}/build/`), /under build/, profile);
  }
  assert.equal(existsSync(outside), false);
}));

test('the profile is prepared before Chrome is started', () => {
  const start = read('tools/chrome.mjs').split('export async function startChrome')[1];
  const prepared = start.indexOf('prepareProfile(profile, shown)');
  assert.ok(prepared > 0 && prepared < start.indexOf('spawn(CHROME'));
});

// Written out as it was before the rule, so that the window a person plays in
// cannot gain or lose a switch unnoticed.
test('the playing window is started with exactly what it was started with before', () => {
  const before = (profile, middle) => [
    `--user-data-dir=${profile}`,
    '--remote-debugging-port=0',
    '--use-mock-keychain',
    '--password-store=basic',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-background-networking',
    '--disable-component-update',
    '--disable-sync',
    '--disable-default-apps',
    '--disable-breakpad',
    '--no-pings',
    ...middle,
    'about:blank',
  ];
  assert.deepEqual(chromeArgs({ window: 'play', sound: true, profile: '/p', args: ['--window-size=1600,1000'] }),
    before('/p', ['--window-size=1600,1000']));
  assert.deepEqual(chromeArgs({ window: 'play', profile: '/p' }), before('/p', ['--mute-audio']));
});

// Another switch of this kind, anywhere else, would undo or replace the rule.
function ruleChangers(project) {
  return project.files
    .filter((path) => !['tools/chrome.mjs', 'tools/chrome.test.mjs'].includes(path))
    .filter((path) => /host-resolver-rules|host-rules|proxy-server|proxy-pac-url/i.test(project.read(path)))
    .map((path) => `${path} changes where Chrome may go`);
}

test('only tools/chrome.mjs says where Chrome may go', () => {
  const files = ['tools', 'web'].flatMap((folder) => readdirSync(ROOT + folder, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => `${entry.parentPath}/${entry.name}`.slice(ROOT.length)));
  assert.ok(files.includes('tools/serve.mjs') && files.includes('web/index.html'), files.join(' '));
  assert.deepEqual(ruleChangers({ files, read }), []);
});

test('planted: each way to replace the rule or go round it', () => {
  const planted = {
    'tools/a.mjs': "startChrome({ args: ['--host-resolver-rules=MAP * 192.0.2.1'] })",
    'tools/b.mjs': "startChrome({ args: ['--host-rules=MAP a b'] })",
    'tools/c.sh': 'x --proxy-server=192.0.2.1:80',
    'web/d.js': "const a = '--proxy-pac-url=x';",
    'tools/plain.mjs': 'await startChrome()',
    'tools/chrome.mjs': "'--host-resolver-rules=x'",
  };
  assert.deepEqual(ruleChangers({ files: Object.keys(planted), read: (path) => planted[path] }), [
    'tools/a.mjs changes where Chrome may go',
    'tools/b.mjs changes where Chrome may go',
    'tools/c.sh changes where Chrome may go',
    'web/d.js changes where Chrome may go',
  ]);
});

// A Chrome without a log can reach out unseen, and only a page that fails to
// load shows whether Chrome then asks outside DNS servers.
function unrecorded(text) {
  const faults = [];
  const starts = [...text.matchAll(/startChrome\(([^;]*)/g)];
  if (starts.length === 0 || !starts.every(([, given]) => given.includes('--log-net-log='))) {
    faults.push('a Chrome is started without its connection log');
  }
  if (!/goto\(\s*NOBODY/.test(text) || !/wait\(PROBE_MS\)/.test(text) || !/PROBE_MS = 1[2-9]000\b/.test(text)) {
    faults.push('no page is left failed long enough for Chrome to ask why');
  }
  return faults;
}

test('the network check records every Chrome it starts, a failed page among them', () => {
  const text = read('tools/check-network.mjs').replace(/^import .*$/gm, '');
  assert.deepEqual(unrecorded(text), []);
});

test('planted: an unrecorded Chrome, and no failed page', () => {
  assert.deepEqual(unrecorded('const chrome = await startChrome();\nawait chrome.goto(base);'), [
    'a Chrome is started without its connection log',
    'no page is left failed long enough for Chrome to ask why',
  ]);
});

test('playing stays visible and heard', () => {
  const start = read('tools/serve.mjs').match(/startChrome\(\{[\s\S]*?\}\)/)?.[0] ?? '';
  assert.match(start, /window: 'play'/);
  assert.match(start, /sound: true/);
  assert.match(read('tools/play.sh').trimEnd(), /serve\.mjs --open$/);
});
