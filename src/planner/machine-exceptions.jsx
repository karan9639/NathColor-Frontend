import { useQuery } from '@tanstack/react-query';
import { http, errorMessage } from '../services/http/client';
import { useExceptionActions } from './exception-actions.js';
import PlanningWarnings from './planning-warnings.jsx';

// The Machine Plan is the one place to resolve planning exceptions (missing Job Cards, Excel history lots,
// oversized fresh orders, held orders). A decision re-plans once and refreshes every page that shows the plan.
export default function MachineExceptions({ onResolved }) {
  const { act, actions } = useExceptionActions(onResolved);
  const view = useQuery({ queryKey: ['planning-overview'], staleTime: 5000,
    queryFn: async ({ signal }) => (await http.get('/workspaces/planning', { signal })).data.data });
  // The last list stays while it refreshes. Without any list, say so and offer another try instead of showing nothing.
  if (!view.data?.exceptions) return view.isError ? <section className="pex noprint mb12" aria-label="Planning exceptions"><div className="pex-row" role="alert">
    <h2>Planning exceptions</h2><span className="pex-note">{errorMessage(view.error)}</span>
    <button type="button" className="pex-control" disabled={view.isFetching} onClick={() => view.refetch()}>{view.isFetching ? 'Loading…' : 'Try again'}</button></div></section> : null;
  return <div className="noprint mb12">
    {act.isError && <p role="alert" className="small">{errorMessage(act.error)}</p>}
    <PlanningWarnings exceptions={view.data.exceptions} actions={actions} busy={act.isPending}/>
  </div>;
}
