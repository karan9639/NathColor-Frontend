// Machine Plan is the planner's one workspace: the day's figures, its filters, and what a planner does with an empty batch.
// Dialogs open over the page (light DOM); the toolbar uses the planner's own styles.
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Dialog } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Field, Input, Select } from '@/components/ui/field';
import { ContextLink } from '@/components/ui/workspace-navigation';
import { MACHINE_PANELS, plannerHref } from './navigation.js';
import { MoreMenu } from './menu.jsx';
import { MoveLot, Reasons } from './lot-slots.jsx';
import LotTags from './lot-tags.jsx';
import { LOT_CLOSING } from '@/constants/closing-status';
import FillResult from './fill-result.jsx';
import { WorkExcel } from './work-excel.jsx';
import UndoIssue from './undo-issue.jsx';

const whole = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }), one = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 1 });
const kg = value => value == null ? '—' : one.format(value) + ' KG', percent = value => value == null ? '—' : Math.round(value * 100) + '%';
export const PLAN_FILTERS = [['', 'All', 'scheduled'], ['ready', 'Ready', 'ready'], ['approved', 'Approved', 'approved'], ['action', 'Action required', 'action'], ['short', 'Stock short', 'short'], ['unmapped', 'Not in stock report', 'unmapped'], ['empty', 'Empty', 'empty'], ['held', 'Held', 'held']];
const BY_STOCK = { short: 'short', unmapped: 'unlisted' };
export const ISSUED_FILTERS = [['', 'All', 'scheduled'], ...LOT_CLOSING.map(({ key, word }) => [key, word, key]), ['blank', 'Blank', 'blank']];

// Does one batch belong to the chosen status and search? Text matches any part of an order, lot, card, customer, fabric, colour or machine.
export function batchMatches(cell, machine, { show = '', q = '' }) {
  if (BY_STOCK[show]) { if (cell.state !== 'action' || cell.stock !== BY_STOCK[show]) return false; }
  else if (show && (cell.state === 'issued' ? cell.closing : cell.state) !== show) return false;
  const words = q.trim().toUpperCase().split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  if (cell.kind !== 'lot') return false;
  const text = [cell.ref, ...(cell.oids || []), cell.ids, cell.openLots, ...(cell.jobCards || []), cell.cust, cell.brand, cell.fabric, cell.colour, machine].filter(Boolean).join(' ').toUpperCase();
  return words.every(word => text.includes(word));
}

function useRequest(url, request) {
  const [data, setData] = useState(null), [attempt, setAttempt] = useState(0);
  useEffect(() => { let live = true; request(url).then(result => { if (live) setData(result); }); return () => { live = false; }; }, [url, request, attempt]);
  return [data, () => setAttempt(n => n + 1)];
}


// Proposes ready lots for the batches of a later date that are empty or whose lot still waits for material. The planner ticks what
// to accept; all of it is saved as one change of the plan.
// On an issued date (`issued`) the accepted lots are issued at once, beside the lots it already has.
function FillDay({ day, issued, request, date, refresh, onClose }) {
  const [data] = useRequest('/api/plan/slots?fill=1&day=' + day, request), [off, setOff] = useState([]), [busy, setBusy] = useState(false), [result, setResult] = useState(null);
  const slots = data?.slots || [], found = slots.filter(slot => slot.lot), picked = found.filter(slot => !off.includes(slot.lot.key));
  const run = async () => {
    setBusy(true);
    const lots = picked.map(slot => ({ key: slot.lot.key, mc: slot.mc, batch: slot.batch }));
    const saved = await request(...(issued ? ['/api/issue/add', { day, planId: data.planId, lots }] : ['/api/plan/slots', { action: 'fill', day, planId: data.planId, lots }]));
    setBusy(false); setResult(!saved.ok ? { done: 0, failed: [saved.error] } : issued ? { done: saved.lots, kg: saved.kg, failed: [] } : saved); await refresh();
  };
  return <Dialog open className="max-w-3xl" title={issued ? 'Add lots to this issue' : 'Auto Fill Batches'} description={date(day, 'dddd dd-mmm-yyyy')} closeDisabled={busy} dismissOnOutside={false} onOpenChange={next => !next && !busy && onClose()}
    footer={<><Button variant="outline" disabled={busy} onClick={onClose}>Close</Button>{!result && picked.length > 0 && <Button loading={busy} onClick={run}>{busy ? 'Updating the plan…' : `${issued ? 'Issue' : 'Fill'} ${picked.length} ${issued ? picked.length === 1 ? 'lot' : 'lots' : picked.length === 1 ? 'batch' : 'batches'}`}</Button>}</>}>
    <div className="space-y-3 text-sm">{result ? <><p role="status">{result.done} {result.done === 1 ? 'batch' : 'batches'} {issued ? 'issued' : 'filled'}{result.kg ? ` with ${kg(result.kg)}` : ''}.</p>{result.failed.length > 0 && <ul role="alert" className="text-danger">{result.failed.map(text => <li key={text}>{text}</li>)}</ul>}</>
      : !data ? <p role="status">Comparing every ready lot with the open batches…</p> : !data.ok ? <p role="alert" className="text-danger">{data.error}</p>
      : !slots.length ? <p>Every batch of this date has a lot that can be issued.</p> : <>
        <p role="status">{slots.length} {slots.length === 1 ? 'batch is' : 'batches are'} empty or {slots.length === 1 ? 'waits' : 'wait'} for material. {found.length} can take a ready lot{found.length > 0 && ` (${kg(found.reduce((sum, slot) => sum + slot.lot.kg, 0))})`}. A lot that gives up its batch stays in the plan. Nothing is issued.</p>
        <ul className="max-h-96 divide-y divide-border overflow-auto rounded-lg border border-border">{slots.map(slot => <li key={slot.mc + slot.batch} className="px-3 py-2">{slot.lot ? <label className="flex items-start gap-2.5"><input type="checkbox" className="mt-1" disabled={busy} checked={!off.includes(slot.lot.key)} onChange={event => setOff(event.target.checked ? off.filter(key => key !== slot.lot.key) : [...off, slot.lot.key])}/>
          <span className="min-w-0 flex-1"><strong className="font-medium">{slot.mc} batch {slot.batch}</strong> · {slot.lot.colour} {slot.lot.fabric} · {kg(slot.lot.kg)}<span className="block text-xs text-muted-foreground">{[slot.lot.ids, slot.lot.date ? 'from ' + date(slot.lot.date, 'dd-mmm') : 'no machine yet', slot.now && `replaces ${slot.now.ids} ${slot.now.colour}, ${kg(slot.now.kg)}`].filter(Boolean).join(' · ')}</span><LotTags labels={slot.lot.labels}/></span><span>{percent(slot.lot.load)}</span></label>
          : <><strong className="font-medium">{slot.mc} batch {slot.batch}</strong> · {slot.now ? `${slot.now.colour} ${slot.now.fabric} waits for material. ` : ''}No ready lot fits.{slot.waiting > 0 && ` ${slot.waiting} fit but wait for material.`}<Reasons left={slot.left}/></>}</li>)}</ul></>}</div>
  </Dialog>;
}

// What has to come from U-3 for the date, one row per fabric. A status here is a follow-up note: stock counts when U-2 reports it.
function Arrangement({ day, request, upload, date, onClose }) {
  const [scope, setScope] = useState('day'), [search, setSearch] = useState(''), [saving, setSaving] = useState(new Set());
  const query = new URLSearchParams({ ...(scope === 'day' ? { day } : {}), ...(search.trim() ? { q: search.trim() } : {}) }).toString();
  const [data, reload] = useRequest('/api/plan/arrangement?' + query, request), excelButton = 'inline-flex h-9 items-center rounded-lg border border-border px-3 text-sm font-medium hover:bg-muted';
  const pending=useRef(new Set());
  const save = async (row, change) => {
    if(pending.current.has(row.key)) return;
    pending.current.add(row.key);setSaving(new Set(pending.current));
    try {
      const result=await request('/api/plan/arrangement',{fabric:row.fabric,status:row.status,note:row.note,revision:row.revision,...change});
      if(!result.ok) toast.error(result.error);
      else toast.success(result.unchanged?'Already saved.':change.undo?'Previous arrangement restored.':'Arrangement updated.');
    }catch{toast.error('Could not verify the arrangement. Check the refreshed figures.');}
    finally{pending.current.delete(row.key);setSaving(new Set(pending.current));reload();}
  };
  return <Dialog open className="max-w-6xl" title="U‑3 material arrangement" description={data?.ok ? `U‑2 stock of ${data.report?.report_date || 'no report'} · U‑3 stock of ${data.u3Date || 'no report'}, for information only` : ''} onOpenChange={next => !next && onClose()}
    footer={<><Button variant="outline" onClick={onClose}>Close</Button></>}>
    <div className="space-y-3 text-sm">
      {data?.ok && <WorkExcel kind="u3" filters={query} report={'/api/export/u3-arrangement.xlsx?' + query} canEdit={!!(data.canEdit && upload)} upload={upload} onSaved={reload} button={excelButton}/>}
      <div className="grid gap-2 sm:grid-cols-[auto_1fr]"><Select aria-label="Dates" value={scope} onChange={event => setScope(event.target.value)}><option value="day">{date(day, 'ddd dd-mmm')}</option><option value="all">Whole plan</option></Select>
        <Input type="search" aria-label="Search fabric, order or lot" placeholder="Fabric, order or lot" value={search} onChange={event => setSearch(event.target.value)}/></div>
      {!data ? <p role="status">Loading the material list…</p> : !data.ok ? <p role="alert" className="text-danger">{data.error}</p> : !data.rows.length ? <p>Nothing has to be arranged{search ? ' for this search' : ''}.</p> : <>
        <p role="status"><strong>{kg(data.total.arrange)}</strong> to arrange for {data.rows.length} fabrics. U‑3 reports enough for {data.total.u3Covered}.</p>
        <div className="overflow-x-auto"><table className="w-full min-w-[64rem] text-left text-xs"><thead className="border-b border-border text-muted-foreground"><tr>{['Fabric', 'Required', 'U‑2 stock', 'Reserved', 'Net available', 'Shortage', 'U‑3 available', 'Arranged KG', 'Needed by', 'Lots', 'Status'].map((name, n) => <th key={name} scope="col" className={'px-2 py-2 font-medium' + (n > 0 && n < 8 ? ' text-right' : '')}>{name}</th>)}</tr></thead>
          <tbody className="divide-y divide-border tabular-nums">{data.rows.map(row => <tr key={row.key} className="align-top"><th scope="row" className="px-2 py-2 text-left text-sm font-medium">{row.fabric}<span className="block text-xs font-normal text-muted-foreground">{[row.gsm && row.gsm + ' GSM', row.mapped].filter(Boolean).join(' · ')}</span></th>
            <td className="px-2 py-2 text-right">{one.format(row.required)}</td><td className="px-2 py-2 text-right">{row.reported == null ? '—' : one.format(row.reported)}</td><td className="px-2 py-2 text-right">{row.reserved == null ? '—' : one.format(row.reserved)}</td><td className="px-2 py-2 text-right">{one.format(row.available)}</td><td className="px-2 py-2 text-right font-semibold">{one.format(row.arrange)}</td>
            <td className={'px-2 py-2 text-right ' + (row.covered ? 'text-success' : '')}>{row.u3 == null ? '—' : one.format(row.u3)}</td>
            <td className="px-2 py-2 text-right">{data.canEdit ? <Input key={row.arrangedKg} type="number" min="0" step="any" className="h-8 w-24 text-right text-xs" aria-label={'Arranged KG of ' + row.fabric} disabled={saving.has(row.key)} defaultValue={row.arrangedKg || ''} onBlur={event => { if(!event.target.value){event.target.value=row.arrangedKg||"";return;} if(Number(event.target.value)!==row.arrangedKg)save(row,{kg:event.target.value, ...(row.status === data.states[0] && Number(event.target.value) > 0 ? { status: data.states[1] } : {}) });}}/> : one.format(row.arrangedKg)}{row.arrangedKg > 0 && row.toArrange > 0 && <span className="block text-muted-foreground">{one.format(row.toArrange)} left</span>}</td><td className="px-2 py-2">{row.first ? date(row.first, 'dd-mmm') : 'No date'}</td>
            <td className="px-2 py-2" title={row.lots.map(lot => lot.ref).join(', ')}>{row.lots.length}</td>
            <td className="px-2 py-2">{data.canEdit ? <Select aria-label={'Arrangement status of ' + row.fabric} className="h-8 min-w-36 text-xs" disabled={saving.has(row.key)} value={row.status} onChange={event => save(row, { status: event.target.value })}>{data.states.map(state => <option key={state}>{state}</option>)}</Select> : row.status}{saving.has(row.key)?<span role="status"> Saving…</span>:data.canEdit&&row.canUndo&&<Button size="sm" variant="ghost" onClick={()=>save(row,{undo:true})}>Undo</Button>}</td></tr>)}</tbody></table></div></>}
    </div>
  </Dialog>;
}

// The head of Machine Plan. `controls` = date navigation; `filter` = {show, q}
export function MachineToolbar({ day, summary, issueDay, draftOnly, canEdit, canApprove = true, canRelease, request, date, refresh, filter, setFilter, controls, more = [], openLot, notes, reports, panel, openPanel, upload, canAdd, planReport }) {
  const [open, setOpen] = useState(''), [busy, setBusy] = useState(''), [fill, setFill] = useState(null), [error, setError] = useState(''), running = useRef(false);
  const issued = summary?.issuedDay, filters = issued ? ISSUED_FILTERS : PLAN_FILTERS, editable = canEdit && canApprove && !issued && !draftOnly, [text, setText] = useState(filter.q);
  useEffect(() => { setText(filter.q); }, [filter.q]);
  useEffect(() => { if (text === filter.q) return undefined; const timer = setTimeout(() => setFilter({ q: text }), 200); return () => clearTimeout(timer); }, [text]);
  useEffect(() => { setFill(null); setError(''); }, [day]);
  async function refreshPlan() {
    if (running.current) return;
    running.current = true; setBusy('plan'); setError('');
    const result = await request('/api/nath/pendency/generate', {});
    running.current = false; setBusy('');
    if (!result.ok) setError(result.error); else toast.success(result.productionReason || 'The plan was refreshed from the current reports.');
    await refresh();
  }
  async function autoFill() {
    if (day !== issueDay) { setOpen('fill'); return; }
    if (running.current) return;
    running.current = true; setBusy('fill'); setError('');
    const result = await request('/api/issue/replan', {});
    running.current = false; setBusy('');
    if (!result.ok) setError(result.error); else setFill(result.fill);
    await refresh();
  }
  const facts = summary && [['Planned', kg(summary.kg)], !issued && ['Can be issued', kg(summary.readyKg)], ['Batches used', `${summary.scheduled} of ${summary.available}`], ['Machine load', percent(summary.load)]].filter(Boolean), dates = [...(reports || []), summary?.u2Date && ['U‑2 stock', summary.u2Date]].filter(Boolean);
  // The other views and the tools of the plan. The open view can be closed from the same place or from its own bar.
  const items = [...(openPanel ? MACHINE_PANELS.filter(([key]) => key !== 'issue' || !canRelease).map(([key, label]) => [label, () => openPanel(panel === key ? '' : key)]) : []),
    openPanel && ['Reports and reconciliation', null, <ContextLink className="work-excel-item" to={plannerHref('status')}>Reports and reconciliation</ContextLink>], ...more];
  return <>
    <section className="card plan-head noprint" aria-label="Plan of the day">
      <div className="plan-head-row">{controls}<span className={'badge ' + (issued ? 'good' : day === issueDay ? 'info' : '')}>{issued ? 'Issued' : draftOnly ? 'Draft' : day === issueDay ? 'Next to issue' : 'Planned'}</span><span className="grow"/>
        <div className="row wrap gap8">
          {editable && <button type="button" className="btn outline small" disabled={!!busy} onClick={refreshPlan}>{busy === 'plan' ? 'Refreshing…' : 'Refresh Plan'}</button>}
          {editable && <button type="button" className="btn outline small" disabled={!!busy} onClick={autoFill}>{busy === 'fill' ? 'Filling batches…' : 'Auto Fill Batches'}</button>}
          {issued && canEdit && canApprove && canAdd && summary.empty > 0 && <button type="button" className="btn outline small" aria-haspopup="dialog" onClick={() => setOpen('fill')}>Add lots</button>}
          {issued && canEdit && canApprove && <button type="button" className="btn outline small" aria-haspopup="dialog" onClick={() => setOpen('undo')}>Undo Issue</button>}
          {issued && <ContextLink className="btn outline small" to={plannerHref('closings/' + day)}>Closing</ContextLink>}
          {!issued && <button type="button" className="btn outline small" aria-haspopup="dialog" onClick={() => setOpen('u3')}>U‑3 material</button>}
          {!draftOnly && !issued && (!panel || panel === 'calendar') && <WorkExcel kind="machineplan" dates from={new Date((day - 25569) * 864e5).toISOString().slice(0, 10)} report button="btn outline small" canEdit={canEdit && !!upload} upload={upload} onSaved={refresh}>{planReport && <div><a href="/api/export/plan.xlsx" download>Complete plan, all sheets</a></div>}</WorkExcel>}
          <MoreMenu items={items}/>
          {canRelease && <button type="button" className="btn primary small" aria-expanded={panel === 'issue'} onClick={() => openPanel(panel === 'issue' ? '' : 'issue')}>Review &amp; Issue</button>}
        </div></div>
      {summary && <div className="plan-head-row"><div className="row wrap gap4" role="group" aria-label="Show batches">{filters.map(([key, label, count]) => (key === '' || summary[count] > 0 || ['ready', 'action', 'empty', 'done', 'blank'].includes(key)) &&
        <button key={key} type="button" className={'chip-btn plan-chip' + (filter.show === key ? ' on' : '')} data-state={key || 'all'} aria-pressed={filter.show === key} onClick={() => setFilter({ show: filter.show === key ? '' : key })}>{label} <b>{key === '' ? summary.available : summary[count]}</b></button>)}</div>
        <input className="input plan-search" type="search" aria-label="Find a batch on this date" placeholder="Find order, lot, customer, fabric" value={text} onChange={event => setText(event.target.value)}/></div>}
      {facts && <div className="plan-line"><dl className="plan-facts">{facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
        <details className="plan-more"><summary>Reports, shades and machines</summary><dl className="plan-facts">{dates.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}{notes}</dl></details></div>}
      {error && <p role="alert" className="clean-alert">{error}</p>}
    </section>
    {fill && <FillResult fill={fill} request={request} date={value => date(value, 'ddd dd-mmm')} openLot={openLot} onClose={() => setFill(null)}/>}
    {open === 'undo' && <UndoIssue day={day} request={request} date={date} refresh={refresh} onClose={() => setOpen('')}/>}
    {open === 'fill' && <FillDay day={day} issued={issued} request={request} date={date} refresh={refresh} onClose={() => setOpen('')}/>}
    {open === 'u3' && <Arrangement day={day} request={request} upload={upload} date={date} onClose={() => setOpen('')}/>}
  </>;
}

// Finds an order or lot anywhere in the plan and gives it a slot, without leaving Machine Plan.
export function FindLot({ request, date, refresh, canEdit, openLot, term, open }) {
  const [data, setData] = useState(null), [moving, setMoving] = useState(null);
  useEffect(() => { let live = true; setData(null); const timer = setTimeout(() => request('/api/plan/lots?view=list&limit=20&q=' + encodeURIComponent(term)).then(result => { if (live) setData(result); }), 250); return () => { live = false; clearTimeout(timer); }; }, [term, request]);
  if (!data?.ok || !data.rows.length) return data && <p className="card pad small noprint" role="status">No lot of the plan matches “{term}”. <ContextLink to={plannerHref('orders') + '?q=' + encodeURIComponent(term)}>Search the requirements</ContextLink></p>;
  return <details className="card pad mb12 noprint" open={open}><summary>{data.total} {data.total === 1 ? 'lot' : 'lots'} in the whole plan match “{term}”</summary>
    <ul className="plan-found">{data.rows.map(lot => <li key={lot.k}><span className="grow"><b>{lot.day ? `${date(lot.date, 'ddd dd-mmm')} · ${lot.mc} batch ${lot.batch}` : 'No machine yet'}</b> · {lot.ids} · {lot.colour} {lot.fabric} · {kg(lot.kg)}<LotTags planner labels={lot.labels}/></span>
      {lot.ref && lot.day > 0 && <button type="button" className="btn ghost small" onClick={() => openLot(lot)}>Open</button>}
      {canEdit && lot.slotKey && !['held'].includes(lot.stock?.state) && <button type="button" className="btn outline small" aria-haspopup="dialog" onClick={() => setMoving(lot)}>{lot.day ? 'Move' : 'Assign'}</button>}</li>)}</ul>
    {data.total > data.rows.length && <p className="small muted">Showing {data.rows.length}. <ContextLink to={plannerHref('lots') + '?q=' + encodeURIComponent(term)}>See all {whole.format(data.total)}</ContextLink></p>}
    {moving && <MoveLot lot={moving} request={request} date={date} refresh={refresh} onClose={() => setMoving(null)}/>}
  </details>;
}
