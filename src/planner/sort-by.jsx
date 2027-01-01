// The sort order of a list. It is kept in the address, and the Excel of the list follows it.
// dated: the orders by date that a list offers beside its usual one
export const OLDEST = ['oldest', 'Oldest first'], NEWEST = ['newest', 'Newest first'];
const NAMES = { date: 'Date', mc: 'Machine', batch: 'Batch', cust: 'Customer', fabric: 'Fabric', colour: 'Colour', lot: 'Manual Lot No.', order: 'Order ID', priority: 'Priority', stock: 'Stock readiness', kg: 'Planned KG', load: 'Machine load', dyed: 'Actual KG', dyedOn: 'Dyeing date', required: 'Delivery deadline', status: 'Status' };

export function SortBy({ value = '', keys, onChange, names = {}, first = 'Usual order', dated = [], className = 'input' }) {
  const down = value.startsWith('-'), key = value.replace(/^-/, '');
  return <span className="row gap4"><select className={className} aria-label="Sort by" value={key} onChange={event => onChange(event.target.value)}><option value="">{first}</option>{dated.map(([name, text]) => <option key={name} value={name}>{text}</option>)}{keys.map(name => <option key={name} value={name}>{'Sort: ' + (names[name] || NAMES[name])}</option>)}</select>
    {key && !dated.some(([name]) => name === key) && <button type="button" className="btn outline small" aria-label={down ? 'Descending. Change to ascending' : 'Ascending. Change to descending'} title={down ? 'Descending' : 'Ascending'} onClick={() => onChange((down ? '' : '-') + key)}>{down ? '↓' : '↑'}</button>}</span>;
}

// What a table cell shows, as a value to sort by: a date, a number or text.
function cellText(node) {
  if (node == null || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(cellText).join(' ');
  return cellText(node.props?.children) || node.props?.name || node.props?.label || '';
}
export function cellValue(node) {
  if (typeof node === 'number') return node;
  const text = cellText(node).trim(), day = /(\d{2})[/-](\d{2})[/-](\d{4})/.exec(text);
  if (day) return Number(day[3] + day[2] + day[1]);
  const number = /^[+-]?[\d,]*\.?\d+(?=$|\s|%)/.exec(text);
  return number ? Number(number[0].replace(/,/g, '')) : /^[–—-]?$/.test(text) ? null : text;
}
const words = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });
export function sortRows(rows, column, down) {
  if (!column) return rows;
  return rows.map((row, n) => ({ row, n, v: column.s ? column.s(row) : cellValue(column.r(row)) })).sort((a, b) => (a.v === null) - (b.v === null) || (a.v === null ? 0 : (down ? -1 : 1) * (typeof a.v === 'number' && typeof b.v === 'number' ? a.v - b.v : words.compare(a.v, b.v))) || a.n - b.n).map(x => x.row);
}
