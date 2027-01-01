// A dropdown under a button, the same on pages and inside the planner's shadow root. It is always fully visible (utils/floating.js).
import { forwardRef, useEffect, useImperativeHandle, useLayoutEffect, useRef } from 'react';
import { floatPanel } from '@/utils/floating';

// label: the button; className: its look; panel: the look of the panel. closeOnPick: a choice closes the dropdown.
export const Dropdown = forwardRef(function Dropdown({ label, className, panel, closeOnPick = false, children, ...summary }, ref) {
  const box = useRef(null), content = useRef(null);
  useImperativeHandle(ref, () => box.current);
  useEffect(() => {
    const menu = box.current;
    let stop = null;
    const show = () => { stop?.(); stop = menu.open ? floatPanel(menu.querySelector('summary'), content.current) : null; };
    // A click elsewhere, Escape, or a dialog that takes the focus closes it. The path of the event counts, because the shadow root hides its target.
    const away = event => { if (menu.open && !event.composedPath().includes(menu)) menu.open = false; };
    const escape = event => { if (menu.open && event.key === 'Escape') { menu.open = false; menu.querySelector('summary').focus(); } };
    menu.addEventListener('toggle', show);
    document.addEventListener('pointerdown', away); document.addEventListener('focusin', away); document.addEventListener('keydown', escape);
    return () => { stop?.(); menu.removeEventListener('toggle', show); document.removeEventListener('pointerdown', away); document.removeEventListener('focusin', away); document.removeEventListener('keydown', escape); };
  }, []);
  return <details className="dropdown" ref={box}><summary className={className} {...summary}>{label}</summary>
    <div ref={content} className={'floating ' + panel} onClick={closeOnPick ? event => { if (event.target.closest('a,button')) box.current.open = false; } : undefined}>{children}</div></details>;
});

// The list of a search box: useFloating(open, box, list) places it while it is open.
export function useFloating(open, anchor, panel) {
  useLayoutEffect(() => open && anchor.current && panel.current ? floatPanel(anchor.current, panel.current, { match: true, tallest: 260 }) : undefined, [open, anchor, panel]);
}
