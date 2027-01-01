import { useEffect, useMemo, useRef, useState } from 'react';
import { useFloating } from '@/components/ui/dropdown';

const FIELDS = [['fabric', 'Fabric'], ['fabric id', 'Fabric ID'], ['colour', 'Colour'], ['shade', 'Shade'], ['customer', 'Customer'], ['brand', 'Brand'], ['gsm', 'GSM'], ['width', 'Width'],
  ['process', 'Process'], ['article', 'Article'], ['order id', 'Order ID'], ['order no', 'Order number'], ['part', 'Upper or Backer'], ['owner', 'Company or Jobwork'], ['swatch', 'Swatch'],
  ['kg', 'Order KG'], ['days left', 'Days to delivery'], ['group', 'Order group'], ['uom', 'Unit']];
const FIELD = new Map(FIELDS);
const NUMBER = new Set(['gsm', 'width', 'kg', 'days left']);
const LISTED = new Set(['gsm', 'width']); // numbers with a list of the ERP's own values
const EXACT = new Set(['fabric id', 'shade', 'part', 'owner', 'swatch', 'order id', 'order no', 'group', 'uom']);
const TESTS = [['has', 'contains'], ['is', 'is'], ['starts with', 'starts with'], ['without', 'does not contain'], ['is not', 'is not']];
const COMPARE = [['in', 'is'], ['>=', 'at least'], ['>', 'more than'], ['<=', 'at most'], ['<', 'less than'], ['between', 'between']];

// What a rule can decide. fields: the conditions that usually matter for it; every other one stays under "Other".
// needs: % | kg | number | mc (machines) | name | colour | ''
export const CATEGORIES = [
  ['Loading', 'How full a machine may or must be', ['fabric', 'gsm', 'width', 'colour', 'fabric id'], [['maxload', 'Maximum load', '%', true], ['minload', 'Minimum load', '%', true]]],
  ['Machine Selection', 'Where an order may be dyed', ['fabric', 'colour', 'shade', 'gsm', 'width', 'kg'], [['only', 'Only these machines', 'mc'], ['prefer', 'Prefer these machines', 'mc'], ['never', 'Never these machines', 'mc']]],
  ['Clubbing', 'Which orders share one bath', ['fabric', 'colour', 'brand', 'customer', 'part'], [['together', 'Dye together in one bath', 'name'], ['across', 'Dye together, also across customers', 'name'], ['own', 'Own lot', '']]],
  ['Priority', 'What is dyed first', ['customer', 'brand', 'order id', 'days left', 'fabric'], [['priority', 'Priority', 'level']]],
  ['Planning Restrictions', 'When an order waits or stays out of the plan', ['fabric', 'customer', 'order id', 'colour', 'process'], [['noplan', 'Do not plan', ''], ['minkg', 'Wait until this quantity is ready', 'kg'], ['max', 'Largest lot size', 'kg'], ['maxday', 'Most lots a day', 'number']]],
  ['Actual Dye Colour / Process', 'The colour of the dye bath', ['fabric', 'colour', 'process', 'order id', 'brand'], [['dyeas', 'Dye as this colour, or RFD', 'colour']]],
];
const ACTION = new Map(CATEGORIES.flatMap(([category, , , list]) => list.map(([kind, label, needs, machines]) => [kind, { category, label, needs, machines }])));
const quote = value => value.includes('"') ? `'${value}'` : `"${value}"`;
const listed = c => NUMBER.has(c.field) && c.test === 'in';
const chosen = c => NUMBER.has(c.field) && !listed(c) ? String(c.value ?? '').trim() && (c.test !== 'between' || String(c.to ?? '').trim()) : c.values?.length;

export function ruleText(conditions, action) {
  const when = conditions.filter(c => c.field && chosen(c)).map(c => {
    const unit = c.field === 'width' ? ' ' + (listed(c) ? 'mm' : c.unit || 'inch') : '';
    if (!NUMBER.has(c.field)) return `${c.field} ${c.test} ${c.values.map(quote).join(' or ')}`;
    if (listed(c)) return `${c.field} = ${c.values.join(' or ')}${unit}`;
    return c.test === 'between' ? `${c.field} ${c.value.trim()} to ${c.to.trim()}${unit}` : `${c.field} ${c.test} ${c.value.trim()}${unit}`;
  });
  const value = String(action.value ?? '').trim(), machines = action.machines.join(', '), on = machines ? ' on machines ' + machines : '';
  const then = { maxload: `max ${value} % load${on}`, max: `max ${value} kg in one batch${on}`, minload: `min ${value} % load${on}`, minkg: `min ${value} kg to dye`, prefer: `prefer machines ${machines}`, only: `only on machines ${machines}`, never: `never on machines ${machines}`,
    together: 'dye together in one bath' + (value ? ` as ${quote(value)}` : ''), across: 'dye together in one bath across customers' + (value ? ` as ${quote(value)}` : ''), own: 'own lot', priority: `priority ${value}`,
    maxday: `max ${value} lots a day`, noplan: 'do not plan', dyeas: `dye as ${quote(value)}` }[action.kind];
  return `IF ${when.join(' AND ') || 'every line'} THEN ${then}`;
}
// Complete enough to be read by the server. A rule without any condition would cover every order, so one is always needed.
export function ruleReady({ conditions, action }) {
  const { needs } = ACTION.get(action.kind), value = String(action.value ?? '').trim();
  return conditions.some(chosen) && (needs === '' || needs === 'name' || (needs === 'mc' ? action.machines.length > 0 : value !== ''));
}
const key = () => Math.random().toString(36).slice(2);
export const newCondition = (field, order) => {
  const known = order?.[field];
  return { id: key(), field, test: LISTED.has(field) ? 'in' : NUMBER.has(field) ? '>=' : EXACT.has(field) || known ? 'is' : 'has', values: known && !['kg', 'days left'].includes(field) ? [String(known)] : [], value: '', to: '', unit: 'inch' };
};
export const newForm = () => ({ conditions: [newCondition('fabric')], action: { kind: 'maxload', value: '', machines: [] } });
export const readForm = form => ({ action: { ...form.action, value: String(form.action.value ?? '') }, conditions: form.conditions.map(c => ({ values: [], value: '', to: '', unit: 'inch', ...c, id: key() })) });

const inch = mm => Math.round(Number(mm) / 2.54) / 10;
const showValue = (field, value) => field === 'width' ? `${inch(value)} inch` : value;
// a typed width is in inches, as the ERP shows it; the rule keeps millimetres
const typedValue = (field, text) => {
  if (!LISTED.has(field)) return text;
  const n = Number.parseFloat(text);
  return !(n > 0) ? '' : String(field === 'width' && !/mm/i.test(text) ? Math.round(n * 25.4) : n);
};

// a search box over the factory's own names; several values mean any of them
export function Names({ label, options = [], values, onChange, single, show = String, read = String, disabled, placeholder }) {
  const [text, setText] = useState(''), [open, setOpen] = useState(false), [at, setAt] = useState(0), box = useRef(null), list = useRef(null);
  const found = useMemo(() => {
    const words = text.toUpperCase().split(/\s+/).filter(Boolean), out = [];
    for (const o of options) if (!values.includes(o) && words.every(w => show(o).toUpperCase().includes(w)) && out.push(o) >= 60) break;
    return out;
  }, [options, text, values]);
  useFloating(open && found.length > 0, box, list);
  const add = value => { const v = String(value).trim(); if (v) onChange(single ? [v] : [...new Set([...values, v])]); setText(''); setAt(0); if (single) setOpen(false); };
  return <div className="rb-names" ref={box}>
    {values.map(v => <span key={v} className="chip">{show(v)}<button type="button" className="linkbtn" disabled={disabled} aria-label={'Remove ' + show(v)} onClick={() => onChange(values.filter(x => x !== v))}>×</button></span>)}
    {!(single && values.length) && <input className="input" role="combobox" aria-expanded={open && found.length > 0} aria-label={label} value={text} disabled={disabled} placeholder={placeholder || (values.length ? 'Add another' : 'Search')} autoComplete="off"
      onFocus={() => setOpen(true)} onBlur={() => { setOpen(false); if (text.trim()) add(read(text)); }}
      onChange={e => { setText(e.target.value); setOpen(true); setAt(0); }}
      onKeyDown={e => {
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); setAt(n => Math.max(0, Math.min(found.length - 1, n + (e.key === 'ArrowDown' ? 1 : -1)))); }
        else if (e.key === 'Enter') { e.preventDefault(); add(open && found[at] && text ? found[at] : read(text)); }
        else if (e.key === 'Escape') setOpen(false);
      }} />}
    {open && found.length > 0 && <ul ref={list} className="floating rb-list" role="listbox">{found.map((o, n) => <li key={o} role="option" aria-selected={n === at} className={n === at ? 'on' : ''} onMouseDown={e => { e.preventDefault(); add(o); }}>{show(o)}</li>)}</ul>}
  </div>;
}

// The rule as fields. value = {conditions, action}; it is written back into the same words the planner may type.
export function RuleBuilder({ value: { conditions, action }, onChange, lists, request }) {
  const { category, needs, machines: machinesToo } = ACTION.get(action.kind), [, , usual, actions] = CATEGORIES.find(([name]) => name === category);
  const [order, setOrder] = useState(null), [error, setError] = useState('');
  const setAction = next => onChange({ conditions, action: { ...action, ...next } });
  const setConditions = list => onChange({ conditions: list, action });
  const edit = (id, change) => setConditions(conditions.map(c => c.id === id ? { ...c, ...change } : c));
  const choose = next => { const [, , fields, list] = CATEGORIES.find(([name]) => name === next); // empty rows follow the new kind of rule
    onChange({ conditions: conditions.some(chosen) ? conditions : [newCondition(fields[0], order)], action: { kind: list[0][0], value: '', machines: [] } }); };
  const fromOrder = async oid => {
    setError('');
    const r = await request('/api/rules/order?oid=' + encodeURIComponent(oid));
    if (!r.ok) return setError(r.error);
    setOrder(r.order);
    const fields = category === 'Priority' ? ['order id'] : usual.filter(f => r.order[f] && !['kg', 'days left'].includes(f)).slice(0, 2);
    setConditions(fields.map(f => newCondition(f, r.order)));
  };
  const machines = lists.machines || [], showMachines = needs === 'mc' || machinesToo || action.machines.length > 0;
  const next = [...usual, ...FIELDS.map(([f]) => f)].find(f => !conditions.some(c => c.field === f));
  return <div className="rule-builder" role="group" aria-label="Build a rule">
    <div className="rb-step"><b>What should the rule decide?</b>
      <div className="rb-kinds" role="radiogroup" aria-label="Kind of rule">{CATEGORIES.map(([name, about]) => <button key={name} type="button" role="radio" aria-checked={name === category} className={'rb-kind' + (name === category ? ' on' : '')} onClick={() => name !== category && choose(name)}><b>{name}</b><span className="small">{about}</span></button>)}</div>
      <div className="rb-action">
        {actions.length > 1 && <select className="input" aria-label="Rule action" value={action.kind} onChange={e => onChange({ conditions, action: { kind: e.target.value, value: '', machines: ACTION.get(e.target.value).needs === needs ? action.machines : [] } })}>{actions.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>}
        {['kg', '%', 'number'].includes(needs) && <label className="rb-value"><input className="input" type="number" min={needs === '%' ? '0.1' : '1'} max={needs === '%' ? (action.kind === 'maxload' ? '200' : '100') : undefined} step="any" aria-label="Action value" value={action.value} onChange={e => setAction({ value: e.target.value })} />{{ '%': '% of machine capacity', kg: 'KG', number: 'lots a day' }[needs]}</label>}
        {needs === 'level' && <select className="input" aria-label="Priority" value={action.value} onChange={e => setAction({ value: e.target.value })}><option value="">Choose</option><option value="1">1, dyed first</option><option value="2">2</option><option value="3">3</option><option value="4">4, dyed last</option></select>}
        {needs === 'name' && <input className="input" aria-label="Bath name" placeholder="Bath name (optional)" value={action.value} onChange={e => setAction({ value: e.target.value })} />}
        {needs === 'colour' && <Names single label="Dye colour" options={[...new Set(['WHITE', 'RFD', ...(lists.shade || []), ...(lists.colour || [])])]} values={action.value ? [action.value] : []} onChange={v => setAction({ value: v.at(-1) || '' })} />}
      </div>
      {action.kind === 'maxload' && <span className="small muted">Above 0 % to 200 %. A machine still stops at its own maximum load.</span>}
      {showMachines && <fieldset className="rb-machines"><legend className="small muted">{needs === 'mc' ? 'Machines' : 'Machines (none ticked = every machine)'}</legend>{machines.map(m => <label key={m.mc} className="small"><input type="checkbox" checked={action.machines.includes(m.mc)} onChange={e => setAction({ machines: e.target.checked ? [...action.machines, m.mc] : action.machines.filter(x => x !== m.mc) })} />{m.mc} <span className="muted">{m.cap} KG{m.ded ? ', ' + m.ded : ''}</span></label>)}</fieldset>}
    </div>
    <div className="rb-step"><b>For which orders?</b>
      {conditions.map((c, n) => <div key={c.id} className="rb-row">
        <select className="input" aria-label={`Condition ${n + 1} field`} value={c.field} onChange={e => setConditions(conditions.map(x => x.id === c.id ? { ...newCondition(e.target.value, order), id: c.id } : x))}>
          <optgroup label="Usual for this rule">{usual.map(f => <option key={f} value={f}>{FIELD.get(f)}</option>)}</optgroup>
          <optgroup label="Other">{FIELDS.filter(([f]) => !usual.includes(f)).map(([f, t]) => <option key={f} value={f}>{t}</option>)}</optgroup>
        </select>
        <select className="input" aria-label={`Condition ${n + 1} test`} value={c.test} onChange={e => edit(c.id, { test: e.target.value })}>{(NUMBER.has(c.field) ? COMPARE.filter(([v]) => v !== 'in' || LISTED.has(c.field)) : TESTS).map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>
        {NUMBER.has(c.field) && !listed(c) ? <div className="rb-names"><input className="input" type="number" min="0" step="any" aria-label={`Condition ${n + 1} value`} value={c.value} onChange={e => edit(c.id, { value: e.target.value })} />
          {c.test === 'between' && <><span>to</span><input className="input" type="number" min="0" step="any" aria-label={`Condition ${n + 1} upper value`} value={c.to} onChange={e => edit(c.id, { to: e.target.value })} /></>}
          {c.field === 'width' && <select className="input" aria-label="Width unit" value={c.unit} onChange={e => edit(c.id, { unit: e.target.value })}><option>inch</option><option>mm</option><option>cm</option></select>}</div>
          : <Names label={`Condition ${n + 1} value`} options={lists[c.field]} values={c.values} show={v => showValue(c.field, v)} read={t => typedValue(c.field, t)} onChange={values => edit(c.id, { values })} />}
        {conditions.length > 1 && <button type="button" className="btn ghost sm" aria-label={`Remove condition ${n + 1}`} onClick={() => setConditions(conditions.filter(x => x.id !== c.id))}>Remove</button>}
      </div>)}
      <div className="row wrap gap12">
        {conditions.length < 6 && next && <button type="button" className="btn ghost sm" onClick={() => setConditions([...conditions, newCondition(next, order)])}>Add a condition</button>}
        <div className="rb-from"><Names single label="Fill from an Order ID" placeholder="Fill from an Order ID" options={lists['order id']} values={order ? [order['order id']] : []} onChange={v => v.length ? fromOrder(v[0]) : setOrder(null)} /></div>
        {error && <span className="small crit-text" role="alert">{error}</span>}
      </div>
    </div>
  </div>;
}

const kg = n => Number(n).toLocaleString('en-IN', { maximumFractionDigits: 1 });
const EFFECT = { duplicate: ['crit', 'Already a rule'], conflict: ['crit', 'Contradiction'], replace: ['crit', 'Already set'], a: ['good', 'This rule applies'], b: ['warn', 'The other rule applies'], both: ['', 'Both apply'], same: ['', 'Same result'] };

// Everything the server knows about the rule before it is saved: orders, KG on every machine, other rules.
export function RuleFacts({ found, kind }) {
  const limits = found.limits || [], loading = ['maxload', 'minload', 'max'].includes(kind), choice = ['only', 'never', 'prefer'].includes(kind);
  const shown = loading ? limits.filter(m => m.applies) : choice ? limits : [];
  return <div className="rule-facts">
    {!found.lines ? <p className="small warn-text">No order in today’s plan matches. The rule starts to work when such an order arrives.</p>
      : <details className="small"><summary><b>{found.lines.toLocaleString('en-IN')}</b> {found.lines === 1 ? 'order line matches' : 'order lines match'}, {kg(found.kg)} KG in {found.nFabrics} {found.nFabrics === 1 ? 'fabric' : 'fabrics'}</summary>
        <div className="tablewrap mt4"><table className="t small"><thead><tr><th>Order ID</th><th>Customer</th><th>Fabric</th><th>Colour</th><th className="n">KG</th><th>Now</th></tr></thead><tbody>{found.sample.map((x, n) => <tr key={n}><td>{x.oid}</td><td>{x.cust}</td><td>{x.fabric}</td><td>{x.colour}</td><td className="n">{kg(x.kg)}</td><td>{x.status}</td></tr>)}</tbody></table></div></details>}
    {shown.length > 0 && <div className="tablewrap mt8"><table className="t small rule-limits"><caption className="small">{loading ? 'What one batch may weigh' : 'Machines under this rule'}</caption><thead><tr><th>Machine</th><th className="n">Capacity KG</th><th className="n">Minimum KG</th><th className="n">Maximum KG</th><th>Note</th></tr></thead>
      <tbody>{shown.map(m => <tr key={m.mc} className={m.usable ? '' : 'row-off'}><td><b>{m.mc}</b></td><td className="n">{kg(m.cap)}</td><td className="n">{kg(m.min)}</td><td className="n"><b>{kg(m.max)}</b></td><td>{m.why || (choice && kind === 'prefer' && m.applies ? 'Preferred' : '')}</td></tr>)}</tbody></table></div>}
    {found.relations?.length > 0 && <div className="mt8"><b className="small">Other rules for these orders</b>
      <ul className="rule-relations">{found.relations.map(r => <li key={r.id} className="small"><span className={'badge ' + EFFECT[r.effect][0]}>{EFFECT[r.effect][1]}</span><div><b>Rule {r.no}</b> {r.canon}<div className="muted">{r.lines ? `${r.lines.toLocaleString('en-IN')} shared order lines. ` : ''}{r.text}</div></div></li>)}</ul></div>}
  </div>;
}

// Reads the text on the server a moment after the last change. Results of an older text are never shown.
export function useRuleReading(request, { text, id, from, to }) {
  const [state, setState] = useState({ key: '', found: null }), key = JSON.stringify([text, id, from, to]), send = useRef(request);
  send.current = request;
  useEffect(() => {
    if (!text.trim()) return;
    let live = true;
    const timer = setTimeout(() => send.current('/api/rules/match', { text, id, from, to }).then(r => { if (live) setState({ key, found: r.ok ? r : { read: { ok: false, msg: r.error } } }); }), 300);
    return () => { live = false; clearTimeout(timer); };
  }, [key]);
  return text.trim() && state.key === key ? state.found : null;
}

export function RuleSuggestions({ request, onUse }) {
  const [list, setList] = useState(null);
  return <details className="card pad mt12 mb12" onToggle={e => { if (e.currentTarget.open && !list) request('/api/rules/suggestions').then(r => setList(r.ok ? r.suggestions : [])); }}>
    <summary>Suggested rules</summary>
    {!list ? <p className="small muted">Reading the plan…</p> : !list.length ? <p className="small muted">No repeated exception needs a rule.</p> :
      <ul className="rb-suggest">{list.map(s => <li key={s.text || s.fabric}><div className="grow">{s.text && <b>{s.text}</b>}<div className="small">{s.why}</div></div>{s.text && <button type="button" className="btn outline sm" onClick={() => onUse(s.text)}>Use this rule</button>}</li>)}</ul>}
  </details>;
}
