// ERP numeric cells are decimal measurements, not arbitrary JavaScript values.
// Accept western/Indian thousands groups and accounting negatives, but never blank,
// punctuation-only, hex, booleans or malformed grouping as a stock balance.
export function parseStockNumber(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : NaN;
  if (typeof value !== 'string') return NaN;
  let s = value.trim();
  if (/^\([^()]+\)$/.test(s)) s = '-' + s.slice(1,-1).trim();
  if (!/^[+-]?(?:(?:\d+|\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})+,\d{3})(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(s)) return NaN;
  const n = Number(s.replace(/,/g,''));
  return Number.isFinite(n) ? n : NaN;
}
