import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { HOLD_REFRESH, HoldDialog } from '@/components/planning/hold-dialog';
import { errorMessage } from '@/services/http/client';
import { readOrderHoldEligibility, saveOrderHold } from '@/services/order-holds.service';

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
export const lotOrders = lot => [...new Set((lot.oids || lot.orders || lot.holdKeys || lot.oidList || []).filter(Boolean).map(String))];
// A lot that exists on the floor is never split, so only the whole of it can wait.
const isPhysical = lot => !!(lot.isBk || lot.jobCards?.length || lot.openLots || lot.fromDay || lot.xid || ['carry', 'redye', 'short', 'combined'].includes(lot.lk || lot.kind));

// The one Hold / Release of a lot, on every screen. A planned lot can be held whole or by order; an issued one (issuedDay) only whole.
export function LotHold({ lot, plan, issuedDay, action = 'hold', request, refresh }) {
  const [open, setOpen] = useState(false);
  const label = { hold: 'Hold', release: 'Release', change: 'Change hold' }[action];
  return <>
    <button type="button" className={'btn sm noprint ' + (action === 'release' ? 'primary' : 'outline')} aria-haspopup="dialog" aria-label={label + ' lot ' + (lot.ref || lotOrders(lot).join(', '))} onClick={() => setOpen(true)}>{label}</button>
    {open && <LotHoldDialog {...{ lot, plan, issuedDay, action, request, refresh }} onClose={() => setOpen(false)}/>}
  </>;
}

export function LotHoldDialog({ lot, plan, issuedDay, action, request, refresh, onClose }) {
  const cache = useQueryClient(), orders = lotOrders(lot), physical = isPhysical(lot), choose = action === 'hold' && !issuedDay && !physical && orders.length > 1;
  const [scope, setScope] = useState('lot'), byOrder = choose && scope === 'orders';
  const lookup = useQuery({ queryKey: ['order-hold-eligibility', orders, false], staleTime: 0, enabled: byOrder, queryFn: ({ signal }) => readOrderHoldEligibility(orders, signal) });
  const found = new Map((lookup.data || []).map(row => [String(row.id).toUpperCase(), row]));
  const records = byOrder ? orders.map(id => { const row = found.get(id.toUpperCase()); return { id, detail: row?.detail, blocked: row?.hold || '' }; })
    : [{ id: lot.ref || lot.key || orders.join(', '), name: lot.ref || orders.join(', '), detail: [lot.mc && lot.batch ? lot.mc + ' batch ' + lot.batch : lot.mc, lot.ref && plural(orders.length, 'order'), lot.fabric, lot.colour, lot.kg > 0 && Math.round(lot.kg * 10) / 10 + ' KG'].filter(Boolean).join(' · ') }];
  const save = (ids, { why, release, note }) => byOrder ? saveOrderHold(ids, 'hold', { why, release, note })
    : issuedDay ? request('/api/holds/' + action, { ids: ['LOT:' + issuedDay + ':' + lot.ref], why, note, ...(release ? { release } : {}) })
      : request('/api/plan/slots', { action: action === 'release' ? 'release' : 'hold', key: lot.slotKey || lot.key, planId: plan.planId, draft: !!plan.draftOnly, revision: plan.revision, release, note: [why, note].filter(Boolean).join(' · ') || 'Released by the planner' });
  const notes = action !== 'hold' ? [] : [physical && orders.length > 1 && `It is one prepared lot of ${plural(orders.length, 'order')} (${orders.slice(0, 4).join(', ')}${orders.length > 4 ? ' …' : ''}), so all of them wait.`,
    lot.prePlan === 'Fixed Plan' && 'Its fixed DYE ON date stays on record and can be missed while the lot waits.'].filter(Boolean);
  const [why, ...rest] = String(lot.note || '').split(' · ');
  return <HoldDialog kind={byOrder ? 'order' : issuedDay ? 'issued' : 'lot'} action={action} records={records} name={byOrder ? 'orders of ' + (lot.ref || 'this lot') : ''} notes={byOrder ? [] : notes}
    scope={choose ? { value: scope, onChange: setScope, choices: [['lot', 'Entire lot'], ['orders', 'Selected orders']] } : null}
    initial={action === 'change' ? { why, note: rest.join(' · '), release: lot.releaseDate } : undefined}
    loading={byOrder && lookup.isPending} problem={byOrder && lookup.isError ? errorMessage(lookup.error) : ''} retry={() => lookup.refetch()} save={save} onClose={onClose}
    onSaved={result => { for (const key of HOLD_REFRESH) void cache.invalidateQueries({ queryKey: [key] }); return refresh?.(result); }}/>;
}

// Planned lots that a planner took out of the plan. date(serial, 'iso') as the planner formats dates.
export function HeldLots({ plan, date, ...actions }) {
  if (!plan?.machineHolds?.length) return null;
  return <details className="card plan-fold mb12 noprint" aria-label="Lots on hold">
    <summary>Lots on hold ({plan.machineHolds.length})</summary>
    {plan.machineHolds.map(lot => { const held = { ...lot, releaseDate: lot.release ? date(lot.release, 'iso') : '' }; return <div key={lot.key} className="row wrap gap8">
      <div className="grow"><strong>{lot.ref || 'Lot'}</strong> · {lot.orders?.join(', ')} {lot.kg && '· ' + Math.round(lot.kg * 10) / 10 + ' KG'}
        {lot.cust && <div className="small">{[lot.cust, lot.fabric, lot.colour].filter(Boolean).join(' · ')}</div>}
        <div className="small muted">{[lot.note, lot.release ? 'Release Date ' + date(lot.release) : 'Until released'].filter(Boolean).join(' · ')}</div></div>
      <LotHold {...actions} lot={held} plan={plan} action="change"/><LotHold {...actions} lot={held} plan={plan} action="release"/>
    </div>; })}
  </details>;
}
