import assert from 'node:assert/strict';
import test, { after, before } from 'node:test';
import { createServer } from 'vite';

const kept = new Map();
globalThis.localStorage = { getItem: key => kept.get(key) ?? null, setItem: (key, value) => kept.set(key, String(value)), removeItem: key => kept.delete(key) };
const streams = [];
class Stream extends EventTarget {
  readyState = 0;
  constructor() { super(); streams.push(this); }
  close() { this.readyState = 2; }
  fail() { this.onerror?.(); }
}
let vite;
before(async () => {
  globalThis.EventSource = Stream;
  const page = new EventTarget();
  for (const name of ['addEventListener', 'removeEventListener']) globalThis[name] = page[name].bind(page);
  if (!('onLine' in navigator)) Object.defineProperty(navigator, 'onLine', { value: true, configurable: true });
  vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true } });
});
after(() => vite.close());

test('live updates: the pause between attempts grows, and only one stream is open', async t => {
  const channel = globalThis.BroadcastChannel;
  globalThis.BroadcastChannel = undefined;
  t.after(() => { globalThis.BroadcastChannel = channel; });
  const live = await vite.ssrLoadModule('/src/services/live-connection.js?tab=backoff');
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'] });
  const stop = live.startLive('u1');
  const attempts = () => streams.length;
  for (let n = 1; n <= 8; n++) { streams.at(-1).fail(); t.mock.timers.tick(90_000); }
  const early = attempts();
  streams.at(-1).fail();
  t.mock.timers.tick(30_000);
  assert.equal(attempts(), early, 'after many failures the next attempt is most of a minute away');
  t.mock.timers.tick(50_000);
  assert.equal(attempts(), early + 1);
  assert.equal(streams.filter(stream => stream.readyState !== 2).length, 1);
  streams.at(-1).dispatchEvent(new Event('hello'));
  assert.equal(live.liveStatus(), 'live');
  const seen = [], unwatch = live.watchChanges(change => seen.push(change.what));
  streams.at(-1).dispatchEvent(new Event('away'));
  assert.equal(live.liveStatus(), 'reconnecting', 'the database is away: the open page says so');
  assert.equal(attempts(), early + 1, 'on the same stream');
  streams.at(-1).dispatchEvent(new Event('ping'));
  assert.deepEqual([live.liveStatus(), seen], ['live', ['reconnected']], 'and loads again when it is back');
  unwatch();
  streams.at(-1).fail();
  t.mock.timers.tick(2600);
  assert.equal(attempts(), early + 2, 'after a success the first attempt is quick again');
  stop();
  t.mock.timers.tick(120_000);
  assert.equal(attempts(), early + 2, 'nothing connects after sign-out');
});

test('an outage is explained in plain words, and a proxy page is not called unreadable', async () => {
  const { httpFailureMessage, readPlannerResponse } = await vite.ssrLoadModule('/src/services/http/http-errors.js');
  assert.match(httpFailureMessage({ status: 503, method: 'GET', code: 'DATABASE_UNAVAILABLE' }), /loads again/);
  assert.match(httpFailureMessage({ status: 503, method: 'POST', code: 'DATABASE_NOT_SAVED' }), /Nothing was saved/);
  assert.match(httpFailureMessage({ status: 503, method: 'POST', code: 'DATABASE_OUTCOME_UNKNOWN' }), /Check whether your change was saved/);
  const empty = await readPlannerResponse(new Response('', { status: 502 }), { method: 'GET', url: '/api/plan/meta' });
  assert.equal(empty.ok, false);
  assert.match(empty.error, /Cannot reach NathColor/);
  const save = await readPlannerResponse(new Response('<html>', { status: 504 }), { method: 'POST', url: '/api/issue/go' });
  assert.match(save.error, /Check whether your changes were saved/);
});

test('a sign-out without connection is finished later, and never ends a newer session', async t => {
  const calls = [];
  const { default: axios } = await vite.ssrLoadModule('axios');
  let reachable = false;
  t.mock.method(axios, 'post', async url => { calls.push(url); if (!reachable) throw new Error('Network Error'); return { data: {} }; });
  const { signOutLater, finishSignOut, beforeSignIn } = await vite.ssrLoadModule('/src/services/auth/pending-sign-out.js');
  signOutLater();
  await finishSignOut();
  assert.equal(kept.get('nc.sign_out_pending'), '1', 'still to do');
  reachable = true;
  await finishSignOut();
  assert.equal(kept.has('nc.sign_out_pending'), false);
  assert.equal(calls.length, 2);
  signOutLater();
  await beforeSignIn();
  kept.set('nc.username', 'next');
  await finishSignOut();
  assert.equal(calls.length, 2, 'the new session is left alone');
  kept.delete('nc.username');
});
