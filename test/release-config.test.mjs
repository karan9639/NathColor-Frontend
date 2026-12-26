import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');

test('the hosting configuration keeps the API beside the database and the built files in the browser cache', () => {
  assert.deepEqual(JSON.parse(read('../../nath-backend/vercel.json')).regions, ['bom1']);
  const { rewrites, headers } = JSON.parse(read('../vercel.json'));
  const page = new RegExp('^' + rewrites.find(rule => rule.destination === '/index.html').source + '$');
  assert.ok(page.test('/planning/jki-dyeing/rules'));
  assert.ok(!page.test('/assets/old-12345678.js'), 'a missing file is not answered with the page');
  const assets = headers.find(rule => rule.source === '/assets/(.*)').headers;
  assert.match(assets.find(header => header.key === 'Cache-Control').value, /immutable/);
});

test('order classification exists once, as a tab of the planning rules', () => {
  const routes = read('../src/routes/AppRoutes.jsx');
  assert.match(routes, /'master-data\/order-classification','planning\/jki-dyeing\/classes'.*RouteAlias to=\{plannerHref\('rules'\)\} fixed=\{\{tab:'classes'\}\}/);
  assert.doesNotMatch(read('../src/constants/navigation.js') + read('../src/constants/search-registry.js') + read('../src/pages/unified-orders.jsx'), /master-data\/order-classification/);
});
