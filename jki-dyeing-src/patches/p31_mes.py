from pathlib import Path
import sys
p=Path(sys.argv[1]);s=p.read_text(encoding='utf-8')
s="import { MesPage } from './mes-page.js';\n"+s
s=s.replace('var Op = {','var Op = {\n    mes: { t: "MES execution", i: "tracker", c: MesPage },',1)
needle="const groups=(Ir[user.role]||[]).map(([name,pages])=>[name,name==='Daily'&&pages.includes('nath')?['nath',...pages.filter(id=>id!=='nath')]:pages]);"
assert needle in s
s=s.replace(needle,needle+"\n  if(['planner','director','greige','dyehouse','lab','finishing'].includes(user.role))groups.push(['MES',['mes']]);",1)
p.write_text(s,encoding='utf-8')
