import { newRequestId } from '../utils/request-id.js';
import { createElement as h, useEffect, useRef, useState } from 'react';

const field = (label, value, onChange, options = {}) => h('label', {className:'col gap4 small',key:label},
  label,h('input',{className:'input',value:value ?? '',onChange:event=>onChange(event.target.value),...options}));
const button = (label, onClick, disabled = false) => h('button',{type:'button',className:'btn outline',onClick,disabled},label);
const layout = {display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,150px),1fr))',gap:12};
const number = value => value === '' ? '' : Number(value);

export function BackerRequirementEvidence({request,refresh}) {
  const path='/api/nath/backer-requirement';
  const [oid,setOrder]=useState(''),[state,setState]=useState(null),[form,setForm]=useState({});
  const [busy,setBusy]=useState(false),[message,setMessage]=useState('');
  const edit=(key,value)=>setForm(current=>({...current,[key]:value,requestId:newRequestId()}));
  const load=async()=>{
    setBusy(true);
    try {
      const result=await request(`${path}?oid=${encodeURIComponent(oid.trim())}`);
      setState(result.ok?result:null);
      setMessage(result.ok?'':result.error);
      setForm({...result.verified,confirmed:false,requestId:newRequestId()});
    } catch (error) {setState(null);setMessage(error.message);}
    finally {setBusy(false);}
  };
  const save=async()=>{
    setBusy(true);
    try {
      const result=await request(path,{oid:state.oid,source:state.source,expectedRevision:state.revision,material:state.material,
        colour:state.colour,requestId:form.requestId,evidence:form.evidence,uom:form.uom,confirmed:form.confirmed,
        netQty:number(String(form.netQty??'')),freshQty:number(String(form.freshQty??''))});
      if (!result.ok) {setMessage(result.error);return;}
      await load();
      setMessage('Backer evidence saved.');
      await refresh?.();
    } catch(error) {setMessage(error.message);}
    finally {setBusy(false);}
  };
  return h('details',{className:'clean-details'},h('summary',null,'Backer exceptions and verified coverage'),
    h('div',{className:'row wrap gap8'},field('Order ID',oid,value=>{setOrder(value);setState(null);setMessage('');},{disabled:busy}),
      button('Find order',load,busy||!oid.trim())),
    state&&h('div',{className:'col gap8'},
      h('p',{className:'small'},`${state.oid} · ${state.material} · ${state.colour}`),
      state.verified&&!state.current&&h('p',{role:'status'},'The prior evidence belongs to an older ERP revision. Verify current quantities before saving.'),
      h('div',{style:layout},h('label',{className:'col gap4 small'},'Backer order unit',
        h('select',{className:'input',value:form.uom??'',disabled:busy,onChange:event=>edit('uom',event.target.value)},
          ...['','MTR','KGS','SQM','PRS'].map(value=>h('option',{key:value,value},value||'Select unit')))),
        field('Backer net quantity',form.netQty,v=>edit('netQty',v),{type:'number',min:0,step:'any',disabled:busy}),
        field('Backer unallocated quantity',form.freshQty,v=>edit('freshQty',v),{type:'number',min:0,step:'any',disabled:busy}),
        field('Component evidence reference',form.evidence,v=>edit('evidence',v),{maxLength:500,disabled:busy})),
      h('label',{className:'row gap8 small'},h('input',{type:'checkbox',checked:!!form.confirmed,disabled:busy,
        onChange:event=>edit('confirmed',event.target.checked)}),'I verified these quantities against the Backer component source'),
      button('Save Backer requirement',save,busy||!form.confirmed||!form.uom||!form.evidence?.trim())),
    message&&h('p',{role:'status'},message));
}

const TIERS = {
  P3: ['Carried work', 'Undyed balance of earlier batches'],
  P4: ['Re-dye and short metres', 'Replacement work after dyeing'],
  P5: ['Normal orders', 'By priority 1 to 4, then fabric required date'],
};
export function SchedulingPolicyControls({settings, disabled, update}) {
  const order = (settings.tierOrder ?? ['P2','P3','P4','P5']).filter(tier=>TIERS[tier]);
  const move = (index,step) => {
    const next=[...order];
    [next[index],next[index+step]]=[next[index+step],next[index]];
    update('tierOrder',['P2',...next]);
  };
  return h('fieldset',{className:'schedule-policy'},
    h('legend',null,'Daily limit and order of work'),
    field('Other approved WHITE machine baths (exact LIGHT shades, comma separated)',
      (settings.approvedWhiteBaths||[]).join(','),value=>update('approvedWhiteBaths',value?value.split(','):[]),{disabled}),
    h('div',{style:layout},h('label',{className:'col gap4 small'},'Lots per day',
      h('input',{className:'input',type:'number',min:0,max:500,step:1,disabled,value:settings.dayLots ?? '',
        'aria-describedby':'day-lots-help',onChange:event=>update('dayLots',number(event.target.value))}),
      h('span',{id:'day-lots-help',className:'muted'},'0 fills every free machine batch. A limit for one date is set under Lots per day.'))),
    h('p',{className:'small'},'Lots are planned in this order. The first three places are fixed.'),
    h('ol',{className:'tier-list'},
      h('li',null,h('strong',null,'Issued lots'),' — stay on their machine and date'),
      h('li',null,h('strong',null,'DYE ON'),' — approved fixed dates'),
      h('li',null,h('strong',null,'FIRST'),' — approved by the merchandiser'),
      ...order.map((tier,index)=>h('li',{key:tier},h('span',{className:'tier-row'},
        h('span',{className:'grow'},h('strong',null,TIERS[tier][0]),' — '+TIERS[tier][1]),
        h('button',{type:'button',className:'btn sm',disabled:disabled||index===0,'aria-label':`Move ${TIERS[tier][0]} up`,onClick:()=>move(index,-1)},'Up'),
        h('button',{type:'button',className:'btn sm',disabled:disabled||index===order.length-1,'aria-label':`Move ${TIERS[tier][0]} down`,onClick:()=>move(index,1)},'Down'))))));
}

export function PlanningPolicyControls({settings, disabled, update}) {
  const anchors = settings.marginAnchors ?? [];
  const dates = settings.workingDates ?? [];
  const [workingDate,setWorkingDate] = useState('');
  return h('details',{className:'clean-details'},
    h('summary',null,'Planning margin and calendar'),
    h('p',{className:'small'},'The allowance applies once to uncovered new demand. Draft batches use 0.1 KG precision.'),
    ...anchors.map(([base,extra],index)=>h('div',{className:'mb8',style:layout,key:index},
      ...[['Base KG',base],['Extra KG',extra]].map(([label,value],column)=>field(label,value,entered=>
        update('marginAnchors',anchors.map((pair,i)=>i===index ? pair.map((entry,j)=>j===column ? number(entered) : entry) : pair)),
        {type:'number',step:'any',min:0,disabled:index===0 || disabled})),
      index > 0 && button('Remove anchor',()=>update('marginAnchors',anchors.filter((_,i)=>i!==index)),disabled || anchors.length<=2))),
    button('Add margin anchor',()=>update('marginAnchors',[...anchors,['','']]),disabled || anchors.length>=30),
    h('p',{className:'small'},'Use a working date to open capacity on a Sunday or holiday. Save Settings to apply changes.'),
    h('div',{className:'row wrap gap8'},field('Special working date',workingDate,setWorkingDate,{type:'date',disabled}),
      button('Add working date',()=>{update('workingDates',[...dates,workingDate].sort());setWorkingDate('');},disabled || !workingDate || dates.includes(workingDate))),
    ...dates.map(date=>h('div',{className:'row wrap gap8',key:date},h('span',null,date),
      button('Remove',()=>update('workingDates',dates.filter(value=>value!==date)),disabled))),
  );
}

const shades = ['WHITE','LIGHT','MEDIUM','DARK','BLACK'];

export function MachineProfiles({profiles=[], disabled, update, machines=[]}) {
  const [selected,setSelected] = useState('');
  const known = machines.map(machine=>machine.mc ?? machine.name).filter(Boolean);
  const change = (index, patch) => update(profiles.map((profile,i)=>i===index ? {...profile,...patch} : profile));
  return h('details',{className:'clean-details'},
    h('summary',null,'Verified machine shifts and cycles'),
    h('p',{className:'small'},'Blank cycle minutes exclude the shade from a verified profile. Machines without a profile show nominal forecast slots.'),
    ...profiles.map((profile,index)=>h('fieldset',{className:'card pad mb8',key:profile.machine},
      h('legend',null,profile.machine),
      h('div',{style:layout},
        field('Technical minimum KG',profile.minKg,v=>change(index,{minKg:number(v)}),{type:'number',step:'any',disabled}),
        field('Shift starts',profile.shiftStart,v=>change(index,{shiftStart:v}),{type:'time',disabled}),
        field('Shift minutes',profile.shiftMinutes,v=>change(index,{shiftMinutes:number(v)}),{type:'number',disabled}),
        field('Cleaning minutes',profile.cleaningMinutes,v=>change(index,{cleaningMinutes:number(v)}),{type:'number',disabled}),
        ...shades.map(shade=>field(shade+' cycle minutes',profile.cycles?.[shade],v=>{
          const cycles = {...profile.cycles};
          if (v === '') delete cycles[shade];
          else cycles[shade] = Number(v);
          change(index,{cycles});
        },{type:'number',min:1,disabled})),
        field('Approved processes (comma-separated)',(profile.processes || []).join(','),v=>change(index,{processes:v.split(',')}),{disabled}),
        field('Minimum dye temperature °C',profile.minTemperatureC,v=>change(index,{minTemperatureC:v===''?null:Number(v)}),{type:'number',step:'any',disabled}),
        field('Maximum dye temperature °C',profile.maxTemperatureC,v=>change(index,{maxTemperatureC:v===''?null:Number(v)}),{type:'number',step:'any',disabled}),
        field('Approved operating standard reference',profile.evidence,v=>change(index,{evidence:v}),{maxLength:500,disabled})),
      button('Remove profile',()=>update(profiles.filter((_,i)=>i!==index)),disabled))),
    h('div',{className:'row wrap gap8'},h('label',{className:'col gap4 small'},'Machine',
      h('select',{className:'input',disabled,value:selected,onChange:event=>setSelected(event.target.value)},h('option',{value:''},'Select machine'),
        ...known.filter(machine=>!profiles.some(profile=>profile.machine===machine)).map(machine=>h('option',{value:machine,key:machine},machine)))),
    button('Add profile',()=>{update([...profiles,{machine:selected,shiftStart:'',cycles:{},processes:[]}]);setSelected('');},disabled || !selected)),
  );
}

export function U2WeightEvidence({request}) {
  const path = '/api/nath/u2-weight';
  const [data,setData] = useState(null), [busy,setBusy] = useState(false), [message,setMessage] = useState('');
  const [id,setId] = useState(''), [form,setForm] = useState({});
  // A link from a waiting lot opens this section on its fabric.
  const wanted = (new URLSearchParams(window.location.search).get('weight') || '').toUpperCase(), box = useRef(null);
  const reload = async () => {
    const result = await request(path);
    if (result.ok) {
      setData(result);
      const row = !id && wanted && result.rows.find(item=>[item.fabric,item.mapped].some(name=>String(name||'').toUpperCase()===wanted));
      if (row) { setId(row.id); setForm({...row.evidence,confirmed:false}); }
    }
    else setMessage(result.error);
  };
  const pick = value => {
    setId(value);
    const row = data?.rows.find(item=>item.id===value);
    setForm({...row?.evidence,confirmed:false});
  };
  const save = async revoke => {
    setBusy(true);
    const result = await request(path,{id,snapshotId:data.snapshotId,revision:data.revision,
      widthMm:number(String(form.widthMm ?? '')),gsm:number(String(form.gsm ?? '')),
      measuredKg:form.measuredKg==null || form.measuredKg==='' ? null : number(String(form.measuredKg)),
      reference:form.reference,confirmed:form.confirmed,revoke});
    setMessage(result.ok?'Weight evidence updated. Refresh the planner Overview to review the projection.':result.error);
    if (result.ok || result.status===409) await reload();
    if (result.ok) setForm(current=>({...current,confirmed:false}));
    setBusy(false);
  };
  const set = (key,value)=>setForm(current=>({...current,[key]:value}));
  useEffect(()=>{ if (wanted) { box.current.open=true; box.current.scrollIntoView({block:'center'}); } },[]);
  return h('details',{ref:box,className:'clean-details',onToggle:event=>{if(event.currentTarget.open && !data) reload();}},
    h('summary',null,'Verified U-2 metre weights'),
    !data && h('p',{role:'status'},message || 'Loading the current stock snapshot…'),
    data && h('p',{className:'small'},'Measure greige width and GSM. A signed scale weight takes precedence when supplied. Review every signed metre adjustment for the mapped fabric.'),
    data && !data.complete && h('p',{role:'status'},'A complete dated U-2 snapshot is required.'),
    wanted && !id && data?.complete && h('p',{role:'status'},'Select the U-2 record of '+wanted+'.'),
    data?.complete && h('div',{className:'col gap8'},
      h('label',{className:'col gap4 small'},'Source stock record',h('select',{className:'input',value:id,onChange:event=>pick(event.target.value)},
        h('option',{value:''},data.rows.length?'Select a source record':'No MTR records'),
        ...data.rows.map(item=>h('option',{key:item.id,value:item.id},`${item.fabric}${item.fabricId?' · '+item.fabricId:''} · ${item.metres} MTR`)))),
      id && h('div',{style:layout},
        field('Actual greige width (mm)',form.widthMm,v=>set('widthMm',v),{type:'number',step:'any'}),
        field('Actual greige GSM',form.gsm,v=>set('gsm',v),{type:'number',step:'any'}),
        field('Signed measured KG (optional)',form.measuredKg,v=>set('measuredKg',v),{type:'number',step:'any'}),
        field('Store evidence reference',form.reference,v=>set('reference',v),{maxLength:500})),
      id && h('label',{className:'row gap8 small'},h('input',{type:'checkbox',checked:!!form.confirmed,onChange:event=>set('confirmed',event.target.checked)}),
        'Store verified the physical material and source record'),
      id && h('div',{className:'row wrap gap8'},button('Save weight evidence',()=>save(false),busy||!form.confirmed || !form.reference?.trim()),
        data.rows.find(row=>row.id===id)?.evidence && button('Revoke evidence',()=>save(true),busy||!form.confirmed || !form.reference?.trim())),
      message && h('p',{role:'status'},message)),
  );
}

// Order group evidence is an exact-order override. The process and dye colour of an order are decided in Order classification.
export function EvidencePolicyControls({settings,disabled,update}) {
  const [draft,setDraft]=useState(null), [error,setError]=useState('');
  const example=[{orderId:"EXAMPLE",level:"G2",kind:"history",reference:"Verified ERP report reference"}];
  return h('details',{className:'clean-details'},h('summary',null,'Verified order group'),
    h('p',{className:'small'},'Sets the group of an exact order. The class and dye colour of an order are set under Rules, Order classification.'),
    h('textarea',{className:'input',rows:5,disabled,'aria-label':'Verified order group',value:draft??JSON.stringify(settings.groupingEvidence??[],null,2),onChange:e=>setDraft(e.target.value)}),
    h('details',null,h('summary',{className:'small'},'Example format (not a real rule)'),h('pre',{style:{whiteSpace:'pre-wrap'}},JSON.stringify(example,null,2))),
    button('Apply to settings',()=>{try {const rows=JSON.parse(draft??JSON.stringify(settings.groupingEvidence??[]));if(!Array.isArray(rows))throw Error('Expected JSON array');update('groupingEvidence',rows);setError('');}catch(e){setError(e.message);}},disabled),
    error&&h('p',{role:'alert'},error));
}
