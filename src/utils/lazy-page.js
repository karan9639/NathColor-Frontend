import { Component, createElement as h, lazy as reactLazy } from 'react';
import { isBuilt, mayHoldEntries, versionChanged } from './app-version.js';

// A page part is a separate file. It can be missing for a moment (network), or for good: after an update of the application an open
// browser still asks for the old file names. Every part is loaded through here, so all of them recover in the same way:
//   1. try again twice, and replace a wrong answer the browser may have kept for that file;
//   2. when the application was updated and nothing on the page can be lost, load the new version, once;
//   3. otherwise say so in the place of the part. The page around it stays as it is, and "Try again" really loads again.
const KEY = 'nath.reloaded', PAUSE = 60_000;
const wait = ms => new Promise(resolve => setTimeout(resolve,ms));
export const isLoadError = error => /dynamically imported module|module script failed|error loading|preload css|unexpected token '<'|valid javascript mime/i.test(String(error?.message || error));

function lastReload() { try { return JSON.parse(sessionStorage.getItem(KEY)) || {}; } catch { return { at: Date.now() }; } }
/** Never twice within a minute, and never twice for the same missing file. */
export function reloadOnce(file = '', now = Date.now()) {
  const last = lastReload();
  if (now-(Number(last.at ?? last) || 0) < PAUSE || file && last.file === file) return false;
  try { sessionStorage.setItem(KEY,JSON.stringify({at:now,file})); } catch { return false; }
  globalThis.location.reload();
  return true;
}

// Chrome and Firefox name the file in the error. Safari does not; there the import itself is read.
function fileOf(error, load) {
  const named = /(?:https?:\/\/|\/)\S+\.(?:m?jsx?|css)\b\S*/.exec(String(error?.message || ''))?.[0], written = /import\(\s*["'`]([^"'`]+)["'`]/.exec(String(load))?.[1];
  try { return named ? new URL(named, globalThis.location?.href).href : written ? new URL(written, import.meta.url).href : ''; } catch { return ''; }
}
const IMPORTS = /(?:\bfrom|\bimport)\s*["']([^"']+)["']/g;
/** Asks for the file and the files it needs. 'ok': all there. 'gone': the server does not have one of them. 'offline': no answer. */
export async function inspect(start) {
  if (!start) return 'unknown';
  const todo = [start], seen = new Set(todo);
  for (let file; file = todo.shift();) {
    let answer, text;
    const right = () => answer.ok && !/text\/html/.test(answer.headers.get('content-type') || '');
    try {
      answer = await fetch(file);
      // The answer may come from the cache of the browser. Only a new one counts, and it replaces the kept one.
      if (!right()) answer = await fetch(file, { cache: 'reload' });
      if (!right()) return 'gone';
      text = /\.css\b/.test(file) ? '' : await answer.text();
    } catch { return 'offline'; }
    for (const [, name] of text.matchAll(IMPORTS)) {
      if (!/^[./]/.test(name)) continue;
      const next = new URL(name, file);
      if (next.origin === new URL(start).origin && !seen.has(next.href) && seen.size < 60) { seen.add(next.href); todo.push(next.href); }
    }
  }
  return 'ok';
}
// The build asks for the style of a part only once. When that failed, the style is fetched here before the part is tried again.
function restoreStyle(file) {
  if (!/\.css\b/.test(file) || !globalThis.document) return null;
  return new Promise(done => {
    const link = Object.assign(document.createElement('link'), { rel: 'stylesheet', href: file, onload: done, onerror: done });
    document.head.append(link);
  });
}

export async function loadPart(load, {pauses = [600,2000], reload = reloadOnce, look = inspect, changed = versionChanged, built = isBuilt, busy = mayHoldEntries} = {}) {
  let error, found, file;
  for (let turn = 0; ; turn++) {
    try { return await load(); } catch (reason) {
      if (!isLoadError(reason)) throw reason;
      error = reason;
      file = fileOf(reason,load);
    }
    if (turn === pauses.length) break;
    await wait(pauses[turn]);
    found = await look(file);
    if (found === 'ok') await restoreStyle(file);
  }
  const offline = found === 'offline' || globalThis.navigator?.onLine === false;
  // The development server has no versions: there a missing file always means that it was started or prepared again.
  const updated = !offline && (await changed() || !built() && found === 'gone');
  if (updated && !busy() && reload(file)) return new Promise(() => {}); // the page is loading again
  throw Object.assign(new Error(String(error?.message || error), { cause: error }), { part: offline ? 'offline' : updated ? 'updated' : 'failed' });
}
/** For code without a screen of its own (Excel, upload): the caller shows the error, the page is never loaded again. */
export const loadModule = load => loadPart(load, { reload: () => false });

const TEXT = {
  offline: 'No connection. This part loads by itself when the connection is back.',
  updated: 'NathColor+ was updated. Load the new version to open this part. Save your entries on this page first.',
  failed: 'This part could not be loaded. The rest of the page still works.',
};
export const loadText = error => TEXT[error?.part] || TEXT.failed;
// It also stands inside the planner, whose styles are separate, so it brings its own.
const box = { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8, padding: 12, fontSize: 14, lineHeight: 1.4 };
const press = { minHeight: 40, padding: '6px 14px', border: '1px solid #cfd6e0', borderRadius: 8, background: '#fff', color: '#b5293b', font: 'inherit', fontWeight: 600, cursor: 'pointer' };
export function LoadFailed({ error, retry }) {
  return h('div', { role: 'alert', style: box }, h('span', { style: { flex: '1 1 200px' } }, loadText(error)),
    h('button', { type: 'button', style: press, onClick: retry }, 'Try again'),
    error?.part === 'updated' && h('button', { type: 'button', style: press, onClick: () => globalThis.location.reload() }, 'Load new version'));
}

/** React.lazy that can recover. Failed: what stands in the place of a part that could not be loaded; it gets the part's props too. */
export function lazy(load, Failed = LoadFailed) {
  // React keeps the failure of a lazy part for ever. A new attempt needs a new one, made only after the failure is on the screen:
  // until then React may ask again for the old one.
  const make = () => reactLazy(() => loadPart(load));
  let current = make();
  return class LazyPart extends Component {
    state = { error: null, Part: current };
    static getDerivedStateFromError(error) { return { error: error || new Error('Unknown error') }; }
    componentDidCatch(error) {
      if (!isLoadError(error)) return;
      if (current === this.state.Part) current = make();
      if (error.part === 'offline') window.addEventListener('online', this.retry, { once: true });
    }
    componentWillUnmount() { window.removeEventListener('online', this.retry); }
    retry = () => { window.removeEventListener('online', this.retry); this.setState({ error: null, Part: current }); };
    render() {
      const { error, Part } = this.state;
      if (!error) return h(Part, this.props);
      if (!isLoadError(error)) throw error; // a defect of the part itself: for the boundary of the page
      return h(Failed, { ...this.props, error, retry: this.retry });
    }
  };
}
