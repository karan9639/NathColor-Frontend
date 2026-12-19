import { parseERPFile } from './erp-file-parser.js';
import { read, utils } from 'xlsx';

export async function readWorkbook(file) {
    const buffer = await file.arrayBuffer();
    const book = read(buffer, { type: 'array', cellDates: false });
    return {
        sheetNames: book.SheetNames.filter((_, i) => !book.Workbook?.Sheets?.[i]?.Hidden),
        sheetRows(name, raw = false) {
            const sheet = book.Sheets[name ?? book.SheetNames[0]];
            if (!sheet)
                return [];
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
        self.postMessage({ report });
    } catch (error) {
        self.postMessage({ error: error.message || 'The workbook could not be read.' });
    }
};
