import { CLOSING_FILTERS } from '../constants/closing-status.js';

const options = CLOSING_FILTERS.filter(([key]) => key);
export function StatusFilter({choices=options, value='', counts, onChange, label='Closing status',unit='lots'}) {
  const selected = new Set(value.split(',').filter(Boolean));
  const keys = choices.map(([key]) => key);
  const change = key => {
    if (selected.has(key)) selected.delete(key);
    else selected.add(key);
    onChange(keys.filter(k => selected.has(k)).join(','));
  };
  const total = !selected.size ? counts?.all : keys.reduce((n,key)=>n+(selected.has(key) ? counts?.[key] || 0 : 0),0);
  return <div className="row wrap gap4 issue-reasons flex flex-wrap items-center gap-1 text-xs" role="group" aria-label={label}>
    <button type="button" className="btn small outline rounded-lg border border-border px-2 py-1.5" onClick={()=>onChange(keys.join(','))}>Select All</button>
    <button type="button" className="btn small ghost rounded-lg px-2 py-1.5 disabled:opacity-50" disabled={!selected.size} onClick={()=>onChange('')}>Clear Selection</button>
    {choices.map(([key,text])=><button type="button" key={key} className={'chip-btn plan-chip rounded-lg border border-border px-2 py-1.5 '+(selected.has(key)?'on bg-primary text-white':'bg-surface')} data-state={key} aria-pressed={selected.has(key)} onClick={()=>change(key)}>
      {text} {counts && <b>{counts[key] || 0}</b>}
    </button>)}
    {counts && <strong aria-live="polite">{total} {unit}</strong>}
  </div>;
}
