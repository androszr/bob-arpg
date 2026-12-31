// tools/public.mjs: the public copy of the game.
//
//   node tools/public.mjs        lays build/public/ out from build/web/
//   node tools/public.mjs live   compares the public address with that copy
//
// The layout is what `vercel deploy --prebuilt` takes. The public address is
// read from README.md, its one home.
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SECRETS } from './private.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));

// What a player needs.
export const PUBLIC = [
  'index.html', 'page.css', 'main.js', 'gap.js', 'facts.js', 'analytics.js', 'sound.js', 'words.js',
  'settings.js', 'touch.js', 'blood-gpu.js', 'blood-web.LICENSE', 'game.wasm',
];
// The totals page: nothing links to it, and its counts are this Mac's own.
export const LEFT_OUT = ['counts.html', 'counts.css', 'counts.js'];

export const HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Content-Security-Policy': "frame-ancestors 'none'",
};

// Why build/web/ may not be published; the found text is never repeated.
function faultsOf(web) {
  if (!existsSync(web)) return ['there is no build/web/: run bash tools/build.sh'];
  const faults = readdirSync(web)
    .filter((name) => !PUBLIC.includes(name) && !LEFT_OUT.includes(name))
    .map((name) => `build/web/${name} is on neither list of tools/public.mjs; delete build/web/ and build again`);
  for (const name of PUBLIC) {
    const path = join(web, name);
    if (!existsSync(path)) faults.push(`build/web/${name} is missing`);
    else if (statSync(path).size === 0) faults.push(`build/web/${name} is empty`);
    else {
      // latin1 keeps every byte, so the program file is searched too.
      const text = readFileSync(path, 'latin1');
      for (const [what, pattern] of Object.entries(SECRETS)) {
        if (pattern.test(text)) faults.push(`build/web/${name} holds ${what}`);
      }
    }
  }
  return faults;
}

export function lay(root = ROOT) {
  const web = join(root, 'build', 'web');
  const out = join(root, 'build', 'public');
  // First, so that a refusal leaves nothing to upload.
  rmSync(out, { recursive: true, force: true });
  const faults = faultsOf(web);
  if (faults.length) throw new Error(faults.join('\n'));
  mkdirSync(join(out, 'static'), { recursive: true });
  for (const name of PUBLIC) copyFileSync(join(web, name), join(out, 'static', name));
  const config = { version: 3, routes: [{ src: '/(.*)', headers: HEADERS, continue: true }] };
  writeFileSync(join(out, 'config.json'), `${JSON.stringify(config, null, 2)}\n`);
}

// The game's addresses on the front page: where its "Play online" badge leads.
// Only the badge counts, whatever other addresses the page holds.
export function gameAddresses(readme) {
  const badge = /\[!\[Play online in your browser\]\([^)\s]*\)\]\((https:\/\/[a-z0-9-]+\.vercel\.app)\/?\)/g;
  return [...new Set([...readme.matchAll(badge)].map(([, at]) => at))];
}

// What differs between one public file and ours.
async function differences(fetch, address, path, bytes) {
  let answer;
  let body;
  try {
    answer = await fetch(`${address}${path}`, { cache: 'no-store', signal: AbortSignal.timeout(20_000) });
    body = Buffer.from(await answer.arrayBuffer());
  } catch (error) {
    return [`${path} could not be fetched: ${error.message}`];
  }
  if (answer.status !== 200) return [`${path} answers ${answer.status}`];
  const faults = [];
  if (!body.equals(bytes)) faults.push(`${path} differs from the checked file`);
  if (path.endsWith('.wasm') && answer.headers.get('content-type')?.split(';')[0].trim() !== 'application/wasm') {
    faults.push(`${path} does not arrive as application/wasm`);
  }
  for (const [name, value] of Object.entries(HEADERS)) {
    if (answer.headers.get(name) !== value) faults.push(`${path} comes without the header ${name}`);
  }
  return faults;
}

const TRIES = 7;
const BETWEEN_MS = 10_000;

// Returns the exit code.
export async function live(root = ROOT, {
  fetch = globalThis.fetch,
  wait = (ms) => new Promise((done) => setTimeout(done, ms)),
  log = console.log,
} = {}) {
  const addresses = gameAddresses(readFileSync(join(root, 'README.md'), 'utf8'));
  if (addresses.length === 0) {
    log('::notice::address not in the README yet, not checked');
    return 0;
  }
  if (addresses.length > 1) {
    log(`public.mjs: README.md gives two different addresses for the game: ${addresses.join(' and ')}`);
    return 1;
  }
  const folder = join(root, 'build', 'public', 'static');
  const names = existsSync(folder) ? readdirSync(folder) : [];
  if (!names.includes('index.html')) {
    log('public.mjs: there is no public copy to compare with: run node tools/public.mjs first');
    return 1;
  }
  const files = [...names.map((name) => [`/${name}`, name]), ['/', 'index.html']]
    .map(([path, name]) => [path, readFileSync(join(folder, name))]);
  let faults = [];
  for (let attempt = 1; attempt <= TRIES; attempt += 1) {
    if (attempt > 1) await wait(BETWEEN_MS);
    faults = (await Promise.all(files.map(([path, bytes]) => differences(fetch, addresses[0], path, bytes)))).flat();
    if (faults.length === 0) {
      log(`public.mjs: ${addresses[0]} serves the ${names.length} checked files`);
      return 0;
    }
  }
  for (const fault of faults) log(`public.mjs: ${fault}`);
  return 1;
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [what, ...rest] = process.argv.slice(2);
  if (what === 'live' && rest.length === 0) process.exitCode = await live();
  else if (what === undefined) {
    try {
      lay();
      console.log(`public.mjs: build/public/ holds ${PUBLIC.length} files and config.json`);
    } catch (error) {
      console.error(`public.mjs: ${error.message}`);
      process.exitCode = 1;
    }
  } else {
    console.error('public.mjs: use it with no argument, or with "live"');
    process.exitCode = 1;
  }
}
