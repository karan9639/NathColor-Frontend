import { useEntryState, useEntrySelection } from '../hooks/use-entry-state.js';
import { useEffect, useState } from 'react';
import { useWorkspaceQuery } from '../hooks/use-workspace-query.js';
import { ContextLink as Link } from '../components/ui/workspace-navigation.jsx';
import { approvalKind } from './approval-drawer.jsx';
import { fabricIssues, StockActions } from './fabric-issues.jsx';
import { listLot, useStockForms } from './lot-stock.jsx';
import { compactIds } from './issue-plan.jsx';
import { MoveButton } from './lot-slots.jsx';
import LotTags from './lot-tags.jsx';
import { FilterBox } from './filter-box.jsx';
import { NEWEST, OLDEST, SortBy } from './sort-by.jsx';

const SIZE = 100;
const formatKg = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 1 });
const STATES = [['', 'All'], ['scheduled', 'Scheduled'], ['unassigned', 'No machine'], ['short', 'Stock short'], ['unlisted', 'Not in stock report'], ['approved', 'Approved'], ['held', 'Held']];

// The badge says that stock is short or not listed; only another reason is worth a second line.
const note = lot => (['short', 'unlisted'].includes(lot.stock?.state) ? '' : lot.stock?.reason) || lot.alternative || lot.lowReason || '';

// Every lot of the plan, one page at a time. Filters are in the address, so a link or Back returns to the same list.
export default function LotsView({ useRead, useSettled, canEdit, date, request, confirm, notify, toast, Drawer, HoldLines, LotDetails, Download, user }) {
  const [params, update] = useWorkspaceQuery();
  const day = params.get('day') || '', state = params.get('state') || (['scheduled', 'unassigned'].includes(day) ? day : '');
  const onDay = Number(day) > 0 ? day : '', shade = params.get('shade') || '', mc = params.get('mc') || '', sort = params.get('sort') || '', q = params.get('q') || '';
  const page = Math.max(0, Math.trunc(Number(params.get('page')) || 1) - 1);
  const [draft, setDraft] = useState(q), settled = useSettled(draft, 300);
  useEffect(() => { setDraft(old => old.trim() === q.trim() ? old : q); }, [q]);
  useEffect(() => { if (settled === draft && settled.trim() !== q.trim()) update({ q: settled.trim(), page: '' }); }, [settled]);
  const [opened, setOpened] = useEntryState('lots:open', null), [hold, setHold] = useState(null);
  const filters = { q, day: onDay, state, shade, mc, sort }, key = JSON.stringify([filters, page]);
  const { data, error, refreshing, reload } = useRead('/api/plan/lots?' + new URLSearchParams({ view: 'list', ...filters, limit: SIZE, offset: page * SIZE }), [], { keep: true });
  // A lot is known by its place in the plan, so a selection ends with the plan it was made in.
  const [picked, setPicked] = useEntrySelection('lots:picked', () => new Map(), JSON.stringify([filters, data?.reviewToken]));
  const dates = data?.dates || [];
  const change = values => update({ ...values, page: '' });
  const rows = (data?.rows || []).map(listLot), decide = canEdit && !!data?.reviewToken;
  const forms = useStockForms({ request, confirm, notify, toast, Drawer, reviewToken: data?.reviewToken, reload: () => { setPicked(new Map()); return reload(); } });
  const total = data?.total || 0, pages = Math.max(1, Math.ceil(total / SIZE)), chosen = [...picked.values()], approvable = chosen.filter(approvalKind);
  const toggle = (lots, on) => setPicked(old => { const next = new Map(old); for (const lot of lots) on ? next.set(lot.k, lot) : next.delete(lot.k); return next; });
  const all = rows.length > 0 && rows.every(lot => picked.has(lot.k));
  useEffect(() => { if (data && page >= pages) update({ page: '' }); }, [key, pages, !!data]);
  return <div className="col gap12 lots-view">
    <section className="card issue-lots" aria-label="Planned lots">
      <div className="issue-bar">
        <div className="tabs-row" role="group" aria-label="Lot state">{STATES.map(([value, label]) => <button key={value} type="button" aria-pressed={state === value} className={'tab-btn' + (state === value ? ' on' : '')}
          onClick={() => change({ state: value, day: onDay })}>{label}{data && <span className="cnt">{value ? data.counts[value] : data.all}</span>}</button>)}</div>
      </div>
      <FilterBox active={[onDay, shade, mc].filter(Boolean).length} search={<input className="input grow" type="search" aria-label="Search lots" placeholder="Lot, order, colour, fabric or customer" value={draft} onChange={event => setDraft(event.target.value)}/>}
        tools={<Download href={"/api/export/lots.xlsx?" + new URLSearchParams(filters)}>Download Report</Download>}>
        <select className="input" aria-label="Date" value={onDay} onChange={event => change({ day: event.target.value })}><option value="">All dates</option>
          {dates.map((value, i) => <option key={value} value={i + 1}>{date(value, 'ddd dd-mmm')}</option>)}</select>
        <select className="input" aria-label="Shade" value={shade} onChange={event => change({ shade: event.target.value })}><option value="">All shades</option>
          {['WHITE', 'LIGHT', 'MEDIUM', 'DARK', 'BLACK'].map(value => <option key={value}>{value}</option>)}</select>
        {mc && <button type="button" className="chip-btn on" onClick={() => change({ mc: '' })} aria-label={'Remove machine filter ' + mc}>{mc} ×</button>}
        <SortBy value={sort} dated={[OLDEST, NEWEST]} keys={['date', 'mc', 'batch', 'cust', 'fabric', 'colour', 'priority', 'stock', 'kg', 'load', 'required']} onChange={value => change({ sort: value })}/>
      </FilterBox>
      {canEdit && chosen.length > 0 && <div className="row wrap gap8 issue-reasons" role="status"><strong>{chosen.length} selected</strong>
        {approvable.length > 0 && data?.reviewToken && <button type="button" className="btn primary small" onClick={() => forms.onApprove(approvable)}>Approve {approvable.length} without stock</button>}
        <button type="button" className="btn outline small" onClick={() => setHold([...new Set(chosen.flatMap(lot => lot.oids))])}>Hold orders</button>
        <button type="button" className="btn ghost small" onClick={() => setPicked(new Map())}>Clear</button></div>}
      {error && <p role="alert" className="clean-alert"><span>{error}</span><button type="button" className="btn small" onClick={reload}>Try again</button></p>}
      {!data ? !error && <p role="status" className="issue-empty">Loading lots…</p> : !rows.length ? <p className="issue-empty">No lots match.</p> :
        <div className={'tablewrap max issue-table lots-table' + (canEdit ? ' picks' : '')} aria-busy={!!refreshing}><table className="t"><thead><tr>
          {canEdit && <th scope="col" className="cb"><input type="checkbox" aria-label="Select this page" checked={all} onChange={event => toggle(rows, event.target.checked)}/></th>}
          <th scope="col">Lot</th><th scope="col">Date</th><th scope="col">Fabric and colour</th><th scope="col">Customer</th><th scope="col" className="n">KG</th><th scope="col" className="n">Load</th><th scope="col">Required</th><th scope="col">Status</th><th scope="col"><span className="sr-only">Action</span></th>
        </tr></thead><tbody>{rows.map(lot => <tr key={lot.k}>
          {canEdit && <td className="cb"><input type="checkbox" aria-label={'Select ' + (lot.ref || lot.ids)} checked={picked.has(lot.k)} onChange={event => toggle([lot], event.target.checked)}/></td>}
          <td className="issue-lot">{lot.ref ? <button type="button" className="textlink" aria-haspopup="dialog" onClick={() => setOpened(lot.ref)}>{lot.ref}</button> : <strong>No machine</strong>}
            <small title={lot.ids}>{[lot.openLots, compactIds(lot.ids, 2)].filter(Boolean).join(' · ')}</small></td>
          <td className="nowrap" data-label="Date">{lot.day ? <Link to={'/planning/jki-dyeing/machine/' + lot.day}>{date(lot.date, 'ddd dd-mmm')}</Link> : '—'}{lot.mc && <small>{lot.mc} B{lot.batch}</small>}</td>
          <td className="issue-fabric" data-label="Fabric">{lot.fabric}<small>{lot.colour}</small></td>
          <td className="issue-cust" data-label="Customer">{lot.cust}{lot.custCount > 1 && ' +' + (lot.custCount - 1)}</td>
          <td className="n" data-label="KG">{formatKg.format(lot.kg)}</td><td className="n" data-label="Load">{lot.day ? Math.round(lot.util * 100) + '%' : '—'}</td>
          <td className="nowrap" data-label="Required">{lot.req ? date(lot.req, 'dd-mmm') : '—'}{lot.labdip === 'NEEDED' && <small>Lab dip needed</small>}</td>
          <td className="issue-state"><LotTags planner labels={lot.labels}/>{!lot.stock && lot.check !== 'OK' && <span className="badge warn">{lot.check}</span>}
            {note(lot) && <small>{note(lot)}</small>}</td>
          <td className="issue-act">{decide && !lot.day && lot.slotKey && lot.stock?.state !== 'held' && <MoveButton lot={lot} request={request} date={date} refresh={reload}/>}{decide && !lot.shortApproval && <div className="issue-acts"><StockActions one group={fabricIssues([lot])[0]} canEdit {...forms}/></div>}</td>
        </tr>)}</tbody></table></div>}
      {data && total > 0 && <div className="table-foot row wrap gap8 small"><span className="grow">{page * SIZE + 1}–{Math.min(total, (page + 1) * SIZE)} of {total} lots · {formatKg.format(data.kg)} KG</span>
        {pages > 1 && <><button type="button" className="btn outline small" disabled={!page} onClick={() => update({ page: page > 1 ? page : '' })}>Previous</button><span>{page + 1} / {pages}</span>
          <button type="button" className="btn outline small" disabled={page + 1 >= pages} onClick={() => update({ page: page + 2 })}>Next</button></>}</div>}
    </section>
    {opened && <LotDetails lotRef={opened} user={user} onClose={() => setOpened(null)}/>}
    {hold && <HoldLines ids={hold} onClose={() => setHold(null)} onDone={() => { setPicked(new Map()); return reload(); }}/>}
    {forms.forms}
  </div>;
}
