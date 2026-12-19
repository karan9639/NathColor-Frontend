from pathlib import Path
import sys
p=Path(sys.argv[1]);s=p.read_text(encoding='utf-8')
def rep(a,b):
 global s
 assert a in s,a[:80]
 s=s.replace(a,b,1)
rep('function SavedMachinePage({ user: p, route: a }) {', '''function OpeningWorkloadReview({data}) {
  const pending=data?.unscheduledOpening||[], excluded=data?.excludedOpening||[];
  if(!pending.length&&!excluded.length)return null;
  return i("section",{class:"card pad mb12 col gap8 noprint",children:[
    pending.length>0&&i("details",{children:[i("summary",{children:`${pending.length} existing batches waiting for a suitable machine (${P(pending.reduce((n,x)=>n+x.kg,0))} KG)`}),i("p",{class:"small muted",children:"These batches stay pending and are not issued. Verify actual machine capacity / colour restrictions. If any are running outside this plan, reserve their slots before issuing other work."}),i("div",{class:"tablewrap",children:i("table",{class:"batch-review-table",children:[i("thead",{children:i("tr",{children:["Job Card","Order IDs","Lot","Fabric","Colour","KG"].map(h=>i("th",{children:h},h))})}),i("tbody",{children:pending.map((x,j)=>i("tr",{children:[(x.jobCards||[]).join(", "),(x.orderIds||[]).join(", "),x.lot,x.fabric,x.colour,x.kg].map((v,k)=>i("td",{children:v},k))},j))})]})}),i("a",{class:"btn outline",href:"#/settings",children:"Review machine settings"})]}),
    excluded.length>0&&i("details",{children:[i("summary",{children:`${excluded.length} ERP allocations outside configured dyeing scope`}),i("p",{class:"small muted",children:"These fabrics match the existing non-dyeing rules. They remain in the ERP snapshot, not in the dyeing schedule."}),i("div",{class:"tablewrap",children:i("table",{class:"batch-review-table",children:[i("thead",{children:i("tr",{children:["Job Card","Order ID","Lot","Fabric","KG"].map(h=>i("th",{children:h},h))})}),i("tbody",{children:excluded.map((x,j)=>i("tr",{children:[(x.jobCards||[]).join(", "),x.orderId,x.lot,x.fabric,x.kg].map((v,k)=>i("td",{children:v},k))},j))})]})})]})
  ]});
}
function SavedMachinePage({ user: p, route: a }) {''')
rep('  if (!f)\n    return i(\n      S,\n      { icon: "grid", title: "No lots planned" },','  if (!f && (r.unscheduledOpening?.length||r.excludedOpening?.length)) return i(OpeningWorkloadReview,{data:r});\n  if (!f)\n    return i(\n      S,\n      { icon: "grid", title: "No lots planned" },')
rep('class: "saved-machine-workspace",\n      children: [','class: "saved-machine-workspace",\n      children: [\n        i(OpeningWorkloadReview,{data:r}),')
rep('class: "issue-workspace",\n      children: [','class: "issue-workspace",\n      children: [\n        i(OpeningWorkloadReview,{data:m}),')
rep('Same lot reference has different ERP fabric or colour values. Check the Job Card and Order ID below. If they are separate batches, correct their batch references in ERP; if one batch, verify its actual material. Do not assign an invented split or approve free capacity to bypass the conflict.','The same Job Card and lot have different material values. Verify the original allocation in ERP. Different Job Cards are scheduled independently; cross-card clubbing needs verified batch information.')
p.write_text(s,encoding='utf-8')
