// A small menu under a button. It works on pages and inside the planner's shadow root.
import { useEffect, useRef } from 'react';

// A click elsewhere or Escape closes the menu. The path of the event counts, because the shadow root hides its target.
export function useMenu() {
  const menu = useRef(null);
  useEffect(() => {
    const away = event => { if (menu.current?.open && (event.key ? event.key === 'Escape' : !event.composedPath().includes(menu.current))) { menu.current.open = false; if (event.key) menu.current.querySelector('summary')?.focus(); } };
    // A button on the left opens its menu to the right, so the menu is never cut off.
    const box = menu.current, side = () => { const at = box.getBoundingClientRect(); box.classList.toggle('to-right', at.left + at.width / 2 < innerWidth / 2); };
    box?.addEventListener('toggle', side);
    document.addEventListener('pointerdown', away); document.addEventListener('keydown', away);
    return () => { box?.removeEventListener('toggle', side); document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', away); };
  }, []);
  return menu;
}

// items: [text, action] or [text, null, element]; false entries are left out
export function MoreMenu({ label = 'More', items, button = 'btn outline small' }) {
  const menu = useMenu();
  return <details className="work-excel" ref={menu}><summary className={button}>{label} ▾</summary><div className="work-excel-menu more-menu">{items.filter(Boolean).map(([text, run, element]) => element ? <div key={text}>{element}</div>
    : <button key={text} type="button" className="work-excel-item" onClick={() => { menu.current.open = false; run(); }}>{text}</button>)}</div></details>;
}
