import { useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Download, Upload } from 'lucide-react';
import { inventoryService } from '@/services/inventory.service';
import { errorMessage, http } from '@/services/http/client';
import { useAuth } from '@/hooks/useAuth';
import { Button } from '@/components/ui/button';
import { greigeWorkbookSheets, mappingAdditions, masterIdOf } from '@/utils/greige-workbook';
import { stockMatchKey } from '@/utils/planner-fabric-review';
import { nowLocalDateTime } from '@/utils/plant-date';
import { loadModule } from '@/utils/lazy-page';

const loadXlsx = () => loadModule(() => import('xlsx'));

async function allCommitments() {
  const rows = [];
  for (let page = 1; page <= 200; page++) {
    const { data } = await http.get('/workspaces/stock-commitments', { params: { page, limit: 100, status: 'all' } });
    const batch = data?.data?.rows || [];
    rows.push(...batch);
    if (batch.length < 100 || rows.length >= (data?.data?.total || 0)) break;
  }
  return rows;
}

/** Greige Stock Excel: download the five-sheet workbook; re-import the Fabric Mapping sheet to add ERP aliases. */
export function GreigeWorkbook() {
  const { can } = useAuth();
  const canImport = can({ allowedRoles: ['unit2', 'unit3', 'master'] });
  const qc = useQueryClient();
  const file = useRef(null);
  const [busy, setBusy] = useState('');
  const [result, setResult] = useState(null);

  async function download() {
    setBusy('Preparing workbook…'); setResult(null);
    try {
      const [mappings, erpRecords, commitments, XLSX] = await Promise.all([
        inventoryService.fabricMappings(), inventoryService.erpGreigeNames(), allCommitments(), loadXlsx()]);
      const sheets = greigeWorkbookSheets({ mappings, erpRecords: Array.isArray(erpRecords) ? erpRecords.filter(r => typeof r === 'object') : [], commitments });
      const book = XLSX.utils.book_new();
      for (const [name, rows] of Object.entries(sheets)) {
        const sheet = XLSX.utils.aoa_to_sheet(rows);
        sheet['!autofilter'] = { ref: XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: Math.max(0, rows.length - 1), c: rows[0].length - 1 } }) };
        sheet['!cols'] = rows[0].map((_, c) => ({ wch: Math.min(48, Math.max(10, ...rows.slice(0, 400).map(r => String(r[c] ?? '').length + 2))) }));
        XLSX.utils.book_append_sheet(book, sheet, name);
      }
      XLSX.writeFile(book, 'greige-stock-' + nowLocalDateTime().slice(0, 10) + '.xlsx');
    } catch (error) { setResult({ error: errorMessage(error) }); }
    finally { setBusy(''); }
  }

  async function upload(event) {
    const chosen = event.target.files?.[0];
    event.target.value = '';
    if (!chosen) return;
    setResult(null); setBusy('Reading workbook…');
    try {
      const XLSX = await loadXlsx();
      const book = XLSX.read(await chosen.arrayBuffer());
      const sheet = book.Sheets['Fabric Mapping'];
      if (!sheet) throw new Error('The workbook has no "Fabric Mapping" sheet.');
      let mappings = await inventoryService.fabricMappings();
      const erp = await inventoryService.erpGreigeNames();
      const erpRecords = Array.isArray(erp) ? erp.filter(r => typeof r === 'object') : [];
      const plan = mappingAdditions(XLSX.utils.sheet_to_json(sheet, { header: 1, raw: false, defval: '' }), mappings);
      if (!plan.ok) throw new Error(plan.error);
      const saved = [], failed = [...plan.skipped];
      const total = plan.additions.reduce((n, a) => n + a.names.length, 0);
      for (const { stock, names } of plan.additions) {
        for (const { name, erpId, row } of names) {
          setBusy(`Saving ${saved.length + failed.length - plan.skipped.length + 1} of ${total}…`);
          // Each save needs the stock fabric's current review token: read it again after a change.
          const current = mappings.find(m => masterIdOf(m) === masterIdOf(stock));
          const record = erpRecords.find(r => stockMatchKey(r.FabricName) === stockMatchKey(name) && (!erpId || stockMatchKey(r.FabricId) === stockMatchKey(erpId)));
          try {
            await inventoryService.saveFabricMapping(current, name, '', true, [], erpId || record?.FabricId || undefined, record?.specToken, true);
            saved.push({ row, name, master: masterIdOf(stock) });
            mappings = await inventoryService.fabricMappings();
          } catch (error) { failed.push({ row, name, reason: errorMessage(error) }); }
        }
      }
      for (const queryKey of [['fabric-mappings'], ['erp-names'], ['greige-stock'], ['stock-commitments'], ['planner-fabric-review']]) void qc.invalidateQueries({ queryKey });
      setResult({ saved, failed });
    } catch (error) { setResult({ error: errorMessage(error) }); }
    finally { setBusy(''); }
  }

  return <div className="flex flex-col gap-2">
    <div className="flex flex-wrap items-center gap-2">
      <Button variant="outline" size="sm" disabled={!!busy} onClick={download}><Download aria-hidden="true"/>Excel workbook</Button>
      {canImport && <><Button variant="outline" size="sm" disabled={!!busy} onClick={() => file.current?.click()}><Upload aria-hidden="true"/>Import mappings</Button>
        <input ref={file} type="file" accept=".xlsx,.xls" hidden onChange={upload}/></>}
      {busy && <span role="status" className="text-sm text-muted-foreground">{busy}</span>}
    </div>
    {result?.error && <p role="alert" className="text-sm text-danger">{result.error}</p>}
    {result && !result.error && <div role="status" className="rounded-lg border border-border p-3 text-sm">
      <p>{result.saved.length ? `${result.saved.length} ERP ${result.saved.length === 1 ? 'alias' : 'aliases'} added. Existing mappings were kept.` : 'No new ERP aliases in the workbook.'}</p>
      {result.failed.length > 0 && <details><summary>{result.failed.length} {result.failed.length === 1 ? 'row was' : 'rows were'} not saved</summary>
        <ul>{result.failed.map((f, i) => <li key={i}>Row {f.row} · {f.name || '—'} · {f.reason}</li>)}</ul></details>}
    </div>}
  </div>;
}
