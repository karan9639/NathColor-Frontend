// Jobwork: the customer's own fabric that is dyed here. One toolbar and one list; the workbook goes out and comes back through the
// Excel menu. Lots are clubbed only within one party, never with ERP orders (engine/jobwork.js).
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { Dropdown } from '@/components/ui/dropdown';
import { useAuth } from '@/hooks/useAuth';
import { allows } from '@/constants/access';
import { useEntryState } from '@/hooks/use-entry-state';
import { Help } from './help.jsx';
import { JobworkMaterial } from './jobwork-material.jsx';
import { sortRows } from './sort-by.jsx';

const VIEWS = { open: line => !line.closed, wait: line => !line.closed && line.waiting, planned: line => !line.closed && !!line.plan?.start, closed: line => line.closed, all: () => true };
const NAMES = { open: 'Open', wait: 'Waiting for greige', planned: 'Planned', closed: 'Closed', all: 'All lines' };
const PAGE = 100;
const statusOf = line => line.plan?.status || (line.closed ? 'Closed' : 'Not in the plan yet');

// ui: the shared parts of the planner screens (views.js).
export default function JobworkPage({ user, focus, ui }) {
  const { useRead, request, notify, HoldLines, Shade, Failed, Loading, number, day, time } = ui, account = useAuth().user;
  const { data, reload, error } = useRead('/api/jobwork'), canEdit = user.role === 'planner', mayHold = canEdit && allows(account, 'planner:create');
  const mayMaterial = (user.plannerRoles || [user.role]).some(role => ['planner', 'director', 'dyehouse', 'greige'].includes(role));
  const [term, setTerm] = useEntryState('jobwork:term', focus), [view, setView] = useEntryState('jobwork:view', focus ? 'all' : 'open'), [party, setParty] = useEntryState('jobwork:party', '');
  const [sort, setSort] = useEntryState('jobwork:sort', null), [page, setPage] = useState(0);
  const [picked, setPicked] = useEntryState('jobwork:picked', new Set()), [note, setNote] = useState(''), [busy, setBusy] = useState(false), [hold, setHold] = useState(''), [material, setMaterial] = useState(null);
  useEffect(() => { if (focus) { setTerm(focus); setView('all'); setParty(''); } }, [focus]);
  useEffect(() => setPage(0), [term, view, party, sort]);
  if (!data) return error ? <Failed message={error} retry={reload}/> : <Loading/>;
  const words = term.trim().toUpperCase().split(/\s+/).filter(Boolean), parties = [...new Set(data.items.map(line => line.party).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  const found = data.items.filter(line => { const text = [line.id, line.challan, line.party, line.fabric, line.colour, line.lot, line.plan?.ref].join(' ').toUpperCase(); return (!party || line.party === party) && words.every(word => text.includes(word)); });
  const columns = [['Jobwork ID', line => line.id], ['Party', line => line.party], ['Fabric and colour', line => line.fabric + ' ' + line.colour], ['Quantity', line => line.kg || line.qty], ['Greige received', line => line.received || 0], ['Plan', line => line.plan?.start || statusOf(line)], ['Lot', line => line.plan?.ref || ''], ['Swatch and remarks', line => [line.swatch, line.remarks].filter(Boolean).join(' ')]];
  const listed = found.filter(VIEWS[view] || VIEWS.open), rows = sort ? sortRows(listed, { h: columns[sort.n][0], sort: columns[sort.n][1], r: columns[sort.n][1] }, sort.down) : listed;
  const shown = rows.slice(page * PAGE, (page + 1) * PAGE), pages = Math.ceil(rows.length / PAGE);
  const chosen = data.items.filter(line => picked.has(line.id)), open = chosen.filter(line => !line.closed), manual = chosen.filter(line => line.closedBy);
  const pick = (lines, on) => setPicked(old => { const next = new Set(old); for (const line of lines) if (on) next.add(line.id); else next.delete(line.id); return next; });
  async function change(close) {
    if (close && !note.trim()) return notify('Record why the Jobwork lines are closed.', 'err', 7000);
    setBusy(true);
    const result = await request(close ? '/api/jobwork/close' : '/api/jobwork/reopen', { ids: (close ? open : manual).map(line => line.id), note: note.trim() });
    setBusy(false);
    if (!result.ok) return notify(result.error || 'Could not save.', 'err', 9000);
    setPicked(new Set()); setNote('');
    notify(`${result.changed || 0} Jobwork line${result.changed === 1 ? '' : 's'} ${close ? 'closed. They leave future plans' : 'reopened'}.`, 'ok');
    reload();
  }
  const turn = n => setSort(old => old?.n !== n ? { n, down: false } : old.down ? null : { n, down: true });
  return <div className="col gap12">
    {hold && <HoldLines ids={open.map(line => line.id)} action={hold} onClose={() => setHold('')} onDone={() => { setPicked(new Set()); reload(); }}/>}
    {material && <JobworkMaterial key={material.id} item={material} request={request} onClose={() => setMaterial(null)} onSaved={reload}/>}
    <section className="card" aria-label="Jobwork lines">
      <div className="jw-bar">
        <input className="input jw-search" type="search" aria-label="Search Jobwork" placeholder="ID, challan, party, fabric, colour or lot" value={term} onChange={event => setTerm(event.target.value)}/>
        <select className="input" aria-label="Status" value={view} onChange={event => setView(event.target.value)}>{Object.entries(NAMES).map(([key, name]) => <option key={key} value={key}>{name} ({found.filter(VIEWS[key]).length})</option>)}</select>
        {parties.length > 1 && <select className="input" aria-label="Party" value={party} onChange={event => setParty(event.target.value)}><option value="">All parties</option>{parties.map(name => <option key={name}>{name}</option>)}</select>}
        {(allows(account, 'jobwork:download') || canEdit) && <Dropdown closeOnPick label="Excel ▾" className="btn outline" panel="work-excel-menu">
          <a className="work-excel-item" href="/api/export/jobwork.xlsx" download><strong>Download Editable Workbook</strong><small>All lines, with room for new ones</small></a>
          {canEdit && <Link className="work-excel-item" to="/imports/jobwork"><strong>File Back</strong><small>Check the changes, then save them</small></Link>}</Dropdown>}
        <Help label="How Jobwork works"><ul>
          <li>New lines: add rows to the workbook and leave the Jobwork ID blank. The ID is assigned, and the KG is calculated when the conversion is verified.</li>
          <li>Changes: keep the ID. A blank cell keeps the saved value.</li>
          <li><b>Greige Received Date</b> lets the planner schedule a line. Record the measured receipt under Material before it is issued.</li>
          <li><b>Closed</b> takes a line out of future plans. Issued lots and history stay.</li>
          <li>Lots are clubbed within one party only, never with ERP orders.</li></ul></Help>
      </div>
      <p className="jw-file">{data.file ? <>{data.file.name} · {time(data.file.imported_at)} · {data.file.by} · {data.items.length} lines</> : 'No Jobwork list imported yet.'}</p>
      {canEdit && picked.size > 0 && <div className="selbar" role="region" aria-label="Selected Jobwork lines"><span>{picked.size} selected</span>
        {mayHold && open.some(line => !line.plan?.hold) && <button type="button" className="btn small" disabled={busy} onClick={() => setHold('hold')}>Hold</button>}
        {mayHold && open.some(line => line.plan?.hold) && <button type="button" className="btn small" disabled={busy} onClick={() => setHold('release')}>Release hold</button>}
        {open.length > 0 && <><input className="input" style={{ minWidth: 200 }} aria-label="Why the Jobwork lines are closed" placeholder="Why closed (required)" value={note} disabled={busy} onChange={event => setNote(event.target.value)}/>
          <button type="button" className="btn small danger" disabled={busy} onClick={() => change(true)}>{busy ? 'Saving…' : `Close ${open.length} ${open.length === 1 ? 'line' : 'lines'}`}</button></>}
        {manual.length > 0 && <button type="button" className="btn small" disabled={busy} onClick={() => change(false)}>Reopen {manual.length}</button>}
        <button type="button" className="btn small ghost" disabled={busy} onClick={() => setPicked(new Set())}>Clear</button></div>}
      {!rows.length ? <p className="pad muted" role="status">{data.items.length ? 'No Jobwork line matches.' : 'Download the workbook, fill in the lines and file it back.'}</p> : <div className="tablewrap stack-table jw-table"><table className="t">
        <thead><tr>{canEdit && <th className="cb"><input type="checkbox" aria-label="Select the Jobwork lines shown" checked={shown.every(line => picked.has(line.id))} onChange={event => pick(shown, event.target.checked)}/></th>}
          {columns.map(([name], n) => <th key={name} className={name === 'Quantity' ? 'n' : ''} aria-sort={sort?.n === n ? (sort.down ? 'descending' : 'ascending') : undefined}><button type="button" className="th-sort" onClick={() => turn(n)}>{name}{sort?.n === n && (sort.down ? ' ↓' : ' ↑')}</button></th>)}
          {mayMaterial && <th><span className="sr-only">Material</span></th>}</tr></thead>
        <tbody>{shown.map(line => <tr key={line.id}>
          {canEdit && <td className="cb"><input type="checkbox" aria-label={'Select Jobwork ' + line.id} checked={picked.has(line.id)} onChange={event => pick([line], event.target.checked)}/></td>}
          <td className="stack-title"><span className="num bold nowrap">{line.id}</span><div className="jw-sub"><span className="nowrap">Challan {line.challan || 'N/A'}</span>{line.chDate ? <> · <span className="nowrap">{day(line.chDate, 'dd-mmm')}</span></> : ''}</div></td>
          <td data-label="Party" className="wrap">{line.party}</td>
          <td data-label="Fabric" className="wrap"><div>{line.fabric}{line.gsm ? ` (${line.gsm} GSM)` : ''}<div className="row gap4 small">{line.plan?.shade && <Shade name={line.plan.shade}/>}{line.colour}</div></div></td>
          <td data-label="Quantity" className="n"><div>{number(line.qty, 4)} <span className="muted small">{line.uom}</span>{line.uom !== 'KGS' && <div className="jw-sub">{line.kg > 0 ? number(line.kg, 4) + ' KG' : 'KG unverified'}</div>}{line.plan?.pendQty > 0 && <div className="jw-sub">{number(line.plan.pendQty, 4)} {line.uom} to dye</div>}</div></td>
          <td data-label="Greige"><div>{line.received ? (line.received > 1 ? day(line.received, 'dd-mmm') : 'Yes') : <span className="badge warn">Not yet</span>}<div className="jw-sub">Needed {day(line.reqBy, 'dd-mmm') || 'N/A'}{line.deliveryStatus && ' · ' + line.deliveryStatus}</div></div></td>
          <td data-label="Plan"><div><span className={'badge' + (/hold|below|missing|short/i.test(statusOf(line)) ? ' warn' : line.plan?.start ? ' good' : '')}>{statusOf(line)}</span>{line.plan?.start > 0 && <div className="small nowrap">Dye {day(line.plan.start, 'ddd dd-mmm')}</div>}{(line.plan?.delay || line.plan?.waitDetail) && <details className="small"><summary>Why delayed</summary>{line.plan.delay || line.plan.waitDetail}</details>}</div></td>
          <td data-label="Lot" className="ids">{line.plan?.ref || 'N/A'}</td>
          <td data-label="Remarks" className="wrap small">{[line.swatch, line.remarks].filter(Boolean).join(' · ') || 'N/A'}</td>
          {mayMaterial && <td><button type="button" className="btn outline small" aria-haspopup="dialog" aria-label={'Material for ' + line.id} onClick={() => setMaterial(line)}>Material</button></td>}
        </tr>)}</tbody></table></div>}
      {pages > 1 && <div className="row gap8 pad"><span className="grow small muted">{page * PAGE + 1}–{Math.min(rows.length, (page + 1) * PAGE)} of {rows.length}</span><button type="button" className="btn outline small" disabled={!page} onClick={() => setPage(page - 1)}>Previous</button><button type="button" className="btn outline small" disabled={page >= pages - 1} onClick={() => setPage(page + 1)}>Next</button></div>}
    </section>
  </div>;
}
