# Keep the inventory report in NathColor; retain planning-only exceptions and
# the optional standalone workbook workflow. Applied after the existing patches.
from pathlib import Path
import sys
p=Path(sys.argv[1]); s=p.read_text(encoding='utf-8')
def rep(old,new):
    global s
    if old not in s: raise RuntimeError('Missing stock sync anchor: '+old[:140])
    s=s.replace(old,new,1)
rep('  const generate=async()=>{\n    if(busy||!forecastReady)return;', '''  const take=async()=>{
    if(busy)return;
    setBusy("sync");setError("");
    try{
      const q=await L("/api/nath/refresh",{what:"planning"});
      if(!q.ok)throw new Error(q.error||"Could not sync planning data.");
      const readiness=q.nath?.readiness||{};
      if(q.opening?.ok===false)setError(q.opening.error||"Open Job Cards require review.");
      else if(!manualStock&&!readiness.stockSynced)setError(readiness.stockError || `No verified KG stock synchronized for ${readiness.stockUnit || "the selected unit"}. Check the current stock and mappings, then sync again.`);
      else if(q.skipped&&!q.opening)toast("No NathColor inputs to sync in the selected source mode.","warn");
      else toast("NathColor data synchronized.","ok");
    }catch(e){setError(e.message||"Could not sync planning data.");}
    finally{C();await reload();setBusy("");}
  };
  const uploadStock=async selected=>{
    if(!selected?.[0]||busy)return;
    setBusy("stock");setError("");
    try{const q=await zi("/api/import",selected[0]);if(!q.ok||q.kind!=="G")throw new Error(q.error||"Select a Greige Stock report.");toast("Stock report saved.","ok");}catch(e){setError(e.message);}finally{C();await reload();setBusy("");}
  };
  const generate=async()=>{
    if(busy||!forecastReady)return;''')
rep('status("Greige Stock",ready.stock&&!!ready.stockSynced,manualStock?files.G?.name:"NathColor · U-2 + U-3",i("div",{class:"col gap8 stock-actions",children:manualStock?[i("a",{class:"btn ghost",href:"#/stock",children:"Upload Greige Stock"})]:[i("a",{class:"btn ghost",href:"/imports/greige-stock-u2",target:"_top",children:"Update U-2 stock"}),i("a",{class:"btn ghost",href:"/imports/greige-stock-u3",target:"_top",children:"Update U-3 stock"})]}),stockStatus)', '''status("Greige Stock",ready.stock&&!!ready.stockSynced,manualStock?files.G?.name:`NathColor · ${ready.stockUnit || "Unit not configured"}${data.greige?.at?" · "+hi(data.greige.at):""}`,manualStock?i(Ii,{label:"Upload Greige Stock",accept,multiple:false,busy:busy==="stock"?"Uploading…":busy?"Please wait…":"",onFiles:uploadStock}):i("a",{class:"btn ghost",href:"/stock/greige",target:"_top",children:"View Greige Stock"}),stockStatus)''')
# The main action bar owns synchronization. Keep Generate distinct from sync.
rep('i("div",{class:"direct-actionbar",children:[i(U,{kind:"primary",icon:"repeat",disabled:!!busy||!forecastReady,onClick:generate', 'i("div",{class:"direct-actionbar",children:[i(U,{kind:"outline",icon:"repeat",disabled:!!busy,onClick:take,children:busy==="sync"?"Synchronizing…":"Take it now"}),i(U,{kind:"primary",icon:"repeat",disabled:!!busy||!forecastReady,onClick:generate')
# Legacy route remains valid for old bookmarks; in integrated mode do not fetch or render the duplicate inventory table.
rep('function Gstock({ user: p }) {', '''function Gstock(props) {
  if(!window.__NATH)return i(LegacyGstock,props);
  return i("section",{class:"card bd col gap12",children:[i("h3",{children:"Greige Stock"}),i("div",{class:"small muted",children:"Inventory is maintained in NathColor. Planning data is synchronized from Planning Data."}),i("div",{class:"row wrap gap8",children:[i("a",{class:"btn primary",href:"/stock/greige",target:"_top",children:"Open Greige Stock"}),props.user.role==="planner"&&i("a",{class:"btn outline",href:"#/nath",children:"Planning Data"})]})]});
}
function LegacyGstock({ user: p }) {''')
# Replace the duplicate report summary/old sync action everywhere it is embedded.
a=s.index('function NathStock('); b=s.index('// People: NathColor accounts',a)
s=s[:a]+'''function NathStock({user:p,upload}) {
  const {data:o,error}=B("/api/nath",[],{live:false});
  if(!o)return error?i(V,{kind:"warn",children:error}):i(T,{});
  if(o.nath?.greigeFrom==="upload")return upload;
  return i("div",{class:"row wrap gap8",children:[i("a",{class:"btn outline",href:"/stock/greige",target:"_top",children:"Open Greige Stock"}),p.role==="planner"&&i("a",{class:"btn ghost",href:"#/nath",children:"Planning Data"})]});
}
'''+s[b:]
# Preserve planner-specific mappings (including U-3), but remove the duplicate
# stock catalogue and outdated explanatory text in the mapping screen.
a=s.index('function ho({ user: p }) {'); b=s.index('function ja(',a); h=s[a:b]
start=h.index('        i(\n          "div",\n          {\n            class: "grid g2",')
end=h.index('        i(\n          "div",\n          {\n            class: "card",',start)
h=h[:start]+'''        i("div",{class:"row wrap gap8",children:[i("a",{class:"btn outline",href:"/stock/greige",target:"_top",children:"Open Greige Stock"}),i("a",{class:"btn ghost",href:"/tools/fabric-mapping",target:"_top",children:"NathColor Fabric Mapping"}),p.role==="planner"&&i("a",{class:"btn ghost",href:"#/nath",children:"Planning Data"})]}),
'''+h[end:]
# The last card is a second inventory list; mapping dropdown choices are retained.
label=h.index('children: "Stock in the report"'); start=h.rindex('        i(\n          "div",',0,label); end=h.index('      ],\n    },\n    void 0,',label)
h=h[:start]+h[end:]; s=s[:a]+h+s[b:]
rep('["stock", "Stock report & names"]','["stock", "Match fabric names"]')
# Remove standalone stock navigation for every role without removing the legacy route.
# The navigation map is initialized before rendering.
rep('  window.__NATH = x;','''  window.__NATH = x;
  for(const groups of Object.values(Ir))for(const group of groups)group[1]=group[1].filter(page=>page!=="stock");
  for(const role of Object.keys(Eo))Eo[role]=Eo[role].filter(page=>page!=="stock");''')
rep('    w = new Set([...(Ir[b] || []).flatMap((A) => A[1]), "search"]),','    w = new Set([...(Ir[b] || []).flatMap((A) => A[1]), "search", ...(window.__NATH?["stock"]:[])]),')
# The old Settings-only integration cards must no longer offer parallel sync buttons.
s=s.replace('pl && x.ordersFrom !== "upload" && i(U, { kind: "primary", icon: "repeat", disabled: !!v, onClick: () => take(), children: v || "Take from NathColor" })','pl && i("a",{class:"btn ghost",href:"#/nath",children:"Planning Data"})')
s=s.replace('(pl || p.role === "greige") && x.greigeFrom !== "upload" && i(U, { icon: "repeat", disabled: !!v, onClick: () => take("greige"), children: "Take it now" })','i("a",{class:"btn ghost",href:"/stock/greige",target:"_top",children:"View stock"})')
s=s.replace('href: "#/stock", children: "Open the stock report"','href: "/stock/greige", target:"_top", children: "Open Greige Stock"')
s=s.replace('the planner matches them by its own name list (Greige stock > Match the names)','review names in Lot making & greige > Match fabric names')
s=s.replace('href:"#/greige/stock",children:missingStock ? "Check stock / match fabric names" : "Check available stock"','href:missingStock?"#/greige/stock":"#/greige/short",children:missingStock ? "Match fabric names" : "Check shortage"')
p.write_text(s,encoding='utf-8',newline='\n')
