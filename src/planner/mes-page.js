import { ProductionResults } from "./production-results.jsx";
import { watchChanges } from '../services/live-connection.js';
import { newRequestId } from '../utils/request-id.js';
import { plannerRequest } from "../services/http/http-errors.js";
import { WorkExcel, sendWorkbook } from './work-excel.jsx';
import {createElement as h,useEffect,useState,useCallback,useRef} from 'react';
import { formatDate, todayISO, nowLocalDateTime } from '../utils/format.js';
const el=(t,p,...c)=>h(t,p,...c);
const label=(name,child)=>el('label',{className:'col gap8 small'},name,child);
const input=(name,v,set,type='text',max=type==='datetime-local' ? nowLocalDateTime() : undefined)=>
 label(name,el('input',{className:'input',type,max,value:v,onChange:e=>set(e.target.value)}));
const shownOption=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)?formatDate(value):value;
const select=(name,v,set,options)=>label(name,el('select',{className:'input',value:v,onChange:e=>set(e.target.value)},...options.map(([k,s])=>el('option',{key:k,value:k},shownOption(s)))));
const btn=(name,click,disabled=false,kind='primary')=>el('button',{type:'button',className:'btn '+kind,disabled,onClick:click},name);
// Buttons keep their own width inside a form or a card.
const actions=(...buttons)=>el('div',{className:'row wrap gap8'},...buttons);
const TYPES=[['RECEIVED','Received'],['EXPECTED','Expected']], SOURCES=[['OWN KNITTING','Own knitting'],['SUPPLIER','Supplier']];
const nameOf=(options,value)=>options.find(([key])=>key===value)?.[1]||value;
const iso=d=>d?new Date(Date.UTC(1899,11,30)+d*86400000).toISOString().slice(0,10):'';
const displayDate=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}(?:T.*)?$/.test(value)?formatDate(value,value.includes('T')):value;
function request(path,data){
 return plannerRequest('/api/mes'+path,data===undefined?{}:{method:'POST',
   headers:{'x-jki':'1','content-type':'application/json'},body:JSON.stringify(data)});
}
const freshReceipt={type:'RECEIVED',date:'',fabric:'',kg:'',rolls:'',source:'OWN KNITTING',supplier:'',greigeLot:'',orderIds:'',remarks:'',movementRef:'',widthMm:'',gsm:''};
const receiptFields = {date:'In-house / expected date',fabric:'Fabric / Article',kg:'KG',rolls:'Rolls',greigeLot:'Greige lot no.',supplier:'Supplier / challan',orderIds:'Order IDs',remarks:'Remarks',movementRef:'Movement document',widthMm:'Actual width (mm)',gsm:'Actual GSM'};
function table(head,rows,empty='Nothing recorded yet.'){
 if(!rows.length)return el('p',{className:'small muted'},empty);
 const numeric=name=>/KG$/.test(name)?'n':undefined;
 return el('div',{className:'tablewrap stack-table'},el('table',{className:'t'},
   el('thead',null,el('tr',null,...head.map((name,j)=>el('th',{key:j,scope:'col',className:numeric(name)},name||el('span',{className:'sr-only'},'Action'))))),
   el('tbody',null,...rows.map(([key,...cells])=>el('tr',{key},...cells.map((cell,j)=>el('td',{key:j,className:j?numeric(head[j]):'stack-title','data-label':j&&head[j]?head[j]:undefined},displayDate(cell))))))));
}
// Two screens of the same records: the greige receipts of Preparation, and the batch times and machines of Dyeing.
// Lot making is recorded on its own screen and the work in progress is on the Live board, so neither is repeated here.
export function MesPage({user,route,confirm}){
 const receiptsOnly=route?.page==='receipts';
 const linkedDay=route?.q.get('day')||'',linkedRef=route?.q.get('ref')||'';
 const [data,setData]=useState(null),[day,setDay]=useState(linkedDay),[error,setError]=useState(''),[busy,setBusy]=useState(false),[note,setNote]=useState(''),[tab,setTab]=useState(receiptsOnly?'Greige receipts':'Batch times'),[search,setSearch]=useState(linkedRef),[receipt,setReceipt]=useState(freshReceipt),[ref,setRef]=useState(''),[start,setStart]=useState(''),[end,setEnd]=useState(''),[reason,setReason]=useState(''),[mc,setMc]=useState(''),[jetTime,setJetTime]=useState(''),[jetReason,setJetReason]=useState('');
 useEffect(()=>{setDay(linkedDay);setSearch(linkedRef);},[linkedDay,linkedRef]);
 const has=role=>user.role===role||user.plannerRoles?.includes(role);
 const plan=has('planner'),store=plan||has('greige'),dye=plan||has('dyehouse'),view=user.globalView||plan||has('director');
 const [cleanTime,setCleanTime]=useState(''),[cleanEvidence,setCleanEvidence]=useState('');
 const [available,setAvailable]=useState([]);
 const [receiptRequest,setReceiptRequest]=useState('');
 const [eventsPage,setEventsPage]=useState(1);
 const loadSequence=useRef(0), saving=useRef(false);
 const refresh=useCallback(async()=>{
   const sequence=++loadSequence.current;
   setError('');
   const result=await request('?'+new URLSearchParams({day,eventsPage}));
   if(sequence!==loadSequence.current)return;
   if(!result.ok){setError(result.error);return;}
   setData(result);
   setReceipt(previous=>({...previous,date:previous.date||iso(result.today)}));
 },[day,eventsPage]);
 useEffect(()=>{refresh();return()=>{loadSequence.current++;};},[refresh]);
 useEffect(()=>watchChanges(change=>{
   if(!saving.current && ['machine','closing','sync','reconnected'].includes(change.what)) void refresh();
 }),[refresh]);
 const save=async(path,body,after)=>{
   if(saving.current)return;
   saving.current=true;
   setBusy(true);setError('');setNote('');
   try {
     const result=await request(path,body);
     if(!result.ok){setError(result.error);return;}
     setNote(result.message||'Saved.');
     after?.();
     await refresh();
   }finally{saving.current=false;setBusy(false);}
 };
 const rf=(k,v)=>{
   setReceipt(old=>({...old,[k]:v}));
   setReceiptRequest('');
 };
 const saveReceipt=()=>{
   const requestId=receiptRequest||newRequestId();
   setReceiptRequest(requestId);
   save('/receipt',{...receipt,requestId},()=>{
     setReceipt({...freshReceipt,date:iso(data.today)});
     setReceiptRequest('');
   });
 };
 const originalDay=useRef(null), pendingLot=useRef(null);
 function showMatch(hit) {
   if (saving.current) return;
   originalDay.current ??= day || String(data.day);
   if (data.day===hit.day) choose(hit.ref);
   else {pendingLot.current=hit;choose('');setDay(String(hit.day));}
 }
 useEffect(()=>{
   const target=pendingLot.current;
   if (target && data?.day===target.day) {pendingLot.current=null;choose(target.ref);}
 },[data]);
 function editSearch(value) {
   setSearch(value);
   if (!value.trim() && originalDay.current) {
     pendingLot.current=null;choose('');setDay(originalDay.current);originalDay.current=null;
   }
 }
 const options=[['','Select issued lot'],...(data?.lots||[]).map(l=>[l.ref,l.ref+' · '+l.fabric+' · '+l.colour])];
 const selected=data?.lots.find(x=>x.ref===ref);
 const choose=v=>{if(saving.current)return;setRef(v);const l=data?.lots.find(x=>x.ref===v);setStart(l?.batch?.start||'');setEnd(l?.batch?.end||'');setReason(l?.batch?.reason||'');setCleanTime('');setCleanEvidence('');};
 const card=(title,...children)=>el('section',{className:'card pad col gap12',style:{marginBottom:16}},el('h2',null,title),...children);
 const fields=(...children)=>el('div',{style:{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%, 190px),1fr))',gap:12}},...children);
 const tabs=receiptsOnly?['Greige receipts']:['Batch times','Machines',...(view?['MES events']:[])];
 if(!data)return el('div',{className:'card pad row wrap gap8'},error?el('span',{role:'alert'},error):el('span',{role:'status'},'Loading MES…'),error&&btn('Try again',refresh,false,'outline'));
 const lots=data.lots;
 const enableTrace=async()=>{if(await confirm({title:'Turn on the greige trace check?',yes:'Turn on',text:'Every new lot will need a greige receipt before it can be marked as made. Lots already made are not changed.'}))save('/settings',{enabled:true});};
 const removeReceipt=async row=>{if(await confirm({title:'Take this receipt out?',yes:'Take out',danger:true,text:[row.fabric,row.kg+' KG',displayDate(row.date)].filter(Boolean).join(' · ')+'. Its history is kept.'}))save('/receipt/void',{id:row.id});};
 return el('div',{className:'col gap12'},error&&el('p',{role:'alert',className:'clean-alert'},error),(note||busy)&&el('p',{role:'status',className:'small'},busy?'Saving…':note),
 el('div',{className:'row wrap gap12',style:{alignItems:'end'}},
   select('Issued day',String(day||data.day||''),v=>{if(saving.current)return;loadSequence.current++;setDay(v);choose('');},data.days.length?data.days.map(d=>[String(d),iso(d)]):[['','No issued days']]),
   btn('Refresh',refresh,busy,'outline'),
   !receiptsOnly&&el(WorkExcel,{kind:'jet',dates:true,from:iso(data.day)||'',report:true,canEdit:dye,upload:sendWorkbook,onSaved:refresh}),
   receiptsOnly&&!data.enabled&&plan&&el('details',{className:'grow'},el('summary',null,'Greige trace check is off'),
     el('div',{className:'row wrap gap8 mt8'},el('span',{className:'small'},'Record the greige receipts and check the lots already made before you turn it on.'),btn('Turn on',enableTrace,busy,'outline')))),
 tabs.length>1&&el('div',{className:'tabs-row',role:'group','aria-label':'Batch times and machines'},...tabs.map(x=>el('button',{type:'button',key:x,'aria-pressed':x===tab,className:'tab-btn'+(x===tab?' on':''),onClick:()=>setTab(x)},x))),
 tab==='Batch times'&&dye&&ref&&card('Batch start / end',fields(select('Issued lot',ref,choose,options),input('Batch start',start,setStart,'datetime-local'),input('Batch end',end,setEnd,'datetime-local'),input('Exception / correction reason',reason,setReason)),actions(btn(busy?'Saving batch times…':'Save batch times',()=>save('/batch',{day:data.day,ref,start,end,reason}),busy||!ref))),
 tab==='Batch times'&&dye&&selected?.batch?.end&&card('Machine cleaning',
   selected.batch.cleaned_at ? el('p',null,`Completed ${formatDate(selected.batch.cleaned_at,true)} · ${selected.batch.cleaning_evidence}`) :
     fields(input('Cleaning completed at',cleanTime,setCleanTime,'datetime-local'),input('Cleaning record reference',cleanEvidence,setCleanEvidence)),
   !selected.batch.cleaned_at&&actions(btn('Record cleaning',()=>save('/cleaning',{day:data.day,ref,time:cleanTime,evidence:cleanEvidence}),busy||!cleanTime||!cleanEvidence.trim()))),
 tab==='Batch times'&&card('Batch times',input('Find a lot on any date',search,editSearch),search.trim()?el(ProductionResults,{query:search,scope:'mes',onSelect:showMatch,renderLot:()=>null}):
   table(['Lot','Machine','Fabric and colour','KG','Start','End','Stage',...(dye?['']:[])],lots.map(l=>[l.ref,l.ref,l.mc,l.fabric+' · '+l.colour,l.kg,displayDate(l.batch?.start)||'—',displayDate(l.batch?.end)||'—',el('span',null,l.stage,l.late&&el('span',{className:'badge warn',style:{marginLeft:6}},'Late')),
     ...(dye?[el('button',{type:'button',className:'btn outline sm','aria-label':'Record times of '+l.ref,onClick:event=>{choose(l.ref);event.currentTarget.closest('.planner-content')?.scrollIntoView({block:'start'});}},ref===l.ref?'Selected':'Times')]:[])]),'No lot is issued for this day.')),
 tab==='Greige receipts'&&card('Greige in-house',store&&fields(select('Type',receipt.type,v=>rf('type',v),TYPES),...Object.entries(receiptFields).map(([k,title])=>input(title,receipt[k],v=>rf(k,v),k==='date'?'date':['kg','rolls','widthMm','gsm'].includes(k)?'number':'text',k==='date'&&receipt.type==='RECEIVED'?todayISO():undefined)),select('Source',receipt.source,v=>rf('source',v),SOURCES)),store&&actions(btn(busy?'Saving receipt…':'Save receipt',saveReceipt,busy)),table(['Date','Type','Fabric','KG','Allocated KG',''],data.receipts.map(r=>[r.id,r.date,nameOf(TYPES,r.type),r.fabric,r.kg,r.used,r.void?'Taken out':r.used>0?'In use':!store?'':el('button',{type:'button',className:'btn outline sm',disabled:busy,onClick:()=>removeReceipt(r)},'Take out')]))),
 tab==='Machines'&&card('Machine status',
   dye&&data.machineStatus?.counts?.Unknown>0 && el('details',null,
     el('summary',null,'Record available machines'),
     el('p',null,'Select only machines you checked on the floor.'),
     fields(...data.machineStatus.machines.filter(m=>m.state==='Unknown').map(m=>
       el('label',{key:m.name,className:'row gap8'},el('input',{type:'checkbox',checked:available.includes(m.name),disabled:busy,
         onChange:e=>setAvailable(e.target.checked?[...available,m.name]:available.filter(x=>x!==m.name))}),m.name))),
     actions(btn('Record selected as available',()=>save('/jet',{action:'initialize',machines:available},()=>setAvailable([])),busy||!available.length))),

   dye&&fields(select('Machine',mc,setMc,[['','Select machine'],...data.machines.map(m=>[m,m])]),
     input('Time (blank = now)',jetTime,setJetTime,'datetime-local'),input('Reason',jetReason,setJetReason)),
   dye&&actions(
     btn('Jet down',()=>save('/jet',{mc,time:jetTime,reason:jetReason,action:'down'}),busy||!mc),
     btn('Jet up',()=>save('/jet',{mc,time:jetTime,action:'up'}),busy||!mc,'outline'),
     btn('Confirm available',()=>save('/jet',{mc,action:'available'}),busy||!mc,'outline')),
   table(['Machine','Current status','Evidence'],(data.machineStatus?.machines||[]).map(machine=>
     [machine.name,machine.name,machine.state==='Unknown'?'Not recorded':machine.state,machine.reason||machine.availabilityEvidence||'—'])),
   table(['Machine','Down from','Up at','Reason'],data.jets.map(j=>[j.id,j.mc,j.start,j.end||'Still down',j.reason]))),
 tab==='MES events'&&card('MES events',
   data.eventPages>1&&actions(btn('Previous',()=>setEventsPage(data.eventPage-1),data.eventPage<=1,'outline'),
     data.eventPage+' / '+data.eventPages,btn('Next',()=>setEventsPage(data.eventPage+1),data.eventPage>=data.eventPages,'outline')),
   table(['When','Person','Event','Lot','Detail'],data.events.map(e=>[e.id,e.at,e.actor,e.kind,e.ref,e.detail])))
 );
}
