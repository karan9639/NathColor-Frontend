import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';

let vite, state;
const stored = new Map(), listeners = {};
before(async () => {
  globalThis.window = { history: { state: { key: 'a' } }, location: { pathname: '/orders' }, addEventListener: (name, fn) => { listeners[name] = fn; } };
  globalThis.sessionStorage = { getItem: key => stored.get(key) ?? null, setItem: (key, value) => stored.set(key, value), removeItem: key => stored.delete(key) };
  stored.set('nathcolor.view', JSON.stringify([['first:/orders', { scroll: { 'main:': [0, 50] }, state: {} }], ['a', { scroll: { 'main:': [0, 90] }, open: { 'main:Notes|0': true }, state: { search: 'mesh', picked: { $set: ['1', '2'] } } }]]));
  vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true } });
  state = await vite.ssrLoadModule('/src/hooks/use-entry-state.js');
});
after(async () => { await vite.close(); delete globalThis.window; delete globalThis.sessionStorage; });

test('a reload finds the positions and the search of its history entry', () => {
  assert.deepEqual(state.viewEntry('a'), { scroll: { 'main:': [0, 90] }, open: { 'main:Notes|0': true }, state: { search: 'mesh', picked: new Set(['1', '2']) } });
});
test('a changed filter keeps positions and choices, a new page takes only the choices', () => {
  state.carryEntry('a', 'b', true);
  assert.deepEqual(state.viewEntry('b'), state.viewEntry('a'));
  state.carryEntry('a', 'c', false);
  assert.deepEqual(state.viewEntry('c'), { scroll: {}, open: {}, state: { search: 'mesh', picked: new Set(['1', '2']) } });
});
test('the first page of a full load is kept per address, and nothing is left for the next person', () => {
  assert.equal(state.entryKey('default', '/orders'), 'first:/orders');
  assert.notEqual(state.entryKey('default', '/orders'), state.entryKey(undefined, '/jobwork'));
  listeners.pagehide();
  assert.ok(stored.get('nathcolor.view').includes('mesh'));
  assert.ok(stored.get('nathcolor.view').includes('{"$set":["1","2"]}'), 'ticked rows survive a reload');
  state.forgetEntries();
  assert.equal(stored.has('nathcolor.view'), false);
  assert.deepEqual(state.viewEntry('a'), { scroll: {}, state: {}, open: {} });
});
