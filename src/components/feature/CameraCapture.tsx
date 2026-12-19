import React, { useEffect, useRef, useState } from 'react';
import { Camera, CheckCircle2, RefreshCw, Video, X } from 'lucide-react';
import { formatTanggalWaktuId } from '../../lib/dates';
import { compressPrayerPhoto, CompressedImageResult } from '../../lib/image';
import { Button } from '../ui/Button';

interface CameraCaptureProps {
  existingPhotoUrl?: string | null;
  value: CompressedImageResult | null;
  onCapture: (result: CompressedImageResult | null) => void;
  required?: boolean;
}

export function CameraCapture({
  existingPhotoUrl,
  value,
  onCapture,
  required = false,
}: CameraCaptureProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [compressing, setCompressing] = useState(false);
  const [liveMode, setLiveMode] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const stopStream = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setLiveMode(false);
  };

  useEffect(() => {
    return () => {
      stopStream();
    };
  }, []);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setCompressing(true);
    try {
      const compressed = await compressPrayerPhoto(file);
      onCapture(compressed);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memproses foto kamera.');
    } finally {
      setCompressing(false);
      e.target.value = '';
    }
  };

  const startLiveCamera = async () => {
    setError(null);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      fileInputRef.current?.click();
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      });
      streamRef.current = stream;
      setLiveMode(true);
      window.setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      }, 50);
    } catch {
      setError('Izin kamera ditolak atau tidak tersedia. Gunakan tombol Ambil Foto Kamera.');
    }
  };

  const snapLiveFrame = async () => {
    const video = videoRef.current;
    if (!video) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 480;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    setCompressing(true);
    stopStream();

    canvas.toBlob(
      async (blob) => {
        if (!blob) {
          setError('Gagal mengambil gambar dari kamera.');
          setCompressing(false);
          return;
        }
        try {
          const compressed = await compressPrayerPhoto(blob);
          onCapture(compressed);
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Gagal mengompresi foto.');
        } finally {
          setCompressing(false);
        }
      },
      'image/jpeg',
      0.85
    );
  };

  const previewUrl = value?.dataUrl ?? existingPhotoUrl ?? null;

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-bold text-[#0A3D4D]">
          Foto Bersama Imam {required ? '(Wajib Kamera Langsung)' : '(Opsional)'}
        </span>
        {value && (
          <span className="text-xs font-extrabold text-[#0B5D47] tabular-nums">
            {(value.sizeBytes / 1024).toFixed(1)} KB · {value.width}×{value.height}px
          </span>
        )}
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={(e) => void handleFileChange(e)}
        className="sr-only"
        aria-label="Ambil foto langsung dari kamera"
      />

      {liveMode ? (
        <div className="rounded-[24px] clay-in p-3 flex flex-col gap-3">
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className="w-full max-h-64 rounded-[18px] bg-[#06323F] object-cover"
          />
          <div className="flex items-center justify-between gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={stopStream}
              leftIcon={<X className="w-4 h-4" aria-hidden="true" />}
            >
              Batal
            </Button>
            <Button
              variant="yellow"
              size="sm"
              onClick={() => void snapLiveFrame()}
              leftIcon={<Camera className="w-4 h-4" aria-hidden="true" />}
            >
              Jepret Foto
            </Button>
          </div>
        </div>
      ) : previewUrl ? (
        <div className="rounded-[24px] clay-in p-3 flex flex-col gap-3">
          <img
            src={previewUrl}
            alt="Foto bukti berjamaah bersama imam"
            className="w-full max-h-56 object-cover rounded-[18px]"
            referrerPolicy="no-referrer"
          />
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0B5D47]">
              <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              {value
                ? `Diambil ${formatTanggalWaktuId(value.capturedAt)}`
                : 'Foto tersimpan sebelumnya'}
            </span>
            <Button
              variant="surface"
              size="sm"
              loading={compressing}
              onClick={() => fileInputRef.current?.click()}
              leftIcon={<RefreshCw className="w-4 h-4" aria-hidden="true" />}
            >
              Ambil Ulang
            </Button>
          </div>
        </div>
      ) : (
        <div className="rounded-[24px] clay-in p-4 flex flex-col items-center text-center gap-3">
          <p className="text-xs font-semibold text-[#3F6B78]">
            Foto hanya boleh diambil langsung dari kamera (tidak dari galeri) dan otomatis dikompresi maksimal 40 KB.
          </p>
          <div className="flex items-center justify-center gap-2 flex-wrap">
            <Button
              variant="yellow"
              size="sm"
              loading={compressing}
              onClick={() => fileInputRef.current?.click()}
              leftIcon={<Camera className="w-4 h-4" aria-hidden="true" />}
            >
              Ambil Foto Kamera
            </Button>
            <Button
              variant="surface"
              size="sm"
              onClick={() => void startLiveCamera()}
              leftIcon={<Video className="w-4 h-4" aria-hidden="true" />}
            >
              Kamera Langsung
            </Button>
          </div>
        </div>
      )}

      {error && <p className="text-xs font-bold text-[#9F1D2E]">{error}</p>}
    </div>
  );
}
