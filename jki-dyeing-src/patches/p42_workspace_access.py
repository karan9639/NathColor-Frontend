from pathlib import Path
import sys

path = Path(sys.argv[1])
source = path.read_text()
start = source.index('  const groups=(Ir[user.role]', source.index('function PlannerShell'))
end = source.index('  const title=id', start)
source = source[:start] + '''  const roles = user.plannerRoles || [user.role];
  const editRole = {greige:'greige',labdip:'lab',closings:'dyehouse',finishing:'finishing',quality:'quality',preplan:'merch'}[route.page];
  const role = editRole && roles.includes(editRole) ? editRole : user.role;
  const viewRole = user.globalView && !roles.includes('planner') && role !== editRole ? 'director' : role;
  const viewUser = {...user,role:viewRole,canSeeRequests:roles.some(item=>['planner','director','merch'].includes(item))};
  const base=(Ir[role]||[]).map(([name,pages])=>[name,name==='Daily'&&pages.includes('nath')?['nath',...pages.filter(id=>id!=='nath')]:pages]);
  const groups = base.map(([name,pages])=>[name==='My customers'?'Planning':name,pages.filter(id=>id!=='users' && (id!=='system'||user.admin))]).filter(([,pages])=>pages.length);
  if (user.globalView) {
    const readPages=['today','machine','issue','orders','lots','preplan','rules','holds','calendar','dashboard','tracker','nath',
      'greige','labdip','finishing','redye','jobwork','live','quality','mes','closings','machines','merch','colours','settings','compare'];
    const current=new Set(groups.flatMap(([,pages])=>pages));
    const additional=readPages.filter(id=>!current.has(id));
    if (additional.length) groups.push(['Operational views',additional]);
  }
  if (!user.canExport) {
    for (const group of groups) group[1]=group[1].filter(id=>id!=='downloads');
  }
  const allowed=new Set([...groups.flatMap(([,pages])=>pages)]);
  const page=route.page || yr[user.role];
''' + source[end:]
original = 'i(Op[page].c,{user,route:{...route,page},app,counts}'
assert original in source
source = source.replace(original, 'i(Op[page].c,{user:viewUser,route:{...route,page},app,counts}', 1)
start = source.index('function $r({ user: p })')
end = source.index('function ', start+len('function $r'))
source = source[:start] + source[start:end].replace('p.role === "planner"', '(p.role === "planner" || p.canMaintainColours)', 1) + source[end:]
source = source.replace('i(RequestsPanel,{user:props.user}),i(rr,props)', 'props.user.canSeeRequests&&i(RequestsPanel,{user:props.user}),i(rr,props)', 1)
start = source.index('function PlannerShell')
shell = source[start:]
shell = shell.replace("const title=id=>user.role==='merch'&&Gp[id]?Gp[id]:Op[id].t;", "const title=id=>!user.globalView&&user.role==='merch'&&Gp[id]?Gp[id]:Op[id].t;", 1)
shell = shell.replace("return i(up,{children:i('div',{class:'planner-scroll',children:[", "return i(up,{children:i('div',{class:'planner-scroll'+(user.canExport?'':' planner-view-only-export'),children:[", 1)
shell = shell.replace("  const group=groups.find(([,pages])=>pages.includes(page));\n  const tabs=group?.[1]||[];\n", "", 1)
shell = '\n'.join(line for line in shell.split('\n') if 'const link=id=>i(' not in line and "class:'planner-nav noprint'" not in line)
shell = shell.replace("const toast=u(), live=Pa(), [search,setSearch]=Z(route.q.get('q')||''), [counts,setCounts]=Z({});",
                      "const toast=u(), live=Pa(), [counts,setCounts]=Z({});", 1)
form_start = shell.index(",!pn.has(user.role)&&i('form'")
form_end = shell.index(",page==='live'&&", form_start)
shell = shell[:form_start] + shell[form_end:]
shell = shell.replace(",page==='live'&&i('a',{class:'btn outline planner-tv-link',href:'#/live?tv=1',children:[i(F,{n:'tv'}),'TV board']})", "", 1)
shell = shell.replace("if(!page||!Op[page])return i(S,{title:'Planner access restricted',children:'Contact your administrator.'});", "if(!page||!Object.hasOwn(Op,page))return i(S,{title:'Page not found'});\n  if(!allowed.has(page))return i(S,{title:'Planner access restricted',children:'Contact your administrator.'});", 1)
# Application-level status belongs to the common topbar.
old_action="i('div',{class:'planner-head-actions',children:[i('span',{class:'planner-live',children:[i('span',{class:'live'+(live?'':' off')}),live?'Live':'Connecting']})]})"
assert old_action in shell
shell = shell.replace(old_action, "null", 1)
shell = shell.replace("const toast=u(), live=Pa(), [counts,setCounts]=Z({});", "const toast=u(), [counts,setCounts]=Z({});", 1)
source = source[:start] + shell
source = source.replace("i('span',{class:'planner-live tv-live',role:'status',children:[i('span',{class:'live'+(live?'':' off')}),live?'Live':'Connecting']})", "live?'':i('span',{class:'tv-live',role:'status',children:'Reconnecting'})", 1)
start=source.index('function Ep(')
end=source.index('function Bo(',start)
board=source[start:end]
indicator=board.index('                    i(\n                      "div",\n                      {\n                        class: "lv-livetag"')
after=board.index('                  ],\n                },',indicator)
board=board[:indicator]+board[after:]
source=source[:start]+board+source[end:]
start = source.index('function vr({ user: p })')
end = source.index('\nfunction ', start+1)
lots = source[start:end]
lots = lots.replace('function vr({ user: p }) {\n  let [a, o] = Z(""),\n    [r, n] = Z(""),',
                    'function vr({ user: p, route }) {\n  const query=route.q.get("q")||"", day=route.q.get("day")||"";\n  let [a, o] = Z(query),\n    [r, n] = Z(day),', 1)
lots = lots.replace('s(() => f(new Set()), [w, r, v]);', 's(()=>o(query),[query]);\n  s(()=>n(day),[day]);\n  s(() => f(new Set()), [w, r, v]);', 1)
lots = lots.replace('                    A.map((W, G) =>', '                    i("option",{value:"unassigned",children:"Unscheduled"}),\n                    A.map((W, G) =>', 1)
source=source[:start]+lots+source[end:]
source=source.replace('function ir({ user: p }) {\n  let a = u(),', 'function ir({ user: p, route }) {\n  const filter=["ready","unmatched","stockshort","heldstock"].find(value=>value===route.q.get("material"))||"all";\n  let a = u(),', 1)
start = source.index('function ir(')
end = source.index('\nfunction ', start+1)
review=source[start:end].replace('[n, v] = Z("all")', '[n, v] = Z(filter)', 1)
review=review.replace('  if (!r) return requestError', '  s(()=>v(filter),[filter]);\n  if (!r) return requestError', 1)
source=source[:start]+review+source[end:]
source=source.replace('function OpeningWorkloadReview({data}) {','function OpeningWorkloadReview({data}) {\n  const expand=Ra().q.get("review")==="opening";', 1)
source=source.replace('pending.length>0&&i("details",{children:', 'pending.length>0&&i("details",{open:expand||undefined,children:', 1)
source=source.replace('upcoming = !d ? r.upcoming : null','upcoming = r.upcoming',1)
source=source.replace('        i(LvStrip, { r: r }),', '''        i(LvStrip, { r: r }),
        r.machineActuals&&i('section',{class:'lv-machine-status','aria-label':'MES machine status',children:[
          i('strong',{children:'MES machine status'}),
          r.machineActuals.open.length ? r.machineActuals.open.map(row=>i('a',{
            href:'#/mes?'+new URLSearchParams({day:row.day,ref:row.ref}),children:`${row.mc} · ${row.state} · ${row.ref}`
          },row.day+'|'+row.ref)) : i('span',{children:'No open batches or cleaning records'}),
          r.machineActuals.down.map(row=>i('span',{children:`${row.mc} · Down · ${row.reason}`},row.mc))
        ]}),''',1)
source=source.replace("lots · Preview only, not today's production",'lots · Issued for a later date',1)
def view(name,changes):
    global source
    begin=source.index('function '+name+'(')
    end=source.index('\nfunction ',begin+1)
    section=source[begin:end]
    for old,new in changes:
        assert old in section, (name,old[:80])
        section=section.replace(old,new,1)
    source=source[:begin]+section+source[end:]

view('Or',[
    ('function Or({ user: p }) {','function Or({ user: p, route }) {\n  const focus=route.q.get("q")||"";'),
    ('[c, d] = Z("open")','[c, d] = Z(focus?"all":"open")'),
    ('  if (!o) return','  s(()=>d(focus?"all":"open"),[focus]);\n  if (!o) return'),
    ('''      (g) =>
        c === "all" ||
        (c === "open" && !/^CLOSED/i.test(g.status)) ||
        (c === "wait" && !g.received),''','''      (g) => (!focus || [g.id,g.party,g.fabric,g.colour,g.lot].join(" ").toUpperCase().includes(focus.toUpperCase())) &&
        (c === "all" || (c === "open" && !/^CLOSED/i.test(g.status)) || (c === "wait" && !g.received)),'''),
])
view('ua',[
    ('function ua({ user: p }) {','function ua({ user: p, route }) {\n  const record=route.q.get("record");'),
    ('[r, n] = Z("open")','[r, n] = Z(record?"all":"open")'),
    ('  if (!v) return','  s(()=>n(record?"all":"open"),[record]);\n  if (!v) return'),
    ('''        r === "all" ||
        b.status === r ||
        (r === "done" && b.status === "cancelled"),''','''        (!record||String(b.id)===record) && (r === "all" || b.status === r || (r === "done" && b.status === "cancelled")),'''),
])
view('Ea',[
    ('function Ea({ user: p }) {','function Ea({ user: p, route }) {\n  const focus=route.q.get("q")||"", tab=route.q.get("status")==="done"?"done":"ready";'),
    ('[v, c] = Z("ready"),\n    [d, h] = Z("")','[v, c] = Z(tab),\n    [d, h] = Z(focus)'),
    ('  if (!r) return','  s(()=>{h(focus);c(tab);},[focus,tab]);\n  if (!r) return'),
])
view('kr',[
    ('function kr({ user: p }) {','function kr({ user: p, route }) {\n  const machine=route.q.get("q")||"";'),
    ('''    }, [r]),
    !r || !v)''','''    }, [r]),s(()=>{
      if(!v||!machine)return;
      const row=[...(plannerRoot?.querySelectorAll('tr')||[])].find(row=>[...row.querySelectorAll('input')].some(input=>input.value.toUpperCase()===machine.toUpperCase()) || row.cells?.[0]?.textContent.trim().toUpperCase()===machine.toUpperCase());
      if(row){row.scrollIntoView({block:'nearest'});row.classList.add('search-machine-match');return ()=>row.classList.remove('search-machine-match');}
    },[v,machine]),
    !r || !v)'''),
])
for value in ("d.oid", "g.oid"):
    cell = '{ class: "num bold", children: ' + value + ' }'
    link = 'i("a",{href:"/orders/detail/"+encodeURIComponent(' + value + '),class:"linkbtn",children:' + value + '})'
    source = source.replace(cell, '{ class: "num bold", children: '+value+' && '+link+' }')
source=source.replace('    search: { t: "Search", i: "search", c: Zr },\n','',1)
source=source.replace('    stock: { t: "Greige stock", i: "box", c: Gstock },\n','',1)
path.write_text(source)
