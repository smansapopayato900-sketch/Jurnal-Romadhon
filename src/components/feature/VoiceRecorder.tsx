import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Mic, Play, RotateCcw, Square } from 'lucide-react';
import {
  createVoiceRecorder,
  getSupportedAudioMimeType,
  MAX_MEMORIZATION_SECONDS,
  RecordedAudioResult,
} from '../../lib/audio';
import { Button } from '../ui/Button';

interface VoiceRecorderProps {
  value: RecordedAudioResult | null;
  onChange: (result: RecordedAudioResult | null) => void;
}

function formatTimer(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function VoiceRecorder({ value, onChange }: VoiceRecorderProps) {
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [detectedMime, setDetectedMime] = useState<string>(() => getSupportedAudioMimeType());

  const controllerRef = useRef<Awaited<ReturnType<typeof createVoiceRecorder>> | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    if (!value) {
      setAudioUrl(null);
      return;
    }
    const url = URL.createObjectURL(value.blob);
    setAudioUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [value]);

  useEffect(() => {
    return () => {
      controllerRef.current?.cleanup();
    };
  }, []);

  const handleStart = async () => {
    setError(null);
    try {
      const ctrl = await createVoiceRecorder(
        (sec) => setElapsed(sec),
        (autoResult) => {
          controllerRef.current = null;
          setRecording(false);
          onChange(autoResult);
        }
      );
      controllerRef.current = ctrl;
      setDetectedMime(ctrl.mimeType);
      setElapsed(0);
      setRecording(true);
      ctrl.start();
    } catch (err) {
      setRecording(false);
      setError(err instanceof Error ? err.message : 'Gagal memulai mikrofon.');
    }
  };

  const handleStop = async () => {
    if (!controllerRef.current) return;
    const ctrl = controllerRef.current;
    controllerRef.current = null;
    const result = await ctrl.stop();
    setRecording(false);
    onChange(result);
  };

  const handleReplay = () => {
    if (!audioRef.current) return;
    audioRef.current.currentTime = 0;
    void audioRef.current.play();
  };

  const remaining = Math.max(0, MAX_MEMORIZATION_SECONDS - elapsed);
  const progressPct = recording
    ? Math.min(100, Math.round((elapsed / MAX_MEMORIZATION_SECONDS) * 100))
    : value
      ? Math.min(100, Math.round((value.durationSec / MAX_MEMORIZATION_SECONDS) * 100))
      : 0;

  const activeMime = value?.mimeType ?? detectedMime;
  const formatLabel = activeMime.includes('mp4')
    ? 'AAC/MP4 (Fallback iOS)'
    : 'WebM Opus Mono · 24 kbps';

  return (
    <div className="rounded-[24px] clay-in p-4 flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2">
          {recording && (
            <span className="w-2.5 h-2.5 rounded-full bg-[#9F1D2E] animate-pulse shrink-0" />
          )}
          <span className="text-sm font-bold text-[#0A3D4D]">Rekam Suara Setoran</span>
        </div>
        <span className="text-xs font-extrabold text-[#0A3D4D] tabular-nums">
          {recording
            ? `${formatTimer(elapsed)} · Sisa ${formatTimer(remaining)}`
            : value
              ? `Durasi ${formatTimer(value.durationSec)} (${(value.blob.size / 1024).toFixed(1)} KB)`
              : `Batas ${formatTimer(MAX_MEMORIZATION_SECONDS)} · Sisa ${formatTimer(MAX_MEMORIZATION_SECONDS)}`}
        </span>
      </div>

      {/* Bilah progres batas maksimal 90 detik */}
      <div className="w-full h-2.5 rounded-full bg-[#F4FDFE] overflow-hidden p-0.5">
        <div
          className={`h-full rounded-full transition-all duration-200 ${
            recording && remaining <= 15 ? 'bg-[#9F1D2E]' : recording ? 'clay-yellow' : 'clay-cyan'
          }`}
          style={{ width: `${progressPct}%` }}
        />
      </div>

      {value && audioUrl && !recording ? (
        <div className="flex flex-col gap-3">
          <audio ref={audioRef} controls src={audioUrl} className="w-full" />
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="text-[11px] font-bold text-[#3F6B78]">{formatLabel}</span>
            <div className="flex items-center gap-2">
              <Button
                variant="cyan"
                size="sm"
                onClick={handleReplay}
                leftIcon={<Play className="w-4 h-4" aria-hidden="true" />}
              >
                Putar Ulang
              </Button>
              <Button
                variant="surface"
                size="sm"
                onClick={() => {
                  setElapsed(0);
                  onChange(null);
                }}
                leftIcon={<RotateCcw className="w-4 h-4" aria-hidden="true" />}
              >
                Ulangi
              </Button>
            </div>
          </div>
        </div>
      ) : (
        <div className="flex flex-col items-center justify-center gap-2.5 py-2">
          {!recording ? (
            <Button
              variant="yellow"
              onClick={() => void handleStart()}
              leftIcon={<Mic className="w-4 h-4" aria-hidden="true" />}
            >
              Mulai Merekam
            </Button>
          ) : (
            <Button
              variant="danger"
              onClick={() => void handleStop()}
              leftIcon={<Square className="w-4 h-4" aria-hidden="true" />}
            >
              Hentikan ({formatTimer(remaining)})
            </Button>
          )}
          <span className="text-[11px] font-semibold text-[#3F6B78]">
            Format: {formatLabel} · Maksimal 90 detik otomatis berhenti
          </span>
        </div>
      )}

      {error && (
        <div className="rounded-[16px] bg-[#FDE8EA] text-[#9F1D2E] px-3.5 py-2.5 text-xs font-bold flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}
    </div>
  );
}
