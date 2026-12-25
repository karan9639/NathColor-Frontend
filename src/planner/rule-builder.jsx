import { useEffect, useMemo, useRef, useState } from 'react';

const FIELDS = [['fabric', 'Fabric'], ['fabric id', 'Fabric ID'], ['gsm', 'GSM'], ['width', 'Width'], ['colour', 'Colour'], ['shade', 'Shade'], ['customer', 'Customer'], ['brand', 'Brand'],
  ['article', 'Article'], ['part', 'Upper or Backer'], ['owner', 'Company or Jobwork'], ['process', 'Process'], ['swatch', 'Swatch'], ['uom', 'Unit'], ['group', 'Order group'], ['kg', 'Order KG'],
  ['days left', 'Days to delivery'], ['order id', 'Order ID'], ['order no', 'Order number']];
const NUMBER = new Set(['gsm', 'width', 'kg', 'days left']);
const EXACT = new Set(['fabric id', 'shade', 'part', 'owner', 'swatch', 'order id', 'order no', 'group', 'uom']);
const TESTS = [['has', 'contains'], ['is', 'is'], ['starts with', 'starts with'], ['without', 'does not contain'], ['is not', 'is not']];
const COMPARE = [['>=', 'at least'], ['>', 'more than'], ['<=', 'at most'], ['<', 'less than'], ['=', 'exactly'], ['between', 'between']];
// kind: what the action needs besides its name
const ACTIONS = [
  ['Load', [['maxload', 'Maximum Batch Loading (%) · above 0% through 200% of capacity', '%', true], ['max', 'Maximum KG in one batch', 'kg', true], ['minload', 'Least load of a batch', '%', true], ['minkg', 'Wait until this many KG', 'kg']]],
  ['Machines', [['prefer', 'Prefer these machines', 'mc'], ['only', 'Only these machines', 'mc'], ['never', 'Never these machines', 'mc']]],
  ['Clubbing', [['together', 'Dye together in one bath', 'name'], ['across', 'Dye together, also across customers', 'name'], ['own', 'Own lot', '']]],
  ['Order', [['first', 'Dye first', ''], ['priority', 'Priority 1 to 4', 'number'], ['maxday', 'Most lots a day', 'number'], ['noplan', 'Do not plan', '']]],
  ['Colour', [['dyeas', 'Dye as this colour, or RFD', 'colour']]],
];
const ALL = new Map(ACTIONS.flatMap(([, list]) => list).map(a => [a[0], a]));
const quote = value => value.includes('"') ? `'${value}'` : `"${value}"`;

export function ruleText(conditions, action) {
  const when = conditions.filter(c => c.field && (NUMBER.has(c.field) ? c.value.trim() : c.values.length)).map(c => {
    if (!NUMBER.has(c.field)) return `${c.field} ${c.test} ${c.values.map(quote).join(' or ')}`;
    const unit = c.field === 'width' ? ' ' + (c.unit || 'inch') : '';
    return c.test === 'between' ? `${c.field} ${c.value.trim()} to ${c.to.trim()}${unit}` : `${c.field} ${c.test} ${c.value.trim()}${unit}`;
  });
  const value = action.value.trim(), machines = action.machines.join(', '), on = machines ? ' on machines ' + machines : '';
  const then = { maxload: `max ${value} % load${on}`, max: `max ${value} kg in one batch${on}`, minload: `min ${value} % load${on}`, minkg: `min ${value} kg to dye`, prefer: `prefer machines ${machines}`, only: `only on machines ${machines}`, never: `never on machines ${machines}`,
    together: 'dye together in one bath' + (value ? ` as ${quote(value)}` : ''), across: 'dye together in one bath across customers' + (value ? ` as ${quote(value)}` : ''), own: 'own lot', first: 'dye first', priority: `priority ${value}`,
    maxday: `max ${value} lots a day`, noplan: 'do not plan', dyeas: `dye as ${quote(value)}` }[action.kind];
  return `IF ${when.join(' AND ') || 'every line'} THEN ${then}`;
}
const blank = field => ({ id: Math.random(), field, test: NUMBER.has(field) ? '>=' : EXACT.has(field) ? 'is' : 'has', values: [], value: '', to: '', unit: 'inch' });

// a search box over the factory's own names; several values mean any of them
function Names({ label, options = [], values, onChange, single }) {
  const [text, setText] = useState(''), [open, setOpen] = useState(false), [at, setAt] = useState(0);
  const words = text.toUpperCase().split(/\s+/).filter(Boolean);
  const found = useMemo(() => options.filter(o => !values.includes(o) && words.every(w => o.toUpperCase().includes(w))).slice(0, 40), [options, text, values]);
  const add = value => { const v = value.trim(); if (v) onChange(single ? [v] : [...new Set([...values, v])]); setText(''); setAt(0); setOpen(false); };
  return <div className="rb-names">
    {values.map(v => <span key={v} className="chip">{v}<button type="button" className="linkbtn" aria-label={'Remove ' + v} onClick={() => onChange(values.filter(x => x !== v))}>×</button></span>)}
    <input className="input" role="combobox" aria-expanded={open && found.length > 0} aria-label={label} value={text} placeholder={values.length ? 'or another' : 'Search'} autoComplete="off"
      onFocus={() => setOpen(true)} onBlur={() => { setOpen(false); if (text.trim()) add(text); }}
      onChange={e => { setText(e.target.value); setOpen(true); setAt(0); }}
      onKeyDown={e => {
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); setAt(n => Math.max(0, Math.min(found.length - 1, n + (e.key === 'ArrowDown' ? 1 : -1)))); }
        else if (e.key === 'Enter') { e.preventDefault(); add(open && found[at] && text ? found[at] : text); }
        else if (e.key === 'Escape') setOpen(false);
      }} />
    {open && found.length > 0 && <ul className="rb-list" role="listbox">{found.map((o, n) => <li key={o} role="option" aria-selected={n === at} className={n === at ? 'on' : ''} onMouseDown={e => { e.preventDefault(); add(o); }}>{o}</li>)}</ul>}
  </div>;
}

export function RuleBuilder({ request, onText }) {
  const [lists, setLists] = useState({}), [conditions, setConditions] = useState([blank('fabric')]);
  const [action, setAction] = useState({ kind: 'maxload', value: '', machines: [] });
  const [, , needs, machinesToo] = ALL.get(action.kind), send = useRef(onText);
  send.current = onText;
  useEffect(() => { request('/api/rules/lists').then(r => r.ok && setLists(r)); }, []);
  const ready = (needs === '' || (needs === 'mc' ? action.machines.length : needs === 'name' || action.value.trim())) &&
    conditions.some(c => NUMBER.has(c.field) ? c.value.trim() && (c.test !== 'between' || c.to.trim()) : c.values.length);
  useEffect(() => { if (ready) send.current(ruleText(conditions, action)); }, [conditions, action]);
  const edit = (id, change) => setConditions(list => list.map(c => c.id === id ? { ...c, ...change } : c));
  const machines = lists.machines || [];
  return <div className="rule-builder" role="group" aria-label="Build a rule">
    <div className="rb-step"><b>Which orders</b>
      {conditions.map((c, n) => <div key={c.id} className="rb-row">
        <select className="input" aria-label={`Condition ${n + 1} field`} value={c.field} onChange={e => setConditions(list => list.map(x => x.id === c.id ? { ...blank(e.target.value), id: c.id } : x))}>{FIELDS.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>
        <select className="input" aria-label={`Condition ${n + 1} test`} value={c.test} onChange={e => edit(c.id, { test: e.target.value })}>{(NUMBER.has(c.field) ? COMPARE : TESTS).map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>
        {NUMBER.has(c.field) ? <div className="rb-names"><input className="input" type="number" min="0" step="any" aria-label={`Condition ${n + 1} value`} value={c.value} onChange={e => edit(c.id, { value: e.target.value })} />
          {c.test === 'between' && <><span>to</span><input className="input" type="number" min="0" step="any" aria-label={`Condition ${n + 1} upper value`} value={c.to} onChange={e => edit(c.id, { to: e.target.value })} /></>}
          {c.field === 'width' && <select className="input" aria-label="Width unit" value={c.unit} onChange={e => edit(c.id, { unit: e.target.value })}><option>inch</option><option>mm</option><option>cm</option></select>}</div>
          : <Names label={`Condition ${n + 1} value`} options={lists[c.field]} values={c.values} onChange={values => edit(c.id, { values })} />}
        {conditions.length > 1 && <button type="button" className="btn ghost sm" aria-label={`Remove condition ${n + 1}`} onClick={() => setConditions(list => list.filter(x => x.id !== c.id))}>Remove</button>}
      </div>)}
      {conditions.length < 6 && <div><button type="button" className="btn ghost sm" onClick={() => setConditions(list => [...list, blank(['fabric', 'colour', 'customer', 'gsm', 'brand', 'part'].find(f => !list.some(c => c.field === f)) || 'fabric')])}>Add a condition</button></div>}
    </div>
    <div className="rb-step"><b>What to do</b>
      <div className="rb-row"><select className="input" aria-label="Rule action" value={action.kind} onChange={e => setAction({ kind: e.target.value, value: '', machines: [] })}>{ACTIONS.map(([group, list]) => <optgroup key={group} label={group}>{list.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</optgroup>)}</select>
        {['kg', '%', 'number'].includes(needs) && <div className="rb-names"><input className="input" type="number" min="0" step="any" aria-label="Action value" value={action.value} onChange={e => setAction({ ...action, value: e.target.value })} />{needs !== 'number' && <span>{needs === 'kg' ? 'KG' : '%'}</span>}</div>}
        {needs === 'name' && <input className="input" aria-label="Bath name" placeholder="Bath name (optional)" value={action.value} onChange={e => setAction({ ...action, value: e.target.value })} />}
        {needs === 'colour' && <Names single label="Dye colour" options={[...(lists.shades || lists.shade || []), 'RFD', ...(lists.colour || [])]} values={action.value ? [action.value] : []} onChange={v => setAction({ ...action, value: v.at(-1) || '' })} />}
      </div>
      {(needs === 'mc' || machinesToo) && <fieldset className="rb-machines"><legend className="small muted">{needs === 'mc' ? 'Machines' : 'On these machines (none = every machine)'}</legend>{machines.map(m => <label key={m.mc} className="small"><input type="checkbox" checked={action.machines.includes(m.mc)} onChange={e => setAction({ ...action, machines: e.target.checked ? [...action.machines, m.mc] : action.machines.filter(x => x !== m.mc) })} />{m.mc} <span className="muted">{m.cap}{m.ded ? ' ' + m.ded : ''}</span></label>)}</fieldset>}
    </div>
  </div>;
}

// the orders the rule covers today, as it is written
export function RuleMatches({ text, request }) {
  const [found, setFound] = useState(null);
  useEffect(() => {
    let live = true; setFound(null);
    if (!text) return;
    const timer = setTimeout(() => request('/api/rules/match', { text }).then(r => { if (live && r.ok) setFound(r); }), 300);
    return () => { live = false; clearTimeout(timer); };
  }, [text]);
  if (!found?.read?.ok) return null;
  if (!found.lines) return <div className="small mt8 warn-text">No order in today’s plan matches. Check the fabric, colour or customer name.</div>;
  return <details className="small mt8"><summary><b>{found.lines.toLocaleString('en-IN')}</b> orders match, {found.kg.toLocaleString('en-IN')} KG in {found.nFabrics} {found.nFabrics === 1 ? 'fabric' : 'fabrics'}</summary>
    <div className="tablewrap mt4"><table className="t small"><thead><tr><th>Fabric</th><th className="n">Orders</th><th className="n">KG</th></tr></thead><tbody>{found.fabrics.map(f => <tr key={f.fabric}><td>{f.fabric}</td><td className="n">{f.lines}</td><td className="n">{f.kg.toLocaleString('en-IN')}</td></tr>)}</tbody></table></div></details>;
}

export function RuleSuggestions({ request, onUse }) {
  const [list, setList] = useState(null);
  return <details className="card pad mt12 mb12" onToggle={e => { if (e.currentTarget.open && !list) request('/api/rules/suggestions').then(r => setList(r.ok ? r.suggestions : [])); }}>
    <summary>Rules the plan could use</summary>
    {!list ? <p className="small muted">Reading the plan…</p> : !list.length ? <p className="small muted">No repeated exception needs a rule.</p> :
      <ul className="rb-suggest">{list.map(s => <li key={s.text || s.fabric}><div className="grow">{s.text && <b>{s.text}</b>}<div className="small">{s.why}</div></div>{s.text && <button type="button" className="btn outline sm" onClick={() => onUse(s.text)}>Use this rule</button>}</li>)}</ul>}
  </details>;
}
