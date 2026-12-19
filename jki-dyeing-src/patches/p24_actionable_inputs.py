"""Final React-port patch for dated workbook selection and actionable readiness."""
from pathlib import Path
import sys
p=Path(sys.argv[1]);s=p.read_text(encoding='utf-8')
def rep(a,b):
 global s
 assert a in s,a[:120]
 s=s.replace(a,b,1)
rep('async function zi(p, a, reportDate = "") {','async function zi(p, a, reportDate = "", unit = "") {')
rep('...(reportDate ? {"x-erp-report-date":reportDate} : {}),','...(reportDate ? {"x-erp-report-date":reportDate} : {}),\n          ...(unit ? {"x-erp-unit":unit} : {}),')
# Today: a draft can be opened independently of a saved production schedule.
rep('if (o.nath?.ordersFrom === "upload" && o.nath.readiness?.error) g.push(["warn", o.nath.readiness.error, "#/nath"]);','''if (o.nath?.ordersFrom === "upload") {
    const readiness=o.nath.readiness||{};
    const messages=[[readiness.stockError,"#/nath"],[readiness.openingDetail||readiness.openingError,"#/settings/erp"],[readiness.stockSyncError,"#/nath"]];
    if(!messages.some(([m])=>m)&&readiness.error)messages.push([readiness.error,"#/nath"]);
    const seen=new Set();for(const [message,route] of messages)if(message&&!seen.has(message)&&!/Synchronize .* on Generate/i.test(message)){seen.add(message);g.push(["warn",message,route]);}
  }''')
rep('"Open Job Cards: not synchronized",','o.nath?.openingImport?.committed ? (o.nath.readiness?.openingDetail ? "Open Job Cards: imported · reconciliation needed" : "Open Job Cards: saved · sync on Generate") : "Open Job Cards: import required",')
rep('children: "No saved production plan yet.",','children: o.nath?.readiness?.forecast ? "Draft available from saved Pendency. Production plan is not released yet." : "Upload Order Pendency to start planning.",')
rep('onClick: () => ci("/machine"),\n                              disabled: !h,\n                              children: "Machine plan",','onClick: () => ci(h?"/machine":"/machine/draft"),\n                              disabled: !h&&!o.nath?.readiness?.forecast,\n                              children: h?"Machine plan":"View draft",')
rep('{ class: "st muted", children: "Plan first." },','{ class: "st muted", children: o.nath?.readiness?.forecast ? "Draft only. Resolve production items in Planning Data, then Generate / Re-plan." : "Upload Pendency and generate a plan." },')
rep('{ class: "muted", children: "No plan yet." },','{ class: "col gap8", children: o.nath?.readiness?.forecast ? [i("div",{class:"muted",children:"Forecast available. A saved production plan is required for issue."}),i("a",{class:"btn outline small",href:"#/machine/draft",children:"View draft quantities"})] : "No Pendency saved yet." },')
# Direct workspace: maintain previous saved report on errors; select unit only when genuinely absent.
rep('const toast=u(),[busy,setBusy]=Z(""),[error,setError]=Z(""),[failed,setFailed]=Z({}),[dates,setDates]=Z({});','const toast=u(),[busy,setBusy]=Z(""),[error,setError]=Z(""),[failed,setFailed]=Z({}),[dates,setDates]=Z({}),[pendingP,setPendingP]=Z(null),[pendingUnit,setPendingUnit]=Z("");')
rep('  const upload=async (kind,selected)=>{\n    if(!selected?.[0]||busy)return;\n    setBusy("pendency");setError("");\n    try{const q=await zi("/api/nath/pendency/full-activate",selected[0]);if(!q.ok)throw new Error(q.error);setFailed({});toast("Order Pendency saved.","ok");C();await reload();}catch(e){setFailed({pendency:true});setError(e.message||"Import failed. Previous report retained.");}finally{setBusy("");}\n  };','''  const upload=async (kind,selected,confirmedUnit="")=>{
    if(!selected?.[0]||busy)return;
    setBusy("pendency");setError("");setPendingP(null);
    try{
      const q=await zi("/api/nath/pendency/full-activate",selected[0],"",confirmedUnit);
      if(q.requiresUnit){setPendingP({file:selected[0],stats:q.stats,date:q.reportDate});setPendingUnit("");setFailed({pendency:true});return;}
      if(!q.ok)throw new Error(q.error);
      setFailed({});toast(`Order Pendency saved${q.stats?.sheet?" · "+q.stats.sheet:""} · ${q.stats?.orders??""} orders`,"ok");C();await reload();
    }catch(e){setFailed({pendency:true});setError(e.message||"Import failed. Previous report retained.");}finally{setBusy("");}
  };
  const canConfirmStock=!manualStock&&stockImport?.snapshotId&&stockImport.stockComplete===false&&stockImport.retainedStockCount===0&&!!stockImport.reportAsOf;
  const confirmStock=async()=>{
    if(!canConfirmStock||busy)return;
    setBusy("verify-stock");setError("");
    try{const q=await L("/api/nath/confirm-stock-complete",{module:stockModule,snapshotId:stockImport.snapshotId,confirmed:true});if(!q.ok)throw new Error(q.error);toast("Stock completeness confirmed. Generate / Re-plan next.","ok");}catch(e){setError(e.message);}finally{C();await reload();setBusy("");}
  };''')
# No mandatory confirmation modal on each generate. Dates only if needed and deliberately verified below.
start=s.index('  const confirmAndGenerate=()=>{',s.index('function DirectProductionPanel('));end=s.index('  const canRun=',start)
s=s[:start]+'''  const confirmAndGenerate=()=>{if(!busy&&forecastReady)return generate();};
'''+s[end:]
rep('failed.pendency?"Upload failed. Choose the correct report.":forecastReady?`Saved · ${files.P?.report_date||"ERP report"}`','failed.pendency?(pendingP?"Confirm the source unit for the new workbook.":"New upload not saved. Previous report retained."):forecastReady?`Saved · ${files.P?.report_date||"ERP report"}`')
rep('"Upload Pendency to start."}),canIssue','failed.pendency&&(ready.forecast??ready.pendency)?"Use the previous saved Pendency below, or correct the new upload.":"Upload Pendency to start."}),canIssue')
rep('      i("div",{class:"simple-input-summary",children:[','''      pendingP&&i("div",{class:"simple-review col gap8",children:[
        i("strong",{children:"Latest worksheet selected"}),i("div",{class:"small",children:`${pendingP.file.name} · ${pendingP.stats?.sheet||"Report"} · ${pendingP.date} · ${pendingP.stats?.orders} orders. Older worksheets will not be combined.`}),
        i("div",{class:"small",children:"The Excel file has no production-unit header. Select the actual unit shown by your ERP export; do not guess."}),
        i("div",{class:"row wrap gap8",children:[i("select",{class:"input",value:pendingUnit,disabled:!!busy,onChange:e=>setPendingUnit(e.currentTarget.value),children:[i("option",{value:"",children:"Select production unit"}),...["U-1","U-2","U-3"].map(unit=>i("option",{value:unit,children:unit},unit))]}),i(U,{kind:"primary",disabled:!!busy||!pendingUnit,onClick:()=>upload("pendency",[pendingP.file],pendingUnit),children:"Confirm unit & save latest sheet"}),i(U,{kind:"outline",disabled:!!busy,onClick:()=>{setPendingP(null);setFailed({});setError("");},children:"Cancel"})]})
      ]}),
      i("div",{class:"simple-input-summary",children:[''')
rep('      data.clubReview&&i(ClubReviewPanel,{data,reload}),','''      canConfirmStock&&i("div",{class:"simple-review col gap8",children:[i("strong",{children:"Stock saved — confirm completeness once"}),i("div",{class:"small",children:`${stockImport.count} items saved, no retained old balances. Only confirm if the store verifies that these are all current stock items as of the saved report date. No re-upload or deletion is needed.`}),i(U,{kind:"outline",disabled:!!busy,onClick:confirmStock,children:busy==="verify-stock"?"Confirming…":"Confirm saved report is complete"}),i("a",{class:"small",href:"/stock/greige",target:"_top",children:"Check saved stock balances"})]}),
      unverified.length>0&&i("div",{class:"simple-review col gap8",children:[i("strong",{children:"Missing report dates — confirm only the affected report"}),i("div",{class:"small",children:"You can generate a draft now. For production, use the actual ERP date, not today's upload date."}),...unverified.map(item=>i("div",{class:"col gap4",children:[i("strong",{children:item.label}),dateAction(item.module,item.snapshot)]},item.module))]}),
      data.clubReview&&i(ClubReviewPanel,{data,reload}),''')
rep('onClick:()=>{setFailed({});setError("");},children:"Use previous saved Pendency"','onClick:()=>{setPendingP(null);setFailed({});setError("");},children:"Use previous saved Pendency"')
# Separate blockers, avoid text wall and give actual action.
start=s.index('      !error&&!busy&&forecastReady&&!canRun&&actualErrors.length>0',s.index('function DirectProductionPanel('));end=s.index('      i("details",{class:"simple-more"',start)
s=s[:start]+'''      forecastReady&&!canRun&&i("div",{class:"col gap8",children:[
        ready.stockError&&!canConfirmStock&&i("div",{class:"simple-review",children:[i("strong",{children:"Stock: action required"}),i("div",{class:"small",children:ready.stockError}),stockModule&&i("a",{class:"btn outline small",href:stockUrl,target:"_top",children:"Update stock"})]}),
        (ready.openingDetail||ready.openingError)&&!/Synchronize .* on Generate/i.test(ready.openingError||"")&&i("div",{class:"simple-review",children:[i("strong",{children:"Existing production: action required"}),data.openingReview?.coverage&&i("div",{class:"review-counts",children:[["Missing open references",data.openingReview.coverage.missing],["Allocation conflicts",data.openingReview.coverage.conflicts],["Existing-only orders",data.openingReview.coverage.existingOnly]].map(([label,value])=>i("div",{class:"review-count",children:[i("strong",{children:P(value??0)}),i("span",{class:"small muted",children:label})]},label))}),i("div",{class:"small",children:ready.openingDetail||ready.openingError}),i("div",{class:"small muted",children:"Compare the latest complete same-unit Pendency, Open Job Cards and closure evidence. Existing-only orders are not automatically errors. The last verified production snapshot stays saved."}),i("a",{class:"btn outline small",href:ready.nextAction?.kind==="closing"?"#/closings":"#/settings/erp",children:ready.nextAction?.kind==="closing"?"Complete closing":"Review exact Job Card references"})]}),
        !ready.stockError&&!ready.openingError&&actualErrors.length>0&&i("div",{class:"simple-review",children:[i("strong",{children:"Next action"}),i("div",{class:"small",children:actualErrors[0]})]})
      ]}),
'''+s[end:]
# draft: do not obscure exact reason behind a collapsed details, clear links
rep('i("div",{class:"small",children:demand.productionAction?.kind==="setup"?"Existing work needs reconciliation before production can be issued.":"Verify the required inputs before releasing production."}),i("details",{class:"review-details",children:[i("summary",{children:"View exact reason"}),i("div",{class:"small muted",children:demand.productionReason||"Verify stock and existing work before issue. Unallocated slots are not confirmed free."})]})','i("div",{class:"small",children:demand.productionReason||"Verify stock and existing work before issue. Unallocated slots are not confirmed free."})')
rep('"Review existing production":"Check planning inputs"','"Review existing production":"Resolve stock / planning inputs"')
p.write_text(s,encoding='utf-8')
