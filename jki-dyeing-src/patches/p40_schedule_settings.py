"""Show the daily lot limit and the order of work in Settings, and describe them as the engine applies them."""
from pathlib import Path
import sys

path = Path(sys.argv[1])
source = path.read_text(encoding="utf-8")

def replace(old, new):
    global source
    if source.count(old) != 1:
        raise RuntimeError("Cannot locate planner source: " + old[:100])
    source = source.replace(old, new, 1)

replace('PlanningPolicyControls, EvidencePolicyControls,', 'PlanningPolicyControls, SchedulingPolicyControls, EvidencePolicyControls,')
replace('              i(PlanningPolicyControls,{settings:n,disabled:h,update:l}),',
        '              i(SchedulingPolicyControls,{settings:n,disabled:h,update:l}),\n              i(PlanningPolicyControls,{settings:n,disabled:h,update:l}),')
replace('              i("p",{class:"small muted",children:"Approved DYE ON dates and FIRST take priority. Remaining work follows the fabric required date and delivery date."}),\n', '')
replace('`Nominal machine slots per standard day: ${a}. Verified shifts, outages and dated limits affect available capacity.`',
        '`${n.dayLots>0?`Normal limit: ${n.dayLots} lots per day.`:"Normal limit: every free machine batch."} Active machines have ${a} batches per day before shifts and stoppages.`')
replace('title: "Back to the normal number?"', 'title: "Use the normal limit for this date?"')
replace('"All saved closings sent"', 'k.some(O=>O.sent) ? "All saved closings sent" : "Nothing to send yet"')
# Parts of one screen that ask for the same data at the same moment share one request.
# The share ends with the current tick, so a read after a save always gets new data.
replace("function B(p, a = [], { live: o = true } = {}) {", """var sharedReads=new Map();
function sharedRead(path) {
  if(!sharedReads.has(path)){sharedReads.set(path,L(path));setTimeout(()=>sharedReads.delete(path),0);}
  return sharedReads.get(path);
}
function B(p, a = [], { live: o = true } = {}) {""")
replace("    const result=await L(p);\n    if(id!==sequence.current)return;", "    const result=await sharedRead(p);\n    if(id!==sequence.current)return;")
# Plain words on screen: what it is and what to do next.
for old, new in [
    ('"Advanced NathColor reconciliation"', '"Check ERP data (advanced)"'),
    ('"ERP scheduling / chemical request evidence"', '"ERP schedule and chemical request details"'),
    ('"Forecast available. A saved production plan is required for issue."', '"A draft plan is available. Generate the production plan before issuing lots."'),
    ('"Generate a provisional date-wise machine schedule from matched candidates now. This does not confirm the snapshot, reserve stock, update Tracker or issue production."', '"Make a draft machine plan now. A draft does not reserve stock or issue any lot."'),
    ('"Generate a verified production plan before editing batches."', '"Generate the production plan before editing batches."'),
    ('"Historical closure evidence (review only)"', '"Earlier closures (view only)"'),
    ('"I confirm this ERP export covers all outstanding orders for the relevant production scope, including old pending orders."', '"This ERP report includes all pending orders, also the old ones."'),
    ('"I verified complete dispatch and closed job card history through the ERP report date, and imported the full current Open Job Cards snapshot."', '"Dispatch and Closed Job Cards are uploaded up to this report date, and the full Open Job Cards report is uploaded."'),
    ('"No confirmed snapshot. Official Re-plan and production issue require confirmation. Generate a draft forecast below while resolving ERP exceptions."', '"The order report is not confirmed yet. Confirm it before planning production or issuing lots. You can make a draft plan below in the meantime."'),
    ('"No eligible batches in this forecast."', '"No lots can be planned in this draft."'),
    ('"No machine allocations could be generated from the current verified candidates. Review missing ERP evidence and machine settings."', '"No lots could be placed on machines. Check the missing ERP details and the machine settings."'),
    ('"Only these orders wait. Their existing Job Card material is not recreated; any remaining demand is drafted in their own lots, which cannot be issued until resolved. Every independent verified lot is planned and can be issued."', '"Affected orders stay held. Other lots still require production readiness."'),
    ('"Ready to confirm the snapshot. Order-level exceptions may still block production issue."', '"Ready to confirm. Some orders may still need a check before they can be issued."'),
    ('"The same Job Card and lot have different material values. Verify the original allocation in ERP. Different Job Cards are scheduled independently; cross-card clubbing needs verified batch information."', '"The same Job Card and lot show different material in the ERP. Correct the Job Card in the ERP, then upload the report again."'),
    ('"These fabrics match the existing non-dyeing rules. They remain in the ERP snapshot, not in the dyeing schedule."', '"These fabrics are not dyed, so they are not in the dyeing plan."'),
    ('"Use same-unit reports. Pendency supplies fresh demand; Open Job Cards supply existing production, including orders absent from Pendency. Correct only missing allocation evidence or genuine conflicts."', '"Use reports of the same unit. Pendency gives the new quantity to dye. Open Job Cards give the lots already in production."'),
]:
    if old not in source:
        raise RuntimeError("Cannot locate planner text: " + old)
    source = source.replace(old, new)
path.write_text(source, encoding="utf-8")
