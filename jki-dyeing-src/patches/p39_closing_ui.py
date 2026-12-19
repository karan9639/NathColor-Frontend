"""Connect the closing editor and shared request states to the planner runtime."""
from pathlib import Path
import sys

path = Path(sys.argv[1])
source = path.read_text(encoding="utf-8")

def replace(old, new):
    global source
    if source.count(old) != 1:
        raise RuntimeError("Cannot locate planner source: " + old[:100])
    source = source.replace(old, new, 1)

def section(start, end, new):
    global source
    begin = source.index(start)
    finish = source.index(end, begin)
    source = source[:begin] + new + source[finish:]

source = ('import ClosingBatch from "./closing-editor.jsx";\n'
          'import { plannerRequest } from "../services/http/http-errors.js";\n' + source)
section('async function L(p, a, o) {', 'var kp = new Set(),', '''async function L(path, data, method) {
  const result=await plannerRequest(path,{
    method:method || (data===undefined?"GET":"POST"),
    headers:{"x-jki":"1", ...(data===undefined?{}:{"content-type":"application/json"})},
    ...(data===undefined?{}:{body:JSON.stringify(data)})
  });
  if(result.status===401 && !path.startsWith("/api/login") && !path.startsWith("/api/session")) Aa();
  return result;
}
async function zi(path, file, reportDate="", unit="") {
  return plannerRequest(path,{method:"POST",body:file,headers:{
    "x-jki":"1","x-file-name":encodeURIComponent(file.name),
    ...(reportDate?{"x-erp-report-date":reportDate}:{}),
    ...(unit?{"x-erp-unit":unit}:{}),
    "x-file-time":String(file.lastModified?file.lastModified/86400000+25569:0),
    "content-type":"application/octet-stream"
  }});
}
''')
# Keep current data visible during background refresh. Drop it when the route
# requests a different record. Retain the data and expose Retry on a failed reload.
section('function B(p, a = [],', 'function Ra()', '''function B(p, a = [], { live: o = true } = {}) {
  const revision=_r(), [state,setState]=Z({data:null,loading:true,error:"",requestKey:p});
  const sequence=Ki(0);
  const reload=Ua(async () => {
    if(!p)return;
    const id=++sequence.current;
    setState(old=>old.requestKey===p?{...old,loading:!old.data,refreshing:!!old.data}
      :{data:null,loading:true,error:"",requestKey:p});
    const result=await L(p);
    if(id!==sequence.current)return;
    if(result.ok===false) {
      setState(old=>({data:old.requestKey===p?old.data:null,loading:false,refreshing:false,error:result.error,requestKey:p}));
    } else setState({data:result,loading:false,refreshing:false,error:"",requestKey:p});
    return result;
  },[p]);
  s(()=>{reload();return ()=>{sequence.current++;};},[p,o?revision:0,...a]);
  return {...(state.requestKey===p?state:{data:null,loading:!!p,error:"",requestKey:p}),reload};
}
''')
replace('  let { data: o } = B("/api/issued"),\n    r = o ? o.days : null,','  let { data: o, error:loadError, reload } = B("/api/issued"),\n    r = o ? o.days : null,')
replace('  if ((Fi(n + "|" + (r ? r.length : 0)), !r))\n    return i(T, {}, void 0, !1, void 0, this);','''  Fi(n + "|" + (r ? r.length : 0));
  if (!r) return loadError?i(PlanRequestError,{message:loadError,retry:reload}):i(T,{});
''')
section('        i(\n          "div",\n          {\n            class: "chips daychips mb12",','        n\n          ? i(mo,', '''        loadError&&i(PlanRequestError,{message:loadError,retry:reload}),
        i("label",{class:"row wrap mb12",children:["Issued date",i("select",{class:"input",value:String(n),onChange:event=>ci("/closings/"+event.target.value),
          children:[...(r.some(day=>day.day===n)?[]:[i("option",{value:String(n),children:I(n,"dddd dd-mmm-yyyy")},n)]),
            ...r.map(day=>i("option",{value:String(day.day),children:I(day.day,"dddd dd-mmm-yyyy")+(day.open>0?" · "+day.open+" open":"")},day.day))]})]}),
''')
replace('    { data: v, reload: c } = B("/api/issued/" + p, [p]),','    { data: v, reload: c, error:loadError } = B("/api/issued/" + p, [p]),')
replace('    [w, J] = Z(!1),\n    e = a.role === "planner" || a.role === "dyehouse";\n  if (!v) return i(T, {}, void 0, !1, void 0, this);','''    [w, J] = Z(!1),
    sending=Ki(false),
    e = a.role === "planner" || a.role === "dyehouse";
  if (!v) return loadError?i(PlanRequestError,{message:loadError,retry:c}):i(T,{});
''')
replace('        (d === "ALL" || O.mc === d) &&','        (d === "ALL" || !$.includes(d) || O.mc === d) &&')
section('    G = async () => {\n      if (\n        !(await n({\n          title: "Send the closings to planning?",','  return i(\n    "div",\n    {\n      children: [\n        (a.role==="planner"||a.role==="dyehouse")&&i(DepartmentFileBack', '''    G = async () => {
      if(sending.current || !pending)return;
      sending.current=true;
      J(true);
      try{
        const result=await L("/api/closing/send",{day:p});
        if(!result.ok){r(result.error,"err");return;}
        r(result.unchanged?"No new closings to send.":result.replanError?"Closings sent. Review the next plan.":"Closings sent to Planning.",result.replanError?"warn":"ok");
        await c();
      }finally{J(false);sending.current=false;}
    };
''')
replace('        (a.role==="planner"||a.role==="dyehouse")&&i(DepartmentFileBack,{kind:"closing",day:p,reload:()=>{c();C();}}),','''        loadError&&i(PlanRequestError,{message:loadError,retry:c}),
        (a.role==="planner"||a.role==="dyehouse")&&i(DepartmentFileBack,{kind:"closing",day:p,reload:c}),''')
replace('                      class: "lots-grid",\n                      children: Y.map', '                      class: "lots-grid closing-batches",\n                      children: Y.map')
replace('                          to,\n                          { l: O, day: p, canEdit: e, reasons: o, onSaved: c, machineNames: v.machineNames || [] },','''                          ClosingBatch,
                          {lot:O,day:p,canEdit:e,reasons:o,refresh:c,machines:v.machineNames||[],request:L,notify:r,
                            formatDate:day=>I(day,"iso"),today:I(ii(),"iso")},''')
begin=source.index('        false &&\n          i(',source.index('function mo('))
end=source.index('\n      ],',begin)
source=source[:begin]+source[end:]
section('function to({ l: p, day: a, canEdit:', 'var ko =', '')
section('function LotOrderLines(', 'function FinishLotDialog', '')

start = source.index('        !a.data\n', source.index('function br()'))
finish = source.index('        i(\n          "h3",\n          { class: "mt8", children: "Greige, finishing, re-dye, jobwork" }', start)
source = source[:start] + '''        a.error&&i(PlanRequestError,{message:a.error,retry:a.reload}),
        !a.data ? (!a.error&&i(T,{})) : !a.data.days.length ? i(S,{title:"No issued days"})
          : i("div",{class:"col gap8",children:a.data.days.map(day=>i("article",{class:"card pad col gap8",children:[
            i("div",{class:"row wrap gap8",children:[
              i("strong",{class:"grow",children:I(day.day,"dddd dd-mmm-yyyy")}),
              i("span",{class:"small muted",children:[day.lots," lots · ",R(day.kg)," KG"]})
            ]}),
            i("div",{class:"small muted",children:"Issued "+gi(day.at)+(day.by?" by "+day.by:"")}),
            i("div",{class:"row wrap gap4",children:[
              ["pack","Day pack"],["machine","Machine plan"],["lotmaking","Lot making"],["labdip","Lab Dip"],["closing","Closing sheet"]
            ].map(([file,label])=>i(x,{href:`/api/export/day/${day.day}/${file}.xlsx`,children:label},file))})
          ]},day.day))}),
''' + source[finish:]
replace('        !p.data\n          ? i(T, {}, void 0, !1, void 0, this)\n          : p.data.merchs.length === 0',
        '        !p.data\n          ? p.error?i(PlanRequestError,{message:p.error,retry:p.reload}):i(T,{})\n          : p.data.merchs.length === 0')
start = source.index('  const toast=u(),[busy,setBusy]=Z(false),[message,setMessage]=Z(""),[problems,setProblems]=Z([]);',source.index('function DepartmentFileBack('))
end = source.index('  return i("details",{class:"card pad mb12"',start)
source = source[:start] + """  const [busy,setBusy]=Z(false),[message,setMessage]=Z(""),[problems,setProblems]=Z([]),[error,setError]=Z("");
  const saving=Ki(false),url="/api/file-back/"+kind+(day?"/"+day:"");
  const work=async (files,operation)=>{
    if(saving.current||files?.length!==1)return;
    saving.current=true;setBusy(true);setMessage("");setError("");setProblems([]);
    try{await operation(files[0]);}
    catch(e){setError(plainMessage(e.message,"Could not process the workbook. Check the file and try again."));}
    finally{saving.current=false;setBusy(false);}
  };
  const upload=files=>work(files,async file=>{
    const result=await zi(url,file);
    if(result.entries>0||result.committedGroups>0)await reload();
    if(!result.ok){
      setProblems(Array.isArray(result.errors)?result.errors:[]);
      throw new Error(result.error||"Could not save the workbook.");
    }
    setMessage(`${result.entries} rows updated.`);
  });
  const prepare=files=>work(files,async file=>{
    const response=await fetch(url+"/prepare",{method:"POST",credentials:"same-origin",body:file,headers:{"x-jki":"1","content-type":"application/octet-stream"}});
    if(!response.ok){
      const result=await readPlannerResponse(response,{method:"POST",url:url+"/prepare"});
      throw new Error(result.error||"Could not prepare the workbook.");
    }
    const link=document.createElement("a"),objectUrl=URL.createObjectURL(await response.blob());
    link.href=objectUrl;link.download="Review_"+kind+".xlsx";document.body.appendChild(link);link.click();link.remove();
    setTimeout(()=>URL.revokeObjectURL(objectUrl),1000);
    setMessage("Review workbook downloaded. Check the copied actuals before uploading it.");
  });
""" + source[end:]
replace('import { plannerRequest } from "../services/http/http-errors.js";',
        'import { plannerRequest, plainMessage, readPlannerResponse } from "../services/http/http-errors.js";')
replace('message&&i("div",{role:"status",class:"small",children:message}),\n    problems.length',
        'error&&i(V,{kind:"warn",children:error}),message&&i("div",{role:"status",class:"small",children:message}),\n    problems.length')
start = source.index('function FinishOrderLines(')
end = source.index('function FixedDateTable(',start)
finishing = source[start:end]
finishing = finishing.replace('const [busy,setBusy]=Z(false),[error,setError]=Z("");',
    'const [busy,setBusy]=Z(false),[error,setError]=Z(""),saving=Ki(false);')
finishing = finishing.replace('if(busy)return;', 'if(saving.current)return;')
finishing = finishing.replace('setBusy(true);setError("");','saving.current=true;setBusy(true);setError("");')
finishing = finishing.replace('setError(e.message);toast(e.message,"err",9000);}finally{setBusy(false);}',
    'setError(e.message);}finally{saving.current=false;setBusy(false);}')
finishing = finishing.replace('onClose,footer:i(X,{children:[i(U,{onClick:onClose,children:"Cancel"})',
    'onClose:()=>{if(!saving.current)onClose();},footer:i(X,{children:[i(U,{disabled:busy,onClick:onClose,children:"Cancel"})')
finishing = finishing.replace('children:"Status…"', 'children:l.finStatus?"Clear saved finishing":"Select a status"')
source = source[:start] + finishing + source[end:]
path.write_text(source,encoding="utf-8")
