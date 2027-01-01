// The tests must never touch the prepared packages of a development server that is running in the same folder.
import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveConfig } from 'vite';

test('tests keep their own Vite folder, and packages of late parts are prepared at the start', async () => {
  const config = await resolveConfig({ logLevel: 'silent' }, 'serve');
  assert.match(config.cacheDir.replaceAll('\\', '/'), /node_modules\/\.vite-test\/\d+$/);
  for (const name of ['jsqr', 'recharts', 'xlsx', 'fflate']) assert.ok(config.optimizeDeps.include.includes(name), name);
});
