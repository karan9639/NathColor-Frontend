import { ProductionResults } from "./production-results.jsx";
import { useRef, useState } from 'react';
import { useWorkspaceQuery } from '../hooks/use-workspace-query.js';
import { ContextLink as Link } from '../components/ui/workspace-navigation.jsx';
import { requirementKey } from '../utils/planner-fabric-review.js';
import PlanningWarnings from './planning-warnings.jsx';
import { plannerHref } from './navigation.js';
import IssueLotPanel, { lotOrders } from './issue-lot-panel.jsx';

const amounts = [
  ['Planned', 'kg'],
  ['Greige needed', 'greigeRequiredKg'],
  ['U\u20112 free', 'greigeAvailableKg'],
  ['To reserve', 'greigeReservedKg'],
  ['Shortage', 'greigeShortageKg'],
  ['U\u20113 free', 'u3AvailableKg'],
];
const SHORT = new Set(['Stock Short', 'Partial Stock']);
const formatKg = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 });
const mappingLink = (fabric, fabricId) => '/tools/fabric-mapping?' +
  new URLSearchParams({scope:'issue',fabric,...(fabricId ? {fabricId} : {})});
const classFor = status => status === 'Ready' || status === 'Approved for Issue' ? 'good' : 'warn';

// A long order list is summarised in the table; the full list stays in the tooltip and the lot details.
export function compactIds(text, shown = 3) {
  const ids = String(text || '').split(/\s*,\s*/).filter(Boolean);
  return ids.length <= shown ? ids.join(', ') : ids.slice(0, shown).join(', ') + ' +' + (ids.length - shown) + ' more';
}
const PAGE = 100;
function LotTable({ lots, openLot, allowMapping, picked, setPicked, approve }) {
  const [limit, setLimit] = useState(PAGE);
  const [measured,setMeasured]=useState({});
  const selectable = lots.filter(lot => lot.canArrange && !lot.shortApproval && SHORT.has(lot.greigeStatus) && !lot.mappingRequired);
  const toggle = (ref, on) => setPicked(old => on ? [...new Set([...old, ref])] : old.filter(x => x !== ref));
  return <div className="tablewrap issue-stock-table">
    <table className="t">
      <colgroup>{setPicked && <col className="issue-col-pick"/>}<col className="issue-col-lot"/><col className="issue-col-fabric"/><col className="issue-col-status"/>
        {amounts.map(([label]) => <col key={label}/>)}<col className="issue-col-action"/></colgroup>
      <thead><tr>
        {setPicked && <th scope="col" className="issue-pick-all"><label><input type="checkbox" aria-label="Select every stock-short lot" disabled={!selectable.length}
          checked={selectable.length > 0 && selectable.every(lot => picked.includes(lot.ref))}
          onChange={event => setPicked(event.target.checked ? selectable.map(lot => lot.ref) : [])}/><span>Select every stock-short lot</span></label></th>}
        <th scope="col">Lot</th><th scope="col">Fabric</th><th scope="col">Stock status</th>
        {amounts.map(([label]) => <th scope="col" key={label} className="n">{label}<small>KG</small></th>)}
        <th scope="col">Next action</th>
      </tr></thead>
      <tbody>{lots.slice(0, limit).map(lot => <tr key={lot.k ?? lot.ref}>
        {setPicked && <td className="issue-pick">{lot.canArrange && !lot.shortApproval && SHORT.has(lot.greigeStatus) && !lot.mappingRequired &&
          <input type="checkbox" aria-label={'Select ' + lot.ref} checked={picked.includes(lot.ref)} onChange={event => toggle(lot.ref, event.target.checked)}/>}</td>}
        <th scope="row"><div>{lot.ref || lot.openLots || 'New lot'}</div>{lot.mc && <small>{lot.mc} · Batch {lot.batch}</small>}{lot.ids!==lot.ref && <small title={lot.ids}>{compactIds(lot.ids,2)}</small>}</th>
        <td className="issue-wide"><div>{lot.greigeFabric || lot.fabric}</div><small>{lot.colour}</small></td>
        <td className="issue-wide"><span className={'badge ' + classFor(lot.greigeStatus)}>{lot.greigeStatus}</span></td>
        {amounts.map(([label, field]) => <td key={field} className={field !== 'kg' && !lot[field] ? 'n zero' : 'n'} data-label={label + ' KG'}>{lot[field] == null || (lot.jobworkAllocations?.length && field!=='kg') ? '—' : formatKg.format(lot[field])}</td>)}
        <td className="issue-wide">{allowMapping && lot.mappingRequired
          ? <Link className="btn outline small" to={mappingLink(lot.greigeFabric || lot.fabric,lot.fabricId)}>Map fabric</Link>
          : lot.greigeStatus==='Held' ? <Link to={plannerHref('/machine')}>Review in Machine Plan</Link>
          : lot.issueReason || (lot.verifyExistingMaterial ? 'Confirm existing material in Lot Making' : lot.stock === 'made' ? lot.markInfo : lot.mark === 'OK' ? 'Ready to issue' : 'Check the plan')}
          {allowMapping && lot.mappingRequired && lot.mappingConflict && <small>Conflicting mapping</small>}
          {lot.lowReason && <div className="small muted" title={lot.note || lot.lowReason}>{String(lot.note || 'Small lot').split(' · ')[0]}</div>}
          {approve && lot.canArrange && !lot.shortApproval && SHORT.has(lot.greigeStatus) && !lot.mappingRequired &&
            <div>
              <label className="small">Physical KG for this lot
                <input type="number" min="0" step="0.0001" max={lot.greigeRequiredKg} placeholder="If measured"
                  value={measured[lot.ref]??''} onChange={event=>setMeasured({...measured,[lot.ref]:event.target.value})}/>
              </label>
              {measured[lot.ref] && <small>Still needed {formatKg.format(Math.max(0,lot.greigeRequiredKg-Number(measured[lot.ref])))} KG. Store receipt required.</small>}
              <button type="button" className="btn outline small" onClick={() => approve([lot.ref], true, measured[lot.ref])}>
                {measured[lot.ref] && Number(measured[lot.ref])===lot.greigeRequiredKg?'Confirm Greige OK':'Approve short stock'}
              </button>
            </div>}
          {approve && lot.shortApproval && <div className="small">Approved by {lot.shortApproval.by} · {lot.shortApproval.note}
            {lot.shortApproval.physicalKg!=null && <small>Physical {lot.shortApproval.physicalKg} KG · Remaining {lot.shortApproval.remainingKg} KG. Store receipt required.</small>}
            {' '}<button type="button" className="btn ghost small" onClick={() => approve([lot.ref], false)}>Withdraw</button></div>}
          {openLot && lotOrders(lot).length > 0 && !lot.jobworkAllocations?.length &&
            <div><button type="button" className="textlink" aria-haspopup="dialog" aria-label={'Orders and swatch of lot ' + (lot.ref || lot.openLots || lot.ids)} onClick={() => openLot(lot)}>Orders and swatch · {lotOrders(lot).length}</button></div>}
          {lot.transferMessage && <div className="small warn">{lot.transferMessage}{' '}
            {lot.u3AvailableKg>0 && <Link to="/stock/greige?panel=commitments&status=short">Arrange U-3 transfer</Link>}</div>}
          {lot.jobworkAllocations?.map((a,i)=><div key={a.oid+'-'+i}><Link to={plannerHref('/jobwork?q='+encodeURIComponent(a.oid))}>Customer material · {a.oid}</Link></div>)}
        </td>
      </tr>)}</tbody>
    </table>
    {lots.length > limit && <p className="small">Showing {limit} of {lots.length} lots.{' '}
      <button type="button" className="btn ghost small" onClick={() => setLimit(n => n + PAGE * 5)}>Show more</button>{' '}
      <button type="button" className="btn ghost small" onClick={() => setLimit(lots.length)}>Show all</button></p>}
  </div>;
}

export default function IssuePlan({ HoldLines, Swatch, Drawer, issue, canEdit, request, reload, notify, date, shortDate, fixedDates, undo, undoBusy }) {
  const [hold,setHold]=useState(null);
  const [search,setSearch]=useState('');
  const [scope,setScope]=useState('all');
  // The open lot follows the plan: after a save it is found again by its orders, or stays as it was.
  const [opened,setOpened]=useState(null);
  const sameLot = lot => lotOrders(lot).join('|')===lotOrders(opened).join('|') && lot.openLots===opened.openLots && !!lot.isBk===!!opened.isBk;
  const openedLot = opened && ([...issue.rows,...(issue.pending||[])].filter(sameLot).sort((a,b)=>(b.ref===opened.ref)-(a.ref===opened.ref))[0] || opened);
  const [params, update] = useWorkspaceQuery();
  const filterOptions = {'':'All lots',partial:'Partial Stock',stockshort:'Stock Short',review:'Stock Review',u3:'U-3 Available',unmatched:'Fabric Not Matched',pending:'Pending',held:'Held'};
  const filter = filterOptions[params.get('material') || ''] || 'All lots';
  const [busy, setBusy] = useState('');
  const [failure, setFailure] = useState('');
  const [receipt, setReceipt] = useState(null);
  const pending = useRef(false);
  const current = issue.productionReady !== false && !issue.stale;
  const blocked = issue.issueBlocker || issue.partialError || (!current && (issue.productionAction?.message || 'Generate the latest plan.'));
  const eligible = blocked ? 0 : issue.partialReady;
  const awaiting = [...(issue.pending||[]),...issue.rows.filter(lot=>blocked || lot.mark!=='OK')];
  const ready = blocked ? [] : issue.rows.filter(lot=>lot.mark==='OK');

  const [picked, setPicked] = useState([]);
  const holds = issue.holds || [];
  const slots = issue.slotSummary;
  // Issue-day lots held back by a planning-data blocker keep their stock check (deferred); later days are the rest.
  const deferred = (issue.pending||[]).filter(lot=>lot.deferred || lot.issueDay);
  const dayWaiting = [...issue.rows.filter(lot=>blocked || lot.mark!=='OK'), ...deferred];
  const horizon = (issue.pending||[]).filter(lot=>!lot.deferred && !lot.issueDay);
  const term=search.trim().toLowerCase();
  const matches=lot=>!term || [lot.ref,lot.ids,lot.fabric,lot.greigeFabric,lot.colour,lot.mc,lot.issueReason,lot.cust,
    lot.manualLot,lot.openLots,lot.batch && 'Batch '+lot.batch,lot.batch && 'B'+lot.batch,...(lot.jobCards||[])].join(' ').toLowerCase().includes(term);
  const visible = (scope==='day'?dayWaiting:scope==='later'?horizon:awaiting).filter(lot=>
    (filter==='All lots' || lot.greigeStatus===filter || (filter==='U-3 Available' && lot.u3AvailableKg>0)) &&
    matches(lot));
  const facts = [
    ['Batch slots', slots?.total], ['Planned', slots?.planned], ['Ready to issue', ready.length],
    ...(deferred.some(lot=>lot.stockReady) ? [['Stock-ready, held back', deferred.filter(lot=>lot.stockReady).length]] : []),
    // Issue-day figures only; the whole planning horizon is summarised separately below.
    ['Stock short', dayWaiting.filter(lot=>SHORT.has(lot.greigeStatus)).length],
    ['U-3 available', dayWaiting.filter(lot=>lot.u3AvailableKg>0).length], ['Unmatched fabric', dayWaiting.filter(lot=>lot.mappingRequired).length],
    ['Approved exceptions', blocked ? 0 : slots?.approved], ['Held orders', holds.length],
    ['Empty slots', slots?.empty?.length], ['Ready KG', formatKg.format(ready.reduce((n,lot)=>n+lot.kg,0))],
    ['Average load', slots?.avgLoad == null ? null : Math.round(slots.avgLoad*100)+'%'],
  ].filter(([,value]) => value != null);
  const unmatched = new Map();
  for (const row of awaiting) {
    if (!row.mappingRequired) continue;
    const name = row.greigeFabric || row.fabric;
    const key=requirementKey({fabric:name,fabricId:row.fabricId});
    const item = unmatched.get(key) || { name, id:row.fabricId, lots: 0, kg: 0 };
    item.lots++;
    item.kg += row.greigeRequiredKg || 0;
    unmatched.set(key, item);
  }

  async function approve(refs, value, measurement) {
    if (pending.current || !refs.length) return;
    pending.current = true;
    setBusy('approve');
    setFailure('');
    try {
      const result = await request('/api/issue/short-approval', { refs, approve: value, physicalKg:measurement?Number(measurement):undefined, reviewToken:issue.reviewToken });
      if (!result.ok) throw new Error(result.error || 'Please try again.');
      setPicked([]);
      if (result.planError || result.skipped?.length)
        setFailure(result.planError || result.skipped.map(r=>r.ref+' · '+r.reason).join(' '));
      notify();
    } catch (error) {
      setFailure(error.message);
    } finally {
      await Promise.resolve().then(reload).catch(() => {});
      pending.current = false;
      setBusy('');
    }
  }

  async function run(action) {
    if (pending.current) return;
    pending.current = true;
    setBusy(action);
    setFailure('');
    try {
      const result = await request(action === 'issue' ? '/api/issue/go' : '/api/issue/replan',
        action === 'issue' ? { reviewToken: issue.reviewToken } : {});
      if (!result.ok) throw new Error(result.error || 'Please try again.');
      if (result.issued) setReceipt(result);
      notify();
    } catch (error) {
      setFailure(error.message);
    } finally {
      await Promise.resolve().then(reload).catch(() => setFailure(message => message || 'Refresh this page to see the latest plan.'));
      pending.current = false;
      setBusy('');
    }
  }

  return <div className="col gap12 issue-stock">
    {receipt && <section className="card pad col gap8" aria-label="Issue result">
      <strong role="status">{receipt.lots} lots issued for {date(receipt.day)}{receipt.deferred ? ' · ' + receipt.deferred + ' pending' : ''}</strong>
      <Link to={plannerHref('/closings/' + receipt.day)}>Open issued plan</Link>
      {receipt.deferredRows?.length > 0 && <details>
        <summary>See lots pending from this date</summary>
        <ul>{receipt.deferredRows.map(lot => <li key={lot.ref}>{lot.ref} · {lot.fabric} · {lot.issueReason}</li>)}</ul>
      </details>}
    </section>}
    <section className="card pad col gap8" aria-label="Issue controls">
      <div className="row wrap gap12">
        <div className="grow">
          <h2>{date(issue.day)}</h2>
          <p className="small muted">U-2 Greige Stock{issue.greigeReport?.report_date ? ' · ' + issue.greigeReport.report_date : ''}</p>
        </div>
        {canEdit && <div className="row wrap gap8">
          <button type="button" className="btn outline" disabled={!!busy} onClick={() => run('generate')}>{busy === 'generate' ? 'Generating…' : 'Generate plan'}</button>
          <button type="button" className="btn primary" disabled={!!busy || !eligible || issue.issued} onClick={() => run('issue')}>
            {busy === 'issue' ? 'Issuing…' : 'Issue ready lots' + (eligible ? ' (' + eligible + ')' : '')}
          </button>
        </div>}
      </div>
      {issue.filtered&&<p>Filtered view. Capacity and empty slots cover the factory.</p>}
      <p role="status">{issue.issued ? 'This date is issued.' : eligible + ' ready to issue · ' + dayWaiting.length + ' pending on this day'}</p>
      {facts.length > 0 && <dl className="issue-facts row wrap gap12">{facts.map(([label, value]) =>
        <div key={label} className="col"><dt className="small muted">{label}</dt><dd><strong>{value}</strong></dd></div>)}</dl>}
      {horizon.length > 0 && <p className="small muted">Later or unscheduled work · {horizon.length} lots ·{' '}
        {horizon.filter(lot=>SHORT.has(lot.greigeStatus)).length} stock short · {horizon.filter(lot=>lot.mappingRequired).length} unmatched fabric</p>}
      {slots?.empty?.length > 0 && <details className="small"><summary>Why {slots.empty.length} batch {slots.empty.length === 1 ? 'slot is' : 'slots are'} empty</summary>
        <ul>{slots.empty.map((slot, i) => <li key={slot.mc + i}>{slot.mc} · {slot.reason}</li>)}</ul></details>}
      {blocked && <div role="status" className="clean-alert">
        <span>{blocked}</span>
        {issue.productionAction?.kind === 'opening' && <Link className="btn outline small" to="/imports/job-cards-opening">Update Job Cards</Link>}
        {issue.productionAction?.kind === 'stock' && <Link className="btn outline small" to="/imports/greige-stock-u2">Update Stock</Link>}
      </div>}
      {failure && <p role="alert" className="clean-alert">{failure}</p>}
      {issue.unscheduledOpening?.length > 0 && <p className="small">{issue.unscheduledOpening.length} existing lots are waiting for a machine. <Link to={plannerHref('/machine')}>See why in Machine Plan</Link>.</p>}
      {issue.lastIssued && <div className="row wrap gap8">
        <Link className="btn ghost small" to={plannerHref('/closings/' + issue.lastIssued.day)}>Last issued plan</Link>
        {undo && canEdit && <button type="button" className="btn ghost small" disabled={!!busy || undoBusy}
          onClick={async () => { await undo(); await reload(); setReceipt(null); }}>Undo last issue</button>}
      </div>}
    </section>
    {openedLot && <IssueLotPanel lot={openedLot} Drawer={Drawer} Swatch={Swatch} canEdit={canEdit && !issue.issued} request={request} reload={reload}
      date={shortDate || date} onHold={setHold} onClose={()=>setOpened(null)}/>}
    {hold && <HoldLines ids={hold} onClose={()=>setHold(null)} onDone={()=>{setOpened(null);return reload();}}/>}
    <PlanningWarnings exceptions={issue.exceptions}/>
    {unmatched.size > 0 && <section className="card pad col gap8" aria-label="Unmatched Fabrics">
      <details><summary>Unmatched fabrics in the whole plan ({unmatched.size})</summary>
      <ul className="issue-fabric-list">{[...unmatched].map(([key, item]) => <li key={key} className="row wrap gap8">
        <div className="grow"><strong>{item.name}</strong>{item.id && <small> · ID {item.id}</small>}<div className="small muted">{item.lots} {item.lots === 1 ? 'lot' : 'lots'} · {formatKg.format(item.kg)} KG required</div></div>
        {canEdit && <Link className="btn outline small" to={mappingLink(item.name,item.id)}>Map fabric</Link>}
      </li>)}</ul></details>
    </section>}
    {fixedDates}
    <section className="card pad col gap8" aria-label="Plan lots">
      <div className="row wrap gap8">
        <h3 className="grow">Ready to issue</h3>
        <input className="input" type="search" aria-label="Search all lots" placeholder="Order, lot, fabric or reason"
          value={search} onChange={e=>{setSearch(e.target.value);setPicked([]);}}/>
      </div>
      {term && <ProductionResults query={search} scope="issue" renderLot={lot=>
        <Link className="btn outline small" to={plannerHref('/closings/'+lot.day+'?q='+encodeURIComponent(lot.ref))}>Open issued lot</Link>}/>}
      <details className="small muted"><summary>Stock and reservations</summary>
        <p>Issuing reserves stock. Store records material readiness in Lot Making.</p>
      </details>
      {ready.length ? <LotTable key={issue.reviewToken} lots={ready.filter(matches)} openLot={setOpened} approve={canEdit && !issue.issued ? approve : null} /> : <p>No lots ready to issue.</p>}
    </section>
    <section className="card pad col gap8" aria-label="Pending lots">
      <div className="row wrap gap8"><h3 className="grow">Pending lots ({visible.length})</h3>
        <select className="input" aria-label="Planning period" value={scope} onChange={e=>{setScope(e.target.value);setPicked([]);}}>
          <option value="all">All pending</option><option value="day">Issue day ({dayWaiting.length})</option>
          <option value="later">Later or unscheduled ({horizon.length})</option>
        </select>
        <label className="row gap8">Stock status
          <select className="input" value={filter} onChange={event=>{setPicked([]);update({material:Object.keys(filterOptions).find(key=>filterOptions[key]===event.target.value)});}}>
            {Object.values(filterOptions).map(value => <option key={value}>{value}</option>)}
          </select>
        </label>
      </div>
      {canEdit && !issue.issued && picked.length > 0 && <div className="row wrap gap8">
        <button type="button" className="btn primary small" disabled={!!busy} onClick={() => approve(picked, true)}>{busy === 'approve' ? 'Approving…' : 'Approve short stock (' + picked.length + ')'}</button>
        <span className="small muted">Approved lots are issued without reserving stock. Store records receipt of the fabric before the batch starts.</span>
      </div>}
      {visible.length ? <LotTable key={issue.reviewToken} lots={visible} openLot={setOpened} allowMapping={canEdit} approve={canEdit && !issue.issued ? approve : null}
        picked={picked} setPicked={canEdit && !issue.issued ? setPicked : null} /> : <p>No pending lots in this view.</p>}
      {holds.length>0 && <details open={filter==='Held'}>
        <summary>Active holds ({holds.length})</summary>
        <ul>{holds.map((hold,i)=><li key={i}>{hold.oid || 'SO '+hold.so} · {hold.why || 'On hold'}</li>)}</ul>
        <Link to={plannerHref('/holds')}>Review and release holds</Link>
      </details>}
    </section>
  </div>;
}
