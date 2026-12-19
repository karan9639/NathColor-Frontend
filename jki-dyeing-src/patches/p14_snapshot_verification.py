from pathlib import Path
import sys
p=Path(sys.argv[1]);s=p.read_text(encoding='utf-8')
a=s.index('function DirectProductionPanel(');b=s.index('function NathPage(',a);part=s[a:b]
def rep(old,new):
 global part
 assert old in part,old[:120]
 part=part.replace(old,new,1)
rep('[failed,setFailed]=Z({});','[failed,setFailed]=Z({}),[dates,setDates]=Z({});')
rep('  const forecastReady=', '''  const stockModule=ready.stockUnit==="U-2"?"u2-stock":ready.stockUnit==="U-3"?"u3-stock":"";
  const stockImport=(data.imports||[]).find(x=>x.module===stockModule);
  const stockUrl=stockModule==="u3-stock"?"/imports/greige-stock-u3":"/imports/greige-stock-u2";
  const verifyDate=async(module,snapshot)=>{
    if(busy||!dates[snapshot.snapshotId]||!snapshot?.snapshotId)return;
    setBusy("verify");setError("");
    try{const q=await L("/api/nath/verify-snapshot-date",{module,snapshotId:snapshot.snapshotId,reportAsOf:dates[snapshot.snapshotId],confirmed:true});if(!q.ok)throw new Error(q.error);setDates(old=>({...old,[snapshot.snapshotId]:""}));toast("ERP date verified. Generate / Re-plan to sync.","ok");}
    catch(e){setError(e.message||"Verification failed.");}finally{C();await reload();setBusy("");}
  };
  const dateAction=(module,snapshot)=>snapshot?.snapshotId&&!snapshot.reportAsOf&&i("div",{class:"col gap8 snapshot-verify",children:[i("label",{class:"small muted",children:["Actual ERP report date (confirm with department)",i("input",{type:"date",class:"input",value:dates[snapshot.snapshotId]||"",disabled:!!busy,onInput:e=>setDates(old=>({...old,[snapshot.snapshotId]:e.currentTarget.value}))})]}),i(U,{kind:"outline",disabled:!!busy||!dates[snapshot.snapshotId],onClick:()=>verifyDate(module,snapshot),children:"Verify saved report date"})]});
  const forecastReady=''')
# capture input value synchronously (React-like event pooled? preact event currentTarget only within handler)
part=part.replace('onInput:e=>setDates(old=>({...old,[snapshot.snapshotId]:e.currentTarget.value}))','onInput:e=>{const value=e.currentTarget.value;setDates(old=>({...old,[snapshot.snapshotId]:value}));}')
# show explicit import date vs synchronized date
rep('capacityActive?null:i("a",{class:"btn outline",href:"/imports/job-cards-opening",target:"_top",children:"Open Job Card imports"}),capacityActive?(ready.error?"Closing required":"Approved"):undefined)', 'capacityActive?null:i("div",{class:"col gap8",children:[opening?.committed&&dateAction("jobcards",opening),i("a",{class:"btn outline",href:"/imports/job-cards-opening",target:"_top",children:"Open Job Card imports"})]}),capacityActive?(ready.error?"Closing required":"Approved"):opening?.committed&&!opening.reportAsOf?"Date unverified":undefined)')
rep('files.G?.report_date||"Not synchronized"','stockImport?.reportAsOf||files.G?.report_date||"Not synchronized"')
rep('i("a",{class:"btn ghost",href:"/stock/greige",target:"_top",children:"View Greige Stock"}),stockStatus)', 'i("div",{class:"col gap8",children:[dateAction(stockModule,stockImport),i("a",{class:"btn outline",href:stockUrl,target:"_top",children:"Import Greige Stock"}),i("a",{class:"btn ghost",href:"/stock/greige",target:"_top",children:"View Greige Stock"})]}),stockImport?.snapshotId&&!stockImport.reportAsOf&&!manualStock?"Date unverified":stockStatus)')
rep('      error&&i(V,{kind:"warn",children:error}),','''      !busy&&!canRun&&forecastReady&&i("div",{class:"col gap8",children:[...new Set([ready.openingError,ready.stockError,ready.stockSyncError].filter(Boolean))].map(message=>i(V,{kind:"warn",children:message},message))}),
      error&&![ready.openingError,ready.stockError,ready.stockSyncError].includes(error)&&i(V,{kind:"warn",children:error}),''')
# display sync blockers even when jobcards fail
rep('if(q.opening?.ok===false)setError(q.opening.error||"Open Job Cards require review.");','if(q.opening?.ok===false)setError([q.opening.error||"Open Job Cards require review.",readiness.stockError||readiness.stockSyncError].filter(Boolean).join(" · "));')
s=s[:a]+part+s[b:];p.write_text(s,encoding='utf-8')
