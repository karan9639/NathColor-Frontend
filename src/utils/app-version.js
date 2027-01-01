// Which build this page runs, which one the server has now, and whether a reload would lose something.
// The start file of a build carries a hash in its name, so the page itself tells the version. The development server has none.
const ENTRY = /<script[^>]+type="module"[^>]+src="([^"]*\/assets\/[^"]+)"/;
const PAUSE = 60_000;
let typedOn = null, checked = 0, ready = false;
const listeners = new Set();

const running = () => globalThis.document?.querySelector('script[type=module][src*="/assets/"]')?.getAttribute('src') || null;
export const isBuilt = () => !!running();
/** true: the server has another build. false: the same, or it cannot be told. */
export async function versionChanged() {
  const own = running();
  if (!own) return false;
  try {
    const answer = await fetch('/', { cache: 'no-store', credentials: 'omit', headers: { accept: 'text/html' } });
    const now = answer.ok && ENTRY.exec(await answer.text())?.[1];
    if (now && now !== own && !ready) { ready = true; for (const tell of listeners) tell(); }
    return !!now && now !== own;
  } catch { return false; }
}
export const updateReady = () => ready;
export const watchUpdate = tell => { listeners.add(tell); return () => listeners.delete(tell); };

// Something typed on this page, an open dialog or an open lot of a station may not be saved yet.
globalThis.document?.addEventListener('input', event => { if (event.isTrusted) typedOn = location.pathname; }, true);
export const mayHoldEntries = () => !!globalThis.document && (typedOn === location.pathname || !!document.querySelector('[role=dialog],[role=alertdialog],.scan-result'));

/** Looks for a new build now and then while the page is open. A page that was left alone for long and holds nothing loads it itself. */
export function followVersion(reload) {
  let hiddenAt = 0;
  const look = async () => {
    if (document.hidden || !navigator.onLine || ready || Date.now() - checked < PAUSE) return;
    checked = Date.now();
    await versionChanged();
  };
  const visible = async () => {
    if (document.hidden) { hiddenAt = Date.now(); return; }
    const away = hiddenAt ? Date.now() - hiddenAt : 0;
    await look();
    if (ready && away > 10 * PAUSE && !mayHoldEntries()) reload();
  };
  const timer = setInterval(look, 10 * PAUSE);
  document.addEventListener('visibilitychange', visible);
  window.addEventListener('online', look);
  return () => { clearInterval(timer); document.removeEventListener('visibilitychange', visible); window.removeEventListener('online', look); };
}
