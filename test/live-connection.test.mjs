import assert from 'node:assert/strict';
import test, { after, before } from 'node:test';
import { createServer } from 'vite';

globalThis.localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };
const streams = [];
class Stream extends EventTarget {
  readyState = 1;
  constructor(url) { super(); this.url = url; streams.push(this); }
  close() { this.readyState = 2; }
  say(name, data) { this.dispatchEvent(Object.assign(new Event(name), { data: JSON.stringify(data ?? {}) })); }
}
const open = () => streams.filter(stream => stream.readyState !== 2);
const soon = () => new Promise(done => setTimeout(done, 60));
let vite, load;
before(async () => {
  globalThis.EventSource = Stream;
  const page = new EventTarget();
  for (const name of ['addEventListener', 'removeEventListener']) globalThis[name] = page[name].bind(page);
  if (!('onLine' in navigator)) Object.defineProperty(navigator, 'onLine', { value: true, configurable: true });
  vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true } });
  // Each copy of the module is one browser tab.
  load = async name => {
    const tab = await vite.ssrLoadModule('/src/services/live-connection.js?tab=' + name);
    const seen = [];
    tab.watchChanges(change => seen.push(change.what));
    return { ...tab, seen };
  };
});
after(() => vite.close());

test('all tabs of one account share one stream, and another tab takes over when its owner closes', async () => {
  const tabs = await Promise.all(['a', 'b', 'c', 'd'].map(load));
  const stops = tabs.map(tab => tab.startLive('u1'));
  await soon();
  assert.equal(open().length, 1);
  open()[0].say('hello');
  await soon();
  assert.deepEqual(tabs.map(tab => tab.liveStatus()), ['live', 'live', 'live', 'live']);
  open()[0].say('change', { what: 'stage' });
  await soon();
  assert.deepEqual(tabs.map(tab => tab.seen), [['stage'], ['stage'], ['stage'], ['stage']]);
  stops[0]();
  await soon();
  assert.equal(open().length, 1, 'one new owner');
  open()[0].say('hello');
  await soon();
  // Something may have been saved between the two streams: the remaining tabs refresh once.
  assert.deepEqual(tabs.map(tab => tab.seen.slice(1)), [[], ['reconnected'], ['reconnected'], ['reconnected']]);
  stops.slice(1).forEach(stop => stop());
  await soon();
  assert.equal(open().length, 0);
});

test('different accounts do not share, and a hidden tab refreshes once when it is shown', async t => {
  const page = Object.assign(new EventTarget(), { visibilityState: 'visible' });
  globalThis.document = page;
  t.after(() => { delete globalThis.document; });
  const [one, two] = await Promise.all(['e', 'f'].map(load));
  const stops = [one.startLive('u1'), two.startLive('u2')];
  await soon();
  assert.equal(open().length, 2);
  open().forEach(stream => stream.say('hello'));
  page.visibilityState = 'hidden';
  for (let n = 0; n < 5; n++) open()[0].say('change', { what: 'stage' });
  assert.deepEqual(one.seen, []);
  page.visibilityState = 'visible';
  page.dispatchEvent(new Event('visibilitychange'));
  assert.deepEqual([one.seen, two.seen], [['stage'], []]);
  stops.forEach(stop => stop());
  await soon();
});

test('without shared locks a tab keeps its own stream', async t => {
  const channel = globalThis.BroadcastChannel;
  globalThis.BroadcastChannel = undefined;
  t.after(() => { globalThis.BroadcastChannel = channel; });
  const tab = await load('g'), stop = tab.startLive('u1');
  assert.equal(open().length, 1);
  open()[0].say('hello');
  assert.equal(tab.liveStatus(), 'live');
  stop();
  assert.equal(open().length, 0);
});
