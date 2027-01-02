// The Excel of a department, the same on every screen: a report to read, a workbook to edit offline, and its File Back.
// Dates and factory sheets are inside the menu, so a screen shows one button.
import {downloadParts,uploadParts} from './workbook-parts';
import { useRef, useState } from 'react';
import { Dropdown } from '@/components/ui/dropdown';
import { useOwners } from '@/components/merch/scope';
import { useAuth } from '@/hooks/useAuth';
import { workbookAccess } from '@/constants/access';
import { plannerRequest } from '@/services/http/http-errors';

export const sendWorkbook = (url, file) => plannerRequest(url, { method: 'POST', body: file, headers: { 'x-jki': '1', 'content-type': 'application/octet-stream' } });

function RowResults({rows}) {
  const [limit,show]=useState(100),[filter,select]=useState('');
  const visible=filter?rows.filter(r=>r.outcome===filter):rows;
  return <details><summary>Row details · {rows.length}</summary>
    <select className="input" aria-label="File Back outcome" value={filter} onChange={e=>{show(100);select(e.target.value);}}>
      <option value="">All outcomes</option>{['Updated','Unchanged','Skipped','Not saved'].map(x=><option key={x}>{x}</option>)}
    </select>
    <div className="tablewrap" style={{maxHeight:360,overflow:'auto'}}><table className="t small w-full text-left text-xs">
      <thead><tr>{['Row','Record','Result','Previous','Excel','Saved','Reason'].map(h=><th key={h}>{h}</th>)}</tr></thead>
      <tbody>{visible.slice(0,limit).map(r=><tr key={r.row}><td>{r.row}</td><td>{[r.lot,r.day].filter(Boolean).join(' · ')}</td><td>{r.outcome}</td><td>{r.previous||'—'}</td><td>{r.requested||'—'}</td><td>{r.updated||'—'}</td><td>{r.reason}</td></tr>)}</tbody>
    </table>{limit<visible.length&&<button type="button" className="btn outline" onClick={()=>show(limit+100)}>Show more</button>}</div>
  </details>;
}

export function WorkExcel({ kind, disabled=false, feedback=false, filters = '', upload, onSaved, dates = false, from: firstDay = '', button = 'btn outline', input = 'input', report: hasReport = false, picked = 0, canEdit: mayFile = true, more = 'Factory formats', url = '/api/work-file/' + kind, children }) {
  const [busy, setBusy] = useState(false), [result, setResult] = useState(null), [range, setRange] = useState({ from: firstDay, to: firstDay, blank: false }), [chosen, setChosen] = useState(() => new Set()), sending = useRef(false), sent = useRef(null), picker = useRef(null), menu = useRef(null);
  const [download,setDownload]=useState('');
  const split=['lotmaking','labdip','finishing','quality','redye','chemicals','jet','processing','closing','work','orderlines'].includes(kind)&&url.startsWith('/api/work-file/');
  async function downloadFile(event){
    if(!(feedback||split&&event.currentTarget.pathname.startsWith('/api/work-file/'))||event.ctrlKey||event.metaKey)return;
    event.preventDefault();
    if(sending.current||disabled)return;
    sending.current=true;menu.current.open=false;
    setDownload('Preparing workbook…');
    const href=event.currentTarget.href;
    try{
      const result=await downloadParts(href,event.currentTarget?.pathname?.includes('orderlines')?'orderlines':kind,setDownload);
      const link=document.createElement('a'),url=URL.createObjectURL(result.blob);
      link.href=url;link.download=result.name;
      link.click();setTimeout(()=>URL.revokeObjectURL(url),60000);
      setDownload(result.parts&&!href.includes('report=1')?'Extract the ZIP. Select all parts together for File Back.':'Download started.');
    }catch(error){setDownload(error.message||'Download failed.');}
    finally{sending.current=false;}
  }
  const allowed = workbookAccess(kind, useAuth().user), report = allowed.report && hasReport, canEdit = allowed.edit && mayFile;
  // The file holds what the screen shows: also the chosen merchandiser.
  const query = new URLSearchParams(filters), { owners } = useOwners();
  if (owners !== 'all' && !query.has('owners')) query.set('owners', owners);
  if (dates) for (const [key, value] of Object.entries(range)) if (value) query.set(key, value === true ? '1' : value);
  const day = query.get('day') || (query.get('from') && query.get('from') === query.get('to') ? query.get('from') : '');
  const send = async event => {
    const files=Array.from(event.target.files||[]),file=files[0];
    event.target.value = '';
    if (!file || busy || sending.current) return;
    menu.current.open = false;
    if(split&&(files.length>20||files.some(x=>x.size>20e6))){
      setResult({error:'Select up to 20 files, each no larger than 20 MB.'});return;
    }
    if(files.length>1){
      setBusy(true);sending.current=true;setResult(null);setChosen(new Set());setDownload('Checking workbook parts…');
      let worker;
      try{
        worker=new Worker(new URL('./workbook-check.worker.js',import.meta.url),{type:'module'});
        const order=await new Promise((resolve,reject)=>{
          const timeout=setTimeout(()=>reject(Error('Checking the selected files took too long. No files were uploaded.')),60000);
          worker.onerror=()=>{clearTimeout(timeout);reject(Error('Unable to read workbook parts.'));};
          worker.onmessage=({data})=>{clearTimeout(timeout);if(data.error)reject(Error(data.error));else resolve(data.order);};
          worker.postMessage({files,kind});
        });
        worker.terminate();
        const answer=await uploadParts(order.map(i=>files[i]),part=>upload(url+'?'+new URLSearchParams({owners}),part),setDownload);
        setResult(answer);
        if(answer.updated||answer.error)try{await onSaved?.();}catch{setResult({...answer,error:[answer.error,'Refresh the list to check the saved rows.'].filter(Boolean).join(' ')});}
      }catch(error){setResult({error:error.message});}
      finally{worker?.terminate();sending.current=false;setBusy(false);setDownload('');}
      return;
    }
    sent.current = file;
    await run(file);
  };
  // use: the rows where the planner decided for the Excel. The same file is sent again; every other row stays as it is.
  const run = async (file, use = []) => {
    if (sending.current) return;
    sending.current=true;
    setBusy(true); setDownload(''); setResult(null); setChosen(new Set());
    const address = new URLSearchParams({ ...(owners!=='all'?{owners}:{}), ...(day ? { day } : {}), ...(use.length ? { use: use.join(',') } : {}) });
    let answer;
    try { answer = await upload(url + (address.size ? '?' + address : ''), file); } catch (error) { answer = { error: error.message || 'The Excel could not be uploaded. Try again.' }; }
    try {
      setResult(answer);
      if (answer.updated > 0) await onSaved?.();
    } catch { setResult({...answer,error:"Saved. Refresh the list to see the latest changes."}); }
    finally { sending.current=false; setBusy(false); }
  };
  const pick = key => setChosen(old => { const next = new Set(old); if (!next.delete(key)) next.add(key); return next; });
  const said = values => [values.status, values.kg && values.kg + ' KG', values.on].filter(Boolean).join(', ') || 'Not recorded';
  const choice = row => row.key && result.mayDecide ? <label className="row gap4 flex items-center gap-1"><input type="checkbox" aria-label={'Use the Excel for ' + row.lot} checked={chosen.has(row.key)} onChange={() => pick(row.key)}/>{said(row.excel)}</label> : row.excel ? said(row.excel) : null;
  const counts = result?.updated !== undefined && [['updated', result.updated], ['unchanged', result.unchanged], ['skipped', result.skipped], ['not saved', result.invalid]];
  const box = (name, text) => <label className="work-excel-date">{text}<input className={input} type="date" value={range[name]} onChange={event => setRange({ ...range, [name]: event.target.value })}/></label>;
  const base = (url.startsWith('/api/work-file/') ? url + '.xlsx?' : url + '?'), reportHref = typeof report === 'string' ? report + (owners !== 'all' && !report.includes('owners=') ? (report.includes('?') ? '&' : '?') + 'owners=' + encodeURIComponent(owners) : '') : base + new URLSearchParams([...query].filter(([key]) => key !== 'blank').concat([['report', '1']]));
  if (!report && !canEdit && !children) return null;
  return <>
    {download&&<span role="status" className="small">{download}</span>}
    <Dropdown ref={menu} label={busy ? 'Saving the Excel…' : 'Excel ▾'} className={button} panel="work-excel-menu">
        {dates && <div className="work-excel-dates">{box('from', 'From')}{box('to', 'To')}<small>Leave both empty for all dates.</small></div>}
        {picked > 0 && <p className="work-excel-note">Downloads hold the {picked} selected lot{picked === 1 ? '' : 's'}.</p>}
        {report && <a className="work-excel-item" onClick={downloadFile} aria-disabled={disabled} href={disabled?undefined:reportHref} download><strong>Download Report</strong><small>To read or print</small></a>}
        {canEdit && <><a className="work-excel-item" onClick={downloadFile} aria-disabled={disabled} href={disabled?undefined:base + query} download><strong>Download Editable Workbook</strong><small>Fill the yellow cells offline</small></a>
          {/* The same dates and filters with one row for each order. It goes back through the same File Back. */}
          {kind === 'closing' && <a className="work-excel-item" onClick={downloadFile} href={'/api/work-file/orderlines.xlsx?' + query} download><strong>Download by Order</strong><small>One row for each order, also of clubbed lots</small></a>}
          {dates && <label className="work-excel-check"><input type="checkbox" checked={range.blank} onChange={event => setRange({ ...range, blank: event.target.checked })}/>Only rows that are not filled in</label>}
          <button type="button" className="work-excel-item" disabled={busy} onClick={() => picker.current?.click()}><strong>File Back</strong><small>Checks and saves the same file. Blank cells change nothing, nothing is saved twice.</small></button></>}
        {children && <details className="work-excel-more"><summary>{more}</summary>{children}</details>}
    </Dropdown>
    <input ref={picker} type="file" multiple={split} accept=".xlsx,.xlsm" hidden aria-label="Workbook to file back" onChange={send}/>
    {result && <section className="work-result rounded-lg border border-border p-3 text-sm" style={{ flexBasis: '100%' }} aria-label="Result of the Excel">
      <div className="row wrap gap8 flex flex-wrap items-center gap-2" role={result.ok ? 'status' : 'alert'}>{counts ? counts.map(([name, value]) => <span key={name}><strong>{value}</strong> {name}</span>) : <span>{result.error}</span>}{counts && result.error && !result.ok && <span>{result.error}</span>}
        <button type="button" className={button} onClick={() => setResult(null)}>Close</button></div>
      {!!result.details?.length&&<RowResults rows={result.details}/>}
      {result.errors?.length > 0 && <div className="tablewrap max-h-64 overflow-auto" style={{ maxHeight: 280, overflow: 'auto' }}><table className="t small w-full text-left text-xs"><thead><tr>{['Row', 'Record', 'Column', 'Value', 'Why it was not saved', 'What to do'].map(head => <th key={head} scope="col">{head}</th>)}</tr></thead>
        <tbody>{result.errors.map((error, n) => <tr key={n}><td>{error.row}</td><td>{error.lot}</td><td>{error.column}</td><td>{choice(error) || error.value}</td><td>{error.reason}{error.now && <> NathColor: <strong>{said(error.now)}</strong></>}</td><td>{error.correction}</td></tr>)}</tbody></table></div>}
      {result.kept?.length > 0 && <details><summary>{result.kept.length} {result.kept.length === 1 ? 'lot differs' : 'lots differ'} from this Excel. NathColor keeps its value.</summary><div className="tablewrap overflow-auto" style={{ maxHeight: 280, overflow: 'auto' }}><table className="t small w-full text-left text-xs"><thead><tr>{['Row', 'Lot', 'NathColor', 'Excel'].map(head => <th key={head} scope="col">{head}</th>)}</tr></thead>
        <tbody>{result.kept.map(row => <tr key={row.key}><td>{row.row}</td><td>{row.lot}</td><td>{said(row.now)}</td><td>{choice(row)}</td></tr>)}</tbody></table></div></details>}
      {chosen.size > 0 && <button type="button" className={button} disabled={busy} onClick={() => run(sent.current, [...chosen])}>Use the Excel for {chosen.size} {chosen.size === 1 ? 'lot' : 'lots'}</button>}
      {result.notes?.length > 0 && <details><summary>{result.noteCount ?? result.notes.length} {(result.noteCount ?? result.notes.length) === 1 ? 'note' : 'notes'}</summary><ul>{result.notes.map((note, n) => <li key={n}>{note}</li>)}</ul></details>}
    </section>}
  </>;
}
