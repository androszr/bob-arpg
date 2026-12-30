// What the Chrome checks may call a pass.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { inBackground, judgeSmooth, onlyThisMac, passes, recordingsPassed, runA } from './check-rules.mjs';
import { TAKE_SCREEN } from './chrome.mjs';

const awake = { locked: false, asleep: false, hidden: false };
const fast = { fps: 120, gap99: 10 };

test('pictures that stop in a visible window on an awake screen fail', () => {
  const a = runA({ stopped: true }, awake);
  assert.match(a.failed, /pictures stopped/);
  assert.equal(a.notMeasured, undefined);
  assert.equal(passes(a, { fps: 500 }), false);
});

test('a locked or sleeping screen, or a hidden window, is not measured', () => {
  for (const state of ['locked', 'asleep', 'hidden']) {
    const a = runA({ stopped: true }, { ...awake, [state]: true });
    assert.ok(a.notMeasured, state);
    assert.equal(a.failed, undefined, state);
    assert.equal(passes(a, { fps: 90 }), true);
    assert.equal(passes(a, { fps: 89 }), false);
  }
});

test('a measured run needs both runs fast enough', () => {
  assert.deepEqual(runA(fast, awake), fast);
  assert.equal(passes(fast, { fps: 60 }), true);
  assert.equal(passes(fast, { fps: 59 }), false);
  assert.equal(passes({ fps: 59.4, gap99: 10 }, { fps: 500 }), false);
  assert.equal(passes({ fps: 120, gap99: 21 }, { fps: 500 }), false);
});

test('no recordings, or no probe cases, is not a pass', () => {
  assert.equal(recordingsPassed({ files: 4, probes: 9, wrong: [] }), true);
  assert.equal(recordingsPassed({ files: 0, probes: 9, wrong: [] }), false);
  assert.equal(recordingsPassed({ files: 4, probes: 0, wrong: [] }), false);
  assert.equal(recordingsPassed({ files: 4, probes: 9, wrong: ['crowd-chase.json'] }), false);
});

test('a screen nobody asked for is not measured, and the hidden run decides alone', () => {
  const a = runA({ stopped: true }, { ...awake, asked: false });
  assert.equal(a.notMeasured, 'the screen was not asked for');
  assert.equal(passes(a, { fps: 90 }), true);
  assert.equal(passes(a, { fps: 89 }), false);
});

const good = { fps: 90, inLow: 100, findsLow: 6, within: 0.99 };
// Three runs, the middle one by rate being `middle`.
const around = (middle) => [{ ...good, fps: 500, inLow: 0 }, { ...good, ...middle }, { ...good, fps: 1, inLow: 0 }];
const judged = (middle, how = {}) => judgeSmooth(around(middle), { onScreen: false, finds: true, ...how });
const failing = (verdict) => verdict.lines.filter((l) => !l.ok).map((l) => l.name);

test('a hidden smoothness run says what it did not measure and never gives a screen rate', () => {
  for (const middle of [{}, { fps: 89 }, { fps: 500 }]) {
    const verdict = judged(middle);
    const said = [...verdict.lines.map((l) => `${l.name} ${l.detail}`), ...verdict.notes].join('\n');
    assert.ok(!verdict.lines.some((l) => l.name === 'rate'));
    assert.doesNotMatch(said, /aim 120|pictures a second/);
    assert.match(said, /finished a second, hidden/);
    assert.match(verdict.notes.join(' '), new RegExp(`^SCREEN RATE NOT MEASURED: this run was hidden.*${TAKE_SCREEN}`));
  }
});

test('a hidden smoothness run passes at 90 finished a second, with the crowd, the finds and steadiness', () => {
  assert.deepEqual(failing(judged({})), []);
  assert.deepEqual(failing(judged({ fps: 89 })), ['finished']);
  assert.deepEqual(failing(judged({ inLow: 99 })), ['crowd']);
  assert.deepEqual(failing(judged({ findsLow: 5 })), ['finds']);
  assert.deepEqual(failing(judged({ within: 0.989 })), ['steady']);
  assert.deepEqual(failing(judged({ findsLow: 0 }, { finds: false })), []);
});

test('a smoothness run on the screen passes at 60, with the other limits as before', () => {
  const screen = (middle) => judged({ fps: 60, ...middle }, { onScreen: true });
  assert.deepEqual(failing(screen({})), []);
  assert.deepEqual(failing(screen({ fps: 59 })), ['rate']);
  assert.deepEqual(failing(screen({ inLow: 99 })), ['crowd']);
  assert.deepEqual(failing(screen({ findsLow: 5 })), ['finds']);
  assert.deepEqual(failing(screen({ within: 0.989 })), ['steady']);
  assert.deepEqual(screen({}).notes, ['aim 120: not met']);
  assert.deepEqual(screen({ fps: 120 }).notes, ['aim 120: met']);
});

test('a Chrome counts as in the background only when seen there and never in front', () => {
  const seen = { run: 'feel', pid: 7, type: 'BackgroundOnly', front: false };
  assert.equal(inBackground([seen], ['feel']).ok, true);
  assert.equal(inBackground([{ ...seen, type: null }], ['feel']).ok, true);
  assert.equal(inBackground([seen, { ...seen, type: 'Foreground' }], ['feel']).ok, false);
  assert.equal(inBackground([{ ...seen, front: true }], ['feel']).ok, false);
  assert.equal(inBackground([seen], ['feel', 'hall']).ok, false);
  assert.equal(inBackground([], []).ok, false);
  assert.equal(inBackground([], ['feel']).ok, false);
});

// Made-up Chrome net logs, with the event names the judge reads. The QUIC
// answer's name is made up in its middle, as the judge matches it by its ends.
const EVENTS = ['TCP_CONNECT_ATTEMPT', 'UDP_CONNECT', 'UDP_BYTES_SENT', 'URL_REQUEST_START_JOB',
  'HTTP_TRANSACTION_READ_RESPONSE_HEADERS', 'QUIC_SESSION', 'QUIC_TEST_CLIENT_STREAM_READ_RESPONSE_HEADERS',
  'HOST_RESOLVER_MANAGER_REQUEST', 'HOST_RESOLVER_SYSTEM_TASK', 'DNS_TRANSACTION_QUERY',
  'DNS_TRANSACTION_HTTPS_ATTEMPT', 'DNS_TRANSACTION_TCP_ATTEMPT', 'DNS_TRANSACTION_PLATFORM_ATTEMPT',
  'DOH_URL_REQUEST'];
const [BEGIN, END] = [1, 2];
const ev = (name, id, params, phase = BEGIN) => ({ type: EVENTS.indexOf(name), source: { id }, phase, params });
const netLog = (events, names = EVENTS) => ({
  constants: {
    logEventTypes: Object.fromEntries(names.map((name) => [name, EVENTS.indexOf(name)])),
    logEventPhase: { PHASE_BEGIN: BEGIN, PHASE_END: END, PHASE_NONE: 0 },
  },
  events,
});
// The game asked for and answered on this Mac.
const GAME = [
  ev('TCP_CONNECT_ATTEMPT', 1, { address: '127.0.0.1:5000' }),
  ev('TCP_CONNECT_ATTEMPT', 1, undefined, END),
  ev('URL_REQUEST_START_JOB', 2, { url: 'http://127.0.0.1:5000/index.html?secret=1' }),
  ev('HTTP_TRANSACTION_READ_RESPONSE_HEADERS', 2, { headers: ['HTTP/1.1 200 OK'] }, 0),
];
const faultsOf = (...more) => onlyThisMac(netLog([...GAME, ...more])).faults;

test('a recording with only this Mac is clean', () => {
  const verdict = onlyThisMac(netLog(GAME));
  assert.deepEqual(verdict.faults, []);
  assert.equal(verdict.ok, true);
  assert.deepEqual(verdict.answered, ['127.0.0.1:5000']);
});

test('names tried and not found, and a UDP connection with nothing sent, are no fault', () => {
  const verdict = onlyThisMac(netLog([...GAME,
    ev('HOST_RESOLVER_MANAGER_REQUEST', 3, { host: 'https://www.example.com:443' }),
    ev('URL_REQUEST_START_JOB', 4, { url: 'https://clients.example.com/a?key=1' }),
    ev('UDP_CONNECT', 5, { address: '[2001:4860:4860::8888]:443' }),
  ]));
  assert.deepEqual(verdict.faults, []);
  assert.deepEqual(verdict.tried, ['127.0.0.1:5000', 'clients.example.com', 'www.example.com']);
});

test('a TCP connection or UDP bytes to another address is a fault', () => {
  assert.deepEqual(faultsOf(ev('TCP_CONNECT_ATTEMPT', 3, { address: '192.0.2.1:443' })), ['a TCP connection to 192.0.2.1:443']);
  assert.deepEqual(faultsOf(
    ev('UDP_CONNECT', 3, { address: '192.0.2.1:53' }),
    ev('UDP_BYTES_SENT', 3, { byte_count: 40 }, 0),
    ev('UDP_BYTES_SENT', 3, { byte_count: 40 }, 0),
  ), ['UDP bytes sent to 192.0.2.1:53']);
  assert.deepEqual(faultsOf(ev('UDP_BYTES_SENT', 3, { byte_count: 40, address: '224.0.0.251:5353' }, 0)),
    ['UDP bytes sent to 224.0.0.251:5353']);
  assert.deepEqual(faultsOf(ev('UDP_BYTES_SENT', 3, { byte_count: 40 }, 0)), ['UDP bytes sent to an unknown address']);
  assert.deepEqual(faultsOf(ev('TCP_CONNECT_ATTEMPT', 3, {})), ['a TCP connection to an unknown address']);
  // An address that only begins like ours is another.
  assert.equal(faultsOf(ev('TCP_CONNECT_ATTEMPT', 3, { address: '127.0.0.10:80' })).length, 1);
});

test('a DNS question sent, by UDP, HTTPS or macOS, is a fault', () => {
  assert.deepEqual(faultsOf(ev('DNS_TRANSACTION_QUERY', 3, { qname: 'www.example.com' })),
    ['a DNS question for www.example.com']);
  assert.deepEqual(faultsOf(ev('DNS_TRANSACTION_QUERY', 3, undefined, END)), []);
  for (const name of ['DNS_TRANSACTION_HTTPS_ATTEMPT', 'DNS_TRANSACTION_TCP_ATTEMPT',
    'DNS_TRANSACTION_PLATFORM_ATTEMPT', 'DOH_URL_REQUEST', 'HOST_RESOLVER_SYSTEM_TASK']) {
    assert.deepEqual(faultsOf(ev(name, 3, {})), [`a DNS question (${name})`], name);
  }
});

test('an answer from another host is a fault, and names the host and port only', () => {
  const faults = faultsOf(
    ev('URL_REQUEST_START_JOB', 3, { url: 'https://me:word@example.com:8443/path?key=abc' }),
    ev('HTTP_TRANSACTION_READ_RESPONSE_HEADERS', 3, { headers: ['x-secret: abc'] }, 0),
  );
  assert.deepEqual(faults, ['an answer from example.com:8443']);
  assert.deepEqual(faultsOf(
    ev('QUIC_SESSION', 4, { host: 'quic.example.com', port: 443 }),
    ev('QUIC_TEST_CLIENT_STREAM_READ_RESPONSE_HEADERS', 4, { headers: [] }, 0),
  ), ['an answer from quic.example.com:443']);
  assert.deepEqual(faultsOf(ev('HTTP_TRANSACTION_READ_RESPONSE_HEADERS', 9, {}, 0)),
    ['an answer from an unknown host']);
});

test('a recording that answers nothing from this Mac, or cannot be read, proves nothing', () => {
  const nothing = 'no answered request to 127.0.0.1, so nothing was proved';
  assert.deepEqual(onlyThisMac(netLog([])).faults, [nothing]);
  assert.deepEqual(onlyThisMac(netLog(GAME.slice(0, 3))).faults, [nothing]);
  for (const log of [null, {}, { constants: {}, events: [] }, { events: GAME }, { constants: netLog([]).constants }]) {
    const verdict = onlyThisMac(log);
    assert.equal(verdict.ok, false, JSON.stringify(log));
    assert.match(verdict.faults[0], /not a recording/);
  }
  for (const missing of EVENTS) {
    const verdict = onlyThisMac(netLog(GAME, EVENTS.filter((name) => name !== missing)));
    assert.equal(verdict.ok, false, missing);
    const said = missing.endsWith('_CLIENT_STREAM_READ_RESPONSE_HEADERS') ? 'answer over QUIC' : missing;
    assert.match(verdict.faults.join(), new RegExp(said), missing);
  }
});
