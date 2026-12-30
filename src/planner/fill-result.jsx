import { useEffect, useRef, useState } from 'react';

const formatKg = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 1 });
const lotsText = n => n + (n === 1 ? ' lot' : ' lots');
// What the fill changed, in one line. The server compares the plan before and after.
export function fillSummary(fill) {
  const more = fill.ready - fill.before.ready;
  if (!fill.newlyReady && !fill.lost.length) return `No change: ${lotsText(fill.ready)} ready. No other lot can be issued on this date.`;
  return [`${fill.ready} of ${fill.total} lots are ready${more ? ' (' + (more > 0 ? '+' : '') + more + ')' : ''}.`,
    fill.replacements > 0 && `${lotsText(fill.replacements)} moved forward from later work.`,
    fill.newlyReady > fill.replacements && `${lotsText(fill.newlyReady - fill.replacements)} of this date now ${fill.newlyReady - fill.replacements === 1 ? 'has' : 'have'} material.`,
    fill.lost.length > 0 && `${lotsText(fill.lost.length)} can no longer be issued.`].filter(Boolean).join(' ');
}

export function OpenSlots({ open }) {
  return <ul className="fill-open">{open.map(group => <li key={group.code}><strong>{group.slots} {group.slots === 1 ? 'slot' : 'slots'}</strong> on {group.machines.join(', ')}<span>{group.reason}</span></li>)}</ul>;
}
export default function FillResult({ fill, date, openLot, onClose }) {
  const [all, setAll] = useState(false), left = fill.open.reduce((sum, group) => sum + group.slots, 0), shown = all ? fill.lots : fill.lots.slice(0, 8);
  // The button stays in view while the list is scrolled, so the result comes to the planner.
  const box = useRef(null);
  useEffect(() => { box.current.scrollIntoView({ block: 'nearest' }); }, [fill]);
  return <section ref={box} className="card fill-result" aria-label="Result of filling slots">
    <div className="row gap12"><p role="status" className="grow"><strong>{fillSummary(fill)}</strong></p><button type="button" className="btn ghost small" onClick={onClose}>Close</button></div>
    <dl className="issue-facts">{[['Ready before', lotsText(fill.before.ready) + ' · ' + formatKg.format(fill.before.kg) + ' KG'], ['Ready now', lotsText(fill.ready) + ' · ' + formatKg.format(fill.kg) + ' KG'],
      ['Moved to a later date', lotsText(fill.postponed)], ['Slots without a ready lot', left]].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
    {shown.length > 0 && <ul className="fill-lots">{shown.map(lot => <li key={lot.ref}><button type="button" className="textlink" aria-haspopup="dialog" onClick={() => openLot(lot.ref)}>{lot.ref}</button> {lot.fabric} · {lot.colour} · {formatKg.format(lot.kg)} KG
      <span className="muted"> {lot.from === fill.day ? 'material now available' : lot.from > 0 ? 'was planned for ' + date(lot.from) : lot.from === 0 ? 'had no machine' : ''}</span></li>)}
      {fill.lots.length > shown.length && <li><button type="button" className="textlink" onClick={() => setAll(true)}>Show all {fill.lots.length}</button></li>}</ul>}
    {left > 0 && <><h3>Why slots stay open</h3><OpenSlots open={fill.open}/></>}
  </section>;
}
