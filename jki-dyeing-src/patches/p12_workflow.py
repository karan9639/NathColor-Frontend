from pathlib import Path
import sys
p=Path(sys.argv[1]); s=p.read_text()
def rep(a,b):
 global s
 assert a in s,a[:100]
 s=s.replace(a,b,1)
# One clear issue action after review, no obsolete issue controls while blocked.
a=s.index('    z = async (readyOnly = false)'); b=s.index('    gt = async',a)
part=s[a:b].replace('      // 1.5.0:', '      if (m.stale || m.productionReady===false) return a("Refresh the plan or resolve production readiness first.","warn");\n      // 1.5.0:',1)
s=s[:a]+part+s[b:]
rep('disabled: !!c || m.issued || !b.length,\n                                children: c || (direct && blocked ? "Hold & re-plan" : "ISSUE PLAN"),','disabled: !!c || m.issued || !b.length || m.stale || m.productionReady===false,\n                                children: c || (direct && blocked ? "Hold & re-plan" : "Issue plan"),')
rep('disabled:!!c || m.issued || m.stale,','disabled:!!c || m.issued || m.stale || m.productionReady===false,')
rep('"Something changed since this plan - it is refreshed when you click ISSUE PLAN."','"Inputs changed. Re-plan and review the updated lots before issuing."')
rep('                    !m.issued &&\n                      m.valNote &&','''                    !m.issued && m.productionReady===false && i(V,{kind:"warn",children:[m.productionAction?.kind==="generate"?"Refresh and review the saved plan before issue.":m.productionAction?.message||"Production inputs require verification."," ",i("a",{href:m.productionAction?.kind==="closing"?"#/closings":m.productionAction?.kind==="setup"?"#/settings/erp":"#/nath",children:m.productionAction?.kind==="closing"?"Complete closing":m.productionAction?.kind==="setup"?"Review production setup":"Open Planning Data"})]}),
                    !m.issued &&
                      m.valNote &&''')
rep('              m.lastIssued &&\n                g &&','              m.lastIssued && m.canUndoLast!==false &&\n                g &&')
# Comparison is a report, never a takeover.
rep('Taking over the Excel planner and comparing ...','Comparing saved plans…')
rep('Parallel run - the Excel planner stays the master. Every day after RUN PLAN in Excel: save the workbook and pick it here. The app takes over all its data (orders, jobcards, tracker, holds, pre-plan, rules, lot stages, carried lots, re-dye, swatch, jobwork, greige), plans the same day and lists every lot and order line that comes out differently. When the plans match day after day, switch to the app.','Compare the workbook’s saved Lot_List and Line_Status with the current saved machine plan. No stock, settings, job cards or production records are replaced.')
rep('Take over and compare','Compare plans')
rep('kind: "warn",\n                children: "This replaces the app\'s data with the Excel planner\'s - a backup of the app\'s data is made first (Data & backup).",','kind: "info",\n                children: "Read-only production comparison. Use reports generated from the same inputs and date for a meaningful result.",')
rep('Pick the Excel planner workbook (saved after RUN PLAN) and click Take over and compare.','Generate a machine plan, then select the saved Excel workbook and compare.')
rep('`Planned as on ${I(c.day, "ddd dd-mmm-yyyy")} (the day of the Excel RUN PLAN) - plan start ${I(c.planStart, "ddd dd-mmm")}`','c.comparisonMode==="saved-plan"?`Saved plan #${c.planId} · ${I(c.day,"dd-mmm-yyyy")} · Excel run ${c.excelRun?I(c.excelRun,"dd-mmm-yyyy"):"unknown"}${c.planStale?" · saved plan needs refresh":""}`:`Historical comparison · ${I(c.day,"dd-mmm-yyyy")}`')
rep('        i(LvStrip, { r: r }),','''        i(LvStrip, { r: r }),
        r.overdueDays?.length>0 && i("div",{class:"workflow-overdue",children:[i("span",{children:`${r.overdueDays.length} earlier issued day(s) have outstanding production records.`}),["planner","director","dyehouse"].includes(p.role)&&i("a",{class:"btn outline",href:"#/closings",children:"Review closings"})]}),''')
# More actionable planning status; keep alternate stock source available explicitly.
rep('const q=await L("/api/nath/refresh",{what:"planning"});','const q=await L("/api/nath/refresh",{what:"planning",useNathStock:manualStock});')
rep('busy==="sync"?"Synchronizing…":"Take it now"','busy==="sync"?"Synchronizing…":manualStock?"Take NathColor stock":"Take it now"')
rep('ready.error&&(!opening?.committed||opening?.synced||capacityActive)?"Production review required. Draft available."','ready.error&&(!opening?.committed||opening?.synced||capacityActive)?(ready.nextAction?.kind==="closing"?"Complete outstanding production closing.":"Production review required. Draft available.")')
p.write_text(s,encoding='utf-8',newline='\n')
