import { useState } from 'react';
// The search stays in view; on a phone the other filters open with one button, so the list starts on the first screen.
export function FilterBox({ search, active = 0, tools, children }) {
  const [open, setOpen] = useState(false);
  return <div className="row wrap gap8 lots-filters">{search}
    <button type="button" className="btn outline filter-toggle" aria-expanded={open} onClick={() => setOpen(!open)}>Filters{active ? ` (${active})` : ''}</button>
    <div className={'filter-more' + (open ? ' on' : '')}>{children}</div>{tools}</div>;
}
