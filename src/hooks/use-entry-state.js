import { useCallback, useEffect, useMemo, useState } from 'react';

// What a screen remembers for one entry of the browser history: scroll positions, and small view choices (search, sort, page,
// tab) that are not in the address. Back, Forward and a reload find them again; opening a page anew starts clean.
const STORE = 'nathcolor.view', LIMIT = 60;
let entries = null;
// Selections are Sets and Maps, which plain JSON would empty on a reload.
const pack = (_key, value) => value instanceof Set ? { $set: [...value] } : value instanceof Map ? { $map: [...value] } : value;
const unpack = (_key, value) => value?.$set ? new Set(value.$set) : value?.$map ? new Map(value.$map) : value;
// The first page of every full load has no key of its own.
export const entryKey = (id, path) => id && id !== 'default' ? id : 'first:' + path;
const key = () => entryKey(window.history.state?.key, window.location.pathname);

function all() {
  if (entries) return entries;
  entries = new Map();
  try { entries = new Map(JSON.parse(sessionStorage.getItem(STORE), unpack) || []); } catch { /* private mode or old data */ }
  // An address that is typed or opened from outside is a new visit, not a return.
  if (performance.getEntriesByType?.('navigation')[0]?.type === 'navigate') for (const id of [...entries.keys()]) if (id.startsWith('first:')) entries.delete(id);
  window.addEventListener('pagehide', () => { try { sessionStorage.setItem(STORE, JSON.stringify([...entries], pack)); } catch { /* storage full or blocked */ } });
  return entries;
}
export function viewEntry(at = key()) {
  const map = all();
  if (!map.has(at)) {
    map.set(at, { scroll: {}, state: {}, open: {} });
    if (map.size > LIMIT) map.delete(map.keys().next().value);
  }
  return map.get(at);
}
// The address changed but the screen stayed: its new entry starts with what the old one held.
export function carryEntry(from, to, scroll) {
  const old = all().get(from);
  if (!old || from === to) return;
  const entry = viewEntry(to);
  entry.state = { ...old.state, ...entry.state };
  if (scroll) { entry.scroll = { ...old.scroll, ...entry.scroll }; entry.open = { ...old.open, ...entry.open }; }
}
// The next person on this computer starts clean.
export function forgetEntries() {
  entries?.clear();
  try { sessionStorage.removeItem(STORE); } catch { /* nothing kept */ }
}

/** useState that Back, Forward and a reload restore. `name` is unique on the screen; without a name nothing is kept. */
export function useEntryState(name, initial) {
  const [value, setValue] = useState(() => {
    const kept = name && typeof window !== 'undefined' && window.history ? all().get(key())?.state[name] : undefined;
    return kept !== undefined ? kept : typeof initial === 'function' ? initial() : initial;
  });
  useEffect(() => { if (name) viewEntry().state[name] = value; }, [name, value]);
  return [value, setValue];
}

/** Rows ticked for a bulk action. They belong to the filters they were ticked under (`context`): with other filters nothing is
 * ticked, so an action never reaches a row that is no longer on the list. `empty` makes an empty selection. */
export function useEntrySelection(name, empty, context) {
  const [kept, keep] = useEntryState(name, null), none = useMemo(empty, [context]);
  const set = useCallback(next => keep(old => {
    const now = old?.context === context ? old.value : empty();
    return { context, value: typeof next === 'function' ? next(now) : next };
  }), [context]);
  return [kept?.context === context ? kept.value : none, set];
}

/** The row whose details are open. Only its identity is kept: the details always show the row as it is on the list now. */
export function useEntryRecord(name, rows, idOf) {
  const [id, setId] = useEntryState(name, null);
  const row = id == null ? null : rows?.find(item => idOf(item) === id) ?? null;
  const gone = id != null && rows?.length > 0 && !row;
  useEffect(() => { if (gone) setId(null); }, [gone]);
  return [row, useCallback(next => setId(next ? idOf(next) : null), [])];
}
