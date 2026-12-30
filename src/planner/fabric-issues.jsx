import { useEntryState } from '../hooks/use-entry-state.js';
import { Fragment, useState } from 'react';
import { ContextLink as Link } from '../components/ui/workspace-navigation.jsx';
import { approvalKind } from './approval-drawer.jsx';
import { plannerHref } from './navigation.js';

const formatKg = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 1 });
const kg = value => formatKg.format(value || 0);
export const fabricName = lot => lot.greigeFabric || lot.fabric;
export const weightHref = fabric => plannerHref('settings') + '?' + new URLSearchParams({ weight: fabric });
export const stockLink = fabric => '/stock/greige?' + new URLSearchParams({ panel: 'commitments', q: fabric.replace(/^BACKER /, '') });

// One row per decision: the lots of one fabric that wait for the same thing. Everything else is grouped by its reason.
export function fabricIssues(lots) {
  const groups = new Map();
  for (const lot of lots) {
    const kind = lot.mappingConflict ? 'conflict' : approvalKind(lot) || (/verified weight/.test(lot.issueReason || '') ? 'weight' : 'other');
    const key = kind === 'other' ? 'other|' + (lot.issueReason || lot.greigeStatus) + '|' + fabricName(lot) : [kind, fabricName(lot), lot.fabricId || ''].join('|');
    const group = groups.get(key) || groups.set(key, { key, kind, fabric: fabricName(lot), fabricId: lot.fabricId || '', reason: lot.issueReason || '', lots: [], colours: new Set(), needKg: 0, u2Kg: 0, u3Kg: 0 }).get(key);
    group.lots.push(lot); group.colours.add(lot.colour);
    group.needKg += lot.greigeRequiredKg || lot.kg || 0;
    // Free stock belongs to the fabric, not to each lot: it is shown once.
    group.u2Kg = Math.max(group.u2Kg, lot.greigeAvailableKg || 0); group.u3Kg = Math.max(group.u3Kg, lot.u3AvailableKg || 0);
  }
  return [...groups.values()].sort((a, b) => b.needKg - a.needKg);
}
// The lots that U-3 stock can cover completely, in plan order. No lot is split.
export function transferLots(group) {
  let left = group.u3Kg;
  return group.lots.filter(lot => { const need = lot.greigeRequiredKg || 0; if (need > left + 1e-6) return false; left -= need; return true; });
}
const WHY = { material: 'Not in the U\u20112 report', short: 'Stock short', conflict: 'Two U\u20112 fabrics match', weight: 'U\u20112 stock in metres' };

export function StockActions({ group, canEdit, busy, onMap, onApprove, onTransfer, one = false, small = true }) {
  if (!canEdit) return null;
  const button = (label, onClick, main) => <button type="button" className={'btn ' + (main ? 'primary' : 'outline') + (small ? ' small' : '')} disabled={busy} aria-haspopup="dialog" onClick={onClick}>{label}</button>;
  if (group.kind === 'conflict') return button('Correct mapping', () => onMap(group.lots[0]));
  if (group.kind === 'material') return <>{button('Map fabric', () => onMap(group.lots[0]))}{!one && button('Confirm material', () => onApprove(group.lots))}</>;
  if (group.kind === 'weight') return <Link className={'btn outline' + (small ? ' small' : '')} to={weightHref(group.fabric)}>Enter verified weight</Link>;
  const covered = group.kind === 'short' && transferLots(group).length > 0;
  if (group.kind === 'short') return <>{covered && button('Arrange U\u20113 transfer', () => onTransfer(group))}{!(one && covered) && button('Approve short stock', () => onApprove(group.lots))}</>;
  return null;
}

export default function FabricIssues({ lots, openLot, canEdit, busy, onMap, onApprove, onTransfer }) {
  const [open, setOpen] = useEntryState('issue:fabric', '');
  const groups = fabricIssues(lots);
  return <div className="tablewrap max issue-table fabric-issues"><table className="t">
    <thead><tr><th scope="col">Fabric</th><th scope="col">Why it waits</th><th scope="col" className="n">Lots</th><th scope="col" className="n">Needed KG</th>
      <th scope="col" className="n">U&#8209;2 free KG</th><th scope="col" className="n">U&#8209;3 free KG</th><th scope="col"><span className="sr-only">Action</span></th></tr></thead>
    <tbody>{groups.map(group => <Fragment key={group.key}><tr>
      <td className="issue-fabric"><strong>{group.fabric}</strong><small>{[group.fabricId, [...group.colours].slice(0, 3).join(', ') + (group.colours.size > 3 ? ' +' + (group.colours.size - 3) : '')].filter(Boolean).join(' · ')}</small></td>
      <td className="issue-state">{WHY[group.kind] ? <span className="badge warn">{WHY[group.kind]}</span> : group.reason}</td>
      <td className="n" data-label="Lots"><button type="button" className="textlink" aria-expanded={open === group.key} onClick={() => setOpen(open === group.key ? '' : group.key)}>{group.lots.length} {group.lots.length === 1 ? 'lot' : 'lots'}</button></td>
      <td className="n" data-label="Needed KG">{kg(group.needKg)}</td>
      <td className="n" data-label="U-2 free KG">{group.kind === 'short' ? <Link to={stockLink(group.fabric)}>{kg(group.u2Kg)}</Link> : '—'}</td>
      <td className="n" data-label="U-3 free KG">{group.u3Kg > 0 ? kg(group.u3Kg) : '—'}</td>
      <td className="issue-act"><div className="issue-acts"><StockActions {...{ group, canEdit, busy, onMap, onApprove, onTransfer }}/>
        {group.kind === 'other' && <button type="button" className="btn outline small" aria-haspopup="dialog" onClick={() => openLot(group.lots[0])}>Open lot</button>}</div></td>
    </tr>
      {open === group.key && <tr className="issue-sub"><td colSpan={7}><ul>{group.lots.map(lot => <li key={lot.k ?? lot.ref}>
        <button type="button" className="textlink" aria-haspopup="dialog" onClick={() => openLot(lot)}>{lot.ref}</button> <span>{lot.colour}</span> <span>{lot.cust}</span> <span className="n">{kg(lot.kg)} KG</span></li>)}</ul></td></tr>}
    </Fragment>)}</tbody></table></div>;
}
