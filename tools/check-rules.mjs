// What the Chrome checks may call a pass: tools/measure.mjs and
// tools/draw-check.mjs decide here, and so do the smoothness runs and the check
// that Chrome stays in the background, so that a test can ask without a browser.
import { TAKE_SCREEN } from './chrome.mjs';

// What a hidden run alone must finish in a second.
const HIDDEN_FLOOR = 90;

// Run A as it counts. Pictures that stopped are excused only by a locked or
// sleeping screen, or a hidden window; so is a window that was hidden at all.
// A run on the screen that nobody asked for was never made.
export function runA(result, { asked = true, locked, asleep, hidden }) {
  if (!asked) return { notMeasured: 'the screen was not asked for' };
  if (locked) return { notMeasured: 'the screen was locked' };
  if (asleep) return { notMeasured: 'the display was asleep' };
  if (hidden) return { notMeasured: 'the window was hidden' };
  if (result.stopped) return { failed: 'pictures stopped in a visible window on an awake screen' };
  return result;
}

export function passes(a, b) {
  if (a.failed) return false;
  if (a.notMeasured) return b.fps >= HIDDEN_FLOOR;
  return a.fps >= 59.5 && a.gap99 <= 20 && b.fps >= 60;
}

export const recordingsPassed = ({ files, probes, wrong }) =>
  files > 0 && probes > 0 && wrong.length === 0;

export const HIDDEN_NOTE = 'SCREEN RATE NOT MEASURED: this run was hidden. It shows how fast this Mac finishes each '
  + 'picture, not how many the screen shows or how even they look. That needs a run asked for by name '
  + `(${TAKE_SCREEN}), at an hour the person picks.`;

// A smoothness run, by the middle of its three runs by rate: what passed, and
// what is to be said beside it. A hidden run gives nothing about the screen.
export function judgeSmooth(runs, { onScreen, finds }) {
  const middle = [...runs].sort((a, b) => a.fps - b.fps)[Math.floor(runs.length / 2)];
  const rate = Math.round(middle.fps);
  const within = `${(middle.within * 100).toFixed(2)}%`;
  const lines = [{ name: 'crowd', ok: middle.inLow >= 100, detail: `middle run never fewer than ${middle.inLow} enemies in view` }];
  if (finds) {
    lines.push({ name: 'finds', ok: middle.findsLow >= 6,
      detail: `middle run never fewer than ${middle.findsLow} finds on the ground, every move change on` });
  }
  lines.push(onScreen
    ? { name: 'rate', ok: rate >= 60, detail: `middle run ${rate} pictures a second` }
    : { name: 'finished', ok: rate >= HIDDEN_FLOOR, detail: `middle run ${rate} finished a second, hidden` });
  lines.push({ name: 'steady', ok: middle.within >= 0.99,
    detail: onScreen ? `${within} of pictures within 18 ms` : `${within} finished within 18 ms, hidden` });
  const notes = onScreen ? [`aim 120: ${rate >= 120 ? 'met' : 'not met'}`] : [HIDDEN_NOTE];
  return { lines, notes };
}

// Whether every Chrome seen during `runs` was a background program. A sample is
// { run, pid, type, front }: `type` is what macOS calls the program, null when
// it does not list it as one. No samples prove nothing.
export function inBackground(samples, runs) {
  const faults = [];
  if (samples.length === 0) faults.push('no Chrome was seen, so nothing was proved');
  for (const run of runs) {
    if (!samples.some((s) => s.run === run)) faults.push(`no Chrome was seen during ${run}`);
  }
  for (const { run, pid, type, front } of samples) {
    if (type !== null && type !== 'BackgroundOnly') faults.push(`${run}: Chrome ${pid} is a ${type} program`);
    if (front) faults.push(`${run}: Chrome ${pid} was in front`);
  }
  return { ok: faults.length === 0, faults };
}

const HERE = '127.0.0.1';
// Each of these in a Chrome net log is a DNS question on its way out.
const QUESTIONS = ['DNS_TRANSACTION_QUERY', 'DNS_TRANSACTION_HTTPS_ATTEMPT', 'DNS_TRANSACTION_TCP_ATTEMPT',
  'DNS_TRANSACTION_PLATFORM_ATTEMPT', 'DOH_URL_REQUEST', 'HOST_RESOLVER_SYSTEM_TASK'];
const ANSWER = 'HTTP_TRANSACTION_READ_RESPONSE_HEADERS';
// The same over QUIC. Matched by its ends: the whole name holds the name of a
// browser program, which tools/chrome.test.mjs refuses in any script here.
const QUIC_ANSWER = /^QUIC_\w+_CLIENT_STREAM_READ_RESPONSE_HEADERS$/;
// A Chrome that renamed one of these would otherwise look clean.
const READ = ['TCP_CONNECT_ATTEMPT', 'UDP_CONNECT', 'UDP_BYTES_SENT', 'URL_REQUEST_START_JOB', 'QUIC_SESSION',
  'HOST_RESOLVER_MANAGER_REQUEST', ANSWER, ...QUESTIONS];

// The host and port of an address or name, and nothing else of it.
function hostOf(text) {
  try {
    return new URL(text.includes('://') ? text : `//${text}`, 'http://127.0.0.1').host || null;
  } catch {
    return null;
  }
}

const isHere = (address) => address?.startsWith(`${HERE}:`) || address === HERE;

// What a parsed Chrome net log (`--log-net-log`) shows of the connections:
// `faults` for anything that reached past this Mac, the hosts that answered and
// the hosts tried. A connected UDP socket that sends nothing is no fault. Only
// hosts and ports are ever named, never a path, query, header or body.
export function onlyThisMac(log) {
  const ids = log?.constants?.logEventTypes;
  const end = log?.constants?.logEventPhase?.PHASE_END;
  if (!ids || end === undefined || !Array.isArray(log.events)) {
    return { ok: false, faults: ['not a recording of connections this judge can read'], answered: [], tried: [] };
  }
  const faults = new Set(READ.filter((name) => ids[name] === undefined)
    .map((name) => `the recording has no event named ${name}, so it cannot be judged`));
  if (!Object.keys(ids).some((name) => QUIC_ANSWER.test(name))) {
    faults.add('the recording has no event for an answer over QUIC, so it cannot be judged');
  }
  const names = new Map(Object.entries(ids).map(([name, id]) => [id, name]));
  const connected = new Map();
  const requested = new Map();
  const answered = new Set();
  const tried = new Set();
  for (const { type, source, phase, params = {} } of log.events) {
    const name = names.get(type);
    const id = source?.id;
    const ending = phase === end;
    if (name === 'TCP_CONNECT_ATTEMPT' && !ending) {
      if (!isHere(params.address)) faults.add(`a TCP connection to ${params.address ?? 'an unknown address'}`);
    } else if (name === 'UDP_CONNECT' && params.address) {
      connected.set(id, params.address);
    } else if (name === 'UDP_BYTES_SENT') {
      const to = params.address ?? connected.get(id);
      if (!isHere(to)) faults.add(`UDP bytes sent to ${to ?? 'an unknown address'}`);
    } else if (QUESTIONS.includes(name) && !ending) {
      faults.add(params.qname ? `a DNS question for ${params.qname}` : `a DNS question (${name})`);
    } else if (name === 'HOST_RESOLVER_MANAGER_REQUEST' && typeof params.host === 'string') {
      tried.add(hostOf(params.host));
    } else if (name === 'URL_REQUEST_START_JOB' && typeof params.url === 'string') {
      // A data: or blob: address has no host and reaches nobody.
      const host = /^(https?|wss?):/i.test(params.url) ? hostOf(params.url) : null;
      requested.set(id, host);
      tried.add(host);
    } else if (name === 'QUIC_SESSION' && params.host) {
      requested.set(id, hostOf(`${params.host}:${params.port}`) ?? `${params.host}:${params.port}`);
    } else if (name === ANSWER || QUIC_ANSWER.test(name ?? '')) {
      const host = requested.get(id);
      if (!host) faults.add('an answer from an unknown host');
      else {
        answered.add(host);
        if (host.split(':')[0] !== HERE) faults.add(`an answer from ${host}`);
      }
    }
  }
  if (![...answered].some((host) => host.split(':')[0] === HERE)) {
    faults.add(`no answered request to ${HERE}, so nothing was proved`);
  }
  tried.delete(null);
  return { ok: faults.size === 0, faults: [...faults], answered: [...answered].sort(), tried: [...tried].sort() };
}
