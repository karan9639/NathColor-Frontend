# Versioned Excel file-back controls on the actual department screens.
import sys
from pathlib import Path
p=Path(sys.argv[1]); s=p.read_text(encoding='utf8')
def replace_once(a,b):
 global s
 if s.count(a)!=1: raise SystemExit(f'p28 expected one match, got {s.count(a)}: {a[:90]}')
 s=s.replace(a,b,1)
component='''function DepartmentFileBack({kind,day=0,reload}) {
  const toast=u(),[busy,setBusy]=Z(false),[message,setMessage]=Z("");
  const url="/api/file-back/"+kind+(day?"/"+day:"");
  const upload=async files=>{
    if(busy||files?.length!==1)return;
    setBusy(true);setMessage("");
    try {
      const result=await zi(url,files[0]);
      if(!result.ok)throw new Error(result.error||"File-back failed.");
      setMessage(`${result.entries} rows updated. ${result.message||""}`);
      toast(`${result.entries} rows updated.`,"ok"); C(); await reload();
    } catch(e){setMessage(e.message);toast(e.message,"err",9000);}finally{setBusy(false);}
  };
  const prepare=async files=>{
    if(busy||files?.length!==1)return;
    setBusy(true);setMessage("");
    try {
      const resp=await fetch(url+"/prepare",{method:"POST",credentials:"same-origin",body:files[0],headers:{"x-jki":"1","content-type":"application/octet-stream"}});
      if(!resp.ok){const res=await resp.json();throw new Error(res.error||"Legacy preparation failed.");}
      const link=document.createElement("a"),obj=URL.createObjectURL(await resp.blob());link.href=obj;link.download="Review_"+kind+".xlsx";document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(obj),1000);setMessage("Review workbook downloaded. No production records changed. Open Legacy review, check the copied actuals and upload the workbook.");
    }catch(e){setMessage(e.message);toast(e.message,"err",9000);}finally{setBusy(false);}
  };
  return i("details",{class:"card pad mb12",children:[i("summary",{children:"Excel work offline / file back"}),i("div",{class:"col gap8 mt8",children:[i("p",{class:"small muted",children:"Download Excel, fill actual values and upload it here. Changed actuals are detected automatically. Original factory files are accepted when actual rows match safely. Unchanged rows and blank optional inputs leave existing data unchanged. Conflicts are rejected."}),i(x,{href:url+".xlsx",children:"Download editable Excel"}),i(Ii,{label:"Upload completed Excel",accept:".xlsx",multiple:false,busy:busy?"Updating…":"",onFiles:upload}),i(Ii,{label:"Prepare existing factory Excel (review only)",accept:".xlsx",multiple:false,busy:busy?"Preparing…":"",onFiles:prepare}),message&&i("div",{role:"status",class:"small",children:message}),kind==="closing"&&i("p",{class:"small muted",children:"After uploading, review actuals and Send to Planning. Shared partial batches may require the on-screen allocation form."})]})]});
}
'''
# Add the controls within each existing page, using its existing ownership check.
for name,marker,expr in [
 ('vo','let z = [...$.values()].sort','g&&i(DepartmentFileBack,{kind:"lotmaking",day:p,reload:r}),'),
 ('go','function go({ day:','h&&i(DepartmentFileBack,{kind:"labdip",day:p,reload:r}),'),
 ('Ea','function Ea({ user:','t&&i(DepartmentFileBack,{kind:"finishing",reload:n}),'),
 ('mo','function mo({ day:','(a.role==="planner"||a.role==="dyehouse")&&i(DepartmentFileBack,{kind:"closing",day:p,reload:()=>{c();C();}}),')]:
 start=s.index(marker); at=s.index('children: [',s.index('return i(\n    "div",',start))+len('children: [')
 s=s[:at]+'\n        '+expr+s[at:]
replace_once('function DirectProductionPanel({data,reload}) {',component+'\nfunction DirectProductionPanel({data,reload}) {')
# Supporting sources are optional for draft. Navigate to existing verified host imports.
replace_once('i("summary",{children:"Data details & manual options"}),i("div",{class:"col gap8",children:[','''i("summary",{children:"Supporting imports & Excel files"}),i("div",{class:"col gap8",children:[
        i("p",{class:"small muted",children:"Pendency is enough for a draft. For issue, import verified stock and opening work. Department actuals are entered on their own tabs."}),
        i("div",{class:"row wrap gap8",children:[i("a",{class:"btn outline small",href:"/imports/job-cards-opening",children:"Open Job Cards"}),i("a",{class:"btn outline small",href:"/imports/job-cards-closing",children:"Closed Job Cards (optional reconciliation)"}),i("a",{class:"btn outline small",href:"/imports/greige-stock-u2",children:"Greige stock U-2"}),i("a",{class:"btn outline small",href:"/imports/greige-stock-u3",children:"Greige stock U-3"}),i("a",{class:"btn outline small",href:"#/jobwork",children:"Jobwork import / export"}),i("a",{class:"btn outline small",href:"#/greige/stock",children:"Greige / lot making"})]}),
        i("div",{class:"row wrap gap8",children:[i(x,{href:"/api/export/input/P.xlsx",children:"Saved Pendency"}),i(x,{href:"/api/export/input/J.xlsx",children:"Saved opening"}),i(x,{href:"/api/export/input/G.xlsx",children:"Saved stock"})]}),''')
replace_once('`Jobwork list: ${b.items} lines${b.newIds ? ` (${b.newIds} new Jobwork IDs given)` : ""} - plan refreshed.`','`Jobwork list: ${b.items} lines. ${b.reviewCount||0} require review. Existing omitted lines retained.`,') if False else None
# Surface parser review count without adding another page.
replace_once('`Jobwork list: ${b.items} lines${b.newIds ? ` (${b.newIds} new Jobwork IDs given)` : ""} - plan refreshed.`,', '`Jobwork list: ${b.items} lines; ${b.reviewCount||0} require review. Omitted lines retained.`,')
# Retire obsolete direct closing upload from the UI; file back now has revision checks.
replace_once('a.role === "planner" &&\n          i(\n            "div",\n            {\n              class: "card pad mt24",\n              children: [\n                i(\n                  "h3",\n                  { children: "Closing file filled offline?" },','false &&\n          i(\n            "div",\n            {\n              class: "card pad mt24",\n              children: [\n                i(\n                  "h3",\n                  { children: "Closing file filled offline?" },')
p.write_text(s,encoding='utf8')
