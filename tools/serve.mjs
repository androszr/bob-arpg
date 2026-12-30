// The local server: build/web/, on 127.0.0.1 only, reading only. Node's own
// modules and nothing else.
//
//   node tools/serve.mjs          serve and print the address
//   node tools/serve.mjs --open   also open it in Chrome with the profile kept
//                                 for playing, and stop when that Chrome is quit
//
// Playing uses one fixed port, because the browser's storage (the counts)
// belongs to the port. The checks take any free port and a throwaway profile.
import { readFile, realpath } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.wasm': 'application/wasm',
  '.png': 'image/png',
};

// The file a request may read, or null. Links are followed before the check.
async function inside(root, url) {
  let path;
  try {
    path = decodeURIComponent(url.split('?')[0]);
  } catch {
    return null;
  }
  if (!path.startsWith('/') || path.includes('\0')) return null;
  try {
    const found = await realpath(join(root, path === '/' ? 'index.html' : path));
    return found.startsWith(root + sep) ? found : null;
  } catch {
    return null;
  }
}

export const PLAY_PORT = 8377;
// Kept between plays, so that the counts add up. Git-ignored.
const PLAY_PROFILE = fileURLToPath(new URL('../user-data/play-profile', import.meta.url));

export async function serve(folder, port = 0) {
  const root = await realpath(folder);
  const server = createServer(async (request, response) => {
    const reply = (status, type, body) => {
      response.writeHead(status, {
        'content-type': type,
        'content-length': Buffer.byteLength(body),
        'cache-control': 'no-store',
        'x-content-type-options': 'nosniff',
      });
      response.end(request.method === 'HEAD' ? undefined : body);
    };
    const refuse = (status) => reply(status, 'text/plain; charset=utf-8', 'no\n');
    // Another name pointed at this address is not us.
    if (request.headers.host !== `127.0.0.1:${server.address().port}`) return refuse(403);
    if (request.method !== 'GET' && request.method !== 'HEAD') return refuse(405);
    const file = await inside(root, request.url);
    if (!file) return refuse(404);
    try {
      return reply(200, TYPES[extname(file)] ?? 'application/octet-stream', await readFile(file));
    } catch {
      return refuse(404);
    }
  });
  await new Promise((done, failed) => {
    server.once('error', failed);
    server.listen(port, '127.0.0.1', done);
  });
  return server;
}

export const address = (server) => `http://127.0.0.1:${server.address().port}/`;

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const server = await serve(fileURLToPath(new URL('../build/web', import.meta.url)), PLAY_PORT)
    .catch((error) => {
      console.error(`serve: port ${PLAY_PORT} is not free (${error.code}). Is the game already being served?`);
      process.exit(1);
    });
  console.log(`serving build/web at ${address(server)}`);
  if (process.argv.includes('--open')) {
    console.log(`counts at ${address(server)}counts.html (open it in the game's own Chrome window)`);
    const { startChrome } = await import('./chrome.mjs');
    // This is a person playing, so the only Chrome we start that may be heard.
    const chrome = await startChrome({
      window: 'play', sound: true, profile: PLAY_PROFILE, args: ['--window-size=1600,1000'],
    });
    try {
      await chrome.goto(address(server));
      console.log('quit that Chrome (Command-Q), or press Control-C here, to stop');
      await chrome.gone;
    } finally {
      await chrome.close();
      server.close();
    }
  }
}
