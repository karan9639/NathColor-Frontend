// Labels with a QR code: what the code holds, which paper they fit, and the printed page itself.
import { qrIdentities } from '../utils/job-card-qr.js';

export const LABEL_KINDS = [['card', 'Job Card'], ['lot', 'Lot'], ['order', 'Order'], ['text', 'Other text']];
// One label per page for a label printer, or a grid on A4. All sizes in mm.
export const LABEL_SIZES = {
  '50x25': { label: '50 × 25 mm label', w: 50, h: 25 },
  '70x40': { label: '70 × 40 mm label', w: 70, h: 40 },
  '100x50': { label: '100 × 50 mm label', w: 100, h: 50 },
  '100x100': { label: '100 × 100 mm label', w: 100, h: 100, tall: true },
  a4x24: { label: 'A4 sheet, 24 labels (70 × 37 mm)', w: 70, h: 37, columns: 3, rows: 8 },
  a4x14: { label: 'A4 sheet, 14 labels (99 × 38 mm)', w: 99, h: 38, columns: 2, rows: 7 },
};
export const MAX_LABELS = 300;

/** Lines "number | second line" become labels. The scanner of the stations must be able to read a Job Card or lot. */
export function parseLabels(text, kind, origin = '') {
  const seen = new Set();
  return String(text).split(/\r?\n/).map(line => line.trim()).filter(Boolean).flatMap(line => {
    const [first, ...rest] = line.split('|'), number = first.trim(), info = rest.map(part => part.trim()).filter(Boolean);
    if (!number || seen.has(number)) return [];
    seen.add(number);
    // An order opens its page: a station must never take an order number for a Job Card number.
    const code = kind === 'order' ? origin + '/orders/detail/' + encodeURIComponent(number) : number;
    const known = kind === 'card' ? /^\d{1,20}$/.test(number) : kind === 'lot' ? qrIdentities(number)[0] === (/^\d{4}-/.test(number) ? number.toUpperCase() : number) && !/^\d+$/.test(number) : true;
    return [{ number, info, code, problem: code.length > 200 ? 'This text is too long for a label.' : known ? '' : kind === 'card' ? 'A Job Card number has digits only.' : 'The scanner does not know this as a lot reference or Manual Lot No.' }];
  });
}
const escape = text => String(text).replace(/[&<>"]/g, sign => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[sign]);

/** The printed document. The preview shows this same document, so paper and screen agree. */
export function labelDocument(labels, codes, sizeId, title = 'Labels') {
  const size = LABEL_SIZES[sizeId], sheet = !!size.columns, per = sheet ? size.columns * size.rows : 1, unit = Math.min(size.w, size.tall ? 90 : size.h);
  const qr = size.tall ? 66 : size.h - 5, big = (size.tall ? 6.4 : Math.max(3.1, unit * 0.115)).toFixed(2), small = Math.max(2.1, unit * 0.068).toFixed(2);
  const one = (label, code) => `<div class="label"><div class="qr">${code}</div><div class="text"><strong${label.number.length > 14 ? ' class="long"' : ''}>${escape(label.number)}</strong>${label.info.slice(0, 4).map(line => `<span>${escape(line)}</span>`).join('')}</div></div>`;
  const pages = [];
  for (let at = 0; at < labels.length; at += per) pages.push(`<section>${labels.slice(at, at + per).map((label, n) => one(label, codes[at + n])).join('')}</section>`);
  const margin = sheet ? `${((297 - size.rows * size.h) / 2).toFixed(2)}mm ${((210 - size.columns * size.w) / 2).toFixed(2)}mm` : '0';
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${escape(title)}</title><style>
@page{size:${sheet ? 'A4 portrait' : `${size.w}mm ${size.h}mm`};margin:0}
*{box-sizing:border-box}html,body{margin:0;padding:0;background:#fff;color:#000;font-family:Arial,Helvetica,sans-serif}
section{width:${sheet ? 210 : size.w}mm;height:${sheet ? 297 : size.h}mm;padding:${margin};overflow:hidden;break-after:page;${sheet ? `display:grid;grid-template-columns:repeat(${size.columns},${size.w}mm);grid-auto-rows:${size.h}mm;align-content:start` : ''}}
section:last-child{break-after:auto}
.label{width:${size.w}mm;height:${size.h}mm;padding:2.5mm;display:flex;${size.tall ? 'flex-direction:column;align-items:center;justify-content:center;text-align:center;gap:3mm' : 'align-items:center;gap:2.5mm'};overflow:hidden}
.qr{flex:none;width:${qr}mm;height:${qr}mm}.qr svg{display:block;width:100%;height:100%}
.text{min-width:0;flex:${size.tall ? 'none' : '1'};max-width:100%;max-height:100%;overflow:hidden}strong{display:block;font-size:${big}mm;line-height:1.15;overflow-wrap:anywhere}strong.long{font-size:${(big * 0.78).toFixed(2)}mm}
.text span{display:block;font-size:${small}mm;line-height:1.25;margin-top:.5mm;overflow-wrap:anywhere}
@media screen{body{background:#eef1f5;padding:4mm;display:flex;flex-wrap:wrap;gap:4mm;align-content:flex-start}section{background:#fff;box-shadow:0 0 0 .3mm #cfd6e0}}
</style></head><body>${pages.join('')}</body></html>`;
}
