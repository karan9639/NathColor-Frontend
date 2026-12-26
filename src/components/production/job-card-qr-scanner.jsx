import { Suspense } from 'react';
import { lazy } from '@/utils/lazy-page';
import { Dialog } from '../ui/dialog';

const ScannerCamera = lazy(() => import('./scanner-camera'));

export function JobCardQrScanner({ open, onOpenChange, onDetected }) {
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Scan job-card QR"
      description="Point your camera at a QR code, or select a saved QR image."
      className="sm:max-w-xl"
    >
      {open && <Suspense fallback={<p role="status">Loading scanner...</p>}>
        <ScannerCamera onDetected={onDetected} onClose={() => onOpenChange(false)} />
      </Suspense>}
    </Dialog>
  );
}
