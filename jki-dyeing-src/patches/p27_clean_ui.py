from pathlib import Path
import sys
p=Path(sys.argv[1]);s=p.read_text()
def rep(a,b):
 global s
 assert a in s,a[:160]
 s=s.replace(a,b,1)
rep("import { plannerDestination, plannerHref, PLANNER_BASE } from './navigation.js';", "import { plannerDestination, plannerHref, PLANNER_BASE } from './navigation.js';\nimport { compactStockMessage, issueStatus, uniqueMessages } from '../utils/planner-ui-status.js';")
# Read errors and retry in affected screens (previously infinite loading).
rep('let { data: a } = B("/api/greige"),\n    [o, r] = Z("");\n  if (!a) return i(T, {}, void 0, !1, void 0, this);','let { data: a, error: requestError, reload: retry } = B("/api/greige"),\n    [o, r] = Z("");\n  if (!a) return requestError ? i(PlanRequestError,{message:requestError,retry}) : i(T, {});')
rep('{ data: r } = B("/api/issue"),','{ data: r, error: requestError, reload: retry } = B("/api/issue"),')
a=s.index('function ir({ user: p })');b=s.index('  let m = r.issue;',a)
chunk=s[a:b];assert 'if (!r) return i(T, {}, void 0, !1, void 0, this);' in chunk;s=s[:a]+chunk.replace('if (!r) return i(T, {}, void 0, !1, void 0, this);','if (!r) return requestError ? i(PlanRequestError,{message:requestError,retry}) : i(T, {});')+s[b:]
# Shared compact status presentation. Keeps backend details and issue gate intact.
a=s.index('                    m.stale &&\n',s.index('function ir('));b=s.index('                    !m.issued &&\n                      tk && !direct',a)
s=s[:a]+'''                    !m.issued && i(IssueReviewStatus,{issue:m, direct, blocked, missingStock, shortStock, heldStock, total:b.length}),
'''+s[b:]
# Remove the duplicated stock banner (report remains available via details).
a=s.index('                    !m.issued &&\n                      i(\n                        $p,',s.index('function ir('));b=s.index('                  ],',a)
s=s[:a]+s[b:]
a=s.index('function ir({ user: p })')
s=s[:a]+'''function StockReportDetails({report,sources=[],unit}) {
  return i("details",{class:"clean-details",children:[i("summary",{children:"Stock report details"}),i("div",{class:"col gap8",children:[unit&&i("div",{class:"small muted",children:"Configured stock: "+unit}),...sources.map(x=>i("div",{class:"small",children:[i("strong",{children:x.unit+": "}),x.included?"Verified source":compactStockMessage(x.error)||"Not included"]},x.unit)),i($p,{rep:report,user:{role:"viewer"},compact:true})]})]});
}
function IssueReviewStatus({issue:m,direct,blocked,missingStock,shortStock,heldStock,total}) {
  const st=issueStatus(m), needs=st.blocked||st.stale||(direct&&st.stockPending);
  return i("div",{class:"clean-status col gap8",children:[
    needs&&i("section",{class:"clean-alert",role:"status",children:[i(F,{n:"alert"}),i("div",{class:"grow",children:[i("strong",{children:st.blocked?"Production verification required":st.stockPending?"Stock verification required":"Re-plan required"}),i("div",{class:"small",children:st.primary}),st.stale&&(st.blocked||st.stockPending)&&i("div",{class:"small muted",children:"Re-plan after correcting the inputs."})]}),(st.blocked||st.stockPending)&&i("a",{class:"btn outline small",href:st.route,children:st.label})]}),
    direct&&blocked>0&&i("section",{class:"clean-review-actions",children:[i("div",{class:"grow",children:[i("strong",{children:st.stockPending||st.stale?"Saved stock review":"Stock review"}),i("div",{class:"small muted",children:[`${total-blocked} ready · ${missingStock} unmatched · ${shortStock} short`,heldStock?` · ${heldStock} held`:""]})]}),i("div",{class:"clean-action-row",children:[missingStock>0&&i("a",{class:"btn outline small",href:"/tools/fabric-mapping?scope=issue",children:"Match fabrics"}),shortStock>0&&i("a",{class:"btn outline small",href:"#/greige/short",children:"Greige shortage"})]})]}),
    i("details",{class:"clean-details",children:[i("summary",{children:"Verification details"}),i("div",{class:"col gap8",children:[...st.details.map(text=>i("div",{class:"small muted",children:text},text)),m.partialError&&i("div",{class:"small muted",children:m.partialError}),i(StockReportDetails,{report:m.greigeReport,sources:m.stockSources||[],unit:m.stockUnit})]})]})
  ]});
}
'''+s[a:]
# Avoid multiple disabled production actions when a single explanation is shown; preserve all available actions when allowed.
rep('                            i(\n                              U,\n                              {\n                                kind: direct && blocked && m.partialReady ? "" : "primary big",','                            !(m.stale || m.productionReady===false) && i(\n                              U,\n                              {\n                                kind: direct && blocked && m.partialReady ? "" : "primary big",')
rep('direct && blocked > 0 && m.partialReady > 0 && i(U, {','direct && blocked > 0 && m.partialReady > 0 && !m.stale && m.productionReady!==false && i(U, {')
# Single shortage panel, no duplicate stock report warnings.
a=s.index('        i($p, { rep: a.report, user: p },',s.index('function lo('));b=s.index('        i(\n          "div",',a)
s=s[:a]+'''        i("section",{class:"clean-status col gap8",children:[
          (a.stockSynced===false||!a.report?.ok)&&i("div",{class:"clean-alert",role:"status",children:[i(F,{n:"alert"}),i("div",{class:"grow",children:[i("strong",{children:"Stock verification required"}),i("div",{class:"small",children:a.report?.ok?"Saved shortage preview. Re-plan with current stock before arranging production.":"Verify current stock before calculating shortages."})]}),i("a",{class:"btn outline small",href:"#/nath",children:"Review planning data"})]}),
          a.report?.ok&&a.unmatched?.length>0&&i("div",{class:"clean-review-actions",children:[i("div",{class:"grow",children:[i("strong",{children:a.unmatched.length+" fabrics need matching"}),i("div",{class:"small muted",children:"Unmatched names are excluded from quantity shortages."})]}),i("a",{class:"btn outline small",href:"/tools/fabric-mapping?scope=plan",children:"Match fabrics"})]}),
          i(StockReportDetails,{report:a.report})
        ]}),
'''+s[b:]
# Draft header: single next action, optional saved plan if available.
rep('i("div",{class:"row wrap gap8",children:[i("a",{class:"btn outline",href:"#/nath",children:"Planning Data"}),demand.hasSavedPlan&&i("a",{class:"btn outline",href:"#/machine",children:"Saved production plan"})]})','demand.hasSavedPlan&&i("a",{class:"btn outline",href:"#/machine",children:"Saved production plan"})')
rep('i("div",{class:"simple-review",children:[i("strong",{children:"Preview only — production not yet released"}),i("div",{class:"small",children:demand.productionReason||"Verify stock and existing work before issue. Unallocated slots are not confirmed free."}),i("a",{class:"btn outline small",href:demand.productionAction?.kind==="closing"?"#/closings":demand.productionAction?.kind==="setup"?"#/settings/erp":"#/nath",children:demand.productionAction?.kind==="closing"?"Complete closing":demand.productionAction?.kind==="setup"?"Review existing production":"Resolve stock / planning inputs"})]})','i("div",{class:"clean-alert",role:"status",children:[i(F,{n:"alert"}),i("div",{class:"grow",children:[i("strong",{children:"Draft — not released for production"}),i("div",{class:"small",children:compactStockMessage(demand.productionReason)||"Verify stock and existing work before issue."}),demand.productionReason&&compactStockMessage(demand.productionReason)!==demand.productionReason&&i("details",{class:"clean-details",children:[i("summary",{children:"Details"}),i("div",{class:"small",children:demand.productionReason})]})]}),i("a",{class:"btn outline small",href:demand.productionAction?.kind==="closing"?"#/closings":demand.productionAction?.kind==="setup"?"#/settings/erp":"#/nath",children:demand.productionAction?.kind==="closing"?"Complete closing":demand.productionAction?.kind==="setup"?"Review production":"Review planning data"})]})')
# Planning data: show stock problems in the relevant unit card only, not twice.
rep('children:[i("h3",{class:"grow",children:"Create dyeing plan"}),i("a",{class:"btn ghost small",href:"#/settings",children:"Machine settings"})]','children:[i("h3",{class:"grow",children:"Create dyeing plan"})]')
rep('      i("div",{class:"daily-steps",children:["1. Upload if changed","2. Generate / Re-plan","3. Issue ready lots"].map(label=>i("span",{children:label},label))}),\n','')
rep('x.included?snapshotLabel(x.snapshot):x.error||"Not imported"','x.included?snapshotLabel(x.snapshot):compactStockMessage(x.error)||"Not imported"')
rep('ready.stockError&&!canConfirmStock&&i("div",{class:"simple-review",children:[i("strong",{children:"Stock: action required"}),i("div",{class:"small",children:ready.stockError}),stockModule&&i("a",{class:"btn outline small",href:stockUrl,target:"_top",children:"Update stock"})]})','ready.stockError&&!canConfirmStock&&!stockSources.some(x=>x.error===ready.stockError)&&i("div",{class:"clean-alert",children:[i(F,{n:"alert"}),i("div",{class:"grow",children:[i("strong",{children:"Stock verification required"}),i("div",{class:"small",children:compactStockMessage(ready.stockError)})]})]})')
rep('i("div",{class:"small",children:ready.openingDetail||ready.openingError}),i("div",{class:"small muted",children:"Compare the latest complete same-unit Pendency, Open Job Cards and closure evidence. Existing-only orders are not automatically errors. The last verified production snapshot stays saved."})','i("div",{class:"small",children:"Verify missing references and allocation conflicts. Existing-only orders are not automatically errors."}),i("details",{class:"clean-details",children:[i("summary",{children:"Reconciliation details"}),i("div",{class:"small",children:ready.openingDetail||ready.openingError})]})')
rep('        ...unverified.map(item=>i("div",{class:"col gap4",children:[i("strong",{children:item.label+" — use original ERP date if known"}),dateAction(item.module,item.snapshot)]},item.module)),\n','')
rep('        ...actualErrors.map(message=>i("div",{class:"small muted",children:message},message)),','        ...uniqueMessages(actualErrors).map(message=>i("div",{class:"small muted",children:message},message)),')
# Request failure: don't present a non-2xx response as a successful planner call.
rep('    return await n.json();','    const body=await n.json();\n    if(!n.ok)return {ok:false,error:body?.error||body?.message||(n.status===401?"Session expired. Sign in again.":n.status===403?"You do not have permission for this action.":"Request failed. Try again ("+n.status+").")};\n    return body;')
rep('  const confirmableStocks=manualStock?', '''  const [cutoffTime,setCutoffTime]=Z(""),[cutoffEvidence,setCutoffEvidence]=Z(""),[cutoffConfirmed,setCutoffConfirmed]=Z(false);
  const saveCutoff=async(revoke=false)=>{
    setBusy("stock-cutoff");setError("");
    try{
      const q=await L("/api/nath/verify-stock-pool",revoke?{revoke:true}:{snapshots:ready.stockPool.snapshots,time:cutoffTime,evidence:cutoffEvidence,confirmed:cutoffConfirmed});
      if(!q.ok)throw new Error(q.error);
      setCutoffTime("");setCutoffEvidence("");setCutoffConfirmed(false);C();await reload();
      toast(revoke?"Stock cutoff verification removed.":"Stock cutoff verified. Generate / Re-plan next.","ok");
    }catch(e){setError(e.message);}finally{setBusy("");}
  };
  const confirmableStocks=manualStock?''')
rep('      ...confirmableStocks.map', '''      ready.stockPool&&i("details",{class:"simple-more",children:[
        i("summary",{children:ready.stockPoolVerified?"Combined stock cutoff verified":"Verify common U-2 and U-3 cutoff"}),
        i("div",{class:"col gap8 stock-cutoff",children:ready.stockPoolVerified
          ? [i("div",{class:"small muted",children:ready.stockPool.reportAsOf}),i(U,{kind:"outline",disabled:!!busy,onClick:()=>saveCutoff(true),children:"Revoke verification"})]
          : [i("div",{class:"small",children:"ERP business date "+ready.stockPool.reportAsOf}),
            i("label",{class:"col gap4 small",children:["Cutoff time",i("input",{type:"time",class:"input",value:cutoffTime,onChange:e=>setCutoffTime(e.currentTarget.value)})]}),
            i("label",{class:"col gap4 small",children:["Store evidence reference",i("input",{class:"input",maxLength:300,value:cutoffEvidence,onChange:e=>setCutoffEvidence(e.currentTarget.value)})]}),
            i("label",{class:"row gap8 small",children:[i("input",{type:"checkbox",checked:cutoffConfirmed,onChange:e=>setCutoffConfirmed(e.currentTarget.checked)}),"Both reports share this cutoff. The store has reconciled transfers and posted withdrawals."]}),
            i(U,{kind:"outline",disabled:!!busy||!cutoffTime||cutoffEvidence.trim().length<8||!cutoffConfirmed,onClick:()=>saveCutoff(),children:"Verify stock cutoff"})]})
      ]}),
      ...confirmableStocks.map''')
rep('ready.stockError&&!canConfirmStock&&!stockSources.some', 'ready.stockError&&!ready.stockPool&&!canConfirmStock&&!stockSources.some')
rep('  const scope=data.capacityScope, approval=data.capacityApproval, capacityActive=ready.openingMode==="capacity";','''  const scope=data.capacityScope, approval=data.capacityApproval, capacityActive=ready.openingMode==="capacity";
  const [capacityEvidence,setCapacityEvidence]=Z("");''')
rep('if(!revoke&&!window.confirm("Confirm only after the supervisor has reserved all outside machine batches and verified net greige stock. This approval does not reconcile missing job cards or overlapping lot allocations. Continue?"))return;', 'if(!revoke&&capacityEvidence.trim().length<15)return;')
rep('attestation:"exclusive-pool-v1",exclusive:true','evidence:capacityEvidence.trim(),exclusive:true')
rep('direct&&(ready.pendency||capacityActive)&&i("details",{class:"opening-review capacity-setup"', 'direct&&(ready.isolatedCapacityEligible||capacityActive)&&i("details",{class:"opening-review capacity-setup"')
rep('capacityActive?i(U,{kind:"ghost",disabled:!!busy,onClick:()=>saveCapacity(true),children:"Revoke capacity approval"}):ready.pendency&&scope&&i(U,{kind:"outline",disabled:!!busy,onClick:()=>saveCapacity(),children:"Confirm supervisor-cleared capacity"})',
'''capacityActive?i(U,{kind:"ghost",disabled:!!busy,onClick:()=>saveCapacity(true),children:"Revoke capacity approval"}):ready.pendency&&scope&&i("div",{class:"col gap8",children:[
            i("label",{class:"col gap4 small",children:["Supervisor clearance reference",i("input",{class:"input",value:capacityEvidence,maxLength:500,onChange:e=>setCapacityEvidence(e.currentTarget.value)})]}),
            i(U,{kind:"outline",disabled:!!busy||capacityEvidence.trim().length<15,onClick:()=>saveCapacity(),children:"Confirm supervisor-cleared capacity"})
          ]})''')
rep('"Lots of the next 14 plan days and issued lots not made yet, against the stock report. Greige needed by = dyeing day - ",\n                                a.leadDays,\n                                " working days.",',
'''a.horizon ? "Through " + I(a.horizon,"dd-mmm-yyyy") + " and outstanding issued work." : "Outstanding greige requirements.",
                                a.report?.report_date && " Stock as of " + a.report.report_date + ".",''')
rep('{ h: "Stock kg", n: !0, r: (d) => d.stock === null ? "—" : R(d.stock) },',
'''{ h: "Stock kg", n: !0, r: (d) => R(d.stock) },
                          { h: "Stock by unit", r: (d) => (d.sourceBalances||[]).map(x=>x.unit+" "+R(x.kg)+" KG").join(" · ")||"—" },''')
rep('{ h: "Kg in short lots", n: !0, r: (d) => R(d.kg) },','{ h: "Short KG", n: !0, r: (d) => R(d.kg) },')
rep('i(Ii,{label:forecastReady?"Upload new Pendency":"Upload Pendency",accept,multiple:false,busy:busy==="pendency"?"Uploading…":busy?"Please wait…":"",onFiles:f=>upload("pendency",f)})',
'''forecastReady?i("details",{class:"clean-details",children:[i("summary",{children:"Replace saved Pendency"}),i("div",{children:i(Ii,{label:"Upload new Pendency",accept,multiple:false,busy:busy==="pendency"?"Uploading…":busy?"Please wait…":"",onFiles:f=>upload("pendency",f)})})]}):i(Ii,{label:"Upload Pendency",accept,multiple:false,busy:busy==="pendency"?"Uploading…":busy?"Please wait…":"",onFiles:f=>upload("pendency",f)})''')
rep('status("Greige Stock"+(ready.stockUnit?" · "+ready.stockUnit:""),!!ready.stockSynced,shortStock','status("Greige Stock",!!ready.stockSynced,shortStock')
p.write_text(s)
