# Owner policy 10-Dec-2026 (cli-audit/PENDENCY-FIRST-WORKFLOW.md section 4): record-level exceptions on the existing pages.
#  - Today: held orders with exact reasons + "Sync latest Open Job Cards"; "Closed in Pendency - stale Open Job Card"
#    (informational); dye-house closing NOT UPDATED task. None of these stop independent verified work.
#  - Issue: a held lot shows "Held - reason" whatever its stock state (it is never issued; use Issue ready).
#  - Machine plan: held lots tagged HELD; lot dialog explains why.
#  - Settings: default pairs per KG for eligible PRS (owner policy 10 pairs = 1 KG).
import sys
from pathlib import Path
p=Path(sys.argv[1]); s=p.read_text(encoding='utf8')
def replace_once(a,b):
 global s
 if s.count(a)!=1: raise SystemExit(f'p30 expected one match, got {s.count(a)}: {a[:90]}')
 s=s.replace(a,b,1)

component=r'''function OwnerExceptions({ex,busy,onSync}) {
  if(!ex)return null;
  const held=ex.held||[],stale=ex.staleClosedDetails||[],closing=ex.closingPending||[];
  if(!held.length&&!stale.length&&!closing.length)return null;
  const cards=x=>(Array.isArray(x.jobCards)?x.jobCards:String(x.jobCards||"").split(",")).map(v=>String(v).trim()).filter(Boolean).join(", ");
  return i("div",{class:"col gap8 owner-exceptions",role:"region","aria-label":"Planning exceptions",children:[
    held.length>0&&i("div",{class:"simple-review exception-held",children:[
      i("strong",{children:`${ex.heldOrders||held.length} order${(ex.heldOrders||held.length)===1?"":"s"} held - existing Job Card reconciliation`}),
      i("div",{class:"small",children:"Only these orders wait. Their existing Job Card material is not recreated; any remaining demand is drafted in their own lots, which cannot be issued until resolved. Every independent verified lot is planned and can be issued."}),
      i("details",{class:"clean-details",children:[i("summary",{children:"Show held orders and reasons"}),
        i("ul",{class:"exception-list",children:held.slice(0,150).map(h=>i("li",{children:[i("b",{children:h.orderId}),i("span",{children:" - "+(h.reasons||[]).join("; ")})]},h.orderId))}),
        held.length>150&&i("div",{class:"tiny muted",children:`+${held.length-150} more (search the order on Plan)`})]}),
      i("div",{class:"row wrap gap8",children:[i(U,{kind:"outline",disabled:!!busy,onClick:onSync,children:busy==="sync"?"Syncing...":"Sync latest Open Job Cards"}),i("span",{class:"tiny muted",children:"Import the latest complete Open Job Cards in ERP Imports first, then sync."})]})
    ]}),
    stale.length>0&&i("details",{class:"clean-details exception-info",children:[
      i("summary",{children:`Closed in Pendency - stale Open Job Card (${ex.staleClosed||stale.length}) - information only`}),
      i("div",{class:"tiny muted",children:"The Pendency marks these lots closed (C); the Open Job Cards report still lists them. They are never dyed again and do not block planning or issue. No actual date or KG is assumed."}),
      i("ul",{class:"exception-list",children:stale.slice(0,150).map((x,k)=>i("li",{children:[i("b",{children:x.orderId}),i("span",{children:` - lot ${x.lot||"-"}${cards(x)?" - JC "+cards(x):""}${x.kg?` - ${R(x.kg)} kg`:""}`})]},x.orderId+"|"+x.lot+"|"+k))})
    ]}),
    closing.length>0&&i("div",{class:"simple-review exception-closing",children:[
      i("strong",{children:"Dye-house closing NOT UPDATED"}),
      i("div",{class:"small",children:ex.closingWarning||"Enter the dye-house closing of the issued days."}),
      i("div",{class:"tiny muted",children:"Issued lots stay reserved until closed; planning and issue of other work continue."}),
      i("a",{class:"btn outline small",href:"#/closings",children:"Complete closing"})
    ]})
  ]});
}
'''
replace_once('function DirectProductionPanel({data,reload}) {',component+'function DirectProductionPanel({data,reload}) {')
replace_once('''\n        !ready.stockError&&!ready.openingError&&actualErrors.length>0&&i("div",{class:"simple-review",children:[i("strong",{children:"Next action"})''',
 '''\n        i(OwnerExceptions,{ex:ready.exceptions,busy,onSync:take}),\n        !ready.stockError&&!ready.openingError&&actualErrors.length>0&&i("div",{class:"simple-review",children:[i("strong",{children:"Next action"})''')

# Issue: a held lot always shows why it is not issued.
replace_once('''Y.markInfo &&
                                                  (Y.stock === "ok" ||''','''Y.markInfo &&
                                                  (Y.markSrc === "opening" || Y.stock === "ok" ||''')

# Machine plan cell: HELD tag + hatched outline.
replace_once('''        class: `lotcell s${p.seq}`,''','''        class: `lotcell s${p.seq}${p.opHold ? " op-held" : ""}`,''')
replace_once('''          p.rules && p.rules.length > 0 &&
            i("div", { class: "tagline rule-tag", title: "Rules: " + p.ruleTxt, children: "RULE " + p.rules.join(", ") }),''','''          p.rules && p.rules.length > 0 &&
            i("div", { class: "tagline rule-tag", title: "Rules: " + p.ruleTxt, children: "RULE " + p.rules.join(", ") }),
          p.opHold && i("div", { class: "tagline held-tag", title: "Held: existing Job Card reconciliation - not issuable until resolved", children: "HELD" }),''')

# Lot dialog: the exact hold reason.
replace_once('''                    class: "col gap16",
                    children: [
                      i(
                        "div",
                        {
                          class: "row wrap",
                          children: [
                            i(ri, { name: r.shade }, void 0, !1, void 0, this),''','''                    class: "col gap16",
                    children: [
                      r.openingHold && i(V, { kind: "warn", children: ["Held: ", r.openingHold, ". Not issuable until the existing Job Card is reconciled (sync the latest Open Job Cards)."] }),
                      i(
                        "div",
                        {
                          class: "row wrap",
                          children: [
                            i(ri, { name: r.shade }, void 0, !1, void 0, this),''')

# Settings: owner default pairs per KG for eligible PRS.
replace_once('''            d: "MTR: kg = metres x width x GSM / 1000 - SQM: kg = SQM x GSM / 1000 - KGS as is - PRS only for the items below",
            children: [''','''            d: "MTR: kg = metres x width x GSM / 1000 - SQM: kg = SQM x GSM / 1000 - KGS as is - PRS: default pairs per KG, or an exact verified article rule below",
            children: [
              i(N, { label: "Default pairs per KG for eligible PRS (owner policy: 10 pairs = 1 KG)", children: [
                i("input", { class: "input", type: "number", min: 1, max: 1000, step: "any", inputMode: "decimal", style: { maxWidth: "140px" },
                  value: n.prsDefaultPpk ?? 10, "aria-label": "Default pairs per KG for PRS",
                  onInput: (e) => l("prsDefaultPpk", e.currentTarget.value === "" ? "" : Number(e.currentTarget.value)) }),
                i("div", { class: "tiny muted", children: "A measured physical KG or a verified article rule below takes precedence. Saving a blank or invalid value is refused." }) ] }),''')

# File-back (owner policy Q31-Q32): independent lots save on their own. The panel lists every rejected row with its
# sheet, row, column, value, reason and correction, and refreshes the page when some lots were saved.
replace_once('''function DepartmentFileBack({kind,day=0,reload}) {
  const toast=u(),[busy,setBusy]=Z(false),[message,setMessage]=Z("");''','''function DepartmentFileBack({kind,day=0,reload}) {
  const toast=u(),[busy,setBusy]=Z(false),[message,setMessage]=Z(""),[problems,setProblems]=Z([]);''')
replace_once('''    setBusy(true);setMessage("");
    try {
      const result=await zi(url,files[0]);
      if(!result.ok)throw new Error(result.error||"File-back failed.");
      setMessage(`${result.entries} rows updated. ${result.message||""}`);
      toast(`${result.entries} rows updated.`,"ok"); C(); await reload();
    } catch(e){setMessage(e.message);toast(e.message,"err",9000);}finally{setBusy(false);}''','''    setBusy(true);setMessage("");setProblems([]);
    try {
      const result=await zi(url,files[0]);
      if(!result.ok){
        if(result.entries>0||result.committedGroups>0){C();await reload();}
        setProblems(Array.isArray(result.errors)?result.errors:[]);
        throw new Error(result.error||"File-back failed.");
      }
      setMessage(`${result.entries} rows updated. ${result.message||""}`);
      toast(`${result.entries} rows updated.`,"ok"); C(); await reload();
    } catch(e){setMessage(e.message);toast(e.message,"err",9000);}finally{setBusy(false);}''')
replace_once('''message&&i("div",{role:"status",class:"small",children:message}),(kind==="closing"||kind==="finishing")''','''message&&i("div",{role:"status",class:"small",children:message}),
    problems.length>0&&i("div",{class:"tablewrap fileback-errors",role:"region","aria-label":"Rows not saved",tabIndex:0,children:i("table",{class:"t small",children:[
      i("caption",{class:"small",children:`${problems.length} row${problems.length===1?"":"s"} not saved. Correct them and upload the same file again - rows already saved are not saved twice.`}),
      i("thead",{children:i("tr",{children:["Sheet","Row","Column","Value","Reason","Correction"].map(h=>i("th",{scope:"col",children:h},h))})}),
      i("tbody",{children:problems.slice(0,200).map((e,n)=>i("tr",{children:[e.sheet,e.row,e.column||"-",e.value===""||e.value==null?"(blank)":e.value,e.reason,e.correction].map((v,k)=>i("td",{children:String(v??"")},k))},n))})]})}),
    (kind==="closing"||kind==="finishing")''')

# TV board: a factory TV must show when its live updates are interrupted (it reconnects by itself and reloads).
replace_once("""function TvWorkspace({user,route}) {
  const [fullscreen,setFullscreen]=Z(false),[notice,setNotice]=Z('');""","""function TvWorkspace({user,route}) {
  const [fullscreen,setFullscreen]=Z(false),[notice,setNotice]=Z(''),live=Pa();""")
replace_once("""i('div',{class:'tv-controls-title',children:[i(F,{n:'tv'}),i('strong',{children:'Production TV board'})]})""","""i('div',{class:'tv-controls-title',children:[i(F,{n:'tv'}),i('strong',{children:'Production TV board'}),i('span',{class:'planner-live tv-live',role:'status',children:[i('span',{class:'live'+(live?'':' off')}),live?'Live':'Connecting']})]})""")
# Issued plan header: snapshots issued before the issuer was recorded (or seeded fixtures) have no "by" -
# never print "by undefined".
replace_once("""`- ${gi(v.issuedAt)} by ${v.issuedBy}`""","""`- ${gi(v.issuedAt)}${v.issuedBy?` by ${v.issuedBy}`:""}`""")
# Colour review (P10): a colour whose name contradicts its code, or a code read as two shades, carries a check note
# from the engine; show it next to the shade so the colour master is confirmed instead of trusting the literal name.
replace_once("""{ h: "Lines", n: !0, r: (e) => e.lines },""","""{ h: "Lines", n: !0, r: (e) => e.lines },
                              { h: "Check", r: (e) => e.check ? i("span", { class: "small", role: "note", style: { color: "var(--warn-text)" }, children: e.check }, void 0, !1, void 0, this) : "" },""")
# Excel takeover preview (T01): what the takeover does not migrate (dynamic LOT_LINES) is stated before Apply.
replace_once("""children: "Found in the workbook:",""","""children: v.unsupported?.length ? ["Found in the workbook:", i("div", { class: "small", role: "note", style: { color: "var(--warn-text)", marginTop: "4px" }, children: "Not migrated: " + v.unsupported.join(" ") }, void 0, !1, void 0, this)] : "Found in the workbook:",""")
p.write_text(s,encoding='utf8')
print('p30 owner policy UI applied')
