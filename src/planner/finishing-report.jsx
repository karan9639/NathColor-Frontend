import { useRef, useState } from 'react';
import { todayISO } from '../utils/plant-date.js';

const number = value => value == null || value === '' ? '' : Number(value).toLocaleString('en-IN', { maximumFractionDigits: 1 });
const signed = value => value == null ? '' : (value > 0 ? '+' : '') + number(value);
const round1 = value => Math.round(value * 10) / 10;
const HEADS = ['Dyed on', 'Lot ref', 'Order IDs', 'MANUAL LOT NO.', 'Customer', 'Fabric / Article', 'Colour', 'Kg dyed', 'Planned metres', 'Target', 'Days waiting', 'RECD METRES', 'SHORT / EXTRA MTR', 'Remarks'];
const ids = lot => [...new Set((lot.lines || []).map(line => line.oid).filter(Boolean))].join(', ') || lot.ids;

// One lot of the FINISHING REPORT. RECD METRES is the total received so far.
function Row({ lot, remarks, canEdit, formatDate, request, notify, reload, onByOrder, onTakeBack }) {
  const [recd, setRecd] = useState(lot.recd == null ? '' : String(lot.recd));
  const [remark, setRemark] = useState(lot.remark || '');
  const [orders, setOrders] = useState({});
  const [note, setNote] = useState(lot.finNote || '');
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  const saving = useRef(false);
  const planned = lot.plannedMtr > 0 ? lot.plannedMtr : 0;
  const diff = planned && recd !== '' ? round1(Number(recd) - planned) : null;
  const metreLines = (lot.lines || []).filter(line => line.plannedMtr > 0);
  const split = remark === 'SHORT QUANTITY' && metreLines.length > 1;
  const changed = recd !== (lot.recd == null ? '' : String(lot.recd)) || remark !== (lot.remark || '') || note !== (lot.finNote || '');
  const old = !!lot.finishedOn && !lot.remark || lot.byLine; // finished on the older screen or order by order
  const editable = canEdit && !old;
  const label = name => `${name} of lot ${lot.manualLot || lot.ref}`;
  async function save() {
    if (saving.current) return;
    saving.current = true; setBusy(true); setError('');
    try {
      const result = await request('/api/finishing/report', { day: lot.day, ref: lot.ref, rev: lot.rev, recd, remark, note, receivedOn: '',
        orders: split ? metreLines.map(line => ({ id: line.id, mtr: orders[line.id] ?? '' })) : [] });
      if (!result.ok) return setError(result.error || 'Could not save.');
      const done = result.remark === 'CLOSED' ? 'Lot finished.' : result.remark === 'SHORT QUANTITY'
        ? result.redyes.length ? 'Lot finished. The short metres are in the next plan.' : 'Lot finished. Nothing more is planned.'
        : result.remark ? 'The lot is first in the next plan for re-dye.' : 'Received metres saved.';
      notify([done, ...(result.covered || []), result.customerShort ? `${number(result.customerShort)} m short on customer fabric: not planned from our stock.` : '', result.planError ? 'The plan was not changed: ' + result.planError : ''].filter(Boolean).join(' '), result.planError ? 'warn' : 'ok');
      await reload();
    } catch { setError('Could not check the save. Refresh before trying again.'); }
    finally { saving.current = false; setBusy(false); }
  }
  return <>
    <tr>
      <td className="nowrap">{formatDate(lot.dyedOn, 'dd-mmm-yyyy')}</td>
      <td className="nowrap">{lot.ref}{lot.status === 'Part done' && <div className="small muted">Part dyed</div>}</td>
      <td className="wrap">{ids(lot)}</td>
      <td className="nowrap"><b>{lot.manualLot || '-'}</b></td>
      <td className="wrap">{lot.cust}</td>
      <td className="wrap">{lot.fabric}</td>
      <td className="wrap">{lot.colour}</td>
      <td className="num">{number(lot.kg)}</td>
      <td className="num">{planned ? number(planned) : '-'}</td>
      <td className="nowrap"><span className={lot.late ? 'badge crit' : ''}>{formatDate(lot.target, 'dd-mmm-yyyy')}</span></td>
      <td className="num">{lot.waiting ?? '-'}</td>
      <td className="num">{editable ? <input className="input" style={{ width: '90px' }} inputMode="decimal" aria-label={label('Received metres')} value={recd} disabled={busy}
        onChange={event => { setError(''); setRecd(event.target.value.replace(/[^\d.]/g, '')); }}/> : number(lot.recd)}</td>
      <td className="num"><span className={diff < 0 ? 'badge crit' : diff > 0 ? 'badge good' : ''}>{signed(diff)}</span></td>
      <td>{editable ? <div className="col gap4">
        <select className="input" style={{ minWidth: '190px' }} aria-label={label('Remarks')} value={remark} disabled={busy} onChange={event => { setError(''); setRemark(event.target.value); }}>
          <option value="">{lot.remark ? 'Reopen (pending)' : ''}</option>
          {remarks.map(word => <option key={word}>{word}</option>)}
        </select>
        {changed && <button type="button" className="btn primary sm" disabled={busy} onClick={save}>{busy ? 'Saving…' : 'Save'}</button>}
        {!changed && !lot.remark && lot.recd == null && metreLines.length !== 1 && <button type="button" className="btn ghost sm" onClick={() => onByOrder(lot)}>By order</button>}
      </div> : <div className="col gap4"><span>{lot.remark || (lot.byLine && !lot.finishedOn ? 'Entered by order' : lot.finishedOn ? 'Finished' : '')}</span>
        {canEdit && lot.byLine && <button type="button" className="btn ghost sm" onClick={() => onByOrder(lot)}>By order</button>}
        {canEdit && lot.finishedOn > 0 && !lot.byLine && <button type="button" className="btn ghost sm" onClick={() => onTakeBack(lot)}>Take back</button>}</div>}</td>
    </tr>
    {(error || editable && changed) && <tr><td colSpan={HEADS.length}><div className="row wrap gap12">
      {split && metreLines.map(line => <label key={line.id} className="small">Order {line.oid || line.order}: received of {number(line.plannedMtr)} m{' '}
        <input className="input" style={{ width: '90px' }} inputMode="decimal" value={orders[line.id] ?? ''} disabled={busy}
          onChange={event => { setError(''); setOrders(old => ({ ...old, [line.id]: event.target.value.replace(/[^\d.]/g, '') })); }}/></label>)}
      <label className="small">Note (optional) <input className="input" value={note} maxLength={500} disabled={busy} onChange={event => setNote(event.target.value)}/></label>
      {error && <span role="alert" className="badge crit" style={{ whiteSpace: 'normal' }}>{error}</span>}
    </div></td></tr>}
  </>;
}

export default function FinishingReport({ data, canEdit, find, onFind, tab, onTab, onByOrder, onTakeBack, formatDate, request, notify, reload }) {
  const term = find.trim().toUpperCase();
  const [limit, setLimit] = useState(100);
  const rows = (tab === 'done' ? data.done : data.ready).filter(lot => !term || [lot.ref, lot.manualLot, lot.colour, lot.fabric, lot.cust, lot.ids].join(' ').toUpperCase().includes(term));
  const late = data.ready.filter(lot => lot.late).length;
  return <section className="card pad mb12" aria-label="Finishing report">
    <div className="row wrap gap12 mb12">
      <div className="grow"><h2 style={{ margin: 0 }}>FINISHING REPORT</h2>
        <p className="small muted" style={{ margin: 0 }}>{data.ready.length} lots waiting, {late} past the target (dyed + {data.finishDays} days). Up to {round1(data.shortTol * 100)}% short is accepted.</p></div>
      <a className="btn outline sm" href="/api/file-back/finishing/format.xlsx">Excel ({todayISO()})</a>
    </div>
    <div className="toolbar">
      <div className="row gap8" role="group" aria-label="Lots shown">
        {[['ready', `Waiting (${data.ready.length})`], ['done', `Last 14 days (${data.done.length})`]].map(([key, text]) =>
          <button type="button" key={key} className={'btn sm ' + (tab === key ? 'primary' : 'outline')} aria-pressed={tab === key} onClick={() => onTab(key)}>{text}</button>)}
      </div>
      <input className="input" type="search" style={{ width: '240px' }} aria-label="Find a lot" placeholder="Lot, order, colour or fabric" value={find} onChange={event => onFind(event.target.value)}/>
    </div>
    <div className="tablewrap"><table className="t">
      <thead><tr>{HEADS.map(head => <th key={head} scope="col">{head}</th>)}</tr></thead>
      <tbody>{rows.slice(0, limit).map(lot => <Row key={`${lot.day}|${lot.ref}|${lot.rev}`} {...{ lot, canEdit, formatDate, request, notify, reload, onByOrder, onTakeBack }} remarks={data.remarks}/>)}
        {!rows.length && <tr><td colSpan={HEADS.length} className="muted">{tab === 'done' ? 'Nothing finished in the last 14 days.' : 'Nothing is waiting. Lots appear here when the dye house closes them DONE.'}</td></tr>}</tbody>
    </table></div>
    {rows.length > limit && <button type="button" className="btn outline sm mt8" onClick={() => setLimit(limit + 100)}>Show more ({rows.length - limit})</button>}
  </section>;
}
