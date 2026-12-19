import { useState } from 'react';

const count = value => Number(value).toLocaleString('en-IN');

// Download the whole planner as an Excel workbook, and take a checked workbook back
export default function PlannerWorkbook({ upload, request, notify, confirm, formatDate, onDone }) {
  const [preview, setPreview] = useState(null), [busy, setBusy] = useState('');
  async function read(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || busy) return;
    setBusy('Checking the workbook…'); setPreview(null);
    try {
      const result = await upload('/api/system/workbook/preview', file);
      if (!result.ok) return notify(result.error, 'err', 9000);
      setPreview({ ...result, name: file.name });
    } finally { setBusy(''); }
  }
  async function apply() {
    if (busy || !await confirm({ title: 'Replace the planner data with this workbook?', danger: true, yes: 'Replace it', text: 'Everything recorded after the workbook was downloaded is removed. A backup is made first. NathColor accounts stay.' })) return;
    setBusy('Taking the workbook over…');
    try {
      const result = await request('/api/system/workbook/apply', { token: preview.token });
      if (!result.ok) return notify(result.error, 'err', 9000);
      notify('The workbook is now the planner data.', 'ok'); setPreview(null); onDone();
    } finally { setBusy(''); }
  }
  return <div className="card">
    <div className="hd"><div className="grow"><h3>Planner as an Excel workbook</h3><div className="small muted">All planner data: orders, plan, issued lots, closings, finishing, rules and settings. Accounts and sign-ins are not in it.</div></div></div>
    <div className="bd col gap12">
      <div className="row wrap gap12"><a className="btn outline" href="/api/system/workbook.xlsx">Download workbook</a>
        <a className="btn outline" href="/api/system/excel-v11.xlsx" title="For HOME > IMPORT FROM OLD WORKBOOK in the Excel planner v11.0">Download for Excel planner v11.0</a>
        <label className="row wrap gap8">Upload a downloaded workbook <input type="file" accept=".xlsx" onChange={read} disabled={!!busy}/></label>{busy && <span role="status">{busy}</span>}</div>
      {preview && (preview.same ? <div role="status"><b>{preview.name}</b> is the same as the planner data ({count(preview.rows)} rows checked). Nothing to change.</div> : <>
        <div><b>{preview.name}</b> · downloaded {formatDate(preview.exported, 'dd-mmm-yyyy')}. These tables differ from the planner now:</div>
        <div className="tablewrap"><table className="t small"><thead><tr><th>Table</th><th className="num">Rows in file</th><th className="num">Rows now</th><th className="num">Changed</th><th className="num">Added</th><th className="num">Removed</th><th>Edited in Excel</th></tr></thead>
          <tbody>{preview.tables.map(table => <tr key={table.table}><td>{table.table}</td><td className="num">{count(table.rows)}</td><td className="num">{count(table.now)}</td><td className="num">{count(table.changed)}</td><td className="num">{count(table.added)}</td><td className="num">{count(table.removed)}</td><td>{table.edited ? 'Yes' : ''}</td></tr>)}</tbody></table></div>
        {preview.missing.length > 0 && <div className="small">Not in the file, so left as they are: {preview.missing.join(', ')}.</div>}
        <div className="row gap8"><button type="button" className="btn outline" onClick={() => setPreview(null)} disabled={!!busy}>Cancel</button><button type="button" className="btn primary" onClick={apply} disabled={!!busy}>Replace planner data</button></div></>)}
    </div></div>;
}
