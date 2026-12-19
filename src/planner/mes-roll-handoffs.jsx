import { nowLocalDateTime } from '../utils/plant-date.js';
import { useState } from 'react';

const widthUnits = [['MM', 'Millimetres'], ['CM', 'Centimetres'], ['M', 'Metres'], ['IN', 'Inches']];
const emptyReceipt = { document: '', warehouse: '', receivedAt: '', sourceWidthUnit: '', demandWidth: '', demandWidthUnit: '', confirmed: false };
export const rollNumbers = value => value.split(/[,\n]+/).map(number => number.trim()).filter(Boolean);

export function MesRollHandoffs({ planner }) {
  const [input, setInput] = useState('');
  const [review, setReview] = useState(null);
  const [receipt, setReceipt] = useState(emptyReceipt);
  const [reason, setReason] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  async function send(action, fields = {}) {
    setPending(true);
    setError('');
    setMessage('');
    try {
      const response = await fetch('/api/nath/stock-rolls', {
        method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'x-jki': '1' },
        body: JSON.stringify({ action, rollNos: rollNumbers(input), reviewToken: review?.reviewToken, ...fields }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Could not verify the stock rolls.');
      setReview(result);
      if (action === 'receive') setMessage(result.changed ? 'Roll receipt evidence saved.' : 'The handoff is already saved.');
      if (action === 'revoke') setMessage(result.changed ? 'Handoff withdrawn.' : 'No active handoff to withdraw.');
    } catch (failure) {
      setError(failure.message);
    } finally {
      setPending(false);
    }
  }

  const field = key => event => setReceipt({ ...receipt, [key]: event.target.type === 'checkbox' ? event.target.checked : event.target.value });
  const unit = (name, key) => <label className="col gap8">{name}
    <select className="input" required value={receipt[key]} onChange={field(key)}>
      <option value="">Select unit</option>{widthUnits.map(([code, label]) => <option value={code} key={code}>{label}</option>)}
    </select>
  </label>;
  const canReceive = review?.rolls.every(roll => !roll.mappingConflict && !roll.lock);
  const canWithdraw = planner && review?.rolls.some(roll => roll.handoff) && review.rolls.every(roll => !roll.lock);

  return <section className="card pad col gap12">
    <h2>U-3 roll handoffs</h2>
    <label className="col gap8">Roll numbers, separated by commas or new lines
      <textarea className="input" value={input} disabled={pending} rows={3} onChange={event => { setInput(event.target.value); setReview(null); setMessage(''); }}/>
    </label>
    <button type="button" className="btn outline" disabled={pending || !rollNumbers(input).length} onClick={() => send('review')}>Review rolls</button>
    {error && <p role="alert">{error}</p>}
    {message && <p role="status">{message}</p>}
    {review && <>
      <p className="small">Approved stock cutoff {review.cutoffDate} {review.cutoffTime}</p>
      <div style={{ overflowX: 'auto' }}><table className="table" style={{ width: '100%', minWidth: 600 }}>
        <thead><tr>{['Roll', 'Fabric', 'Reported width', 'GSM', 'KG', 'Status'].map(label => <th key={label}>{label}</th>)}</tr></thead>
        <tbody>{review.rolls.map(roll => <tr key={roll.rollNo}>
          <td>{roll.rollNo}</td><td>{roll.erp}</td><td>{roll.width}</td><td>{roll.gsm}</td><td>{roll.kg}</td>
          <td>{roll.mappingConflict ? 'Mapping review' : roll.lock ? `${roll.state} · ${roll.lock.ref}` : roll.state}</td>
        </tr>)}</tbody>
      </table></div>
      {canReceive && review.rolls.some(roll => !roll.handoff) && <form className="col gap12" onSubmit={event => { event.preventDefault(); void send('receive', receipt); }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%, 190px),1fr))', gap: 12 }}>
          <label className="col gap8">Transfer document<input className="input" required maxLength={160} value={receipt.document} onChange={field('document')}/></label>
          <label className="col gap8">Receiving warehouse<input className="input" required maxLength={120} value={receipt.warehouse} onChange={field('warehouse')}/></label>
          <label className="col gap8">Actual receipt time<input className="input" required type="datetime-local" max={nowLocalDateTime()} value={receipt.receivedAt} onChange={field('receivedAt')}/></label>
          {unit('Stock report width unit', 'sourceWidthUnit')}
          <label className="col gap8">Order width<input className="input" required type="number" step="any" min="0.001" value={receipt.demandWidth} onChange={field('demandWidth')}/></label>
          {unit('Order width unit', 'demandWidthUnit')}
        </div>
        <label><input type="checkbox" required checked={receipt.confirmed} onChange={field('confirmed')}/> The rolls arrived at the receiving warehouse and appeared only in U-3 at the approved cutoff.</label>
        <button type="submit" className="btn primary" disabled={pending}>Record received rolls</button>
      </form>}
      {canWithdraw && <form className="col gap8" onSubmit={event => { event.preventDefault(); void send('revoke', { reason }); }}>
        <label className="col gap8">Reason for withdrawal<input className="input" value={reason} onChange={event => setReason(event.target.value)} required maxLength={300}/></label>
        <button type="submit" className="btn outline" disabled={pending}>Withdraw handoff</button>
      </form>}
    </>}
  </section>;
}
