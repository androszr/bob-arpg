// tools/shares.mjs: how much of the game is written in what, for the front page.
//
//   node tools/shares.mjs
//
// Counted: non-empty lines of the tracked files in src/ and web/. Left out:
// comment lines, tests, Bob's pictures, documents, tools/, and vendor/blood-web,
// which is counted by itself.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const LABELS = { blood: 'Blood', javascript: 'JavaScript', page: 'Page and style' };

const KINDS = [
  ['blood', /\.blood$/, ['//']],
  ['javascript', /\.m?js$/, ['//', '/*']],
  ['page', /\.(html|css)$/, ['/*', '<!--']],
];
const CLOSERS = { '/*': '*/', '<!--': '-->' };
const isTest = (path) => /\.test\.mjs$|_tests\.blood$/.test(path);

// The lines that hold something other than a comment.
function count(text, openers) {
  let closer = null;
  let lines = 0;
  for (const raw of text.split('\n')) {
    let line = raw.trim();
    if (closer) {
      const end = line.indexOf(closer);
      if (end < 0) continue;
      line = line.slice(end + closer.length).trim();
      closer = null;
    }
    const opener = openers.find((o) => line.startsWith(o));
    if (opener === '//') continue;
    if (opener) {
      const end = line.indexOf(CLOSERS[opener], opener.length);
      if (end < 0) {
        closer = CLOSERS[opener];
        continue;
      }
      line = line.slice(end + CLOSERS[opener].length).trim();
    }
    if (line) lines += 1;
  }
  return lines;
}

export function shares(project) {
  const lines = { blood: 0, javascript: 0, page: 0 };
  let vendor = 0;
  for (const path of project.files) {
    const kind = KINDS.find(([, pattern]) => pattern.test(path));
    if (!kind || isTest(path)) continue;
    const [name, , openers] = kind;
    if (path.startsWith('vendor/')) vendor += count(project.read(path), openers);
    else if (/^(src|web)\//.test(path)) lines[name] += count(project.read(path), openers);
  }
  const all = Object.values(lines).reduce((a, b) => a + b, 0);
  const percent = Object.fromEntries(Object.entries(lines)
    .map(([name, n]) => [name, all ? Math.round((100 * n) / all) : 0]));
  return { lines, percent, vendor };
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = fileURLToPath(new URL('..', import.meta.url));
  const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' });
  const got = shares({
    files: git('ls-files', '-z').split('\0').filter((path) => path && existsSync(root + path)),
    read: (path) => readFileSync(root + path, 'utf8'),
  });
  for (const [name, label] of Object.entries(LABELS)) {
    console.log(`${label}: ${got.percent[name]}% (${got.lines[name]} lines)`);
  }
  console.log(`vendor/blood-web, by itself: ${got.vendor} lines`);
  console.log(`at commit ${git('rev-parse', '--short', 'HEAD').trim()}`);
}
