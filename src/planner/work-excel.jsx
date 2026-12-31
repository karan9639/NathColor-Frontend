// The Excel of a department, the same on every screen: a report to read, a workbook to edit offline, and its File Back.
// Dates and factory sheets are inside the menu, so a screen shows one button.
import { useRef, useState } from 'react';
import { useMenu } from './menu.jsx';
import { useOwners } from '@/components/merch/scope';
import { plannerRequest } from '@/services/http/http-errors';

export const sendWorkbook = (url, file) => plannerRequest(url, { method: 'POST', body: file, headers: { 'x-jki': '1', 'content-type': 'application/octet-stream' } });

export function WorkExcel({ kind, filters = '', upload, onSaved, dates = false, from: firstDay = '', button = 'btn outline', input = 'input', report = false, picked = 0, canEdit = true, more = 'Factory formats', url = '/api/work-file/' + kind, children }) {
  const [busy, setBusy] = useState(false), [result, setResult] = useState(null), [range, setRange] = useState({ from: firstDay, to: firstDay, blank: false }), picker = useRef(null), menu = useMenu();
  // The file holds what the screen shows: also the chosen merchandiser.
  const query = new URLSearchParams(filters), { owners } = useOwners();
  if (owners !== 'all' && !query.has('owners')) query.set('owners', owners);
  if (dates) for (const [key, value] of Object.entries(range)) if (value) query.set(key, value === true ? '1' : value);
  const day = query.get('day') || (query.get('from') && query.get('from') === query.get('to') ? query.get('from') : '');
  const send = async event => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || busy) return;
    menu.current.open = false;
    setBusy(true); setResult(null);
    let answer;
    try { answer = await upload(url + (day ? '?day=' + encodeURIComponent(day) : ''), file); } catch (error) { answer = { error: error.message || 'The Excel could not be uploaded. Try again.' }; }
    setBusy(false); setResult(answer);
    if (answer.updated > 0) await onSaved?.();
  };
  const counts = result?.updated !== undefined && [['updated', result.updated], ['unchanged', result.unchanged], ['skipped (blank)', result.skipped], ['not saved', result.invalid]];
  const box = (name, text) => <label className="work-excel-date">{text}<input className={input} type="date" value={range[name]} onChange={event => setRange({ ...range, [name]: event.target.value })}/></label>;
  const base = (url.startsWith('/api/work-file/') ? url + '.xlsx?' : url + '?'), reportHref = typeof report === 'string' ? report + (owners !== 'all' && !report.includes('owners=') ? (report.includes('?') ? '&' : '?') + 'owners=' + encodeURIComponent(owners) : '') : base + new URLSearchParams([...query].filter(([key]) => key !== 'blank').concat([['report', '1']]));
  return <>
    <details className="work-excel" ref={menu}><summary className={button}>{busy ? 'Saving the Excel…' : 'Excel ▾'}</summary>
      <div className="work-excel-menu">
        {dates && <div className="work-excel-dates">{box('from', 'From')}{box('to', 'To')}<small>Leave both empty for all dates.</small></div>}
        {picked > 0 && <p className="work-excel-note">Downloads hold the {picked} selected lot{picked === 1 ? '' : 's'}.</p>}
        {report && <a className="work-excel-item" href={reportHref} download><strong>Download Report</strong><small>To read or print</small></a>}
        {canEdit && <><a className="work-excel-item" href={base + query} download><strong>Download Editable Workbook</strong><small>Fill the yellow cells offline</small></a>
          {dates && <label className="work-excel-check"><input type="checkbox" checked={range.blank} onChange={event => setRange({ ...range, blank: event.target.checked })}/>Only rows that are not filled in</label>}
          <button type="button" className="work-excel-item" disabled={busy} onClick={() => picker.current?.click()}><strong>File Back</strong><small>Checks and saves the same file. Blank cells change nothing, nothing is saved twice.</small></button></>}
        {children && <details className="work-excel-more"><summary>{more}</summary>{children}</details>}
      </div>
    </details>
    <input ref={picker} type="file" accept=".xlsx,.xlsm" hidden aria-label="Workbook to file back" onChange={send}/>
    {result && <section className="work-result rounded-lg border border-border p-3 text-sm" style={{ flexBasis: '100%' }} aria-label="Result of the Excel">
      <div className="row wrap gap8 flex flex-wrap items-center gap-2" role={result.ok ? 'status' : 'alert'}>{counts ? counts.map(([name, value]) => <span key={name}><strong>{value}</strong> {name}</span>) : <span>{result.error}</span>}{counts && !result.errors?.length && !result.ok && <span>{result.error}</span>}
        <button type="button" className={button} onClick={() => setResult(null)}>Close</button></div>
      {result.errors?.length > 0 && <div className="tablewrap max-h-64 overflow-auto" style={{ maxHeight: 280, overflow: 'auto' }}><table className="t small w-full text-left text-xs"><thead><tr>{['Row', 'Record', 'Column', 'Value', 'Why it was not saved', 'What to do'].map(head => <th key={head} scope="col">{head}</th>)}</tr></thead>
        <tbody>{result.errors.map((error, n) => <tr key={n}><td>{error.row}</td><td>{error.lot}</td><td>{error.column}</td><td>{error.value}</td><td>{error.reason}</td><td>{error.correction}</td></tr>)}</tbody></table></div>}
      {result.notes?.length > 0 && <details><summary>{result.notes.length} {result.notes.length === 1 ? 'note' : 'notes'}</summary><ul>{result.notes.map((note, n) => <li key={n}>{note}</li>)}</ul></details>}
    </section>}
  </>;
}
