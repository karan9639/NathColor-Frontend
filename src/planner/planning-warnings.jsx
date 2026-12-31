import { useEntryState } from '../hooks/use-entry-state.js';
import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ContextLink } from '../components/ui/workspace-navigation.jsx';
import { importHref, sourceHref, SOURCE_REPORTS } from '../constants/navigation.js';
import { useAuth } from '../hooks/useAuth';
import { plannerHref } from './navigation.js';
import { OrderHold } from '../components/planning/hold-dialog.jsx';
import { plannerHttp, errorMessage } from '../services/http/client';
import { TABS, dayText, decisionOf, exceptionCounts, groupItems, historyItems } from './exception-items.js';

const pageSize = 15;
const control = 'pex-control';
const primary = 'pex-control pex-primary';
const OUTCOMES = {
  reference:[['completed','Lot is dyed','The ERP quantities and recorded production stay unchanged.'],
    ['existing','Lot still to dye','The physical lot is planned as it is, until the ERP lists or closes it.'],
    ['cancelled','Job Card cancelled','Its unproduced quantity is planned again within the order balance.']],
  excel:[['dyed','Lot is dyed','It is not planned again. Close its Job Card in the ERP.'],
    ['outstanding','Lot still to dye','Its open Job Card is planned as a physical lot.']],
};
// A question about a whole order has one answer here; otherwise its record is corrected in the ERP.
const FOLLOW_ERP = [['outstanding','Follow the ERP','The order is planned by the quantities of the Pendency and the Open Job Cards.']];
const ACTION = {additional:'Approve dyeing',split:'Approve split',slip:'Not dyed: return to plan',reference:'Save',excel:'Save'};
const when = at => new Date(at).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'Asia/Kolkata'});
const ordersOf = rows => [...new Set(rows.flatMap(row=>row.holds || String(row.orderId||'').split(',')).map(id=>id.trim()).filter(Boolean))];

// The controls for the selected records: the planner decision of their kind, then what every record allows.
export function Selection({ rows, history, actions, busy, clear }) {
  const kind = rows[0].kind, mode = decisionOf(rows[0]), scheduled = rows[0].scheduled;
  const withdraw = mode==='withdraw';
  const outcomes = mode==='decide' ? kind==='excel' && rows.every(row=>!row.lot) ? FOLLOW_ERP : OUTCOMES[kind]?.filter(([value])=>!scheduled || value!=='existing') : undefined;
  const [chosen,setOutcome] = useState('');
  const [note,setNote] = useState('');
  const [kg,setKg] = useState('');
  const [qty,setQty] = useState('');
  const [holding,setHolding] = useState('');
  const outcome = outcomes?.some(([value])=>value===chosen) ? chosen : outcomes?.[0][0];
  const proof = !!mode && mode!=='reject' && (kind==='reference' || (!withdraw && (kind==='excel' || kind==='slip')));
  const needKg = kind==='reference' && !withdraw && outcome==='existing' && rows.some(row=>row.unit!=='KGS');
  const partial = kind==='additional' && mode==='decide' && rows.length===1;
  const problem = !mode ? '' : kind==='reference' && !withdraw && outcome==='existing' && rows.some(row=>!row.existingOk) ? 'Only a single missing Job Card with no recorded output can be planned as an existing lot.'
    : needKg && rows.length!==1 ? 'Select one lot to enter its KG.'
    : needKg && !(Number(kg)>0) ? 'Enter the lot KG.'
    : kind==='excel' && !withdraw && outcome==='dyed' && rows.some(row=>!row.lot) ? 'A question about the whole order can only follow the ERP.'
    : partial && qty!=='' && !(Number(qty)>0 && Number(qty)<=rows[0].qty) ? `Enter a quantity up to ${rows[0].qty} ${rows[0].unit}.`
    : rows.length>500 ? 'Select up to 500 records for a decision.'
    : proof && note.trim().length<8 ? 'To save a decision, enter the verification document or reason (at least 8 characters).' : '';
  const review = extra => { actions.review({kind,keys:[...new Set(rows.map(row=>row.key))],reference:note.trim(),confirm:true,...extra}); clear(); };
  const mark = action => { actions.mark({action,ids:rows.map(row=>row.id),note:note.trim()}); clear(); };
  const orders = ordersOf(rows), release = kind==='hold';
  const reviewed = rows.every(row=>row.state==='acknowledged' || row.state==='dismissed');
  const button = (label,onClick,{main=false,off=false,title}={}) => <button type="button" className={main?primary:control} title={title} disabled={busy||off} onClick={onClick}>{label}</button>;
  return <div className="pex-decision">
    <div className="pex-row">
      <strong>{rows.length} selected</strong>
      {outcomes && <select className={control} aria-label="Factory outcome" value={outcome} onChange={e=>setOutcome(e.target.value)}>
        {outcomes.map(([value,label])=><option key={value} value={value}>{label}</option>)}</select>}
      {partial && <input className={control+' pex-short'} inputMode="decimal" aria-label="Quantity to dye" value={qty} placeholder={`${rows[0].qty} ${rows[0].unit}`} onChange={e=>setQty(e.target.value)}/>}
      {needKg && <input className={control+' pex-short'} inputMode="decimal" value={kg} placeholder="Lot KG" aria-label="Lot KG" onChange={e=>setKg(e.target.value)}/>}
      {!reviewed && <input className={control+' pex-grow'} value={note} maxLength={300} placeholder={proof?'Verification document or reason':'Note (optional)'} aria-label="Note or verification" onChange={e=>setNote(e.target.value)}/>}
    </div>
    <div className="pex-row">
      {(mode==='decide'||withdraw) && button(busy?'Updating…':withdraw?(rows[0].rejected?'Restore':'Withdraw'):ACTION[kind],
        ()=>review({withdraw,...(outcomes?{outcome,...(needKg?{kg:Number(kg)}:{})}:{}),...(partial&&qty!==''?{qty:Number(qty)}:{})}),{main:true,off:!!problem})}
      {(mode==='reject' || (mode==='decide' && (kind==='additional'||kind==='split'))) && button('Reject',()=>review({reject:true}),{off:rows.length>500})}
      {reviewed && button('Restore',()=>mark('restore'),{main:true})}
      {!history && <>
        {release && button('Release',()=>setHolding('release'),{main:true,off:!orders.length||orders.length>500})}
        {!release && orders.length>0 && rows[0].category!=='info' && button('Hold orders',()=>setHolding('hold'),{off:orders.length>500,title:'Keeps the whole order out of the plan until it is released'})}
        {button('Acknowledge',()=>mark('acknowledge'),{title:'Move to History as seen'})}
        {button('Dismiss until data changes',()=>mark('dismiss'),{title:'Clear from this list. It comes back only when its data changes'})}
      </>}
      {button('Clear selection',clear)}
    </div>
    {holding && <OrderHold ids={orders} action={holding} onClose={()=>setHolding('')} onSaved={()=>{clear();actions.changed();}}/>}
    {outcomes && <p className="pex-note">{outcomes.find(([value])=>value===outcome)[2]}</p>}
    {problem && <p className="pex-note">{problem}</p>}
    {!history && ['approval','error'].includes(rows[0].category) && <p className="pex-note">Acknowledge and Dismiss only clear the list. These lots stay out of the plan until the cause is settled.</p>}
  </div>;
}

function ExceptionList({ name='history', items, history=false, actions, busy }) {
  const groups = useMemo(()=>groupItems(items),[items]);
  const kept = 'exceptions:'+name+':';
  const [wanted,setWanted] = useEntryState(kept+'group','');
  const [search,setSearch] = useEntryState(kept+'search','');
  const [page,setPage] = useEntryState(kept+'page',0);
  const [selected,setSelected] = useEntryState(kept+'picked',[]);
  const group = groups.some(([name])=>name===wanted) ? wanted : groups[0]?.[0];
  const words = search.trim().toUpperCase().split(/\s+/).filter(Boolean);
  const rows = (groups.find(([name])=>name===group)?.[1] || []).filter(row=>{
    const haystack=[row.orderId,row.jobCard,row.lot,row.fabric,row.colour,row.reason].join(' ').toUpperCase();
    return words.every(word=>haystack.includes(word));
  });
  const last = Math.max(0,Math.ceil(rows.length/pageSize)-1), current = Math.min(page,last);
  const visible = rows.slice(current*pageSize,(current+1)*pageSize);
  const allows = row => history ? !!decisionOf(row) || row.state==='acknowledged' || row.state==='dismissed' : true;
  const choosable = actions ? rows.filter(allows) : [];
  const chosen = new Set(selected), picked = choosable.filter(row=>chosen.has(row.id));
  const restart = () => { setPage(0); setSelected([]); };
  const all = picked.length>0 && picked.length===choosable.length;
  const has = key => rows.some(row=>row[key]);
  // What every record of the group has in common is said once above the table.
  const effect = row => row.impact ? `Impact: ${row.impact} Source: ${row.source}.` : '';
  const same = text => !history && rows.length>1 && text(rows[0]) && rows.every(row=>text(row)===text(rows[0])) ? text(rows[0]) : '';
  const sharedAction = same(row=>row.action), sharedEffect = same(effect);
  const columns = [['Order ID','orderId'],['Job Card No.','jobCard'],['Manual Lot No.','lot'],['Fabric','fabric'],['Colour','colour'],['KG','kg']].filter(([,key])=>key==='orderId'||has(key));
  if (!groups.length) return <p className="pex-note">{history?'No reviewed or resolved exceptions yet.':'Nothing to review.'}</p>;
  return <div className="pex-list">
    <div className="pex-row">
      {groups.map(([name,list])=><button key={name} type="button" aria-pressed={name===group} onClick={()=>{setWanted(name);restart();}}
        className="pex-group">{name} ({list.length})</button>)}
      <input type="search" className={control+' pex-search'} placeholder="Search order, lot or fabric" aria-label="Search exceptions" value={search} onChange={e=>{setSearch(e.target.value);restart();}}/>
    </div>
    {(sharedAction || sharedEffect) && <p className="pex-note">{[sharedAction,sharedEffect].filter(Boolean).join(' ')}</p>}
    {picked.length>0 && <Selection key={group} rows={picked} history={history} actions={actions} busy={busy} clear={()=>setSelected([])}/>}
    <div className="pex-table"><table>
      <thead><tr>
        {choosable.length>0 && <th className="pex-check"><input type="checkbox" aria-label={`Select all ${choosable.length} records`} checked={all} ref={node=>{if(node)node.indeterminate=picked.length>0&&!all;}}
          onChange={()=>setSelected(all?[]:choosable.map(row=>row.id))}/></th>}
        {columns.map(([label,key])=><th key={key} className={key==='kg'?'pex-number':undefined}>{label}</th>)}
        <th>{history?'Reason and result':'Reason and action'}</th>
      </tr></thead>
      <tbody>{visible.map(row=><tr key={row.id} >
        {choosable.length>0 && <td className="pex-check">{allows(row) && <input type="checkbox" aria-label={'Select order '+row.orderId+' '+row.lot} checked={chosen.has(row.id)}
          onChange={e=>setSelected(e.target.checked?[...selected,row.id]:selected.filter(key=>key!==row.id))}/>}</td>}
        {columns.map(([label,key])=><td key={key} data-label={label} className={key==='kg'?'pex-number':undefined}>
          {key==='orderId'&&row.orderId?<ContextLink className="pex-link" to={plannerHref('lots')+'?'+new URLSearchParams({q:row.orderId.split(',')[0].trim()})}>{row.orderId}</ContextLink>
            :key==='kg'?(row.kg?Number(row.kg).toLocaleString('en-IN',{maximumFractionDigits:1}):'—'):row[key]||'—'}</td>)}
        <td className="pex-reason" data-label="Reason">{row.changed&&<strong>Data changed since it was reviewed. </strong>}{row.reason}
          {history ? row.at&&<span className="pex-note">{row.state==='resolved'?'No longer reported since':row.state==='acknowledged'?'Acknowledged':'Dismissed'} {when(row.at)}{row.by?' · '+row.by:''}{row.note?' · '+row.note:''}</span>
            : <>{row.action&&!sharedAction&&<span className="pex-note">{row.action}</span>}
              {row.impact&&!sharedEffect&&<span className="pex-note">{effect(row)}</span>}</>}</td>
      </tr>)}
      {!visible.length && <tr><td className="pex-note" colSpan={9}>No matching records.</td></tr>}</tbody>
    </table></div>
    {last>0 && <div className="pex-row">
      <button type="button" className={control} disabled={!current} onClick={()=>setPage(current-1)}>Previous</button>
      <span>{current+1} of {last+1}</span>
      <button type="button" className={control} disabled={current===last} onClick={()=>setPage(current+1)}>Next</button>
    </div>}
  </div>;
}

export const exceptionQuery = {queryKey:['planning-exceptions'],staleTime:5000,queryFn:async({signal})=>(await plannerHttp.get('/nath/exceptions',{signal})).data};
function History({ actions, busy }) {
  const view = useQuery(exceptionQuery);
  const items = useMemo(()=>historyItems(view.data),[view.data]);
  if (view.isError) return <p role="alert" className="pex-note">{errorMessage(view.error)}</p>;
  return view.data ? <ExceptionList items={items} history actions={actions} busy={busy}/> : <p className="pex-note">Loading history…</p>;
}

// Machine Plan passes `actions` and gets the full panel. Other pages show the counts and the way there.
export default function PlanningWarnings({ exceptions, actions, busy }) {
  const { can } = useAuth();
  // Pages get the totals. The records are read when a category is opened.
  const counts = useMemo(()=>{ const all=exceptions?.counts || exceptionCounts(exceptions?.items); return Object.fromEntries(TABS.map(([key,,parts])=>[key,parts.reduce((sum,part)=>sum+(all[part]||0),0)])); },[exceptions]);
  const total = Object.values(counts).reduce((sum,n)=>sum+n,0);
  const query = new URLSearchParams(globalThis.location?.search);
  // Older links ask for the lots that wait for a machine: they are among the errors.
  const asked = query.get('exceptions') || (query.get('review')==='opening' ? 'error' : null);
  const [chosen,setWanted] = useEntryState('exceptions:tab',asked || ''), wanted = ['approval','error'].includes(chosen) ? 'action' : chosen;
  const [open,setOpen] = useEntryState('exceptions:open',!!asked);
  const list = useQuery({...exceptionQuery,enabled:!!actions && open});
  const items = list.data?.items || [];
  const history = wanted==='history';
  if (!total && !(actions && exceptions)) return null;
  const allowed = can({permission:'plan.manage'}) ? actions : null;
  const tab = history ? 'history' : counts[wanted] ? wanted : TABS.find(([key])=>counts[key])?.[0];
  const report = kind => can(SOURCE_REPORTS[kind]) ? importHref(kind) : sourceHref(kind);
  const toggle = key => { setOpen(!(open&&tab===key)); setWanted(key); };
  return <section id="planning-warnings" aria-label="Planning exceptions" className="pex">
    <div className="pex-row">
      <h2>Planning exceptions</h2>
      {TABS.filter(([key])=>counts[key]).map(([key,label])=>{
        const body = <><strong className={'pex-count '+key}>{counts[key]}</strong> {label}</>;
        return actions ? <button key={key} type="button" aria-expanded={open&&tab===key} onClick={()=>toggle(key)} className="pex-tab">{body}</button>
          : <ContextLink key={key} className="pex-tab" to={plannerHref('machine')+'?exceptions='+key+'#planning-warnings'}>{body}</ContextLink>;
      })}
      {!total && <span className="pex-note">Nothing to review.</span>}
      {actions && <button type="button" aria-expanded={open&&history} onClick={()=>toggle('history')} className="pex-tab">History</button>}
      {counts.action>0 && <span className="pex-note">Other lots can be issued.</span>}
    </div>
    {actions && open && tab && <>
      {history ? <History actions={allowed} busy={busy}/> : list.isError ? <p role="alert" className="pex-note">{errorMessage(list.error)} <button type="button" className={control} onClick={()=>list.refetch()}>Try again</button></p>
        : !list.data ? <p role="status" className="pex-note">Loading…</p> : <ExceptionList key={tab} name={tab} items={items.filter(item=>TABS.find(([key])=>key===tab)[2].includes(item.category))} actions={allowed} busy={busy}/>}
      {tab==='action' && <div className="pex-row pex-links">
        <ContextLink to={report('job-cards-opening')}>Open Job Cards</ContextLink>
        <ContextLink to={report('pendency')}>Order Pendency</ContextLink>
        <ContextLink to={report('job-cards-closing')}>Closed Job Cards</ContextLink>
      </div>}
    </>}
  </section>;
}
