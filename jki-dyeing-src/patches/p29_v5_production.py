# V5 production workflow screens on the existing pages (no new upload, no Action column):
#  - dye-house closing order line by order line (v10.10 DYE_HOUSE: Done / Part done / Not done / Hold / Closed)
#  - finishing order by order (Done / Part done / Closed / Hold / Re-process, 2% metres tolerance)
#  - order-line Excel (DYE_HOUSE / FINISHING) on the same file-back control
#  - fixed DYE ON date amendments on Issue, merchandiser requests + planning decisions on Pre-plan
#  - final fabric closure on Search, rolling horizon 7 / 14 / 30 / all on Calendar, scheduling tier order in Settings
import sys
from pathlib import Path
p=Path(sys.argv[1]); s=p.read_text(encoding='utf8')
def replace_once(a,b):
 global s
 if s.count(a)!=1: raise SystemExit(f'p29 expected one match, got {s.count(a)}: {a[:90]}')
 s=s.replace(a,b,1)

components=r'''function LotOrderLines({l,day,canEdit,reasons=[],onSaved,closingBlocked,base}) {
  const toast=u(),lines=l.lines||[],saved=lines.some(x=>x.dyeStatus);
  const sig=lines.map(x=>[x.id,x.dyeStatus,x.kgDone,x.dyeReason].join("|")).join(";");
  const init=()=>Object.fromEntries(lines.map(x=>[x.id,{status:x.dyeStatus||"",kg:x.dyeStatus&&x.dyeStatus!=="Not done"&&x.kgDone!=null?String(x.kgDone):"",reason:x.dyeReason||""}]));
  const [rows,setRows]=Z(init),[busy,setBusy]=Z(false),[error,setError]=Z(""),[open,setOpen]=Z(saved),[lineDate,setLineDate]=Z("");
  // Order-line closing needs its own explicit actual dyeing date when the lot itself has none (never prefilled).
  const dyedOn=base.dyedOn||li(lineDate)||0;
  s(()=>{setRows(init());setError("");if(saved)setOpen(true);},[sig]);
  if(!lines.length)return null;
  const name=x=>x.oid||x.order||x.id;
  const set=(id,key,value)=>{setError("");setRows(old=>({...old,[id]:{...old[id],[key]:value}}));};
  const pick=(x,st)=>{setError("");setRows(old=>({...old,[x.id]:{status:st,kg:["Done","Part done","Hold","Closed"].includes(st)?old[x.id]?.kg||"":"",reason:["Not done","Hold","Closed"].includes(st)?old[x.id]?.reason||"":""}}));};
  const allSet=lines.every(x=>rows[x.id]?.status);
  const save=async()=>{
    if(busy)return;
    if(!allSet)return setError("Select a status for every order line of the lot.");
    if(closingBlocked&&lines.some(x=>["Done","Part done"].includes(rows[x.id].status)))return setError("Complete the required Lot Making / Lab Dip first. Not done, Hold and Closed remain available.");
    for(const x of lines){const r=rows[x.id];
      if(["Done","Part done"].includes(r.status)&&!(Number(r.kg)>0))return setError(`Order ${name(x)}: enter the actual KG dyed.`);
      if(r.status==="Not done"&&!r.reason)return setError(`Order ${name(x)}: select why it was not dyed.`);}
    if(lines.some(x=>Number(rows[x.id].kg)>0)&&!dyedOn)return setError("Enter the actual dyeing date of the dyed order lines.");
    if(dyedOn&&dyedOn>ii())return setError("The actual dyeing date cannot be in the future.");
    setBusy(true);setError("");
    try{
      const res=await L("/api/closing/lines",{...base,dyedOn:dyedOn||base.dyedOn,day,ref:l.ref,lines:lines.map(x=>({id:x.id,status:rows[x.id].status,kg:rows[x.id].kg,reason:rows[x.id].reason}))});
      if(!res.ok)throw new Error(res.error||"Could not save the order lines.");
      toast(res.autoSent?res.sendInfo||"Every lot of the day is closed - sent to planning.":res.unchanged?"No change.":`Order lines saved - lot ${res.status}.`,"ok",res.autoSent?9000:4000);
      onSaved&&onSaved();
    }catch(e){setError(e.message);toast(e.message,"err",9000);}finally{setBusy(false);}
  };
  const statuses=["Done","Part done","Not done","Hold","Closed"];
  return i("details",{class:"order-lines",open,onToggle:e=>setOpen(e.currentTarget.open),children:[
    i("summary",{children:[`Order lines (${lines.length})`,saved?i(M,{kind:"info",children:"Closed order by order"}):i("span",{class:"tiny muted",children:"Hold / Closed / part per order"})]}),
    i("div",{class:"order-lines-list",children:lines.map(x=>{const r=rows[x.id]||{};return i("div",{class:"order-line",children:[
      i("div",{class:"order-line-id",children:[i("b",{children:name(x)}),i("span",{class:"tiny muted",children:[x.cust,x.colour].filter(Boolean).join(" · ")}),i("span",{class:"tiny",children:R(x.planKg)+" kg planned"})]}),
      canEdit?i("div",{class:"order-line-inputs",children:[
        i("select",{class:"input",value:r.status,disabled:busy,"aria-label":`Status of order ${name(x)}`,onChange:e=>pick(x,e.target.value),children:[i("option",{value:"",children:"Status…"}),...statuses.map(st=>i("option",{value:st,children:st},st))]}),
        ["Done","Part done","Hold","Closed"].includes(r.status)&&i("input",{class:"input",type:"number",min:0,step:"any",inputMode:"decimal",value:r.kg,disabled:busy,placeholder:"Actual dyed KG","aria-label":`Dyed KG of order ${name(x)}`,onInput:e=>set(x.id,"kg",e.target.value)}),
        r.status==="Not done"&&i("select",{class:"input",value:r.reason,disabled:busy,"aria-label":`Why order ${name(x)} was not dyed`,onChange:e=>set(x.id,"reason",e.target.value),children:[i("option",{value:"",children:"Reason…"}),...reasons.map(z=>i("option",{value:z,children:z},z))]}),
        (r.status==="Hold"||r.status==="Closed")&&i("input",{class:"input",value:r.reason,disabled:busy,placeholder:"Why (optional)","aria-label":`Why order ${name(x)} is ${r.status}`,onInput:e=>set(x.id,"reason",e.target.value)})
      ]}):i("div",{class:"small",children:x.dyeStatus?[x.dyeStatus,x.kgDone!=null&&x.dyeStatus!=="Not done"?` · ${R(x.kgDone)} kg`:"",x.dyeReason?` · ${x.dyeReason}`:""]:"Closed with the lot"})
    ]},x.id);})}),
    canEdit&&!base.dyedOn&&lines.some(x=>["Done","Part done","Hold","Closed"].includes(rows[x.id]?.status))&&i("label",{class:"row gap8 mt8 order-lines-date",children:[i("span",{class:"small muted nowrap",children:"Actual dyeing date"}),i("input",{class:"input",type:"date",style:{maxWidth:"180px"},"aria-label":"Actual dyeing date of the order lines",max:I(ii(),"iso"),value:lineDate,disabled:busy,onInput:e=>{setError("");setLineDate(e.currentTarget.value);}})]}),
    canEdit&&i("div",{class:"row wrap gap8 mt8",children:[i(U,{kind:"primary",disabled:busy||!allSet,onClick:save,children:busy?"Saving…":"Save order lines"}),i("span",{class:"tiny muted",children:"The lot status follows its lines. Hold / Closed lines go on the hold list when the day is sent; only Not done / Part done balances are carried. Saving the lot status above instead closes the lot as one."})]}),
    error&&i(V,{kind:"warn",children:error})
  ]});
}
function FinishLotDialog(props) {
  const lines=props.x.lines||[];
  const [byOrder,setByOrder]=Z(!!props.x.byLine||lines.length>1||lines.some(l=>!(l.plannedMtr>0)));
  if(!byOrder||!lines.length)return i(fo,{...props,onByOrder:lines.length?()=>setByOrder(true):null});
  return i(FinishOrderLines,props);
}
function FinishOrderLines({x,tol,onClose,onSaved}) {
  const toast=u(),today=I(ii(),"iso"),lines=x.lines||[];
  const [rows,setRows]=Z(()=>Object.fromEntries(lines.map(l=>[l.id,{status:l.finStatus||"",on:l.finOn?I(l.finOn,"iso"):"",mtr:l.finMtr==null?"":String(l.finMtr),kg:l.finKg==null?"":String(l.finKg),note:l.finNote||""}])));
  const [busy,setBusy]=Z(false),[error,setError]=Z("");
  const name=l=>l.oid||l.order||l.id, pct=Math.round(tol*1000)/10;
  const set=(id,key,value)=>{setError("");setRows(old=>({...old,[id]:{...old[id],[key]:value}}));};
  const pick=(l,st)=>{setError("");setRows(old=>{const r={...old[l.id],status:st};return {...old,[l.id]:r};});};
  const short=l=>{const r=rows[l.id];if(r.status!=="Done"||!(l.plannedMtr>0)||r.mtr==="")return 0;const gap=l.plannedMtr-Number(r.mtr);return gap>l.plannedMtr*tol+1e-9?Math.round(gap*10)/10:0;};
  const save=async()=>{
    if(busy)return;
    const send=lines.filter(l=>rows[l.id].status||l.finStatus);
    if(!send.length)return setError("Select the finishing status of at least one order.");
    setBusy(true);setError("");
    try{
      const res=await L("/api/finishing/lines",{day:x.day,ref:x.ref,lines:send.map(l=>{const r=rows[l.id];return {id:l.id,status:r.status,finishedOn:r.on?li(r.on):"",mtr:r.mtr,kg:r.kg,note:r.note};})});
      if(!res.ok)throw new Error(res.error||"Could not save finishing.");
      toast(res.unchanged?"No change.":`${res.lines} order line${res.lines===1?"":"s"} saved${res.redyes?` - ${res.redyes} re-dye requirement${res.redyes===1?"":"s"} made`:""}${res.lotFinished?" - lot finished":""}.`,"ok",8000);
      C();onSaved();
    }catch(e){setError(e.message);toast(e.message,"err",9000);}finally{setBusy(false);}
  };
  const statuses=["Done","Part done","Closed","Hold","Re-process"];
  return i(Xi,{title:`Finishing by order - lot ${x.manualLot||x.ref}`,onClose,footer:i(X,{children:[i(U,{onClick:onClose,children:"Cancel"}),i(U,{kind:"primary",disabled:busy,onClick:save,children:busy?"Saving…":"Save"})]}),children:i("div",{class:"col gap12",children:[
    i("div",{class:"ink2 small",children:`${x.colour} - ${x.fabric} - dyed ${I(x.day,"ddd dd-mmm")}. More than ${pct}% metres short is re-dyed; exactly ${pct}% is not.`}),
    i("div",{class:"order-lines-list",children:lines.map(l=>{const r=rows[l.id],gap=short(l);return i("div",{class:"order-line",children:[
      i("div",{class:"order-line-id",children:[i("b",{children:name(l)}),i("span",{class:"tiny muted",children:[l.cust,l.colour].filter(Boolean).join(" · ")}),i("span",{class:"tiny",children:`${R(l.dyedKg)} kg dyed${l.plannedMtr>0?` · ${P(l.plannedMtr,1)} m planned`:""}`}),l.redyeId&&i("span",{class:"tiny muted",children:"Re-dye #"+l.redyeId})]}),
      i("div",{class:"order-line-inputs",children:[
        i("select",{class:"input",value:r.status,disabled:busy,"aria-label":`Finishing status of order ${name(l)}`,onChange:e=>pick(l,e.target.value),children:[i("option",{value:"",children:"Status…"}),...statuses.map(st=>i("option",{value:st,children:st},st))]}),
        r.status&&i("input",{class:"input",type:"date",value:r.on,max:today,disabled:busy,"aria-label":`Finishing date of order ${name(l)}`,onInput:e=>set(l.id,"on",e.target.value)}),
        r.status&&i("input",{class:"input",inputMode:"decimal",value:r.mtr,disabled:busy,placeholder:r.status==="Re-process"&&l.plannedMtr>0?"Accepted metres":l.plannedMtr>0&&(r.status==="Done"||r.status==="Part done")?"Finished metres":"Metres (optional)","aria-label":`Finished metres of order ${name(l)}`,onInput:e=>set(l.id,"mtr",e.target.value.replace(/[^\d.]/g,""))}),
        r.status&&i("input",{class:"input",inputMode:"decimal",value:r.kg,disabled:busy,placeholder:!(l.plannedMtr>0)&&["Done","Part done"].includes(r.status)?"Actual KG (required)":"KG (optional)","aria-label":`Finished KG of order ${name(l)}`,onInput:e=>set(l.id,"kg",e.target.value.replace(/[^\d.]/g,""))}),
        r.status&&i("input",{class:"input",value:r.note,disabled:busy,placeholder:["Closed","Hold","Re-process"].includes(r.status)?"Why":"Note (optional)","aria-label":`Finishing note of order ${name(l)}`,onInput:e=>set(l.id,"note",e.target.value)})
      ]}),
      gap>0&&i(V,{kind:"warn",children:`${P(gap,1)} m short (${Math.round(gap/l.plannedMtr*1000)/10}%) - only this shortfall is re-dyed and planned first.`}),
      r.status==="Re-process"&&i("div",{class:"tiny muted order-line-note",children:"Re-process uses the same dyed fabric, not new greige. For metre orders enter the accepted metres; enter 0 only if the whole dyed share needs re-processing."}),
      r.status==="Closed"&&i("div",{class:"tiny muted order-line-note",children:"Closed at finishing: the order goes on hold and is not planned again until planning releases it."})
    ]},l.id);})}),
    error&&i(V,{kind:"warn",children:error})
  ]})});
}
function FixedDateTable({list,canEdit,onChanged,title}) {
  const toast=u(),[busy,setBusy]=Z(""),[notes,setNotes]=Z({});
  if(!list?.length)return null;
  const key=f=>[f.id,f.fixed,f.proposed,f.ref].join("|");
  const approve=async f=>{
    const k=key(f),note=(notes[k]||"").trim();
    if(!note)return toast("Record who agreed the new date (customer / merchandiser).","err",7000);
    setBusy(k);
    const r=await L("/api/preplan/amend",{id:f.id,fixed:f.fixed,day:f.proposed,note});
    setBusy("");
    if(!r.ok)return toast(r.error||"Could not approve the date.","err",9000);
    toast(`New DYE ON ${I(f.proposed,"ddd dd-mmm")} approved for ${f.order}.`,"ok");onChanged&&onChanged();
  };
  const revoke=async f=>{
    setBusy(key(f));
    const r=await L("/api/preplan/amend/revoke",{id:f.amendment.id});
    setBusy("");
    if(!r.ok)return toast(r.error||"Could not revoke the approval.","err",9000);
    toast("Approval revoked.","ok");onChanged&&onChanged();
  };
  const waiting=list.filter(f=>!f.approved).length;
  return i("section",{class:"card pad mb12 col gap8",children:[
    i("h3",{children:title||(waiting?`${waiting} fixed DYE ON date${waiting===1?"":"s"} cannot be kept`:"Fixed DYE ON date changes approved")}),
    i("p",{class:"small muted",children:"The plan shows the earliest eligible date. Work moved from a fixed date is issued only after planning approves the new date and records who agreed it. Otherwise hold the order or change the pre-plan and re-plan."}),
    i("div",{class:"tablewrap",children:i("table",{class:"t",children:[
      i("thead",{children:i("tr",{children:["Order","Lot","Fixed DYE ON","Proposed","Why","Planning approval"].map(h=>i("th",{children:h},h))})}),
      i("tbody",{children:list.map(f=>{const k=key(f),a=f.amendment;return i("tr",{children:[
        i("td",{class:"nowrap bold",children:f.order}),i("td",{class:"nowrap",children:f.ref||""}),
        i("td",{class:"nowrap",children:I(f.fixed,"ddd dd-mmm")}),i("td",{class:"nowrap bold",children:I(f.proposed,"ddd dd-mmm")}),
        i("td",{class:"small",children:f.reason}),
        i("td",{children:f.approved?i("div",{class:"col gap4",children:[i(M,{kind:"good",children:"Approved"}),a&&i("span",{class:"tiny muted",children:`${a.by}${a.note?": "+a.note:""}`}),canEdit&&a&&i(U,{size:"sm",kind:"ghost",disabled:busy===k,onClick:()=>revoke(f),children:"Revoke"})]}):canEdit?i("div",{class:"row wrap gap4",children:[i("input",{class:"input",style:{minWidth:"150px"},placeholder:"Agreed by / note",value:notes[k]||"",disabled:busy===k,"aria-label":`Who agreed the new date for ${f.order}`,onInput:e=>{const v=e.target.value;setNotes(o=>({...o,[k]:v}));}}),i(U,{size:"sm",kind:"primary",disabled:busy===k,onClick:()=>approve(f),children:busy===k?"Saving…":"Approve "+I(f.proposed,"dd-mmm")})]}):i(M,{kind:"warn",children:"Waiting for planning"})})
      ]},k);})})
    ]})})
  ]});
}
const REQ_STATUS={pending:["warn","Waiting for planning"],approved:["good","Approved"],modified:["good","Approved with changes"],rejected:["crit","Rejected"],withdrawn:["","Withdrawn"]};
function RequestsPanel({user}) {
  const toast=u(),merch=user.role==="merch",{data,error,reload}=B("/api/requests"),{data:pre}=B(merch?"/api/preplan":null);
  const blank={kind:"DYEON",key:"",day:"",note:"",cust:"",fabric:"",colour:"",kg:"",expires:"",swatchType:"CUSTOMER",swatchLot:"",target:""};
  const [form,setForm]=Z(blank),[busy,setBusy]=Z(""),[edit,setEdit]=Z({}),[history,setHistory]=Z(false);
  if(error)return i(V,{kind:"warn",children:error});
  if(!data)return i(T,{});
  const rows=data.rows||[],pending=rows.filter(r=>r.status==="pending"),done=rows.filter(r=>r.status!=="pending");
  const field=(k,v)=>setForm(o=>({...o,[k]:v}));
  const iso=d=>d?I(d,"iso"):"",minDay=iso(data.firstOpenDay);
  const what=r=>r.kind==="BOOKING"?`${r.cust} · ${r.fabric} · ${r.colour} · ${R(r.kg)} kg`:r.kind==="CANCEL"?`Cancel ${r.oid||(r.so?"SO "+r.so:"booking "+r.target)}`:`${r.oid||(r.so?"SO "+r.so:"")}${r.cust?" · "+r.cust:""}${r.colour?" · "+r.colour:""}${r.kind==="SWATCH"?` · ${r.swatch_type==="LAST"?"Last supply "+r.swatch_lot:"Customer swatch"}`:""}`;
  const when=r=>r.kind==="FIRST"?"FIRST":r.day?I(r.day,"ddd dd-mmm-yyyy"):"";
  const submit=async e=>{
    e.preventDefault();
    if(busy)return;
    const f=form,body={kind:f.kind,note:f.note};
    if(["DYEON","FIRST","SWATCH"].includes(f.kind))body.key=f.key.trim();
    if(f.kind==="DYEON"||f.kind==="BOOKING")body.day=f.day?li(f.day):"";
    if(f.kind==="BOOKING")Object.assign(body,{cust:f.cust,fabric:f.fabric,colour:f.colour,kg:f.kg,expires:f.expires?li(f.expires):""});
    if(f.kind==="SWATCH")Object.assign(body,{swatchType:f.swatchType,swatchLot:f.swatchLot});
    if(f.kind==="CANCEL")body.target=Number(f.target)||0;
    setBusy("submit");
    const r=await L("/api/requests/submit",body);
    setBusy("");
    if(!r.ok)return toast(r.error||"Could not send the request.","err",9000);
    toast(r.message||"Request sent to planning.","ok",7000);
    setForm({...blank,kind:f.kind});reload();
  };
  const withdraw=async r=>{setBusy("w"+r.id);const x=await L("/api/requests/withdraw",{id:r.id});setBusy("");if(!x.ok)return toast(x.error||"Could not withdraw.","err",8000);toast("Request withdrawn.","ok");reload();};
  const setE=(id,k,v)=>setEdit(o=>({...o,[id]:{...o[id],[k]:v}}));
  const decide=async(r,action)=>{
    const e=edit[r.id]||{};
    if(action==="reject"&&!(e.note||"").trim())return toast("Give the reason for rejecting the request.","err",7000);
    const body={id:r.id,rev:r.rev,action,note:e.note||""};
    if(action==="approve"&&(r.kind==="DYEON"||r.kind==="BOOKING")&&e.day)body.day=li(e.day);
    if(action==="approve"&&r.kind==="BOOKING"){if(e.kg!==undefined&&e.kg!=="")body.kg=e.kg;if(e.expires!==undefined)body.expires=e.expires?li(e.expires):"";}
    setBusy("d"+r.id);
    const x=await L("/api/requests/decide",body);
    setBusy("");
    if(!x.ok){toast(x.error||"Could not record the decision.","err",9000);reload();return;}
    const decision=x.status==="modified"?"Approved with changes":"Approved";
    toast(action==="reject"?"Request rejected.":decision+(x.replanned?". Plan refreshed.":x.draftUpdated?". Draft refreshed.":"."),"ok");
    reload();C();
  };
  const badge=r=>{const b=REQ_STATUS[r.status]||["",r.status];return i(M,{kind:b[0],children:b[1]});};
  const decideCell=(r,e)=>i("div",{class:"col gap4 req-decide",children:[
    (r.kind==="DYEON"||r.kind==="BOOKING")&&i("input",{class:"input",type:"date",min:minDay,value:e.day??iso(r.day),"aria-label":`Approved DYE ON date for request ${r.id}`,onInput:ev=>setE(r.id,"day",ev.target.value)}),
    r.kind==="BOOKING"&&i("input",{class:"input",inputMode:"decimal",placeholder:"KG",value:e.kg??String(r.kg??""),"aria-label":`Approved KG for request ${r.id}`,onInput:ev=>setE(r.id,"kg",ev.target.value.replace(/[^\d.]/g,""))}),
    r.kind==="BOOKING"&&i("input",{class:"input",type:"date",value:e.expires??iso(r.expires),"aria-label":`Booking release date for request ${r.id}`,onInput:ev=>setE(r.id,"expires",ev.target.value)}),
    i("input",{class:"input",placeholder:"Note (needed to reject)",value:e.note||"","aria-label":`Decision note for request ${r.id}`,onInput:ev=>setE(r.id,"note",ev.target.value)}),
    i("div",{class:"row gap4",children:[i(U,{size:"sm",kind:"primary",disabled:busy==="d"+r.id,onClick:()=>decide(r,"approve"),children:"Approve"}),i(U,{size:"sm",kind:"ghost",disabled:busy==="d"+r.id,onClick:()=>decide(r,"reject"),children:"Reject"})]})
  ]});
  const list=(items,decideMode)=>i("div",{class:"tablewrap",children:i("table",{class:"t",children:[
    i("thead",{children:i("tr",{children:["#","Request","Order / booking","Date","Merchandiser","Status",decideMode?"Planning decision":"Plan"].map(h=>i("th",{children:h},h))})}),
    i("tbody",{children:items.map(r=>i("tr",{children:[
      i("td",{class:"n",children:r.id}),
      i("td",{children:[r.label,r.note&&i("div",{class:"tiny muted",children:r.note})]}),
      i("td",{class:"small",children:what(r)}),
      i("td",{class:"nowrap",children:when(r)}),
      i("td",{children:r.merch}),
      i("td",{children:[badge(r),r.decision&&i("div",{class:"tiny muted",children:r.decision}),r.decided_by&&r.status!=="withdrawn"&&i("div",{class:"tiny muted",children:"by "+r.decided_by})]}),
      i("td",{children:decideMode?decideCell(r,edit[r.id]||{}):[r.result?.status&&i("span",{class:"tiny",children:`${r.result.status}${r.result.refs?" · "+r.result.refs:""}`}),merch&&r.status==="pending"&&i(U,{size:"sm",kind:"ghost",disabled:busy==="w"+r.id,onClick:()=>withdraw(r),children:"Withdraw"})]})
    ]},r.id))})
  ]})});
  const kinds=data.kinds||[],myPre=pre?.rows||[];
  return i("div",{class:"col gap12 mb12 requests-panel",children:[
    data.canSubmit&&i("form",{class:"card pad col gap8",onSubmit:submit,children:[
      i("h3",{children:"New request to planning"}),
      i("p",{class:"small muted",children:"Planning approves, changes or rejects every request. A request has no effect on the plan until it is approved."}),
      i("div",{class:"req-form",children:[
        i(N,{label:"Request",children:i("select",{class:"input",value:form.kind,onChange:e=>field("kind",e.target.value),children:kinds.map(k=>i("option",{value:k.key,children:k.label},k.key))})}),
        ["DYEON","FIRST","SWATCH"].includes(form.kind)&&i(N,{label:"Order ID (or SO + order no.)",children:i("input",{class:"input",value:form.key,required:true,onInput:e=>field("key",e.target.value)})}),
        (form.kind==="DYEON"||form.kind==="BOOKING")&&i(N,{label:"DYE ON date",hint:"First open day "+I(data.firstOpenDay,"ddd dd-mmm"),children:i("input",{class:"input",type:"date",min:minDay,value:form.day,required:true,onInput:e=>field("day",e.target.value)})}),
        form.kind==="BOOKING"&&i(N,{label:"Customer",children:i("select",{class:"input",value:form.cust,required:true,onChange:e=>field("cust",e.target.value),children:[i("option",{value:"",children:"Select…"}),...(data.customers||[]).map(c=>i("option",{value:c,children:c},c))]})}),
        form.kind==="BOOKING"&&i(N,{label:"Fabric",children:i("input",{class:"input",value:form.fabric,required:true,onInput:e=>field("fabric",e.target.value)})}),
        form.kind==="BOOKING"&&i(N,{label:"Colour",children:i("input",{class:"input",value:form.colour,required:true,onInput:e=>field("colour",e.target.value)})}),
        form.kind==="BOOKING"&&i(N,{label:"KG",children:i("input",{class:"input",inputMode:"decimal",value:form.kg,required:true,onInput:e=>field("kg",e.target.value.replace(/[^\d.]/g,""))})}),
        form.kind==="BOOKING"&&i(N,{label:"Release if no ERP order by (optional)",children:i("input",{class:"input",type:"date",min:form.day||minDay,value:form.expires,onInput:e=>field("expires",e.target.value)})}),
        form.kind==="SWATCH"&&i(N,{label:"Standard",children:i("select",{class:"input",value:form.swatchType,onChange:e=>field("swatchType",e.target.value),children:(data.swatchTypes||[]).map(t=>i("option",{value:t.key,children:t.label},t.key))})}),
        form.kind==="SWATCH"&&form.swatchType==="LAST"&&i(N,{label:"Lot no. of the last supply",children:i("input",{class:"input",value:form.swatchLot,required:true,onInput:e=>field("swatchLot",e.target.value)})}),
        form.kind==="CANCEL"&&i(N,{label:"Approved pre-plan to cancel",children:i("select",{class:"input",value:form.target,required:true,onChange:e=>field("target",e.target.value),children:[i("option",{value:"",children:myPre.length?"Select…":"No approved pre-plan"}),...myPre.map(x=>i("option",{value:x.id,children:`${x.oid||(x.so?"SO "+x.so:"Booking "+x.cust)} · ${x.first?"FIRST":x.day?I(x.day,"dd-mmm"):""}`},x.id))]})}),
        i(N,{label:"Note (optional)",children:i("input",{class:"input",value:form.note,maxLength:300,onInput:e=>field("note",e.target.value)})})
      ]}),
      i("div",{class:"row gap8",children:i(U,{kind:"primary",type:"submit",disabled:busy==="submit",children:busy==="submit"?"Sending…":"Send to planning"})})
    ]}),
    data.canDecide&&i("section",{class:"card pad col gap8",children:[i("h3",{children:pending.length?`${pending.length} merchandiser request${pending.length===1?"":"s"} waiting`:"No merchandiser request waiting"}),pending.length>0&&list(pending,true)]}),
    !data.canDecide&&pending.length>0&&i("section",{class:"card pad col gap8",children:[i("h3",{children:merch?"My requests waiting for planning":"Requests waiting for planning"}),list(pending,false)]}),
    data.canDecide&&i(FixedDateTable,{list:data.fixedDates||[],canEdit:true,onChanged:()=>{reload();C();}}),
    data.canDecide&&(data.bookings||[]).length>0&&i("details",{class:"card pad",children:[i("summary",{children:`${data.bookings.length} capacity booking${data.bookings.length===1?"":"s"} waiting for one matching ERP order`}),i("div",{class:"tablewrap",children:i("table",{class:"t",children:[i("thead",{children:i("tr",{children:["Booking","Customer","Fabric","Colour","KG","ERP orders found"].map(h=>i("th",{children:h},h))})}),i("tbody",{children:data.bookings.map(b=>i("tr",{children:[i("td",{children:"BOOK-"+b.id}),i("td",{children:b.cust}),i("td",{children:b.fabric}),i("td",{children:b.colour}),i("td",{class:"n",children:R(b.kg)}),i("td",{class:"small",children:b.candidates?.length?b.candidates.map(c=>c.oid||"SO "+c.order).join(", ")+(b.status==="ambiguous"?" (choose one: edit the pre-plan)":""):"None yet"})]},b.id))})]})})]}),
    done.length>0&&i("details",{class:"card pad",open:history,onToggle:e=>setHistory(e.currentTarget.open),children:[i("summary",{children:`Decided requests (${done.length})`}),history&&list(done,false)]})
  ]});
}
function PrePlanWorkspace(props) {
  return i("div",{class:"col gap12",children:[i(RequestsPanel,{user:props.user}),i(rr,props)]});
}
const CLOSURE_KIND={"Finished":"good","Closed without finishing date":"good","Open":"warn","Short closed / cancelled":"","Not issued":""};
function ClosurePanel({closures}) {
  const list=Object.entries(closures||{});
  if(!list.length)return null;
  return i("section",{class:"card pad col gap8",children:[
    i("h3",{children:"Final fabric closure"}),
    i("div",{class:"tablewrap",children:i("table",{class:"t",children:[
      i("thead",{children:i("tr",{children:["Order ID","State","Last actual finishing","Final fabric closure","Still open"].map(h=>i("th",{children:h},h))})}),
      i("tbody",{children:list.map(([oid,c])=>i("tr",{children:[
        i("td",{class:"nowrap bold",children:oid}),
        i("td",{children:i(M,{kind:CLOSURE_KIND[c.state]??"",children:c.state})}),
        i("td",{class:"nowrap",children:c.finishedOn?I(c.finishedOn,"ddd dd-mmm-yyyy"):"-"}),
        i("td",{class:"nowrap",children:c.finalFabricClosureOn?I(c.finalFabricClosureOn,"ddd dd-mmm-yyyy"):c.disposition?`${c.disposition.why}${c.disposition.on?" "+I(c.disposition.on,"dd-mmm-yyyy"):""}`:"-"}),
        i("td",{class:"small",children:c.openCount?[...(c.open||[]).map((o,n)=>i("div",{children:String(o)},n)),c.openCount>(c.open||[]).length&&i("div",{class:"tiny muted",children:`+${c.openCount-(c.open||[]).length} more`})]:"-"})
      ]},oid))})
    ]})}),
  ]});
}
function ManualSlotEditor({day,onSaved}) {
  const toast=u(),[open,setOpen]=Z(false),[search,setSearch]=Z(""),[busy,setBusy]=Z(false);
  const [form,setForm]=Z({key:"",action:"move",day:I(day,"iso"),mc:"",batch:"",note:""});
  const {data,error,reload}=B(open?"/api/plan/slots?q="+encodeURIComponent(search):null);
  s(()=>{setForm(previous=>({...previous,day:I(day,"iso")}));},[day]);
  const field=(key,value)=>setForm(previous=>({...previous,[key]:value}));
  const needsSlot=!['hold','release'].includes(form.action);
  const choices=form.action==="release"?(data?.slots||[]):(data?.lots||[]);
  const selectedLot=choices.find(lot=>lot.key===form.key);
  const availableMachines=(data?.machines||[]).filter(machine=>!selectedLot?.club||
    selectedLot.club.machineFit.eligible.includes(machine.name));
  const save=async event=>{
    event.preventDefault();
    if(busy||!data?.planId)return;
    setBusy(true);
    try{
      const result=await L("/api/plan/slots",{...form,day:li(form.day),planId:data.planId});
      if(!result.ok){toast([result.error||"Could not save the slot change.",result.action].filter(Boolean).join(" "),"err",9000);reload();return;}
      toast(result.replanned?"Machine plan updated.":"Assignment released. Review planning data to re-plan.","ok");
      setForm(old=>({...old,key:"",note:""}));reload();onSaved();C();
    }finally{setBusy(false);}
  };
  const actions=[["move","Move to a free batch"],["assign","Assign an unplanned lot"],["replace","Replace a scheduled lot"],["swap","Swap two scheduled lots"],["hold","Hold a lot"],["release","Release an assignment or hold"]];
  return i("details",{class:"card pad mb12 noprint",open,onToggle:e=>setOpen(e.currentTarget.open),children:[
    i("summary",{children:"Manual machine slots"}),
    open&&i("div",{class:"col gap8 mt8",children:[
      error?i(PlanRequestError,{message:error,retry:reload}):!data?i(T,{}):i("form",{class:"col gap8",onSubmit:save,children:[
        data.stale&&i(V,{kind:"warn",children:"Generate a verified production plan before editing batches."}),
        ...(data.slots||[]).filter(x=>x.status==="conflict").map(x=>i(V,{kind:"warn",children:x.reason},x.key)),
        i("div",{class:"row wrap gap8",children:[
          i(N,{label:"Slot action",children:i("select",{class:"input",value:form.action,onChange:e=>setForm(old=>({...old,action:e.target.value,key:""})),children:actions.map(([v,t])=>i("option",{value:v,children:t},v))})}),
          form.action!=="release"&&i(N,{label:"Find a lot",children:i("input",{class:"input",value:search,onInput:e=>setSearch(e.target.value),placeholder:"Lot, Order ID, fabric or colour"})}),
          i(N,{label:"Lot to change",children:i("select",{class:"input",required:true,value:form.key,onChange:e=>field("key",e.target.value),children:[i("option",{value:"",children:"Select a lot"}),...choices.map(l=>i("option",{value:l.key,children:l.ids?[l.ref||"Unplanned",l.ids,l.colour,R(l.kg)+" kg"].join(" · "):[l.hold?"Held lot":I(l.day,"dd-mmm")+" "+l.mc+" B"+l.batch,l.note].join(" · ")},l.key))]})})
        ]}),
        needsSlot&&selectedLot?.club&&!availableMachines.length&&i(V,{kind:"warn",children:selectedLot.club.reason}),
        needsSlot&&i("div",{class:"row wrap gap8",children:[
          i(N,{label:"Working date",children:i("input",{class:"input",type:"date",required:true,value:form.day,onInput:e=>field("day",e.target.value)})}),
          i(N,{label:"Target machine",children:i("select",{class:"input",required:true,value:form.mc,onChange:e=>setForm(old=>({...old,mc:e.target.value,batch:""})),children:[i("option",{value:"",children:"Select a machine"}),...availableMachines.map(m=>i("option",{value:m.name,children:m.name},m.name))]})}),
          i(N,{label:"Batch number",children:i("input",{class:"input",type:"number",min:1,max:data.machines.find(m=>m.name===form.mc)?.batches,required:true,value:form.batch,onInput:e=>field("batch",e.target.value)})})
        ]}),
        i(N,{label:"Reason for change",children:i("input",{class:"input",required:true,maxLength:300,value:form.note,onInput:e=>field("note",e.target.value)})}),
        i(U,{kind:"primary",type:"submit",disabled:busy||!data.planId||(data.stale&&form.action!=="release"),children:busy?"Saving…":"Save slot change"})
      ]})
    ]})
  ]});
}
const TIER_NAMES={P3:"Verified carry, then unissued physical opening batches",P4:"Eligible re-dye / metres short / replacement",P5:"Normal ERP orders and Jobwork (priority 1-4, required date)"};
function TierOrderEditor({value,disabled,onChange}) {
  const list=value?.[0]==="P2"?value.slice(1):["P3","P4","P5"];
  const move=(k,d)=>{const n=list.slice(),j=k+d;if(j<0||j>=n.length)return;[n[k],n[j]]=[n[j],n[k]];onChange(["P2",...n]);};
  return i("div",{class:"col gap4 tier-order",children:[
    i("div",{class:"small bold",children:"Scheduling priority (top first)"}),
    i("div",{class:"tiny muted",children:"Planning can reorder P3, P4 and P5."}),
    i("ol",{class:"tier-list",children:[
      i("li",{class:"muted small",children:"P0 Issued and occupied commitments (fixed)"}),
      i("li",{class:"muted small",children:"P1 Approved merchandiser DYE ON dates (fixed)"}),
      i("li",{class:"muted small",children:"P2 Approved merchandiser FIRST (earliest eligible capacity)"}),
      ...list.map((t,k)=>i("li",{class:"small",children:i("div",{class:"row gap8",children:[i("span",{class:"grow",children:`${t} ${TIER_NAMES[t]||""}`}),!disabled&&i(U,{size:"sm",kind:"ghost",disabled:k===0,"aria-label":`Move ${t} up`,onClick:()=>move(k,-1),children:"↑"}),!disabled&&i(U,{size:"sm",kind:"ghost",disabled:k===list.length-1,"aria-label":`Move ${t} down`,onClick:()=>move(k,1),children:"↓"})]})},t))
    ]})
  ]});
}
'''
replace_once('function DirectProductionPanel({data,reload}) {',components+'function DirectProductionPanel({data,reload}) {')

# Dye-house closing: order lines under each lot card (editable for planning / dye house, read-only otherwise).
replace_once('''            ),
      ],
    },
    void 0,
    !0,
    void 0,
    this,
  );
}
var ko = ''','''            ),
        i(LotOrderLines,{l:p,day:a,canEdit:o&&!locked,reasons:r,onSaved:n,closingBlocked,base:{lots:m,remarks:w,dyedOn:dd,dyedTime,actualMachine,bunchOn:bo,bunchTo:bt,expectedAt:c.at||0}}),
      ],
    },
    void 0,
    !0,
    void 0,
    this,
  );
}
var ko = ''')

# Finishing: the dialog opens order by order for shared lots / lots already finished that way; one lot keeps the short form.
replace_once('''            fo,
            {
              x: l,''','''            FinishLotDialog,
            {
              x: l,''')
replace_once('function fo({ x: p, tol: a, onClose: o, onSaved: r }) {','function fo({ x: p, tol: a, onClose: o, onSaved: r, onByOrder }) {')
replace_once('''                class: "ink2",
                children: [
                  p.colour,
                  " - ",
                  p.fabric,
                  " - ",
                  R(p.kg),
                  " kg dyed ",''','''                class: "ink2",
                children: [
                  p.colour,
                  " - ",
                  p.fabric,
                  " - ",
                  R(p.kg),
                  " kg dyed ",''')
fo_start=s.index('function fo({ x: p, tol: a, onClose: o, onSaved: r, onByOrder }) {')
note_at=s.index('placeholder: "e.g. heavy quality, shrinkage",',fo_start)
# after the Note field (end of the dialog body) offer the order-wise form
end_marker='''          ],
        },
        void 0,
        !0,
        void 0,
        this,
      ),
    },
    void 0,
    !1,
    void 0,
    this,
  );
}
var xp = {'''
at=s.index(end_marker,note_at)
if s.count(end_marker)!=1: raise SystemExit('p29 finishing dialog end not unique')
s=s[:at]+'            onByOrder&&i(U,{size:"sm",kind:"ghost",onClick:onByOrder,children:"Hold, Closed, Re-process or per order? Finish order by order"}),\n'+s[at:]

# Same file-back control: order-line Excel (v10.10 DYE_HOUSE / FINISHING) next to the lot workbook; one upload for both.
replace_once('i(x,{href:url+".xlsx",children:"Download editable Excel"}),','i(x,{href:url+".xlsx",children:"Download editable Excel"}),(kind==="closing"||kind==="finishing")&&i(x,{href:url+"/lines.xlsx",children:kind==="closing"?"Download Dyehouse Closing Excel (order lines: Done / Part done / Not done / Hold / Closed)":"Download order-line Excel (FINISHING: order-wise metres)"}),')
replace_once('kind==="closing"&&i("p",{class:"small muted",children:"After uploading, review actuals and Send to Planning. Shared partial batches may require the on-screen allocation form."})','(kind==="closing"||kind==="finishing")&&i("p",{class:"small muted",children:kind==="closing"?"Upload either Excel here. When every lot of the day has a status the day goes to planning automatically; otherwise Send to Planning sends the lots closed so far.":"Upload either Excel here. Lots shared by several orders are finished order by order (order-line Excel or Finished)."})')

# Issue: fixed DYE ON dates the day cannot keep, approved here before issue.
replace_once('  let m = r.issue;', '''  if (!r.issue && r.draft) return i("div",{class:"col gap12",children:[
    i(V,{kind:"warn",children:"Production verification required. Review the planning data before issuing this draft."}),
    i("a",{class:"btn outline small",href:"#/nath",children:"Planning Data"}),
    i(FixedDateTable,{list:r.draft.fixedDateConflicts,canEdit:g,onChanged:retry})
  ]});
  let m = r.issue;''')
replace_once('i(OpeningWorkloadReview,{data:m}),','i(OpeningWorkloadReview,{data:m}),i(FixedDateTable,{list:r.draft?.fixedDateConflicts||m.fixedDateConflicts||[],canEdit:g&&!m.issued,onChanged:retry}),')

# Pre-plan page: merchandiser requests (scoped) and planning decisions on top of the approved pre-plan list.
replace_once('preplan: { t: "Pre-plan", i: "pin", c: rr },','preplan: { t: "Pre-plan", i: "pin", c: PrePlanWorkspace },')

# Search: final fabric closure of the orders found.
replace_once('''  let h = !r.lines.length && !r.lots.length && !r.tracker.length;
  return i(
    "div",
    {
      class: "col gap16",
      children: [''','''  let h = !r.lines.length && !r.lots.length && !r.tracker.length;
  return i(
    "div",
    {
      class: "col gap16",
      children: [
        i(ClosurePanel,{closures:r.closures}),''')

# Calendar: rolling horizon - next 7 / 14 (default) / 30 working days or the whole draft.
replace_once('          i("div",{class:"grow",children:[i("h2",{children:"Saved machine plan"})','          i("div",{class:"grow",children:[i("h2",{children:r.draftOnly?"Draft machine plan":"Saved machine plan"})')
at=s.index('        i(\n          "div",\n          {\n            class: "card pad mb12",',s.index('function SavedMachinePage({ user: p, route: a })'))
s=s[:at]+'        p.role==="planner"&&!r.issued&&i(ManualSlotEditor,{day:f.date,onSaved:retry}),\n'+s[at:]
replace_once('''function cr() {
  let { data: p } = B("/api/plan/calendar");''','''function cr() {
  let [horizon,setHorizon]=Z("14"), { data: p, error, reload } = B("/api/plan/calendar?days="+horizon,[horizon]);
  if(error)return i(PlanRequestError,{message:error,retry:reload});''')
replace_once('''            class: "row wrap gap16 small ink2",
            children: [
              i(
                "span",
                {
                  children: [
                    "Machine capacity ",''','''            class: "row wrap gap16 small ink2",
            children: [
              p.draftOnly&&i("span",{class:"bold",children:"Draft · production verification required"}),
              i("label",{class:"row gap8",children:["Show",i("select",{class:"input",value:horizon,"aria-label":"Plan horizon",onChange:e=>setHorizon(e.target.value),children:[["7","Next 7 working days"],["14","Next 14 working days"],["30","Next 30 working days"],["all","Whole draft"]].map(([v,t])=>i("option",{value:v,children:t},v))}),p.horizon?.available?i("span",{class:"muted",children:`(draft covers ${p.horizon.available} working days)`}):null]}),
              i(
                "span",
                {
                  children: [
                    "Machine capacity ",''')

# Settings: scheduling tier order (planning / admin only; the server validates P2-P5 once each).
at=s.index('checked: n.skipClosed,')
lab=s.rindex('''              i(
                "label",''',0,at)
s=s[:lab]+'              i(TierOrderEditor,{value:n.tierOrder,disabled:h,onChange:v2=>l("tierOrder",v2)}),\n'+s[lab:]
p.write_text(s,encoding='utf8')
