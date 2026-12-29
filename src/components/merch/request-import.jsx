import { useId, useState } from 'react';
import { FileSpreadsheet } from 'lucide-react';
import { Badge } from '@/components/ui/panel';
import { Button } from '@/components/ui/button';
import { ReportFilePicker } from '@/components/ui/report-file-picker';
import { cn } from '@/utils/format';

export function ImportFile({ file, busy, progress, read, onMultiple }) {
  const id = useId();
  return (
    <div className="space-y-3 text-sm">
      <ReportFilePicker
        id={id}
        file={file}
        accept=".xlsx,.xls"
        disabled={busy}
        label="Import requests"
        prompt="Drop your Excel file here or click to browse"
        onSelect={read}
        onMultiple={onMultiple}
      />
      {busy && (
        <div role="status" className="space-y-1">
          <div className="flex justify-between text-xs font-medium">
            <span>{progress < 100 ? 'Uploading workbook…' : 'Checking orders and priorities…'}</span>
            <span>{progress}%</span>
          </div>
          <progress
            aria-label="Excel upload progress"
            className="block h-2 w-full accent-primary"
            value={progress}
            max={100}
          />
        </div>
      )}
      <div className="space-y-1 rounded-lg bg-muted/60 p-3 text-muted-foreground">
        <p>
          Enter an <strong>Order ID</strong> or <strong>Order No.</strong> per row. Order numbers include all
          matching order lines.
        </p>
        <p>
          Use <strong>Y</strong> for FIRST, an Excel date for <strong>DYE ON</strong>, or both. Notes are
          optional.
        </p>
        <p className="pt-1 text-xs">One workbook up to 5 MB · 500 requests after order lookup</p>
      </div>
    </div>
  );
}

const categories = [
  ['valid', 'Valid', 'success'],
  ['invalid', 'Invalid', 'danger'],
  ['duplicate', 'Duplicate', 'neutral'],
  ['conflict', 'Conflict', 'warning'],
];

export function ImportPreview({ file, rows, iso, busy, reset }) {
  const [issuesOnly, toggle] = useState(false);
  const issues = rows.filter((r) => !r.ok);
  const visible = issuesOnly ? issues : rows;
  return (
    <div className="min-w-0 space-y-3 text-sm">
      <div className="flex items-center gap-2">
        <FileSpreadsheet className="size-5 shrink-0 text-success" aria-hidden />
        <span title={file.name} className="min-w-0 flex-1 truncate font-medium">
          {file.name}
        </span>
        <Button variant="outline" size="sm" disabled={busy} onClick={reset}>
          Change file
        </Button>
      </div>
      <div className="flex flex-wrap items-center gap-2" role="status">
        {categories.map(([value, label, tone]) => (
          <Badge key={value} tone={tone}>
            {label} {rows.filter((r) => r.validation === value).length}
          </Badge>
        ))}
        {!!issues.length && (
          <label className="flex items-center gap-1.5 text-xs font-medium sm:ml-auto">
            <input
              type="checkbox"
              className="size-4 accent-primary"
              checked={issuesOnly}
              onChange={(e) => toggle(e.target.checked)}
            />
            Issues only
          </label>
        )}
      </div>
      {!!issues.length && (
        <p className="text-xs text-muted-foreground">
          {issues.length === rows.length
            ? 'No valid requests. Correct the rows below and choose the updated workbook.'
            : 'Only valid requests will be sent. Correct the other rows and import them separately.'}
        </p>
      )}
      <div className="max-h-[44dvh] overflow-auto overscroll-contain rounded-lg border border-border">
        <table className="w-full text-left text-xs">
          <caption className="sr-only">Excel request preview</caption>
          <thead className="sticky top-0 hidden bg-muted text-muted-foreground sm:table-header-group">
            <tr>
              {['Row', 'Order', 'ERP details', 'Priority', 'Validation'].map((h) => (
                <th scope="col" key={h} className="px-3 py-2">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="block divide-y divide-border sm:table-row-group">
            {visible.map((r, i) => {
              const [, label, tone] = categories.find(([value]) => value === r.validation) || categories[1];
              const details = [
                r.cust,
                r.fabric,
                r.colour,
                r.qty != null && [r.qty, r.uom].join(' '),
                r.delivery && 'Delivery ' + iso(r.delivery),
              ].filter(Boolean);
              const requested = r.day ? iso(r.day) : r.requested;
              const priority = [
                /^(Y|YES|TRUE|1)$/i.test(r.first) && 'FIRST',
                requested && 'DYE ON ' + requested,
              ]
                .filter(Boolean)
                .join(' + ');
              return (
                <tr
                  key={i}
                  className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 p-3 align-top even:bg-muted/20 sm:table-row [&>td]:sm:px-3 [&>td]:sm:py-2.5"
                >
                  <td className="text-muted-foreground">
                    <span className="sm:hidden">Row </span>
                    {r.row}
                  </td>
                  <td className="font-semibold [overflow-wrap:anywhere]">
                    {r.oid || 'Missing order'}
                    {r.order && <div className="font-normal text-muted-foreground">{r.order}</div>}
                  </td>
                  <td className="col-span-2 [overflow-wrap:anywhere]">{details.join(' · ')}</td>
                  <td className="col-span-2 font-medium [overflow-wrap:anywhere]">
                    {priority}
                    {r.note && <p className="font-normal text-muted-foreground">{r.note}</p>}
                  </td>
                  <td className={cn('col-span-2 sm:max-w-56', !r.ok && 'space-y-1')}>
                    <Badge tone={tone}>{r.id ? 'Submitted' : label}</Badge>
                    {r.error && <p className="[overflow-wrap:anywhere] text-muted-foreground">{r.error}</p>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
