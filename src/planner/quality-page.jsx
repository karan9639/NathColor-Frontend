import { ScanButton } from '@/components/production/scan-button';
import { WorkExcel, sendWorkbook } from './work-excel.jsx';
import { ProductionResults } from "./production-results.jsx";
import { newRequestId } from '../utils/request-id.js';
import { Fragment, useRef, useState } from 'react';
import { formatDate as formatDisplayDate, todayISO } from '../utils/format.js';

const isoDate = value => value
  ? new Date(Date.UTC(1899, 11, 30) + value * 86400000).toISOString().slice(0, 10)
  : '';
const formatDate = value => value ? formatDisplayDate(isoDate(value)) : '—';
const key = item => [item.component, item.fabric, item.colour, item.uom].join('|');
const endpoint = '/api/finishing/';

async function request(path, body) {
  const response = await fetch(endpoint + path, {
    credentials: 'same-origin',
    ...(body && { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-jki': '1' }, body: JSON.stringify(body) }),
  });
  const data = await response.json();
  if (!response.ok) throw Error(data.error || 'Could not save the Quality record.');
  return data;
}

export function QualityPage({ user }) {
  const [order, setOrder] = useState('');
  const [review, setReview] = useState(null);
  const [selected, select] = useState(null);
  const [decision, setDecision] = useState('accepted');
  const [quantity, setQuantity] = useState('');
  const [date, setDate] = useState('');
  const [evidence, setEvidence] = useState('');
  const [net, setNet] = useState({});
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const previousRequest = useRef(null);

  async function load(oid) {
    const { quality } = await request('quality?oid=' + encodeURIComponent(oid));
    setOrder(quality.oid);
    setReview(quality);
    setNet(Object.fromEntries(quality.components.map(item => [key(item), item.netQty ?? ''])));
    setConfirmed(false);
    select(null);
  }
  async function run(work) {
    setBusy(true);
    setMessage('');
    setError('');
    try { await work(); }
    catch (failure) { setError(failure.message); }
    finally { setBusy(false); }
  }
  async function save(path, body) {
    const identity = JSON.stringify([path, body]);
    if (previousRequest.current?.identity !== identity) {
      previousRequest.current = { identity, id: newRequestId() };
    }
    await request(path, { ...body, requestId: previousRequest.current.id });
    previousRequest.current = null;
    setEvidence('');
    await load(review.oid);
    setMessage('Saved.');
  }

  return <section className="card pad col gap8">
    <div className="row wrap gap8"><h2 className="grow">Fabric quality and acceptance</h2>
      <WorkExcel kind="quality" dates report canEdit={user.role === 'quality' || !!user.plannerRoles?.includes('quality')} upload={sendWorkbook} onSaved={() => review && run(() => load(review.oid))}/></div>
    <form className="row wrap gap8" onSubmit={event => {
      event.preventDefault();
      run(async () => { setReview(null); await load(order.trim()); });
    }}>
      <label>Order ID <input className="input" placeholder="Order, lot or Job Card" value={order} onChange={event => {setOrder(event.target.value);setReview(null);select(null);}} readOnly={busy} required maxLength={160}/></label>
      <ScanButton className="btn outline" onScan={number => { setOrder(number); setReview(null); select(null); run(() => load(number)); }}/>
      <button type="submit" className="btn primary" disabled={busy}>Find order</button>
    </form>
    {!review && <ProductionResults query={order} scope="quality" onSelect={oid=>{
      if (!busy) run(()=>load(oid));
    }}/>}
    {error && <p role="alert">{error}</p>}
    {message && <p role="status">{message}</p>}
    {review && <>
      <p>Order {review.oid} · {review.basisCurrent ? 'Current net requirement verified' : 'Net requirement needs review'}</p>
      {review.basisCurrent && review.components.length>0 && <details className="small">
        <summary>Quantities by component</summary>
        <dl className="kv">{review.components.map(item => <Fragment key={key(item)}>
          <dt>{item.component}</dt>
          <dd>{item.acceptedQty} {item.uom} accepted · {item.knownCoverage} {item.uom} accounted for · {item.uncoveredAfterKnownQty === null ? 'Coverage needs review' : `${item.uncoveredAfterKnownQty} ${item.uom} remaining`}</dd>
        </Fragment>)}</dl>
      </details>}
      {!review.allocations.length && <p>This order has no issued lots.</p>}
      {review.allocations.length > 0 && <div className="tablewrap"><table className="t">
        <thead><tr><th>Lot</th><th>Component</th><th>Fabric and colour</th><th>Measured</th><th>Finishing</th><th>Quality</th></tr></thead>
        <tbody>{review.allocations.map(item => <tr key={JSON.stringify([item.day,item.ref,item.tid])}>
          <td>{item.ref}</td><td>{item.component}</td><td>{item.fabric} · {item.colour}</td>
          <td>{item.measuredQty ?? '—'} {item.uom}</td><td>{formatDate(item.measuredOn)}</td>
          <td className="quality-state">{item.decision || (item.priorDecision ? 'Measurement changed' : 'Pending')}
            {(user.role === 'quality' || user.plannerRoles?.includes('quality')) && item.measurement && <button type="button" className="btn outline"
              onClick={() => { select(item); setDecision(item.decision || 'accepted'); setQuantity(String(item.decision === 'partial' ? item.acceptedQty : item.measuredQty)); setDate(isoDate(item.acceptedOn)); setEvidence(''); }}
              disabled={busy}>Review</button>}</td>
        </tr>)}</tbody>
      </table></div>}
      {(user.role === 'planner' || user.plannerRoles?.includes('planner')) && review.source && review.components.length > 0 && <form className="col gap8 quality-form" onSubmit={event => {
        event.preventDefault();
        run(() => save('requirement', {
          oid: review.oid, source: review.source, expectedRevision: review.basisRevision, evidence, confirmed,
          components: review.components.map(item => ({component:item.component, fabric:item.fabric, colour:item.colour, uom:item.uom, netQty:Number(net[key(item)])})),
        }));
      }}>
        <h3>Verified net requirement</h3>
        {review.components.map(item => <label className="col gap8" key={key(item)}>
          {item.component} · {item.fabric} · {item.colour} ({item.uom}) · Accepted {item.acceptedQty}
          <input className="input" type="number" required min="0.0001" step={item.uom === 'PRS' ? '1' : '0.0001'}
            value={net[key(item)]} onChange={event => setNet({...net,[key(item)]:event.target.value})}/>
        </label>)}
        <label>Source evidence <input className="input" required minLength={8} maxLength={500} value={evidence} onChange={event => setEvidence(event.target.value)}/></label>
        <label><input type="checkbox" required checked={confirmed} onChange={event => setConfirmed(event.target.checked)}/> I checked the full quantity of these parts in the ERP.</label>
        <button type="submit" className="btn primary" disabled={busy}>Save net requirement</button>
      </form>}
      {selected && <form className="col gap8 quality-form" onSubmit={event => {
        event.preventDefault();
        run(() => save('quality', {
          oid: review.oid, ref: selected.ref, day: selected.day, tid: selected.tid, measurement: selected.measurement,
          expectedRevision: selected.revision, decision, quantity: decision === 'accepted' ? selected.measuredQty : decision === 'partial' ? Number(quantity) : 0,
          acceptedOn: date, evidence,
        }));
      }}>
        <h3>Quality decision · {selected.ref} · {selected.component}</h3>
        <label>Decision <select className="input" value={decision} onChange={event => setDecision(event.target.value)}>
          <option value="accepted">Accept measured quantity</option><option value="partial">Partially accept</option>
          <option value="rejected">Reject</option><option value="disputed">Dispute</option>
          {selected.priorDecision && <option value="reopened">Reopen prior decision</option>}
        </select></label>
        {decision === 'partial' && <label>Accepted {selected.uom} <input className="input" type="number" min="0.0001" step="any" required value={quantity} onChange={event => setQuantity(event.target.value)}/></label>}
        <label>Actual Quality decision date <input className="input" type="date" required max={todayISO()} min={isoDate(selected.measuredOn)} value={date} onChange={event => setDate(event.target.value)}/></label>
        <label>Quality evidence and reason <input className="input" required minLength={8} maxLength={500} value={evidence} onChange={event => setEvidence(event.target.value)}/></label>
        <button type="submit" className="btn primary" disabled={busy}>Save Quality decision</button>
      </form>}
    </>}
  </section>;
}
