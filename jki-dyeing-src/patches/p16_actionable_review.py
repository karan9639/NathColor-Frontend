from pathlib import Path
import sys
p=Path(sys.argv[1]);s=p.read_text(encoding='utf-8')
def rep(a,b):
 global s
 assert a in s,a[:120]
 s=s.replace(a,b,1)
# The draft should navigate directly to the remedy, not loop to Planning Data.
rep('demand.productionAction?.kind==="closing"?"#/closings":"#/nath",children:demand.productionAction?.kind==="closing"?"Complete closing":"Complete planning data"', 'demand.productionAction?.kind==="closing"?"#/closings":demand.productionAction?.kind==="setup"?"#/settings/erp":"#/nath",children:demand.productionAction?.kind==="closing"?"Complete closing":demand.productionAction?.kind==="setup"?"Review existing production":"Check planning inputs"')
rep('i("div",{class:"small muted",children:demand.productionReason||"Verify stock and existing work before issue. Unallocated slots are not confirmed free."})','i("div",{class:"small",children:demand.productionAction?.kind==="setup"?"Existing work needs reconciliation before production can be issued.":"Verify the required inputs before releasing production."}),i("details",{class:"review-details",children:[i("summary",{children:"View exact reason"}),i("div",{class:"small muted",children:demand.productionReason||"Verify stock and existing work before issue. Unallocated slots are not confirmed free."})]})')
# Separate the two legitimate remedies and require a deliberate capacity attestation.
rep('    setBusy("capacity");setError("");','    if(!revoke&&!window.confirm("Confirm only after the supervisor has reserved all outside machine batches and verified net greige stock. This approval does not reconcile missing job cards or split combined lots. Continue?"))return;\n    setBusy("capacity");setError("");')
rep('toast(revoke?"Capacity approval removed.":"Machine pool approved.","ok");C();await reload();','toast(revoke?"Capacity approval removed.":"Machine pool approved. Generate / Re-plan next.","ok");C();await reload();if(!revoke)location.hash="#/nath";')
rep('i("h3",{children:"Production setup"}),i("a",{class:"btn outline",href:"#/settings",children:"Machine settings"})','i("h3",{children:"Review existing production"}),i("a",{class:"btn outline",href:"#/nath",children:"Back to Planning Data"})')
rep('      ready.error&&i(V,{kind:"warn",children:ready.error}),','''      ready.error&&!review&&i(V,{kind:"warn",children:ready.error}),
      direct&&review&&!capacityActive&&i("div",{class:"review-remedy",children:[
        i("h4",{children:"Recommended: reconcile the ERP reports"}),
        i("div",{class:"small",children:"Use complete reports for the same production unit. Include every outstanding order, not only fresh orders. Re-export combined lots with their actual individual KG."}),
        i("div",{class:"review-counts",children:[["Open orders outside pendency",review.coverage?.orphan],["Combined lot rows",review.combinedCount],["Missing references",review.coverage?.missing],["Status conflicts",review.coverage?.conflicts]].map(([name,count])=>i("div",{class:"review-count",children:[i("strong",{children:P(count??0)}),i("span",{class:"small muted",children:name})]},name))}),
        i("div",{class:"row wrap gap8",children:[i("a",{class:"btn primary",href:"#/nath",children:"Upload complete Pendency"}),i("a",{class:"btn outline",href:"/imports/job-cards-opening",target:"_top",children:"Update Open Job Cards"})]})
      ]}),''')
rep('open:!capacityActive&&!ready.opening,children:[','open:!review&&!capacityActive&&!ready.opening,children:[')
rep('"Production capacity"}),','"Alternative: supervisor-cleared capacity"}),')
rep('i("div",{class:"small muted",children:!ready.pendency?"Upload the latest available Pendency before confirming capacity.":"Confirm only supervisor-cleared slots and net stock. Reserve outside work in Machine settings."}),','i("div",{class:"small muted",children:!ready.pendency?"Upload the latest available Pendency before confirming capacity.":"Only use this if outside production is already reserved and stock is net available. Do not use to bypass unresolved work."}),\n          !capacityActive&&i("a",{class:"btn outline small",href:"#/settings",children:"Review machine reservations"}),')
rep('i("summary",{children:"Job Card exceptions"})','i("summary",{children:"Job Card exception details"})')
rep('"Unmatched orders: "+(review.orphanDetails||[]).join(", ")','"Unmatched order IDs (first "+review.orphanDetails.length+" of "+(review.coverage?.orphan??review.orphanDetails.length)+"): "+(review.orphanDetails||[]).join(", ")')
# Do not mark an imported but unreconciled opening as ready, or a stale stock as synced.
rep('status("Open Job Cards",capacityActive||!!(opening?.committed&&opening.reportAsOf),shortOpening','status("Open Job Cards",capacityActive||!!ready.opening,shortOpening')
rep('capacityActive?"Approved":opening?.committed?(opening.reportAsOf?"Saved":"Confirm once"):"Missing"','capacityActive?"Approved":ready.opening?"Verified":opening?.committed?(opening.reportAsOf?(data.openingReview?.error?"Review needed":"Saved · sync pending"):"Confirm once"):"Missing"')
rep('!!ready.stock,shortStock','!!ready.stockSynced,shortStock')
rep('ready.stock?"Saved":stockImport?.snapshotId&&!stockImport.reportAsOf?"Confirm once":"Review"','ready.stockSynced?"Verified":ready.stock?"Saved · sync pending":stockImport?.snapshotId&&!stockImport.reportAsOf?"Confirm once":"Review"')
rep('const actualErrors=[...new Set([ready.openingError,ready.stockError,ready.stockSyncError,ready.error]','const actualErrors=[...new Set([ready.nextAction?.message&&ready.nextAction.kind!=="generate"?ready.nextAction.message:"",ready.openingError,ready.stockError,ready.stockSyncError,ready.error]')
rep('i("div",{class:"small muted",children:unverified.length?"Generate / Re-plan will offer confirmation. You can still generate a draft without approval.":actualErrors[0]}),','i("div",{class:"small",children:unverified.length?"Generate / Re-plan will offer confirmation. You can still generate a draft without approval.":data.openingReview?.coverage?.orphan?`${data.openingReview.coverage.orphan} open order IDs are outside the saved Pendency. Upload the complete same-unit report, or review existing work.`:ready.nextAction?.kind==="setup"?"Reconcile the existing production before issuing lots.":actualErrors[0]}),')
# Failed new upload should not strand a valid earlier saved snapshot; require an explicit reuse click.
rep('      error&&i(V,{kind:"warn",children:error}),\n      !error&&!busy&&forecastReady','      error&&i(V,{kind:"warn",children:error}),\n      failed.pendency&&(ready.forecast??ready.pendency)&&i(U,{kind:"outline",disabled:!!busy,onClick:()=>{setFailed({});setError("");},children:"Use previous saved Pendency"}),\n      !error&&!busy&&forecastReady')
# Short step guide in the screen, no extra daily input.
rep('      i("div",{class:"simple-plan-main",children:[','      i("div",{class:"daily-steps",children:["1. Upload if changed","2. Generate / Re-plan","3. Issue ready lots"].map(label=>i("span",{children:label},label))}),\n      i("div",{class:"simple-plan-main",children:[')
p.write_text(s,encoding='utf-8')
