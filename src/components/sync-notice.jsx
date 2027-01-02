// Data refreshes by itself when something is saved anywhere (services/live-connection.js). Only when that connection is lost for
// a while does this line appear: the page then asks for new data every minute, and the person can ask at once.
import { useEffect, useState, useSyncExternalStore } from 'react';
import { RefreshCw } from 'lucide-react';
import { liveStatus, refreshNow, watchLive } from '@/services/live-connection';

const WAIT = 20_000, AGAIN = 60_000;
export function SyncNotice() {
  const live = useSyncExternalStore(watchLive, liveStatus) === 'live', [lost, setLost] = useState(false);
  useEffect(() => {
    setLost(false);
    if (live) return undefined;
    let again;
    const wait = setTimeout(() => { setLost(true); again = setInterval(() => { if (navigator.onLine && !document.hidden) refreshNow(); }, AGAIN); }, WAIT);
    return () => { clearTimeout(wait); clearInterval(again); };
  }, [live]);
  if (!lost) return null;
  return <div role="status" className="no-print flex shrink-0 items-center justify-center gap-3 border-b border-accent/20 bg-accent-soft px-3 py-1 text-sm text-accent">
    <span>{navigator.onLine ? 'Live updates are interrupted. The figures shown may be out of date.' : 'You are offline.'}</span>
    <button type="button" className="inline-flex min-h-9 items-center gap-1.5 font-medium underline underline-offset-2" onClick={refreshNow}><RefreshCw className="size-4" aria-hidden="true"/>Reload data</button></div>;
}
