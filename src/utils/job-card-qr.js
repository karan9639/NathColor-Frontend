// The production identities a scanned code can hold: a Job Card number, a lot ref of the planner or a Manual Lot No.
// Only text of these forms is ever sent to the API; the server decides which lots it belongs to.
const NUMBER = /^\d{1,20}$/;
const LOT_REF = /\d{4}-[A-Z]{1,4}-?\d{1,3}-B\d{1,3}(?:-R\d{0,2}(?![A-Z\d]))?/i; // the planner's own lot, e.g. 1812-J-1-B2; -R = its rejected part, dyed again
const MANUAL_LOT = /\b[A-Z]{0,4}\d{3,5}\s*[/\\]\s*(?:\d{1,6}(?:\s*\+\s*\d{1,3})*|[A-Z]{1,12})(?![\d/\\])(?:\s*\(\s*\d{1,3}\s*\))?/i; // e.g. 4409/5 (3), RP2026/0145
const whole = (pattern) => new RegExp('^(?:' + pattern.source + ')$', 'i');
const CARD_KEY = /^(?:job[\s_-]*card(?:[\s_-]*(?:no\.?|number|#))?|djc(?:[\s_-]*no\.?)?|jc(?:[\s_-]*no\.?)?|card(?:[\s_-]*no\.?)?)$/i;
const LOT_KEY = /^(?:ref|lot|lot[\s_-]*(?:ref|id|no\.?|number)|manual[\s_-]*lot(?:[\s_-]*(?:no\.?|number))?)$/i;
const TAGGED = /(?:job[\s_-]*card(?:[\s_-]*(?:no\.?|number|#))?|\bdjc|\bjc(?:[\s_-]*no\.?)?)\s*[:=#-]?\s*(\d{1,20})(?!\d|\s*[/\\])/i;

const clean = (value) => String(value ?? '').trim().replace(/\\/g, '/').replace(/\s*\/\s*/g, '/');
function identity(value) {
  const text = clean(value);
  if (NUMBER.test(text)) return text; // keeps leading zeros
  if (whole(LOT_REF).test(text)) return text.toUpperCase();
  return whole(MANUAL_LOT).test(text) ? text : '';
}

/** Every identity in the code, the most certain one first. */
export function qrIdentities(payload) {
  if (typeof payload !== 'string' && typeof payload !== 'number') return [];
  const raw = String(payload).trim(), found = [];
  const add = (value) => { const id = identity(value); if (id && !found.includes(id)) found.push(id); };
  if (!raw || raw.length > 2048) return [];
  add(raw);
  if (found.length) return found;
  const fields = (entries) => { for (const key of [CARD_KEY, LOT_KEY]) for (const [name, value] of entries) if (key.test(String(name).trim())) add(value); };
  if (/^[[{]/.test(raw)) {
    try { for (const item of [JSON.parse(raw)].flat()) if (item && typeof item === 'object') fields(Object.entries(item)); } catch { /* not JSON */ }
    return found;
  }
  if (/^[a-z][a-z\d+.-]*:\/\//i.test(raw)) {
    try {
      const url = new URL(raw);
      if (!['https:', 'http:'].includes(url.protocol)) return [];
      fields([...url.searchParams]);
      add(url.pathname.match(/\/(?:job-?cards?|djc|lots?)\/([^/]+)\/?$/i)?.[1]);
    } catch { /* not an address */ }
    return found;
  }
  // The printed text of a card: "Job Card No: 150451 | Lot: 4409/5 (3) | …"
  fields(raw.split(/[|;\n\r\t]+/).map((part) => part.split(/[:=]/)).filter((part) => part.length === 2));
  add(raw.match(TAGGED)?.[1]);
  add(raw.match(LOT_REF)?.[0]);
  add(raw.match(MANUAL_LOT)?.[0]);
  // Values without names: only a number that can be a Job Card number, never a date, weight or short count.
  for (const part of raw.split(/[|;,\n\r\t]+/)) if (/^\s*\d{5,8}\s*$/.test(part)) add(part);
  return found.slice(0, 6);
}
/** What a USB reader typed behind the text a field still held. */
export function readBehind(raw, before) {
  const own = before && raw.startsWith(before) ? raw.slice(before.length) : '';
  return qrIdentities(own).length ? own : raw;
}
/** The order of an order label. Stations do not accept it: an order number must never be taken for a Job Card number. */
export function orderOfQr(payload) {
  const id = /^https?:\/\/[^/]+\/orders\/detail\/([^/?#]{1,120})$/i.exec(String(payload ?? '').trim())?.[1];
  try { return id ? decodeURIComponent(id) : ''; } catch { return ''; }
}
export const parseJobCardQr = (payload) => qrIdentities(payload)[0] ?? null;
