import { isCalendarDate } from './plant-date.js';

const MONTHS = { JAN: '01', FEB: '02', MAR: '03', APR: '04', MAY: '05', JUN: '06', JUL: '07', AUG: '08', SEP: '09', OCT: '10', NOV: '11', DEC: '12' };
/** Convert ERP dates like 05-Mar-2026, 05/03/2026 or 05-03-26 into yyyy-mm-dd. Returns '' if unparseable. */
export function toIsoDate(value) {
    const text = String(value ?? '').trim();
    if (!text)
        return '';
    if (/^\d{4}-\d{2}-\d{2}/.test(text))
        return isCalendarDate(text.slice(0, 10)) ? text.slice(0, 10) : '';
    const m = text.match(/^(\d{1,2})[-/. ]([A-Za-z]{3}|\d{1,2})[-/. ](\d{2,4})/);
    if (!m)
        return '';
    const [, d, mon, y] = m;
    const month = /\d/.test(mon) ? mon.padStart(2, '0') : MONTHS[mon.toUpperCase()];
    if (!month)
        return '';
    const year = y.length === 2 ? `20${y}` : y;
    const iso = `${year}-${month}-${d.padStart(2, '0')}`;
    return isCalendarDate(iso) ? iso : '';
}
