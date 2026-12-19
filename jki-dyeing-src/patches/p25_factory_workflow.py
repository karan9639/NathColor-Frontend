from pathlib import Path
import sys
p=Path(sys.argv[1]);s=p.read_text()
def rep(a,b):
 global s
 assert a in s,a[:120]
 s=s.replace(a,b,1)
start=s.index('  const stockModule=ready.stockUnit',s.index('function DirectProductionPanel'))
end=s.index('  const verifyDate=',start)
s=s[:start]+'''  const stockSources=(ready.stockSources||[]).map(source=>({...source,snapshot:(data.imports||[]).find(x=>x.module===source.module),url:source.module==="u3-stock"?"/imports/greige-stock-u3":"/imports/greige-stock-u2"}));
  const stockModule=stockSources[0]?.module||"";
  const stockUrl=stockSources[0]?.url||"/stock/greige";
'''+s[end:]
start=s.index('  const unverified=',start);end=s.index('  const snapshotLabel=',start)
s=s[:start]+'''  const unverified=[...(!ready.opening&&ready.openingMode!=="capacity"&&opening?.committed&&opening?.count>0&&!opening.reportAsOf?[{module:"jobcards",snapshot:opening,label:"Open Job Cards"}]:[]),...(!manualStock?stockSources.filter(x=>x.snapshot?.snapshotId&&x.snapshot.count>0&&!x.snapshot.reportAsOf).map(x=>({module:x.module,snapshot:x.snapshot,label:"Greige Stock "+x.unit})):[])];
'''+s[end:]
start=s.index('  const canConfirmStock=',start);end=s.index('  };',start)+5
s=s[:start]+'''  const confirmableStocks=manualStock?[]:stockSources.filter(x=>x.snapshot?.snapshotId&&x.snapshot.stockComplete===false&&x.snapshot.retainedStockCount===0&&!!x.snapshot.reportAsOf);
  const canConfirmStock=confirmableStocks.length>0;
  const confirmStock=async(source)=>{
    if(!source||busy)return;
    setBusy("verify-stock");setError("");
    try{const q=await L("/api/nath/confirm-stock-complete",{module:source.module,snapshotId:source.snapshot.snapshotId,confirmed:true});if(!q.ok)throw new Error(q.error);toast(source.unit+" stock completeness confirmed. Generate / Re-plan next.","ok");}catch(e){setError(e.message);}finally{C();await reload();setBusy("");}
  };'''+s[end:]
start=s.index('  const shortStock=',start);end=s.index('\n',start)
s=s[:start]+'''  const shortStock=manualStock?(files.G?.name||"Not uploaded"):stockSources.filter(x=>x.included).map(x=>x.unit).join(" + ")||"No verified stock source";'''+s[end:]
start=s.index('        status("Greige Stock"',start);end=s.index('\n      ]}),',start)
s=s[:start]+'''        status("Greige Stock"+(ready.stockUnit?" · "+ready.stockUnit:""),!!ready.stockSynced,shortStock,manualStock?i(Ii,{label:"Upload Greige Stock",accept,multiple:false,busy:busy?"Please wait…":"",onFiles:uploadStock}):i("div",{class:"col gap8",children:stockSources.map(x=>i("div",{class:"col gap4",children:[i("div",{class:"row wrap gap8",children:[i("strong",{class:"grow small",children:x.unit}),i("span",{class:x.included?"direct-ready":"direct-missing",children:x.included?"Included":"Not included"}),i("a",{class:"btn ghost small",href:x.url,target:"_top",children:x.snapshot?.snapshotId?"Update":"Import"})]}),i("div",{class:"small muted",children:x.included?snapshotLabel(x.snapshot):x.error||"Not imported"})]},x.module))}),ready.stockSynced?"Verified":ready.stock?"Saved · sync pending":"Review")'''+s[end:]
start=s.index('      canConfirmStock&&i(',start);end=s.index('\n      unverified.length',start)
s=s[:start]+'''      ...confirmableStocks.map(x=>i("div",{class:"simple-review col gap8",children:[i("strong",{children:x.unit+" stock saved — confirm completeness once"}),i("div",{class:"small",children:`${x.snapshot.count} items saved. Confirm only if these represent all current stock of ${x.unit} as of the saved report date.`}),i(U,{kind:"outline",disabled:!!busy,onClick:()=>confirmStock(x),children:busy==="verify-stock"?"Confirming…":"Confirm saved "+x.unit+" report is complete"}),i("a",{class:"small",href:"/stock/greige",target:"_top",children:"Check saved stock balances"})]},x.module)),'''+s[end:]
rep('children:"Order Pendency"}),i("div",{class:"small muted",children:failed.pendency?', 'children:"Order Pendency · U-2"}),i("div",{class:"small muted",children:failed.pendency?')
# legacy fallback no longer offers other units in this U-2 workflow
rep('... ["U-1","U-2","U-3"]','... ["U-2"]') if '... ["U-1","U-2","U-3"]' in s else None
s=s.replace('...["U-1","U-2","U-3"].map(unit=>','...["U-2"].map(unit=>')
s=s.replace('Same base lot + CLUB + mapped fabric and exact colour suggests a group. This is not proof of a shared bath. Verify only genuine physical groups; no guessed shade conversion.','Same base Manual Lot (for example 4037/1, 4037/2), matching fabric and exact colour suggests a group. Confirm only members that physically share one bath within machine capacity. Split lots can run separately.')
p.write_text(s)
