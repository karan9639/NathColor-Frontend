import { fileURLToPath, URL } from 'node:url';
import { existsSync, readFileSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv, searchForWorkspaceRoot } from 'vite';
import { resolveApiRouting } from './src/config/api-url.js';

const sharedPolicy = fileURLToPath(new URL('../nath-backend/src/auth', import.meta.url));

// Never copy a workstation export into dist just because it was dropped in public/.
const publicFiles = [
  'brand/LICENSE-Inter.txt', 'brand/jasmine-mark.svg',
  'brand/jasmine-wordmark.svg', 'brand/jasmine-wordmark.png', 'brand/nath-arts.png',
  'jki-dyeing/index.html', 'jki-dyeing/redirect.js', 'jki-dyeing/colour-master-template.csv',
  // Retain icons for installed legacy planner bookmarks.
  'jki-dyeing/manifest.webmanifest', 'jki-dyeing/icon.svg', 'jki-dyeing/icon-180.png', 'jki-dyeing/icon-512.png',
];

function approvedPublicFiles() {
  return {
    name: 'nathcolor-public-assets',
    apply: 'build',
    buildStart() {
      for (const fileName of publicFiles) {
        const source = readFileSync(new URL('./public/' + fileName, import.meta.url));
        if (fileName.endsWith('.csv') && source.toString('utf8').trim() !== 'Colour,Shade Group') {
          this.error('The public Colour Master template must contain only its column headings.');
        }
        this.emitFile({ type: 'asset', fileName, source });
      }
    },
  };
}

// The tests start Vite too, with other settings. In the shared folder they would delete the prepared packages of a development
// server that is running, which then answers 504 (Outdated Optimize Dep) for them. Each test process has its own folder.
function testCacheDir() {
  if (!process.env.NODE_TEST_CONTEXT && !/[\\/]test[\\/][^\\/]+\.test\.mjs$/.test(process.argv[1] || '')) return undefined;
  const dir = fileURLToPath(new URL('./node_modules/.vite-test/' + process.pid, import.meta.url));
  process.once('exit', () => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

// Anything else that empties that folder (npm ci, a cleaning tool): prepare the packages again instead of answering 504 until
// somebody restarts the server. Vite then reloads the open pages itself.
function keepPreparedPackages() {
  let last = 0;
  return {
    name: 'nathcolor-prepared-packages', apply: 'serve',
    configureServer(server) {
      server.middlewares.use((req, _res, next) => {
        const name = /\/\.vite\/deps\/([^?]+\.js)(?:\?|$)/.exec(req.url || '')?.[1];
        const ready = name && Object.values(server.environments.client.depsOptimizer?.metadata.optimized || {}).find(item => item.file.endsWith('/' + name));
        if (!ready || existsSync(ready.file) || Date.now() - last < 30_000) return next();
        last = Date.now();
        server.config.logger.warn('[NathColor] The prepared packages were removed while the server was running. Preparing them again.');
        server.restart(true).catch(next);
        next();
      });
    },
  };
}

export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  // Local development always uses the Vite proxy, even with stale .env URLs.
  // Production retains strict same-origin validation.
  const isDevServer = command === 'serve' && !mode.startsWith('production');
  const { apiBase, legacyBase } = resolveApiRouting({
    isDevServer,
    apiBase: process.env.VITE_API_BASE_URL ?? env.VITE_API_BASE_URL,
    legacyBase: process.env.VITE_LEGACY_API_BASE_URL ?? env.VITE_LEGACY_API_BASE_URL,
  });

  const port = Number(env.DEV_SERVER_PORT || 3000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('DEV_SERVER_PORT must be a valid TCP port.');
  }
  const proxyTarget = process.env.DEV_API_PROXY_TARGET || env.DEV_API_PROXY_TARGET || 'http://127.0.0.1:8000';
  let target;
  try { target = new URL(proxyTarget); }
  catch { throw new Error('DEV_API_PROXY_TARGET must be an absolute http(s) origin.'); }
  if (!['http:', 'https:'].includes(target.protocol) || target.username || target.password ||
      target.pathname !== '/' || target.search || target.hash) {
    throw new Error('DEV_API_PROXY_TARGET must be an http(s) origin without path or credentials.');
  }
  if (command === 'serve') {
    console.info(`[NathColor] API proxy: /api -> ${target.origin}`);
  }
  // One clear line when the backend is not running, instead of a stack trace for every request.
  let toldAt = 0;
  const proxyOptions = { target: target.origin, changeOrigin: true, configure: proxy => proxy.on('error', error => {
    if (error.code !== 'ECONNREFUSED' || Date.now() - toldAt < 60_000) return;
    toldAt = Date.now();
    console.error(`[NathColor] The backend is not running at ${target.origin}. Start it in another terminal: cd nath-backend && npm run dev`);
  }) };
  return {
    define: {
      'import.meta.env.VITE_API_BASE_URL': JSON.stringify(apiBase),
      'import.meta.env.VITE_LEGACY_API_BASE_URL': JSON.stringify(legacyBase),
    },
    plugins: [react(), tailwindcss(), approvedPublicFiles(), keepPreparedPackages()],
    cacheDir: testCacheDir(),
    // Used only by parts that load later. Prepared at the start, so opening such a part never changes the packages of an open page.
    optimizeDeps: { include: ['jsqr', 'recharts', 'xlsx', 'fflate'] },
    build: { copyPublicDir: false },
    resolve: { dedupe: ['libphonenumber-js'], alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
      '@credential-policy': resolve(sharedPolicy, 'credential-policy.js'),
      '@contact-policy': resolve(sharedPolicy, 'contact-policy.js'),
      '@login-id': resolve(sharedPolicy, 'login-id.js'),
    } },
    server: command === 'serve'
      ? {
          host: env.DEV_SERVER_HOST || '0.0.0.0',
          port,
          strictPort: true,
          fs: { allow: [searchForWorkspaceRoot(process.cwd()), sharedPolicy, fileURLToPath(new URL('../nath-backend/src/jki-dyeing/app/src/engine/formula-runtime.js', import.meta.url)), fileURLToPath(new URL('../nath-backend/src/jki-dyeing/app/src/engine/closing-filter.js', import.meta.url))] },
          proxy: {
            '/api': proxyOptions,
            '/health/': proxyOptions,
          },
        }
      : undefined,
  };
});
