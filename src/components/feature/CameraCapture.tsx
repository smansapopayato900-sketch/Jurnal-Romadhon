import { useEffect, useRef, useState } from 'react';
import { Camera, CheckCircle2, RefreshCw, X } from 'lucide-react';
import { formatTanggalWaktuId } from '../../lib/dates';
import { compressPrayerPhoto, CompressedImageResult } from '../../lib/image';
import { Button } from '../ui/Button';

interface CameraCaptureProps {
  existingPhotoUrl?: string | null;
  value: CompressedImageResult | null;
  onCapture: (result: CompressedImageResult | null) => void;
  required?: boolean;
}

/**
 * Foto bukti hanya bisa diambil lewat kamera langsung (getUserMedia).
 * Sengaja TIDAK memakai <input type="file"> karena pemilih galeri/berkas
 * tetap bisa muncul di banyak perangkat walau memakai atribut capture.
 */
export function CameraCapture({
  existingPhotoUrl,
  value,
  onCapture,
  required = false,
}: CameraCaptureProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [compressing, setCompressing] = useState(false);
  const [liveMode, setLiveMode] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [deviceId, setDeviceId] = useState<string>('');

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

  useEffect(() => {
    if (liveMode && videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
    }
  }, [liveMode]);

  const openStream = async (selectedId?: string) => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    const stream = await navigator.mediaDevices.getUserMedia({
      video: selectedId
        ? { deviceId: { exact: selectedId } }
        : { facingMode: { ideal: 'environment' } },
      audio: false,
    });
    streamRef.current = stream;
    if (videoRef.current) {
      videoRef.current.srcObject = stream;
    }
    const activeId = stream.getVideoTracks()[0]?.getSettings().deviceId ?? selectedId ?? '';
    setDeviceId(activeId);
    try {
      const all = await navigator.mediaDevices.enumerateDevices();
      setDevices(all.filter((d) => d.kind === 'videoinput'));
    } catch {
      setDevices([]);
    }
  };

  const handleSwitchCamera = async (id: string) => {
    setError(null);
    try {
      await openStream(id);
    } catch {
      setError('Gagal berpindah kamera. Coba pilih kamera lain.');
    }
  };

  const startLiveCamera = async () => {
    setError(null);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setError(
        'Browser atau perangkat ini tidak mendukung kamera langsung. Buka aplikasi lewat Chrome atau Safari terbaru dengan koneksi HTTPS.'
      );
      return;
    }
    try {
      await openStream();
      setLiveMode(true);
    } catch {
      setError(
        'Izin kamera ditolak atau kamera tidak tersedia. Izinkan akses kamera di pengaturan browser, lalu coba lagi.'
      );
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
            {(value.sizeBytes / 1024).toFixed(1)} KB Â· {value.width}Ã—{value.height}px
          </span>
        )}
      </div>

      {liveMode ? (
        <div className="rounded-[24px] clay-in p-3 flex flex-col gap-3">
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className="w-full max-h-64 rounded-[18px] bg-[#06323F] object-cover"
          />
          <p className="text-xs font-extrabold uppercase text-center text-[#D91F2E] leading-snug">
            Wajib berfoto di dalam masjid. Pastikan bagian masjid terlihat jelas di foto agar dapat dikenali sebagai masjid.
          </p>
          {devices.length > 1 && (
            <select
              aria-label="Pilih kamera"
              value={deviceId}
              onChange={(e) => void handleSwitchCamera(e.target.value)}
              className="min-h-[44px] px-3 py-2 rounded-[14px] bg-[#F4FDFE] text-xs font-bold text-[#0A3D4D]"
            >
              {devices.map((d, i) => (
                <option key={d.deviceId} value={d.deviceId}>
                  {d.label || `Kamera ${i + 1}`}
                </option>
              ))}
            </select>
          )}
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
              onClick={() => void startLiveCamera()}
              leftIcon={<RefreshCw className="w-4 h-4" aria-hidden="true" />}
            >
              Ambil Ulang
            </Button>
          </div>
        </div>
      ) : (
        <div className="rounded-[24px] clay-in p-4 flex flex-col items-center text-center gap-3">
          <p className="text-xs font-semibold text-[#3F6B78]">
            Foto hanya boleh diambil langsung dari kamera (tidak bisa dari galeri) dan otomatis dikompresi maksimal 40 KB.
          </p>
          <Button
            variant="yellow"
            size="sm"
            loading={compressing}
            onClick={() => void startLiveCamera()}
            leftIcon={<Camera className="w-4 h-4" aria-hidden="true" />}
          >
            Buka Kamera
          </Button>
        </div>
      )}

      {error && <p className="text-xs font-bold text-[#9F1D2E]">{error}</p>}
    </div>
  );
}
