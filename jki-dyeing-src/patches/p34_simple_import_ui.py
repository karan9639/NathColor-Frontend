from pathlib import Path
import sys
p=Path(sys.argv[1]);s=p.read_text(encoding='utf-8')
for old,new in {
'"Stock verification required"':'"Stock needs updating"',
'"Existing production: action required"':'"Job Cards need review"',
'"No verified stock source"':'"Stock not ready"',
'"Saved · sync pending"':'"Saved · awaiting sync"',
'"Production verification required. Review the planning data before issuing this draft."':'"Plan not ready to issue. Open Planning Data."',
'"Verify missing references and allocation conflicts. Existing-only orders are not automatically errors."':'"Review unmatched lots or conflicting Job Cards."',
'"Review exact Job Card references"':'"Review Job Cards"',
'"Uses saved data and syncs NathColor automatically."':'"Uses latest saved ERP data."',
'"Verify common U-2 and U-3 cutoff"':'"Stock transfer cutoff"',
'"Store evidence reference"':'"Transfer reconciliation reference"',
'"Verify stock cutoff"':'"Save reconciled cutoff"',
'"Supporting imports & Excel files"':'"More options"',
'"Pendency is enough for a draft. For issue, import verified stock and opening work. Department actuals are entered on their own tabs."':'"Draft uses Pendency. Issue also needs current stock and Job Cards."',
'"Missing report dates — confirm only the affected report"':'"Missing report dates"',
'"You can generate a draft now. For production, use the actual ERP date, not today\'s upload date."':'"Enter the actual ERP export date."',
'"Actual ERP report date (confirm with department)"':'"Report date"',
'"Verify saved report date"':'"Save date"',
'"Confirm saved "+x.unit+" report is complete"':'"Mark "+x.unit+" as full stock"',
'" stock saved — confirm completeness once"':'" stock saved — full report needed"',
'"Confirm once"':'"Date missing"',
'"Not included"':'"Not ready"',
}.items(): s=s.replace(old,new)
# Remove dead branch for a second generate-time confirmation (normal Generate already uses saved inputs).
a=s.find('  const generate=async(confirmSaved=false)=>{');
if a>=0:
    b=s.index('      const q=await L("/api/nath/pendency/generate",{});',a)
    s=s[:a]+'''  const generate=async()=>{
    if(busy||!forecastReady)return;
    setBusy("planning");setError("");
    try{
'''+s[b:]
# Scope the verbosity changes to the Planning Data workspace, keep safety details accessible.
s=s.replace('children:"Job Cards need review"','children:"Job Cards need review"')
# Save is the explicit attestation; avoid a second checkbox for the same action.
s=s.replace('[cutoffConfirmed,setCutoffConfirmed]=Z(false);','[cutoffConfirmed,setCutoffConfirmed]=Z(false);')
s=s.replace('evidence:cutoffEvidence,confirmed:cutoffConfirmed','evidence:cutoffEvidence,confirmed:true')
s=s.replace('            i("label",{class:"row gap8 small",children:[i("input",{type:"checkbox",checked:cutoffConfirmed,onChange:e=>setCutoffConfirmed(e.currentTarget.checked)}),"Both reports share this cutoff. The store has reconciled transfers and posted withdrawals."]}),','            i("div",{class:"small muted",children:"Save only after transfers and withdrawals are reconciled for both units."}),')
s=s.replace('||!cutoffConfirmed,onClick:()=>saveCutoff()',',onClick:()=>saveCutoff()')
s=s.replace(',[cutoffConfirmed,setCutoffConfirmed]=Z(false)','').replace('setCutoffConfirmed(false);','')
p.write_text(s,encoding='utf-8')
