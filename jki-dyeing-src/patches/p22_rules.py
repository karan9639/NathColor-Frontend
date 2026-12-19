# p22: the Rules page (Rule Maker) - server-checked rules with revisions, read-only before/after preview,
# search / filter, archive / restore, rule conflicts. The new components are in p22_rules.js (plain source).
from pathlib import Path
import sys
p = Path(sys.argv[1]); s = p.read_text(encoding='utf-8')
new = Path(__file__).with_name('p22_rules.js').read_text(encoding='utf-8')
a = 'function Ur({ rule: p, onDone: a }) {'
b = '// 1.5.0 parallel run: the Excel planner stays the master'
if s.count(a) != 1 or s.count(b) != 1: raise RuntimeError('p22: rules page anchors not found')
i, j = s.index(a), s.index(b)
if not (i < j and 'function Xr({ user: p })' in s[i:j]): raise RuntimeError('p22: unexpected rules page layout')
s = s[:i] + new + s[j:]
p.write_text(s, encoding='utf-8')
