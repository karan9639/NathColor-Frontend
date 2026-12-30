import { useEffect, useRef, useState } from 'react';
import { useEntryState } from '@/hooks/use-entry-state';

const kg = n => Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 1 });
const CHOICES = [['dye', 'Regular dyeing'], ['whiteprint', 'White base for printing'], ['directprint', 'Direct printing'], ['ready', 'Already dyed fabric'], ['finish', 'Finishing or transfer only']];
const FIXED = { backer: 'Follows the ERP Backer Fabric', redye: 'Comes from the Re-dye list', jobwork: 'Comes from the Jobwork challan' };

function Correct({ rows, rev, request, toast, onClose, onSaved, Modal }) {
  const hint = rows.length && rows.every(x => x.suggest && x.suggest.cls === rows[0].suggest?.cls) ? rows[0].suggest : null;
  const [cls, setCls] = useState(hint?.cls || (rows[0].cls === 'dye' ? 'whiteprint' : 'dye')), [colour, setColour] = useState(''), [scope, setScope] = useState('order'), [note, setNote] = useState('');
  const [busy, setBusy] = useState(false), [effect, setEffect] = useState(null), [error, setError] = useState('');
  const saved = rows.some(x => x.saved), body = { keys: rows.map(x => x.key), cls, scope, dyeColour: cls === 'dye' ? colour : '', note, rev };
  const change = fn => value => { fn(value); setEffect(null); setError(''); };
  const run = async path => {
    setBusy(true); setError('');
    const r = await request('/api/classification/' + path, body);
    setBusy(false);
    if (!r.ok) return setError(r.error);
    if (path === 'preview') return setEffect(r);
    toast(r.error || (cls === 'auto' ? 'Automatic class used again' : 'Class saved and planned'), r.error ? 'err' : 'ok');
    onSaved();
  };
  return <Modal title={rows.length === 1 ? `Class of order ${rows[0].oid}` : `Class of ${rows.length} order lines`} onClose={() => !busy && onClose()} footer={<>
    <button type="button" className="btn outline" disabled={busy} onClick={onClose}>Cancel</button>
    {!effect && <button type="button" className="btn primary" disabled={busy} onClick={() => run('preview')}>{busy ? 'Working…' : 'Preview the effect'}</button>}
    {effect && <button type="button" className="btn primary" disabled={busy} onClick={() => run('save')}>{busy ? 'Saving…' : 'Save'}</button>}</>}>
    <div className="col gap12">
      {rows.length === 1 && <div><b>{rows[0].colour}</b>, {rows[0].fabric}<div className="small muted">{rows[0].cust}. Now: {rows[0].why}</div></div>}
      {hint && <p className="small">Recommended: {CHOICES.find(([k]) => k === hint.cls)[1]}{hint.dyeColour ? `, dye colour ${hint.dyeColour}` : ''}.</p>}
      <label className="field">Class<select className="input" value={cls} disabled={busy} onChange={e => change(setCls)(e.target.value)}>{saved && <option value="auto">Automatic (remove the saved class)</option>}{CHOICES.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></label>
      {cls === 'dye' && <label className="field">Dye colour<input className="input" value={colour} disabled={busy} maxLength={80} placeholder="The ERP colour of each order" onChange={e => change(setColour)(e.target.value)} /></label>}
      {cls === 'whiteprint' && <div className="small">Dye colour: <b>WHITE</b></div>}
      {cls !== 'auto' && <fieldset className="rb-machines"><legend className="small muted">Use it for</legend>
        <label><input type="radio" name="scope" checked={scope === 'order'} disabled={busy} onChange={() => change(setScope)('order')} />{rows.length === 1 ? 'This order' : 'These orders'} only</label>
        <label><input type="radio" name="scope" checked={scope === 'fabric'} disabled={busy} onChange={() => change(setScope)('fabric')} />Every order of the same brand, fabric and colour, also later ones</label></fieldset>}
      {cls !== 'auto' && <label className="field">Note<input className="input" value={note} disabled={busy} maxLength={300} placeholder="Optional" onChange={e => setNote(e.target.value)} /></label>}
      {effect && <p role="status" className="small">{effect.lines.changed ? `${effect.lines.changed} order lines change: ${effect.lines.toHeld} leave the plan, ${effect.lines.toPlanned} are newly planned. ` : 'No order line changes. '}Lots {effect.before.lots} → {effect.after.lots}, KG {kg(effect.before.kg)} → {kg(effect.after.kg)}. Issued lots stay as they are.</p>}
      {error && <p role="alert" className="crit-text small">{error}</p>}
    </div>
  </Modal>;
}

export function ClassificationPage({ request, toast, confirm, refresh, revision, Modal }) {
  const [cls, setCls] = useEntryState('classes:class', ''), [state, setState] = useEntryState('classes:state', ''), [find, setFind] = useEntryState('classes:find', ''), [q, setQ] = useState(find), [page, setPage] = useEntryState('classes:page', 1);
  const [data, setData] = useState(null), [error, setError] = useState(''), [picked, setPicked] = useState(new Map()), [edit, setEdit] = useState(null), [round, setRound] = useState(0), turn = useRef(0);
  useEffect(() => { if (find === q) return; const t = setTimeout(() => { setQ(find); setPage(1); }, 250); return () => clearTimeout(t); }, [find, q, setPage]);
  useEffect(() => {
    const id = ++turn.current;
    request('/api/classification?' + new URLSearchParams({ cls, state, q, page })).then(r => { if (id === turn.current) r.ok ? (setData(r), setError('')) : setError(r.error); });
  }, [cls, state, q, page, round, revision]);
  if (!data) return error ? <div className="card pad" role="alert">{error} <button type="button" className="btn outline sm" onClick={() => setRound(n => n + 1)}>Retry</button></div> : <p role="status">Loading…</p>;
  const label = new Map(data.classes.map(c => [c.key, c.label])), rows = data.rows, free = rows.filter(x => x.editable && data.canEdit), all = free.length > 0 && free.every(x => picked.has(x.key));
  const pick = (list, on) => setPicked(old => { const next = new Map(old); for (const x of list) on ? next.set(x.key, x) : next.delete(x.key); return next; });
  const filter = (fn, value) => { fn(value); setPage(1); setPicked(new Map()); };
  const drop = async e => {
    if (!await confirm({ title: 'Remove this saved class?', text: `${e.lines} order lines go back to their automatic class.`, yes: 'Remove', danger: true })) return;
    const r = await request('/api/classification/remove', { ids: [e.id], rev: data.rev });
    toast(r.ok ? 'Removed' : r.error, r.ok ? 'ok' : 'err'); setRound(n => n + 1); refresh();
  };
  const shown = data.classes.filter(c => c.lines || c.key === 'review'), review = data.classes.find(c => c.key === 'review').lines;
  return <div className="classes-page">
    <p className="small ink2">Every order is classified from the ERP. The class decides whether the order is dyed here, in which colour, and with what it may be clubbed. {review ? `${review} need a decision.` : 'Nothing needs a decision.'}</p>
    <div className="class-grid" role="group" aria-label="Classes">
      <button type="button" className={'rb-kind' + (cls ? '' : ' on')} aria-pressed={!cls} onClick={() => filter(setCls, '')}><b>All orders</b><span className="small">{kg(data.classes.reduce((n, c) => n + c.lines, 0))} lines</span></button>
      {shown.map(c => <button key={c.key} type="button" className={'rb-kind' + (cls === c.key ? ' on' : '')} aria-pressed={cls === c.key} onClick={() => filter(setCls, c.key)}><b>{c.label}</b><span className="small">{c.effect}</span><span className="small bold">{kg(c.lines)} lines{c.open ? `, ${kg(c.open)} to dye` : ''}</span></button>)}
    </div>
    <div className="toolbar mt12">
      <input className="input" type="search" aria-label="Find orders" placeholder="Order, customer, brand, fabric or colour" value={find} onChange={e => setFind(e.target.value)} />
      <select className="input" aria-label="Planning state" value={state} onChange={e => filter(setState, e.target.value)}><option value="">Every state</option>{Object.entries(data.states).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select>
      <span className="small muted">{kg(data.total)} lines</span><div className="grow" />
      {picked.size > 0 && <><span className="small">{picked.size} selected</span><button type="button" className="btn primary sm" onClick={() => setEdit([...picked.values()])}>Change class</button><button type="button" className="btn ghost sm" onClick={() => setPicked(new Map())}>Clear</button></>}
    </div>
    {error && <p role="alert" className="crit-text small">{error}</p>}
    <div className="card tablewrap"><table className="t"><thead><tr>{data.canEdit && <th className="cb"><input type="checkbox" aria-label="Select this page" checked={all} disabled={!free.length} onChange={e => pick(free, e.target.checked)} /></th>}
      <th>Order</th><th>Fabric and colour</th><th>Class</th><th>Dye colour</th><th className="n">KG</th><th>Planning</th><th>Reason</th>{data.canEdit && <th><span className="sr-only">Action</span></th>}</tr></thead>
      <tbody>{rows.map(x => <tr key={x.key} className={picked.has(x.key) ? 'sel' : ''}>{data.canEdit && <td className="cb">{x.editable && <input type="checkbox" aria-label={`Select order ${x.oid}`} checked={picked.has(x.key)} onChange={e => pick([x], e.target.checked)} />}</td>}
        <td><b>{x.oid}</b><div className="small muted">{x.cust}</div><div className="small muted">{x.brand}</div></td>
        <td className="wrap">{x.fabric}<div className="small muted">{x.colour}</div></td>
        <td><span className={'badge ' + (x.cls === 'review' ? 'crit' : x.cls === 'dye' ? '' : 'info')}>{label.get(x.cls)}</span></td><td>{x.dyeColour || '–'}</td><td className="n">{x.kg ? kg(x.kg) : '–'}</td>
        <td className="wrap"><b>{data.states[x.state]}</b>{x.status !== data.states[x.state] && <div className="small muted">{x.status}</div>}</td><td className="wrap">{x.why}<div className="small muted">{x.source}</div></td>
        {data.canEdit && <td className="nowrap">{x.editable ? <button type="button" className="btn outline sm" onClick={() => setEdit([x])}>Change</button> : <span className="small muted" title={FIXED[x.cls]}>Automatic</span>}</td>}</tr>)}
        {!rows.length && <tr><td colSpan="9">No order line matches.</td></tr>}</tbody></table></div>
    {data.pages > 1 && <div className="row gap12 mt8"><button type="button" className="btn outline sm" disabled={data.page <= 1} onClick={() => setPage(data.page - 1)}>Previous</button><span className="small">Page {data.page} of {data.pages}</span><button type="button" className="btn outline sm" disabled={data.page >= data.pages} onClick={() => setPage(data.page + 1)}>Next</button></div>}
    {data.saved.length > 0 && <details className="card pad mt12"><summary>Saved classes ({data.saved.length})</summary><div className="tablewrap mt8"><table className="t small"><thead><tr><th>Applies to</th><th>Fabric and colour</th><th>Class</th><th>Dye colour</th><th className="n">Lines</th><th>Saved</th>{data.canEdit && <th />}</tr></thead>
      <tbody>{data.saved.map(e => <tr key={e.id}><td>{e.orderId ? 'Order ' + e.orderId : e.brand || e.customer}</td><td className="wrap">{e.fabric}<div className="muted">{e.colour}</div></td><td>{label.get(e.cls)}</td><td>{e.dyeColour || '–'}</td><td className="n">{e.lines}</td><td className="wrap">{e.reference}</td>{data.canEdit && <td><button type="button" className="btn ghost sm" onClick={() => drop(e)}>Remove</button></td>}</tr>)}</tbody></table></div></details>}
    {edit && <Correct rows={edit} rev={data.rev} request={request} toast={toast} Modal={Modal} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); setPicked(new Map()); setRound(n => n + 1); refresh(); }} />}
  </div>;
}
