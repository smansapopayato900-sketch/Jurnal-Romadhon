import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Award,
  CheckCircle2,
  Clock,
  Info,
  MessageSquare,
  Mic,
  Send,
  Trash2,
  Volume2,
  WifiOff,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { VoiceRecorder } from '../../components/feature/VoiceRecorder';
import { AppShell } from '../../components/layout/AppShell';
import { TopBar } from '../../components/layout/TopBar';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Chip, ChipTone } from '../../components/ui/Chip';
import { EmptyState } from '../../components/ui/EmptyState';
import { Input } from '../../components/ui/Input';
import { Skeleton } from '../../components/ui/Skeleton';
import { useAsync } from '../../hooks/useAsync';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { RecordedAudioResult } from '../../lib/audio';
import {
  formatTanggalId,
  formatTanggalWaktuId,
  formatWaktuSingkat,
  getTodayReportDate,
} from '../../lib/dates';
import { getSurahByNumber, QURAN_SURAHS } from '../../lib/quranData';
import {
  memorizationService,
  prayerReportService,
  quranReportService,
  storageService,
} from '../../services';
import { MemorizationGrade, MemorizationSubmission } from '../../types';

function formatDuration(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return m > 0 ? `${m}m ${String(s).padStart(2, '0')}d` : `${s} detik`;
}

function getGradeBadge(
  item: MemorizationSubmission
): { label: string; tone: ChipTone } {
  if (item.queued_offline) {
    return { label: 'Antrean Luring', tone: 'yellow' };
  }
  if (item.review_status === 'menunggu') {
    return { label: 'Menunggu', tone: 'yellow' };
  }
  const map: Record<MemorizationGrade, { label: string; tone: ChipTone }> = {
    lancar: { label: 'Lancar', tone: 'success' },
    perlu_diulang: { label: 'Perlu diulang', tone: 'yellow' },
    belum_lancar: { label: 'Belum lancar', tone: 'danger' },
  };
  if (item.grade && map[item.grade]) {
    return map[item.grade];
  }
  return { label: 'Dinilai', tone: 'cyan' };
}

export function StudentMemorizationPage() {
  const { user, logout } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const todayDate = getTodayReportDate();

  const [surahQuery, setSurahQuery] = useState('');
  const [surahNo, setSurahNo] = useState<number>(78); // An-Naba sebagai default awal
  const [ayahFrom, setAyahFrom] = useState<string>('1');
  const [ayahTo, setAyahTo] = useState<string>('10');
  const [recordedAudio, setRecordedAudio] = useState<RecordedAudioResult | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [previewId, setPreviewId] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [loadingPreviewId, setLoadingPreviewId] = useState<string | null>(null);

  const pageAsync = useAsync(async () => {
    if (!user) throw new Error('Pengguna tidak ditemukan');
    const season = await prayerReportService.getActiveSeason();
    const [target, submissions] = await Promise.all([
      quranReportService.getStudentTarget(user.id),
      memorizationService.getStudentSubmissions(user.id, season.id),
    ]);
    return { season, target, submissions };
  }, [user?.id, todayDate]);

  const data = pageAsync.data;

  useEffect(() => {
    const onSynced = () => void pageAsync.reload();
    window.addEventListener('jr-offline-synced', onSynced);
    return () => {
      window.removeEventListener('jr-offline-synced', onSynced);
      if (previewUrl && previewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl, pageAsync.reload]);

  const filteredSurahs = useMemo(() => {
    const q = surahQuery.trim().toLowerCase();
    if (!q) return QURAN_SURAHS;
    return QURAN_SURAHS.filter(
      (s) => s.name.toLowerCase().includes(q) || String(s.number) === q
    );
  }, [surahQuery]);

  const selectedSurah = getSurahByNumber(surahNo) ?? QURAN_SURAHS[0];

  const ayahValidationError = useMemo(() => {
    const fromNum = Number(ayahFrom);
    const toNum = Number(ayahTo);
    if (!ayahFrom.trim() || !ayahTo.trim()) {
      return 'Masukkan nomor ayat awal dan ayat akhir.';
    }
    if (!Number.isInteger(fromNum) || !Number.isInteger(toNum)) {
      return 'Nomor ayat harus berupa bilangan bulat.';
    }
    if (fromNum < 1 || fromNum > selectedSurah.ayahCount) {
      return `Ayat awal harus antara 1 sampai ${selectedSurah.ayahCount} untuk ${selectedSurah.name}.`;
    }
    if (toNum < fromNum || toNum > selectedSurah.ayahCount) {
      return `Ayat akhir harus antara ${fromNum} sampai ${selectedSurah.ayahCount}.`;
    }
    return null;
  }, [ayahFrom, ayahTo, selectedSurah]);

  const stats = useMemo(() => {
    const list = data?.submissions ?? [];
    const passedAyat = list
      .filter((s) => s.review_status === 'dinilai' && s.grade === 'lancar')
      .reduce((acc, s) => acc + (s.ayah_to - s.ayah_from + 1), 0);
    const pendingCount = list.filter((s) => s.review_status === 'menunggu').length;
    const targetAyat = data?.target.hafalan_target_ayat ?? 30;
    const pct = Math.min(100, Math.round((passedAyat / Math.max(1, targetAyat)) * 100));
    return {
      totalCount: list.length,
      passedAyat,
      pendingCount,
      targetAyat,
      pct,
    };
  }, [data]);

  const handleSurahChange = (nextNo: number) => {
    const info = getSurahByNumber(nextNo);
    setSurahNo(nextNo);
    if (info) {
      setAyahFrom('1');
      setAyahTo(String(Math.min(10, info.ayahCount)));
    }
    setFormError(null);
  };

  const handleToggleAudioPreview = async (item: MemorizationSubmission) => {
    if (!item.audio_path) return;
    if (previewId === item.id) {
      if (previewUrl && previewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(previewUrl);
      }
      setPreviewId(null);
      setPreviewUrl(null);
      return;
    }

    setLoadingPreviewId(item.id);
    try {
      if (previewUrl && previewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(previewUrl);
      }
      const url = await storageService.getSignedUrl('voice-notes', item.audio_path);
      if (!url) {
        showToast({
          variant: 'info',
          title: 'Audio belum tersedia',
          description: 'Rekaman contoh mode simulasi tidak memiliki berkas suara.',
        });
        setPreviewId(null);
        setPreviewUrl(null);
        return;
      }
      setPreviewId(item.id);
      setPreviewUrl(url);
    } finally {
      setLoadingPreviewId(null);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!user || !data) return;
    setFormError(null);

    if (ayahValidationError) {
      setFormError(ayahValidationError);
      return;
    }
    if (!recordedAudio) {
      setFormError('Rekam suara setoran hafalan terlebih dahulu sebelum mengirim.');
      return;
    }

    setSubmitting(true);
    try {
      const created = await memorizationService.submitMemorization({
        student_id: user.id,
        season_id: data.season.id,
        report_date: todayDate,
        surah_no: selectedSurah.number,
        ayah_from: Number(ayahFrom),
        ayah_to: Number(ayahTo),
        audio_blob: recordedAudio.blob,
        duration_sec: recordedAudio.durationSec,
      });

      showToast({
        variant: created.queued_offline ? 'info' : 'success',
        title: created.queued_offline
          ? 'Setoran hafalan disimpan sementara (Luring)'
          : 'Setoran hafalan terkirim',
        description: created.queued_offline
          ? `${selectedSurah.name} ayat ${ayahFrom}-${ayahTo} masuk antrean IndexedDB dan akan dikirim otomatis saat online.`
          : `${selectedSurah.name} ayat ${ayahFrom}-${ayahTo} menunggu penilaian wali.`,
      });
      setRecordedAudio(null);
      await pageAsync.reload();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal mengirim setoran hafalan.';
      setFormError(msg);
      showToast({ variant: 'error', title: 'Gagal mengirim', description: msg });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppShell>
      <div className="flex flex-col gap-5">
        <TopBar
          greeting="Setoran Hafalan Al-Qur’an"
          subtitle={`Musim ${data?.season.hijri_year ?? 'Ramadhan'} · ${formatTanggalId(todayDate)}`}
          onLogout={() => void logout().then(() => navigate('/masuk'))}
        />

        {pageAsync.loading && !data ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <Skeleton className="h-36 lg:col-span-12 rounded-[32px]" />
            <Skeleton className="h-80 lg:col-span-6 rounded-[32px]" />
            <Skeleton className="h-80 lg:col-span-6 rounded-[32px]" />
          </div>
        ) : pageAsync.error ? (
          <Card tone="surface" className="flex flex-col items-start gap-3">
            <p className="text-sm font-bold text-[#9F1D2E]">{pageAsync.error}</p>
            <Button variant="cyan" size="sm" onClick={() => void pageAsync.reload()}>
              Muat Ulang
            </Button>
          </Card>
        ) : data ? (
          <>
            {/* Ringkasan Target Hafalan */}
            <Card tone="cyan" padding="md" className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <div className="w-12 h-12 rounded-[18px] clay-yellow flex items-center justify-center shrink-0">
                  <Award className="w-6 h-6 text-[#06323F]" aria-hidden="true" />
                </div>
                <div>
                  <h2 className="font-display text-lg sm:text-xl font-bold text-[#06323F]">
                    Target Hafalan: {stats.passedAyat} / {stats.targetAyat} Ayat Lancar
                  </h2>
                  <p className="text-xs font-semibold text-[#06323F] mt-0.5">
                    {stats.totalCount} total setoran dikirim · {stats.pendingCount} menunggu penilaian wali
                  </p>
                </div>
              </div>

              <div className="w-full sm:w-56">
                <div className="flex items-center justify-between text-xs font-extrabold text-[#06323F] mb-1 tabular-nums">
                  <span>Progres Target</span>
                  <span>{stats.pct}%</span>
                </div>
                <div className="w-full h-3.5 rounded-full bg-[#F4FDFE] overflow-hidden p-0.5">
                  <div
                    className="h-full rounded-full clay-yellow transition-all duration-300"
                    style={{ width: `${Math.max(4, stats.pct)}%` }}
                  />
                </div>
              </div>
            </Card>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              {/* Form Kirim Setoran Hafalan */}
              <Card tone="surface" className="lg:col-span-6 flex flex-col gap-4">
                <div className="flex items-center gap-2">
                  <Mic className="w-5 h-5 text-[#0A3D4D]" aria-hidden="true" />
                  <h2 className="font-display text-xl font-bold text-[#0A3D4D]">
                    Kirim Setoran Baru
                  </h2>
                </div>

                <form onSubmit={(e) => void handleSubmit(e)} className="flex flex-col gap-4">
                  <div className="flex flex-col gap-2">
                    <Input
                      label="Cari Surah (Opsional)"
                      value={surahQuery}
                      onChange={(e) => setSurahQuery(e.target.value)}
                      placeholder="Ketik nama atau nomor surah, mis. An-Naba atau 78"
                    />

                    <div className="flex flex-col gap-1.5">
                      <label htmlFor="hafalan-surah" className="text-sm font-bold text-[#0A3D4D] px-1">
                        Pilih Surah (114 Surah)
                      </label>
                      <select
                        id="hafalan-surah"
                        value={surahNo}
                        onChange={(e) => handleSurahChange(Number(e.target.value))}
                        className="w-full min-h-[46px] px-4 py-2.5 rounded-[18px] clay-in text-[#0A3D4D] font-semibold text-sm"
                      >
                        {filteredSurahs.length === 0 ? (
                          <option value={surahNo}>
                            {selectedSurah.number}. {selectedSurah.name} ({selectedSurah.ayahCount} ayat)
                          </option>
                        ) : (
                          filteredSurahs.map((s) => (
                            <option key={s.number} value={s.number}>
                              {s.number}. {s.name} ({s.ayahCount} ayat)
                            </option>
                          ))
                        )}
                      </select>
                      <p className="text-xs font-bold text-[#3F6B78] px-1">
                        Surah terpilih: {selectedSurah.name} · Maksimal {selectedSurah.ayahCount} ayat
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <Input
                      label="Dari Ayat"
                      type="number"
                      min={1}
                      max={selectedSurah.ayahCount}
                      value={ayahFrom}
                      onChange={(e) => setAyahFrom(e.target.value)}
                      required
                    />
                    <Input
                      label="Sampai Ayat"
                      type="number"
                      min={1}
                      max={selectedSurah.ayahCount}
                      value={ayahTo}
                      onChange={(e) => setAyahTo(e.target.value)}
                      required
                    />
                  </div>

                  {ayahValidationError && (
                    <div className="rounded-[18px] bg-[#FDE8EA] text-[#9F1D2E] px-4 py-2.5 text-xs font-bold">
                      {ayahValidationError}
                    </div>
                  )}

                  <VoiceRecorder value={recordedAudio} onChange={setRecordedAudio} />

                  <div className="rounded-[18px] bg-[#FFE9A8] px-4 py-3 text-xs font-bold text-[#06323F] flex items-start gap-2">
                    <Info className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>
                      Audio setoran diunggah hemat kuota dan akan otomatis dihapus setelah dinilai oleh wali kelas.
                    </span>
                  </div>

                  {formError && (
                    <div className="rounded-[18px] bg-[#FDE8EA] text-[#9F1D2E] px-4 py-3 text-xs font-bold">
                      {formError}
                    </div>
                  )}

                  <div className="flex justify-end">
                    <Button
                      type="submit"
                      variant="yellow"
                      loading={submitting}
                      disabled={Boolean(ayahValidationError) || !recordedAudio}
                      leftIcon={<Send className="w-4 h-4" aria-hidden="true" />}
                    >
                      Kirim Setoran
                    </Button>
                  </div>
                </form>
              </Card>

              {/* Riwayat Setoran Hafalan */}
              <Card tone="surface" className="lg:col-span-6 flex flex-col gap-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <h2 className="font-display text-xl font-bold text-[#0A3D4D]">
                    Riwayat Setoran Hafalan
                  </h2>
                  <Chip tone="cyan">{data.submissions.length} setoran</Chip>
                </div>

                {data.submissions.length === 0 ? (
                  <EmptyState
                    icon={<Mic className="w-6 h-6" aria-hidden="true" />}
                    title="Belum ada setoran hafalan"
                    description="Pilih surah dan rentang ayat, lalu rekam suara setoran Anda pada formulir di samping."
                  />
                ) : (
                  <div className="flex flex-col gap-3 max-h-[680px] overflow-y-auto pr-1">
                    {data.submissions.map((item) => {
                      const surah = getSurahByNumber(item.surah_no);
                      const badge = getGradeBadge(item);
                      const isDeleted =
                        !item.queued_offline &&
                        (item.review_status === 'dinilai' ||
                          Boolean(item.audio_deleted_at) ||
                          !item.audio_path);

                      return (
                        <div
                          key={item.id}
                          className="rounded-[24px] bg-[#E8F8FB] p-4 flex flex-col gap-2.5"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <h3 className="font-display text-base font-bold text-[#0A3D4D]">
                                {surah ? `${surah.number}. ${surah.name}` : `Surah ${item.surah_no}`}
                              </h3>
                              <p className="text-xs font-extrabold text-[#3F6B78] tabular-nums">
                                Ayat {item.ayah_from} - {item.ayah_to} ({item.ayah_to - item.ayah_from + 1} ayat)
                              </p>
                            </div>
                            <Chip tone={badge.tone}>{badge.label}</Chip>
                          </div>

                          <div className="flex items-center gap-3 flex-wrap text-xs font-bold text-[#3F6B78] tabular-nums">
                            <span className="inline-flex items-center gap-1">
                              <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                              Durasi {formatDuration(item.duration_sec)}
                            </span>
                            <span>
                              {formatTanggalId(item.report_date, false)} ·{' '}
                              {formatWaktuSingkat(item.created_at)}
                            </span>
                          </div>

                          {item.reviewer_note && (
                            <div className="rounded-[16px] bg-[#F4FDFE] px-3.5 py-2.5 text-xs font-semibold text-[#0A3D4D] flex items-start gap-2">
                              <MessageSquare
                                className="w-4 h-4 text-[#0A3D4D] shrink-0 mt-0.5"
                                aria-hidden="true"
                              />
                              <div>
                                <span className="font-extrabold">Catatan wali: </span>
                                <span>{item.reviewer_note}</span>
                              </div>
                            </div>
                          )}

                          {item.queued_offline ? (
                            <div className="rounded-[16px] bg-[#FFE9A8] px-3 py-2 text-[11px] font-bold text-[#06323F] flex items-center gap-1.5">
                              <WifiOff className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                              <span>
                                Audio & data setoran tersimpan di perangkat. Akan dikirim otomatis saat terhubung ke internet.
                              </span>
                            </div>
                          ) : isDeleted ? (
                            <div className="rounded-[16px] bg-[#F4FDFE] px-3 py-2 text-[11px] font-bold text-[#3F6B78] flex items-center gap-1.5">
                              <Trash2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                              <span>
                                Audio dihapus setelah dinilai
                                {item.audio_deleted_at
                                  ? ` (${formatTanggalWaktuId(item.audio_deleted_at)})`
                                  : ''}
                              </span>
                            </div>
                          ) : (
                            <div className="flex flex-col gap-2">
                              <div className="flex items-center justify-between gap-2 flex-wrap">
                                <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#0A3D4D]">
                                  <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                                  Audio tersimpan menunggu penilaian wali
                                </span>
                                <Button
                                  variant="surface"
                                  size="sm"
                                  loading={loadingPreviewId === item.id}
                                  onClick={() => void handleToggleAudioPreview(item)}
                                  leftIcon={<Volume2 className="w-3.5 h-3.5" aria-hidden="true" />}
                                >
                                  {previewId === item.id ? 'Tutup Audio' : 'Dengarkan'}
                                </Button>
                              </div>
                              {previewId === item.id && previewUrl && (
                                <audio controls src={previewUrl} className="w-full" />
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </Card>
            </div>
          </>
        ) : null}
      </div>
    </AppShell>
  );
}
