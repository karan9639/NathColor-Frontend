// The Excel of a department, the same on every screen: a report to read, a workbook to edit offline, and its File Back.
// Dates and factory sheets are inside the menu, so a screen shows one button.
import { useRef, useState } from 'react';
import { Dropdown } from '@/components/ui/dropdown';
import { useOwners } from '@/components/merch/scope';
import { useAuth } from '@/hooks/useAuth';
import { workbookAccess } from '@/constants/access';
import { plannerRequest } from '@/services/http/http-errors';

export const sendWorkbook = (url, file) => plannerRequest(url, { method: 'POST', body: file, headers: { 'x-jki': '1', 'content-type': 'application/octet-stream' } });

export function WorkExcel({ kind, filters = '', upload, onSaved, dates = false, from: firstDay = '', button = 'btn outline', input = 'input', report: hasReport = false, picked = 0, canEdit: mayFile = true, more = 'Factory formats', url = '/api/work-file/' + kind, children }) {
  const [busy, setBusy] = useState(false), [result, setResult] = useState(null), [range, setRange] = useState({ from: firstDay, to: firstDay, blank: false }), [chosen, setChosen] = useState(() => new Set()), sent = useRef(null), picker = useRef(null), menu = useRef(null);
  const allowed = workbookAccess(kind, useAuth().user), report = allowed.report && hasReport, canEdit = allowed.edit && mayFile;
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
    sent.current = file;
    await run(file);
  };
  // use: the rows where the planner decided for the Excel. The same file is sent again; every other row stays as it is.
  const run = async (file, use = []) => {
    setBusy(true); setResult(null); setChosen(new Set());
    const address = new URLSearchParams({ ...(day ? { day } : {}), ...(use.length ? { use: use.join(',') } : {}) });
    let answer;
    try { answer = await upload(url + (address.size ? '?' + address : ''), file); } catch (error) { answer = { error: error.message || 'The Excel could not be uploaded. Try again.' }; }
    setBusy(false); setResult(answer);
    if (answer.updated > 0) await onSaved?.();
  };
  const pick = key => setChosen(old => { const next = new Set(old); if (!next.delete(key)) next.add(key); return next; });
  const said = values => [values.status, values.kg && values.kg + ' KG', values.on].filter(Boolean).join(', ') || 'Not recorded';
  const choice = row => row.key && result.mayDecide ? <label className="row gap4 flex items-center gap-1"><input type="checkbox" aria-label={'Use the Excel for ' + row.lot} checked={chosen.has(row.key)} onChange={() => pick(row.key)}/>{said(row.excel)}</label> : row.excel ? said(row.excel) : null;
  const counts = result?.updated !== undefined && [['updated', result.updated], ['unchanged', result.unchanged], ['skipped (blank)', result.skipped], ['not saved', result.invalid]];
  const box = (name, text) => <label className="work-excel-date">{text}<input className={input} type="date" value={range[name]} onChange={event => setRange({ ...range, [name]: event.target.value })}/></label>;
  const base = (url.startsWith('/api/work-file/') ? url + '.xlsx?' : url + '?'), reportHref = typeof report === 'string' ? report + (owners !== 'all' && !report.includes('owners=') ? (report.includes('?') ? '&' : '?') + 'owners=' + encodeURIComponent(owners) : '') : base + new URLSearchParams([...query].filter(([key]) => key !== 'blank').concat([['report', '1']]));
  if (!report && !canEdit && !children) return null;
  return <>
    <Dropdown ref={menu} label={busy ? 'Saving the Excel…' : 'Excel ▾'} className={button} panel="work-excel-menu">
        {dates && <div className="work-excel-dates">{box('from', 'From')}{box('to', 'To')}<small>Leave both empty for all dates.</small></div>}
        {picked > 0 && <p className="work-excel-note">Downloads hold the {picked} selected lot{picked === 1 ? '' : 's'}.</p>}
        {report && <a className="work-excel-item" href={reportHref} download><strong>Download Report</strong><small>To read or print</small></a>}
        {canEdit && <><a className="work-excel-item" href={base + query} download><strong>Download Editable Workbook</strong><small>Fill the yellow cells offline</small></a>
          {/* The same dates and filters with one row for each order. It goes back through the same File Back. */}
          {kind === 'closing' && <a className="work-excel-item" href={'/api/work-file/orderlines.xlsx?' + query} download><strong>Download by Order</strong><small>One row for each order, also of clubbed lots</small></a>}
          {dates && <label className="work-excel-check"><input type="checkbox" checked={range.blank} onChange={event => setRange({ ...range, blank: event.target.checked })}/>Only rows that are not filled in</label>}
          <button type="button" className="work-excel-item" disabled={busy} onClick={() => picker.current?.click()}><strong>File Back</strong><small>Checks and saves the same file. Blank cells change nothing, nothing is saved twice.</small></button></>}
        {children && <details className="work-excel-more"><summary>{more}</summary>{children}</details>}
    </Dropdown>
    <input ref={picker} type="file" accept=".xlsx,.xlsm" hidden aria-label="Workbook to file back" onChange={send}/>
    {result && <section className="work-result rounded-lg border border-border p-3 text-sm" style={{ flexBasis: '100%' }} aria-label="Result of the Excel">
      <div className="row wrap gap8 flex flex-wrap items-center gap-2" role={result.ok ? 'status' : 'alert'}>{counts ? counts.map(([name, value]) => <span key={name}><strong>{value}</strong> {name}</span>) : <span>{result.error}</span>}{counts && !result.errors?.length && !result.ok && <span>{result.error}</span>}
        <button type="button" className={button} onClick={() => setResult(null)}>Close</button></div>
      {result.errors?.length > 0 && <div className="tablewrap max-h-64 overflow-auto" style={{ maxHeight: 280, overflow: 'auto' }}><table className="t small w-full text-left text-xs"><thead><tr>{['Row', 'Record', 'Column', 'Value', 'Why it was not saved', 'What to do'].map(head => <th key={head} scope="col">{head}</th>)}</tr></thead>
        <tbody>{result.errors.map((error, n) => <tr key={n}><td>{error.row}</td><td>{error.lot}</td><td>{error.column}</td><td>{choice(error) || error.value}</td><td>{error.reason}{error.now && <> NathColor: <strong>{said(error.now)}</strong></>}</td><td>{error.correction}</td></tr>)}</tbody></table></div>}
      {result.kept?.length > 0 && <details><summary>{result.kept.length} {result.kept.length === 1 ? 'lot differs' : 'lots differ'} from this Excel. NathColor keeps its value.</summary><div className="tablewrap overflow-auto" style={{ maxHeight: 280, overflow: 'auto' }}><table className="t small w-full text-left text-xs"><thead><tr>{['Row', 'Lot', 'NathColor', 'Excel'].map(head => <th key={head} scope="col">{head}</th>)}</tr></thead>
        <tbody>{result.kept.map(row => <tr key={row.key}><td>{row.row}</td><td>{row.lot}</td><td>{said(row.now)}</td><td>{choice(row)}</td></tr>)}</tbody></table></div></details>}
      {chosen.size > 0 && <button type="button" className={button} disabled={busy} onClick={() => run(sent.current, [...chosen])}>Use the Excel for {chosen.size} {chosen.size === 1 ? 'lot' : 'lots'}</button>}
      {result.notes?.length > 0 && <details><summary>{result.noteCount ?? result.notes.length} {(result.noteCount ?? result.notes.length) === 1 ? 'note' : 'notes'}</summary><ul>{result.notes.map((note, n) => <li key={n}>{note}</li>)}</ul></details>}
    </section>}
  </>;
}
