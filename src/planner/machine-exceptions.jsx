import { useRef } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { http, plannerHttp, errorMessage } from '../services/http/client';
import PlanningWarnings from './planning-warnings.jsx';

// The Machine Plan is the one place to resolve planning exceptions (missing Job Cards, Excel history lots,
// oversized fresh orders, held orders). A decision re-plans once and refreshes every page that shows the plan.
export default function MachineExceptions({ onResolved }) {
  const cache = useQueryClient();
  const running = useRef(false);
  const view = useQuery({ queryKey: ['planning-overview'], staleTime: 5000,
    queryFn: async ({ signal }) => (await http.get('/workspaces/planning', { signal })).data.data });
  const act = useMutation({
    mutationFn: async ([path, body]) => (await plannerHttp.post(path, body, { headers: { 'x-jki': '1' }, timeout: 120_000 })).data,
    onSettled: (_data, _error, [path]) => {
      running.current = false;
      // Acknowledge, dismiss and restore do not change the plan.
      if (path !== '/nath/exceptions') onResolved?.();
      return Promise.all(['planning-overview', 'planning-exceptions', ...(path === '/nath/exceptions' ? [] : ['unified-orders', 'workspace-order', 'dashboard-overview'])]
        .map(key => cache.invalidateQueries({ queryKey: [key] })));
    },
  });
  // The last list stays while it refreshes. Without any list, say so and offer another try instead of showing nothing.
  if (!view.data?.exceptions) return view.isError ? <section className="pex noprint mb12" aria-label="Planning exceptions"><div className="pex-row" role="alert">
    <h2>Planning exceptions</h2><span className="pex-note">{errorMessage(view.error)}</span>
    <button type="button" className="pex-control" disabled={view.isFetching} onClick={() => view.refetch()}>{view.isFetching ? 'Loading…' : 'Try again'}</button></div></section> : null;
  const run = (path, body) => { if (running.current) return; running.current = true; act.mutate([path, body]); };
  const actions = {
    review: review => run('/nath/pendency/generate', { review }),
    mark: body => run('/nath/exceptions', body),
    hold: (action, ids, note) => run('/holds/' + action, { ids, why: 'Planning exception', note }),
  };
  const skipped = act.data?.skipped || [];
  return <div className="noprint mb12">
    {act.isError && <p role="alert" className="small">{errorMessage(act.error)}</p>}
    {skipped.length > 0 && <p role="status" className="small">{skipped.length} not changed: {skipped.slice(0, 5).map(row => row.id + ' · ' + row.reason).join(' ')}</p>}
    <PlanningWarnings exceptions={view.data.exceptions} actions={actions} busy={act.isPending}/>
  </div>;
}
