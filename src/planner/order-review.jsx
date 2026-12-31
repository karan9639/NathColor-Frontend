// What keeps one order out of the plan, with its decision, on the page where the planner sees it.
import './exceptions.css';
import { useQuery } from '@tanstack/react-query';
import { Dialog } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { ContextLink } from '@/components/ui/workspace-navigation';
import { importHref } from '@/constants/navigation';
import { errorMessage } from '@/services/http/client';
import { Selection, exceptionQuery } from './planning-warnings.jsx';
import { useExceptionActions } from './exception-actions.js';

const same = (value, order) => String(value || '').split(',').some(id => id.trim().toUpperCase() === String(order).trim().toUpperCase());

export function OrderReview({ order, canEdit, onClose, onSaved }) {
  const { act, actions } = useExceptionActions(error => { if (!error) { onSaved?.(); onClose(); } }), list = useQuery(exceptionQuery);
  const rows = (list.data?.items || []).filter(row => ['approval', 'error', 'warning'].includes(row.category) && same(row.orderId, order));
  return <Dialog open title={'Data check of order ' + order} className="max-w-2xl" closeDisabled={act.isPending} onOpenChange={open => !open && !act.isPending && onClose()} footer={<Button variant="outline" disabled={act.isPending} onClick={onClose}>Close</Button>}>
    <div className="flex flex-col gap-4 text-sm">
      {act.isError && <p role="alert" className="text-danger">{errorMessage(act.error)}</p>}
      {list.isError ? <p role="alert" className="text-danger">{errorMessage(list.error)} <Button size="sm" variant="outline" onClick={() => list.refetch()}>Try again</Button></p>
        : !list.data ? <p role="status" className="text-muted-foreground">Loading…</p>
        : !rows.length ? <p className="text-muted-foreground">Nothing is left to decide for this order. Generate the plan to include it.</p>
        : rows.map(row => <section key={row.id} className="flex flex-col gap-2" aria-label={row.type || 'Data check'}>
          <p className="break-words"><strong className="font-medium">{row.reason}</strong>{row.impact && <span className="block text-muted-foreground">{row.impact}</span>}</p>
          <p className="break-words text-muted-foreground">{[row.lot && 'Lot ' + row.lot, row.jobCard && 'Job Card ' + row.jobCard, row.fabric, row.colour, row.source && 'From ' + row.source].filter(Boolean).join(' · ')}</p>
          {canEdit && (row.kind || row.category !== 'error') ? <div className="pex"><Selection rows={[row]} actions={actions} busy={act.isPending} clear={() => {}}/></div>
            : row.action && <p>{row.action} <ContextLink className="font-medium text-primary underline" to={importHref('job-cards-opening')}>Import Job Cards</ContextLink></p>}
        </section>)}
    </div>
  </Dialog>;
}
