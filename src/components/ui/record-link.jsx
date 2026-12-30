import { ContextLink } from './workspace-navigation';
import { jobCardHref, orderHref } from '@/constants/navigation';

const targets = { order: orderHref, jobCard: jobCardHref };

/** The number of an order or job card in a table. It opens that record; the row keeps its own click.
 *  ERP writes 0 for a line that belongs to no order: nothing to open. */
export function RecordLink({ kind, id }) {
  const value = String(id ?? '').trim();
  if (!/[1-9a-z]/i.test(value)) return value || '—';
  return <ContextLink className="tabular font-medium text-primary underline-offset-2 hover:underline focus-visible:underline"
    to={targets[kind](value)} onClick={event => event.stopPropagation()} onKeyDown={event => event.stopPropagation()}>{value}</ContextLink>;
}
