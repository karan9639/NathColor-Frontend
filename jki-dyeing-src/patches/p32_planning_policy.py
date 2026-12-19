from pathlib import Path
import sys

path = Path(sys.argv[1])
source = path.read_text(encoding="utf-8")


def replace(old, new):
    global source
    assert old in source, old[:110]
    source = source.replace(old, new, 1)


source = 'import { BackerRequirementEvidence, BrandClubPolicies, MachineProfiles, PlanningPolicyControls, EvidencePolicyControls, U2WeightEvidence } from "./policy-controls.js";\n' + source

start = source.index('function Xr({ user: p })')
children = source.index('children: [', source.index('  return i(', start)) + len('children: [')
source = source[:children] + '\n      i(BrandClubPolicies, {request:L}),' + source[children:]

start = source.index('function ir({ user: p })')
end = source.index('    g = p.role === "planner";', start)
source = source[:end] + '    [arrangement,setArrangement] = Z(""),\n' + source[end:]
replace('z = async (readyOnly = false) => {', 'z = async (readyOnly = false, conditional = false) => {')
replace('let q = { reviewToken: m.reviewToken, ...(readyOnly ? {readyOnly:true} : {}) };', '''if (conditional && !(await o({title:"Conditionally issue lots?",text:"Store must verify receipt of the shortage before Dyehouse can start.",yes:"Issue with instructions"}))) return;
      let q = { reviewToken: m.reviewToken, ...(readyOnly ? {readyOnly:true} : {}),
        ...(conditional ? {conditional:true,arrangement:arrangement.trim()} : {}) };''')
replace('d(direct && blocked && !readyOnly ? "Preparing plan..." : "Issuing...");',
        'd(direct && blocked && !readyOnly && !conditional ? "Preparing plan..." : "Issuing...");')
replace('''                    m.issued &&
                      i(''', '''                    g && !m.issued && !m.stale && m.productionReady!==false && m.conditionalLots>0 &&
                      i("details",{class:"clean-details",children:[
                        i("summary",{children:`Conditional issue available for ${m.conditionalLots} stock-short lot(s)`}),
                        i(N,{label:"Material arrangement instructions",children:i("textarea",{class:"input",maxLength:500,value:arrangement,onInput:event=>setArrangement(event.target.value)})}),
                        i(U,{kind:"primary",disabled:!!c || !arrangement.trim(),onClick:()=>z(false,true),children:"Issue with material shortage"})
                      ]}),
                    g && !m.issued && m.nominalLots>0 &&
                      i("p",{class:"small muted",children:`${m.nominalLots} lot(s) use nominal machine slots. Verify shift and cycle settings for production issue.`}),
                    m.issued &&
                      i(''')

start = source.index('function Ro({ planner: p, totB: a })')
end = source.index('    t = async () => {', start) + len('    t = async () => {')
source = source[:start] + '''function Ro({ planner: p, totB: a }) {
  let o = u(), r = vi(),
    { data: n, reload: v } = B("/api/daylots"),
    [h, l] = Z({ day: "", lots: "", note: "" });
  if (!n) return i(T, {});
  let t = async () => {''' + source[end:]
start = source.index('function Ro({ planner: p, totB: a })')
normal = source.index('{ children: "Normal day" }',start)
start = source.rindex('              i(\n                "div",',start,normal)
end = source.index('              i(\n                "div",\n                {\n                  class: "bold small mt8",',normal)
source = source[:start] + '              i("p",{class:"small",children:`Nominal machine slots per standard day: ${a}. Verified shifts, outages and dated limits affect available capacity.`}),\n' + source[end:]
replace('Days with another number (fewer workers, power cut, Sunday working ...)', 'Dated lot limits')

start = source.index('label: "Lots per day"')
left = source.rindex('                    i(\n                      N,',0,start)
right = source.index('                    i(\n                      N,',start)
source = source[:left] + source[right:]
start = source.index('label: "Extra allowance %"')
left = source.rindex('                    i(\n                      N,',0,start)
right = source.rindex('                    i(\n                      N,',start,source.index('label: "Default shade for unknown colours"',start))
source = source[:left] + source[right:]
replace('i(TierOrderEditor,{value:n.tierOrder,disabled:h,onChange:v2=>l("tierOrder",v2)}),',
        '''i(PlanningPolicyControls,{settings:n,disabled:h,update:l}),
              i(EvidencePolicyControls,{settings:n,disabled:h,update:l}),
              i(MachineProfiles,{profiles:n.machineOperations,disabled:h,update:value=>l("machineOperations",value),machines:o.machines}),
              !h&&i(U2WeightEvidence,{request:L}),
              i("p",{class:"small muted",children:"Approved DYE ON dates and FIRST take priority. Remaining work follows the fabric required date and delivery date."}),''')
start = source.index('const TIER_NAMES=')
end = source.index('function OwnerExceptions',start)
source = source[:start] + source[end:]
start = source.index('label: "Same item and colour across customers"')
left = source.rindex('              i(\n                N,',0,start)
end = source.index('onChange: (w) => l("clubBrands", w)',start)
right = source.index('              i(',end)
source = source[:left] + '              i("a",{href:"#/rules",children:"Review brand clubbing policies"}),\n' + source[right:]
replace('calculated (metres x width x GSM) + ${x.kgExtraLam ?? 18}% for laminated fabric, + ${x.kgExtraFab ?? 5}% for fabric only (Product of the order).',
        'Use verified width and GSM for dimensional demand. The planning margin is calculated once for uncovered new work.')
replace('      pendingP&&i("div",{class:"simple-review col gap8",children:[',
        '''      data.reconciliation?.lastSuccessfulAt && i("p",{class:"small muted",role:"status",children:
        `${data.reconciliation.state === "review" ? "Draft available for review" : "ERP inputs synchronized"} · Last refreshed ${new Date(data.reconciliation.lastSuccessfulAt).toLocaleString("en-IN",{timeZone:"Asia/Kolkata"})}`}),
      i(BackerRequirementEvidence,{request:L,refresh:reload}),
      pendingP&&i("div",{class:"simple-review col gap8",children:[''')
replace('function DirectProductionPanel({data,reload}) {',
        '''function DirectProductionPanel({data,reload}) {
  s(() => {
    if (!["pending","retry"].includes(data.reconciliation?.state)) return;
    const interval = setInterval(reload, 3000);
    return () => clearInterval(interval);
  }, [data.reconciliation?.state, reload]);''')

path.write_text(source,encoding="utf-8",newline="\n")
