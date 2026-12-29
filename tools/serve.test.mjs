// The local server: only its own folder, the right types, this Mac only.
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { PLAY_PORT, serve } from './serve.mjs';

let folder;
let server;

before(async () => {
  folder = mkdtempSync(join(tmpdir(), 'serve-'));
  mkdirSync(join(folder, 'web'));
  writeFileSync(join(folder, 'web', 'index.html'), '<p>page</p>');
  writeFileSync(join(folder, 'web', 'game.wasm'), 'wasm');
  writeFileSync(join(folder, 'secret.txt'), 'secret');
  symlinkSync(join(folder, 'secret.txt'), join(folder, 'web', 'link.txt'));
  server = await serve(join(folder, 'web'));
});

after(() => {
  server.close();
  rmSync(folder, { recursive: true, force: true });
});

// http.request sends the path as written; fetch would tidy the dots away.
function get(path, method = 'GET') {
  return new Promise((done, failed) => {
    const port = server.address().port;
    request({ host: '127.0.0.1', port, path, method }, (res) => {
      let body = '';
      res.on('data', (chunk) => { body += chunk; });
      res.on('end', () => done({ status: res.statusCode, type: res.headers['content-type'], body }));
    }).on('error', failed).end();
  });
}

test('it listens on this Mac only', () => {
  assert.equal(server.address().address, '127.0.0.1');
});

test('it serves the page and the wasm with the right type', async () => {
  const page = await get('/?bodies=5');
  assert.equal(page.status, 200);
  assert.match(page.type, /^text\/html/);
  assert.equal(page.body, '<p>page</p>');
  const wasm = await get('/game.wasm');
  assert.equal(wasm.type, 'application/wasm');
});

test('it refuses a path outside its folder', async () => {
  for (const path of ['/../secret.txt', '/%2e%2e/secret.txt', '/..%2fsecret.txt',
    '/a/../../secret.txt', '//etc/hosts', '/link.txt', '/%00', '/%']) {
    const got = await get(path);
    assert.ok([400, 403, 404].includes(got.status), `${path} gave ${got.status}`);
    assert.doesNotMatch(got.body, /secret/);
  }
});

test('playing has one fixed port, so that the counts stay', () => {
  assert.equal(PLAY_PORT, 8377);
});

test('it only reads', async () => {
  assert.equal((await get('/index.html', 'POST')).status, 405);
  assert.equal((await get('/nothing.js')).status, 404);
});
