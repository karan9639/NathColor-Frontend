import { ProductionResults } from "./production-results.jsx";
import { watchChanges } from '../services/live-connection.js';
import { newRequestId } from '../utils/request-id.js';
import { plannerRequest } from "../services/http/http-errors.js";
import {createElement as h,useEffect,useState,useCallback,useRef} from 'react';
import { rollNumbers } from './mes-roll-handoffs.jsx';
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
function linkJobCard(body){
 return plannerRequest('/api/stages/greige/link',{method:'POST',
   headers:{'x-jki':'1','content-type':'application/json'},body:JSON.stringify(body)});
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
export function MesPage({user,route,confirm}){
 const linkedDay=route?.q.get('day')||'',linkedRef=route?.q.get('ref')||'';
 const [data,setData]=useState(null),[day,setDay]=useState(linkedDay),[error,setError]=useState(''),[busy,setBusy]=useState(false),[note,setNote]=useState(''),[tab,setTab]=useState('WIP'),[search,setSearch]=useState(linkedRef),[receipt,setReceipt]=useState(freshReceipt),[ref,setRef]=useState(''),[manual,setManual]=useState(''),[selectedJobCards,setSelectedJobCards]=useState([]),[greigeDate,setGreigeDate]=useState(''),[status,setStatus]=useState('MADE'),[start,setStart]=useState(''),[end,setEnd]=useState(''),[reason,setReason]=useState(''),[mc,setMc]=useState(''),[jetTime,setJetTime]=useState(''),[jetReason,setJetReason]=useState('');
 useEffect(()=>{setDay(linkedDay);setSearch(linkedRef);setTab('WIP');},[linkedDay,linkedRef]);
 const has=role=>user.role===role||user.plannerRoles?.includes(role);
 const plan=has('planner'),store=plan||has('greige'),dye=plan||has('dyehouse'),view=user.globalView||plan||has('director');
 const [cleanTime,setCleanTime]=useState(''),[cleanEvidence,setCleanEvidence]=useState('');
 const [available,setAvailable]=useState([]);
 const [correcting,setCorrecting]=useState(false);
 const [scannedRolls,setScannedRolls]=useState(''),[receiptRequest,setReceiptRequest]=useState('');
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
 const choose=v=>{if(saving.current)return;setCorrecting(false);setRef(v);const l=data?.lots.find(x=>x.ref===v);setManual(l?.manualLot||'');setSelectedJobCards(l?.selectedJobCards||[]);setGreigeDate(l?.trace?.date||l?.greigeDateEvidence?.date||'');setStatus(l?.greige==='SHORT'?'SHORT':'MADE');setStart(l?.batch?.start||'');setEnd(l?.batch?.end||'');setReason(l?.batch?.reason||'');setCleanTime('');setCleanEvidence('');setScannedRolls('');};
 const selectJobCard=async id=>{
   const option=selected?.manualLotOptions?.find(x=>x.id===id);
   if(!option||saving.current)return;
   setError('');
   saving.current=true;setBusy(true);
   try {
     const result=await linkJobCard({day:data.day,ref,manualLot:option.lot,jobCards:option.jobCards});
     if(!result.ok){setError(result.error);return;}
     setManual(option.lot);setSelectedJobCards(option.jobCards);
     setNote('Job Card linked.');
     await refresh();
   } finally {saving.current=false;setBusy(false);}
 };
 const card=(title,...children)=>el('section',{className:'card pad col gap12',style:{marginBottom:16}},el('h2',null,title),...children);
 const fields=(...children)=>el('div',{style:{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%, 190px),1fr))',gap:12}},...children);
 const matchedOption=selected?.manualLotOptions?.find(option=>option.lot===manual&&option.jobCards.join(',')===selectedJobCards.join(','));
 const lotEditing=selected&&!selected.lotMakingLocked&&(selected.greige!=='MADE'||correcting);
 const lotEditor=lotEditing ? el('div',{className:'col gap8'},
   fields(select('Status',status,setStatus,[['MADE','Made'],['SHORT','Greige short']]),
     (!matchedOption||correcting)&&selected.manualLotOptions?.length>0&&
       select('Matching Job Card',matchedOption?.id||'',selectJobCard,
         [['','Choose Job Card / lot'],...selected.manualLotOptions.map(option=>[option.id,option.lot+' · '+option.jobCards.join(', ')])]),
     input('Lot No.',manual,value=>{setManual(value);setSelectedJobCards([]);}),
     (selected.verifyExistingMaterial||selected.greigeTraceMissing||correcting)&&input(selected.greigeTraceMissing?'Greige In-house Date':'Greige In-house Date (optional)',greigeDate,setGreigeDate,'date',todayISO()),
     !greigeDate&&selected.jobCardDates?.length>0&&el('p',{className:'small muted'},'Job Card date (reference): ',selected.jobCardDates.map(card=>card.jobCard+' · '+formatDate(card.date)).join(', ')),
     status==='MADE'&&selected.stockRolls?.length>0&&input('Reserved roll numbers (comma-separated)',scannedRolls,setScannedRolls)),
   el('div',{className:'row wrap gap8'},
     btn(busy?'Saving lot…':correcting?'Save correction':'Save lot making',()=>save('/lot',{
       day:data.day,ref,status,manualLot:manual,date:status==='MADE'?greigeDate:'',
       rollNos:rollNumbers(scannedRolls),jobCards:selectedJobCards,expectedGreige:selected.greige,
     },()=>setCorrecting(false)),busy),
     correcting&&el('button',{type:'button',className:'btn outline',disabled:busy,onClick:()=>choose(ref)},'Cancel'))
 ) : selected&&el('div',{className:'col gap8'},
   el('p',null,selected.greige==='MADE'?'Made':selected.greige==='SHORT'?'Greige short':'Pending',
     ' · Lot No. ',selected.manualLot||'Unassigned',' · Greige In-house Date ',formatDate(selected.trace?.date)||'Not recorded'),
   !selected.lotMakingLocked&&actions(btn('Correct lot',()=>setCorrecting(true),busy,'outline')));

 const tabs=['WIP',...(store?['Greige receipts','Lot making']:[]),...(dye?['Batch times','Jets']:[]),...(view?['MES events']:[])];
 if(!data)return el('div',{className:'card pad row wrap gap8'},error?el('span',{role:'alert'},error):el('span',{role:'status'},'Loading MES…'),error&&btn('Try again',refresh,false,'outline'));
 const lots=data.lots;
 const open=(lotRef,next)=>{choose(lotRef);setTab(next);};
 const enableTrace=async()=>{if(await confirm({title:'Turn on the greige trace check?',yes:'Turn on',text:'Every new lot will need a greige receipt before it can be marked as made. Lots already made are not changed.'}))save('/settings',{enabled:true});};
 const removeReceipt=async row=>{if(await confirm({title:'Take this receipt out?',yes:'Take out',danger:true,text:[row.fabric,row.kg+' KG',displayDate(row.date)].filter(Boolean).join(' · ')+'. Its history is kept.'}))save('/receipt/void',{id:row.id});};
 return el('div',{className:'col gap12'},error&&el('p',{role:'alert',className:'clean-alert'},error),(note||busy)&&el('p',{role:'status',className:'small'},busy?'Saving…':note),
 el('div',{className:'row wrap gap12',style:{alignItems:'end'}},
   select('Issued day',String(day||data.day||''),v=>{if(saving.current)return;loadSequence.current++;setDay(v);choose('');},data.days.length?data.days.map(d=>[String(d),iso(d)]):[['','No issued days']]),
   btn('Refresh',refresh,busy,'outline'),
   !data.enabled&&plan&&el('details',{className:'grow'},el('summary',null,'Greige trace check is off'),
     el('div',{className:'row wrap gap8 mt8'},el('span',{className:'small'},'Record the greige receipts and check the lots already made before you turn it on.'),btn('Turn on',enableTrace,busy,'outline')))),
 el('div',{className:'tabs-row',role:'group','aria-label':'MES records'},...tabs.map(x=>el('button',{type:'button',key:x,'aria-pressed':x===tab,className:'tab-btn'+(x===tab?' on':''),onClick:()=>setTab(x)},x==='WIP'?'Work in progress':x))),
 tab==='WIP'&&card('Work in progress',input('Search lot, fabric, colour, machine or manual lot',search,editSearch),search.trim()?el(ProductionResults,{query:search,scope:'mes',onSelect:showMatch,renderLot:hit=>hit.day===data.day&&ref===hit.ref?actions(store&&btn('Lot making',()=>setTab('Lot making'),false,'outline'),dye&&btn('Batch times',()=>setTab('Batch times'),false,'outline')):null}):
   table(['Lot','Machine','Fabric and colour','KG','Greige in-house','Stage',...(store||dye?['']:[])],lots.map(l=>[l.ref,l.ref,l.mc,l.fabric+' · '+l.colour,l.kg,l.trace?.date||'Not recorded',el('span',null,l.stage,l.late&&el('span',{className:'badge warn',style:{marginLeft:6}},'Late')),
     ...(store||dye?[el('div',{className:'row gap4'},store&&el('button',{type:'button',className:'btn outline sm','aria-label':'Lot making '+l.ref,onClick:()=>open(l.ref,'Lot making')},'Lot making'),dye&&el('button',{type:'button',className:'btn outline sm','aria-label':'Batch times '+l.ref,onClick:()=>open(l.ref,'Batch times')},'Times'))]:[])]),'No lot is issued for this day.')),
 tab==='Greige receipts'&&card('Greige in-house',fields(select('Type',receipt.type,v=>rf('type',v),TYPES),...Object.entries(receiptFields).map(([k,title])=>input(title,receipt[k],v=>rf(k,v),k==='date'?'date':['kg','rolls','widthMm','gsm'].includes(k)?'number':'text',k==='date'&&receipt.type==='RECEIVED'?todayISO():undefined)),select('Source',receipt.source,v=>rf('source',v),SOURCES)),actions(btn(busy?'Saving receipt…':'Save receipt',saveReceipt,busy)),table(['Date','Type','Fabric','KG','Allocated KG',''],data.receipts.map(r=>[r.id,r.date,nameOf(TYPES,r.type),r.fabric,r.kg,r.used,r.void?'Taken out':r.used>0?'In use':el('button',{type:'button',className:'btn outline sm',disabled:busy,onClick:()=>removeReceipt(r)},'Take out')]))),
 tab==='Lot making'&&card('Lot making',fields(select('Issued lot',ref,choose,options)),lotEditor),
 tab==='Batch times'&&card('Batch start / end',fields(select('Issued lot',ref,choose,options),input('Batch start',start,setStart,'datetime-local'),input('Batch end',end,setEnd,'datetime-local'),input('Exception / correction reason',reason,setReason)),actions(btn(busy?'Saving batch times…':'Save batch times',()=>save('/batch',{day:data.day,ref,start,end,reason}),busy||!ref))),
 tab==='Batch times'&&selected?.batch?.end&&card('Machine cleaning',
   selected.batch.cleaned_at ? el('p',null,`Completed ${formatDate(selected.batch.cleaned_at,true)} · ${selected.batch.cleaning_evidence}`) :
     fields(input('Cleaning completed at',cleanTime,setCleanTime,'datetime-local'),input('Cleaning record reference',cleanEvidence,setCleanEvidence)),
   !selected.batch.cleaned_at&&actions(btn('Record cleaning',()=>save('/cleaning',{day:data.day,ref,time:cleanTime,evidence:cleanEvidence}),busy||!cleanTime||!cleanEvidence.trim()))),
 tab==='Jets'&&card('Machine status',
   data.machineStatus?.counts?.Unknown>0 && el('details',null,
     el('summary',null,'Record available machines'),
     el('p',null,'Select only machines you checked on the floor.'),
     fields(...data.machineStatus.machines.filter(m=>m.state==='Unknown').map(m=>
       el('label',{key:m.name,className:'row gap8'},el('input',{type:'checkbox',checked:available.includes(m.name),disabled:busy,
         onChange:e=>setAvailable(e.target.checked?[...available,m.name]:available.filter(x=>x!==m.name))}),m.name))),
     actions(btn('Record selected as available',()=>save('/jet',{action:'initialize',machines:available},()=>setAvailable([])),busy||!available.length))),

   fields(select('Machine',mc,setMc,[['','Select machine'],...data.machines.map(m=>[m,m])]),
     input('Time (blank = now)',jetTime,setJetTime,'datetime-local'),input('Reason',jetReason,setJetReason)),
   actions(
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
