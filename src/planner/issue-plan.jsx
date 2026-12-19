import { useRef, useState } from 'react';
import { useWorkspaceQuery } from '../hooks/use-workspace-query.js';
import { ContextLink as Link } from '../components/ui/workspace-navigation.jsx';
import { plannerHref } from './navigation.js';

const categories = ['Ready', 'Partial Stock', 'Stock Short', 'Fabric Not Matched'];
const amounts = [
  ['Planned', 'kg'],
  ['Fresh required', 'greigeRequiredKg'],
  ['Available U-2', 'greigeAvailableKg'],
  ['Proposed reservation', 'greigeReservedKg'],
  ['Shortage', 'greigeShortageKg'],
];
const formatKg = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 4 });
const mappingLink = fabric => '/tools/fabric-mapping?scope=issue&fabric=' + encodeURIComponent(fabric);
const classFor = status => status === 'Ready' ? 'good' : 'warn';

function LotTable({ lots, allowMapping }) {
  return <div className="tablewrap issue-stock-table">
    <table className="t">
      <thead><tr>
        <th scope="col">Lot</th><th scope="col">Fabric</th><th scope="col">Stock status</th>
        {amounts.map(([label]) => <th scope="col" key={label} className="n">{label} KG</th>)}
        <th scope="col">Next action</th>
      </tr></thead>
      <tbody>{lots.map(lot => <tr key={lot.ref}>
        <th scope="row"><div>{lot.ref}</div><small>{lot.mc} · Batch {lot.batch}</small></th>
        <td><div>{lot.greigeFabric || lot.fabric}</div><small>{lot.colour}</small></td>
        <td><span className={'badge ' + classFor(lot.greigeStatus)}>{lot.greigeStatus}</span></td>
        {amounts.map(([label, field]) => <td key={field} className="n" data-label={label + ' KG'}>{lot[field] == null || (lot.jobworkAllocations?.length && field!=='kg') ? '—' : formatKg.format(lot[field])}</td>)}
        <td>{allowMapping && lot.mappingRequired
          ? <Link className="btn outline small" to={mappingLink(lot.greigeFabric || lot.fabric)}>Map fabric</Link>
          : lot.issueReason || (lot.verifyExistingMaterial ? 'Confirm existing material in Lot Making' : lot.stock === 'made' ? lot.markInfo : lot.mark === 'OK' ? 'Ready to issue' : 'Check the plan')}
          {allowMapping && lot.mappingRequired && lot.mappingConflict && <small>Conflicting mapping</small>}
          {lot.jobworkAllocations?.map(a=><div key={a.oid}><Link to={plannerHref('/jobwork?q='+encodeURIComponent(a.oid))}>Customer material · {a.oid}</Link></div>)}
        </td>
      </tr>)}</tbody>
    </table>
  </div>;
}

export default function IssuePlan({ issue, canEdit, request, reload, notify, date, fixedDates, undo, undoBusy }) {
  const [params, update] = useWorkspaceQuery();
  const filterOptions = {'':'All lots',ready:'Ready',partial:'Partial Stock',stockshort:'Stock Short',unmatched:'Fabric Not Matched',held:'Held'};
  const filter = filterOptions[params.get('material') || ''] || 'All lots';
  const [busy, setBusy] = useState('');
  const [failure, setFailure] = useState('');
  const [receipt, setReceipt] = useState(null);
  const pending = useRef(false);
  const current = issue.productionReady !== false && !issue.stale;
  const blocked = issue.issueBlocker || issue.partialError || (!current && (issue.productionAction?.message || 'Generate the latest plan.'));
  const eligible = blocked ? 0 : issue.partialReady;
  const held = issue.rows.length - eligible;
  const visible = issue.rows.filter(lot =>
    filter === 'All lots' || (filter === 'Held' ? lot.mark !== 'OK' : lot.greigeStatus === filter));
  const unmatched = new Map();
  for (const row of issue.rows) {
    if (!row.mappingRequired) continue;
    const name = row.greigeFabric || row.fabric;
    const key=JSON.stringify([row.fabricId||'',name]);
    const item = unmatched.get(key) || { name, id:row.fabricId, lots: 0, kg: 0 };
    item.lots++;
    item.kg += row.greigeRequiredKg || 0;
    unmatched.set(key, item);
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
      <strong role="status">{receipt.lots} lots issued for {date(receipt.day)}{receipt.deferred ? ' · ' + receipt.deferred + ' held' : ''}</strong>
      <Link to={plannerHref('/closings/' + receipt.day)}>Open issued plan</Link>
      {receipt.deferredRows?.length > 0 && <details>
        <summary>See lots held from this date</summary>
        <ul>{receipt.deferredRows.map(lot => <li key={lot.ref}>{lot.ref} · {lot.fabric} · {lot.issueReason}</li>)}</ul>
      </details>}
    </section>}
    <section className="card pad col gap8" aria-label="Issue controls">
      <div className="row wrap gap12">
        <div className="grow">
          <h2>Issue Plan</h2>
          <p className="small muted">{date(issue.day)} · U-2 Greige Stock{issue.greigeReport?.report_date ? ' · ' + issue.greigeReport.report_date : ''}</p>
        </div>
        {canEdit && <div className="row wrap gap8">
          <button type="button" className="btn outline" disabled={!!busy} onClick={() => run('generate')}>{busy === 'generate' ? 'Generating…' : 'Generate plan'}</button>
          <button type="button" className="btn primary" disabled={!!busy || !eligible || issue.issued} onClick={() => run('issue')}>
            {busy === 'issue' ? 'Issuing…' : 'Issue ready lots' + (eligible ? ' (' + eligible + ')' : '')}
          </button>
        </div>}
      </div>
      <p role="status">{issue.issued ? 'This date is issued.' : eligible + ' ready to issue · ' + held + ' held'}</p>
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
    {unmatched.size > 0 && <section className="card pad col gap8" aria-label="Unmatched Fabrics">
      <h3>Unmatched Fabrics</h3>
      <ul className="issue-fabric-list">{[...unmatched].map(([key, item]) => <li key={key} className="row wrap gap8">
        <div className="grow"><strong>{item.name}</strong>{item.id && <small> · ID {item.id}</small>}<div className="small muted">{item.lots} {item.lots === 1 ? 'lot' : 'lots'} · {formatKg.format(item.kg)} KG required</div></div>
        {canEdit && <Link className="btn outline small" to={mappingLink(item.name)}>Map fabric</Link>}
      </li>)}</ul>
    </section>}
    {fixedDates}
    <section className="card pad col gap8" aria-label="Plan lots">
      <div className="row wrap gap8"><h3 className="grow">Lots</h3>
        <label className="row gap8">Stock status
          <select className="input" value={filter} onChange={event=>update({material:Object.keys(filterOptions).find(key=>filterOptions[key]===event.target.value)})}>
            {['All lots', ...categories, 'Held'].map(value => <option key={value}>{value}</option>)}
          </select>
        </label>
      </div>
      <details className="small muted"><summary>Stock and reservations</summary>
        <p>Issuing reserves stock. Store records material readiness in Lot Making.</p>
      </details>
      {visible.length ? <LotTable lots={visible} allowMapping={canEdit} /> : <p>No lots in this view.</p>}
    </section>
  </div>;
}
