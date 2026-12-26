import { useEffect, useRef, useState } from 'react';
import { newForm, readForm, RuleBuilder, RuleFacts, ruleReady, RuleSuggestions, ruleText, useRuleReading } from './rule-builder.jsx';

const EXAMPLES = ['Lycra max 90% load', 'Spacer min 70% load on J-15', 'Black only on J-11, J-21, J-22', 'Customer Bata dye first', 'Mesh dye together in one bath', 'Off white 08S1 dye as white'];

// One rule: typed in plain words or chosen field by field. Both show the same rule, so either can finish what the other began.
// rule = the saved rule to change; start = the words of a template or of an order.
export function RuleEditor({ rule, start = '', request, toast, refresh, onDone, Preview, formatTime }) {
  const [text, setText] = useState(rule?.text || start), [typed, setTyped] = useState(rule?.text || start);
  const [form, setForm] = useState(() => rule?.form ? readForm(rule.form) : newForm()), [lists, setLists] = useState({});
  const [note, setNote] = useState(rule?.note || ''), [from, setFrom] = useState(rule?.from || ''), [to, setTo] = useState(rule?.to || '');
  const [busy, setBusy] = useState(false), [preview, setPreview] = useState(null), [versions, setVersions] = useState(null);
  const top = useRef(null), follow = useRef(!!start && !rule);
  const found = useRuleReading(request, { text, id: rule?.id || 0, from, to }), read = found?.read, ok = !!read?.ok;
  useEffect(() => { request('/api/rules/lists').then(r => r.ok && setLists(r)); if (rule || start) top.current?.scrollIntoView({ block: 'start' }); }, []);
  // typed words fill the fields; fields never overwrite themselves
  useEffect(() => { if (ok && follow.current && found.form) { follow.current = false; setForm(readForm(found.form)); } }, [found]);
  const type = value => { follow.current = true; setTyped(value); setText(value); setPreview(null); };
  const build = next => { follow.current = false; setForm(next); const words = ruleReady(next) ? ruleText(next.conditions, next.action) : ''; setTyped(words); setText(words); setPreview(null); };
  const same = rule && text === rule.text, checked = preview?.text === text, wasOn = rule ? rule.on : true;
  const look = async () => {
    setBusy(true);
    const r = await request('/api/rules/preview', { op: 'save', id: rule?.id || null, on: true, text });
    setBusy(false);
    r.ok ? setPreview({ ...r, text, title: rule ? `rule ${rule.no} as changed` : 'the new rule' }) : toast(r.error, 'err');
  };
  const save = async on => {
    setBusy(true);
    const r = await request('/api/rules/save', { id: rule?.id || null, rev: rule?.rev || null, text, on, note, from, to });
    setBusy(false);
    if (!r.ok) { toast(r.error, 'err'); if (r.status === 409 || r.status === 404) { refresh(); onDone(); } return; }
    toast((on ? 'Rule saved and in use' : 'Rule saved, switched off') + (r.error ? '. ' + r.error : ''), r.error ? 'err' : 'ok');
    onDone(); refresh();
  };
  const history = async () => {
    if (versions) return setVersions(null);
    const r = await request('/api/rules/history?id=' + rule.id);
    r.ok ? setVersions(r.versions) : toast(r.error, 'err');
  };
  return <section ref={top} className="card pad mb12 rule-editor" aria-label={rule ? `Change rule ${rule.no}` : 'New rule'}>
    <div className="row wrap gap12"><b>{rule ? `Change rule ${rule.no}` : 'New rule'}</b><div className="grow" />
      {rule && <button type="button" className="btn ghost sm" onClick={history}>{versions ? 'Hide versions' : 'Earlier versions'}</button>}
      <button type="button" className="btn ghost sm" onClick={onDone}>Close</button></div>
    <label className="field mt8">Say it in plain words, or choose below
      <textarea className="input rule-box" rows="2" aria-label="Rule in plain words" placeholder="Example: Lycra max 90% load on J-15" value={typed} onChange={e => type(e.target.value)} /></label>
    {!rule && !text && <div className="chips wrapchips mt8" aria-label="Examples">{EXAMPLES.map(x => <button key={x} type="button" className="chip" onClick={() => type(x)}>{x}</button>)}</div>}
    <div className={'rule-read ' + (!text.trim() || !read ? '' : ok ? 'ok' : 'bad')} role="status">
      {!text.trim() ? <span className="muted">{typed ? '' : 'Choose what the rule decides and for which orders.'}</span> : !read ? <span className="muted">Reading…</span> : ok ? <span><span className="muted">Understood as: </span><b>{read.canon}</b></span> : <span>{read.msg}</span>}</div>
    {ok && read.warn?.length > 0 && <ul className="rule-warn">{read.warn.map(x => <li key={x}>{x}</li>)}</ul>}
    <RuleBuilder value={form} onChange={build} lists={lists} request={request} />
    {ok && <RuleFacts found={found} kind={found.form?.action.kind} />}
    {ok && found.block && <p className="rule-block" role="alert">{found.block}</p>}
    <details className="mt12 small" open={!!(note || from || to) || undefined}><summary>Dates and note</summary>
      <div className="row wrap gap12 mt8"><label className="field">Use from<input className="input" type="date" value={from} onChange={e => setFrom(e.target.value)} /></label><label className="field">Use until<input className="input" type="date" value={to} min={from || undefined} onChange={e => setTo(e.target.value)} /></label>
        <label className="field grow">Note<input className="input" maxLength={300} value={note} placeholder="Why this rule (optional)" onChange={e => setNote(e.target.value)} /></label></div></details>
    <div className="row wrap gap12 mt12">
      {(!same || !wasOn) && <button type="button" className={'btn ' + (checked ? 'outline' : 'primary')} disabled={busy || !ok || !!found?.block} onClick={look}>{busy ? 'Working…' : 'Preview the effect'}</button>}
      {(checked || (same && wasOn)) && <button type="button" className="btn primary" disabled={busy || !ok || !!found?.block} onClick={() => save(true)}>{rule ? 'Save and use' : 'Use this rule'}</button>}
      <button type="button" className="btn outline" disabled={busy || !ok} onClick={() => save(false)}>Save switched off</button>
    </div>
    {versions && <div className="tablewrap mt8"><table className="t small"><tbody>{versions.map(v => <tr key={v.rev}><td className="nowrap">Revision {v.rev}</td><td className="rtext">{v.text}</td><td className="nowrap muted">{formatTime(v.at)} {v.by}</td><td>{v.text !== text && <button type="button" className="btn outline sm" onClick={() => { type(v.text); setFrom(v.from); setTo(v.to); }}>Use this version</button>}</td></tr>)}</tbody></table></div>}
    {preview && <Preview pv={preview} stale={!checked} onClose={() => setPreview(null)} />}
    {!rule && <RuleSuggestions request={request} onUse={type} />}
  </section>;
}
