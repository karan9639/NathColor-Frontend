import { normalizeU2Rows } from './u2-stock-import.js';
import { humanizeKey } from './format.js';
import { normalizeOrderBookRecords, normalizeDyeingRecords, normalizeYarnRecords } from './import-mappers.js';
import { preflightClosingRows } from './closing-preflight.js';
import { preflightJobCards } from './jobcard-import-preview.js';

export function flattenForPreview(row) {
    if (!Object.values(row).some(value => value && typeof value === 'object' && !Array.isArray(value))) return row;
    return Object.fromEntries(Object.entries(row).flatMap(([name, value]) =>
        value && typeof value === 'object' && !Array.isArray(value)
            ? Object.entries(value).map(([nested, number]) => [`${name}.${nested}`, number])
            : [[name, value]]));
}
const RESULT_LABELS = { received: 'Rows in file', created: 'New', updated: 'Updated', unchanged: 'Unchanged', stale: 'Older report — not applied', archived: 'Old copies archived' };
const resultValue = v => Array.isArray(v) ? v.length.toLocaleString('en-IN') : typeof v === 'boolean' ? (v ? 'Yes' : 'No') : typeof v === 'number' ? v.toLocaleString('en-IN') : String(v);
export function summarize(result) {
    return Object.entries(result ?? {}).filter(([, v]) => typeof v === 'number' || typeof v === 'string' || typeof v === 'boolean' || Array.isArray(v))
        .map(([k, v]) => [RESULT_LABELS[k] ?? humanizeKey(k), resultValue(v)]);
}
export function normalizeRecords(def, sourceRows) {
    if (!Array.isArray(sourceRows)) throw new Error('Parser did not return an array of ERP data rows. Check that the selected file matches this import type.');
    if (def.endpoint === '/insertClosedJobCards') return preflightClosingRows(sourceRows);
    if (def.endpoint === '/insertJobCards') return preflightJobCards(sourceRows);
    if (def.backend === 'orderbook') return normalizeOrderBookRecords(sourceRows);
    if (def.backend === 'dyeing') return normalizeDyeingRecords(sourceRows);
    if (def.backend === 'greige-u2') return normalizeU2Rows(sourceRows);
    if (def.backend === 'yarn') return normalizeYarnRecords(sourceRows);
    return { rows: sourceRows, errors: [] };
}
