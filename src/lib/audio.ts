export interface RecordedAudioResult {
  blob: Blob;
  durationSec: number;
  mimeType: string;
}

export const MAX_MEMORIZATION_SECONDS = 90;

export function getSupportedAudioMimeType(): string {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
    return '';
  }
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4;codecs=mp4a.40.2',
    'audio/mp4',
    'audio/ogg;codecs=opus',
  ];
  for (const mime of candidates) {
    if (MediaRecorder.isTypeSupported(mime)) {
      return mime;
    }
  }
  return '';
}

function getTargetBitrateForMime(mimeType: string): number {
  if (mimeType.startsWith('audio/mp4')) {
    // Fallback Safari iOS: bitrate rendah agar ukuran file tetap hemat
    return 16000;
  }
  return 24000;
}

function mapMicrophoneError(err: unknown): Error {
  if (err instanceof DOMException || (typeof err === 'object' && err !== null && 'name' in err)) {
    const name = String((err as { name?: string }).name ?? '');
    if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
      return new Error(
        'Izin mikrofon ditolak. Aktifkan izin mikrofon pada peramban Anda lalu coba lagi.'
      );
    }
    if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
      return new Error('Perangkat tidak memiliki mikrofon atau mikrofon tidak terdeteksi.');
    }
    if (name === 'NotReadableError' || name === 'TrackStartError') {
      return new Error('Mikrofon sedang digunakan oleh aplikasi lain atau tidak dapat diakses.');
    }
    if (name === 'SecurityError') {
      return new Error('Akses mikrofon hanya diizinkan melalui koneksi HTTPS yang aman.');
    }
  }
  if (err instanceof Error && err.message) {
    return err;
  }
  return new Error('Gagal mengakses mikrofon perangkat.');
}

async function requestMonoAudioStream(): Promise<MediaStream> {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    throw new Error('Peramban tidak mendukung akses perekaman mikrofon.');
  }

  if (typeof navigator.mediaDevices.enumerateDevices === 'function') {
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      if (devices.length > 0 && !devices.some((d) => d.kind === 'audioinput')) {
        throw new Error('Perangkat tidak memiliki mikrofon atau mikrofon tidak terdeteksi.');
      }
    } catch (err) {
      if (err instanceof Error && err.message.includes('mikrofon')) {
        throw err;
      }
    }
  }

  try {
    return await navigator.mediaDevices.getUserMedia({
      audio: {
        channelCount: 1,
        echoCancellation: true,
        noiseSuppression: true,
      },
    });
  } catch (err) {
    const name =
      typeof err === 'object' && err !== null && 'name' in err
        ? String((err as { name?: string }).name ?? '')
        : '';
    if (name === 'OverconstrainedError' || name === 'ConstraintNotSatisfiedError') {
      try {
        return await navigator.mediaDevices.getUserMedia({ audio: true });
      } catch (fallbackErr) {
        throw mapMicrophoneError(fallbackErr);
      }
    }
    throw mapMicrophoneError(err);
  }
}

function createMediaRecorderInstance(stream: MediaStream, preferredMime: string): MediaRecorder {
  const bitrate = getTargetBitrateForMime(preferredMime);
  const attempts: MediaRecorderOptions[] = [];

  if (preferredMime) {
    attempts.push({ mimeType: preferredMime, audioBitsPerSecond: bitrate });
    attempts.push({ mimeType: preferredMime });
  }
  attempts.push({ audioBitsPerSecond: bitrate });

  for (const options of attempts) {
    try {
      return new MediaRecorder(stream, options);
    } catch {
      // Coba opsi berikutnya jika peramban (mis. Safari iOS) menolak opsi kombinasi
    }
  }
  return new MediaRecorder(stream);
}

export async function createVoiceRecorder(
  onTick?: (elapsedSec: number) => void,
  onAutoStop?: (result: RecordedAudioResult) => void
): Promise<{
  mimeType: string;
  start: () => void;
  stop: () => Promise<RecordedAudioResult>;
  cleanup: () => void;
}> {
  if (typeof MediaRecorder === 'undefined') {
    throw new Error('Peramban Anda tidak mendukung perekaman suara.');
  }

  const stream = await requestMonoAudioStream();
  const preferredMime = getSupportedAudioMimeType();

  let recorder: MediaRecorder;
  try {
    recorder = createMediaRecorderInstance(stream, preferredMime);
  } catch (err) {
    stream.getTracks().forEach((track) => track.stop());
    throw mapMicrophoneError(err);
  }

  const effectiveMime = recorder.mimeType || preferredMime || 'audio/webm';
  const chunks: BlobPart[] = [];
  let startTime = 0;
  let timerId: number | null = null;
  let stopped = false;
  let stoppingPromise: Promise<RecordedAudioResult> | null = null;
  let lastNotifiedSec = -1;

  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) {
      chunks.push(ev.data);
    }
  };

  const cleanup = () => {
    if (timerId !== null) {
      window.clearInterval(timerId);
      timerId = null;
    }
    stream.getTracks().forEach((track) => track.stop());
  };

  const buildResult = (): RecordedAudioResult => {
    const rawSec = startTime > 0 ? Math.round((Date.now() - startTime) / 1000) : 1;
    const durationSec = Math.min(MAX_MEMORIZATION_SECONDS, Math.max(1, rawSec));
    const blob = new Blob(chunks, { type: effectiveMime });
    return { blob, durationSec, mimeType: effectiveMime };
  };

  const stop = (): Promise<RecordedAudioResult> => {
    if (stoppingPromise) return stoppingPromise;

    stoppingPromise = new Promise((resolve) => {
      if (stopped || recorder.state === 'inactive') {
        stopped = true;
        const res = buildResult();
        cleanup();
        resolve(res);
        return;
      }

      recorder.onstop = () => {
        stopped = true;
        const res = buildResult();
        cleanup();
        resolve(res);
      };

      try {
        recorder.stop();
      } catch {
        stopped = true;
        const res = buildResult();
        cleanup();
        resolve(res);
      }
    });

    return stoppingPromise;
  };

  const start = () => {
    startTime = Date.now();
    lastNotifiedSec = 0;
    onTick?.(0);
    recorder.start(500);
    timerId = window.setInterval(() => {
      const elapsed = Math.min(
        MAX_MEMORIZATION_SECONDS,
        Math.floor((Date.now() - startTime) / 1000)
      );
      if (elapsed !== lastNotifiedSec) {
        lastNotifiedSec = elapsed;
        onTick?.(elapsed);
      }
      if (elapsed >= MAX_MEMORIZATION_SECONDS) {
        if (timerId !== null) {
          window.clearInterval(timerId);
          timerId = null;
        }
        void stop().then((res) => {
          onAutoStop?.(res);
        });
      }
    }, 250);
  };

  return { mimeType: effectiveMime, start, stop, cleanup };
}
