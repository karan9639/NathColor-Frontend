import { lazy as reactLazy } from 'react';

// A page part is a separate file. After an update of the application (or a restart of the development server) an open
// browser still asks for the old file name. Try once more, then load the new version of the page, at most once a minute.
const KEY = 'nath.reloaded', PAUSE = 60_000;
const wait = ms => new Promise(resolve => setTimeout(resolve,ms));
export const isLoadError = error => /dynamically imported module|importing a module script failed|error loading|preload css|unexpected token '<'/i.test(String(error?.message || error));

function lastReload() { try { return Number(sessionStorage.getItem(KEY)) || 0; } catch { return Date.now(); } }
export function reloadOnce(now = Date.now()) {
  if (now-lastReload() < PAUSE) return false;
  try { sessionStorage.setItem(KEY,String(now)); } catch { return false; }
  globalThis.location.reload();
  return true;
}

export async function loadPart(load, {pause = 600, reload = reloadOnce} = {}) {
  try { return await load(); } catch (first) {
    if (!isLoadError(first)) throw first;
    await wait(pause);
    try { return await load(); } catch (error) {
      if (isLoadError(error) && reload()) return new Promise(() => {}); // the page is loading again
      throw error;
    }
  }
}
export const lazy = load => reactLazy(() => loadPart(load));
