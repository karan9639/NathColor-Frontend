const id = row => row.day + ':' + row.ref;
const kg = value => value > 0 ? Number(value).toLocaleString('en-IN', { maximumFractionDigits: 1 }) : '—';

// Closed lots without a usable actual dyed KG or dyeing date. They are corrected in Dye-house Closing. A weight that only
// differs from the plan is not listed: the actual KG stands as recorded.
export function ClosingReview({ rows }) {
  return <details className="card pad mb12">
    <summary>{rows.length} closed {rows.length === 1 ? 'lot needs its' : 'lots need their'} actual KG or dyeing date</summary>
    <div className="tablewrap" style={{ maxHeight: 360 }}><table className="t small" aria-label="Closings to correct">
      <thead><tr><th>Lot</th><th>Fabric</th><th>Colour</th><th>Order IDs</th><th className="n">Planned KG</th><th className="n">Recorded KG</th><th>Reason</th></tr></thead>
      <tbody>{rows.map(row => <tr key={id(row)}>
        <td>{row.manualLot || row.ref}<div className="muted">{row.ref}</div></td><td>{row.fabric}</td><td>{row.colour}</td><td>{row.ids}</td>
        <td className="n">{kg(row.plan)}</td><td className="n">{kg(row.kg)}</td><td>{row.reason}</td></tr>)}</tbody>
    </table></div>
  </details>;
}
