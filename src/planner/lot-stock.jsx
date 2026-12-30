import { useState } from 'react';
import { ContextLink as Link } from '../components/ui/workspace-navigation.jsx';
import ApprovalDrawer from './approval-drawer.jsx';
import { fabricIssues, StockActions, stockLink, transferLots } from './fabric-issues.jsx';
import MapFabric from './map-fabric.jsx';

const kg = value => new Intl.NumberFormat('en-IN', { maximumFractionDigits: 1 }).format(value || 0) + ' KG';
// A lot of the Lots list in the form the stock decisions use on the Issue Plan.
export const listLot = lot => ({ ...lot, greigeStatus: lot.stock?.status, greigeRequiredKg: lot.stock?.needKg, greigeShortageKg: lot.stock?.shortKg, greigeAvailableKg: lot.stock?.freeKg, u3AvailableKg: lot.stock?.u3Kg,
  greigeFabric: lot.stock?.fabric, canArrange: lot.stock?.canArrange, mappingRequired: lot.stock?.state === 'unlisted', mappingConflict: lot.stock?.conflict, shortApproval: lot.stock?.approval, issueReason: lot.stock?.reason });

// The forms behind the stock buttons, and what they saved. Every screen that shows a lot uses this one.
export function useStockForms({ request, reviewToken, confirm, notify, reload, toast, Drawer }) {
  const [approving, setApproving] = useState(null), [mapping, setMapping] = useState(null), [busy, setBusy] = useState(false);
  const done = async (problem, text) => {
    setApproving(null); setMapping(null); setBusy(true);
    toast(problem || text, problem ? 'err' : 'ok');
    await reload(); notify(); setBusy(false);
  };
  return { busy, onMap: setMapping, onApprove: lots => setApproving({ lots }), onTransfer: group => setApproving({ lots: transferLots(group), transfer: { u3Kg: group.u3Kg, total: group.lots.length } }),
    forms: <>{approving?.lots.length > 0 && <ApprovalDrawer {...approving} Drawer={Drawer} request={request} reviewToken={reviewToken} confirm={confirm} onClose={() => setApproving(null)} onDone={done}/>}
      {mapping && <MapFabric lot={mapping} onClose={() => setMapping(null)} onSaved={name => done('', name + ' is mapped. The plan uses its U\u20112 stock now.')}/>}</> };
}

// Stock state and decisions inside the lot details of Machine Plan, Calendar and Lots.
export default function LotStock({ lotRef, useRead, canEdit, ...tools }) {
  const { data, error, reload } = useRead('/api/plan/lots?' + new URLSearchParams({ view: 'list', q: lotRef, limit: 20, offset: 0 }));
  const found = data?.rows.find(lot => lot.ref === lotRef), lot = found && listLot(found);
  const forms = useStockForms({ ...tools, reload, reviewToken: data?.reviewToken });
  if (error && !data) return <p role="alert" className="small">{error} <button type="button" className="textlink" onClick={reload}>Try again</button></p>;
  if (!data) return <p role="status" className="small muted">Checking stock…</p>;
  if (!lot?.stock) return null;
  const group = lot.shortApproval ? null : fabricIssues([lot])[0], facts = [lot.greigeRequiredKg > 0 && kg(lot.greigeRequiredKg) + ' needed', lot.greigeShortageKg > 0 && kg(lot.greigeShortageKg) + ' short', lot.u3AvailableKg > 0 && kg(lot.u3AvailableKg) + ' free in U\u20113'].filter(Boolean);
  const waiting = lot.stock.state !== 'ready' && lot.stock.state !== 'approved';
  return <section className="lot-stock" aria-label="Stock"><div className="row wrap gap8"><span className={'badge ' + (waiting ? 'warn' : 'good')}>{lot.mappingRequired ? 'Not in the U\u20112 report' : lot.stock.status || 'Ready'}</span>
    <span className="small">{facts.join(' · ')}</span>{forms.busy && <span role="status" className="small muted">Checking stock…</span>}</div>
    {waiting && lot.issueReason && <p className="small muted">{lot.issueReason}</p>}
    {waiting && group && group.kind !== 'other' && <div className="row wrap gap8"><StockActions group={group} canEdit={canEdit && !data.stale && !!data.reviewToken} {...forms}/>
      {group.kind === 'short' && <Link className="btn ghost small" to={stockLink(group.fabric)}>Stock position</Link>}</div>}
    {forms.forms}</section>;
}
