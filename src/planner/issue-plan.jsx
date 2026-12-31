import LotTags from './lot-tags.jsx';
import { ProductionResults } from "./production-results.jsx";
import { useRef, useState } from 'react';
import { useEntryState } from '@/hooks/use-entry-state';
import { useWorkspaceQuery } from '../hooks/use-workspace-query.js';
import { ContextLink as Link } from '../components/ui/workspace-navigation.jsx';
import PlanningWarnings from './planning-warnings.jsx';
import { plannerHref } from './navigation.js';
import IssueLotPanel from './issue-lot-panel.jsx';
import { lotOrders } from './lot-hold.jsx';
import ApprovalDrawer, { approvalKind, FabricApprovals, SHORT } from './approval-drawer.jsx';
import FabricIssues, { transferLots } from './fabric-issues.jsx';
import UndoIssue from './undo-issue.jsx';
import FillResult, { OpenSlots } from './fill-result.jsx';
import MapFabric from './map-fabric.jsx';
import { WorkExcel } from './work-excel.jsx';
import { SortBy, sortRows } from './sort-by.jsx';

const ISSUE_SORT = { mc: lot => lot.mc || null, batch: lot => lot.batch || null, cust: lot => lot.cust || null, fabric: lot => lot.fabric, colour: lot => lot.colour, kg: lot => lot.kg, order: lot => lot.ids };

const formatKg = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 1 });
const PAGE = 100;

// A long order list is summarised in the table; the full list stays in the tooltip and the lot details.
export function compactIds(text, shown = 3) {
  const ids = String(text || '').split(/\s*,\s*/).filter(Boolean);
  return ids.length <= shown ? ids.join(', ') : ids.slice(0, shown).join(', ') + ' +' + (ids.length - shown) + ' more';
}
// Which tab a lot of the issue day belongs to. Every lot is in exactly one.
export function lotTab(lot, blocked) {
  if (lot.greigeStatus === 'Held' || lot.tick === 'NO') return 'held';
  if (blocked || lot.deferred || lot.mark !== 'OK') return 'action';
  return lot.shortApproval || lot.materialApproval ? 'approved' : 'ready';
}
const REASONS = [['short', 'Stock short', lot => SHORT.has(lot.greigeStatus) && !lot.mappingRequired], ['unlisted', 'Not in stock report', lot => lot.mappingRequired],
  ['u3', 'U\u20113 available', lot => lot.u3AvailableKg > 0]];
// Links saved before the tabs existed.
const OLD = { ready: ['ready'], held: ['held'], stockshort: ['action', 'short'], partial: ['action', 'short'], unmatched: ['action', 'unlisted'], u3: ['action', 'u3'], review: ['action'], pending: ['action'] };

function LotTable({ lots, tab, openLot, canEdit, picked, setPicked, approve, withdraw, map, busy }) {
  const [limit, setLimit] = useState(PAGE);
  const selectable = setPicked ? lots.filter(approvalKind) : [];
  const actions = lot => {
    const kind = canEdit ? approvalKind(lot) : '';
    if (kind) return <div className="issue-acts"><button type="button" className="btn outline small" aria-haspopup="dialog" disabled={busy} onClick={() => approve([lot])}>{kind === 'short' ? 'Approve short stock' : 'Confirm material'}</button>{kind === 'material' && <button type="button" className="btn outline small" aria-haspopup="dialog" disabled={busy} onClick={() => map(lot)}>Map fabric</button>}</div>;
    if (canEdit && tab === 'approved' && !lot.materialApproval?.policyId) return <button type="button" className="btn ghost small" disabled={busy} onClick={() => withdraw(lot)}>Withdraw</button>;
    if (canEdit && lot.mappingConflict) return <button type="button" className="btn outline small" aria-haspopup="dialog" disabled={busy} onClick={() => map(lot)}>Correct mapping</button>;
    if (tab === 'held') return <Link className="btn outline small" to={plannerHref('holds')}>Review hold</Link>;
    return null;
  };
  const note = lot => tab === 'approved' ? [(lot.shortApproval || lot.materialApproval)?.by, (lot.shortApproval || lot.materialApproval)?.note].filter(Boolean).join(' · ')
    : tab === 'ready' ? (lot.verifyExistingMaterial ? 'Confirm existing material in Lot Making' : lot.lowReason ? String(lot.note || 'Small lot').split(' · ')[0] : '') : lot.issueReason || lot.transferMessage || '';
  return <div className={'tablewrap max issue-table' + (setPicked ? ' picks' : '')}>
    <table className="t">
      <thead><tr>
        {setPicked && <th scope="col" className="cb"><input type="checkbox" aria-label="Select every lot that can be approved" disabled={!selectable.length}
          checked={selectable.length > 0 && selectable.every(lot => picked.includes(lot.ref))} onChange={event => setPicked(event.target.checked ? selectable.map(lot => lot.ref) : [])}/></th>}
        <th scope="col">Lot</th><th scope="col">Fabric and colour</th><th scope="col">Customer</th><th scope="col" className="n">KG</th><th scope="col" className="n">Load</th>
        <th scope="col" className="n">{tab === 'action' ? 'Short KG' : 'From U\u20112 KG'}</th><th scope="col">Status</th><th scope="col"><span className="sr-only">Action</span></th>
      </tr></thead>
      <tbody>{lots.slice(0, limit).map(lot => <tr key={lot.k ?? lot.ref}>
        {setPicked && <td className="cb">{approvalKind(lot) && <input type="checkbox" aria-label={'Select ' + lot.ref} checked={picked.includes(lot.ref)}
          onChange={event => setPicked(event.target.checked ? [...picked, lot.ref] : picked.filter(ref => ref !== lot.ref))}/>}</td>}
        <td className="issue-lot"><button type="button" className="textlink" aria-haspopup="dialog" onClick={() => openLot(lot)}>{lot.ref || lot.openLots || 'New lot'}</button>
          <small title={lot.ids}>{[lot.mc && lot.mc + ' B' + lot.batch, lot.ids !== lot.ref && compactIds(lot.ids, 2)].filter(Boolean).join(' · ')}</small></td>
        <td className="issue-fabric" data-label="Fabric">{lot.greigeFabric || lot.fabric}<small>{lot.colour}</small></td>
        <td className="issue-cust" data-label="Customer">{lot.cust || '—'}</td>
        <td className="n" data-label="KG">{formatKg.format(lot.kg)}</td>
        <td className="n" data-label="Load">{lot.util ? Math.round(lot.util * 100) + '%' : '—'}</td>
        <td className="n" data-label={tab === 'action' ? 'Short KG' : 'From U\u20112 KG'}>{lot.jobworkAllocations?.length ? '—' : formatKg.format((tab === 'action' ? lot.greigeShortageKg : lot.greigeReservedKg) || 0)}</td>
        <td className="issue-state">{lot.labels ? <LotTags planner labels={lot.labels}/> : <span className={'badge ' + (tab === 'ready' || tab === 'approved' ? 'good' : 'warn')}>{lot.mappingRequired ? 'Not in stock report' : lot.greigeStatus || 'Check'}</span>}
          {note(lot) && <small>{note(lot)}</small>}
          {lot.u3AvailableKg > 0 && tab === 'action' && <small><Link to="/stock/greige?panel=commitments&status=short">Arrange U&#8209;3 transfer</Link> ({formatKg.format(lot.u3AvailableKg)} KG free)</small>}</td>
        <td className="issue-act">{actions(lot)}</td>
      </tr>)}</tbody>
    </table>
    {lots.length > limit && <p className="table-foot small">Showing {limit} of {lots.length} lots <button type="button" className="btn ghost small" onClick={() => setLimit(lots.length)}>Show all</button></p>}
  </div>;
}

function IssuedDays({ useRead, request, date, canEdit, busy, onDone }) {
  const { data, error, reload } = useRead('/api/issued'), [undo, setUndo] = useState(0);
  if (error && !data) return <p role="alert" className="clean-alert"><span>{error}</span><button type="button" className="btn small" onClick={reload}>Try again</button></p>;
  if (!data) return <p role="status">Loading issued plans…</p>;
  const days = data.days.slice(0, 30);
  if (!days.length) return <p>No plan is issued yet.</p>;
  return <>{undo > 0 && <UndoIssue day={undo} request={request} date={date} refresh={async () => { await reload(); await onDone(); }} onClose={() => setUndo(0)}/>}
    <div className="tablewrap"><table className="t"><thead><tr><th scope="col">Date</th><th scope="col" className="n">Lots</th><th scope="col" className="n">Open lots</th><th scope="col"><span className="sr-only">Action</span></th></tr></thead>
    <tbody>{days.map(day => <tr key={day.day}><td><Link to={plannerHref(day.history ? 'closings/' + day.day : 'machine/d' + day.day)}>{date(day.day)}</Link></td><td className="n">{day.lots}</td><td className="n">{day.openLots ?? '—'}</td>
      <td className="n"><span className="row gap4" style={{ justifyContent: 'flex-end' }}><Link className="btn ghost small" to={plannerHref('closings/' + day.day)}>Closing</Link>{canEdit && !/^Excel/.test(day.by || '') && <button type="button" className="btn outline small" aria-haspopup="dialog" disabled={busy} onClick={() => setUndo(day.day)}>Undo Issue</button>}</span></td></tr>)}</tbody></table></div></>;
}

export default function IssuePlan({ upload, Swatch, Drawer, issue, canEdit, request, useRead, reload, notify, confirm, date, shortDate, fixedDates }) {
  const [search, setSearch] = useEntryState('issue:search', '');
  // The open lot follows the plan: after a save it is found again by its orders, or stays as it was.
  const [opened, setOpened] = useEntryState('issue:open', null);
  const [params, update] = useWorkspaceQuery();
  const [busy, setBusy] = useState('');
  const [failure, setFailure] = useState('');
  const [done, setDone] = useState('');
  const [fill, setFill] = useState(null);
  const [mapping, setMapping] = useState(null);
  const [receipt, setReceipt] = useState(null);
  const [approving, setApproving] = useState(null);
  const [fabrics, setFabrics] = useState(false);
  const [picked, setPicked] = useState([]);
  const pending = useRef(false);
  const day = shortDate || date;

  // Newer reports arrived: the lots keep their last checked state, and the plan is updated before anything is issued.
  const behind = !!issue.needsUpdate, current = behind || issue.productionReady !== false && !issue.stale;
  const blocked = issue.issueBlocker || issue.partialError || (!current && (issue.productionAction?.message || 'Generate the latest plan.'));
  const eligible = blocked ? 0 : issue.partialReady;
  const lots = [...issue.rows, ...(issue.pending || []).filter(lot => lot.deferred || lot.issueDay)];
  const sameLot = lot => lotOrders(lot).join('|') === lotOrders(opened).join('|') && lot.openLots === opened.openLots && !!lot.isBk === !!opened.isBk;
  const openedLot = opened && (lots.filter(sameLot).sort((a, b) => (b.ref === opened.ref) - (a.ref === opened.ref))[0] || opened);
  const term = search.trim().toLowerCase();
  const matches = lot => !term || [lot.ref, lot.ids, lot.fabric, lot.greigeFabric, lot.colour, lot.mc, lot.issueReason, lot.cust, lot.manualLot, lot.openLots,
    lot.batch && 'Batch ' + lot.batch, lot.batch && 'B' + lot.batch, ...(lot.jobCards || [])].join(' ').toLowerCase().includes(term);
  const groups = { ready: [], action: [], approved: [], held: [] };
  for (const lot of lots) groups[lotTab(lot, !!blocked)].push(lot);
  const found = Object.fromEntries(Object.entries(groups).map(([key, list]) => [key, list.filter(matches)]));
  const [oldTab, oldReason] = OLD[params.get('material')] || [];
  const asked = params.get('view') || oldTab;
  const tab = ['ready', 'action', 'approved', 'held', 'issued'].includes(asked) ? asked : groups.ready.length || !groups.action.length ? 'ready' : 'action';
  const wanted = params.get('reason') || oldReason, reason = tab === 'action' ? REASONS.find(([key]) => key === wanted) : null;
  const shown = tab === 'issued' ? [] : reason ? found.action.filter(reason[2]) : found[tab];
  const sort = params.get('sort') || '', column = sort && ISSUE_SORT[sort.replace(/^-/, '')];
  const ordered = column ? sortRows(shown, { s: column }, sort.startsWith('-')) : shown;
  const show = (view, why = '') => { setPicked([]); update({ view, reason: why, material: '' }); };
  const byLot = params.get('by') === 'lots';
  const slots = issue.slotSummary, later = issue.later, editable = canEdit && !issue.issued;
  const readyKg = blocked ? 0 : [...groups.ready, ...groups.approved].reduce((sum, lot) => sum + lot.kg, 0);
  const facts = [['Planned', slots?.planned != null ? slots.planned + ' of ' + slots.total + ' slots' : lots.length + ' lots'], ['Ready KG', formatKg.format(readyKg)],
    ['Average load', slots?.avgLoad == null ? '' : Math.round(slots.avgLoad * 100) + '%'], ['U\u20112 stock', issue.greigeReport?.report_date || '']].filter(([, value]) => value);

  async function act(name, work) {
    if (pending.current) return;
    pending.current = true; setBusy(name); setFailure(''); setDone('');
    try {
      const result = await work();
      if (!result.ok) throw new Error(result.error || 'Please try again.');
      const skipped = (result.skipped || []).map(row => row.ref + ' · ' + row.reason).join(' ');
      if (result.planError || skipped) setFailure(result.planError || skipped);
      if (result.issued) { setReceipt(result); setFill(null); }
      if (result.fill) { setFill(result.fill); setReceipt(null); }
      if (name === 'withdraw') setDone('Approval withdrawn.');
      notify();
    } catch (error) { setFailure(error.message); }
    finally {
      await Promise.resolve().then(reload).catch(() => setFailure(message => message || 'Refresh this page to see the latest plan.'));
      pending.current = false; setBusy('');
    }
  }
  // After a decision: what was saved, and what it means for this date once the server has checked the stock again.
  const saved = async (problem, text) => {
    setApproving(null); setMapping(null); setPicked([]); setFailure(problem); setFill(null); setBusy('refresh'); setDone(text);
    await reload().catch(() => null);
    notify(); setBusy('');
  };
  const approve = lots => setApproving({ lots });
  const transfer = group => { const covered = transferLots(group); setApproving({ lots: covered, transfer: { u3Kg: group.u3Kg, total: group.lots.length } }); };
  const tabs = [['ready', 'Ready'], ['action', 'Action required'], ['approved', 'Approved'], ['held', 'Held'], ['issued', 'Issued']];
  const empty = term ? 'No lot matches this search.' : { ready: blocked ? 'No lot can be issued until the plan is current.' : 'No lot is ready.', action: 'Nothing needs a decision for this date.', approved: 'No approved exceptions for this date.', held: 'No lot of this date is on hold.' }[tab];

  return <div className="col gap12 issue-stock">
    {receipt && <section className="card pad col gap8" aria-label="Issue result">
      <div className="row wrap gap12"><strong role="status" className="grow">{receipt.lots} lots issued for {date(receipt.day)}{receipt.deferred ? ' · ' + receipt.deferred + ' stay in the plan' : ''}</strong>
        <Link className="btn outline small" to={plannerHref('/closings/' + receipt.day)}>Open issued plan</Link></div>
      {receipt.deferredRows?.length > 0 && <details><summary>Lots that stay in the plan</summary>
        <ul>{receipt.deferredRows.map(lot => <li key={lot.ref}>{lot.ref} · {lot.fabric} · {lot.issueReason}</li>)}</ul></details>}
    </section>}
    <section className="card issue-head" aria-label="Issue controls">
      <div className="grow"><h2>{date(issue.day)}</h2>
        <p role="status">{issue.issued ? 'This date is issued.' : <><strong>{eligible}</strong> of {lots.length} lots can be issued{!blocked && groups.approved.length > 0 && ', ' + groups.approved.length + ' by approval'}</>}</p></div>
      <dl className="issue-facts">{facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
      {canEdit && <div className="row gap8 issue-go">
        <button type="button" className="btn outline" disabled={!!busy || issue.issued} title="Keeps the ready lots and moves later lots with stock into the slots that are still open" onClick={() => act('fill', () => request('/api/issue/replan', {}))}>{busy === 'fill' ? 'Finding ready lots…' : 'Auto Fill Batches'}</button>
        {behind && !issue.issued ? <button type="button" className="btn primary" disabled={!!busy} onClick={() => act('update', () => request('/api/nath/pendency/generate', {}))}>{busy === 'update' ? 'Updating the plan…' : 'Update plan to issue'}</button>
        : <button type="button" className="btn primary" disabled={!!busy || !eligible || issue.issued} onClick={() => act('issue', () => request('/api/issue/go', { reviewToken: issue.reviewToken }))}>
          {busy === 'issue' ? 'Issuing lots…' : eligible ? 'Issue ' + eligible + ' lots' : 'Issue lots'}</button>}</div>}
      {(failure || done) && <p role={failure ? 'alert' : 'status'} className={'issue-note' + (failure ? ' bad' : '')}><span>{failure || done + (busy ? ' Checking stock…' : ' ' + eligible + ' of ' + lots.length + ' lots are ready.')}</span>{!busy && <button type="button" className="btn ghost small" onClick={() => { setFailure(''); setDone(''); }}>Close</button>}</p>}
    </section>
    {fill && <FillResult fill={fill} request={request} date={day} onClose={() => setFill(null)} openLot={ref => { const lot = lots.find(row => row.ref === ref); if (lot) setOpened(lot); }}/>}
    {issue.filtered && <p className="small muted">Filtered by merchandiser. Slots and load are for the whole factory.</p>}
    {blocked && !issue.issued && <div role="status" className="clean-alert"><span>{blocked}</span>
      {issue.productionAction?.kind === 'opening' && <Link className="btn outline small" to="/imports/job-cards-opening">Update Job Cards</Link>}
      {issue.productionAction?.kind === 'stock' && <Link className="btn outline small" to="/imports/greige-stock-u2">Update stock</Link>}</div>}
    {fixedDates}
    <section className="card issue-lots" aria-label="Lots of this date">
      <div className="issue-bar">
        <div className="tabs-row" role="group" aria-label="Lot status">{tabs.map(([key, label]) => <button key={key} type="button" aria-pressed={tab === key} className={'tab-btn' + (tab === key ? ' on' : '')} onClick={() => show(key)}>
          {label}{key !== 'issued' && <span className="cnt">{found[key].length}</span>}</button>)}</div>
        <input className="input" type="search" aria-label="Search lots" placeholder="Order, lot, fabric or customer" value={search} onChange={event => { setSearch(event.target.value); setPicked([]); }}/>
        {tab !== 'issued' && <SortBy value={sort} keys={Object.keys(ISSUE_SORT)} onChange={value => update({ sort: value })}/>}
        {tab !== 'issued' && !issue.issued && <WorkExcel kind="issueplan" filters={search.trim() ? 'q=' + encodeURIComponent(search.trim()) : ''} report button="btn outline small" canEdit={canEdit} upload={upload} onSaved={() => saved('', 'The approvals of the workbook are saved.')}/>}
      </div>
      {tab === 'action' && found.action.length > 0 && <div className="row wrap gap8 issue-reasons">
        {REASONS.map(([key, label, is]) => [key, label, found.action.filter(is).length]).filter(([key, , n]) => n || key === reason?.[0]).map(([key, label, n]) =>
          <button key={key} type="button" className={'chip-btn' + (reason?.[0] === key ? ' on' : '')} aria-pressed={reason?.[0] === key} onClick={() => show('action', reason?.[0] === key ? '' : key)}>{label} {n}</button>)}
        <div className="row gap4 issue-by" role="group" aria-label="Show by">{[['', 'By fabric'], ['lots', 'By lot']].map(([key, label]) => <button key={key} type="button" aria-pressed={byLot === !!key} className={'chip-btn' + (byLot === !!key ? ' on' : '')} onClick={() => { setPicked([]); update({ by: key }); }}>{label}</button>)}</div>
        {editable && picked.length > 0 && <button type="button" className="btn primary small" disabled={!!busy} onClick={() => approve(found.action.filter(lot => picked.includes(lot.ref)))}>Approve {picked.length} selected</button>}
      </div>}
      {tab === 'issued' ? <IssuedDays key={issue.day} useRead={useRead} request={request} date={date} canEdit={canEdit} busy={!!busy}
        onDone={async () => { setReceipt(null); notify(); await reload(); }}/>
        : shown.length && tab === 'action' && !byLot ? <FabricIssues lots={ordered} openLot={setOpened} canEdit={editable} busy={!!busy} onMap={setMapping} onApprove={approve} onTransfer={transfer}/>
        : shown.length ? <LotTable key={tab + (reason?.[0] || '') + issue.reviewToken} lots={ordered} tab={tab} openLot={setOpened} canEdit={editable} busy={!!busy} picked={picked}
          setPicked={editable && tab === 'action' ? setPicked : null} approve={approve} map={setMapping}
          withdraw={lot => act('withdraw', () => request('/api/issue/short-approval', { refs: [lot.ref], approve: false, reviewToken: issue.reviewToken }))}/>
        : <p className="issue-empty">{empty}</p>}
      <div className="row wrap gap12 issue-foot small">
        {later?.lots > 0 && <span className="grow">Later work: {later.lots} lots waiting, <Link to={plannerHref('lots?state=short')}>{later.short} short of stock</Link>, <Link to={plannerHref('lots?state=unlisted')}>{later.unlisted} not in the stock report</Link></span>}
        {issue.waitingForMachine > 0 && <Link to={plannerHref('lots?state=unassigned')}>{issue.waitingForMachine} existing {issue.waitingForMachine === 1 ? 'lot waits' : 'lots wait'} for a machine</Link>}
        {issue.heldOrders > 0 && <Link to={plannerHref('holds')}>{issue.heldOrders} orders on hold</Link>}
        {issue.greigeReport && <button type="button" className="textlink" aria-haspopup="dialog" onClick={() => setFabrics(true)}>Always available fabrics</button>}
      </div>
    </section>
    {term && <ProductionResults query={search} scope="issue" renderLot={lot =>
      <Link className="btn outline small" to={plannerHref('/closings/' + lot.day + '?q=' + encodeURIComponent(lot.ref))}>Open issued lot</Link>}/>}
    {!fill && !blocked && !issue.issued && slots?.open?.length > 0 && <details className="card pad"><summary>{slots.open.reduce((sum, group) => sum + group.slots, 0)} slots have no ready lot. Why?</summary><OpenSlots open={slots.open}/></details>}
    <PlanningWarnings exceptions={issue.exceptions}/>
    {openedLot && <IssueLotPanel lot={openedLot} Drawer={Drawer} Swatch={Swatch} canEdit={editable} request={request} reload={reload} date={day} fullDate={date} planId={issue.planId} onClose={() => setOpened(null)}
      stock={{ busy: !!busy, onMap: setMapping, onApprove: approve, onTransfer: transfer }}/>}
    {approving?.lots.length > 0 && <ApprovalDrawer {...approving} Drawer={Drawer} request={request} reviewToken={issue.reviewToken} confirm={confirm} onClose={() => setApproving(null)} onDone={saved}/>}
    {mapping && <MapFabric lot={mapping} onClose={() => setMapping(null)} onSaved={name => saved('', name + ' is mapped.')}/>}
    {fabrics && <FabricApprovals Drawer={Drawer} useRead={useRead} request={request} canEdit={canEdit} date={day} confirm={confirm} onClose={() => setFabrics(false)} onDone={saved}/>}
  </div>;
}
