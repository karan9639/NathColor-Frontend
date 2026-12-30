import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { toIsoDate } from './erp-date.js';
import { isCalendarDate, plantTimeZone } from './plant-date.js';
export { todayISO, nowLocalDateTime } from './plant-date.js';
export function cn(...inputs) {
    return twMerge(clsx(inputs));
}
export function toNumber(value) {
    if (typeof value === 'number')
        return Number.isFinite(value) ? value : 0;
    if (typeof value === 'string') {
        const n = Number(value.replace(/,/g, '').trim());
        return Number.isFinite(n) ? n : 0;
    }
    return 0;
}
const numberFormats = new Map();
export function formatNumber(value, digits = 2) {
    if (value == null || (typeof value === 'string' && !value.trim()) || !isNumericLike(value)) return '—';
    let format = numberFormats.get(digits);
    if (!format) {
        format = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: digits });
        if (Number.isInteger(digits)) numberFormats.set(digits, format);
    }
    return format.format(toNumber(value));
}
export function isNumericLike(value) {
    if (typeof value === 'number')
        return Number.isFinite(value);
    if (typeof value === 'string' && value.trim() !== '') {
        return /^-?[\d,]*\.?\d+$/.test(value.trim());
    }
    return false;
}
export function formatCell(value) {
    if (value === null || value === undefined)
        return '—';
    if (typeof value === 'boolean')
        return value ? 'Yes' : 'No';
    if (typeof value === 'object')
        return JSON.stringify(value);
    const text = String(value);
    return text.trim() === '' ? '—' : text;
}
/** Read flat or dotted (nested) fields from actual backend API records. */
export function rowField(row, key) {
    if (!row || typeof row !== 'object') return undefined;
    if (Object.prototype.hasOwnProperty.call(row, key)) return row[key];
    return String(key).split('.').reduce((value, part) => value?.[part], row);
}
export function humanizeKey(key) {
    return key
        .replace(/_/g, ' ')
        .replace(/([a-z])([A-Z])/g, '$1 $2')
        .replace(/\s+/g, ' ')
        .trim()
        .toLowerCase()
        .replace(/\b(?:erp|po|gsm|kgs?|mtrs?|uom|id|ids|sku|hsn|eva|pgsc)\b/g, word => word.toUpperCase())
        .replace(/^[a-z]/, letter => letter.toUpperCase());
}
export function parseLooseDate(value) {
    if (!value)
        return null;
    const text = String(value).trim();
    if (value instanceof Date) return Number.isFinite(value.getTime()) ? value : null;
    if (/^\d+(?:\.\d+)?$/.test(text)) {
        const serial = Number(text);
        return serial > 20000 && serial < 80000
            ? new Date(Math.round((serial - 25569) * 86400000) - 330 * 60000) : null;
    }
    const dmy = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2}|\d{4})(?:[ T]([0-2]?\d):([0-5]\d)(?::([0-5]\d))?)?$/.exec(text);
    let stamp = /^\d{1,2}[-/. ][A-Za-z]{3}[-/. ](?:\d{2}|\d{4})$/.test(text) ? toIsoDate(text) : text;
    if (dmy) {
        const [, day, month, year, hour = '00', min = '00', sec = '00'] = dmy;
        stamp = `${year.length === 2 ? '20' + year : year}-${month.padStart(2,'0')}-${day.padStart(2,'0')}T${hour.padStart(2,'0')}:${min}:${sec}`;
    }
    if (!stamp) return null;
    if (/^\d{4}-\d\d-\d\d/.test(stamp)) {
        if (!isCalendarDate(stamp.slice(0,10)) || /^[ T](?:2[4-9]|[3-9]\d):/.test(stamp.slice(10))) return null;
        if (stamp.length === 10) stamp += 'T00:00';
        if (/^\d{4}-\d\d-\d\d[ T]\d\d:\d\d(?::\d\d(?:\.\d+)?)?$/.test(stamp))
            stamp = stamp.replace(' ','T') + '+05:30';
    }
    const date = new Date(stamp);
    return Number.isNaN(date.getTime()) ? null : date;
}
const dateParts = { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: plantTimeZone };
const dayFormat = new Intl.DateTimeFormat('en-GB', dateParts);
const timeFormat = new Intl.DateTimeFormat('en-GB', { ...dateParts, hour: '2-digit', minute: '2-digit' });
export function formatDate(value, withTime = false) {
    const date = parseLooseDate(value);
    if (!date)
        return formatCell(value);
    return (withTime ? timeFormat : dayFormat).format(date);
}
export function pickString(row, ...keys) {
    if (!row)
        return '';
    for (const key of keys) {
        const v = row[key];
        if (v !== undefined && v !== null && String(v).trim() !== '')
            return String(v);
    }
    return '';
}
export function asRows(data) {
    if (Array.isArray(data))
        return data.filter((r) => !!r && typeof r === 'object');
    if (data && typeof data === 'object') {
        const obj = data;
        for (const key of ['data', 'results', 'rows', 'items', 'records']) {
            if (Array.isArray(obj[key]))
                return asRows(obj[key]);
        }
    }
    return [];
}
export function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}
