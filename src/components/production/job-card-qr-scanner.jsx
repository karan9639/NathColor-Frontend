import { Suspense } from 'react';
import { lazy, loadText } from '@/utils/lazy-page';
import { Button } from '../ui/button';
import { Dialog } from '../ui/dialog';
import { Section } from '../ui/error-boundary';

const loadCamera = () => import('./scanner-camera');
// The camera and its QR reader are extra. Whatever happens to them, the number can be typed or read by a USB scanner.
const Manual = ({ onClose }) => <Button type="button" variant="secondary" className="h-12 w-full" onClick={onClose}>Enter manually</Button>;
function CameraMissing({ error, retry, onClose }) {
  return <div className="flex flex-col gap-3">
    <p role="alert" className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">The camera scanner is not available. {loadText(error)}</p>
    <div className="grid grid-cols-2 gap-2"><Button type="button" variant="outline" className="h-12" onClick={retry}>Try again</Button>
      <Button type="button" variant="secondary" className="h-12" onClick={onClose}>Enter manually</Button></div>
    {error?.part === 'updated' && <Button type="button" variant="outline" className="h-12" onClick={() => window.location.reload()}>Load new version</Button>}
  </div>;
}
const ScannerCamera = lazy(loadCamera, CameraMissing);
/** Fetched while the connection is good, so that opening the scanner does not depend on it. */
export const prepareScanner = () => { loadCamera().catch(() => {}); };

export function JobCardQrScanner({ open, onOpenChange, onDetected, skip, feedback, onManual, read }) {
  const close = onManual || (() => onOpenChange(false));
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Scan QR"
      description={feedback || "Job card, manual lot number or lot reference"}
      className="sm:max-w-xl [&>div:first-child]:px-4 [&>div:first-child]:py-2 [&>div:first-child_button]:size-11 [&>div:last-child]:p-3"
    >
      {open && <Section name="The camera scanner" fallback={<div className="mt-3"><Manual onClose={close}/></div>}>
        <Suspense fallback={<div className="flex flex-col gap-3"><p role="status">Loading scanner…</p><Manual onClose={close}/></div>}>
          <ScannerCamera skip={skip} read={read} onDetected={onDetected} onClose={close} />
        </Suspense></Section>}
    </Dialog>
  );
}
