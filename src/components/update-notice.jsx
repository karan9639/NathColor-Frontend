// The server has a newer NathColor+ than this page. The person decides when to load it, so nothing typed is lost.
import { useEffect, useSyncExternalStore } from 'react';
import { followVersion, updateReady, watchUpdate } from '@/utils/app-version';
import { reloadOnce } from '@/utils/lazy-page';

export function UpdateNotice() {
  const ready = useSyncExternalStore(watchUpdate, updateReady);
  useEffect(() => followVersion(() => reloadOnce()), []);
  if (!ready) return null;
  return <div role="status" className="no-print flex shrink-0 flex-wrap items-center justify-center gap-x-3 border-b border-accent/20 bg-accent-soft px-3 py-1 text-sm text-accent">
    <span>A new version is ready. Save your entry first.</span>
    <button type="button" className="inline-flex min-h-9 items-center font-medium underline underline-offset-2" onClick={() => window.location.reload()}>Update now</button></div>;
}
