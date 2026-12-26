import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { errorMessage, http } from '@/services/http/client';

const EMPTY = { scope: 'customer', label: '', category: 'domestic', evidence: '' };
const MARKETS = { domestic: 'Domestic', brand: 'Brand', unclassified: 'Unclassified' };

// Domestic or brand comes from the ERP brand. An entry here is only for a customer or order the ERP brand describes wrongly.
function Corrections() {
  const cache = useQueryClient();
  const [form, setForm] = useState(EMPTY), [page, setPage] = useState(1);
  const records = useQuery({ queryKey: ['order-classifications', page], queryFn: async ({ signal }) =>
    (await http.get('/workspaces/order-classification', { signal, params: { page, limit: 30 } })).data.data });
  const save = useMutation({ mutationFn: () => http.put('/workspaces/order-classification', form),
    onSuccess: () => { setForm(EMPTY); return Promise.all(['order-classifications', 'unified-orders'].map(key => cache.invalidateQueries({ queryKey: [key] }))); } });
  const set = key => event => { save.reset(); setForm(old => ({ ...old, [key]: event.target.value })); };
  const rows = records.data?.rows || [], pages = records.data?.pagination?.totalPages || 1;
  return <div className="col gap12">
    <p className="small">The ERP brand decides this: DOMESTIC is domestic, every other brand is a brand order. Correct a customer or an order only when the ERP brand is wrong. An order comes before its customer.</p>
    <form className="club-form" onSubmit={event => { event.preventDefault(); if (!save.isPending) save.mutate(); }}>
      <label className="field">Correct<select className="input" value={form.scope} onChange={set('scope')}><option value="customer">A customer</option><option value="order">One order</option></select></label>
      <label className="field">{form.scope === 'order' ? 'Order ID' : 'Customer name in the ERP'}<input className="input" required maxLength={200} value={form.label} onChange={set('label')} /></label>
      <label className="field">Market<select className="input" value={form.category} onChange={set('category')}>{Object.entries(MARKETS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
      <label className="field">Note<input className="input" maxLength={400} value={form.evidence} onChange={set('evidence')} /></label>
      <button type="submit" className="btn primary" disabled={save.isPending || !form.label.trim()}>{save.isPending ? 'Saving…' : 'Save correction'}</button>
    </form>
    {save.isSuccess && <p role="status" className="small">Correction saved.</p>}
    {(save.isError || records.isError) && <p role="alert" className="crit-text small">{errorMessage(save.error || records.error)}{records.isError && <> <button type="button" className="btn outline sm" onClick={() => records.refetch()}>Retry</button></>}</p>}
    {records.isPending ? <p role="status" className="small">Loading…</p> : rows.length > 0 ? <div className="tablewrap"><table className="t" aria-label="Market corrections">
      <thead><tr><th>Order or customer</th><th>Applies to</th><th>Market</th><th>Note</th><th><span className="sr-only">Edit</span></th></tr></thead>
      <tbody>{rows.map(row => <tr key={row._id || row.scope + row.label}><td>{row.label}</td><td>{row.scope === 'order' ? 'Order' : 'Customer'}</td><td>{MARKETS[row.category]}</td><td>{row.evidence}</td>
        <td><button type="button" className="btn outline sm" aria-label={'Edit ' + row.label} onClick={() => { save.reset(); setForm({ scope: row.scope, label: row.label, category: row.category, evidence: row.evidence || '' }); }}>Edit</button></td></tr>)}</tbody>
    </table></div> : !records.isError && <p className="small">No corrections.</p>}
    {pages > 1 && <div className="row gap8"><button type="button" className="btn outline sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button><span className="small">Page {page} of {pages}</span>
      <button type="button" className="btn outline sm" disabled={page >= pages} onClick={() => setPage(page + 1)}>Next</button></div>}
  </div>;
}

export function MarketCorrections() {
  const [open, setOpen] = useState(false);
  return <details className="card pad mt12" onToggle={event => setOpen(event.currentTarget.open)}>
    <summary>Domestic and brand market</summary>
    {open && <Corrections />}
  </details>;
}
