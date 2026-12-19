# Apply after the native React port; checked-in generated runtime uses the same patch.
from pathlib import Path
import sys
p=Path(sys.argv[1]); s=p.read_text()
def rep(a,b):
 global s
 if s.count(a)!=1: raise RuntimeError(f'Expected one match: {a[:100]} ({s.count(a)})')
 s=s.replace(a,b,1)
rep('function PlanningSetupPanel({data,reload}) {', '''function ClubReviewPanel({data,reload}) {
  const review=data.clubReview, toast=u();
  const [query,setQuery]=Z(""),[results,setResults]=Z([]),[selected,setSelected]=Z({}),[preview,setPreview]=Z(null),[busy,setBusy]=Z(false),[error,setError]=Z("");
  const call=async(body)=>{setBusy(true);setError("");try{const r=await L("/api/nath/pendency/clubs",body);if(!r.ok){const affected=(r.affected||r.details||[]).map(x=>[x.orderId,x.jobCardNo||x.jobCards?.join(", "),x.lot].filter(Boolean).join(" / ")).filter(Boolean);setError([r.error,r.action,affected.length?affected.join(" · "):""].filter(Boolean).join(" "));return null;}return r;}catch(e){setError(e.message);return null;}finally{setBusy(false);}};
  const confirm=async(c)=>{if(!window.confirm("Confirm only if all selected Job Cards physically run in the same dye bath, with compatible material, shade, recipe and process. Original ERP allocations remain separate. Continue?"))return;
    const r=await call({action:"confirm",members:c.members,signature:c.signature,attestation:"physical-batch-verified-v1"});if(r){setPreview(null);setSelected({});toast(r.unchanged?"Verified batch already saved.":"Verified batch saved. Generate plan to allocate it.","ok");C();await reload();}};
  const revoke=async(c)=>{if(!window.confirm("Remove the verified grouping? Already issued groups cannot be changed."))return;const r=await call({action:"revoke",signature:c.signature});if(r){C();await reload();}};
  const approved=new Set((review?.approvals||[]).map(a=>a.signature));
  const rows=c=>i("div",{class:"tablewrap",children:i("table",{class:"t",children:[i("thead",{children:i("tr",{children:["Job Card","Order ID","Manual Lot","Fabric","Colour","KG","Job Card date"].map(h=>i("th",{children:h},h))})}),i("tbody",{children:c.rows.map((r,j)=>i("tr",{children:[r.jobCards.join(", "),r.orderId,r.lot,r.fabric,r.colour,r.kg,r.date?new Date((r.date-25569)*86400000).toISOString().slice(0,10):"Unknown"].map((v,k)=>i("td",{children:String(v??"")},k))},j))})]})});
  const status=(c,active)=>{
    const allocation=c.scheduling, fit=allocation?.machineFit||c.machineFit;
    const labels={scheduled:"Scheduled", "awaiting-allocation":"Awaiting Allocation",held:"On hold",review:"Needs review",committed:"Production committed"};
    const slot=allocation?.nextSlot;
    return i("div",{class:"col gap8",children:[
      i("div",{class:"small",children:active?"Clubbing confirmed":"Compatibility review"}),
      allocation&&i("strong",{children:labels[allocation.state]||"Allocation review"}),
      allocation?.reason&&i("div",{class:"small",children:allocation.reason}),
      allocation?.details?.filter(x=>x.orderId&&(x.reasons?.length||x.reason)).map(x=>i("div",{class:"small muted",children:`Order ${x.orderId} · ${x.reasons?.join(" · ")||x.reason}`},x.orderId)),
      slot&&i("span",{class:"small",children:`${active&&allocation.state==="scheduled"?"Machine slot":"Next available slot"} · ${I(slot.day,"ddd dd-mmm-yyyy")} · ${slot.machine} · Batch ${slot.batch}`}),
      fit&&i("div",{class:"small muted",children:fit.eligible.length?`${fit.provisional?"Preliminary machine fit":"Eligible machines"} · ${fit.eligible.join(", ")}`:"No eligible machine under the current checks"}),
      fit?.machines?.length>0&&i("details",{children:[
        i("summary",{class:"small",children:"Machine eligibility"}),
        ...fit.machines.map(m=>i("div",{class:"small muted",children:`${m.machine} · ${m.capacity} KG · ${m.reasons.join(" · ")||m.availability||"Fits"}`},m.machine))
      ]}),
      active&&allocation?.state!=="committed"&&i("div",{class:"small muted",children:data.readiness?.issueReady?"Production release is reviewed on Issue Plan.":data.readiness?.error||"Generate the plan and verify production inputs before release."}),
      active&&allocation?.state!=="committed"&&i("a",{class:"btn ghost small",href:"#/machine",children:"Machine plan and slot controls"})
    ]});
  };
  const card=(c,active=false)=>i("div",{class:"batch-conflict-card col gap8",children:[
    i("strong",{children:`${c.display} · ${c.fabric} · ${c.colour} · ${c.kg} KG`}),rows(c),status(c,active),
    c.evidence&&(c.evidence.schedule?.length||c.evidence.recipe?.length)?i("details",{children:[i("summary",{children:"ERP scheduling / chemical request evidence"}),...((c.evidence.schedule||[]).map((r,j)=>i("div",{class:"small muted",children:`JC ${r.jobCard} · schedule ${r.schedule} · scheduled Jet ${r.jet||"—"} · ${r.lot||""}`},"s"+j))),...((c.evidence.recipe||[]).map((r,j)=>i("div",{class:"small muted",children:`JC ${r.jobCard} · chemical request Jet ${r.jet||"—"} · register ${r.register||"—"} · page ${r.page||"—"}`},"r"+j)))]}):null,
    active&&c.valid===false&&i(V,{kind:"warn",children:c.reason||"Approval needs review."}),
    !active&&i("div",{class:"small muted",children:"Confirm the shared physical bath, recipe, process and temperature from the Job Cards."}),
    !(active&&c.scheduling?.state==="committed")&&i(U,{kind:"outline",disabled:busy,
      onClick:async()=>{
        if(active){await revoke(c);return;}
        if(c.scheduling){await confirm(c);return;}
        const result=await call({action:"preview",members:c.members});
        if(result)setPreview(result.candidate);
      },children:active?"Remove grouping":c.scheduling?"Confirm clubbing":"Review compatibility"})
  ]},c.signature);
  return i("details",{class:"opening-review",children:[i("summary",{children:`Job Card clubbing · ${(review?.candidates||[]).filter(c=>!approved.has(c.signature)).length} suggested`}),i("div",{class:"col gap8",children:[
    i("div",{class:"small muted",children:`Matching fabric and exact colour suggest a group. Different lot families require Job Card dates within ${review?.policy?.days??3} days and lot bases within ${review?.policy?.rootGap??100}.`}),
    review?.productionError&&i(V,{kind:"warn",children:review.productionError}),
    error&&i(V,{kind:"warn",children:error}),
    preview&&card(preview),
    ...(review?.conflicts||[]).map(c=>i("div",{class:"batch-conflict-card col gap8",children:[i("strong",{children:`Manual Lot ${c.ref} — conflicting source labels`}),i(V,{kind:"warn",children:c.reason}),rows(c)]},c.ref)),
    ...(review?.candidates||[]).filter(c=>!approved.has(c.signature)).map(c=>card(c)),
    ...(review?.approvals||[]).map(c=>card(c,true)),
    i("details",{children:[i("summary",{children:"Find compatible Job Cards (same or different Manual Lots)"}),i("div",{class:"col gap8",children:[
      i("div",{class:"row gap8 wrap",children:[i("input",{class:"input",placeholder:"Job Card, Order ID or Manual Lot",value:query,onChange:e=>setQuery(e.target.value)}),i(U,{kind:"outline",disabled:busy||!query.trim(),onClick:async()=>{const r=await call({action:"search",query});if(r)setResults(r.batches||[]);},children:"Find"})]}),
      ...results.map(b=>i("label",{class:"row gap8",children:[i("input",{type:"checkbox",checked:!!selected[b.id],onChange:e=>{setSelected(old=>{const n={...old};if(e.target.checked)n[b.id]=b;else delete n[b.id];return n;});setPreview(null);}}),i("span",{children:`${b.rows.flatMap(r=>r.jobCards).join(", ")} · ${b.refs.join(", ")} · ${b.rows[0]?.fabric} · ${b.rows[0]?.colour} · ${b.rows.reduce((n,r)=>n+r.kg,0)} KG`})]},b.id)),
      i("div",{class:"small",children:`${Object.keys(selected).length} member batches selected`}),
      ...Object.values(selected).map(b=>i("div",{class:"row gap8",children:[i("span",{class:"grow",children:`${b.rows.flatMap(r=>r.jobCards).join(", ")} · ${b.refs.join(", ")}`}),i(U,{kind:"ghost",onClick:()=>{setSelected(old=>{const n={...old};delete n[b.id];return n;});setPreview(null);},children:"Remove"})]},b.id)),
      i(U,{kind:"outline",disabled:busy||Object.keys(selected).length<2,onClick:async()=>{const r=await call({action:"preview",members:Object.keys(selected)});if(r)setPreview(r.candidate);},children:"Preview selected batch"})
    ]})]})
  ]})]});
}
function PlanningSetupPanel({data,reload}) {''')
# both normal planning data and review page (unique anchors)
rep('error&&i(V,{kind:"warn",children:error}),\n      ready.error&&!review', 'error&&i(V,{kind:"warn",children:error}),\n      direct&&i(ClubReviewPanel,{data,reload}),\n      ready.error&&!review')
rep('error&&i(V,{kind:"warn",children:error}),\n      failed.pendency', 'data.clubReview&&i(ClubReviewPanel,{data,reload}),\n      error&&i(V,{kind:"warn",children:error}),\n      failed.pendency')
rep('`Order ${a.orderId||a.order} · ${a.kg} KG planned`','`Order ${a.orderId||a.order}${a.jobCards?" · JC "+a.jobCards:""}${a.manualLot?" · Lot "+a.manualLot:""} · ${a.kg} KG planned`')
rep('!!review.missingDetails?.length&&i("div",{class:"small muted",children:"Missing refs: "+(review.missingDetails||[]).map(x=>x.orderId+" / "+x.lot).join(", ")}),','!!review.closureHints?.length&&i("details",{children:[i("summary",{children:"Historical closure evidence (review only)"}),...review.closureHints.map(h=>i("div",{class:"small muted",children:`Order ${h.orderId} / ${h.lot}: ${h.evidence.map(e=>`JC ${e.jobCard} · ${e.status} · ${e.kg} KG`).join("; ")}`},h.orderId+"/"+h.lot))]}),\n        !!review.missingDetails?.length&&i("div",{class:"small muted",children:"Missing refs: "+(review.missingDetails||[]).map(x=>x.orderId+" / "+x.lot).join(", ")}),')
p.write_text(s)
