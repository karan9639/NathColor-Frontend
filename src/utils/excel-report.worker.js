import { normalizeRecords } from './import-transform.js';
import { parseERPFile, withErpOccurrences } from './erp-file-parser.js';
import { read, utils } from 'xlsx';

export async function readWorkbook(file, def) {
    const buffer = await file.arrayBuffer();
    const options = { type: 'array', cellDates: false };
    // Only the PO worksheet is imported from the multi-hundred-sheet planner.
    // Select by index to handle spaces and casing without losing visibility metadata.
    if (def?.knittingFormat && def.sheet && new Uint8Array(buffer, 0, 1)[0] === 0x50) {
        const { SheetNames } = read(buffer, { ...options, bookSheets: true });
        options.sheets = SheetNames.flatMap((name, index) =>
            name.trim().toUpperCase() === def.sheet.toUpperCase() ? [index] : []);
    }
    const book = read(buffer, options);
    return {
        sheetNames: book.SheetNames.filter((_, i) => !book.Workbook?.Sheets?.[i]?.Hidden),
        sheetRows(name, raw = false) {
            const sheet = book.Sheets[name ?? book.SheetNames[0]];
            if (!sheet)
                return [];
            if (sheet['!ref']) {
                const { s, e } = utils.decode_range(sheet['!ref']);
                if ((e.r-s.r+1)*(e.c-s.c+1) > 5_000_000)
                    throw new Error('The worksheet range exceeds five million cells. Remove unused rows and columns and try again.');
            }
            return utils.sheet_to_json(sheet, { header: 1, raw, defval: '' });
        },
        sheetInfo(name) {
            const sheet = book.Sheets[name];
            if (!sheet?.['!ref']) return null;
            const start = utils.decode_range(sheet['!ref']).s;
            const addressAt = (row, col) => utils.encode_cell({r:start.r+row,c:start.c+col});
            return {startRow:start.r,addressAt,formulaAt:(row,col)=>sheet[addressAt(row,col)]?.f ?? ''};
        },
        sheetObjects(name) {
            const sheet = book.Sheets[name];
            if (!sheet)
                return null;
            return utils.sheet_to_json(sheet, { raw: false, defval: '' });
        },
    };
}

if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) self.onmessage = async ({ data: { file, def } }) => {
    try {
        const report = await parseERPFile(file, def, { readWorkbook });
        const normalized = normalizeRecords(def, report.rows);
        if (['/insertDispatch','/upload-recipe'].includes(def.endpoint))
            normalized.rows = withErpOccurrences(normalized.rows);
        // Only closing needs both the original and the validated rows at commit.
        if (def.endpoint !== '/insertClosedJobCards') report.rows = normalized.rows;
        self.postMessage({ report: { ...report, normalized } });
    } catch (error) {
        self.postMessage({ error: error.message || 'The workbook could not be read.' });
    }
};
