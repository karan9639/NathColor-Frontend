// A small menu under a button. It works on pages and inside the planner's shadow root.
import { useRef } from 'react';
import { Dropdown } from '@/components/ui/dropdown';

// items: [text, action] or [text, null, element]; false entries are left out
export function MoreMenu({ label = 'More', items, button = 'btn outline small' }) {
  const menu = useRef(null);
  return <Dropdown ref={menu} label={label + ' ▾'} className={button} panel="work-excel-menu more-menu">{items.filter(Boolean).map(([text, run, element]) => element ? <div key={text}>{element}</div>
    : <button key={text} type="button" className="work-excel-item" onClick={() => { menu.current.open = false; run(); }}>{text}</button>)}</Dropdown>;
}
