from pathlib import Path
import sys
p=Path(sys.argv[1]);s=p.read_text(encoding='utf-8');a=s.index('function DirectProductionPanel(');b=s.index('function NathPage(',a)
part=s[a:b]
def rep(old,new):
 global part
 assert old in part,old[:100]
 part=part.replace(old,new,1)
# compact daily screen, use the same server endpoints and sync once per generate.
rep('  const forecastReady=', '''  const unverified=[...(!ready.opening&&ready.openingMode!=="capacity"&&opening?.committed&&opening?.count>0&&!opening.reportAsOf?[{module:"jobcards",snapshot:opening,label:"Open Job Cards"}]:[]),...(!manualStock&&stockImport?.snapshotId&&stockImport.count>0&&!stockImport.reportAsOf?[{module:stockModule,snapshot:stockImport,label:"Greige Stock"}]:[])];
  const snapshotLabel=(x)=>x?.reportDateBasis==="confirmed-at-import"?`Confirmed import baseline · ${x.reportAsOf}`:x?.reportAsOf||"Saved report";
  const forecastReady=''')
# one user-initiated action for both saved reports, optional exact date remains in settings drawer.
rep('  const generate=async()=>{','  const generate=async(confirmSaved=false)=>{')
rep('    try{const q=await L("/api/nath/pendency/generate",{});', '''    try{
      if(confirmSaved){
        for(const item of unverified){
          const q=await L("/api/nath/verify-snapshot-date",{module:item.module,snapshotId:item.snapshot.snapshotId,baseline:"confirmed-at-import",confirmed:true});
          if(!q.ok)throw new Error(q.error||"Could not verify "+item.label);
        }
      }
      const q=await L("/api/nath/pendency/generate",{});''')
rep('}catch(e){setError(e.message);}finally{setBusy("");}\n  };\n  const scope=', '}catch(e){setError(e.message);C();await reload();}finally{setBusy("");}\n  };\n  const scope=')
rep('  const canRun=', '''  const confirmAndGenerate=()=>{
    if(busy||!forecastReady)return;
    if(!unverified.length)return generate();
    if(window.confirm("Confirm saved reports for production:\\n"+unverified.map(x=>x.label+" · imported "+String(x.snapshot.at||"").slice(0,10)).join("\\n")+"\\n\\nOnly confirm if each complete report reflected the actual stock/open work at its import, and all subsequent outside changes are reconciled. A missing printed date is not proof of this. Cancel generates a draft without approving these reports."))return generate(true);
    return generate();
  };
  const canRun=''')
# Remove status variables for the old three-column layout.
start=part.index('  const stockStatus=');end=part.index('  return i("section",{class:"card full-pendency-quick',start)
part=part[:start]+part[end:]
# replace whole render (retain existing settings/manual stock functionality)
a2=part.index('  return i("section",{class:"card full-pendency-quick');
part=part[:a2]+'''  const shortOpening=capacityActive?"Approved capacity":opening?.committed?(opening.reportAsOf?snapshotLabel(opening):"Saved · confirmation needed"):"Not imported";
  const shortStock=manualStock?(files.G?.name||"Not uploaded"):stockImport?.snapshotId?(stockImport.reportAsOf?snapshotLabel(stockImport):"Saved · confirmation needed"):"Not imported";
  const actualErrors=[...new Set([ready.openingError,ready.stockError,ready.stockSyncError,ready.error].filter(Boolean).filter(m=>!/Synchronize .* on Generate/i.test(m)))];
  return i("section",{class:"card full-pendency-quick direct-workspace simple-workspace",children:[
    i("div",{class:"hd",children:[i("h3",{class:"grow",children:"Create dyeing plan"}),i("a",{class:"btn ghost small",href:"#/settings",children:"Machine settings"})]}),
    i("div",{class:"bd col gap12",children:[
      i("div",{class:"simple-plan-main",children:[
        i("div",{class:"col gap8",children:[i("strong",{children:"Order Pendency"}),i("div",{class:"small muted",children:failed.pendency?"Upload failed. Choose the correct report.":forecastReady?`Saved · ${files.P?.report_date||"ERP report"}`:"Upload the complete Customer Wise Order Pendency"}),i(Ii,{label:forecastReady?"Upload new Pendency":"Upload Pendency",accept,multiple:false,busy:busy==="pendency"?"Uploading…":busy?"Please wait…":"",onFiles:f=>upload("pendency",f)})]}),
        i("div",{class:"col gap8 simple-plan-cta",children:[i(U,{kind:"primary",icon:"repeat",disabled:!!busy||!forecastReady,onClick:confirmAndGenerate,children:busy==="planning"?"Generating…":"Generate / Re-plan"}),i("div",{role:"status",class:"small muted",children:canIssue?"Saved machine plan ready for issue.":forecastReady?"Uses saved data and syncs NathColor automatically.":"Upload Pendency to start."}),canIssue&&i("a",{class:"btn outline",href:"#/machine",children:"Open Machine Plan"})]})
      ]}),
      i("div",{class:"simple-input-summary",children:[
        status("Open Job Cards",capacityActive||!!(opening?.committed&&opening.reportAsOf),shortOpening,capacityActive?null:i("a",{class:"btn ghost small",href:"/imports/job-cards-opening",target:"_top",children:opening?.committed?"Update report":"Import report"}),capacityActive?"Approved":opening?.committed?(opening.reportAsOf?"Saved":"Confirm once"):"Missing"),
        status("Greige Stock"+(ready.stockUnit?" · "+ready.stockUnit:""),!!ready.stock,shortStock,manualStock?i(Ii,{label:"Upload Greige Stock",accept,multiple:false,busy:busy?"Please wait…":"",onFiles:uploadStock}):stockModule?i("a",{class:"btn ghost small",href:stockUrl,target:"_top",children:stockImport?.snapshotId?"Update stock":"Import stock"}):i("div",{class:"small muted",children:"Configure the physical stock unit once in the backend."}),ready.stock?"Saved":stockImport?.snapshotId&&!stockImport.reportAsOf?"Confirm once":"Review")
      ]}),
      error&&i(V,{kind:"warn",children:error}),
      !error&&!busy&&forecastReady&&!canRun&&actualErrors.length>0&&i("div",{class:"simple-review",children:[i("strong",{children:unverified.length?"Saved reports need a one-time confirmation":"Production review needed"}),i("div",{class:"small muted",children:unverified.length?"Generate / Re-plan will offer confirmation. You can still generate a draft without approval.":actualErrors[0]}),!unverified.length&&ready.nextAction?.kind==="closing"&&i("a",{class:"btn outline small",href:"#/closings",children:"Complete closing"}),!unverified.length&&ready.nextAction?.kind==="setup"&&i("a",{class:"btn outline small",href:"#/settings/erp",children:"Review existing production"})]}),
      i("details",{class:"simple-more",children:[i("summary",{children:"Data details & manual options"}),i("div",{class:"col gap8",children:[
        i("div",{class:"small muted",children:"Update a saved report only when demand, stock or outside production changes."}),
        ...actualErrors.map(message=>i("div",{class:"small muted",children:message},message)),
        ...unverified.map(item=>i("div",{class:"col gap4",children:[i("strong",{children:item.label+" — use original ERP date if known"}),dateAction(item.module,item.snapshot)]},item.module)),
        i("div",{class:"row wrap gap8",children:[i(U,{kind:"outline",icon:"repeat",disabled:!!busy,onClick:take,children:busy==="sync"?"Synchronizing…":manualStock?"Use NathColor stock":"Sync data now"}),i("a",{class:"btn outline",href:"/stock/greige",target:"_top",children:"View Greige Stock"}),i("a",{class:"btn outline",href:"#/settings/erp",children:"Production setup"}),ready.nextAction?.kind==="closing"&&i("a",{class:"btn outline",href:"#/closings",children:"Complete closing"})]})
      ]})]})
    ]})
  ]});
}
'''
s=s[:a]+part+s[b:]
# Draft shows one actionable production message rather than repeated warnings.
old='''    i(V,{kind:"warn",children:"Draft only. Stock and existing production load are not fully verified. Unallocated slots are not confirmed free machines."}),
    demand.productionReason&&i("details",{class:"machine-review",children:[i("summary",{children:"Why production issue is blocked"}),i("div",{class:"small muted",children:demand.productionReason})]}),
    demand.productionAction?.kind==="setup"&&i("div",{class:"production-next-action",children:[i("a",{class:"btn outline",href:"#/settings/erp",children:"Resolve production readiness"})]}),
    demand.productionAction?.kind==="closing"&&i("a",{class:"btn outline",href:"#/closings",children:"Complete production closing"}),'''
new='''    i("div",{class:"simple-review",children:[i("strong",{children:"Preview only — production not yet released"}),i("div",{class:"small muted",children:demand.productionReason||"Verify stock and existing work before issue. Unallocated slots are not confirmed free."}),i("a",{class:"btn outline small",href:demand.productionAction?.kind==="closing"?"#/closings":"#/nath",children:demand.productionAction?.kind==="closing"?"Complete closing":"Complete planning data"})]}),'''
assert old in s;s=s.replace(old,new,1)
p.write_text(s,encoding='utf-8')
