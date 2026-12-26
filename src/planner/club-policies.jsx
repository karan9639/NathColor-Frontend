import { useEffect, useMemo, useState } from 'react';
import { Names } from './rule-builder.jsx';

const PATH = '/api/rules/club-policies', EMPTY = { action: 'allow', brands: [], customers: [], fabric: [], colour: [], component: 'UPPER', reason: '' };
const ACTIONS = { allow: 'May share a lot', deny: 'Must not share a lot', 'own-lot': 'Every order in its own lot' };
const STATUS = { approved: 'In use', candidate: 'Not in use', archived: 'Archived' };
const TECHNICAL = { article: 'Article', shadeStandard: 'Shade standard', recipe: 'Dye recipe', process: 'Process', temperature: 'Temperature', qualityStandard: 'Quality standard', customerGroup: 'Customer group' };

export function ClubPolicies({ request, toast, confirm }) {
  const [data, setData] = useState(null), [lists, setLists] = useState({}), [form, setForm] = useState(EMPTY), [preview, setPreview] = useState(null), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const [card, setCard] = useState(''), [lots, setLots] = useState(null);
  const load = () => request(PATH).then(r => r.ok ? setData(r) : setError(r.error));
  useEffect(() => { load(); request('/api/rules/lists').then(r => r.ok && setLists(r)); }, []);
  const edit = change => { setForm(old => ({ ...old, ...change })); setPreview(null); setError(''); };
  const rows = useMemo(() => [...data?.policies || []].sort((a, b) => (a.status === 'archived') - (b.status === 'archived')), [data]);
  if (!data) return <p role={error ? 'alert' : 'status'}>{error || 'Loading…'}</p>;
  const { action, brands, customers, fabric, colour, component, reason } = form, allow = action === 'allow';
  const ready = brands.length && reason.trim().length >= 4 && (!allow || (customers.length > 1 && fabric.length && colour.length));
  const policy = { action, reason, scope: { brands, customers, fabric: fabric[0] || '', colour: colour[0] || '', component } };
  const send = async (path, body) => {
    setBusy(true); setError('');
    const r = await request(path, body);
    setBusy(false);
    if (!r.ok) { setError(r.error); if (r.status === 409) load(); return null; }
    if (r.policies) setData({ ...r, canEdit: data.canEdit });
    return r;
  };
  const use = async () => {
    const made = await send(PATH, { op: 'propose', rev: data.rev, policy });
    if (!made) return;
    const r = await send(PATH, { op: 'approve', id: made.rule.id, rev: made.rev });
    if (r) { toast('Policy in use', 'ok'); setForm(EMPTY); setPreview(null); }
  };
  const approve = async row => { const r = await send(PATH, { op: 'approve', id: row.id, rev: data.rev }); if (r) toast('Policy in use', 'ok'); };
  const archive = async row => {
    if (!await confirm({ title: 'Stop using this policy?', text: 'The plan is made again without it. It stays in the list as archived.', yes: 'Archive', danger: true })) return;
    const r = await send(PATH, { op: 'archive', id: row.id, rev: data.rev, reason: 'Archived from the policy list' });
    if (r) toast('Policy archived', 'ok');
  };
  return <div className="club-policies">
    <div className="card pad mb12"><b>How orders are clubbed</b><ul className="small club-basics">
      <li>Orders of the same customer and brand share a lot when fabric, colour, width, process, recipe and shade agree.</li>
      <li>ADIDAS Upper orders may also share a lot across customers.</li>
      <li>Backers of the same fabric and colour share a lot for every order.</li>
      <li>Swatch lots and Jobwork are always separate.</li></ul>
      <p className="small">Add a policy only for something different. A policy that separates orders comes before one that allows them.</p></div>
    {data.canEdit && <section className="card pad mb12" aria-label="New clubbing policy"><b>New policy</b>
      <div className="club-form mt8">
        <label className="field">Decision<select className="input" value={action} onChange={e => edit({ action: e.target.value })}>{Object.entries(ACTIONS).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></label>
        <label className="field">Part<select className="input" value={component} onChange={e => edit({ component: e.target.value })}>{!allow && <option value="">Upper and Backer</option>}<option value="UPPER">Upper</option><option value="BACKER">Backer</option></select></label>
        <div className="field">Brands<Names label="Brands" options={lists.brand} values={brands} onChange={v => edit({ brands: v })} /></div>
        <div className="field">Customers{allow ? ' (two or more)' : ' (none = all)'}<Names label="Customers" options={lists.customer} values={customers} onChange={v => edit({ customers: v })} /></div>
        <div className="field">Fabric{allow ? '' : ' (none = all)'}<Names single label="Fabric" options={(lists.fabric || []).filter(x => !x.startsWith('BACKER '))} values={fabric} onChange={v => edit({ fabric: v })} /></div>
        <div className="field">Colour{allow ? '' : ' (none = all)'}<Names single label="Colour" options={lists.colour} values={colour} onChange={v => edit({ colour: v })} /></div>
        <label className="field club-wide">Reason<input className="input" maxLength={500} value={reason} placeholder="Who approved it and why" onChange={e => edit({ reason: e.target.value })} /></label>
      </div>
      <details className="small mt12"><summary>Fill from a closed Job Card</summary><div className="row wrap gap12 mt8">
        <input className="input" aria-label="Closed Job Card" placeholder="Job Card number" value={card} onChange={e => { setCard(e.target.value); setLots(null); }} />
        <button type="button" className="btn outline sm" disabled={busy || !card.trim()} onClick={async () => { const r = await send('/api/nath/club-evidence?card=' + encodeURIComponent(card.trim())); if (r) setLots(r.observations); }}>Find</button>
        {lots?.length === 0 && <span role="status">No clubbed lot was found for this Job Card.</span>}</div>
        {lots?.map(x => <div key={x.lot} className="row wrap gap12 mt8"><span>{[x.lot, x.fabric, x.colour, x.brands.join(', '), x.customers.join(', ')].join(' · ')}</span><button type="button" className="btn outline sm" onClick={() => edit({ brands: x.brands, customers: x.customers, component: x.component, fabric: [x.fabric], colour: [x.colour] })}>Use</button></div>)}</details>
      <div className="row wrap gap12 mt12"><button type="button" className={'btn ' + (preview ? 'outline' : 'primary')} disabled={busy || !ready} onClick={async () => setPreview(await send(PATH + '/preview', { op: 'propose', rev: data.rev, policy }))}>{busy ? 'Working…' : 'Preview the effect'}</button>
        {preview && <button type="button" className="btn primary" disabled={busy} onClick={use}>Use this policy</button>}
        {preview && <span className="small" role="status">Lots {preview.before.lots} → {preview.after.lots}. {preview.lines.changed ? `${preview.lines.changed} order lines change.` : 'No order line changes today.'}</span>}</div>
    </section>}
    {error && <p role="alert" className="rule-block">{error}</p>}
    <div className="card tablewrap"><table className="t"><thead><tr><th>Decision</th><th>Brands</th><th>Customers</th><th>Fabric and colour</th><th>Reason</th><th>Status</th>{data.canEdit && <th><span className="sr-only">Actions</span></th>}</tr></thead><tbody>
      <tr><td>{ACTIONS.allow}</td><td>ADIDAS</td><td>All</td><td>Upper, every fabric and colour</td><td className="wrap">Factory rule</td><td><span className="badge good">In use</span></td>{data.canEdit && <td />}</tr>
      {rows.map(row => <tr key={row.id} className={row.status === 'archived' ? 'row-off' : ''}><td>{ACTIONS[row.action]}</td><td>{row.scope.brands.join(', ')}</td><td className="wrap">{row.scope.customers?.join(', ') || 'All'}</td>
        <td className="wrap">{[row.scope.component, row.scope.fabric, row.scope.colour].filter(Boolean).join(', ') || 'All'}{Object.entries(TECHNICAL).map(([k, t]) => row.scope[k] && <div key={k} className="small muted">{t}: {row.scope[k]}</div>)}</td>
        <td className="wrap">{row.reason}<div className="small muted">{row.by}</div></td><td><span className={'badge ' + (row.status === 'approved' ? 'good' : '')}>{STATUS[row.status]}</span></td>
        {data.canEdit && <td className="nowrap">{row.status === 'candidate' && <button type="button" className="btn outline sm" disabled={busy} onClick={() => approve(row)}>Use</button>} {row.status !== 'archived' && <button type="button" className="btn ghost sm" disabled={busy} onClick={() => archive(row)}>Archive</button>}</td>}</tr>)}
    </tbody></table></div>
  </div>;
}
