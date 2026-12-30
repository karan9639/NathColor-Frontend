import { useQuery } from '@tanstack/react-query';
import { useUrlSearch } from '../hooks/use-workspace-query.js';
import { orderHref } from '../constants/navigation.js';
import { errorMessage } from '@/services/http/client';
import { readOrderHoldEligibility } from '@/services/order-holds.service';

const text = value => String(value ?? '').trim();
const FIELDS = { cust: ['Customer', 'All customers'], fabric: ['Fabric', 'All fabrics'], colour: ['Colour', 'All colours'], why: ['Hold reason', 'All reasons'] };
// A hold of an order, of an issued lot (info) and of a planned lot (cust, orders, note) are read the same way.
const facts = row => ({ cust: text(row.info?.cust ?? row.cust), fabric: text(row.info?.fabric ?? row.fabric), colour: text(row.info?.colour ?? row.colour), why: text(row.why ?? row.note) });

export function filterHolds(rows, { q = '', type = '', ...picked } = {}) {
  const words = text(q).toUpperCase().split(/[\s,;]+/).filter(Boolean);
  // several Order IDs find each of them, other words must all be there
  const ids = words.length > 1 && words.every(word => /^\d{4,}$/.test(word));
  return rows.filter(row => {
    const is = facts(row), all = [row.oid, row.so && 'SO ' + row.so, row.ref, row.info?.lot, row.info?.orders, ...(row.orders || []), is.cust, is.fabric, is.colour, is.why, row.why && row.note].filter(Boolean).join(' | ').toUpperCase();
    return (ids ? words.some(word => all.includes(word)) : words.every(word => all.includes(word)))
      && (!type || (type === 'idle' ? !!row.idle : row.type === type)) && Object.keys(FIELDS).every(key => !picked[key] || is[key] === picked[key]);
  });
}
// The values of one filter, counted over the rows the other filters leave.
export function holdChoices(rows, filter, key) {
  const counts = new Map(filter[key] ? [[filter[key], 0]] : []);
  for (const row of filterHolds(rows, { ...filter, [key]: '' })) { const value = facts(row)[key]; if (value) counts.set(value, (counts.get(value) || 0) + 1); }
  return [...counts].sort((a, b) => a[0].localeCompare(b[0]));
}

export function useHoldsFilter() {
  const { draft, setDraft, search, params, update } = useUrlSearch();
  const filter = { q: search, type: params.get('type') || '' };
  for (const key of Object.keys(FIELDS)) filter[key] = params.get(key) || '';
  return { draft, setDraft, filter, update, active: Object.values(filter).some(Boolean),
    clear: () => { setDraft(''); update({ q: null, type: null, cust: null, fabric: null, colour: null, why: null }); } };
}

export function HoldsFilter({ find, rows, lots = [], types = {}, shown }) {
  const { draft, setDraft, filter, update, active, clear } = find, all = [...lots, ...rows];
  const typed = filterHolds(rows, { ...filter, type: '' }), n = type => filterHolds(typed, { type }).length;
  const kinds = [...Object.entries(types), ['idle', 'Nothing left to plan']].map(([key, label]) => [key, label, n(key)]).filter(([key, , count]) => count || key === filter.type);
  return <section className="card pad mb12 col gap8" aria-label="Find holds">
    <div className="row wrap gap8">
      <input className="input holds-search" type="search" aria-label="Search holds" placeholder="Order ID, customer, fabric, colour, lot or reason" value={draft} onChange={event => setDraft(event.target.value)}/>
      {Object.entries(FIELDS).map(([key, [label, every]]) => <select key={key} className="input holds-select" aria-label={label} value={filter[key]} onChange={event => update({ [key]: event.target.value })}>
        <option value="">{every}</option>{holdChoices(all, filter, key).map(([value, count]) => <option key={value} value={value}>{value} ({count})</option>)}</select>)}
      <select className="input holds-select" aria-label="Kind of hold" value={filter.type} onChange={event => update({ type: event.target.value })}>
        <option value="">All kinds</option>{kinds.map(([key, label, count]) => <option key={key} value={key}>{label} ({count})</option>)}</select>
    </div>
    <div className="row wrap gap8"><span className="small muted" role="status">{active ? `${shown} of ${all.length} holds` : `${all.length} holds`}</span>
      {active && <button type="button" className="btn sm ghost" onClick={clear}>Clear filters</button>}</div>
  </section>;
}

// An order that waits for something else is not in Holds: say what it waits for instead of an empty list.
export function NoHoldFound({ q, canCheck }) {
  const id = text(q), one = /^(?=.*\d)[A-Z0-9/_.-]{3,60}$/i.test(id);
  const lookup = useQuery({ queryKey: ['order-hold-eligibility', [id], false], enabled: canCheck && one, staleTime: 0, queryFn: ({ signal }) => readOrderHoldEligibility([id], signal) });
  const row = lookup.data?.[0];
  if (!canCheck || !one) return <>No hold matches. Change the search or clear the filters.</>;
  if (lookup.isPending) return <span role="status">Checking {id}…</span>;
  if (lookup.isError) return <>{errorMessage(lookup.error)}</>;
  return row?.detail ? <><b>{id}</b> · {row.detail}<br/>{row.release || 'This order is on hold, but not with these filters.'}<br/><a href={orderHref(id)}>Open order {id}</a></>
    : <>No hold matches {id}, and it is not an order in the current plan.</>;
}
