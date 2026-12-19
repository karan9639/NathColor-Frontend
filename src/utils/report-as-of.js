const months = ['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'];
function printedDate(value) {
  const text = String(value ?? '').trim();
  let y, m, d;
  let match = /^(\d{4})-(\d\d)-(\d\d)\b/.exec(text);
  if (match) [, y, m, d] = match;
  else if ((match = /^(\d{1,2})[.\/-](\d{1,2}|[A-Za-z]{3})[.\/-](\d{4})\b/.exec(text))) {
    [, d, m, y] = match;
    if (/^[a-z]/i.test(m)) m = months.indexOf(m.toLowerCase()) + 1;
  } else if ((match = /^(?:(?:Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day\s+)?([A-Za-z]+)\s+(\d{1,2}),?\s+(\d{4})\b/i.exec(text))) {
    [, m, d, y] = match;
    m = months.indexOf(m.slice(0,3).toLowerCase()) + 1;
  } else return '';
  const iso = [y, String(m).padStart(2,'0'), String(d).padStart(2,'0')].join('-');
  const date = new Date(iso + 'T00:00:00Z');
  return Number.isFinite(date.valueOf()) && date.toISOString().startsWith(iso + 'T') ? iso : '';
}

// "03:35 PM" / "4:5 PM" / "16:05" printed after the date -> "15:35" / "16:05" / "16:05".
function printedTime(value) {
  const match = /\b(\d{1,2}):(\d{1,2})(?::\d{1,2})?\s*(AM|PM)?\s*$/i.exec(String(value ?? '').trim());
  if (!match) return '';
  const half = match[3]?.toUpperCase(), minute = Number(match[2]);
  let hour = Number(match[1]);
  if (minute > 59 || hour > (half ? 12 : 23) || half && hour < 1) return '';
  if (half) hour = hour % 12 + (half === 'PM' ? 12 : 0);
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

// Consume only the report heading. A transaction date, monthly SUMMARY calendar
// or file modification timestamp cannot establish when balances were measured.
export const printedReportAsOf = preamble => printedReportStamp(preamble).reportAsOf;

export function printedOpeningFromDate(preamble) {
  const cells = preamble.flat().map(value=>String(value??'').trim()).filter(Boolean);
  for (const [i,cell] of cells.entries()) {
    const label = /^(?:job\s*card\s*date\s*)?from(?:\s+date)?\s*:\s*(.*)$/i.exec(cell);
    const date = label && printedDate(label[1] || cells[i+1]);
    if(date) return date;
  }
  return '';
}

// The time orders two reports of one day. It is dropped when the balances are of an earlier day than the print.
export function printedReportStamp(preamble) {
  const cells = preamble.flat().filter(v => v !== null && v !== undefined && String(v).trim());
  const dates = new Set(), ends = new Set(), times = new Set();
  for (const [i, cell] of cells.entries()) {
    const text = String(cell).trim();
    const label = /^(?:run date|report date|report as of|report as on|as of|as on|stock as of|stock as on|date)\s*:\s*(.*)$/i.exec(text);
    const stamp = label && (label[1] || cells[i + 1]), date = label && printedDate(stamp);
    if (date) { dates.add(date); times.add(printedTime(stamp)); }
    const ledger = /^STOCK (?:LEDGER|DETAIL REPORT)\s*[-:]?\s*FROM\s+\S+\s+TO\s+(\S+)/i.exec(text);
    if (ledger && printedDate(ledger[1])) ends.add(printedDate(ledger[1]));
  }
  if (dates.size !== 1 || ends.size > 1) return { reportAsOf: '', reportTime: '' };
  const [generated] = dates, [periodEnd] = ends;
  if (periodEnd && periodEnd < generated) return { reportAsOf: periodEnd, reportTime: '' };
  return { reportAsOf: generated, reportTime: times.size === 1 ? [...times][0] : '' };
}
