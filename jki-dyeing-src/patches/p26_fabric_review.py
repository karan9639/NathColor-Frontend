from pathlib import Path
import sys
p=Path(sys.argv[1]);s=p.read_text()
def rep(a,b):
 global s
 assert a in s,a[:100]
 s=s.replace(a,b,1)
rep('onChange: (r) => ci("/greige/" + r),','onChange: (r) => r === "stock" ? navigateHost("/tools/fabric-mapping?scope=plan") : ci("/greige/" + r),')
# Preserve old bookmarked URLs, but no dead link-only intermediary.
rep('let o = ["make", "short", "stock"].includes(a.args[0]) ? a.args[0] : "make";','let o = ["make", "short", "stock"].includes(a.args[0]) ? a.args[0] : "make";\n  s(()=>{if(o==="stock")navigateHost("/tools/fabric-mapping?scope=plan");},[o]);')
rep('o === "stock" && i(ho, { user: p }, void 0, !1, void 0, this),','o === "stock" && i("a",{href:"/tools/fabric-mapping?scope=plan",children:"Open Fabric Name Mapping"}),')
# Separate unmatched from other unverified statuses and make both resolution links available.
old='A.mark !== "OK" && A.tick !== "NO" && (A.stock === "none" || !A.stock)'
assert s.count(old)==2;s=s.replace(old,'A.mark !== "OK" && A.tick !== "NO" && A.mappingRequired===true')
rep('i("a",{href:missingStock?"#/greige/stock":"#/greige/short",children:missingStock ? "Match fabric names" : "Check shortage"})','missingStock>0&&i("a",{href:"/tools/fabric-mapping?scope=issue",children:"Match fabric names"}), missingStock>0&&shortStock>0?" · ":"", shortStock>0&&i("a",{href:"#/greige/short",children:"Check greige shortage"}), !missingStock&&!shortStock&&i("a",{href:"#/nath",children:"Verify stock / planning data"})')
# Expose saved and current source status without equating raw stock with usable stock.
rep('!m.issued &&\n                      m.valNote &&','!m.issued && m.stockSources?.length>0 && i(V,{kind:m.stockSynced?"info":"warn",children:["Configured stock: "+m.stockUnit+". ", ...m.stockSources.map(x=>i("span",{children:x.unit+": "+(x.included?(m.stockSynced?"included in synchronized pool":"verified, sync pending"):(x.error||"not included"))+". "},x.unit)),i("a",{href:"#/nath",children:"Review stock sources"})]}),\n                    !m.issued &&\n                      m.valNote &&')
# In shortage table do not label absent mapping as quantity short; direct link to scoped review.
rep('let n = a.byFabric.filter((d) => d.stock === null || d.short > 0),','let n = a.report?.ok ? a.byFabric.filter((d) => d.stock !== null && d.short > 0) : [],')
rep('v = (a.byOrder || []).filter((d) => !o || d.fabric === o),','v = a.report?.ok ? (a.byOrder || []).filter((d) => d.status!=="UNMATCHED" && (!o || d.fabric === o)) : [],')
rep('i($p, { rep: a.report, user: p }, void 0, !1, void 0, this),','i($p, { rep: a.report, user: p }, void 0, !1, void 0, this),\n        !a.report?.ok && i(V,{kind:"warn",children:["Stock report is not verified. No reliable shortage calculation. ",i("a",{href:"#/nath",children:"Review Planning Data"})]}),\n        a.report?.ok && a.unmatched?.length>0 && i(V,{kind:"warn",children:[a.unmatched.length+" fabric names need mapping or stock verification. They are excluded from confirmed shortages. ",i("a",{href:"/tools/fabric-mapping?scope=plan",children:"Match fabric names"})]}),')
rep('children: a.report\n                              ? "No fabric short - the stock covers every lot it knows."\n                              : "Import a stock report to see shortages.",','children: a.report?.ok\n                              ? "No matched fabric shortage in the planning horizon. Review unmatched names separately."\n                              : "Verify stock before calculating shortages.",')
# Missing report is not a missing name; do not suggest issuing when production is blocked.
rep('none: ["", "Not in report"],','none: ["", "Not in report"],\n    verify: ["warn", "Verify stock"],')
rep('s: Y.stock,','s: direct && (!Y.stock || Y.stock === "none") && !Y.mappingRequired ? "verify" : Y.stock,')
rep('m.partialReady ? `Issue ready (${m.partialReady}) to start production; linked or unavailable lots are deferred.`','m.productionReady!==false && !m.stale && m.partialReady ? `Issue ready (${m.partialReady}) to start production; linked or unavailable lots are deferred.`')
rep('a.unmatched.length > 0 &&\n          i(','a.report?.ok && a.unmatched.length > 0 &&\n          i(')
# Keep the single link on the top of the shortage page, not an extra duplicate below.
start=s.index('        a.report?.ok && a.unmatched.length > 0 &&\n          i(',s.index('function lo('))
end=s.index('      ],\n    },',start)
s=s[:start]+s[end:]
# Old hrefs anywhere in the planner should go straight to the scoped page.
s=s.replace('href: "#/greige/stock"','href: "/tools/fabric-mapping?scope=plan"').replace('href:"#/greige/stock"','href:"/tools/fabric-mapping?scope=plan"')
rep('(m.partialError || "No complete stock-ready groups; correct stock or hold and re-plan.")','(m.productionReady===false||m.stale?"Verify stock and other production inputs, then Re-plan before issuing.":m.partialError || "No complete stock-ready groups; correct stock or hold and re-plan.")')
rep('!a.report?.ok && i(V,{kind:"warn",children:["Stock report is not verified. No reliable shortage calculation. ",','a.stockSynced===false && i(V,{kind:"warn",children:["Saved shortage preview only — current stock is not synchronized. ",i("a",{href:"#/nath",children:"Review Planning Data / Re-plan"})]}),\n        !a.report?.ok && i(V,{kind:"warn",children:["Stock report is not verified. No reliable shortage calculation. ",')
rep('href: "/tools/fabric-mapping?scope=plan", children: "Import the stock report"','href: "#/nath", children: "Import / verify stock reports"')
rep('children: "Nothing short.",','children: a.report?.ok ? "No matched order-line shortage." : "Verify stock before calculating shortages.",')
p.write_text(s)
