// Starts the Chrome already on this Mac with a new profile under build/ (or a
// kept one, for playing), talks
// to it over its debugging port with Node's own WebSocket, and closes the
// Chrome it started and no other. A Chrome is hidden unless a window is asked
// for by name, and then only when the command that was typed holds its word.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const BUILD = fileURLToPath(new URL('../build/', import.meta.url));

const wait = (ms) => new Promise((done) => setTimeout(done, ms));

// `promise`, or an error once `gone` settles first: a Chrome that has ended sends
// no more events, so waiting for one would never finish.
export const unlessGone = (promise, gone) => Promise.race([
  promise,
  gone.then(() => { throw new Error('Chrome has ended'); }),
]);

// Asks Chrome to close and waits for it to go; `kill` is only for a Chrome that
// could not be asked, or has not gone in time. A killed Chrome loses what it has
// not yet written to its profile.
export async function shutDown({ ask, gone, kill, ms }) {
  if (ask()) {
    let timer;
    await Promise.race([gone, new Promise((done) => { timer = setTimeout(done, ms); })]);
    clearTimeout(timer);
  }
  kill();
  await gone;
}

// The word that lets a check open a window and take the screen and keyboard.
export const TAKE_SCREEN = '--take-the-screen';
// The two windows there are, and the word each needs in the command.
const WINDOWS = { play: '--open', measure: TAKE_SCREEN };

// The window to start with: none, or the one asked for when `argv` holds its
// word, so that a check cannot open one by its code alone.
export function windowFor(window, argv) {
  if (window === null || window === undefined) return null;
  if (!Object.hasOwn(WINDOWS, window)) throw new Error(`there is no window called ${window}`);
  if (!argv.includes(WINDOWS[window])) {
    throw new Error(`the ${window} window needs ${WINDOWS[window]} in the command that was typed`);
  }
  return window;
}

// Whether a check was asked to use the screen. A slip in the word stops the
// check rather than running something else.
export function screenAsked(args) {
  if (args.length === 0) return false;
  if (args.length === 1 && args[0] === TAKE_SCREEN) return true;
  throw new Error(`only ${TAKE_SCREEN} may follow, not: ${args.join(' ')}`);
}

// A check's Chrome reaches nothing but this Mac: it still tries other names and
// finds none (`tools/check-network.mjs`). The Chrome a person plays in is not
// held to this. The checks also use no proxy (`--no-proxy-server`): one on this
// Mac would look the outside names up itself. And their profile tells Chrome not
// to ask why a page failed to load, which it does past the rule (`prepareProfile`).
export const ONLY_THIS_MAC = '--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1';

// What Chrome is started with. It is muted unless `sound` is true: the page's
// sound still runs and can be counted, and the computer stays silent.
export function chromeArgs({ window = null, sound = false, profile, args = [] } = {}) {
  return [
    `--user-data-dir=${profile}`,
    '--remote-debugging-port=0',
    '--use-mock-keychain',
    '--password-store=basic',
    '--no-first-run',
    '--no-default-browser-check',
    // Chrome asks for less by itself. This alone does not keep it on this Mac.
    '--disable-background-networking',
    '--disable-component-update',
    '--disable-sync',
    '--disable-default-apps',
    '--disable-breakpad',
    '--no-pings',
    ...(sound === true ? [] : ['--mute-audio']),
    ...(window === 'play' || window === 'measure' ? [] : ['--headless=new']),
    ...args,
    // After `args`: Chrome takes the last of a repeated switch.
    ...(window === 'play' ? [] : [ONLY_THIS_MAC, '--no-proxy-server']),
    'about:blank',
  ];
}

// After a page fails to load, Chrome asks DNS servers outside this Mac why, and
// no switch of ONLY_THIS_MAC's kind holds that back; this preference does. It is
// written into every profile but the playing one, keeping what else is there. A
// check's profile must be under build/, so that the playing profile is never
// written by one.
export function prepareProfile(profile, window, build = BUILD) {
  if (window === 'play') return;
  if (!resolve(profile).startsWith(resolve(build) + sep)) {
    throw new Error(`a check's Chrome profile must be under build/, not ${profile}`);
  }
  const folder = join(profile, 'Default');
  const file = join(folder, 'Preferences');
  const kept = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
  mkdirSync(folder, { recursive: true });
  writeFileSync(file, JSON.stringify({ ...kept, alternate_error_pages: { ...kept.alternate_error_pages, enabled: false } }));
}

export async function startChrome({ window = null, sound = false, args = [], profile: kept } = {}) {
  const shown = windowFor(window, process.argv);
  mkdirSync(kept ?? BUILD, { recursive: true });
  const profile = kept ?? mkdtempSync(join(BUILD, 'chrome-profile-'));
  // A kept profile holds the port of its last run.
  if (kept) rmSync(join(kept, 'DevToolsActivePort'), { force: true });
  prepareProfile(profile, shown);
  const child = spawn(CHROME, chromeArgs({ window: shown, sound, profile, args }),
  // A kept profile's Chrome is in a process group of its own, so that Control-C
  // in the terminal reaches only us, and we close it properly.
  { stdio: 'ignore', detached: Boolean(kept) });

  let over = false;
  const gone = new Promise((done) => {
    child.once('exit', () => { over = true; done(); });
    child.once('error', () => { over = true; done(); });
  });
  const kill = () => { if (!over) child.kill('SIGKILL'); };
  const remove = () => {
    if (!kept) rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  };
  let socket;
  // Set once a kept page can be left: it then hears that it is going away, and
  // writes what it counts on leaving. Browser.close alone does not tell it.
  let leave = null;
  const ask = () => {
    if (over || socket?.readyState !== WebSocket.OPEN) return false;
    const closeBrowser = () => socket.send(JSON.stringify({ id: 0, method: 'Browser.close' }));
    if (!leave) {
      closeBrowser();
      return true;
    }
    // A page that will not be left, or a tab already closed, does not stop this.
    let timer;
    Promise.race([leave().catch(() => {}), new Promise((done) => { timer = setTimeout(done, 2000); })])
      .then(() => {
        clearTimeout(timer);
        if (!over) closeBrowser();
      });
    return true;
  };
  // Stopped from outside. A throwaway Chrome is killed at once. A kept one is
  // closed first; a repeated signal changes nothing, and the time limit ends it.
  let stopping = false;
  const interrupted = () => {
    if (!kept) {
      kill();
      remove();
      process.exit(130);
    }
    if (stopping) return;
    stopping = true;
    shutDown({ ask, gone, kill, ms: 10000 }).then(() => process.exit(130));
  };
  const SIGNALS = ['SIGINT', 'SIGTERM', 'SIGHUP'];
  process.once('exit', kill);
  for (const signal of SIGNALS) process.on(signal, interrupted);

  async function close() {
    await shutDown({ ask, gone, kill, ms: 5000 });
    socket?.close();
    process.removeListener('exit', kill);
    for (const signal of SIGNALS) process.removeListener(signal, interrupted);
    remove();
  }

  try {
    const portFile = join(profile, 'DevToolsActivePort');
    let lines = [];
    for (let tries = 0; lines.length < 2; tries += 1) {
      if (over) throw new Error('Chrome ended before it could be reached');
      if (tries > 200) throw new Error('Chrome did not open its debugging port');
      await wait(100);
      if (existsSync(portFile)) lines = readFileSync(portFile, 'utf8').trim().split('\n');
    }
    socket = new WebSocket(`ws://127.0.0.1:${lines[0]}${lines[1]}`);
    await new Promise((done, failed) => {
      socket.addEventListener('open', done, { once: true });
      socket.addEventListener('error', () => failed(new Error('cannot reach Chrome')), { once: true });
    });

    const waiting = new Map();
    const listeners = [];
    let last = 0;
    socket.addEventListener('message', ({ data }) => {
      const message = JSON.parse(data);
      if (message.id !== undefined) {
        const call = waiting.get(message.id);
        waiting.delete(message.id);
        if (!call) return;
        if (message.error) call.failed(new Error(`${call.method}: ${message.error.message}`));
        else call.done(message.result);
      } else {
        for (const listener of listeners) listener(message.method, message.params);
      }
    });
    gone.then(() => {
      for (const call of waiting.values()) call.failed(new Error('Chrome has ended'));
      waiting.clear();
    });

    let session;
    const send = (method, params = {}) => new Promise((done, failed) => {
      if (over) return failed(new Error('Chrome has ended'));
      last += 1;
      waiting.set(last, { method, done, failed });
      socket.send(JSON.stringify({ id: last, method, params, sessionId: session }));
    });

    const { targetInfos } = await send('Target.getTargets');
    const page = targetInfos.find((target) => target.type === 'page')
      ?? { targetId: (await send('Target.createTarget', { url: 'about:blank' })).targetId };
    ({ sessionId: session } = await send('Target.attachToTarget', { targetId: page.targetId, flatten: true }));

    // Everything the page says went wrong.
    const errors = [];
    listeners.push((method, params) => {
      if (method === 'Runtime.exceptionThrown') {
        errors.push(params.exceptionDetails.exception?.description ?? params.exceptionDetails.text);
      } else if (method === 'Runtime.consoleAPICalled' && ['error', 'assert'].includes(params.type)) {
        errors.push(params.args.map((a) => a.value ?? a.description).join(' '));
      } else if (method === 'Log.entryAdded' && params.entry.level === 'error') {
        errors.push(params.entry.text);
      }
    });
    await send('Runtime.enable');
    await send('Log.enable');
    await send('Page.enable');

    // The value of an expression in the page, after any promise.
    async function run(expression) {
      const { result, exceptionDetails } = await send('Runtime.evaluate', {
        expression, awaitPromise: true, returnByValue: true,
      });
      if (exceptionDetails) {
        throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
      }
      return result.value;
    }

    async function goto(url) {
      const loaded = new Promise((done) => {
        const listener = (method) => {
          if (method !== 'Page.loadEventFired') return;
          listeners.splice(listeners.indexOf(listener), 1);
          done();
        };
        listeners.push(listener);
      });
      const { errorText } = await send('Page.navigate', { url });
      if (errorText) throw new Error(`cannot open ${url}: ${errorText}`);
      await unlessGone(loaded, gone);
    }

    if (kept) leave = () => goto('about:blank');

    // Every event Chrome sends about the page, for a check that wants them.
    const listen = (listener) => { listeners.push(listener); };

    // Only a measuring window is pulled to the front, and only from here.
    const front = async () => { if (shown === 'measure') await send('Page.bringToFront'); };

    return { send, run, goto, listen, errors, gone, close, front, pid: child.pid };
  } catch (error) {
    await close();
    throw error;
  }
}
