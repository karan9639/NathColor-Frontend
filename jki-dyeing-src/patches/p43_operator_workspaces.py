"""Wire the shared Orders and Planning Overview views into the planner runtime."""
from pathlib import Path
import sys

path = Path(sys.argv[1])
source = path.read_text(encoding="utf-8")


def replace(old, new):
    global source
    if old not in source:
        raise RuntimeError(f"Missing workspace anchor: {old[:95]}")
    source = source.replace(old, new, 1)


replace('import ClosingBatch', '''import { useWorkspaceQuery } from '../hooks/use-workspace-query.js';
import { LiveBoard } from './live-board.jsx';
import ClosingBatch''')
replace('s(()=>{if(user.role===\'planner\')L(\'/api/home\')', "s(()=>{if(user.role==='planner' && page==='holds')L('/api/home')")
replace("    i('header',{class:'planner-heading noprint',children:[", "    !route.embedded&&i('header',{class:'planner-heading noprint',children:[")
replace("class:'planner-scroll'+(user.canExport", "class:'planner-scroll'+(route.embedded?' planner-inline':'')+(user.canExport")
replace("i('main',{class:'content planner-content',children:i(Op[page]", "i(route.embedded?'section':'main',{class:'content planner-content',children:i(Op[page]")
start = source.index('  const upload=async', source.index('function DirectProductionPanel'))
end = source.index('  const generate=async', start)
source = source[:start] + source[end:]
start = source.index('  const fileInput=', source.index('function DirectProductionPanel'))
end = source.index('  return i("section"', start)
source = source[:start] + source[end:]
replace('[pending,setPending]=Z(null),[dates,setDates]=Z({}),[scope,setScope]=Z(false),[receipt,setReceipt]=Z(null)', '[dates,setDates]=Z({})')
start = source.index('      i("div",{class:"simple-plan-main"', source.index('function DirectProductionPanel'))
end = source.index('      i("div",{class:"simple-input-summary"', start)
source = source[:start] + '''      error&&i(V,{kind:"warn",children:error}),
''' + source[end:]
replace('  const ready=data.readiness||{}, files=data.directFiles||{}, opening=data.openingImport;', '  const ready=data.readiness||{}, opening=data.openingImport;')
replace('i("h3",{children:"Create dyeing plan"})', 'i("h3",{children:"Reconciliation and capacity"})')
replace('            i("a",{class:"btn outline small",href:"#/jobwork",children:"Jobwork"}),\n', '')
legacy=source.index('function NathPage(')
start=source.index('    preview = async (files)',legacy)
end=source.index('    recheck = async ()',start)
source=source[:start]+source[end:]
replace('    [reportDate, setReportDate] = Z(""),\n','')
replace('setPv(q);setReportDate(new Date((q.preview.day-25569)*86400000).toISOString().slice(0,10));','setPv(q);')
start=source.index('          pl && i("label",{class:"col gap8 small",children:["Actual ERP report date"',legacy)
end=source.index('\n',start)
source=source[:start]+source[end+1:]
replace('          pl && (reportDate ? i(Ii,{label:"Upload Customer Wise Order Pendency",accept:".html,.htm,.xls,.xlsx",multiple:!1,onFiles:preview,busy:v}) : i(V,{kind:"warn",children:"Select the actual report date to enable upload."})),', '          pl && i("a",{class:"btn outline",href:"/imports/pendency",children:"Upload Pendency"}),')
replace('i("a", { class: "btn primary", href: "#/nath", children: "Upload full Order Pendency" })','i("a", { class: "btn primary", href: "/imports/pendency", children: "Upload Pendency" })')

start = source.index('  const toast=u(), [filters,setFilters]', source.index('function nr('))
end = source.index('  const serialized=',start)
source = source[:start] + '''  const toast=u(), [url,update]=useWorkspaceQuery();
  const keys=['q','customer','brand','fabric','colour','status','risk','merch','all','order','oid','lot','sort','dir'];
  const filters=Object.fromEntries(keys.map(key=>[key,url.get(key)||(key==='customer'?url.get('cust'):null)||'']));
  const page=Math.max(0,Math.trunc(Number(url.get('page'))||1)-1);
  const size=[50,100,250].includes(Number(url.get('limit'))) ? Number(url.get('limit')) : 100;
  const setPage=index=>update({page:index ? index+1 : null});
  const setSize=limit=>update({limit,page:null});
  const [selection,setSelection]=Z(new Set()),[selectedRevision,setSelectedRevision]=Z(''),[detail,setDetail]=Z(null),[action,setAction]=Z(''),[selecting,setSelecting]=Z(false);
''' + source[end:]
replace("  const change=(key,value)=>{resetSelection();setPage(0);setFilters(old=>({...old,[key]:value,...(key==='customer'?{cust:''}:{})}));};", "  const change=(key,value)=>{resetSelection();update({[key]:value,page:null,...(key==='customer'?{cust:null}:{})});};")
replace("  const clear=()=>{resetSelection();setPage(0);setFilters({q:'',cust:'',customer:'',brand:'',fabric:'',colour:'',status:'',risk:'',merch:'',all:'',order:'',oid:'',lot:'',sort:'',dir:'asc'});};", "  const clear=()=>{resetSelection();update({...Object.fromEntries(keys.map(key=>[key,null])),cust:null,page:null});};")
replace("onChange:e=>{setSize(Number(e.target.value));setPage(0);}", "onChange:e=>setSize(Number(e.target.value))")
replace("const activeSelection=ready&&K.revision===selectedRevision?selection:new Set();", "const activeSelection=ready&&K.revision===selectedRevision?selection:new Set();\n  s(()=>{setSelection(new Set());setSelectedRevision('');},[serialized]);")
replace("['Order ID',x=>x.oid],['Brand'", """['Order ID',x=>x.jw ? i('a',{href:'#/jobwork?q='+encodeURIComponent(x.oid),onClick:e=>e.stopPropagation(),children:x.oid}) : i('a',{href:'/orders/detail/'+encodeURIComponent(x.oid),onClick:e=>e.stopPropagation(),children:x.oid})],['Source',x=>x.jw?'Jobwork':x.existingOnly?'Existing Job Card':x.carryQty>0?'Pendency and carry-forward':'ERP Pendency'],['Job Cards',x=>x.jcNos],['Existing KG',x=>P(x.openKg,2)],['Fresh requirement',x=>P(x.newQty,2)],['Planned KG',x=>P(x.planKg,2)],['Brand'""")
replace("children:'Search the Plan'", "children:'Find dyeing requirements'")
replace("dropdown('status','Status'", "dropdown('status','Planning status'")
replace("value:filters.dir,onChange", "value:filters.dir||'asc',onChange")
replace("const focus=route.q.get(\"q\")||\"\";\n  let a = u(),\n    { data: o, reload: r } = B(\"/api/jobwork\"),", """const focus=route.q.get("q")||"";
  const [query,setQuery]=Z(focus);
  let a = u(),
    { data: o, reload: r, error } = B("/api/jobwork"),""")
replace("  s(()=>d(focus?\"all\":\"open\"),[focus]);\n  if (!o) return i(T, {}, void 0, !1, void 0, this);", """  s(()=>{d(focus?"all":"open");setQuery(focus);},[focus]);
  if (!o) return error ? i(PlanRequestError,{message:error,retry:r}) : i(T, {});""")
replace('let b = await zi("/api/import", m);\n      if ((v(""), b.ok && b.kind === "W"))', 'let b = await zi("/api/import?kind=W", m);\n      if ((v(""), b.ok && b.kind === "W"))')
replace('(!focus || [g.id,g.party,g.fabric,g.colour,g.lot].join(" ").toUpperCase().includes(focus.toUpperCase()))', '(!query.trim() || [g.id,g.party,g.fabric,g.colour,g.lot].join(" ").toUpperCase().includes(query.trim().toUpperCase()))')
replace('label: "Filled JOBWORK list (.xlsx)",','label: "Upload Jobwork report",\n                                accept: ".xls,.xlsx,.xlsm",')
replace('''  const query=route.q.get("q")||"", day=route.q.get("day")||"";
  let [a, o] = Z(query),
    [r, n] = Z(day),
    [v, c] = Z(""),
    [d, h] = Z(500),
    [l, f] = Z(new Set()),''', '''  const [params,update]=useWorkspaceQuery();
  const a=params.get("q")||"", r=params.get("day")||"", v=params.get("shade")||"", d=Number(params.get("limit"))||500;
  const o=q=>update({q}), n=day=>update({day}), c=shade=>update({shade}), h=limit=>update({limit});
  let [l, f] = Z(new Set()),''')
replace('  s(()=>o(query),[query]);\n  s(()=>n(day),[day]);\n', '')
replace('q: w, day: r, shade: v, limit: String(d)', 'q: w, day: r, shade: v, mc:params.get("mc")||"", limit: String(d)')
replace('i("option",{value:"unassigned",children:"Unscheduled"}),','i("option",{value:"scheduled",children:"Scheduled"}),i("option",{value:"unassigned",children:"Unscheduled"}),')
filter_start=source.index("i('div',{class:'order-filters',children:[",source.index('function nr('))
filter_end=source.index(",filters.all===",filter_start)
source=source[:filter_start]+"""i('div',{class:'order-filters',children:[
      i(N,{label:'Search',children:i('input',{class:'input',value:filters.q,placeholder:'Order, fabric or colour',onInput:e=>change('q',e.target.value)})}),
      i(N,{label:'Order IDs',children:i('input',{class:'input',value:filters.oid,placeholder:'One or more Order IDs',onInput:e=>change('oid',e.target.value)})}),
      datalist('customer','Customer',Q.custs),dropdown('status','Planning status',Q.statuses)
    ]}),i('details',{class:'order-advanced',open:advanced||undefined,children:[
      i('summary',{children:'More filters'}),
      i('div',{class:'order-filters',children:[
        datalist('brand','Brand',Q.brands),datalist('fabric','Fabric / Article',Q.fabrics),datalist('colour','Colour',Q.colours),
        ...[['order','Order number'],['lot','Manual lot or lot reference']].map(([key,label])=>i(N,{label,children:i('input',{class:'input',value:filters[key],onInput:e=>change(key,e.target.value)})},key)),
        dropdown('risk','Dye deadline check',Q.risks),!merch&&dropdown('merch','Merchandiser',['(none)',...(Q.merchs||[])]),
        i(N,{label:'Sort by',children:i('select',{class:'input',value:filters.sort,onChange:e=>change('sort',e.target.value),children:[['','Plan sequence'],['cust','Customer'],['order','Order number'],['oid','Order ID'],['fabric','Fabric'],['colour','Colour'],['pendKg','Pending KG'],['req','Requirement date'],['del','Delivery date'],['status','Status']].map(([value,label])=>i('option',{value,children:label},value))})}),
        i(N,{label:'Sort direction',children:i('select',{class:'input',value:filters.dir||'asc',onChange:e=>change('dir',e.target.value),disabled:!filters.sort,children:[i('option',{value:'asc',children:'Ascending'}),i('option',{value:'desc',children:'Descending'})]})})
      ]})
    ]})"""+source[filter_end:]
replace("  const serialized=new URLSearchParams(filters)", "  const advanced=['brand','fabric','colour','order','lot','risk','merch','sort'].some(key=>filters[key]);\n  const serialized=new URLSearchParams(filters)")
start=source.index('function Ep({')
end=source.index('function Bo(',start)
source=source[:start]+'''function liveBoardPath(tv) {
  const params=new URLSearchParams();
  if(tv) params.set('tv','1');
  if(new URLSearchParams(window.location.search).get('schedule')==='upcoming') params.set('schedule','upcoming');
  return '/live'+(params.size?'?'+params:'');
}
function Ep({tv,controls,notice}) {
  return i(LiveBoard,{tv,controls,notice,enterTV:()=>ci(liveBoardPath(true))});
}
'''+source[end:]
replace("const [fullscreen,setFullscreen]=Z(false),[notice,setNotice]=Z(''),live=Pa();", "const [fullscreen,setFullscreen]=Z(false),[notice,setNotice]=Z('');")
replace("function TvWorkspace({user,route})", "function TvWorkspace({root})")
replace("const host=plannerRoot?.getRootNode()?.host;", "const host=root.getRootNode().host;")
replace("    if(!host)return;\n    host.dataset.tvMode='true';", "    host.dataset.tvMode='true';")
replace("    const key=event=>{if(event.key==='Escape'&&!document.fullscreenElement){event.preventDefault();leave();}};",
        "    const key=event=>{if(event.key==='Escape'&&!fullscreenRef.current&&!document.fullscreenElement){event.preventDefault();leave();}};")
replace("  const leave=()=>ci('/live');", "  const leave=()=>ci(liveBoardPath(false));\n  const fullscreenRef=Ki(false);")
replace("    const sync=()=>setFullscreen(document.fullscreenElement===host);",
        "    const sync=()=>{fullscreenRef.current=document.fullscreenElement===host;setFullscreen(fullscreenRef.current);};")
start=source.index("  return i('div',{class:'integrated-tv")
end=source.index("// One integrated React workspace",start)
source=source[:start]+'''  const controls=i('div',{class:'tv-control-actions',children:[
    i('button',{type:'button',class:'btn outline small',onClick:toggleFullscreen,children:fullscreen?'Exit fullscreen':'Fullscreen'}),
    i('button',{type:'button',class:'btn outline small',onClick:leave,children:'Exit TV mode'})
  ]});
  return i('div',{class:'integrated-tv planner-scroll',children:i(Ep,{tv:true,controls,
    notice:notice&&i('p',{role:'status',class:'clean-alert tv-control-notice',children:notice})})});
}
'''+source[end:]
replace("function PlannerShell({user,app,route})", "function PlannerShell({user,app,route,root})")
replace("i(TvWorkspace,{user,route})", "i(TvWorkspace,{root})")
replace("i(PlannerShell,{user:session.user,app:session.app,route})","i(PlannerShell,{user:session.user,app:session.app,route,root})")
replace('function OpeningWorkloadReview({data}) {','''function OpeningWorkloadReview({data}) {
  const labels={WEIGHT_REVIEW:"Check the batch weight",NO_COMPATIBLE_MACHINE:"No compatible machine",
    OVER_CAPACITY:"Batch exceeds the allowed load",BELOW_MINIMUM:"Below the minimum load",
    MACHINE_UNAVAILABLE:"Compatible machines unavailable",NO_FREE_SLOT:"Waiting for a free slot",NOT_COMPATIBLE:"Review batch requirements"};
''')
replace('x.reason||"No suitable machine"].map', '''i("details",{children:[i("summary",{children:labels[x.code]||"Review machine fit"}),i("p",{children:x.reason}),x.compatibleMachines?.length>0&&i("p",{children:x.compatibleMachines.join(", ")})]})].map''')
replace("import ClosingBatch", "import LotMakingCard from './lot-making-card.jsx';\nimport ClosingBatch")
lot_start=source.index('function co({ l: p, day: a, canEdit: o, onSaved: r })')
lot_end=source.index('function $p(',lot_start)
source=source[:lot_start]+'''function co({l,day,canEdit,onSaved,overdue}) {
  const confirm=vi();
  return i(LotMakingCard,{lot:l,day,canEdit,overdue,confirm,save:L,formatKg:R,formatAudit:hi,stockBadge:Va(l.stock),
    onSaved:async result=>{await onSaved();if(result.replanned)C();}});
}
'''+source[lot_end:]
replace('    J = ii() > o.greigeBy && w.length > 0,\n','')
replace('    $ = new Map();\n  for (let y of w)', '    J = ii() > o.greigeBy && k.some(lot=>!lot.greige && !lot.closing?.status),\n    $ = new Map();\n  for (let y of w)')
replace('["todo", `To make (${w.length})`],\n                    ["made", "Made"],\n                    ["short", "Short"],\n                    ["all", "All"],',
        '["todo", `Pending (${w.length})`],\n                    ["made", `Made (${b.made})`],\n                    ["short", `Greige short (${b.short})`],\n                    ["all", `All (${b.lots})`],')
replace('class: "input",\n                  style: { width: "220px" },\n                  placeholder: "Find lot / ID / fabric / colour",',
        'class: "input lot-making-search",\n                  placeholder: "Find lot / ID / fabric / colour",')
replace('class: "toolbar",\n            children: [\n              i(\n                pi,\n                {\n                  value: n,\n                  onChange: v,\n                  options: [\n                    ["todo",',
        'class: "toolbar lot-making-toolbar",\n            children: [\n              i(\n                pi,\n                {\n                  value: n,\n                  onChange: v,\n                  options: [\n                    ["todo",')
replace('class: "chips mb12",\n      children: ["ALL", ...n].map',
        'class: "chips mb12 lot-making-machine-filter",\n      children: ["ALL", ...n].map')
replace('n === "todo" ? "Every lot of this day is made" : "No lots here"', '"No matching lots"')
replace('{ l: y, day: p, canEdit: g, onSaved: r },',
        '{ l: y, day: p, canEdit: g, onSaved: r, overdue:J&&!y.closing?.status },')
replace('function Hi({ ids:', '''function orderHoldMessage(result,action) {
  const summary=result.n+(action==='hold'?' orders placed on hold.':' orders released.');
  const skipped=(result.skipped||[]).map(row=>row.id+' · '+row.reason).join(' ');
  return [summary, skipped, result.planError].filter(Boolean).join(' ');
}
function Hi({ ids:''')
replace('`${e.n} order line(s) on hold - the plan was refreshed.`','orderHoldMessage(e,"hold")')
replace('d(`${b.n} released - the plan was refreshed.`, "ok")','d(orderHoldMessage(b,"release"), "ok")')
replace('a(`${y.n} released - plan refreshed`, "ok")','a(orderHoldMessage(y,"release"), "ok")')
replace('a(y ? "Approved - on hold, plan refreshed" : "Request rejected", "ok")','a(y ? orderHoldMessage(A,"hold") : "Request rejected", "ok")')
replace('p.status === "On hold" &&\n              i(', '(p.hold || p.status === "On hold") &&\n              i(')
replace('{ kind: "primary", onClick: m, children: "Release" }','{ kind: "primary", onClick: m, disabled:!!p.holdEligibility?.release, title:p.holdEligibility?.release, children: "Release" }')
replace('p.status !== "On hold" &&\n              p.scope &&','!p.hold && p.status !== "On hold" &&\n              p.scope &&')
replace('onClick: () => n([h]),\n                  children: "Hold",','onClick: () => n([h]),\n                  disabled:!!p.holdEligibility?.hold, title:p.holdEligibility?.hold,\n                  children: "Hold",')
replace("    toast(`${result.n} records updated. ${result.replanned?'Plan refreshed.':result.error?'Re-plan pending: '+result.error:'Re-plan pending.'}`,result.replanned?'ok':'warn');","    toast(action==='hold'||action==='release'?orderHoldMessage(result,action):result.unchanged?'Existing fixed or FIRST priorities retained.':`${result.n} records updated. ${result.replanned?'Plan refreshed.':result.error?'Re-plan pending: '+result.error:'Re-plan pending.'}`,result.skipped?.length||(!result.replanned&&!result.unchanged)?'warn':'ok');")

start = source.index('function ColourMasterImport(')
end = source.index('function $r(',start)
source = source[:start]+source[end:]
replace('m && i(ColourMasterImport, { onSaved: () => { r(); C(); } }),','m && i("a",{class:"btn outline mb12",href:"/imports/colours",children:"Import colours"}),')
start = source.index('function Or(')
end = source.index('    f = o.items.filter(',start)
begin = source.index('  let l = async',start)
source = source[:begin]+'  let '+source[end:].lstrip()
start = source.index('                          h &&\n                            i(\n                              Ii,',source.index('function Or('))
end = source.index('                        ],',start)
source = source[:start]+'''                          h && i("a",{class:"btn outline",href:"/imports/jobwork",children:"Upload Jobwork report"}),
'''+source[end:]
replace('    [n, v] = Z(""),\n    [c, d] = Z(focus?"all":"open"),','    [c, d] = Z(focus?"all":"open"),')

replace('          !p.lk &&\n            p.tag &&\n            p.tag.startsWith("PRE-PLAN") &&', '          (p.prePlan || (!p.lk && p.tag?.startsWith("PRE-PLAN"))) &&')
replace('{ class: "tagline", children: "PRE-PLAN" }','{ class: "tagline", children: p.prePlan || "Fixed Plan" }')
replace("['Status',x=>i(M,{children:x.status})]", "['Status',x=>i('div',{class:'row wrap gap4',children:[i(M,{children:x.status}),x.prePlan&&i(M,{kind:'info',children:x.prePlan})]})]")
replace('if (f.ok) r("Saved - plan refreshed", "ok"), o();','if (f.ok) r(f.replanned?"Hold saved. Plan refreshed.":("Hold saved. "+(f.planError||"")), f.planError?"warn":"ok"), o();')
replace('title: p.id ? "Hold list row" : "Add to the hold list",','title: p.hold==="Y" && p.why==="Customer short closed / cancelled" ? "Customer closure · enter a note to reopen" : p.id ? "Hold list row" : "Add to the hold list",')
replace('if ((await L("/api/holds/delete", { id: p.id })).ok) o();','const result=await L("/api/holds/delete", { id: p.id });\n      if(result.ok)o();else r(result.error,"err");')

# Keep only actionable information in the default department views.
replace('class: "lots-grid",\n            children: k.map((y) =>', 'class: "lots-grid lot-making-grid",\n            children: k.map((y) =>')
replace('        p.swatch\n          ? i(Wi, { text: p.swatch }, void 0, !1, void 0, this)\n          : i(\n              "span",\n              { class: "small muted", children: "Shade standard: not given" },\n              void 0,\n              !1,\n              void 0,\n              this,\n            ),', '        p.swatch && i(Wi, { text: p.swatch }),')
replace('children:"Machine plan — draft only"', 'children:"Draft Machine Plan"')
replace('children:"Draft — not released for production"', 'children:"Production release pending"')
replace('i("p",{children:"These records are retained but excluded from actionable finishing. Correct actual dyed KG/date in Dye-house Closing."}),i("details",{children:[i("summary",{children:"View affected lots"}),',
        'i("details",{children:[i("summary",{children:"View affected lots"}),i("p",{children:"Correct the dyed KG or date in Dye-house Closing before recording finishing."}),')
replace("action==='preplan'&&i(N,{label:'Scheduling priority'", "action==='preplan'&&i(N,{label:'Priority'")
replace("'FIRST — earliest eligible slot'", "'FIRST · earliest slot'")
replace("redye&&i('p',{class:'small muted',children:'Choose a verified original dyed lot and enter actual rejected KG. If no closed lot is listed, check the recorded dye-house actuals or the closed lot references in the latest Pendency. Active requests are shown below each order. Manage them in Stages → Re-dye list. Exclude unavailable orders to proceed with the rest. Shared physical lots need separate reconciliation.'}),",
        "redye&&selected.some(row=>!refs(row).length)&&i('details',{class:'small muted',children:[i('summary',{children:'Find a missing original lot'}),i('p',{children:'Check Dye-house Closing or the closed lots in Pendency. Reconcile shared physical lots before requesting re-dye.'})]}),")
replace('No verified closed lot — see instructions above','No verified closed lot')

replace('n(c) === 0\n                ? "all made"\n                : `${c.counts.made}/${c.counts.lots} made`',
        'c.counts.short\n                ? `${c.counts.made} made · ${c.counts.short} short`\n                : n(c) === 0 ? "All made" : `${c.counts.made}/${c.counts.lots} made`')
replace('doneOf: (y) => !!y.greige', 'doneOf: (y) => y.greige === "MADE"')
overview_start = source.index('function vo({ day:')
overview_end = source.index('function co(', overview_start)
overview = source[overview_start:overview_end]
warning = overview.index('              J &&\n                i(\n                  "div",')
warning_end = overview.index('\n            ],', warning)
overview = overview[:warning] + overview[warning_end:]
overview = overview.replace('children: "Greige lots for dyeing on"', 'children: "Dyeing date"')
overview = overview.replace('children: "Late"', 'children: "Overdue"')
source = source[:overview_start] + overview + source[overview_end:]
replace('Planning approves, changes or rejects every request. A request has no effect on the plan until it is approved.',
        'Planning approval is required.')
replace('                          "div",\n                          {\n                            class: "small muted mt8",\n                            children:\n                              "Every open entry becomes its own lot on the next plan day, before the ERP lines - one lot per entry, never clubbed. For an order dyed already (also before the planner was used): Orders > open the line > Re-dye or Rejection. Metres-short entries are made by themselves when the finishing department enters fewer metres than planned.",\n                          },',
        '                          "details",\n                          {\n                            class: "small muted",\n                            children: [i("summary",{children:"How re-dye work is queued"}),\n                              i("p",{children:"Open requests are planned as individual lots. Finishing shortages create requests automatically. For earlier dyed orders, open the order and record the re-dye or rejection."})],\n                          },')

path.write_text(source,encoding='utf-8')
