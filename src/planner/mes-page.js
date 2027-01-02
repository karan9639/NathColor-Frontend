import { BatchTable, Machines, Events } from './mes-tables.jsx';
import { watchSettled } from '../services/live-connection.js';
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
 const [data,setData]=useState(null),[day,setDay]=useState(linkedDay),[error,setError]=useState(''),[busy,setBusy]=useState(false),[note,setNote]=useState(''),[tab,setTab]=useState(receiptsOnly?'Greige receipts':'Batch times'),[search,setSearch]=useState(linkedRef),[receipt,setReceipt]=useState(freshReceipt),[ref,setRef]=useState(''),[start,setStart]=useState(''),[end,setEnd]=useState(''),[reason,setReason]=useState('');
 useEffect(()=>{
   setDay(linkedDay);setSearch(linkedRef);setRef('');
   changeFilters({kind:'',search:'',scope:'issued'});
 },[linkedDay,linkedRef]);
 const has=role=>user.role===role||user.plannerRoles?.includes(role);
 const plan=has('planner'),store=plan||has('greige'),dye=plan||has('dyehouse'),view=user.globalView||plan||has('director');
 const [cleanTime,setCleanTime]=useState(''),[cleanEvidence,setCleanEvidence]=useState('');

 const [receiptRequest,setReceiptRequest]=useState('');
 const [filters,setFilters]=useState({scope:'issued',search:'',kind:'',eventsPage:1});
 const changeFilters=changes=>setFilters(old=>({...old,eventsPage:1,...changes}));
 const events=tab==='MES events';
 const query=new URLSearchParams({day,...(events?filters:{events:0})}).toString();
 const loadedQuery=useRef('');
 const loadSequence=useRef(0), saving=useRef(false);
 const refresh=useCallback(async()=>{
   const sequence=++loadSequence.current;
   setError('');
   const result=await request('?'+query);
   if(sequence!==loadSequence.current)return;
   if(!result.ok){setError(result.error);return;}
   const resolved=new URLSearchParams(query);
   if(result.day && (!day || day.includes('-'))){
     resolved.set('day',result.day);
     setDay(String(result.day));
   }
   loadedQuery.current=resolved.toString();
   setData({...result,query:loadedQuery.current});
   setReceipt(previous=>({...previous,date:previous.date||iso(result.today)}));
 },[query,day]);
 useEffect(()=>{
   loadSequence.current++;
   if(loadedQuery.current===query)return;
   const timer=setTimeout(refresh,events&&filters.search?220:0);
   return()=>clearTimeout(timer);
 },[refresh]);
 useEffect(()=>watchSettled(()=>{if(!saving.current)void refresh();},
   change=>['machine','closing','issue','stage','plan','import','sync','reconnected'].includes(change.what)),[refresh]);
 const save=async(path,body,after)=>{
   if(saving.current)return;
   saving.current=true;
   setBusy(true);setError('');setNote('');
   try {
     const result=await request(path,body);
     if(!result.ok){if(path==='/jet'||path==='/batch')await refresh();setError(result.error);return;}
     setNote(result.message||(result.unchanged?'Already saved.':'Saved.'));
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
 const expectedBatch=useRef({});
 const choose=v=>{if(saving.current)return;setRef(v);const l=data?.lots.find(x=>x.ref===v);expectedBatch.current={start:l?.batch?.start||'',end:l?.batch?.end||'',reason:l?.batch?.reason||''};setStart(l?.batch?.start||'');setEnd(l?.batch?.end||'');setReason(l?.batch?.reason||'');setCleanTime('');setCleanEvidence('');};
 const card=(title,...children)=>el('section',{className:'card pad col gap12',style:{marginBottom:16}},el('h2',null,title),...children);
 const fields=(...children)=>el('div',{style:{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%, 190px),1fr))',gap:12}},...children);
 const tabs=receiptsOnly?['Greige receipts']:['Batch times','Machines',...(view?['MES events']:[])];
 if(!data)return el('div',{className:'card pad row wrap gap8'},error?el('span',{role:'alert'},error):el('span',{role:'status'},'Loading MES…'),error&&btn('Try again',refresh,false,'outline'));
 const changingDay=!!day && String(data.day)!==day && data.query!==query;
 const selectDay=v=>{
   if(saving.current)return;
   originalDay.current=null;pendingLot.current=null;choose('');setSearch('');setDay(v);setNote('');
   changeFilters({kind:'',scope:'issued'});
 };
 const enableTrace=async()=>{if(await confirm({title:'Turn on the greige trace check?',yes:'Turn on',text:'Every new lot will need a greige receipt before it can be marked as made. Lots already made are not changed.'}))save('/settings',{enabled:true});};
 const removeReceipt=async row=>{if(await confirm({title:'Take this receipt out?',yes:'Take out',danger:true,text:[row.fabric,row.kg+' KG',displayDate(row.date)].filter(Boolean).join(' · ')+'. Its history is kept.'}))save('/receipt/void',{id:row.id});};
 return el('div',{className:'col gap12'},error&&el('p',{role:'alert',className:'clean-alert'},error),(note||busy)&&el('p',{role:'status',className:'small mes-feedback'},note||'Saving…'),
 el('div',{className:'row wrap gap12',style:{alignItems:'end'}},
   tab!=='Machines'&&!(events&&filters.scope==='unlinked')&&select('Issued date',String(day||data.day||''),selectDay,data.days.length?data.days.map(d=>[String(d),iso(d)]):[['','No issued days']]),
   tab==='Batch times'&&!changingDay&&el(WorkExcel,{key:data.day,kind:'jet',dates:true,from:iso(data.day)||'',report:true,canEdit:dye,upload:sendWorkbook,onSaved:refresh}),
   receiptsOnly&&!data.enabled&&plan&&el('details',{className:'grow'},el('summary',null,'Greige trace check is off'),
     el('div',{className:'row wrap gap8 mt8'},el('span',{className:'small'},'Record the greige receipts and check the lots already made before you turn it on.'),btn('Turn on',enableTrace,busy,'outline')))),
 tabs.length>1&&el('div',{className:'tabs-row',role:'group','aria-label':'Batch times and machines'},...tabs.map(x=>el('button',{type:'button',key:x,'aria-pressed':x===tab,className:'tab-btn'+(x===tab?' on':''),disabled:busy,onClick:()=>{setNote('');setTab(x);}},x))),
 changingDay&&el('p',{role:'status'},'Loading issued lots…'),
 !changingDay&&tab==='Batch times'&&dye&&selected&&card('Batch start / end',fields(select('Issued lot',ref,choose,options),input('Batch start',start,setStart,'datetime-local'),input('Batch end',end,setEnd,'datetime-local'),input('Exception / correction reason',reason,setReason)),actions(btn(busy?'Saving batch times…':(selected.batch?.start?'Update batch times':'Save batch times'),()=>save('/batch',{day:data.day,ref,start,end,reason,expectedBatch:expectedBatch.current},()=>{expectedBatch.current={start,end,reason:reason.trim()||expectedBatch.current.reason};}),busy||!ref))),
 !changingDay&&tab==='Batch times'&&dye&&selected?.batch?.end&&card('Machine cleaning',
   selected.batch.cleaned_at ? el('p',null,`Completed ${formatDate(selected.batch.cleaned_at,true)} · ${selected.batch.cleaning_evidence}`) :
     fields(input('Cleaning completed at',cleanTime,setCleanTime,'datetime-local'),input('Cleaning record reference',cleanEvidence,setCleanEvidence)),
   !selected.batch.cleaned_at&&actions(btn('Record cleaning',()=>save('/cleaning',{day:data.day,ref,time:cleanTime,evidence:cleanEvidence}),busy||!cleanTime||!cleanEvidence.trim()))),
 !changingDay&&tab==='Batch times'&&card('Batch times',
   el('p',{className:'small muted'},data.day?'Lots issued '+displayDate(iso(data.day))+'. Actual start, end and dyeing dates may differ.':'No issued lots for this date.'),
   el(BatchTable,{data,search,editSearch,showMatch,choose,selected:ref,dye,busy})),
 tab==='Greige receipts'&&card('Greige in-house',store&&fields(select('Type',receipt.type,v=>rf('type',v),TYPES),...Object.entries(receiptFields).map(([k,title])=>input(title,receipt[k],v=>rf(k,v),k==='date'?'date':['kg','rolls','widthMm','gsm'].includes(k)?'number':'text',k==='date'&&receipt.type==='RECEIVED'?todayISO():undefined)),select('Source',receipt.source,v=>rf('source',v),SOURCES)),store&&actions(btn(busy?'Saving receipt…':'Save receipt',saveReceipt,busy)),table(['Date','Type','Fabric','KG','Allocated KG',''],data.receipts.map(r=>[r.id,r.date,nameOf(TYPES,r.type),r.fabric,r.kg,r.used,r.void?'Taken out':r.used>0?'In use':!store?'':el('button',{type:'button',className:'btn outline sm',disabled:busy,onClick:()=>removeReceipt(r)},'Take out')]))),
 tab==='Machines'&&card('Machine status',el(Machines,{data,dye,busy,save})),
 events&&card('MES events',el(Events,{data,params:filters,change:changeFilters,loading:data.query!==query,failed:!!error}))
 );
}
