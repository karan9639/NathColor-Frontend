// The status labels of a lot (lotLabels on the server). One wording and one colour for every screen that shows a lot.
export const LOT_LABELS = {
  ready: ['Stock ready', 'good'], approved: ['Approved', 'info'], short: ['Stock short', 'bad'], unmapped: ['Unmapped', 'warn'], unlisted: ['Not in stock report', 'warn'], waiting: ['Waiting for material', 'warn'], held: ['Held', 'warn'],
  u3: ['U\u20113 arrangement', 'info'], dyeon: ['Fixed DYE ON', 'info'], first: ['FIRST', 'info'],
  fresh: ['Fresh Pendency', ''], carry: ['Carry-forward', ''], lot: ['Existing lot', ''], redye: ['Re-dye', ''], metres: ['Metres short', ''], jobwork: ['Jobwork', ''],
};
const TONE = { good: 'bg-success-soft text-success', bad: 'bg-danger/10 text-danger', warn: 'bg-amber-100 text-amber-900', info: 'bg-sky-100 text-sky-900', '': 'bg-muted text-muted-foreground' };

// `planner` = inside the planner page, which has its own styles; dialogs use the application's.
export default function LotTags({ labels, planner = false, hide = [] }) {
  const shown = (labels || []).filter(id => LOT_LABELS[id] && !hide.includes(id));
  if (!shown.length) return null;
  return <span className={planner ? 'row wrap gap4 lot-tags' : 'flex flex-wrap gap-1'}>{shown.map(id => { const [text, tone] = LOT_LABELS[id];
    return <span key={id} className={planner ? 'badge ' + (tone === 'bad' ? 'crit' : tone) : 'whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ' + TONE[tone]}>{text}</span>; })}</span>;
}
