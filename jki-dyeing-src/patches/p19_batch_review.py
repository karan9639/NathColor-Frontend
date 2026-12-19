from pathlib import Path
import sys
p=Path(sys.argv[1]);s=p.read_text(encoding='utf-8')
def rep(a,b):
 global s
 assert a in s,a[:100]
 s=s.replace(a,b,1)
rep('i("h4",{children:"Recommended: reconcile the ERP reports"})','i("h4",{children:review.materialConflictCount?"Review conflicting batch materials":"Review existing production inputs"})')
rep('["Existing-only orders (included)",review.coverage?.existingOnly??review.coverage?.orphan]','["Existing-only orders (detected)",review.coverage?.existingOnly??review.coverage?.orphan],["Batch material conflicts",review.materialConflictCount]')
rep('children:P(count??0)','children:count==null?"—":P(count)')
rep('i("div",{class:"row wrap gap8",children:[i("a",{class:"btn primary",href:"#/nath",children:"Upload complete Pendency"}),i("a",{class:"btn outline",href:"/imports/job-cards-opening",target:"_top",children:"Update Open Job Cards"})]})','''review.materialConflictCount>0&&i("div",{class:"col gap8 batch-material-review",children:[
          i("div",{class:"small",children:"Same lot reference has different ERP fabric or colour values. Check the Job Card and Order ID below. If they are separate batches, correct their batch references in ERP; if one batch, verify its actual material. Do not assign an invented split or approve free capacity to bypass the conflict."}),
          ...(review.materialConflicts||[]).map(g=>i("div",{class:"batch-conflict-card",children:[
            i("strong",{children:`Lot ${g.lot} · ${g.fabricConflict&&g.colourConflict?"Fabric and colour":g.fabricConflict?"Fabric":"Colour"} mismatch`}),
            i("div",{class:"tablewrap",children:i("table",{class:"batch-review-table",children:[i("thead",{children:i("tr",{children:["Job Card","Order ID","ERP Lot","Fabric","Colour","KG"].map(h=>i("th",{children:h},h))})}),i("tbody",{children:g.rows.map((r,j)=>i("tr",{children:[r.jobCard,r.orderId,r.lot,r.fabric||"Missing",r.colour||"Missing",r.kg].map((v,k)=>i("td",{children:v},k))},j))})]})}),
            g.rowCount>g.rows.length&&i("div",{class:"small muted",children:`Showing ${g.rows.length} of ${g.rowCount} allocations; check all rows in ERP.`})
          ]},g.lot)),review.materialConflictCount>(review.materialConflicts||[]).length&&i("div",{class:"small muted",children:"Additional conflicts exist. Review the remaining ERP rows after correcting these."})
        ]}),
        i("div",{class:"row wrap gap8",children:[!review.materialConflictCount&&i("a",{class:"btn outline",href:"#/nath",children:"Upload complete Pendency"}),i("a",{class:"btn primary",href:"/imports/job-cards-opening",target:"_top",children:"Update Open Job Cards"})]})''')
rep('review.coverage?.conflicts]].map(([label,value])=>i("div",{children:[i("div",{class:"small muted",children:label}),i("strong",{children:P(value??0)})]', 'review.coverage?.conflicts]].map(([label,value])=>i("div",{children:[i("div",{class:"small muted",children:label}),i("strong",{children:value==null?"—":P(value)})]')
rep('["Unmatched orders",review.coverage?.orphan]','["Existing-only orders",review.coverage?.orphan]')
p.write_text(s,encoding='utf-8')
