from pathlib import Path
import sys
p=Path(sys.argv[1]);s=p.read_text(encoding="utf-8")
def rep(a,b):
 global s
 assert a in s,a[:100]
 s=s.replace(a,b,1)
rep('  if (p.kind === "carry")\n    return i(', '  if (p.kind === "combined") return i(M,{kind:"info",title:"Combined ERP batch — original total KG and lot reference retained",children:"COMBINED LOT"});\n  if (p.kind === "carry")\n    return i(')
rep('Re-export combined lots with their actual individual KG.','Combined batches are supported. Correct only unrecognized references, overlapping allocations or missing orders.')
rep('["Combined lot rows",review.combinedCount]','["Combined rows accepted",review.acceptedCombinedCount],["Unrecognized lot rows",review.combinedCount]')
rep('["Combined lots",review.combinedCount]','["Unrecognized lot rows",review.combinedCount]')
rep('This approval does not reconcile missing job cards or split combined lots.','This approval does not reconcile missing job cards or overlapping lot allocations.')
p.write_text(s,encoding="utf-8")
