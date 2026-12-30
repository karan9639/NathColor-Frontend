import { useCallback, useEffect, useId, useState } from 'react';

const ACTIONS = { add: ['Add date', 'good'], update: ['Update', 'info'], merge: ['Add production', 'info'], same: ['Up to date', ''], own: ['NathColor plan stays', ''], draft: ['Not issued in Excel', ''], review: ['Check', 'warn'] };
const CONFLICTS = { duplicate: 'Same order issued in both', 'dyed-twice': 'Dyed in Excel, issued here', record: 'Closing missing here', later: 'Added in Excel later', 'other-plan': 'Different plan' };
const plural = (n, text) => `${count(n)} ${text}${n === 1 ? '' : 's'}`;
const count = value => value == null ? '-' : Number(value).toLocaleString('en-IN');

// Lots that need someone: nothing here stops the import
function LotList({ title, note, rows }) {
  if (!rows?.length) return null;
  return <details className="col gap8"><summary>{title}</summary><p className="small muted">{note}</p>
    <div className="tablewrap" style={{ maxHeight: '320px' }}><table className="t small"><thead><tr><th>Date</th><th>Excel lot</th><th>Orders</th><th className="num">KG</th><th>Reason</th></tr></thead>
      <tbody>{rows.map((row, n) => <tr key={n}><td className="nowrap">{row.date}</td><td className="nowrap">{row.ref}</td><td className="wrap">{row.orders}</td><td className="num">{row.kg ? count(Math.round(row.kg)) : ''}</td><td className="wrap">{row.kind && <b>{CONFLICTS[row.kind]}. </b>}{row.why}</td></tr>)}</tbody></table></div></details>;
}

// What an Excel planner workbook adds to the days NathColor already has
export function HistoryPreview({ preview, request, notify, onDone, onCancel }) {
  const [busy, setBusy] = useState(false), [rejected, setRejected] = useState(null);
  const { days, sheets, archive, conflicts, unverified, kept } = preview.merge, taken = days.filter(day => day.action === 'add' || day.action === 'update'), merged = days.filter(day => day.action === 'merge');
  const work = [taken.length && plural(taken.length, 'date'), merged.length && `production of ${plural(merged.length, 'date')}`].filter(Boolean).join(' and ');
  async function merge() {
    if (busy) return;
    setBusy(true);
    try {
      const result = await request('/api/migrate/merge', { token: preview.token });
      if (!result.ok) return notify(result.error, 'err');
      notify(result.archived ? `Archived ${result.archived} earlier instructions. Active holds and Pre-plan are unchanged.` : result.unchanged ? 'Nothing new in this workbook.' : [work ? `Imported ${work}.` : 'Workbook reconciled.', result.events && `${plural(result.events, 'MES event')} added.`, result.conflicts && `${plural(result.conflicts, 'Excel lot')} to check, listed on this page.`].filter(Boolean).join(' '), 'ok');
      if (result.planError) notify('The plan could not be updated: ' + result.planError, 'err');
      if (result.rejected?.length) setRejected(result.rejected);
      else onDone();
    } finally { setBusy(false); }
  }
  if (rejected) return <div className="col gap12">
    <b>{rejected.length} LOT_LINES rows have no matching order in the workbook’s own tracker and were left out</b>
    <ul className="small" style={{ maxHeight: '240px', overflow: 'auto' }}>{rejected.map(text => <li key={text}>{text}</li>)}</ul>
    <div><button className="btn outline" onClick={onDone}>Close</button></div>
  </div>;
  return <div className="col gap12">
    <div><b>{preview.file}</b><div className="small muted">Dates Excel issued and NathColor does not have are added, with their issue time. Dates that came from Excel get their new production. Plans issued in NathColor and entries of the departments stay. The draft plan is updated afterwards.</div></div>
    <div className="tablewrap"><table className="t small"><thead><tr><th>Sheet</th><th className="num">Rows</th><th className="num">To add</th><th>Note</th></tr></thead>
      <tbody>{sheets.map(row => <tr key={row.sheet}><td>{row.sheet}</td><td className="num">{count(row.rows)}</td><td className="num">{count(row.add)}</td><td className="wrap small">{row.note}</td></tr>)}</tbody></table></div>
    <div className="tablewrap" style={{ maxHeight: '320px' }}><table className="t small"><thead><tr><th>Date</th><th>Result</th><th className="num">Lots</th><th className="num">Orders</th><th className="num">Closings</th><th className="num">Not recorded</th><th>Reason</th></tr></thead>
      <tbody>{[...days].reverse().map(day => <tr key={day.day}><td className="nowrap">{day.date}</td><td><span className={`badge ${ACTIONS[day.action][1]}`}>{ACTIONS[day.action][0]}</span></td><td className="num">{count(day.lots)}</td><td className="num">{count(day.orders)}</td><td className="num">{count(day.closings)}</td><td className="num">{count(day.notRecorded)}</td><td className="wrap small">{day.why}</td></tr>)}</tbody></table></div>
    <LotList title={`${plural(conflicts?.length || 0, 'Excel lot')} not in the issued plan`} note="They are not issued in NathColor, and their orders are not planned a second time." rows={conflicts} />
    <LotList title={`${plural(unverified?.length || 0, 'lot')} with a dyeing date in the future`} note="They are not counted as dyed. A lot of an imported date stays open until its dyeing is recorded." rows={unverified} />
    <LotList title={`${plural(kept?.length || 0, 'record')} where NathColor has more than this workbook`} note="NathColor's record stays." rows={kept} />
    <ConfigStep preview={preview} request={request} notify={notify} />
    <div className="row gap8"><button className="btn outline" onClick={onCancel} disabled={busy}>Cancel</button>
      <button className="btn primary" onClick={merge} disabled={busy || (!work && !archive && !preview.merge.sync)}>{busy ? 'Importing…' : work ? `Import ${work}` : archive ? `Archive ${archive} earlier instructions` : preview.merge.sync ? 'Reconcile workbook' : 'Nothing new to add'}</button></div>
  </div>;
}

export function MergedHistory({ get, request, notify, confirm, formatDate }) {
  const [merges, setMerges] = useState([]);
  const load = useCallback(async () => { const result = await get('/api/migrate/merges'); if (result.ok) setMerges(result.merges); }, [get]);
  useEffect(() => { load(); }, [load]);
  if (!merges.length) return null;
  async function undo(merge) {
    if (!await confirm({ title: 'Remove this Excel history?', danger: true, yes: 'Remove it', text: merge.restores ? `${merge.restores} days go back to the workbook merged before it${merge.days > merge.restores ? ` and ${merge.days - merge.restores} days are removed` : ""}. Days issued in NathColor stay.` : `${merge.days} days from ${merge.file} are removed. What Excel dyed or issued on them can be planned again. Days issued in NathColor stay, and so does production added to other days.` })) return;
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

const STATE_NOTE = {
  'Not in the ERP report': 'Absent from this report. No fresh demand is assumed.', 'Dyed, in the ERP': 'Finished.', 'Dyed, ERP card still open': 'Not planned again. Close the Job Card in the ERP.',
  'Dyed, no lot number': 'Not planned again.', 'Dyed, lot not in the ERP': 'Not planned again. Correct the Job Card in the ERP.', 'Part dyed, ERP card still open': 'Only the balance can be planned.',
  'Issued, not reported': 'Not planned again until it is recorded.', 'Planned again by Excel': 'Excel moved it to a later day; counted once.', 'Issued in NathColor': 'NathColor’s own record counts.', Check: 'Excel and the ERP disagree. See the list below.',
};
export function Reconciliation({ request }) {
  const [data, setData] = useState(null), [all, setAll] = useState(null), [state, setState] = useState('');
  useEffect(() => { request('/api/reconciliation').then(result => { if (result.ok) setData(result); }); request('/api/exceptions').then(result => { if (result.ok) setAll(result); }); }, []);
  if (!data) return null;
  const shown = data.rows.filter(row => row.state === state);
  return <div className="col gap12">
    <LotList title={`${plural(data.open?.conflicts.length || 0, 'Excel lot')} not in the issued plan`} note={`From ${data.open?.file}. Their orders are not planned a second time.`} rows={data.open?.conflicts} />
    <LotList title={`${plural(data.open?.unverified.length || 0, 'lot')} with a dyeing date in the future`} note="They are not counted as dyed. Record the real dyeing in Dye-house Closing." rows={data.open?.unverified} />
    {data.states.length > 0 && <div className="col gap8"><b>Excel work against the ERP</b><div className="tablewrap"><table className="t small"><thead><tr><th>Result</th><th className="num">Orders</th><th className="num">KG</th><th>What the plan does</th><th /></tr></thead>
      <tbody>{data.states.map(row => <tr key={row.state}><td>{row.state}</td><td className="num">{count(row.orders)}</td><td className="num">{count(Math.round(row.kg))}</td><td className="wrap">{STATE_NOTE[row.state]}</td><td><button className="btn ghost sm" aria-expanded={state === row.state} onClick={() => setState(state === row.state ? '' : row.state)}>{state === row.state ? 'Hide' : 'Show'}</button></td></tr>)}</tbody></table></div>
      {state && <div className="tablewrap" style={{ maxHeight: '320px' }}><table className="t small"><thead><tr><th>Day</th><th>Order ID</th><th>Fabric / colour</th><th>Lot</th><th className="num">Quantity</th><th className="num">KG</th><th>Reason</th></tr></thead>
        <tbody>{shown.slice(0, 300).map((row, n) => <tr key={n}><td className="nowrap">{row.date}</td><td>{row.oid}</td><td className="wrap">{row.fabric} / {row.colour}</td><td className="wrap">{[].concat(row.lots || []).join(', ')}</td><td className="num">{count(row.qty)} {row.uom}</td><td className="num">{count(row.kg)}</td><td className="wrap">{row.why}</td></tr>)}</tbody></table>{shown.length > 300 && <p className="small muted">First 300 of {count(shown.length)}. The Excel file has the rows that need someone.</p>}</div>}</div>}
    {all?.rows.length > 0 && <div className="col gap8"><div className="row wrap gap12"><b className="grow">{count(all.rows.length)} orders and lots to settle</b><a className="btn outline" href="/api/export/exceptions.xlsx">Download the list</a></div>
      <div className="tablewrap"><table className="t small"><tbody>{all.groups.map(row => <tr key={row.kind}><td>{row.kind}</td><td className="num">{count(row.rows)}</td><td className="num">{row.kg ? count(row.kg) + ' KG' : ''}</td></tr>)}</tbody></table></div></div>}
  </div>;
}
