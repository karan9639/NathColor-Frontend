from pathlib import Path
import sys
p=Path(sys.argv[1]);s=p.read_text(encoding="utf-8")
changes=[
('stockSources.filter(x=>x.snapshot?.snapshotId&&x.snapshot.stockComplete===false','stockSources.filter(x=>!x.eligible&&x.snapshot?.snapshotId&&x.snapshot.stockComplete===false'),
('x.included?"direct-ready":"direct-missing",children:x.included?"Included":"Not ready"','x.eligible?"direct-ready":"direct-missing",children:x.included?"Included":x.eligible?"Saved":"Update needed"'),
('x.included?snapshotLabel(x.snapshot):compactStockMessage(x.error)||"Not imported"','x.eligible?[snapshotLabel(x.snapshot),x.retained>0?` · ${x.retained} old balances excluded`:"",!x.included?` · ${compactStockMessage(x.error)}`:""]:compactStockMessage(x.error)||"Not imported"'),
('ready.stockPool&&i("details",{class:"simple-more",children:', 'ready.stockPool&&i("details",{class:"simple-more",open:!ready.stockPoolVerified,children:'),
('children:"Forecast lots"','children:"Draft lots"'),
('children:"Forecast KG"','children:"Draft KG"'),
('children:"Orders needing review"','children:"Orders to check"'),
('children:"Draft — not released for production"','children:"Draft — not ready to issue"'),
('children:"Saved · awaiting sync"','children:"Saved · generate plan to use"')]
for old,new in changes:
    if old in s:s=s.replace(old,new)
p.write_text(s,encoding="utf-8")
