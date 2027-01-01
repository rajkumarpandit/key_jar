import { Camera, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { pickLocalCamera } from '../services/cameraSelection.ts';

const CAMERA_PREF_KEY = 'passpocket_camera_id';
const VIDEO_SIZE = { width: { ideal: 1920 }, height: { ideal: 1080 } };

function readSavedCamera(): string {
  try {
    return localStorage.getItem(CAMERA_PREF_KEY) ?? '';
  } catch {
    return '';
  }
}

async function listCameras(): Promise<MediaDeviceInfo[]> {
  const devices = await navigator.mediaDevices.enumerateDevices();
  return devices.filter((d) => d.kind === 'videoinput');
}

function openStream(video: MediaTrackConstraints): Promise<MediaStream> {
  return navigator.mediaDevices.getUserMedia({
    video: { ...VIDEO_SIZE, ...video },
    audio: false,
  });
}

/**
 * Opens the chosen camera, otherwise this device's own: the rear camera on phones and
 * tablets, the built-in or USB webcam on computers (not a linked phone).
 */
async function openDeviceCamera(chosenId: string): Promise<MediaStream> {
  const handheld = window.matchMedia('(pointer: coarse)').matches;
  const wantedId =
    chosenId || (handheld ? '' : pickLocalCamera(await listCameras())?.deviceId);

  if (wantedId) {
    try {
      return await openStream({ deviceId: { exact: wantedId } });
    } catch {
      // That camera was unplugged or is unavailable; fall through to the default.
    }
  }

  const stream = await openStream(handheld ? { facingMode: { ideal: 'environment' } } : {});
  if (handheld) return stream;

  // Camera names are only readable once permission is granted, so check again.
  const local = pickLocalCamera(await listCameras());
  if (!local || local.deviceId === stream.getVideoTracks()[0]?.getSettings().deviceId) {
    return stream;
  }
  stream.getTracks().forEach((t) => t.stop());
  return openStream({ deviceId: { exact: local.deviceId } });
}

interface CameraCaptureModalProps {
  open: boolean;
  onCapture: (blob: Blob) => void;
  onFallbackToFilePicker: () => void;
  onClose: () => void;
}

/**
 * Live webcam / rear-camera preview modal using `navigator.mediaDevices.getUserMedia`.
 * Automatically stops all media tracks on capture, close, or unmount, and falls back
 * to the file picker if no camera is available or permission is denied.
 */
export function CameraCaptureModal({
  open,
  onCapture,
  onFallbackToFilePicker,
  onClose,
}: CameraCaptureModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [starting, setStarting] = useState(true);
  const [snapping, setSnapping] = useState(false);
  const [cameras, setCameras] = useState<MediaDeviceInfo[]>([]);
  const [activeId, setActiveId] = useState('');
  const [chosenId, setChosenId] = useState(readSavedCamera);

  useEffect(() => {
    if (!open) return;

    let cancelled = false;
    setStarting(true);

    const stopStream = () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };

    if (!navigator.mediaDevices?.getUserMedia) {
      onClose();
      onFallbackToFilePicker();
      return;
    }

    openDeviceCamera(chosenId)
      .then(async (stream) => {
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
        setStarting(false);
        setActiveId(stream.getVideoTracks()[0]?.getSettings().deviceId ?? '');
        const found = await listCameras();
        if (!cancelled) setCameras(found);
      })
      .catch(() => {
        if (cancelled) return;
        stopStream();
        onClose();
        onFallbackToFilePicker();
      });

    return () => {
      cancelled = true;
      stopStream();
    };
  }, [open, chosenId, onClose, onFallbackToFilePicker]);

  if (!open) return null;

  const chooseCamera = (id: string) => {
    setChosenId(id);
    try {
      localStorage.setItem(CAMERA_PREF_KEY, id);
    } catch {
      // ignore storage errors
    }
  };

  const handleSnap = () => {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0 || video.videoHeight === 0) return;

    setSnapping(true);
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      setSnapping(false);
      return;
    }
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    canvas.toBlob(
      (blob) => {
        setSnapping(false);
        if (streamRef.current) {
          streamRef.current.getTracks().forEach((t) => t.stop());
          streamRef.current = null;
        }
        onClose();
        if (blob) {
          onCapture(blob);
        }
      },
      'image/jpeg',
      0.92,
    );
  };

  return (
    <div className="screen-pad fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 backdrop-blur-sm">
      <div className="w-full max-w-lg space-y-3 rounded-2xl border border-slate-700 bg-slate-900 p-4 shadow-2xl">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-100">Scan Card with Camera</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close camera"
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="relative aspect-video overflow-hidden rounded-xl border border-slate-800 bg-black">
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className="h-full w-full object-cover"
          />
          <div
            className="pointer-events-none absolute inset-6 rounded-xl border-2 border-dashed border-sky-400/60"
            aria-hidden="true"
          />
          {starting && (
            <div className="absolute inset-0 flex items-center justify-center bg-slate-950/80 text-xs text-slate-300">
              Starting camera…
            </div>
          )}
        </div>

        {cameras.length > 1 && (
          <select
            aria-label="Camera"
            value={activeId}
            onChange={(e) => chooseCamera(e.target.value)}
            className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-200 focus:border-sky-500 focus:outline-none"
          >
            {cameras.map((camera, index) => (
              <option key={camera.deviceId} value={camera.deviceId}>
                {camera.label || `Camera ${index + 1}`}
              </option>
            ))}
          </select>
        )}

        <p className="text-center text-[11px] text-slate-400">
          Align your card inside the frame. Processing stays 100% on your device.
        </p>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 rounded-xl border border-slate-700 bg-slate-800 px-4 py-2.5 text-xs font-semibold text-slate-200 hover:bg-slate-700"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={starting || snapping}
            onClick={handleSnap}
            className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-sky-500 px-4 py-2.5 text-xs font-semibold text-slate-950 hover:bg-sky-400 disabled:opacity-50"
          >
            <Camera className="h-4 w-4" />
            {snapping ? 'Capturing…' : 'Snap Photo'}
          </button>
        </div>
      </div>
    </div>
  );
}
