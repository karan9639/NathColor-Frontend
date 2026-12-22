import { nowLocalDateTime } from './plant-date.js';
import { formatDate, downloadBlob } from './format.js';

/** Download rows as a formatted Excel file. columns: [{key,label,numeric}] */
export async function exportRowsToXlsx(rows, columns, name, title = name) {
    const { buildWorkbook } = await import('./styled-xlsx.js');
    const [stamp, time] = nowLocalDateTime().split('T');
    const bytes = buildWorkbook({ title, sheetName: title, columns, rows,
        subtitle: `${rows.length.toLocaleString('en-IN')} rows · Exported ${formatDate(stamp)} ${time}` });
    downloadBlob(new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), `${name.replace(/[\\/:*?"<>|]+/g, '_')}-${stamp}.xlsx`);
}
export async function readWorkbook(file, def) {
    const reader = await import('./excel-report.worker.js');
    return reader.readWorkbook(file, def);
}
/** Parse a tab-separated clipboard paste (as copied from Excel) into a 2D string array. */
export function parseClipboardTable(text) {
    return text
        .replace(/\r/g, '')
        .split('\n')
        .filter((line) => line.trim() !== '')
        .map((line) => line.split('\t').map((c) => c.trim()));
}
export async function yieldToBrowser(signal) {
    if (globalThis.scheduler?.postTask) await globalThis.scheduler.postTask(() => {}, { priority: 'background', signal });
    else await new Promise(resolve => setTimeout(resolve, 0));
    signal?.throwIfAborted();
}

function readCells(tr) {
    return Array.from(tr.querySelectorAll('td, th'), td => (td.textContent ?? '').replace(/\s+/g, ' ').trim());
}

// Large factory HTML exports end in one flat run of individually formatted cells.
// Only split at complete row boundaries. Dispatch omits </tr>, which HTML permits.
// Other markup, nested tables and unexpected trailers use the full DOM reader.
async function readFlatExport(text, signal) {
    const start = text.search(/<tr *>/);
    if (start < 0 || start > 65536) return null;
    const header = new DOMParser().parseFromString(text.slice(0, start) + '<tr data-erp-boundary></tr>', 'text/html');
    const boundary = header.querySelector('tr[data-erp-boundary]');
    if (!boundary || boundary.closest('table') !== Array.from(header.querySelectorAll('table')).at(-1)) return null;
    boundary.remove();
    const tables = Array.from(header.querySelectorAll('table'), table =>
        Array.from(table.querySelectorAll('tr'), readCells));
    if (!tables.length || header.querySelector('table table')) return null;

    const row = /<tr *>\s*(?:<td align=(?:LEFT|RIGHT|CENTER)><FONT COLOR=BLACK SIZE=2 *>(?:[^<]|<(?![a-zA-Z!/?]))*<\/FONT><\/TD>\s*)+(?:<\/tr>\s*)?/y;
    let offset = start;
    while (offset < text.length) {
        const from = offset;
        row.lastIndex = from;
        let count = 0;
        while (count < 400 && row.test(text)) {
            offset = row.lastIndex;
            count++;
        }
        if (!count) return null;
        const chunk = text.slice(from, offset);
        // The exact ERP markup was checked above. Keep the DOM reader for
        // entities, control characters or text containing a literal '<'.
        if (!/[&\0]/.test(chunk) && !/<(?!tr *>|td |FONT |\/FONT>|\/TD>|\/tr>)/.test(chunk)) {
            const rows = chunk.split(/<tr *>/).slice(1);
            if (rows.length !== count) return null;
            for (const line of rows) {
                const cells = Array.from(line.matchAll(/<FONT COLOR=BLACK SIZE=2 *>([^<]*)<\/FONT>/g),
                    match => match[1].replace(/\s+/g, ' ').trim());
                if (!cells.length) return null;
                tables.at(-1).push(cells);
            }
        } else {
            const doc = new DOMParser().parseFromString('<table>' + chunk + '</table>', 'text/html');
            const rows = doc.querySelectorAll('tr');
            if (rows.length !== count) return null;
            for (const tr of rows) tables.at(-1).push(readCells(tr));
        }
        if (text.length - offset < 256 && /^<\/FONT><\/table><\/body><\/html>\s*$/.test(text.slice(offset))) return tables;
        await yieldToBrowser(signal);
    }
    return null;
}

// Legacy ERP exports contain single-byte spaces, plus/minus signs and punctuation.
// Never silently substitute U+FFFD into an item, colour or line identity.
export function decodeErpHtml(bytes) {
    const bom = bytes[0] === 0xff && bytes[1] === 0xfe ? 'utf-16le' :
        bytes[0] === 0xfe && bytes[1] === 0xff ? 'utf-16be' : null;
    if (bom) return new TextDecoder(bom, {fatal:true}).decode(bytes);
    try { return new TextDecoder('utf-8', {fatal:true}).decode(bytes); }
    catch {
        const head = new TextDecoder().decode(bytes.subarray(0,4096));
        if (/charset\s*=\s*["']?utf-?8/i.test(head) ||
            (bytes[0] === 239 && bytes[1] === 187 && bytes[2] === 191))
            throw new Error('Invalid UTF-8 in the ERP report. Re-export the original file.');
        return new TextDecoder('windows-1252').decode(bytes);
    }
}

/** Extract tables from an ERP HTML export; returns each <tr> as an array of <td> texts. */
export async function readHtmlTables(file, signal) {
    // ERP/WPS may save HTML spreadsheets in UTF-8, UTF-16LE or UTF-16BE.
    // File.text() always assumes UTF-8 and corrupts the two UTF-16 variants.
    const bytes = new Uint8Array(await file.arrayBuffer());
    const text = decodeErpHtml(bytes);
    signal?.throwIfAborted();
    if (text.length > 4_000_000) {
        const tables = await readFlatExport(text, signal);
        if (tables) return tables;
    }
    const doc = new DOMParser().parseFromString(text, 'text/html');
    const tables = [];
    for (const table of doc.querySelectorAll('table')) {
        const rows = [];
        for (const tr of table.querySelectorAll('tr')) {
            rows.push(readCells(tr));
            if (rows.length % 1000 === 0) await yieldToBrowser(signal);
        }
        tables.push(rows);
    }
    return tables;
}
export async function zipFile(file) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const { zipSync } = await import('fflate');
    const zipped = zipSync({ [file.name]: bytes }, { level: 6 });
    return new Blob([zipped], { type: 'application/zip' });
}
export { toIsoDate } from './erp-date.js';
export function chunk(items, size) {
    const out = [];
    for (let i = 0; i < items.length; i += size)
        out.push(items.slice(i, i + size));
    return out;
}
