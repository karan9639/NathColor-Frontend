import assert from 'node:assert/strict';
import test, { afterEach } from 'node:test';
import { Suspense, createElement as h } from 'react';
import { inspect, isLoadError, lazy, loadPart, loadText, reloadOnce } from '../src/utils/lazy-page.js';

const gone = () => { throw new TypeError('Failed to fetch dynamically imported module: http://factory.test/assets/machine-exceptions-1.js'); };
const settings = { pauses: [0, 0], look: async () => 'gone', changed: async () => true, built: () => true, busy: () => false, reload: () => assert.fail('no reload') };
const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; });

test('a page part that is missing for a moment is loaded again without a reload', async () => {
  let calls = 0;
  const part = await loadPart(async () => ++calls === 1 ? gone() : { default: 'part' }, settings);
  assert.deepEqual([part.default, calls], ['part', 2]);
});
test('a part of an older version reloads the page once; a second failure is reported', async () => {
  let reloads = 0;
  const reload = file => { assert.match(file, /machine-exceptions-1\.js$/); return ++reloads === 1; };
  const pending = loadPart(async () => gone(), { ...settings, reload });
  assert.equal(await Promise.race([pending, new Promise(done => setTimeout(done, 40, 'waiting'))]), 'waiting');
  await assert.rejects(loadPart(async () => gone(), { ...settings, reload }), error => isLoadError(error) && error.part === 'updated');
  await assert.rejects(loadPart(async () => { throw new Error('a real defect'); }, settings), /real defect/);
});
test('the page is never loaded again while entries may be open, without a connection, or when the version is the same', async () => {
  let calls = 0;
  const load = async () => { calls++; return gone(); };
  await assert.rejects(loadPart(load, { ...settings, busy: () => true }), error => error.part === 'updated');
  assert.equal(calls, 3, 'three tries, then it stops');
  await assert.rejects(loadPart(load, { ...settings, look: async () => 'offline' }), error => error.part === 'offline');
  await assert.rejects(loadPart(load, { ...settings, changed: async () => false }), error => error.part === 'failed');
  assert.match(loadText({ part: 'offline' }), /No connection/);
});
test('a reload happens at most once a minute and once for the same file', () => {
  const kept = {}; let reloads = 0;
  globalThis.sessionStorage = { getItem: key => kept[key] ?? null, setItem: (key, value) => { kept[key] = value; } };
  const place = globalThis.location; globalThis.location = { reload: () => reloads++ };
  try {
    const now = Date.now();
    assert.equal(reloadOnce('a.js', now), true);
    assert.equal(reloadOnce('b.js', now + 30_000), false);
    assert.equal(reloadOnce('a.js', now + 90_000), false);
    assert.equal(reloadOnce('b.js', now + 90_000), true);
    assert.equal(reloads, 2);
  } finally { delete globalThis.sessionStorage; if (place) globalThis.location = place; else delete globalThis.location; }
});
test('a wrong answer kept by the browser is replaced, also for a file the part needs', async () => {
  const asked = [], js = { 'content-type': 'text/javascript' };
  const answer = (ok, text = '') => new Response(text, { status: ok ? 200 : 404, headers: js });
  globalThis.fetch = async (url, options) => {
    asked.push(url.split('/').pop() + (options?.cache ? ' again' : ''));
    if (url.endsWith('/part.js')) return answer(true, 'import{j as e}from"./reader.js";import x from "react"');
    return answer(options?.cache === 'reload');
  };
  assert.equal(await inspect('http://factory.test/assets/part.js'), 'ok');
  assert.deepEqual(asked, ['part.js', 'reader.js', 'reader.js again']);
  globalThis.fetch = async () => answer(false); assert.equal(await inspect('http://factory.test/assets/part.js'), 'gone');
  globalThis.fetch = async () => new Response('<!doctype html>', { headers: { 'content-type': 'text/html' } }); assert.equal(await inspect('http://factory.test/assets/part.js'), 'gone');
  globalThis.fetch = async () => { throw new TypeError('Failed to fetch'); }; assert.equal(await inspect('http://factory.test/assets/part.js'), 'offline');
});
test('the messages of every browser are known as load errors', () => {
  for (const text of ['Failed to fetch dynamically imported module: x', 'error loading dynamically imported module: x', 'Importing a module script failed.', "'text/html' is not a valid JavaScript MIME type.", 'Unable to preload CSS for /assets/a.css'])
    assert.equal(isLoadError(new TypeError(text)), true, text);
  assert.equal(isLoadError(new Error('x is not a function')), false);
});
test('a lazy part draws with its props', async () => {
  const { renderToPipeableStream } = await import('react-dom/server'), { PassThrough } = await import('node:stream');
  const Part = lazy(async () => ({ default: ({ name }) => h('b', null, name) }));
  const html = await new Promise((done, fail) => { const out = new PassThrough(); let text = ''; out.on('data', data => { text += data; }).on('end', () => done(text));
    const stream = renderToPipeableStream(h(Suspense, { fallback: 'wait' }, h(Part, { name: 'lot' })), { onAllReady: () => stream.pipe(out), onError: fail }); });
  assert.match(html, /<b>lot<\/b>/);
});
