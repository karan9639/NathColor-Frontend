from pathlib import Path
import sys
p=Path(sys.argv[1]);s=p.read_text(encoding='utf-8')
def rep(a,b):
 global s
 if a not in s: raise RuntimeError('Missing machine plan patch: '+a[:150])
 s=s.replace(a,b,1)
rep('''                        : "METRES SHORT",''','''                        : p.lk === "short" ? "METRES SHORT"
                        : p.lk === "combined" ? (p.tag === "VERIFIED CLUB" ? "CLUBBED LOT" : "EXISTING LOT")
                        : p.lk === "jobwork" ? "JOBWORK" : (p.tag || ""),''')
rep('''These batches stay pending and are not issued. Verify actual machine capacity / colour restrictions. If any are running outside this plan, reserve their slots before issuing other work.''','''These lots are waiting, not lost. Check the reason below. Update machine settings only if the actual machine can run the lot. Reserve any work already running.''')
rep('''["Job Card","Order IDs","Lot","Fabric","Colour","KG"]''','''["Job Card","Order IDs","Lot","Fabric","Colour","KG","Why waiting"]''')
rep('''x.lot,x.fabric,x.colour,x.kg].map''','''x.lot,x.fabric,x.colour,x.kg,x.reason||"No suitable machine"].map''')
p.write_text(s,encoding='utf-8')
