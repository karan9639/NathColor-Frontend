import { useRef, useState } from 'react';

export const SHORT = new Set(['Stock Short', 'Partial Stock']);
const kgText = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 });
const serial = iso => iso ? Date.parse(iso) / 864e5 + 25569 : null;
// What a planner can do with a lot that has no stock behind it: '' = nothing here.
export const approvalKind = lot => !lot.canArrange || lot.shortApproval || lot.materialApproval ? '' : lot.mappingRequired ? (lot.mappingConflict ? '' : 'material') : SHORT.has(lot.greigeStatus) ? 'short' : '';
const nameOf = lot => lot.greigeFabric || lot.fabric;

// Approve lots without stock. One form for one lot, for many lots, and for a fabric that is always available.
export default function ApprovalDrawer({ lots, transfer, Drawer, request, reviewToken, confirm, onClose, onDone }) {
  const unlisted = lots.filter(lot => approvalKind(lot) === 'material'), short = lots.filter(lot => approvalKind(lot) === 'short');
  const fabrics = [...new Map(unlisted.map(lot => [nameOf(lot) + '|' + (lot.fabricId || ''), lot])).values()];
  const canPolicy = !short.length && fabrics.length === 1, one = lots.length === 1 ? lots[0] : null;
  const [scope, setScope] = useState('lots');
  const preset = transfer ? 'U\u20113 transfer arranged' : '';
  const [form, setForm] = useState({ note: preset, measured: '', maxKg: '', until: '' });
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState('');
  const sending = useRef(false);
  const set = (key, value) => setForm(old => ({ ...old, [key]: value }));
  const policy = canPolicy && scope === 'fabric', need = lots.reduce((sum, lot) => sum + (lot.greigeRequiredKg || 0), 0);
  const close = async () => {
    if (sending.current) return;
    if (Object.entries(form).some(([key, value]) => value && !(key === 'note' && value === preset)) && confirm && !await confirm({ title: 'Discard this approval?', text: 'The details you entered are not saved.', yes: 'Discard', no: 'Keep editing' })) return;
    onClose();
  };
  async function save(event) {
    event.preventDefault();
    if (sending.current) return;
    sending.current = true; setBusy(true); setFailure('');
    try {
      const result = policy
        ? await request('/api/material-policies', { fabric: nameOf(fabrics[0]), fabricId: fabrics[0].fabricId || '', note: form.note.trim(), maxKg: form.maxKg || null, until: serial(form.until) })
        : await request('/api/issue/short-approval', { refs: lots.map(lot => lot.ref), approve: true, note: form.note.trim(), reviewToken, ...(one && form.measured ? { physicalKg: Number(form.measured) } : {}) });
      if (!result.ok) throw new Error(result.error || 'Please try again.');
      const skipped = (result.skipped || []).map(row => row.ref + ': ' + row.reason).join(' ');
      const n = result.n || lots.length, what = n + (n === 1 ? ' lot' : ' lots');
      onDone(result.planError || skipped || '', policy ? nameOf(fabrics[0]) + ' is approved as always available.' : transfer ? 'U\u20113 transfer noted for ' + what + '.' : short.length && unlisted.length ? what + ' approved.' : short.length ? 'Short stock approved for ' + what + '.' : 'Material confirmed for ' + what + '.');
    } catch (error) { setFailure(error.message); }
    finally { sending.current = false; setBusy(false); }
  }
  const title = policy ? 'Always available fabric' : (transfer ? 'Arrange U\u20113 transfer for ' : short.length ? 'Approve short stock for ' : 'Confirm material for ') + (one ? 'lot ' + one.ref : lots.length + ' lots');
  return <Drawer title={title} onClose={close} footer={<>
    <button type="button" className="btn outline" disabled={busy} onClick={close}>Cancel</button>
    <button type="submit" form="approval-form" className="btn primary" disabled={busy}>{busy ? 'Saving…' : policy ? 'Save fabric' : transfer ? 'Save transfer' : short.length ? 'Approve short stock' : 'Confirm material'}</button></>}>
    <form id="approval-form" className="col gap12 approval-form" onSubmit={save}>
      <ul className="approval-lots">{lots.slice(0, 6).map(lot => <li key={lot.ref}><strong>{lot.ref}</strong> {nameOf(lot)}
        <span>{kgText.format(lot.greigeRequiredKg || 0)} KG{lot.greigeShortageKg > 0 && approvalKind(lot) === 'short' ? ' · short ' + kgText.format(lot.greigeShortageKg) : ''}</span></li>)}
        {lots.length > 6 && <li>and {lots.length - 6} more lots</li>}</ul>
      {lots.length > 1 && <p><strong>{kgText.format(need)} KG</strong> needed in total</p>}
      {transfer && <p>U&#8209;3 has <strong>{kgText.format(transfer.u3Kg)} KG</strong> free.{transfer.total > lots.length && ' It covers ' + lots.length + ' of ' + transfer.total + ' lots completely; the others keep waiting.'}</p>}
      {canPolicy && <fieldset className="col gap8"><legend>Apply to</legend>
        <label className="row gap8"><input type="radio" name="scope" checked={scope === 'lots'} onChange={() => setScope('lots')}/>{one ? 'This lot only' : 'These ' + lots.length + ' lots only'}</label>
        <label className="row gap8"><input type="radio" name="scope" checked={scope === 'fabric'} onChange={() => setScope('fabric')}/>Every lot of {nameOf(fabrics[0])}, now and later</label></fieldset>}
      {!policy && one && <label className="col gap4">Measured KG (optional)
        <input className="input" type="number" min="0" step="0.0001" max={one.greigeRequiredKg} value={form.measured} onChange={event => set('measured', event.target.value)}/>
        {short.length > 0 && form.measured && <small>Still needed: {kgText.format(Math.max(0, one.greigeRequiredKg - Number(form.measured)))} KG</small>}</label>}
      {policy && <div className="approval-pair">
        <label className="col gap4">Approved KG (optional)<input className="input" type="number" min="0.1" step="0.1" value={form.maxKg} onChange={event => set('maxKg', event.target.value)}/></label>
        <label className="col gap4">Valid until (optional)<input className="input" type="date" value={form.until} onChange={event => set('until', event.target.value)}/></label></div>}
      <label className="col gap4">{policy ? 'Reason' : 'Note (optional)'}
        <input className="input" maxLength={300} required={policy} value={form.note} onChange={event => set('note', event.target.value)}/></label>
      <p className="small muted">{transfer ? 'The lots can be issued now. Enter the transfer in the ERP: this does not move stock. ' : short.length ? 'These lots reserve no U-2 stock. ' : 'Nothing is taken from U-2 stock. '}Store confirms the fabric in Lot Making before dyeing starts.</p>
      {failure && <p role="alert" className="clean-alert">{failure}</p>}
    </form>
  </Drawer>;
}

// Fabrics the planner approved as always available, with what was issued under each approval.
export function FabricApprovals({ Drawer, useRead, request, canEdit, date, confirm, onClose, onDone }) {
  const { data, error, reload } = useRead('/api/material-policies');
  const [busy, setBusy] = useState(''), [failure, setFailure] = useState('');
  async function end(policy) {
    if (busy || !await confirm({ title: 'End this approval?', text: policy.fabric + ' will need a confirmation for each new lot. Issued lots are not changed.', yes: 'End approval' })) return;
    setBusy(policy.id); setFailure('');
    const result = await request('/api/material-policies', { end: true, id: policy.id });
    setBusy('');
    if (!result.ok) setFailure(result.error || 'Please try again.');
    else { await reload(); onDone(result.planError || '', policy.fabric + ' is no longer approved.'); }
  }
  const rows = data?.policies || [], active = rows.filter(row => row.active), ended = rows.filter(row => !row.active);
  const row = policy => <li key={policy.id} className="row wrap gap8"><div className="grow"><strong>{policy.fabric}</strong>
    <div className="small muted">{[policy.maxKg ? kgText.format(policy.issuedKg) + ' of ' + kgText.format(policy.maxKg) + ' KG issued' : kgText.format(policy.issuedKg) + ' KG issued', policy.until && 'until ' + date(policy.until),
      policy.note, policy.by + ', ' + date(policy.at), policy.endedAt && 'ended by ' + policy.endedBy + ', ' + date(policy.endedAt)].filter(Boolean).join(' · ')}</div></div>
    {canEdit && policy.active && <button type="button" className="btn outline small" disabled={!!busy} onClick={() => end(policy)}>{busy === policy.id ? 'Ending…' : 'End'}</button>}</li>;
  return <Drawer title="Always available fabrics" sub="Not kept in the U-2 stock report" onClose={onClose}>
    {error && <p role="alert" className="clean-alert"><span>{error}</span><button type="button" className="btn small" onClick={reload}>Try again</button></p>}
    {failure && <p role="alert" className="clean-alert">{failure}</p>}
    {!data && !error && <p role="status">Loading…</p>}
    {data && !active.length && <p>No fabric is approved. Use “Confirm material” on a lot to add one.</p>}
    {active.length > 0 && <ul className="issue-fabric-list">{active.map(row)}</ul>}
    {ended.length > 0 && <details><summary>Ended ({ended.length})</summary><ul className="issue-fabric-list">{ended.map(row)}</ul></details>}
  </Drawer>;
}
