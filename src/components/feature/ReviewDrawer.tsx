import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  MessageSquare,
  RotateCcw,
  Trash2,
  XCircle,
  ZoomIn,
} from 'lucide-react';
import { formatTanggalId, formatTanggalWaktuId } from '../../lib/dates';
import { getSurahByNumber } from '../../lib/quranData';
import { isValidSvgSignaturePath } from '../../lib/signature';
import { storageService } from '../../services';
import { MemorizationGrade, ReviewQueueItem } from '../../types';
import { Button } from '../ui/Button';
import { Chip, ChipTone } from '../ui/Chip';
import { Modal } from '../ui/Modal';

interface ReviewDrawerProps {
  item: ReviewQueueItem | null;
  onClose: () => void;
  onApprovePrayer: (reportId: string, note?: string) => Promise<void>;
  onRejectPrayer: (reportId: string, note: string) => Promise<void>;
  onGradeMemorization: (
    submissionId: string,
    grade: MemorizationGrade,
    note: string
  ) => Promise<void>;
}

const PRAYER_STATUS_TEXT: Record<string, string> = {
  jamaah_masjid: 'Berjamaah di Masjid',
  jamaah_rumah: 'Berjamaah di Rumah',
  munfarid: 'Sendirian (Munfarid)',
  tidak: 'Tidak Sholat',
};

const ABSENCE_TEXT: Record<string, string> = {
  haid: 'Haid',
  sakit: 'Sakit',
  safar: 'Safar (Perjalanan)',
  lainnya: 'Alasan lainnya',
};

const GRADE_LABEL: Record<MemorizationGrade, { label: string; tone: ChipTone }> = {
  lancar: { label: 'Lancar', tone: 'success' },
  perlu_diulang: { label: 'Perlu diulang', tone: 'yellow' },
  belum_lancar: { label: 'Belum lancar', tone: 'danger' },
};

function getHeaderChip(item: ReviewQueueItem): { label: string; tone: ChipTone } {
  if (item.review_status === 'menunggu') {
    return { label: 'Menunggu Periksa', tone: 'yellow' };
  }
  if (item.kind === 'prayer') {
    if (item.review_status === 'disetujui') return { label: 'Disetujui', tone: 'success' };
    if (item.review_status === 'ditolak') return { label: 'Ditolak', tone: 'danger' };
  }
  if (item.kind === 'memorization' && item.memorization_submission?.grade) {
    return GRADE_LABEL[item.memorization_submission.grade];
  }
  return { label: 'Sudah Diverifikasi', tone: 'success' };
}

export function ReviewDrawer({
  item,
  onClose,
  onApprovePrayer,
  onRejectPrayer,
  onGradeMemorization,
}: ReviewDrawerProps) {
  const [signedUrl, setSignedUrl] = useState<string | null>(null);
  const [loadingMedia, setLoadingMedia] = useState(false);
  const [zoomed, setZoomed] = useState(false);
  const [note, setNote] = useState('');
  const [grade, setGrade] = useState<MemorizationGrade>('lancar');
  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    setNote('');
    setFormError(null);
    setZoomed(false);
    setSignedUrl(null);
    setPlaybackRate(1);
    if (!item) return;

    let active = true;
    let createdBlobUrl: string | null = null;

    const loadUrl = async () => {
      if (item.kind === 'prayer' && item.prayer_report?.photo_path) {
        setLoadingMedia(true);
        try {
          const url = await storageService.getSignedUrl(
            'proof-photos',
            item.prayer_report.photo_path
          );
          if (url && url.startsWith('blob:')) createdBlobUrl = url;
          if (active) setSignedUrl(url);
        } finally {
          if (active) setLoadingMedia(false);
        }
      } else if (item.kind === 'memorization' && item.memorization_submission?.audio_path) {
        setLoadingMedia(true);
        try {
          const url = await storageService.getSignedUrl(
            'voice-notes',
            item.memorization_submission.audio_path
          );
          if (url && url.startsWith('blob:')) createdBlobUrl = url;
          if (active) setSignedUrl(url);
        } finally {
          if (active) setLoadingMedia(false);
        }
      }
    };

    void loadUrl();
    return () => {
      active = false;
      if (createdBlobUrl) {
        URL.revokeObjectURL(createdBlobUrl);
      }
    };
  }, [item]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = playbackRate;
    }
  }, [playbackRate, signedUrl]);

  if (!item) return null;

  const pr = item.prayer_report;
  const mem = item.memorization_submission;
  const isPending = item.review_status === 'menunggu';
  const headerChip = getHeaderChip(item);
  const memSurah = mem ? getSurahByNumber(mem.surah_no) : undefined;

  const handleApprove = async () => {
    if (!pr) return;
    setSubmitting(true);
    setFormError(null);
    try {
      await onApprovePrayer(pr.id, note);
      onClose();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal menyetujui laporan.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReject = async (prefix?: string) => {
    if (!pr) return;
    if (!note.trim()) {
      setFormError('Catatan untuk siswa wajib diisi saat menolak atau meminta ulang.');
      return;
    }
    const finalNote =
      prefix && !note.trim().startsWith(prefix) ? `${prefix}: ${note.trim()}` : note.trim();
    setSubmitting(true);
    setFormError(null);
    try {
      await onRejectPrayer(pr.id, finalNote);
      onClose();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal memperbarui laporan.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleGrade = async () => {
    if (!mem) return;
    setSubmitting(true);
    setFormError(null);
    try {
      await onGradeMemorization(mem.id, grade, note);
      onClose();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal menyimpan nilai hafalan.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal open={Boolean(item)} onClose={onClose} title={`Periksa ${item.label}`} maxWidthClass="max-w-xl">
      <div className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div>
            <p className="font-display text-lg font-bold text-[#0A3D4D]">{item.student_name}</p>
            <p className="text-xs font-semibold text-[#3F6B78]">
              {item.class_name} · {formatTanggalId(item.report_date)} · Dikirim{' '}
              {formatTanggalWaktuId(item.submitted_at)}
            </p>
          </div>
          <Chip tone={headerChip.tone}>{headerChip.label}</Chip>
        </div>

        {/* Peringatan satu kali sebelum menyetujui / menilai */}
        {isPending && (
          <div className="rounded-[20px] bg-[#FFE9A8] px-4 py-3 text-xs font-bold text-[#06323F] flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              Bukti akan dihapus setelah Anda menyetujui. Data penilaian tetap tersimpan.
            </span>
          </div>
        )}

        {pr && (
          <div className="flex flex-col gap-3">
            <div className="rounded-[20px] bg-[#E8F8FB] p-4 grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
              <div>
                <p className="text-xs font-bold text-[#3F6B78]">Pelaksanaan</p>
                <p className="font-bold text-[#0A3D4D] mt-0.5">
                  {PRAYER_STATUS_TEXT[pr.status] ?? pr.status}
                </p>
              </div>
              <div>
                <p className="text-xs font-bold text-[#3F6B78]">
                  {pr.status === 'tidak' ? 'Alasan' : 'Nama Imam'}
                </p>
                <p className="font-bold text-[#0A3D4D] mt-0.5">
                  {pr.status === 'tidak'
                    ? ABSENCE_TEXT[pr.absence_reason ?? ''] ?? 'Tidak diisi'
                    : pr.imam_name || 'Tidak diisi'}
                </p>
              </div>
            </div>

            {pr.proof_deleted_at ? (
              <div className="rounded-[20px] bg-[#E8F8FB] px-4 py-3 text-xs font-bold text-[#3F6B78] flex items-center gap-2">
                <Trash2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Bukti telah dihapus pada {formatTanggalWaktuId(pr.proof_deleted_at)}.</span>
              </div>
            ) : loadingMedia ? (
              <div className="h-44 rounded-[22px] bg-[#CEF3F8] animate-pulse" />
            ) : signedUrl ? (
              <div className="flex flex-col gap-2">
                <div className="relative rounded-[22px] overflow-auto max-h-80 bg-[#E8F8FB]">
                  <img
                    src={signedUrl}
                    alt="Foto bukti sholat berjamaah"
                    className={`transition-all ${
                      zoomed ? 'w-[145%] max-w-none cursor-zoom-out' : 'w-full max-h-60 object-contain cursor-zoom-in'
                    }`}
                    onClick={() => setZoomed((z) => !z)}
                    referrerPolicy="no-referrer"
                  />
                  <button
                    type="button"
                    aria-pressed={zoomed}
                    onClick={() => setZoomed((z) => !z)}
                    className="sticky bottom-3 float-right mr-3 mb-3 min-h-[44px] px-4 py-2 rounded-full clay text-xs font-bold text-[#0A3D4D] flex items-center gap-1.5 cursor-pointer"
                  >
                    <ZoomIn className="w-4 h-4" aria-hidden="true" />
                    {zoomed ? 'Perkecil' : 'Perbesar'}
                  </button>
                </div>
                {pr.captured_at && (
                  <p className="text-xs text-[#3F6B78] font-semibold">
                    Waktu pengambilan foto: {formatTanggalWaktuId(pr.captured_at)}
                  </p>
                )}
              </div>
            ) : null}

            {isValidSvgSignaturePath(pr.signature_data) && (
              <div className="rounded-[22px] clay-in p-3">
                <p className="text-xs font-bold text-[#3F6B78] mb-2">Tanda Tangan Imam (SVG)</p>
                <svg
                  viewBox="0 0 300 120"
                  role="img"
                  aria-label="Tanda tangan imam"
                  className="w-full h-24 bg-[#F4FDFE] rounded-[16px]"
                >
                  <path
                    d={pr.signature_data ?? ''}
                    fill="none"
                    stroke="#0A3D4D"
                    strokeWidth="3"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </div>
            )}

            {!isPending && (
              <div className="rounded-[20px] bg-[#E8F8FB] p-4 flex flex-col gap-1.5 text-xs">
                <p className="font-extrabold text-[#0A3D4D]">
                  Keputusan Wali: {pr.review_status === 'disetujui' ? 'Disetujui' : 'Ditolak'}
                  {pr.reviewed_at ? ` · ${formatTanggalWaktuId(pr.reviewed_at)}` : ''}
                </p>
                {pr.reviewer_note && (
                  <p className="font-semibold text-[#3F6B78] flex items-start gap-1.5">
                    <MessageSquare className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>Catatan: {pr.reviewer_note}</span>
                  </p>
                )}
              </div>
            )}
          </div>
        )}

        {mem && (
          <div className="flex flex-col gap-3">
            <div className="rounded-[20px] bg-[#E8F8FB] p-4 grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
              <div>
                <p className="text-xs font-bold text-[#3F6B78]">Surah & Ayat</p>
                <p className="font-bold text-[#0A3D4D] mt-0.5">
                  {memSurah ? `${memSurah.number}. ${memSurah.name}` : `Surah ${mem.surah_no}`} (Ayat {mem.ayah_from}-{mem.ayah_to})
                </p>
              </div>
              <div>
                <p className="text-xs font-bold text-[#3F6B78]">Durasi Rekaman</p>
                <p className="font-bold text-[#0A3D4D] mt-0.5 inline-flex items-center gap-1 tabular-nums">
                  <Clock className="w-4 h-4 text-[#3F6B78]" aria-hidden="true" />
                  {mem.duration_sec} detik
                </p>
              </div>
            </div>

            {mem.audio_deleted_at ? (
              <div className="rounded-[20px] bg-[#E8F8FB] px-4 py-3 text-xs font-bold text-[#3F6B78] flex items-center gap-2">
                <Trash2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Bukti telah dihapus pada {formatTanggalWaktuId(mem.audio_deleted_at)}.</span>
              </div>
            ) : loadingMedia ? (
              <div className="h-16 rounded-[20px] bg-[#CEF3F8] animate-pulse" />
            ) : signedUrl ? (
              <div className="rounded-[22px] clay-in p-4 flex flex-col gap-2.5">
                <audio
                  ref={audioRef}
                  controls
                  src={signedUrl}
                  onLoadedMetadata={() => {
                    if (audioRef.current) audioRef.current.playbackRate = playbackRate;
                  }}
                  onPlay={() => {
                    if (audioRef.current) audioRef.current.playbackRate = playbackRate;
                  }}
                  className="w-full"
                />
                <div className="flex items-center gap-2 flex-wrap" role="group" aria-label="Kecepatan putar audio">
                  <span className="text-xs font-bold text-[#3F6B78]">Kecepatan:</span>
                  {[0.75, 1, 1.25, 1.5].map((rate) => (
                    <button
                      key={rate}
                      type="button"
                      aria-pressed={playbackRate === rate}
                      onClick={() => setPlaybackRate(rate)}
                      className={`min-h-[44px] min-w-[44px] px-3.5 py-2 rounded-[14px] text-xs font-bold cursor-pointer ${
                        playbackRate === rate
                          ? 'clay-cyan text-[#06323F]'
                          : 'bg-[#F4FDFE] text-[#3F6B78]'
                      }`}
                    >
                      {rate}x
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="rounded-[20px] bg-[#E8F8FB] px-4 py-3 text-xs font-semibold text-[#3F6B78]">
                Rekaman audio contoh mode mock ({mem.duration_sec} detik).
              </div>
            )}

            {isPending ? (
              <div className="flex flex-col gap-1.5" role="group" aria-label="Penilaian hafalan">
                <span className="text-sm font-bold text-[#0A3D4D]">Penilaian Hafalan</span>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'lancar', label: 'Lancar' },
                      { id: 'perlu_diulang', label: 'Perlu Diulang' },
                      { id: 'belum_lancar', label: 'Belum Lancar' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={grade === opt.id}
                      onClick={() => setGrade(opt.id)}
                      className={`min-h-[44px] px-3 py-2 rounded-[16px] text-xs font-bold cursor-pointer transition-all ${
                        grade === opt.id ? 'clay-yellow text-[#06323F]' : 'bg-[#E8F8FB] text-[#3F6B78]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="rounded-[20px] bg-[#E8F8FB] p-4 flex flex-col gap-1.5 text-xs">
                <p className="font-extrabold text-[#0A3D4D]">
                  Nilai Hafalan: {mem.grade ? GRADE_LABEL[mem.grade].label : 'Dinilai'}
                  {mem.reviewed_at ? ` · ${formatTanggalWaktuId(mem.reviewed_at)}` : ''}
                </p>
                {mem.reviewer_note && (
                  <p className="font-semibold text-[#3F6B78] flex items-start gap-1.5">
                    <MessageSquare className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>Catatan: {mem.reviewer_note}</span>
                  </p>
                )}
              </div>
            )}
          </div>
        )}

        {isPending && (
          <div className="flex flex-col gap-1.5">
            <label htmlFor="reviewer-note" className="text-sm font-bold text-[#0A3D4D]">
              Catatan Wali {pr ? '(Wajib jika menolak / minta ulang)' : '(Opsional)'}
            </label>
            <textarea
              id="reviewer-note"
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Tulis catatan pembinaan atau alasan penolakan..."
              className="w-full rounded-[18px] clay-in p-3 text-sm font-semibold text-[#0A3D4D] placeholder-[#3F6B78]"
            />
          </div>
        )}

        {formError && <p className="text-xs font-bold text-[#9F1D2E]">{formError}</p>}

        {pr && isPending && (
          <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
            <Button
              variant="surface"
              size="sm"
              loading={submitting}
              onClick={() => void handleReject('Minta ulang')}
              leftIcon={<RotateCcw className="w-4 h-4" aria-hidden="true" />}
            >
              Minta ulang
            </Button>
            <Button
              variant="danger"
              size="sm"
              loading={submitting}
              onClick={() => void handleReject()}
              leftIcon={<XCircle className="w-4 h-4" aria-hidden="true" />}
            >
              Tolak
            </Button>
            <Button
              variant="yellow"
              size="sm"
              loading={submitting}
              onClick={() => void handleApprove()}
              leftIcon={<CheckCircle2 className="w-4 h-4" aria-hidden="true" />}
            >
              Setujui
            </Button>
          </div>
        )}

        {mem && isPending && (
          <div className="flex justify-end pt-2">
            <Button
              variant="yellow"
              loading={submitting}
              onClick={() => void handleGrade()}
              leftIcon={<CheckCircle2 className="w-4 h-4" aria-hidden="true" />}
            >
              Simpan Nilai & Hapus Audio
            </Button>
          </div>
        )}
      </div>
    </Modal>
  );
}
