import { useCallback, useEffect, useId, useState } from 'react';

const ACTIONS = { add: ['Add', 'good'], update: ['Update', 'info'], same: ['Already merged', ''], keep: ['Not changed', 'warn'] };
const count = value => value == null ? '-' : Number(value).toLocaleString('en-IN');

// What an Excel planner workbook adds to the days NathColor already has
export function HistoryPreview({ preview, request, notify, onDone, onCancel }) {
  const [busy, setBusy] = useState(false), [rejected, setRejected] = useState(null);
  const [merged, setMerged] = useState(null);
  const { days, sheets, archive } = preview.merge, taken = days.filter(day => day.action === 'add' || day.action === 'update');
  async function merge() {
    if (busy) return;
    setBusy(true);
    try {
      const result = await request('/api/migrate/merge', { token: preview.token });
      if (!result.ok) return notify(result.error, 'err');
      notify(result.archived ? `Archived ${result.archived} earlier instructions. Active holds and Pre-plan are unchanged.` : result.unchanged ? 'Nothing new in this workbook.' : `${taken.length} days of history added. Work already dyed or issued in Excel is out of the plan.`, 'ok');
      if (result.planError) notify('The plan could not be updated: ' + result.planError, 'err');
      const open = (result.holds || []).filter(row => row.action === 'add');
      if (result.rejected?.length) setRejected(result.rejected);
      if (open.length) setMerged(result.holds); else if (!result.rejected?.length) onDone();
    } finally { setBusy(false); }
  }
  async function hold() {
    if (busy) return;
    setBusy(true);
    try {
      const result = await request('/api/migrate/holds', { token: preview.token });
      if (!result.ok) return notify(result.error, 'err');
      notify(`${result.held} holds taken over.`, 'ok'); onDone();
    } finally { setBusy(false); }
  }
  if (rejected) return <div className="col gap12">
    <b>{rejected.length} LOT_LINES rows have no matching order in the workbook’s own tracker and were left out</b>
    <ul className="small" style={{ maxHeight: '240px', overflow: 'auto' }}>{rejected.map(text => <li key={text}>{text}</li>)}</ul>
    <div><button className="btn outline" onClick={() => { setRejected(null); if (!merged) onDone(); }}>{merged ? 'Next: holds' : 'Close'}</button></div>
  </div>;
  if (merged) return <HoldStep rows={merged} busy={busy} onHold={hold} onSkip={onDone} />;
  return <div className="col gap12">
    <div><b>{preview.file}</b><div className="small muted">Past days are added. What Excel already dyed or issued then leaves the plan, so it is not dyed twice. Days issued in NathColor stay as they are.</div></div>
    <div className="tablewrap"><table className="t small"><thead><tr><th>Sheet</th><th className="num">Rows</th><th className="num">To add</th><th>Note</th></tr></thead>
      <tbody>{sheets.map(row => <tr key={row.sheet}><td>{row.sheet}</td><td className="num">{count(row.rows)}</td><td className="num">{count(row.add)}</td><td className="wrap small">{row.note}</td></tr>)}</tbody></table></div>
    <div className="tablewrap" style={{ maxHeight: '320px' }}><table className="t small"><thead><tr><th>Day</th><th>Result</th><th className="num">Lots</th><th className="num">Orders</th><th className="num">Closings</th><th className="num">Not recorded</th><th>Reason</th></tr></thead>
      <tbody>{days.map(day => <tr key={day.day}><td className="nowrap">{day.date}</td><td><span className={`badge ${ACTIONS[day.action][1]}`}>{ACTIONS[day.action][0]}</span></td><td className="num">{count(day.lots)}</td><td className="num">{count(day.orders)}</td><td className="num">{count(day.closings)}</td><td className="num">{count(day.notRecorded)}</td><td className="wrap small">{day.why}</td></tr>)}</tbody></table></div>
    <ConfigStep preview={preview} request={request} notify={notify} />
    <div className="row gap8"><button className="btn outline" onClick={onCancel} disabled={busy}>Cancel</button>
      <button className="btn primary" onClick={merge} disabled={busy || (!taken.length && !archive)}>{busy ? 'Adding…' : taken.length ? `Add ${taken.length} days of history` : archive ? `Archive ${archive} earlier instructions` : 'Nothing new to add'}</button></div>
  </div>;
}

export function MergedHistory({ get, request, notify, confirm, formatDate }) {
  const [merges, setMerges] = useState([]);
  const load = useCallback(async () => { const result = await get('/api/migrate/merges'); if (result.ok) setMerges(result.merges); }, [get]);
  useEffect(() => { load(); }, [load]);
  if (!merges.length) return null;
  async function undo(merge) {
    if (!await confirm({ title: 'Remove this Excel history?', danger: true, yes: 'Remove it', text: merge.restores ? `${merge.restores} days go back to the workbook merged before it${merge.days > merge.restores ? ` and ${merge.days - merge.restores} days are removed` : ""}. Days issued in NathColor stay.` : `${merge.days} days from ${merge.file} are removed. What Excel dyed or issued on them can be planned again. Days issued in NathColor stay.` })) return;
    const result = await request('/api/migrate/merge/undo', { id: merge.id });
    notify(result.ok ? result.restored ? `${result.restored} days are back as they were before.` : `${result.days} days removed.` : result.error, result.ok ? 'ok' : 'err');
    load();
  }
  return <div className="col gap8"><b>Excel history in NathColor</b>{merges.map(merge => <div key={merge.id} className="row wrap gap12">
    <span className="grow">{merge.file}<span className="small muted"> · {merge.days} days, {merge.first} to {merge.last} · added {formatDate(merge.at, 'dd-mmm-yyyy')} by {merge.by}</span></span>
    <button className="btn outline" onClick={() => undo(merge)}>Remove</button></div>)}</div>;
}

// Settings of the workbook that differ from NathColor: nothing changes unless it is ticked
export function ConfigStep({ preview, request, notify, onDone }) {
  const [rows, setRows] = useState(preview.merge.config || []), [busy, setBusy] = useState(false), name = useId();
  const [picked, setPicked] = useState(() => new Set((preview.merge.config || []).filter(row => row.suggest).map(row => row.id)));
  const usable = rows.filter(row => !row.info), chosen = usable.filter(row => picked.has(row.id));
  if (!rows.length) return null;
  const toggle = id => setPicked(previous => { const next = new Set(previous); if (!next.delete(id)) next.add(id); return next; });
  async function apply() {
    if (busy || !chosen.length) return;
    setBusy(true);
    try {
      const result = await request('/api/migrate/config', { token: preview.token, ids: chosen.map(row => row.id) });
      if (!result.ok) return notify(result.error, 'err');
      notify(`${result.applied} settings taken over.`, 'ok');
      if (result.planError) notify('The plan could not be updated: ' + result.planError, 'err');
      const done = new Set(chosen.map(row => row.id));
      setRows(list => list.filter(row => !done.has(row.id))); setPicked(new Set()); onDone?.();
    } finally { setBusy(false); }
  }
  return <details className="col gap8"><summary>{count(rows.length)} settings differ from this workbook</summary>
    <p className="small muted">Tick what NathColor should take over. The rest stays as it is.</p>
    <div className="tablewrap" style={{ maxHeight: '320px' }}><table className="t small"><thead><tr><th /><th>Setting</th><th>NathColor</th><th>Excel</th><th>Note</th></tr></thead>
      <tbody>{rows.map(row => <tr key={row.id}><td>{!row.info && <input type="checkbox" id={name + row.id} checked={picked.has(row.id)} disabled={busy} onChange={() => toggle(row.id)} />}</td>
        <td className="wrap"><label htmlFor={name + row.id}>{row.label}</label></td><td>{row.now}</td><td>{row.excel}</td><td className="wrap">{row.note}</td></tr>)}</tbody></table></div>
    <div><button className="btn outline" onClick={apply} disabled={busy || !chosen.length}>{busy ? 'Saving…' : `Take over ${count(chosen.length)} settings`}</button></div>
  </details>;
}

// The holds of the Excel planner: only those that still matter
function HoldStep({ rows, busy, onHold, onSkip }) {
  const add = rows.filter(row => row.action === 'add'), rest = rows.filter(row => row.action !== 'add'), reasons = new Map();
  for (const row of rest) reasons.set(row.note, (reasons.get(row.note) || 0) + 1);
  return <div className="col gap12">
    <div><b>{count(add.length)} holds from Excel still apply</b> ({count(Math.round(add.reduce((sum, row) => sum + row.kg, 0)))} KG planned now).<div className="small muted">A hold for missing greige is released by itself when the stock covers the order. A dated hold is released on its day.</div></div>
    <div className="tablewrap" style={{ maxHeight: '300px' }}><table className="t small"><thead><tr><th>Order ID</th><th>Reason</th><th className="num">KG</th></tr></thead><tbody>{add.map((row, n) => <tr key={row.id + n}><td>{row.id}</td><td className="wrap">{row.why || row.note}</td><td className="num">{count(Math.round(row.kg))}</td></tr>)}</tbody></table></div>
    {rest.length > 0 && <details><summary>{count(rest.length)} old holds are not taken over</summary><ul className="small">{[...reasons].sort((a, b) => b[1] - a[1]).map(([note, n]) => <li key={note}>{count(n)}: {note}</li>)}</ul></details>}
    <div className="row gap8"><button className="btn outline" onClick={onSkip} disabled={busy}>Leave all holds out</button><button className="btn primary" onClick={onHold} disabled={busy}>{busy ? 'Holding…' : `Take over ${count(add.length)} holds`}</button></div>
  </div>;
}

const STATE_NOTE = {
  'Not in the ERP report': 'The ERP has closed these orders. Nothing is planned.', 'Dyed, in the ERP': 'Finished.', 'Dyed, ERP card still open': 'Not planned again. Close the Job Card in the ERP.',
  'Dyed, no lot number': 'Not planned again.', 'Dyed, lot not in the ERP': 'Not planned again. Correct the Job Card in the ERP.', 'Part dyed, ERP card still open': 'Only the balance can be planned.',
  'Issued, not reported': 'Not planned again until it is recorded.', 'Planned again by Excel': 'Excel moved it to a later day; counted once.', 'Issued in NathColor': 'NathColor’s own record counts.', Check: 'Excel and the ERP disagree. See the list below.',
};
export function Reconciliation({ request }) {
  const [data, setData] = useState(null), [all, setAll] = useState(null), [state, setState] = useState('');
  useEffect(() => { request('/api/reconciliation').then(result => { if (result.ok) setData(result); }); request('/api/exceptions').then(result => { if (result.ok) setAll(result); }); }, []);
  if (!data) return null;
  const shown = data.rows.filter(row => row.state === state);
  return <div className="col gap12">
    {data.states.length > 0 && <div className="col gap8"><b>Excel work against the ERP</b><div className="tablewrap"><table className="t small"><thead><tr><th>Result</th><th className="num">Orders</th><th className="num">KG</th><th>What the plan does</th><th /></tr></thead>
      <tbody>{data.states.map(row => <tr key={row.state}><td>{row.state}</td><td className="num">{count(row.orders)}</td><td className="num">{count(Math.round(row.kg))}</td><td className="wrap">{STATE_NOTE[row.state]}</td><td><button className="btn ghost sm" aria-expanded={state === row.state} onClick={() => setState(state === row.state ? '' : row.state)}>{state === row.state ? 'Hide' : 'Show'}</button></td></tr>)}</tbody></table></div>
      {state && <div className="tablewrap" style={{ maxHeight: '320px' }}><table className="t small"><thead><tr><th>Day</th><th>Order ID</th><th>Fabric / colour</th><th>Lot</th><th className="num">Quantity</th><th className="num">KG</th><th>Reason</th></tr></thead>
        <tbody>{shown.slice(0, 300).map((row, n) => <tr key={n}><td className="nowrap">{row.date}</td><td>{row.oid}</td><td className="wrap">{row.fabric} / {row.colour}</td><td className="wrap">{[].concat(row.lots || []).join(', ')}</td><td className="num">{count(row.qty)} {row.uom}</td><td className="num">{count(row.kg)}</td><td className="wrap">{row.why}</td></tr>)}</tbody></table>{shown.length > 300 && <p className="small muted">First 300 of {count(shown.length)}. The Excel file has the rows that need someone.</p>}</div>}</div>}
    {all?.rows.length > 0 && <div className="col gap8"><div className="row wrap gap12"><b className="grow">{count(all.rows.length)} orders and lots to settle</b><a className="btn outline" href="/api/export/exceptions.xlsx">Download the list</a></div>
      <div className="tablewrap"><table className="t small"><tbody>{all.groups.map(row => <tr key={row.kind}><td>{row.kind}</td><td className="num">{count(row.rows)}</td><td className="num">{row.kg ? count(row.kg) + ' KG' : ''}</td></tr>)}</tbody></table></div></div>}
  </div>;
}
