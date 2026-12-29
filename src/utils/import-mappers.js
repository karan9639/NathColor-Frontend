import { parseStockNumber } from './stock-number.js';
import { toIsoDate } from './erp-date.js';

/** Convert an ERP/Excel column label to a stable lookup key. */
export const headerKey = (value) => String(value ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
function readFields(row) {
    const values = Object.fromEntries(Object.entries(row).map(([key, value]) => [headerKey(key), value]));
    return (...names) => {
        for (const name of names) {
            const value = values[headerKey(name)];
            if (value !== undefined && value !== null && String(value).trim() !== '') return value;
        }
        return '';
    };
}
export function recordAt(row, ...names) {
    return !row || typeof row !== 'object' || Array.isArray(row) ? '' : readFields(row)(...names);
}
export function asText(value) { return String(value ?? '').trim(); }
export function asNumber(value) {
    if (typeof value === 'number') return Number.isFinite(value) ? value : NaN;
    const raw = asText(value).replace(/,/g, '');
    if (!raw || raw === '-') return 0;
    const negative = /^\(.*\)$/.test(raw);
    const result = Number(negative ? raw.slice(1, -1) : raw);
    return negative ? -result : result;
}
export function excelDate(value) {
    if (value === null || value === undefined || value === '') return '';
    if (value instanceof Date && !Number.isNaN(value.getTime())) return value.toISOString().slice(0, 10);
    if (typeof value === 'number' || /^\d{5}(\.\d+)?$/.test(asText(value))) {
        const serial = Number(value);
        if (!Number.isFinite(serial) || serial < 1 || serial > 2958465) return '';
        return new Date(Math.round((Math.floor(serial) - 25569) * 86400000)).toISOString().slice(0, 10);
    }
    const input = asText(value);
    const iso = toIsoDate(input);
    if (!iso) return '';
    const date = new Date(`${iso}T00:00:00.000Z`);
    return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === iso ? iso : '';
}
export function dataTableRows(table, requiredHeaders = [], minimumColumns = 2) {
    if (!Array.isArray(table)) throw new Error('The selected ERP worksheet has no readable rows.');
    const rows = table.filter(Array.isArray).map((r) => r.map((v) => (v === undefined || v === null) ? '' : v));
    const index = rows.findIndex((cells) => requiredHeaders.length
        ? requiredHeaders.every((h) => cells.some((cell) => headerKey(cell) === headerKey(h)))
        : cells.filter((v) => asText(v)).length >= minimumColumns);
    if (index < 0) throw new Error(`Cannot locate the header row${requiredHeaders.length ? ` (${requiredHeaders.join(', ')})` : ''}.`);
    const headers = rows[index].map((h, i) => asText(h) || `COL${i + 1}`);
    const records = rows.slice(index + 1).filter((r) => r.some((v) => asText(v)))
        .map((r) => Object.fromEntries(headers.map((h, i) => [h, r[i] ?? ''])));
    return records;
}
const dyeingFields = {
    dyeingScheduleDate: ['Dyeing Schedule Date'],
    dyeingScheduleNo: ['Dyeing Schedule No.'],
    orderId: ['Order ID'], orderDate: ['Order Date'], deliveryDate: ['Delivery Date'],
    custGroup: ['Cust Group'], customerName: ['Customer Name'], groupingLevel: ['Grouping Level'],
    subProduct: ['Sub Product'], itemName: ['Item Name'], color: ['Color', 'Colour'],
    width: ['Width'], gsm: ['GSM'], heatSet: ['Heat Set'], jetNo: ['Jet No.'],
    quantityMtr: ['Quantity Mtr.'], quantityKgs: ['Quantity Kgs.'],
    manualLotNo: ['Manual Lot No.'], jobCardDate: ['Job card Date'],
    jobCardNo: ['Job card No.'], jobCardQtyMtr: ['Job card Qty. Mtr.'],
    jobCardQtyKgs: ['Job card Qty. Kgs.'], balanceQtyKgs: ['Balance Qty. Kgs.'],
    pendingDays: ['Pending Days'], remark: ['Remark', 'Remarks'],
};
const requiredDyeing = ['dyeingScheduleDate', 'dyeingScheduleNo', 'orderId', 'orderDate', 'deliveryDate', 'customerName', 'itemName'];
const dyeingDates = ['dyeingScheduleDate', 'orderDate', 'deliveryDate', 'jobCardDate'];
const dyeingNumbers = ['width', 'gsm', 'quantityMtr', 'quantityKgs', 'jobCardQtyMtr', 'jobCardQtyKgs', 'balanceQtyKgs', 'pendingDays'];
export function normalizeDyeingRecords(records) {
    if (!Array.isArray(records)) throw new Error('Dyeing report parser did not return rows. Re-export the ERP report and try again.');
    const valid = [], errors = [];
    records.forEach((row, index) => {
        if (!row || typeof row !== 'object' || Array.isArray(row)) {
            errors.push(`Data row ${index + 1}: invalid Dyeing Schedule record`);
            return;
        }
        const result = {};
        const get = row && typeof row === 'object' && !Array.isArray(row) ? readFields(row) : () => '';
        for (const [field, names] of Object.entries(dyeingFields)) {
            const value = get(field, ...names);
            if (dyeingDates.includes(field)) result[field] = field === 'jobCardDate' ? excelDate(value) || null : excelDate(value);
            else if (dyeingNumbers.includes(field)) result[field] = asNumber(value);
            else result[field] = asText(value);
        }
        const missing = requiredDyeing.filter((field) => !result[field]);
        const invalidNumbers = dyeingNumbers.filter((field) => !Number.isFinite(result[field]));
        if (missing.length || invalidNumbers.length) errors.push(`Data row ${index + 1}: ${[...missing.map((f) => `${f} is required or an invalid date`), ...invalidNumbers.map((f) => `${f} must be numeric`)].join('; ')}`);
        else valid.push(result);
    });
    return { rows: valid, errors };
}
const yarnFields = {
    mainGroup: ['Main Group'], mainProduct: ['Main Product'], subGroup: ['Sub Group'],
    itemCode: ['Item Code'], itemName: ['Item Name'], color: ['Color'], uom: ['UOM'],
    lastIssueDate: ['Last Issue Date'],
};
export function normalizeYarnRecords(records) {
    if (!Array.isArray(records)) throw new Error('Yarn Stock report must contain an array of item rows. Select the ERP Item Wise Stock report.');
    const valid = [], errors = [];
    records.forEach((row, index) => {
        if (!row || typeof row !== 'object' || Array.isArray(row)) {
            errors.push(`Data row ${index + 1}: invalid Yarn Stock record`);
            return;
        }
        const get = readFields(row);
        const result = Object.fromEntries(Object.entries(yarnFields).map(([key, names]) => [key, asText(get(key, ...names))]));
        const rawIssueDate = result.lastIssueDate;
        result.lastIssueDate = rawIssueDate && rawIssueDate !== '0' ? excelDate(rawIssueDate) : null;
        // In the exported HTML, repeated Qty/Value column labels are grouped under
        // Opening / Receipt / Issue / Closing. Those are made unique by extractYarnTable.
        for (const group of ['opening', 'receipt', 'issue', 'closing']) {
            result[group] = { qty: asNumber(get(`${group}.qty`)), value: asNumber(get(`${group}.value`)) };
        }
        result.closing.rate = asNumber(get('closing.rate'));
        const missing = ['mainGroup', 'mainProduct', 'subGroup', 'itemCode', 'itemName'].filter((field) => !result[field]);
        if (rawIssueDate && rawIssueDate !== '0' && !result.lastIssueDate) missing.push('valid lastIssueDate');
        const invalid = ['opening', 'receipt', 'issue', 'closing'].flatMap((g) => Object.entries(result[g]).filter(([, v]) => !Number.isFinite(v)).map(([k]) => `${g}.${k}`));
        if (missing.length || invalid.length) errors.push(`Data row ${index + 1}: ${[...missing.map((f) => `missing ${f}`), ...invalid.map((f) => `invalid ${f}`)].join(', ')}`);
        else valid.push(result);
    });
    return { rows: valid, errors };
}
export function extractYarnTable(tables, { separateHtmlHeading = false } = {}) {
    const hasItemHeader = (t) => Array.isArray(t) && t.some((r) => Array.isArray(r) && r.some((v) => headerKey(v) === 'itemcode'));
    const tableIndex = (Array.isArray(tables) ? tables : []).findIndex(hasItemHeader);
    const table = tables?.[tableIndex];
    if (!table) throw new Error('This is not the yarn stock report: it has no Item Code column. Choose the ERP Item Wise Stock report.');
    const headerIndex = table.findIndex((r) => Array.isArray(r) && r.some((v) => headerKey(v) === 'itemcode'));
    const headers = table[headerIndex].map(headerKey);
    if (!['maingroup', 'mainproduct', 'subgroup', 'itemcode', 'itemname'].every((h) => headers.includes(h))) {
        throw new Error('The yarn stock report has changed columns. It needs Main Group, Main Product, Sub Group, Item Code and Item Name.');
    }
    const fixed = ['mainGroup', 'mainProduct', 'subGroup', 'itemCode', 'itemName', 'color', 'uom', 'lastIssueDate', 'opening.qty', 'opening.value', 'receipt.qty', 'receipt.value', 'issue.qty', 'issue.value', 'closing.qty', 'closing.value', 'closing.rate'];
    if (headers.length !== fixed.length) throw new Error(`Expected 17 Yarn Stock columns, received ${headers.length}.`);
    const data = table.slice(headerIndex + 1).filter((r) => Array.isArray(r) && r.length >= 17 && asText(r[3]) && !/^(?:total|grand total)/i.test(asText(r[3])) && headerKey(r[3]) !== 'itemcode');
    const records = data.map((r) => Object.fromEntries(fixed.map((h, i) => [h, r[i]])));
    // ERP HTML exports put report metadata, grouped headings and item data in
    // separate tables. Workbook metadata must stay on the selected worksheet.
    const heading = table.slice(0, headerIndex);
    if (separateHtmlHeading) {
        for (let i = tableIndex - 1; i >= 0; i--) {
            if (hasItemHeader(tables[i])) break;
            if (Array.isArray(tables[i])) heading.unshift(...tables[i]);
        }
    }
    const text = heading.flat().map(asText).join(' ').replace(/\s+/g, ' ');
    const pattern = /From\s*Date\s*:?\s*(\d{1,2}[\/.-](?:\d{1,2}|[A-Za-z]{3})[\/.-]\d{2,4}|\d{4}-\d{2}-\d{2})\s*To\s*Date\s*:?\s*(\d{1,2}[\/.-](?:\d{1,2}|[A-Za-z]{3})[\/.-]\d{2,4}|\d{4}-\d{2}-\d{2})(?![\d/.-])/gi;
    const matches = [...text.matchAll(pattern)].map(m => ({ fromDate: excelDate(m[1]), toDate: excelDate(m[2]) }));
    const unique = new Set(matches.map(p => `${p.fromDate}/${p.toDate}`));
    const period = matches[0];
    // Never guess missing dates, silently repair invalid dates, or choose between conflicting headings.
    const reportPeriod = unique.size === 1 && period?.fromDate && period.toDate && period.fromDate <= period.toDate ? period : null;
    return { records, reportPeriod };
}

/** Convert ERP Order Book column headings into the backend's camelCase schema. */
const orderBookFields = {
    orderId: ['ORDER ID'], location: ['LOCATION'], customerGroupCode: ['CUSTOMER GROUP CODE'],
    customerName: ['CUSTOMER NAME'], refPO: ['REF PO'], orderNumber: ['ORDER NUMBER'],
    itemId: ['ITEM ID'], itemName: ['ITEM NAME'], customerItemCode: ['CUST. ITEM CODE'],
    product: ['PRODUCT'], receivedDate: ['RECEIVED DATE'], deliveryDate: ['DELIVERY DATE'],
    rate: ['RATE'], quantity: ['QTY.', 'QUANTITY'], upperGsm: ['UPPER GSM'],
    foamThickness: ['FOAM THICKNESS'], evaThickness: ['EVA THICKNESS'],
    backerGsm: ['BACKER GSM'], shortClosedQty: ['SHORT CLOSED QTY.'],
    width: ['WIDTH'], amount: ['AMOUNT'], remark: ['REMARK'], storeType: ['STORE TYPE'],
    upperFabricName: ['UPPER FABRIC NAME'], laminationUpper: ['LAMINATION UPPER'],
    upperColor: ['UPPER COLOR'], foamDensity: ['FOAM DENSITY'], foamColor: ['FOAM COLOR'],
    evaType: ['EVA TYPE'], evaColor: ['EVA COLOR'], backerName: ['BACKER NAME'],
    laminationBacker: ['LAMINATION BACKER'], backerColor: ['BACKER COLOR'],
    uom: ['UOM'], brandName: ['BRAND NAME'], laminationDetail: ['LAMINATION DETAIL'],
    productionMonth: ['PRODUCTION MONTH'],
    // JKI Dyeing Planner (when the ERP Order Book has these columns)
    article: ['ARTICLE', 'ARTICLE NO.', 'ARTICLE NAME'], groupingLevel: ['GROUPING LEVEL'],
};
const orderBookNumericFields = new Set([
    'rate', 'quantity', 'upperGsm', 'foamThickness', 'evaThickness',
    'backerGsm', 'shortClosedQty', 'width', 'amount',
]);
export function normalizeOrderBookRecords(records) {
    const rows = [], errors = [];
    records.forEach((row, index) => {
        const before=errors.length;
        const result = {};
        const get = row && typeof row === 'object' && !Array.isArray(row) ? readFields(row) : () => '';
        for (const [field, headers] of Object.entries(orderBookFields)) {
            const value = get(field, ...headers);
            if (orderBookNumericFields.has(field)) {
                if (asText(value) === '') continue;
                const numeric = parseStockNumber(value);
                if (!Number.isFinite(numeric)) {
                    errors.push(`Data row ${index + 1}: ${field} must be numeric`);
                    continue;
                }
                result[field] = numeric;
            } else if (field === 'receivedDate' || field === 'deliveryDate') {
                if (asText(value)) {
                    const parsed = excelDate(value);
                    if (!parsed) errors.push(`Data row ${index + 1}: invalid ${field}`);
                    else result[field] = parsed;
                }
            } else {
                result[field] = asText(value);
            }
        }
        // ERP reports may contain repeated headings, blank lines and totals.
        if (headerKey(result.orderId) === 'orderid' || /^total\b/i.test(result.orderId)) {errors.length=before;return;}
        if (!result.orderId || /^0+$/.test(result.orderId)) errors.push(`Data row ${index+1}: missing or zero Order ID`);
        const missing = ['customerName', 'itemName'].filter((field) => !result[field]);
        if (missing.length) errors.push(`Data row ${index + 1}: missing ${missing.join(', ')}`);
        if (errors.length===before) rows.push(result);
        else errors.splice(before,errors.length-before,errors.slice(before).join('; '));
    });
    return { rows, errors };
}
/** Find the actual ORDER ID / CUSTOMER NAME / ITEM NAME header row, not the report title. */
export function extractOrderBookTable(tables) {
    for (const table of tables) {
        const headerIndex = table.findIndex((cells) => ['orderid', 'customername', 'itemname']
            .every((required) => cells.some((cell) => headerKey(cell) === required)));
        if (headerIndex >= 0) return dataTableRows(table.slice(headerIndex), ['ORDER ID', 'CUSTOMER NAME', 'ITEM NAME']);
    }
    throw new Error('Order Book table not found. Expected ORDER ID, CUSTOMER NAME and ITEM NAME columns.');
}
