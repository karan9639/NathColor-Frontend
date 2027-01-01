import { loadModule } from './lazy-page.js';
import { parseERPFile } from './erp-file-parser.js';
import { readWorkbook } from './spreadsheet.js';

// A worker owns the workbook and its formula metadata. Only the parsed report crosses threads.
export async function parseExcelReport(file, def, signal) {
    signal.throwIfAborted();
    const local = () => parseERPFile(file, def, { readWorkbook });
    if (typeof Worker === 'undefined') return local();
    let worker;
    try {
        const { default: WorkbookWorker } = await loadModule(() => import('./excel-report.worker.js?worker'));
        signal.throwIfAborted();
        worker = new WorkbookWorker();
    } catch (error) {
        if (error.name === 'SecurityError') return local();
        throw error;
    }
    let abort;
    try {
        return await new Promise((resolve, reject) => {
            abort = () => reject(signal.reason);
            signal.addEventListener('abort', abort, { once: true });
            worker.onmessage = ({ data }) => data.error ? reject(new Error(data.error)) : resolve(data.report);
            worker.onmessageerror = () => reject(new Error('The workbook result could not be read.'));
            worker.onerror = () => reject(new Error('The workbook reader failed to load. Reload the page and try again.'));
            worker.postMessage({ file, def });
        });
    } finally {
        signal.removeEventListener('abort', abort);
        worker.terminate();
    }
}
