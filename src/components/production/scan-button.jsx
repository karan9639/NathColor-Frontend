// Scan instead of typing, beside any search box. It opens the same scanner as the stations and hands over what the code holds:
// a Job Card number, a lot reference, a Manual Lot No., or the order of an order label. USB readers type into the box itself.
import { useState } from 'react';
import { QrCode } from 'lucide-react';
import { cn } from '@/utils/format';
import { orderOfQr, qrIdentities } from '@/utils/job-card-qr';
import { JobCardQrScanner } from './job-card-qr-scanner';

const read = raw => { const found = qrIdentities(raw), order = found.length ? '' : orderOfQr(raw); return order ? [order] : found; };

export function ScanButton({ onScan, className = 'grid size-10 shrink-0 place-items-center rounded-lg border border-border bg-surface text-muted-foreground hover:border-primary/40 hover:text-primary pointer-coarse:size-11', label = 'Scan a QR code' }) {
  const [open, setOpen] = useState(false);
  return <><button type="button" className={cn(className)} aria-label={label} title={label} aria-haspopup="dialog" onClick={() => setOpen(true)}><QrCode size={18} aria-hidden="true"/></button>
    {open && <JobCardQrScanner open onOpenChange={setOpen} read={read} feedback="Job Card, lot or order label" onDetected={number => { setOpen(false); onScan(number); }}/>}</>;
}
