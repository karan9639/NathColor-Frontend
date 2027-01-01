// Keeps a dropdown fully visible. The panel is shown in the browser's top layer, so no card, table, scroll area or sticky bar can
// cut it off or cover it, also inside the planner's shadow root. It is then placed beside its button and follows it.
const EDGE = 8, GAP = 6;

// Where the panel goes. All numbers are pixels in the window. at: the button; size: the full height and the width of the panel.
export function placePanel(at, size, view) {
  const width = Math.min(size.width, view.width - 2 * EDGE), low = view.left + EDGE, high = view.left + view.width - EDGE - width;
  // A button on the left opens its panel to the right, a button on the right opens it to the left.
  const wanted = at.left + at.width / 2 < view.left + view.width / 2 ? at.left : at.left + at.width - width;
  const bottom = view.top + view.height - EDGE, below = bottom - (at.top + at.height + GAP), above = at.top - GAP - (view.top + EDGE);
  const down = size.height <= below || below >= above, room = Math.max(0, down ? below : above);
  const tight = room < Math.min(size.height, 120); // no useful room on either side, for example with a phone keyboard open
  const maxHeight = Math.floor(tight ? view.height - 2 * EDGE : room), height = Math.min(size.height, maxHeight);
  const top = down ? at.top + at.height + GAP : at.top - GAP - height;
  return { left: Math.round(Math.max(low, Math.min(wanted, high))), top: Math.round(Math.max(view.top + EDGE, Math.min(top, bottom - height))), width, maxHeight };
}

const windowView = () => { const v = window.visualViewport, page = document.documentElement; // the visible part: without a phone keyboard
  return v ? { left: v.offsetLeft, top: v.offsetTop, width: Math.min(v.width, page.clientWidth), height: v.height } : { left: 0, top: 0, width: page.clientWidth, height: window.innerHeight }; };

// Shows the panel beside its button until the returned function is called. match: as wide as the button; tallest: a list that scrolls.
export function floatPanel(anchor, panel, { match = false, tallest = Infinity } = {}) {
  const inLayer = typeof panel.showPopover === 'function', root = anchor.getRootNode();
  if (inLayer) { panel.setAttribute('popover', 'manual'); if (!panel.matches(':popover-open')) panel.showPopover(); }
  let frame = 0;
  const place = () => {
    frame = 0;
    if (!anchor.isConnected || !panel.isConnected) return;
    const at = anchor.getBoundingClientRect(), view = windowView();
    if (match) panel.style.width = Math.min(at.width, view.width - 2 * EDGE) + 'px';
    const next = placePanel(at, { width: panel.offsetWidth, height: Math.min(tallest, panel.scrollHeight + panel.offsetHeight - panel.clientHeight) }, view);
    Object.assign(panel.style, { left: next.left + 'px', top: next.top + 'px', maxHeight: Math.min(tallest, next.maxHeight) + 'px' });
    panel.classList.add('is-placed');
  };
  const later = event => { if (event?.target !== panel) frame ||= requestAnimationFrame(place); };
  const watch = new ResizeObserver(() => later());
  watch.observe(panel); watch.observe(anchor);
  // The planner scrolls inside its shadow root; those events do not reach the window.
  const places = [...new Set([window, root])];
  for (const target of places) target.addEventListener('scroll', later, { capture: true, passive: true });
  window.addEventListener('resize', later);
  window.visualViewport?.addEventListener('resize', later); window.visualViewport?.addEventListener('scroll', later);
  place();
  return () => {
    cancelAnimationFrame(frame); watch.disconnect();
    for (const target of places) target.removeEventListener('scroll', later, { capture: true });
    window.removeEventListener('resize', later);
    window.visualViewport?.removeEventListener('resize', later); window.visualViewport?.removeEventListener('scroll', later);
    panel.classList.remove('is-placed');
    if (inLayer && panel.isConnected && panel.matches(':popover-open')) panel.hidePopover();
  };
}
