"""Wire the NathColor Issue Plan and U-2 inputs into the generated React views."""
from pathlib import Path
import sys

path = Path(sys.argv[1])
source = path.read_text(encoding="utf-8")

def replace(old, new):
    global source
    if source.count(old) != 1:
        raise RuntimeError("Cannot locate planner source: " + old[:120])
    source = source.replace(old, new, 1)

def replace_section(start, end, new):
    global source
    begin = source.index(start)
    finish = source.index(end, begin)
    source = source[:begin] + new + source[finish:]

source = 'import IssuePlan from "./issue-plan.jsx";\n' + source
replace('  return i(\n    "div",\n    {\n      class: "issue-workspace",', '''  if (m.automaticIssue) return i(IssuePlan, {
    issue:m, canEdit:g, request:L, reload:retry, notify:C,
    date:day=>I(day,"dddd dd-mmm-yyyy"),
    undo:m.canUndoLast ? y : undefined, undoBusy:!!c,
    fixedDates:i(FixedDateTable,{list:m.fixedDateConflicts,canEdit:g&&!m.issued,onChanged:retry}),
  });
  return i(
    "div",
    {
      class: "issue-workspace",''')
replace_section('  if (!o.greigeReport)\n    g.push', '  let m = d.P && d.J', '''  if (o.nath && o.nath.readiness?.stockError)
    g.push(["warn", o.nath.readiness.stockError, "/imports/greige-stock-u2"]);
  else if (!o.nath && !o.greigeReport)
    g.push(["info", "Import a greige stock report.", "#/greige/stock"]);
''')
replace('dispatch: "/imports/dispatch", "u2-stock": "/imports/greige-stock-u2", "u3-stock": "/imports/greige-stock-u3",','dispatch: "/imports/dispatch", "u2-stock": "/imports/greige-stock-u2",')
replace('                  i(N, {\n                    label: "Greige check at ISSUE",','                  !nathSession && i(N, {\n                    label: "Greige check at ISSUE",')
replace('        p.role==="planner"&&!r.issued&&i(ManualSlotEditor,{day:f.date,onSaved:retry}),', '''        nathSession&&p.role==="planner"&&canIssueDay&&i("a",{class:"btn primary mb12",href:"#/issue",children:"Open Issue Plan"}),
        p.role==="planner"&&!r.issued&&i(ManualSlotEditor,{day:f.date,onSaved:retry}),''')
replace('              canIssueDay &&\n                p.role === "planner" &&','              !nathSession && canIssueDay &&\n                p.role === "planner" &&')
replace_section("function DirectProductionPanel(", "function NathPage(", '''function DirectProductionPanel({data,reload}) {
  s(() => {
    if (!["pending","retry"].includes(data.reconciliation?.state)) return;
    const interval = setInterval(reload, 3000);
    return () => clearInterval(interval);
  }, [data.reconciliation?.state, reload]);
  const toast=u(),[busy,setBusy]=Z(""),[error,setError]=Z(""),[pending,setPending]=Z(null),[dates,setDates]=Z({});
  const ready=data.readiness||{}, files=data.directFiles||{}, opening=data.openingImport;
  const stock=(data.imports||[]).find(row=>row.module==="u2-stock");
  const canGenerate=ready.forecast||ready.pendency;
  const capacity=ready.openingMode==="capacity";
  const openingMessage=ready.openingError && !/^Synchronize /i.test(ready.openingError) ? ready.openingError : "";
  const upload=async (selected,unit="")=>{
    const file=selected?.[0];
    if(!file||busy)return;
    setBusy("upload");setError("");setPending(null);
    try {
      const result=await zi("/api/nath/pendency/full-activate",file,"",unit);
      if(result.requiresUnit){setPending(file);return;}
      if(!result.ok)throw new Error(result.error);
      toast("Order Pendency saved.","ok");C();await reload();
    } catch(error){setError(error.message || "Could not save this report.");}
    finally{setBusy("");}
  };
  const generate=async()=>{
    if(busy||!canGenerate)return;
    setBusy("generate");setError("");
    try{
      const result=await L("/api/nath/pendency/generate",{});
      if(!result.ok)throw new Error(result.error);
      C();ci(result.draftOnly?"/machine/draft":"/machine");
    }catch(error){setError(error.message || "Could not generate the plan.");await reload();}
    finally{setBusy("");}
  };
  const dateField=(module,report)=>{
    if(!report?.snapshotId||report.reportAsOf||!report.count)return null;
    return i("form",{class:"row wrap gap8",onSubmit:async event=>{
      event.preventDefault();
      if(busy||!dates[module])return;
      setBusy("date");setError("");
      try{
        const result=await L("/api/nath/verify-snapshot-date",{module,snapshotId:report.snapshotId,reportAsOf:dates[module],confirmed:true});
        if(!result.ok)throw new Error(result.error);
        C();await reload();
      }catch(error){setError(error.message);}finally{setBusy("");}
    },children:[
      i("label",{class:"small",children:["ERP report date ",i("input",{type:"date",class:"input",required:true,value:dates[module]||"",onChange:event=>setDates({...dates,[module]:event.target.value})})]}),
      i(U,{type:"submit",disabled:!!busy,children:"Save date"})
    ]});
  };
  const status=(title,description,action,date)=>i("section",{class:"direct-status-item direct-input-tile col gap8",children:[
    i("strong",{children:title}),i("span",{class:"small muted",children:description}),action,date
  ]});
  const fileInput=i(Ii,{label:canGenerate?"Replace Pendency":"Upload Pendency",accept:".html,.htm,.xls,.xlsx,.xlsm",multiple:false,busy:busy==="upload"?"Uploading…":busy?"Please wait…":"",onFiles:upload});
  return i("section",{class:"card full-pendency-quick direct-workspace simple-workspace",children:[
    i("div",{class:"hd",children:i("h3",{children:"Create dyeing plan"})}),
    i("div",{class:"bd col gap12",children:[
      i("div",{class:"simple-plan-main",children:[
        status("Order Pendency · U-2",files.P?.report_date||"Upload the latest Order Pendency.",fileInput),
        i("div",{class:"col gap8 simple-plan-cta",children:[
          i(U,{kind:"primary",icon:"repeat",disabled:!!busy||!canGenerate,onClick:generate,children:busy==="generate"?"Generating…":"Generate plan"}),
          ready.issueReady&&i("a",{class:"btn outline",href:"#/issue",children:"Open Issue Plan"})
        ]})
      ]}),
      pending&&i("div",{class:"simple-review col gap8",children:[
        i("p",{children:"The report has no unit. Save it only if it came from U-2."}),
        i("div",{class:"row wrap gap8",children:[
          i(U,{kind:"primary",onClick:()=>upload([pending],"U-2"),children:"Save U-2 report"}),
          i(U,{kind:"outline",onClick:()=>setPending(null),children:"Cancel"})
        ]})
      ]}),
      error&&i(V,{kind:"warn",children:error}),
      i("div",{class:"simple-input-summary",children:[
        status("Open Job Cards",capacity?"Approved capacity":openingMessage||opening?.reportAsOf||"Update the Open Job Cards report.",
          i("a",{class:"btn ghost small",href:"/imports/job-cards-opening",children:"Update Job Cards"}),dateField("jobcards",opening)),
        status("U-2 Greige Stock",ready.stockError||stock?.reportAsOf||"Uses stock saved in NathColor.",
          i("a",{class:"btn ghost small",href:"/imports/greige-stock-u2",children:"Update U-2 stock"}),dateField("u2-stock",stock))
      ]}),
      i(OwnerExceptions,{ex:ready.exceptions,busy,onSync:generate}),
      data.clubReview&&i(ClubReviewPanel,{data,reload}),
      i("details",{class:"simple-more",children:[
        i("summary",{children:"Production options"}),
        i("div",{class:"col gap8",children:[
          i("div",{class:"row wrap gap8",children:[
            i("a",{class:"btn outline small",href:"/imports/job-cards-closing",children:"Closed Job Cards"}),
            i("a",{class:"btn outline small",href:"#/jobwork",children:"Jobwork"}),
            i("a",{class:"btn outline small",href:"#/greige/stock",children:"Planner stock balances"}),
            i("a",{class:"btn outline small",href:"#/settings/erp",children:"Production setup"})
          ]}),
          i(BackerRequirementEvidence,{request:L,refresh:reload})
        ]})
      ]})
    ]})
  ]});
}
''')
replace('ordersFrom: x.ordersFrom, greigeFrom: x.greigeFrom, days:', 'ordersFrom: x.ordersFrom, days:')
replace_section('                children: x.greigeFrom === "upload"', '                    : i(X, {', '''                children: !gd
                    ? i(S, { icon: "box", title: "U-2 Greige Stock", children: "Generate the plan to use the latest stock saved in NathColor." })
''')
replace('children: [num(`U-2 rows · ${R(gk.u2Kg)} kg`, gk.u2), num(`U-3 rows · ${R(gk.u3Kg)} kg`, gk.u3),', 'children: [num(`U-2 rows · ${R(gk.u2Kg)} kg`, gk.u2),')
replace_section('                i(N, { label: "Greige stock from"', '                i(N, { label: "Diagnostic comparison', '')
replace_section('function NathStock({user:p,upload}) {', '// People: NathColor accounts', '''function NathStock({user:p}) {
  return i("div",{class:"row wrap gap8",children:[
    i("a",{class:"btn outline",href:"/imports/greige-stock-u2",children:"Update U-2 stock"}),
    p.role==="planner"&&i("a",{class:"btn ghost",href:"#/nath",children:"Planning Data"})
  ]});
}
''')
path.write_text(source,encoding="utf-8")
