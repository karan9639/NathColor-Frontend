import { useState } from 'react';

const id = row => row.day + ':' + row.ref;
const kg = value => value > 0 ? Number(value).toLocaleString('en-IN', { maximumFractionDigits: 1 }) : '—';

// Closed lots whose recorded weight does not match the plan. The factory confirms the weight, one lot or many together,
// or corrects the closing. A missing weight or date can only be entered in Dye-house Closing.
export function ClosingReview({ rows, canEdit, request, notify, reload }) {
  const [picked, setPicked] = useState([]), [note, setNote] = useState(''), [busy, setBusy] = useState(false);
  const open = rows.filter(row => row.canConfirm), chosen = open.filter(row => picked.includes(id(row)));
  const all = open.length > 0 && chosen.length === open.length;
  const toggle = row => setPicked(old => old.includes(id(row)) ? old.filter(key => key !== id(row)) : [...old, id(row)]);
  const save = async event => {
    event.preventDefault();
    if (busy || !chosen.length) return;
    setBusy(true);
    try {
      const result = await request('/api/finishing/weights', { lots: chosen.map(({ day, ref, kg }) => ({ day, ref, kg })), reference: note.trim() });
      notify(result.ok ? result.changed + (result.changed === 1 ? ' weight confirmed' : ' weights confirmed') : result.error, result.ok ? 'ok' : 'err');
      if (result.ok) { setPicked([]); setNote(''); }
      await reload();
    } finally { setBusy(false); }
  };
  return <details className="card pad mb12">
    <summary>{rows.length} closed lots have a weight to check</summary>
    <p className="small">The recorded KG differs from the plan and no ERP report explains it. Confirm the weights that are right. Correct the others in Dye-house Closing.</p>
    <div className="tablewrap" style={{ maxHeight: 360 }}><table className="t small" aria-label="Closing weights to check">
      <thead><tr>{canEdit && <th><input type="checkbox" aria-label="Select all lots" checked={all} disabled={!open.length} onChange={() => setPicked(all ? [] : open.map(id))}/></th>}
        <th>Lot</th><th>Fabric</th><th>Colour</th><th>Order IDs</th><th className="n">Planned KG</th><th className="n">Recorded KG</th><th>Reason</th></tr></thead>
      <tbody>{rows.map(row => <tr key={id(row)}>
        {canEdit && <td>{row.canConfirm && <input type="checkbox" aria-label={'Select ' + (row.manualLot || row.ref)} checked={picked.includes(id(row))} onChange={() => toggle(row)}/>}</td>}
        <td>{row.manualLot || row.ref}<div className="muted">{row.ref}</div></td><td>{row.fabric}</td><td>{row.colour}</td><td>{row.ids}</td>
        <td className="n">{kg(row.plan)}</td><td className="n">{kg(row.kg)}</td><td>{row.reason}</td></tr>)}</tbody>
    </table></div>
    {canEdit && open.length > 0 && <form className="row gap8 mt12" onSubmit={save}>
      <input className="input grow" value={note} minLength={8} maxLength={300} required placeholder="Weighing record or reason" aria-label="Weighing record or reason" onChange={event => setNote(event.target.value)}/>
      <button type="submit" className="btn primary" disabled={busy || !chosen.length || note.trim().length < 8}>{busy ? 'Saving…' : chosen.length > 1 ? `Confirm ${chosen.length} weights` : 'Confirm weight'}</button>
    </form>}
  </details>;
}
