import { useEffect, useRef, useState } from 'react';
import { CameraOff, ImageUp, RefreshCcw, ScanLine } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { qrIdentities } from '@/utils/job-card-qr';
import { decodeQrImageFile, readQrFrame } from '@/utils/qr-image-decoder';

function cameraError(error) {
  if (['NotAllowedError', 'PermissionDeniedError', 'SecurityError'].includes(error?.name)) {
    return 'Camera permission denied. Allow camera access in your browser settings, or scan an image instead.';
  }
  if (['NotFoundError', 'OverconstrainedError'].includes(error?.name)) {
    return 'No camera was found. You can still scan a saved QR image.';
  }
  if (error?.name === 'NotReadableError') {
    return 'Camera is already in use by another application. Close it and retry.';
  }
  return 'Could not open the camera. You can still scan a saved QR image or enter a number manually.';
}

const NOT_A_CARD = raw => 'The QR code was read, but it holds no Job Card, lot or Manual Lot No.: “' + String(raw).slice(0, 80) + '”. Enter the number instead.';

export default function ScannerCamera({ onDetected, onClose, skip = '', read = qrIdentities }) {
  const readRef = useRef(read);
  readRef.current = read;
  const videoRef = useRef(null);
  const fileRef = useRef(null);
  const detectionRef = useRef(onDetected);
  const closeRef = useRef(onClose);
  const imageBusyRef = useRef(false);
  const mounted = useRef(false);
  detectionRef.current = onDetected;
  closeRef.current = onClose;

  const [attempt, retry] = useState(0);
  const [hidden, setHidden] = useState(false);
  const [facing, setFacing] = useState('environment');
  const [cameraStatus, setCameraStatus] = useState('Opening camera…');
  const [cameraFailure, setCameraFailure] = useState('');
  const [scanError, setScanError] = useState('');
  const [readingFile, setReadingFile] = useState(false);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  // Choosing a photo or answering the permission question hides the page on a phone. The camera pauses and the scanner stays.
  useEffect(() => {
    const update = () => setHidden(document.hidden);
    document.addEventListener('visibilitychange', update);
    return () => document.removeEventListener('visibilitychange', update);
  }, []);

  useEffect(() => {
    if (hidden) return undefined;
    let active = true;
    let stream = null;
    let frame = null;
    let accepted = false;
    let lastScan = 0;
    // The lot saved last is still in front of the camera: its code counts again after it left the picture.
    let ignored = skip, lastSeen = 0;
    const video = videoRef.current;
    const scanCanvas = document.createElement('canvas');

    function stopStream() {
      stream?.getTracks().forEach((track) => track.stop());
      stream = null;
      video.pause();
      video.srcObject = null;
    }

    setCameraFailure('');
    setCameraStatus('Opening camera…');
    setScanError('');

    async function start() {
      // File-based scanning is independent of camera availability.
      if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
        if (active) {
          setCameraFailure('Camera requires HTTPS or localhost and an available device. Saved QR images can still be scanned.');
          setCameraStatus('Camera unavailable');
        }
        return;
      }

      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: { ideal: facing }, width: { ideal: 1920 }, height: { ideal: 1080 } },
        });
        if (!active) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }

        video.srcObject = stream;
        await video.play();
        if (!active) return;
        setCameraStatus(skip ? 'Show the next QR code.' : 'Fit the QR code inside the frame.');

        const scan = async (timestamp) => {
          if (!active || accepted) return;
          if (!imageBusyRef.current && timestamp - lastScan >= 220) {
            lastScan = timestamp;
            lastSeen ||= timestamp;
            try {
              const raw = await readQrFrame(video, scanCanvas);
              if (!active) return;
              if (raw && !imageBusyRef.current) {
                const found = readRef.current(raw);
                if (found.length && found[0] === ignored) {
                  lastSeen = timestamp;
                  setCameraStatus('Already scanned. Move this code away to scan again.');
                }
                else if (found.length) {
                  accepted = true;
                  detectionRef.current(found[0], found);
                  return;
                }
                else setScanError(NOT_A_CARD(raw));
              }
              if (ignored && timestamp - lastSeen > 1500) {
                ignored = '';
                setCameraStatus('Ready for the next QR code.');
              }
            } catch {
              // A camera frame may be unreadable; next frame will be retried.
            }
          }
          if (active && !accepted) frame = requestAnimationFrame(scan);
        };
        frame = requestAnimationFrame(scan);
      } catch (error) {
        if (active) {
          stopStream();
          setCameraFailure(cameraError(error));
          setCameraStatus('Camera unavailable');
        }
      }
    }

    void start();

    return () => {
      active = false;
      if (frame !== null) cancelAnimationFrame(frame);
      stopStream();
    };
  }, [facing, hidden, attempt, skip]);

  async function scanSelectedImage(event) {
    const file = event.target.files?.[0];
    event.target.value = ''; // Choosing the same image twice must work.
    if (!file || imageBusyRef.current) return;
    imageBusyRef.current = true;
    setReadingFile(true);
    setScanError('');

    try {
      const raw = await decodeQrImageFile(file);
      if (!mounted.current) return;
      if (!raw) throw new Error('No QR code found. Use a clear PNG, JPG, WebP or SVG with the full QR visible.');
      const found = readRef.current(raw);
      if (!found.length) throw new Error(NOT_A_CARD(raw));
      detectionRef.current(found[0], found);
    } catch (error) {
      if (mounted.current) setScanError(error?.message || 'Could not read the QR image.');
    } finally {
      imageBusyRef.current = false;
      if (mounted.current) setReadingFile(false);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <div className={'relative w-full overflow-hidden rounded-xl bg-slate-950 '+(cameraFailure?'h-20':'aspect-square max-h-[48dvh] sm:aspect-video')}>
        <video
          ref={videoRef}
          muted
          playsInline
          autoPlay
          aria-label="Live job-card QR camera preview"
          className="h-full w-full object-cover"
        />
        {!cameraFailure && <div aria-hidden="true" className="pointer-events-none absolute inset-[16%] rounded-xl border-2 border-white/80" />}
        {cameraFailure && <CameraOff aria-hidden="true" className="absolute left-1/2 top-1/2 size-10 -translate-x-1/2 -translate-y-1/2 text-white/70" />}
      </div>

      <p role="status" aria-live="polite" className="flex items-center gap-2 text-sm text-muted-foreground">
        <ScanLine aria-hidden="true" className="size-4" /> {cameraStatus}
      </p>
      {cameraFailure && <p role="alert" className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">{cameraFailure}</p>}
      {scanError && <p role="alert" className="rounded-md border border-danger/30 bg-danger/5 p-3 text-sm text-danger">{scanError}</p>}

      <div className="grid grid-cols-2 gap-2">
        <Button
          type="button"
          variant="outline"
          className="h-12 gap-1 px-1"
          disabled={readingFile}
          onClick={() => cameraFailure ? retry(n=>n+1) : setFacing(current => current === 'environment' ? 'user' : 'environment')}
        >
          <RefreshCcw aria-hidden="true" /> {cameraFailure?'Retry':'Flip camera'}
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={readingFile}
          className="h-12 gap-1 px-1"
          loading={readingFile}
          onClick={() => fileRef.current?.click()}
        >
          <ImageUp aria-hidden="true" /> QR image
        </Button>
        <Button type="button" variant="secondary" className="col-span-2 h-12" onClick={() => closeRef.current()}>Enter manually</Button>
        <input
          ref={fileRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/svg+xml,.svg"
          aria-label="Choose PNG, JPG, WebP or SVG containing a job-card QR code"
          className="sr-only"
          onChange={scanSelectedImage}
        />
      </div>
      <p className="text-xs text-muted-foreground">
        QR images stay on this device.
      </p>
    </div>
  );
}
