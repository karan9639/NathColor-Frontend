import { Fragment, useEffect, useState } from 'react';
import { ContextLink as Link } from '../components/ui/workspace-navigation.jsx';
import { orderHref } from '../constants/navigation.js';
import { plannerHref } from './navigation.js';
import { fabricIssues, StockActions, stockLink } from './fabric-issues.jsx';
import LotSlotActions from './lot-slots.jsx';
import { lotOrders } from './lot-hold.jsx';

const number = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 });

// The orders of one lot, with their hold and swatch controls. Opened from the Issue Plan table.
export default function IssueLotPanel({ lot, Drawer, Swatch, canEdit, request, reload, date, fullDate, planId, onClose, stock }) {
  const ids = lotOrders(lot), key = ids.join('|');
  const [lines, setLines] = useState({ rows: [], loading: true, error: '' });
  const [version, setVersion] = useState(0);
  const [editing, setEditing] = useState('');
  useEffect(() => {
    let live = true;
    if (!key) return setLines({ rows: [], loading: false, error: '' });
    setLines(old => ({ ...old, loading: true, error: '' }));
    request('/api/plan/lines?' + new URLSearchParams([['limit','500'],['all','1'],...key.split('|').map(id => ['oid',id])])).then(result => {
      if (live) setLines(old => result.ok === false ? { ...old, loading: false, error: result.error } : { rows: result.rows || [], loading: false, error: '' });
    });
    return () => { live = false; };
  }, [key, version, request]);

  const byId = new Map(lines.rows.map(row => [String(row.oid || 'SO ' + row.order).toUpperCase(), row]));
  const shares = new Map((lot.allocations || []).map(row => [String(row.oid).toUpperCase(), row]));
  const blocked = id => byId.get(id.toUpperCase())?.holdEligibility?.hold || '';
  const saved = async () => { setVersion(n => n + 1); await reload(); };
  const approval = lot.shortApproval || lot.materialApproval;
  const group = lot.mark !== 'OK' && !approval ? fabricIssues([lot]).find(row => row.kind !== 'other') : null;
  const slot = canEdit && planId && lot.slotKey && lot.greigeStatus !== 'Held';
  const facts = [['Machine', lot.mc && <Link to={plannerHref('machine/' + (lot.day > 0 && lot.day < 400 ? lot.day : 1))}>{lot.mc} · Batch {lot.batch}</Link>], ['Lot no.', lot.openLots], ['Job Card', lot.jobCards?.join(', ')],
    ['Fabric', lot.fabric], ['Colour', lot.colour], ['Shade', lot.shade], ['Weight', number.format(lot.kg) + ' KG'],
    ['Load', lot.util ? Math.round(lot.util * 100) + '%' : ''], ['Stock', lot.mappingRequired ? 'Not in stock report' : lot.greigeStatus],
    ...[['Fabric needed', lot.greigeRequiredKg], ['U\u20112 free', lot.greigeAvailableKg], ['Reserved from U\u20112', lot.greigeReservedKg], ['Short', lot.greigeShortageKg], ['U\u20113 free', lot.u3AvailableKg]]
      .map(([label, value]) => [label, !lot.jobworkAllocations?.length && value > 0 && number.format(value) + ' KG']),
    ['Approved by', approval && [approval.by, approval.note, approval.physicalKg != null && 'measured ' + number.format(approval.physicalKg) + ' KG'].filter(Boolean).join(' · ')]].filter(([, value]) => value);
  return <Drawer wide title={'Lot ' + (lot.ref || lot.openLots || 'not scheduled')} sub={[lot.cust, lot.issueReason || lot.note || lot.lowReason].filter(Boolean).join(' · ')} onClose={onClose}>
    <dl className="lot-facts">{facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
    {(group || slot) && <div className="row wrap gap8 lot-acts">{group && <StockActions group={group} canEdit={canEdit} {...stock}/>}
      {slot && <LotSlotActions lot={{ ...lot, orders: ids }} planId={planId} request={request} date={fullDate} refresh={() => { onClose(); return reload(); }}/>}
      {group?.kind === 'short' && <Link className="btn ghost small" to={stockLink(group.fabric)}>Stock position</Link>}</div>}
    {lot.jobworkAllocations?.length > 0 && <p className="row wrap gap12">
      {lot.jobworkAllocations?.map((row, i) => <Link key={row.oid + i} to={'/jobwork?q=' + encodeURIComponent(row.oid)}>Customer material {row.oid}</Link>)}</p>}
    <h3>Orders in this lot ({ids.length})</h3>
    {lines.error && <p role="alert" className="clean-alert"><span>{lines.error}</span><button type="button" className="btn small" onClick={() => setVersion(n => n + 1)}>Try again</button></p>}
    <div className="lot-orders"><table>
      <thead><tr>
        <th scope="col">Order ID</th><th scope="col">Customer</th><th scope="col" className="n">In this lot</th><th scope="col">Required</th><th scope="col">Swatch</th>
      </tr></thead>
      <tbody>{ids.map(id => {
        const row = byId.get(id.toUpperCase()), share = shares.get(id.toUpperCase()), swatch = row ? row.swatch : lot.swatch;
        return <Fragment key={id}><tr>
          <th scope="row"><Link to={orderHref(id)}>{id}</Link>{blocked(id) && <small>{blocked(id)}</small>}</th>
          <td data-label="Customer">{row?.cust || (lines.loading ? 'Loading…' : lot.cust || '—')}</td>
          <td data-label="In this lot" className="n">{share ? number.format(share.kg) + ' KG' : '—'}{share?.qty > 0 && share.uom !== 'KGS' && <small>{number.format(share.qty)} {share.uom}</small>}</td>
          <td data-label="Required">{row?.req ? date(row.req) : '—'}</td>
          <td data-label="Swatch">{swatch || 'Not given'}{canEdit && !lot.isBk && row &&
            <button type="button" className="btn ghost small" aria-expanded={editing === id} aria-label={'Swatch of order ' + id} onClick={() => setEditing(editing === id ? '' : id)}>{editing === id ? 'Close' : 'Edit'}</button>}</td>
        </tr>
        {editing === id && row && <tr className="lot-edit"><td colSpan={5}><Swatch key={id + row.swatch} id={id} x={row} canEdit onSaved={saved}/></td></tr>}
        </Fragment>;
      })}</tbody>
    </table></div>
  </Drawer>;
}
