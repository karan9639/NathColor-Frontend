"""Show the Pendency import receipt in Planning Data."""
from pathlib import Path
import sys

path = Path(sys.argv[1])
source = path.read_text(encoding="utf-8")
source = source.replace('async function zi(path, file, reportDate="", unit="") {',
                        'async function zi(path, file, reportDate="", unit="", scope="") {', 1)
source = source.replace('    ...(unit?{"x-erp-unit":unit}:{}),',
                        '    ...(unit?{"x-erp-unit":unit}:{}),\n    ...(scope?{"x-erp-pendency-scope":scope}:{}),', 1)
start = source.index('function DirectProductionPanel(')
end = source.index('function NathPage(', start)
panel = source[start:end]
panel = panel.replace('[dates,setDates]=Z({});','[dates,setDates]=Z({}),[scope,setScope]=Z(false),[receipt,setReceipt]=Z(null);',1)
panel = panel.replace('const upload=async (selected,unit="")=>{','const upload=async (selected,unit="",verifiedFull=scope)=>{',1)
panel = panel.replace('file,"",unit);','file,"",unit,verifiedFull?"full":"");',1)
panel = panel.replace('toast("Order Pendency saved.","ok");C();await reload();',
'''setReceipt(result.summary||null);setScope(false);
      toast(result.alreadyImported?"Pendency already imported.":"Order Pendency merged.","ok");C();await reload();''',1)
panel = panel.replace('label:canGenerate?"Replace Pendency":"Upload Pendency"','label:"Upload Pendency"',1)
panel = panel.replace('onFiles:upload});','onFiles:files=>upload(files)});',1)
panel = panel.replace('  return i("section",{class:"card full-pendency-quick',
'''  const imports=data.pendencyImports||[];
  const latest=receipt||imports[0]?.summary;
  const reconciliation=data.pendencyReconciliation;
  const counts=summary=>[
    ["New",summary.new],["Updated",summary.updated],["Unchanged",summary.unchanged],
    ["Verified closed",summary.verifiedClosed],["Unresolved missing",summary.unresolvedMissing],
    ["Duplicate",summary.duplicate],["Invalid",summary.invalid],["Review",summary.review]
  ].map(([label,count])=>`${label} ${P(count||0)}`).join(" · ");
  return i("section",{class:"card full-pendency-quick''',1)
panel = panel.replace('status("Order Pendency · U-2",files.P?.report_date||"Upload the latest Order Pendency.",fileInput),',
'''status("Order Pendency · U-2",files.P?.report_date||"Upload the latest Order Pendency.",
          i("div",{class:"col gap8",children:[
            fileInput,
            i("details",{children:[
              i("summary",{class:"small",children:"Report scope"}),
              i("label",{class:"row gap8 small",children:[
                i("input",{type:"checkbox",checked:scope,disabled:!!busy,onChange:event=>setScope(event.target.checked)}),
                "I verified this report covers all outstanding U-2 orders."
              ]})
            ]})
          ]})),''',1)
panel = panel.replace('      error&&i(V,{kind:"warn",children:error}),',
'''      error&&i(V,{kind:"warn",children:error}),
      latest&&i("div",{class:"simple-review col gap8",role:"status",children:[
        i("strong",{children:latest.scope==="full"?"Full Pendency import":"Incremental Pendency import"}),
        i("span",{class:"small",children:counts(latest)}),
        reconciliation?.unresolvedMissing>0&&i("span",{class:"small muted",children:
          `${P(reconciliation.unresolvedMissing)} missing components are retained and held from production issue.`}),
        imports.length>0&&i("details",{children:[
          i("summary",{class:"small",children:"Recent Pendency imports"}),
          i("ul",{children:imports.map(row=>i("li",{class:"small",children:[
            `${row.reportDate} · ${row.name} · ${row.scope==="full"?"Full":"Incremental"}`,
            i("div",{class:"muted",children:counts(row.summary)})
          ]},row.at+row.name))})
        ]})
      ]}),''',1)
panel = panel.replace('"Order Pendency merged."','"Order Pendency saved."',1)
panel = panel.replace('row.at+row.name','row.id||`${row.at}:${row.name}:${row.reportDate}`',1)
panel = panel.replace('i("a",{class:"btn ghost small",href:"/imports/job-cards-opening",children:"Update Job Cards"})',
'''(ready.nextAction?.kind==="opening"||!opening?.committed)&&i("a",{class:"btn ghost small",href:"/imports/job-cards-opening",children:"Update Job Cards"})''',1)
source = source[:start]+panel+source[end:]
source = source.replace('demand.productionAction?.kind==="setup"?"#/settings/erp":"#/nath"',
'''demand.productionAction?.kind==="opening"?"/imports/job-cards-opening":demand.productionAction?.kind==="stock"?"/imports/greige-stock-u2":"#/nath"''',1)
source = source.replace('demand.productionAction?.kind==="setup"?"Review production":"Review planning data"',
'''demand.productionAction?.kind==="opening"?"Update Job Cards":demand.productionAction?.kind==="stock"?"Update Stock":"Review planning data"''',1)
source = source.replace('${P(demand.open)} orders with open refs · ${P(demand.nonDyeingOrConversion)} conversion / scope exceptions · ${P(demand.unallocated)} unallocated lots',
'''${P(demand.open)} orders with open Job Cards · ${P(demand.reviewCount)} to check · ${P(demand.excludedCount)} need no dyeing · ${P(demand.unallocated)} lots waiting for a machine''',1)
source = source.replace('!!demand.review?.length&&i("details",{class:"machine-review",children:[i("summary",{children:"Orders needing review"}),demand.nonDyeingOrConversion>demand.review.length&&i("div",{class:"small muted",children:`Showing ${demand.review.length} of ${demand.nonDyeingOrConversion} exceptions.`}),',
'''!!(demand.reviewCount||demand.excludedCount)&&i("details",{class:"machine-review",children:[i("summary",{children:"Order review"}),i("div",{class:"row wrap gap8",children:[...Object.entries(demand.reviewCategories||{}).map(([label,count])=>i("span",{class:"small",children:`${label} (${P(count)})`},label)),i(x,{href:"/api/nath/pendency/exceptions.xlsx",children:"Download review"})]}),demand.reviewCount>demand.review.length&&i("div",{class:"small muted",children:`Showing ${demand.review.length} of ${demand.reviewCount} orders to check.`}),''',1)
source = source.replace('e.orderId,e.fabric,P(e.quantity)+" "+e.uom,e.reason','e.orderId,e.fabric,e.quantity==null?"—":P(e.quantity)+" "+e.uom,e.reason',1)
source = source.replace('r.unchanged?"Verified batch already saved.":"Verified batch saved. Generate plan to allocate it."',
'''r.unchanged?"Batch already saved.":"Batch saved. Waiting for a machine slot."''',1)
source = source.replace('allocation?.reason&&i("div",{class:"small",children:allocation.reason}),',
'''allocation?.reason&&i("div",{class:"small",children:allocation.code==="CLUB_NO_FREE_SLOT"?"No suitable machine is free.":allocation.reason}),''',1)
source = source.replace('      active&&allocation?.state!=="committed"&&i("div",{class:"small muted",children:data.readiness?.issueReady?"Production release is reviewed on Issue Plan.":data.readiness?.error||"Generate the plan and verify production inputs before release."}),\n','',1)
source = source.replace('review?.productionError&&i(V,{kind:"warn",children:review.productionError})',
'''review?.productionError&&review.productionError!==data.readiness?.openingError&&i(V,{kind:"warn",children:review.productionError})''',1)
source = source.replace('children:"Machine plan and slot controls"','children:allocation?.nextSlot?"View Batch":"Find Slot"',1)
start = source.index('  if (o.nath?.ordersFrom === "upload") {\n    const readiness=')
end = source.index('  for (let b of o.imports.warnings', start)
source = source[:start] + '''  if (o.nath?.ordersFrom === "upload") {
    const action=o.nath.readiness?.nextAction;
    if(action&&!["issue","generate"].includes(action.kind)){
      const route=action.kind==="opening"?"/imports/job-cards-opening":action.kind==="stock"?"/imports/greige-stock-u2":action.kind==="closing"?"#/closings":"#/nath";
      g.push(["warn",action.message,route]);
    }
  }
''' + source[end:]
source = source.replace('if (o.nath && o.nath.readiness?.stockError)', 'if (o.nath && o.nath.ordersFrom!=="upload" && o.nath.readiness?.stockError)',1)
source = source.replace('const canIssueDay = !r.issued && f.date === r.issueDay;',
'''const canIssueDay = !r.issued && f.date === r.issueDay && r.productionReady !== false;
  const action = r.productionAction;''',1)
source = source.replace('        i(OpeningWorkloadReview,{data:r}),',
'''        r.productionReady===false&&action&&i("div",{class:"clean-alert noprint",role:"status",children:[
          i("span",{children:action.message}),
          i("a",{class:"btn outline small",href:action.kind==="opening"?"/imports/job-cards-opening":action.kind==="stock"?"/imports/greige-stock-u2":action.kind==="issue"?"#/issue":"#/nath",children:action.kind==="opening"?"Update Job Cards":action.kind==="stock"?"Update Stock":action.kind==="issue"?"Review Lots":"Planning Data"})
        ]}),
        i(OpeningWorkloadReview,{data:r}),''',1)
start = source.index('  if (!r.issue && r.draft) return')
end = source.index('  let m = r.issue;', start)
source = source[:start] + '''  if (!r.issue && (r.draft || r.productionAction)) {
    const action=r.productionAction;
    const opening=action?.kind==="opening", stock=action?.kind==="stock";
    return i("section",{class:"card pad col gap8",children:[
      i("h2",{children:"Issue Plan"}),i("p",{role:"status",children:action?.message||"Generate the plan to review lots."}),
      i("a",{class:"btn outline small",href:opening?"/imports/job-cards-opening":stock?"/imports/greige-stock-u2":"#/nath",children:opening?"Update Job Cards":stock?"Update Stock":"Planning Data"}),
      r.draft&&i(FixedDateTable,{list:r.draft.fixedDateConflicts,canEdit:g,onChanged:retry})
    ]});
  }
''' + source[end:]
path.write_text(source,encoding="utf-8")
