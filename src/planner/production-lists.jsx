// The two lists over all dates: dye-house closings and finished lots. Filters are in the address and the Excel uses the same ones.
import { useEffect, useState } from 'react';
import { ClosingSheet, sendResult } from './closing-sheet.jsx';
import { useWorkspaceQuery } from '../hooks/use-workspace-query.js';
import { ContextLink } from '@/components/ui/workspace-navigation';
import { plannerHref } from './navigation.js';
import { LotLink } from './lot-detail.jsx';
import { FilterBox } from './filter-box.jsx';
import { SortBy } from './sort-by.jsx';
import { WorkExcel } from './work-excel.jsx';

const SIZE = 100, number = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 1 });
const kg = value => value == null ? '—' : number.format(value);
export const CLOSING_STATUSES = [['', 'All'], ['done', 'Done'], ['part', 'Part Done'], ['notdone', 'Not Done'], ['hold', 'Hold'], ['blank', 'Blank / Not Recorded']];
const NAMES = Object.fromEntries(CLOSING_STATUSES), TONE = { done: 'good', part: 'warn', notdone: 'crit', hold: 'info', blank: '' };
// The status of an issued lot, as the server lists it. Blank means that nobody recorded one; it is never Not Done.
export function closingStatus(lot) {
  const status = lot.entry?.status;
  if (status === 'Done') return 'done';
  if (status === 'Part done') return 'part';
  if (status === 'Not done') return String(lot.entry.reason || '').trim().toUpperCase().startsWith('HOLD') ? 'hold' : 'notdone';
  return lot.planningHold ? 'hold' : 'blank';
}

function useList(path, keys, useRead) {
  const [params, update] = useWorkspaceQuery(), page = Math.max(0, Math.trunc(Number(params.get('page')) || 1) - 1), q = params.get('q') || '', [text, setText] = useState(q);
  useEffect(() => { setText(old => old.trim() === q ? old : q); }, [q]);
  useEffect(() => { if (text.trim() === q) return undefined; const timer = setTimeout(() => update({ q: text.trim(), page: '' }), 250); return () => clearTimeout(timer); }, [text, q]);
  const filters = new URLSearchParams(keys.map(key => [key, params.get(key)]).filter(([, value]) => value));
  const read = useRead(path + (path.includes('?') ? '&' : '?') + filters + (filters.size ? '&' : '') + 'choices=1&limit=' + SIZE + '&offset=' + page * SIZE, [], { keep: true });
  return { params, active: [...filters.keys()].filter(key => !['q', 'sort', 'status'].includes(key)).length, update: values => update({ page: '', ...values }), page, text, setText, filters, ...read };
}
const Choice = ({ label, name, list, options, all }) => <select className="input" aria-label={label} value={list.params.get(name) || ''} onChange={event => list.update({ [name]: event.target.value })}>
  <option value="">{all}</option>{(options || (list.params.get(name) ? [list.params.get(name)] : [])).map(value => <option key={value}>{value}</option>)}</select>;
const DateBox = ({ label, name, list }) => <label className="row gap4 small">{label}<input className="input" type="date" value={list.params.get(name) || ''} onChange={event => list.update({ [name]: event.target.value })}/></label>;
function Pages({ list, total, note }) {
  const pages = Math.max(1, Math.ceil(total / SIZE)), { page } = list;
  return total > 0 && <div className="table-foot row wrap gap8 small"><span className="grow">{page * SIZE + 1}–{Math.min(total, (page + 1) * SIZE)} of {total} lots{note}</span>
    {pages > 1 && <><button type="button" className="btn outline small" disabled={!page} onClick={() => list.update({ page: page > 1 ? page : '' })}>Previous</button><span>{page + 1} / {pages}</span>
      <button type="button" className="btn outline small" disabled={page + 1 >= pages} onClick={() => list.update({ page: page + 2 })}>Next</button></>}</div>;
}
const State = ({ list, empty }) => list.error ? <p role="alert" className="clean-alert"><span>{list.error}</span><button type="button" className="btn small" onClick={list.reload}>Try again</button></p>
  : !list.data ? <p role="status" className="issue-empty">Loading…</p> : !list.data.rows.length ? <p className="issue-empty">{empty}</p> : null;

export function ClosingList({ useRead, date, upload, canEdit, request, notify, refresh }) {
  const list = useList('/api/closing/list', ['status', 'from', 'to', 'by', 'flow', 'mc', 'cust', 'brand', 'q', 'sort'], useRead), { data, params, update } = list, status = params.get('status') || '';
  // Selected lots stay selected while the page, the filters or the dates change.
  const [picked, setPicked] = useState(() => new Map()), [sheet, setSheet] = useState(null), [sending, setSending] = useState(false);
  const keyOf = lot => lot.day + '|' + lot.ref, rows = data?.rows || [], here = rows.length > 0 && rows.every(lot => picked.has(keyOf(lot)));
  const pick = (lots, on) => setPicked(old => { const next = new Map(old); for (const lot of lots) if (on) next.set(keyOf(lot), lot); else next.delete(keyOf(lot)); return next; });
  const chosen = [...picked.values()], fresh = lot => rows.find(row => keyOf(row) === keyOf(lot)) || lot, due = chosen.filter(lot => { const now = fresh(lot); return now.state !== 'blank' && !now.sent; });
  const again = async () => { await Promise.all([list.reload(), refresh?.()]); };
  const send = async body => {
    if (sending) return;
    setSending(true);
    try {
      const result = await request('/api/closing/send', body);
      if (!result.ok) return notify(result.error, 'err');
      const said = sendResult(result);
      notify(said.text, said.warn ? 'warn' : 'ok');
      setPicked(new Map());
      await again();
    } finally { setSending(false); }
  };
  return <section className="card issue-lots" aria-label="Closings of all dates">
    <FilterBox active={list.active} tools={<>
      <WorkExcel kind="closing" filters={list.filters} report={'/api/export/closings.xlsx?' + list.filters} canEdit={canEdit} upload={upload} onSaved={list.reload}/>
      {canEdit && data?.unsent > 0 && !picked.size && <button type="button" className="btn primary" disabled={sending} title="Sends every recorded closing of these filters that planning has not received, whatever its date" onClick={() => send({ all: true, filters: String(list.filters) })}>{sending ? 'Sending…' : `Send to Planning (${data.unsent})`}</button>}</>}
      search={<input className="input grow" type="search" aria-label="Search closings" placeholder="Order, lot, Job Card, customer, fabric, colour" value={list.text} onChange={event => list.setText(event.target.value)}/>}>
      <Choice label="Machine" name="mc" list={list} all="All machines" options={data?.choices?.machines}/><Choice label="Customer" name="cust" list={list} all="All customers" options={data?.choices?.customers}/><Choice label="Brand" name="brand" list={list} all="All brands" options={data?.choices?.brands}/>
      <select className="input" aria-label="Date used" value={params.get('by') || ''} onChange={event => update({ by: event.target.value })}><option value="">Plan date</option><option value="dyed">Dyeing date</option></select>
      <DateBox label="From" name="from" list={list}/><DateBox label="To" name="to" list={list}/>
      <SortBy value={params.get('sort') || ''} first="Newest first" keys={['date', 'mc', 'batch', 'cust', 'fabric', 'colour', 'lot', 'order', 'kg', 'dyed', 'dyedOn', 'required', 'status']} names={{ date: 'Plan date' }} onChange={sort => update({ sort })}/>
    </FilterBox>
    {picked.size > 0 && <div className="row wrap gap8 issue-reasons pick-bar" role="group" aria-label="Selected lots"><strong>{picked.size} selected</strong><span className="small muted">{kg(chosen.reduce((n, lot) => n + lot.kg, 0))} KG · {new Set(chosen.map(lot => lot.day)).size} date{new Set(chosen.map(lot => lot.day)).size === 1 ? '' : 's'}</span>
      <button type="button" className="btn primary small" onClick={() => setSheet(chosen.map(fresh))}>Update status</button>
      <button type="button" className="btn outline small" disabled={sending || !due.length} title={due.length ? '' : 'The selected lots have no closing to send'} onClick={() => send({ lots: due.map(({ day, ref }) => ({ day, ref })) })}>{sending ? 'Sending…' : `Send to Planning (${due.length})`}</button>
      <button type="button" className="btn ghost small" onClick={() => setPicked(new Map())}>Clear</button></div>}
    {sheet && <ClosingSheet lots={sheet} reasons={data?.reasons || []} date={date} request={request} notify={notify} onClose={() => setSheet(null)} onSaved={async () => { setPicked(new Map()); await again(); }}/>}
    {params.get('flow') && <div className="row wrap gap8 issue-reasons"><button type="button" className="chip-btn on" onClick={() => update({ flow: '' })}>Now in {params.get('flow')} ×</button></div>}
    {data && <div className="row wrap gap4 issue-reasons" role="group" aria-label="Closing status">{CLOSING_STATUSES.map(([key, label]) => <button key={key} type="button" className={'chip-btn plan-chip' + (status === key ? ' on' : '')} data-state={key || 'all'} aria-pressed={status === key} onClick={() => update({ status: key })}>{label} <b>{data.counts[key || 'all']}</b></button>)}</div>}
    <State list={list} empty="No closing matches these filters."/>
    {data?.rows.length > 0 && <div className="tablewrap max issue-table lots-table" aria-busy={!!list.refreshing}><table className="t"><thead><tr>{canEdit && <th scope="col" className="pick"><input type="checkbox" aria-label="Select all lots of this page" checked={here} onChange={event => pick(rows, event.target.checked)}/></th>}{['Lot', 'Plan date', 'Fabric and colour', 'Customer', 'Machine'].map(name => <th key={name} scope="col">{name}</th>)}<th scope="col" className="n">Planned KG</th><th scope="col" className="n">Dyed KG</th><th scope="col">Dyed on</th><th scope="col">Status</th><th scope="col"><span className="sr-only">Action</span></th></tr></thead>
      <tbody>{data.rows.map(lot => <tr key={lot.day + lot.ref} className={picked.has(keyOf(lot)) ? 'picked' : undefined}>
        {canEdit && <td className="pick"><input type="checkbox" aria-label={'Select ' + lot.ref} checked={picked.has(keyOf(lot))} onChange={event => pick([lot], event.target.checked)}/></td>}
        <td className="issue-lot"><LotLink day={lot.day} lotRef={lot.ref} className="textlink">{lot.manualLot || (['done', 'part'].includes(lot.state) ? 'N/A' : lot.ref)}</LotLink><small title={lot.ids}>{[lot.ref, lot.ids.length > 40 ? lot.ids.slice(0, 40) + '…' : lot.ids].join(' · ')}</small></td>
        <td className="nowrap" data-label="Plan date">{date(lot.day, 'dd-mmm-yy')}</td><td className="issue-fabric" data-label="Fabric">{lot.fabric}<small>{lot.colour}</small></td><td className="issue-cust" data-label="Customer">{lot.cust}<small>{lot.brand}</small></td>
        <td data-label="Machine">{lot.mc}</td><td className="n" data-label="Planned KG">{kg(lot.kg)}<small>{lot.mtr ? kg(lot.mtr) + ' m' : ''}</small></td><td className="n" data-label="Dyed KG">{kg(lot.kgDone)}</td><td className="nowrap" data-label="Dyed on">{lot.dyedOn ? date(lot.dyedOn, 'dd-mmm-yy') : '—'}</td>
        <td className="issue-state"><span className={'badge ' + TONE[lot.state]}>{NAMES[lot.state]}</span>{(lot.reason || lot.remarks) && <small>{[lot.reason, lot.releaseOn ? 'until ' + date(lot.releaseOn, 'dd-mmm-yy') : '', lot.remarks].filter(Boolean).join(' · ')}</small>}{lot.state !== 'blank' && !lot.sent && <small className="due">Not sent to planning</small>}</td>
        <td className="issue-act">{canEdit ? <button type="button" className={'btn small ' + (lot.state === 'blank' ? 'outline' : 'ghost')} aria-label={(lot.state === 'blank' ? 'Record closing of ' : 'Correct closing of ') + lot.ref} onClick={() => setSheet([lot])}>{lot.state === 'blank' ? 'Close lot' : 'Correct'}</button>
          : <ContextLink className="btn ghost small" aria-label={'Open closing of ' + lot.ref} to={plannerHref('closings/' + lot.day) + '?q=' + encodeURIComponent(lot.ref)}>Open</ContextLink>}</td></tr>)}</tbody></table></div>}
    {data && <Pages list={list} total={data.total} note={' · ' + kg(data.kg) + ' KG planned'}/>}
  </section>;
}

export function FinishedList({ useRead, date, actionOf, Download }) {
  const list = useList('/api/finishing?view=finished', ['from', 'to', 'mc', 'cust', 'q', 'sort'], useRead), { data, params, update } = list;
  return <section className="card issue-lots" aria-label="Finished lots">
    <FilterBox active={list.active} search={<input className="input grow" type="search" aria-label="Search finished lots" placeholder="Order, lot, Job Card, customer, fabric, colour" value={list.text} onChange={event => list.setText(event.target.value)}/>}>
      <Choice label="Machine" name="mc" list={list} all="All machines" options={data?.choices?.machines}/><Choice label="Customer" name="cust" list={list} all="All customers" options={data?.choices?.customers}/>
      <DateBox label="Finished from" name="from" list={list}/><DateBox label="To" name="to" list={list}/>
      <SortBy value={params.get('sort') || ''} first="Newest first" keys={['date', 'mc', 'cust', 'fabric', 'colour', 'lot', 'order', 'kg', 'dyedOn', 'status']} names={{ date: 'Finished date', kg: 'Dyed KG', status: 'Result' }} onChange={sort => update({ sort })}/><Download href={'/api/export/finishing.xlsx?view=finished&' + list.filters}>Download Report</Download></FilterBox>
    <State list={list} empty="No finished lot matches these filters."/>
    {data?.rows.length > 0 && <div className="tablewrap max issue-table lots-table" aria-busy={!!list.refreshing}><table className="t"><thead><tr>{['Lot', 'Finished', 'Fabric and colour', 'Customer'].map(name => <th key={name} scope="col">{name}</th>)}<th scope="col" className="n">Dyed KG</th><th scope="col" className="n">Planned m</th><th scope="col" className="n">Received m</th><th scope="col">Result</th><th scope="col"><span className="sr-only">Action</span></th></tr></thead>
      <tbody>{data.rows.map(lot => <tr key={lot.day + lot.ref}><td className="issue-lot"><LotLink day={lot.day} lotRef={lot.ref} className="textlink">{lot.manualLot || 'N/A'}</LotLink><small title={lot.ids}>{[lot.ref, String(lot.ids || '').slice(0, 40)].filter(Boolean).join(' · ')}</small></td>
        <td className="nowrap" data-label="Finished">{lot.finishedOn ? date(lot.finishedOn, 'dd-mmm-yy') : 'Date not recorded'}<small>{lot.dyedOn ? 'Dyed ' + date(lot.dyedOn, 'dd-mmm') : ''}</small></td><td className="issue-fabric" data-label="Fabric">{lot.fabric}<small>{lot.colour}</small></td><td className="issue-cust" data-label="Customer">{lot.cust}</td>
        <td className="n" data-label="Dyed KG">{kg(lot.kg)}</td><td className="n" data-label="Planned m">{lot.plannedMtr ? kg(lot.plannedMtr) : '—'}</td><td className="n" data-label="Received m">{kg(lot.recd ?? lot.finMtr)}{lot.shortExtra ? <small>{(lot.shortExtra > 0 ? '+' : '') + kg(lot.shortExtra)}</small> : null}</td>
        <td data-label="Result">{lot.how || lot.remark || 'Finished'}<small>{lot.finNote}</small></td><td className="issue-act">{!lot.erpClosed && actionOf(lot)}</td></tr>)}</tbody></table></div>}
    {data && <Pages list={list} total={data.total} note={' · ' + kg(data.kg) + ' KG'}/>}
  </section>;
}
