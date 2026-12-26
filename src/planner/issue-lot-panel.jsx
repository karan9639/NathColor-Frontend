import { Fragment, useEffect, useState } from 'react';
import { ContextLink as Link } from '../components/ui/workspace-navigation.jsx';
import { dyeingRequirementHref } from './navigation.js';

const number = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 });
export const lotOrders = lot => [...new Set((lot.holdKeys || lot.oidList || []).filter(Boolean).map(String))];

// The orders of one lot, with their hold and swatch controls. Opened from the Issue Plan table.
export default function IssueLotPanel({ lot, Drawer, Swatch, canEdit, request, reload, date, onHold, onClose }) {
  const ids = lotOrders(lot), key = ids.join('|');
  const [lines, setLines] = useState({ rows: [], loading: true, error: '' });
  const [version, setVersion] = useState(0);
  const [editing, setEditing] = useState('');
  const [selected, setSelected] = useState([]);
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
  const holdable = ids.filter(id => !blocked(id)), chosen = holdable.filter(id => selected.includes(id));
  const saved = async () => { setVersion(n => n + 1); await reload(); };
  const facts = [['Machine', lot.mc && lot.mc + ' · Batch ' + lot.batch], ['Lot no.', lot.openLots], ['Job Card', lot.jobCards?.join(', ')],
    ['Fabric', lot.fabric], ['Colour', lot.colour], ['Shade', lot.shade], ['Weight', number.format(lot.kg) + ' KG'],
    ['Load', lot.util ? Math.round(lot.util * 100) + '%' : ''], ['Stock', lot.greigeStatus]].filter(([, value]) => value);
  return <Drawer wide title={'Lot ' + (lot.ref || lot.openLots || 'not scheduled')} sub={[lot.cust, lot.issueReason || lot.note || lot.lowReason].filter(Boolean).join(' · ')} onClose={onClose}
    footer={canEdit && holdable.length > 0 ? <>
      <span className="small muted grow">{chosen.length ? chosen.length + ' of ' + ids.length + ' orders selected' : 'Select orders to hold them.'}</span>
      <button type="button" className="btn primary" disabled={!chosen.length} onClick={() => onHold(chosen)}>Hold selected</button></> : null}>
    <dl className="lot-facts">{facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
    <h3>Orders in this lot ({ids.length})</h3>
    {lines.error && <p role="alert" className="clean-alert"><span>{lines.error}</span><button type="button" className="btn small" onClick={() => setVersion(n => n + 1)}>Try again</button></p>}
    <div className="lot-orders"><table>
      <thead><tr>
        {canEdit && <th scope="col" className="lot-pick"><input type="checkbox" aria-label="Select every order of this lot" disabled={!holdable.length}
          checked={holdable.length > 0 && chosen.length === holdable.length} onChange={event => setSelected(event.target.checked ? holdable : [])}/></th>}
        <th scope="col">Order ID</th><th scope="col">Customer</th><th scope="col" className="n">In this lot</th><th scope="col">Required</th><th scope="col">Swatch</th>
      </tr></thead>
      <tbody>{ids.map(id => {
        const row = byId.get(id.toUpperCase()), share = shares.get(id.toUpperCase()), swatch = row ? row.swatch : lot.swatch;
        return <Fragment key={id}><tr>
          {canEdit && <td className="lot-pick"><input type="checkbox" aria-label={'Select order ' + id} disabled={!!blocked(id)} checked={chosen.includes(id)}
            onChange={event => setSelected(old => event.target.checked ? [...old, id] : old.filter(other => other !== id))}/></td>}
          <th scope="row"><Link to={dyeingRequirementHref + '?' + new URLSearchParams({ q: id })}>{id}</Link>{blocked(id) && <small>{blocked(id)}</small>}</th>
          <td data-label="Customer">{row?.cust || (lines.loading ? 'Loading…' : lot.cust || '—')}</td>
          <td data-label="In this lot" className="n">{share ? number.format(share.kg) + ' KG' : '—'}{share?.qty > 0 && share.uom !== 'KGS' && <small>{number.format(share.qty)} {share.uom}</small>}</td>
          <td data-label="Required">{row?.req ? date(row.req) : '—'}</td>
          <td data-label="Swatch">{swatch || 'Not given'}{canEdit && !lot.isBk && row &&
            <button type="button" className="btn ghost small" aria-expanded={editing === id} aria-label={'Swatch of order ' + id} onClick={() => setEditing(editing === id ? '' : id)}>{editing === id ? 'Close' : 'Edit'}</button>}</td>
        </tr>
        {editing === id && row && <tr className="lot-edit"><td colSpan={canEdit ? 6 : 5}><Swatch key={id + row.swatch} id={id} x={row} canEdit onSaved={saved}/></td></tr>}
        </Fragment>;
      })}</tbody>
    </table></div>
  </Drawer>;
}
