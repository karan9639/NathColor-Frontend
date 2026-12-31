import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Dialog } from '@/components/ui/dialog';
import { Input, Select, Textarea } from '@/components/ui/field';
import { Button } from '@/components/ui/button';
import { plannerHttp, errorMessage } from '@/services/http/client';
import { withFile, uploadExpired } from '@/services/http/large-upload';
import { exportRowsToXlsx } from '@/utils/spreadsheet';
import { ImportFile, ImportPreview } from './request-import';
import { useOwners } from './scope';

const options = { headers: { 'x-jki': '1' } };
const iso = (d) =>
  d ? new Date(Date.UTC(1899, 11, 30) + Number(d) * 86400000).toISOString().slice(0, 10) : '';
const columns = (pairs) => pairs.map(([key, label]) => ({ key, label }));
export const downloadRequestTemplate = () =>
  exportRowsToXlsx(
    [],
    columns([
      ['oid', 'Order ID'],
      ['so', 'Order No.'],
      ['first', 'FIRST'],
      ['day', 'DYE ON'],
      ['note', 'Note'],
    ]),
    'Priority requests',
  );
export const exportRequests = (rows) =>
  exportRowsToXlsx(
    rows.map((r) => ({
      ...r,
      requested: iso(r.requestedDay),
      day: iso(r.day),
      at: iso(r.at),
      planned: iso(r.planning?.from),
      refs: r.planning?.refs?.join(', '),
      reason: r.planning?.reason,
      decided_at: iso(r.decided_at),
    })),
    columns([
      ['oid', 'Order ID'],
      ['so', 'Order No.'],
      ['cust', 'Customer'],
      ['fabric', 'Fabric'],
      ['colour', 'Colour'],
      ['kind', 'Priority'],
      ['first', 'FIRST'],
      ['requested', 'Requested date'],
      ['day', 'DYE ON'],
      ['planned', 'Planned'],
      ['refs', 'Lot refs'],
      ['merch', 'Requested by'],
      ['at', 'Submitted'],
      ['status', 'Status'],
      ['note', 'Note'],
      ['decided_by', 'Reviewed by'],
      ['decided_at', 'Reviewed on'],
      ['decision', 'Decision'],
      ['reason', 'Reason'],
    ]),
    'Merchandiser requests',
  );

export function OrderActions({ ids, done }) {
  const [action, set] = useState(''),
    { merch } = useOwners();
  if (!merch) return null;
  return (
    <>
      {['Pre-plan', 'Swatch'].map((label) => (
        <Button key={label} size="sm" disabled={!ids.length} onClick={() => set(label)}>
          {label}
        </Button>
      ))}
      {action && (
        <RequestDialog
          ids={ids}
          initial={action === 'Swatch' ? 'SWATCH' : 'FIRST'}
          close={() => set('')}
          done={done}
        />
      )}
    </>
  );
}

export function RequestDialog({ ids = [], initial = 'FIRST', old, close, done, excelImport = false }) {
  const cache = useQueryClient();
  const [input, change] = useState(ids.join('\n')),
    [kind, choose] = useState(old?.kind || initial);
  const [note, comment] = useState(old?.note || ''),
    [day, date] = useState(iso(old?.day)),
    [kg, weight] = useState(old?.kg || ''),
    [expires, expire] = useState(iso(old?.expires));
  const [standard, set] = useState(old?.swatch_type || 'CUSTOMER'),
    [reference, ref] = useState(old?.swatch_lot || ''),
    [attachment, attach] = useState('');
  const [file, setFile] = useState(null),
    [progress, setProgress] = useState(0),
    [preview, show] = useState(null),
    [problem, error] = useState(''),
    [busy, wait] = useState(false);
  const [first, prioritize] = useState(old?.first === 'Y');
  function reset(message = '') {
    setFile(null);
    show(null);
    setProgress(0);
    error(message);
  }
  async function validate(rows) {
    if (!rows.length) throw Error('Enter an Order ID or Order Number.');
    if (rows.length > 500) throw Error('Split the list into batches of 500 requests or fewer.');
    const { data } = await plannerHttp.post('/requests/preview', { rows }, options);
    // An SO can expand to several orders. Submit only the valid preview identities,
    // leaving the server to recheck eligibility and ownership at the time of submission.
    const valid = data.rows
      .filter((r) => r.ok)
      .map((r) => ({
        ...rows[r.source],
        row: r.row,
        so: '',
        oid: r.oid,
        key: r.oid,
        customerId: r.customerId,
      }));
    const results = excelImport
      ? data.rows.map((r) => {
          const original = rows[r.source];
          return { ...r, note: original?.note, requested: original?.day, first: r.first ?? original?.first };
        })
      : data.rows;
    show({ rows: results, valid });
  }
  async function read(blob) {
    if (busy) return;
    reset();
    setFile(blob);
    wait(true);
    try {
      if (!/\.xlsx?$/i.test(blob.name)) throw Error('Choose an Excel workbook (.xlsx or .xls).');
      if (!blob.size) throw Error('The workbook is empty. Choose a file containing requests.');
      if (blob.size > 5000000) throw Error('Split the Excel file into files of 5 MB or less.');
      const report = ({ progress, loaded, total }) => {
        const fraction = progress ?? loaded / (total || blob.size);
        if (Number.isFinite(fraction)) setProgress(Math.min(100, Math.floor(100 * fraction)));
      };
      const { data } = await withFile(
        blob,
        { name: blob.name, progress: report },
        (body, headers) =>
          plannerHttp.post('/preplan/read-file', body, {
            headers: { 'x-jki': '1', 'Content-Type': 'application/octet-stream', ...headers },
            onUploadProgress: body ? report : undefined,
          }),
        uploadExpired,
      );
      setProgress(100);
      if (!data.columns?.some((c) => c === 'day' || c === 'first'))
        throw Error('Add a FIRST or DYE ON column. Download Editable Workbook has the required headings.');
      await validate(
        data.rows.map(({ row, oid, so, first, day, note }) => ({ row, oid, so, first, day, note })),
      );
    } catch (e) {
      error(errorMessage(e));
    } finally {
      wait(false);
    }
  }
  async function run() {
    if (busy || (excelImport && !preview?.valid.length)) return;
    wait(true);
    error('');
    try {
      const common = {
        kind,
        day,
        note,
        kg,
        expires,
        first,
        swatchType: standard,
        swatchLot: reference,
        attachment,
      };
      if (!preview) {
        const rows = old
          ? [{ ...common, editId: old.id, rev: old.rev }]
          : input
              .split(/[\n,;]+/)
              .map((s) => s.trim())
              .filter(Boolean)
              .flatMap((s) =>
                /^SO\s+/i.test(s)
                  ? [{ ...common, so: s.slice(3).trim() }]
                  : s.split(/\s+/).map((oid) => ({ ...common, oid })),
              );
        await validate(rows);
        return;
      }
      const { data } = await plannerHttp.post('/requests/batch', { rows: preview.valid }, options);
      if (data.saved) {
        toast.success(
          data.saved + (data.saved === 1 ? ' request sent to planning' : ' requests sent to planning'),
        );
        void cache.invalidateQueries({ queryKey: ['merch-dashboard'] });
        void cache.invalidateQueries({ queryKey: ['workspace-order'] });
        void cache.invalidateQueries({ queryKey: ['unified-orders'] });
        done?.();
      }
      if (data.rows.some((r) => !r.ok)) {
        show({ rows: data.rows, valid: [] });
        error(
          data.saved +
            ' sent to planning. Some orders changed after preview. Review the remaining rows before retrying.',
        );
      } else close();
    } catch (e) {
      error(errorMessage(e));
    } finally {
      wait(false);
    }
  }
  return (
    <Dialog
      open
      className={excelImport ? (preview ? 'max-w-5xl' : 'max-w-xl') : 'max-w-3xl'}
      title={
        excelImport
          ? preview
            ? 'Import preview'
            : 'File Back'
          : old
            ? 'Edit pending request #' + old.id
            : 'Request planning approval'
      }
      description="Planning reviews each request before it changes the plan."
      closeDisabled={busy}
      onOpenChange={(v) => !v && close()}
      footer={
        <>
          <Button
            variant="outline"
            disabled={busy}
            onClick={() => (preview && !excelImport ? show(null) : close())}
          >
            {preview && !excelImport ? 'Back' : 'Cancel'}
          </Button>
          {(!excelImport || preview?.valid.length > 0) && (
            <Button loading={busy} disabled={busy || (preview && !preview.valid.length)} onClick={run}>
              {preview ? 'Submit valid rows (' + preview.valid.length + ')' : 'Preview requests'}
            </Button>
          )}
        </>
      }
    >
      {problem && (
        <p role="alert" className="mb-3 text-sm text-danger">
          {problem}
        </p>
      )}
      {excelImport ? (
        preview ? (
          <ImportPreview file={file} rows={preview.rows} iso={iso} busy={busy} reset={() => reset()} />
        ) : (
          <ImportFile
            file={file}
            busy={busy}
            read={read}
            progress={progress}
            onMultiple={() => reset('Choose one Excel workbook at a time.')}
          />
        )
      ) : preview ? (
        <div className="overflow-auto text-sm">
          <table className="w-full text-left">
            <thead>
              <tr>
                {['Row', 'Order', 'ERP details', 'Request', 'Validation'].map((h) => (
                  <th className="p-2" key={h}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {preview.rows.map((r, i) => (
                <tr key={i} className="border-t border-border">
                  <td>{r.row}</td>
                  <td>{r.oid}</td>
                  <td className="p-2">
                    {[
                      r.cust,
                      r.fabric,
                      r.colour,
                      r.qty != null && r.qty + ' ' + r.uom,
                      r.delivery && 'Delivery ' + iso(r.delivery),
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </td>
                  <td>
                    {r.kind} {iso(r.day)}
                  </td>
                  <td className={r.ok ? 'text-green-800' : 'text-danger'}>
                    {r.error || (r.id ? 'Submitted' : 'Valid')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="grid gap-4 text-sm">
          {!old && (
            <label>
              Order IDs or SO numbers
              <Textarea
                rows={3}
                value={input}
                onChange={(e) => change(e.target.value)}
                placeholder="Paste IDs separated by commas or lines. Prefix order numbers with SO and a space."
              />
            </label>
          )}
          {(!old || ['FIRST', 'DYEON'].includes(old.kind)) && (
            <Select aria-label="Request type" value={kind} onChange={(e) => choose(e.target.value)}>
              <option value="FIRST">FIRST priority</option>
              <option value="DYEON">DYE ON date</option>
              {!old && <option value="SWATCH">Swatch / shade standard</option>}
            </Select>
          )}
          {['DYEON', 'BOOKING'].includes(kind) && (
            <label>
              DYE ON
              <Input type="date" value={day} onChange={(e) => date(e.target.value)} />
            </label>
          )}
          {kind === 'DYEON' && (
            <label>
              <input type="checkbox" checked={first} onChange={(e) => prioritize(e.target.checked)} /> Also
              request FIRST
            </label>
          )}
          {kind === 'BOOKING' && (
            <>
              <label>
                Booked KG
                <Input type="number" value={kg} onChange={(e) => weight(e.target.value)} />
              </label>
              <label>
                Expires
                <Input type="date" value={expires} onChange={(e) => expire(e.target.value)} />
              </label>
            </>
          )}
          {kind === 'SWATCH' && (
            <>
              <Select aria-label="Shade standard" value={standard} onChange={(e) => set(e.target.value)}>
                <option value="CUSTOMER">Customer swatch</option>
                <option value="OWN">Own swatch</option>
                <option value="LAST">Last supply</option>
              </Select>
              <label>
                {standard === 'LAST' ? 'Last supply lot number' : 'Swatch reference'}
                <Input value={reference} maxLength={80} onChange={(e) => ref(e.target.value)} />
              </label>
              <label>
                Photo for a single order (PNG or JPEG, up to 290 KB)
                <input
                  className="block"
                  type="file"
                  accept="image/png,image/jpeg"
                  onChange={(e) => {
                    const f = e.target.files[0];
                    attach('');
                    if (!f) return;
                    if (f.size > 290000) {
                      error('Choose a smaller photo.');
                      e.target.value = '';
                      return;
                    }
                    const reader = new FileReader();
                    wait(true);
                    reader.onload = () => attach(reader.result);
                    reader.onloadend = () => wait(false);
                    reader.readAsDataURL(f);
                  }}
                />
              </label>
            </>
          )}
          <label>
            Note
            <Input value={note} maxLength={300} onChange={(e) => comment(e.target.value)} />
          </label>
        </div>
      )}
    </Dialog>
  );
}
