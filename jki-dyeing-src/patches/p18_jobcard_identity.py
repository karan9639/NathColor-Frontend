from pathlib import Path
import sys
p=Path(sys.argv[1]);s=p.read_text(encoding="utf-8")
def rep(a,b):
 global s
 assert a in s,a[:120]
 s=s.replace(a,b,1)
rep('title:"Combined ERP batch — original total KG and lot reference retained",children:"COMBINED LOT"','title:"Existing ERP batch — original KG and job card allocation retained",children:p.tag==="EXISTING LOT"?"EXISTING LOT":"COMBINED LOT"')
rep('Use complete reports for the same production unit. Include every outstanding order, not only fresh orders. Combined batches are supported. Correct only unrecognized references, overlapping allocations or missing orders.','Use same-unit reports. Pendency supplies fresh demand; Open Job Cards supply existing production, including orders absent from Pendency. Correct only missing allocation evidence or genuine conflicts.')
rep('["Open orders outside pendency",review.coverage?.orphan]','["Existing-only orders (included)",review.coverage?.existingOnly??review.coverage?.orphan],["Existing-only rows needing data",review.coverage?.outsideReview]')
rep('"Unmatched order IDs (first "','"Existing-only order IDs (first "')
rep('data.openingReview?.coverage?.orphan?`${data.openingReview.coverage.orphan} open order IDs are outside the saved Pendency. Upload the complete same-unit report, or review existing work.`:','data.openingReview?.coverage?.outsideReview?`${data.openingReview.coverage.outsideReview} existing-only allocations need actual fabric, colour, Job Card and KG.`:')
rep('opening?.committed?(opening.reportAsOf?snapshotLabel(opening):"Saved · confirmation needed"):"Not imported";','opening?.committed?(opening.reportAsOf?snapshotLabel(opening)+(ready.opening&&ready.existingOnlyOrders?` · ${ready.existingOnlyOrders} existing-only orders included`:""):"Saved · confirmation needed"):"Not imported";')
rep('["Manual lot nos.", r.openLots],','["Job Card No.",(r.jobCards||[]).join(", ")],["Manual lot nos.", r.openLots],')
rep('["Manual lot nos.", p.openLots],','["Job Card No.",p.jcNos||""],["Manual lot nos.", p.openLots],')
rep('          !a &&\n            p.openLots &&','          !a && p.jobCards?.length>0 && i("div",{class:"lotno ellipsis",title:p.jobCards.join(", "),children:"JC "+p.jobCards.join(", ")}),\n          !a &&\n            p.openLots &&')
rep('[O.ref, O.ids, O.colour, O.cust, O.fabric, O.openLots]','[O.ref, O.ids, O.colour, O.cust, O.fabric, O.openLots,...(O.jobCards||[])]')
p.write_text(s,encoding="utf-8")
