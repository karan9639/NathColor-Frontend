import { Suspense } from 'react';
import { lazy } from '@/utils/lazy-page';
import { Dialog } from '../ui/dialog';

const ScannerCamera = lazy(() => import('./scanner-camera'));

export function JobCardQrScanner({ open, onOpenChange, onDetected, skip }) {
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Scan QR"
      description="Job Card, lot or Manual Lot No. Point the camera at the code, or choose a photo of it."
      className="sm:max-w-xl"
    >
      {open && <Suspense fallback={<p role="status">Loading scanner...</p>}>
        <ScannerCamera skip={skip} onDetected={onDetected} onClose={() => onOpenChange(false)} />
      </Suspense>}
    </Dialog>
  );
}
