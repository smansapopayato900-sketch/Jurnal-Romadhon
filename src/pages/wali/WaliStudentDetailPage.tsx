import { FormEvent, useMemo, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  MessageSquarePlus,
  Mic,
  Printer,
  Send,
  UtensilsCrossed,
} from 'lucide-react';
import { useNavigate, useParams } from 'react-router-dom';
import { AppShell } from '../../components/layout/AppShell';
import { TopBar } from '../../components/layout/TopBar';
import { Avatar } from '../../components/ui/Avatar';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Chip } from '../../components/ui/Chip';
import { EmptyState } from '../../components/ui/EmptyState';
import { Skeleton } from '../../components/ui/Skeleton';
import { useAsync } from '../../hooks/useAsync';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import {
  diffDaysReportDate,
  formatTanggalId,
  formatTanggalWaktuId,
  getTodayReportDate,
} from '../../lib/dates';
import { getSurahByNumber } from '../../lib/quranData';
import { isValidSvgSignaturePath } from '../../lib/signature';
import { prayerReportService, reviewService, statsService } from '../../services';
import {
  FastingReport,
  MemorizationGrade,
  MemorizationSubmission,
  PrayerName,
  PrayerReport,
  PrayerStatus,
  QuranReport,
} from '../../types';

const PRAYER_ORDER: Array<{ key: PrayerName; label: string }> = [
  { key: 'subuh', label: 'Subuh' },
  { key: 'dzuhur', label: 'Dzuhur' },
  { key: 'ashar', label: 'Ashar' },
  { key: 'maghrib', label: 'Maghrib' },
  { key: 'isya', label: 'Isya' },
];

const PRAYER_STATUS_LABEL: Record<PrayerStatus, string> = {
  jamaah_masjid: 'Jamaah Masjid',
  jamaah_rumah: 'Jamaah Rumah',
  munfarid: 'Munfarid',
  tidak: 'Tidak Sholat',
};

const GRADE_BADGE: Record<
  MemorizationGrade,
  { label: string; tone: 'success' | 'yellow' | 'danger' }
> = {
  lancar: { label: 'Lancar', tone: 'success' },
  perlu_diulang: { label: 'Perlu diulang', tone: 'yellow' },
  belum_lancar: { label: 'Belum lancar', tone: 'danger' },
};

interface DayHistoryGroup {
  date: string;
  prayers: Map<PrayerName, PrayerReport>;
  quran: QuranReport[];
  memorizations: MemorizationSubmission[];
  fasting: FastingReport | null;
}

export function WaliStudentDetailPage() {
  const { studentId } = useParams<{ studentId: string }>();
  const { user, logout } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const todayDate = getTodayReportDate();
  const [noteInput, setNoteInput] = useState('');
  const [savingNote, setSavingNote] = useState(false);
  const [sendingReminder, setSendingReminder] = useState(false);
  const [dayLimit, setDayLimit] = useState<'all' | '7'>('all');

  const detailAsync = useAsync(async () => {
    if (!studentId || !user) throw new Error('Data siswa tidak ditemukan');
    const [detail, season, queue] = await Promise.all([
      statsService.getStudentDetail(studentId),
      prayerReportService.getActiveSeason(),
      reviewService.getReviewQueue({
        waliId: user.id,
        status: 'menunggu',
        page: 1,
        pageSize: 1,
      }),
    ]);
    return { detail, season, pendingCount: queue.total };
  }, [studentId, user?.id]);

  const data = detailAsync.data;

  const summary = useMemo(() => {
    if (!data) {
      return {
        completedPrayers: 0,
        attendancePct: 0,
        tilawahJuz: 0,
        memorizedAyat: 0,
        fastingFullDays: 0,
      };
    }

    const { prayers, quran, memorizations, fasting } = data.detail;
    const completedPrayers = prayers.filter((p) => p.status !== 'tidak').length;
    const daysElapsed = Math.max(
      1,
      Math.min(30, diffDaysReportDate(data.season.start_date, todayDate) + 1)
    );
    const attendancePct = Math.min(
      100,
      Math.round((completedPrayers / (daysElapsed * 5)) * 100)
    );

    const tilawahJuz =
      Math.round(
        quran.reduce((acc, q) => {
          if (q.unit === 'juz') return acc + q.amount;
          if (q.unit === 'halaman') return acc + q.amount / 20;
          return acc + q.amount / 200;
        }, 0) * 100
      ) / 100;

    const memorizedAyat = memorizations
      .filter((m) => m.grade === 'lancar')
      .reduce((acc, m) => acc + Math.max(0, m.ayah_to - m.ayah_from + 1), 0);

    const fastingFullDays = fasting.filter((f) => f.status === 'penuh').length;

    return {
      completedPrayers,
      attendancePct,
      tilawahJuz,
      memorizedAyat,
      fastingFullDays,
    };
  }, [data, todayDate]);

  const groupedDays = useMemo(() => {
    if (!data) return [];
    const map = new Map<string, DayHistoryGroup>();

    const ensureDay = (date: string): DayHistoryGroup => {
      const existing = map.get(date);
      if (existing) return existing;
      const created: DayHistoryGroup = {
        date,
        prayers: new Map<PrayerName, PrayerReport>(),
        quran: [],
        memorizations: [],
        fasting: null,
      };
      map.set(date, created);
      return created;
    };

    for (const p of data.detail.prayers) {
      ensureDay(p.report_date).prayers.set(p.prayer, p);
    }
    for (const q of data.detail.quran) {
      ensureDay(q.report_date).quran.push(q);
    }
    for (const m of data.detail.memorizations) {
      ensureDay(m.report_date).memorizations.push(m);
    }
    for (const f of data.detail.fasting) {
      ensureDay(f.report_date).fasting = f;
    }

    const sorted = Array.from(map.values()).sort((a, b) => b.date.localeCompare(a.date));
    return dayLimit === '7' ? sorted.slice(0, 7) : sorted;
  }, [data, dayLimit]);

  const handleAddNote = async (e: FormEvent) => {
    e.preventDefault();
    if (!user || !data) return;
    const trimmed = noteInput.trim();
    if (trimmed.length < 3) {
      showToast({
        variant: 'error',
        title: 'Catatan terlalu singkat',
        description: 'Tuliskan minimal 3 karakter untuk catatan pembinaan.',
      });
      return;
    }

    setSavingNote(true);
    try {
      await statsService.addStudentNote(data.detail.profile.id, user.id, trimmed);
      setNoteInput('');
      showToast({
        variant: 'success',
        title: 'Catatan pembinaan disimpan',
      });
      await detailAsync.reload();
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Gagal menyimpan catatan',
        description: err instanceof Error ? err.message : 'Silakan coba lagi.',
      });
    } finally {
      setSavingNote(false);
    }
  };

  const handleSendReminder = async () => {
    if (!user || !data) return;
    setSendingReminder(true);
    try {
      await statsService.sendReminder(data.detail.profile.id, user.id, 'daily_report');
      showToast({
        variant: 'success',
        title: `Pengingat dikirim ke ${data.detail.profile.full_name}`,
        description: 'Tercatat ke log pengingat harian.',
      });
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Gagal mengirim pengingat',
        description: err instanceof Error ? err.message : 'Silakan coba lagi.',
      });
    } finally {
      setSendingReminder(false);
    }
  };

  return (
    <AppShell pendingReviewCount={data?.pendingCount ?? 0}>
      <div className="flex flex-col gap-5">
        <TopBar
          greeting="Detail Siswa Binaan"
          subtitle="Riwayat ibadah harian dan catatan pembinaan wali"
          notificationCount={data?.pendingCount ?? 0}
          onNotificationClick={() => navigate('/wali/antrean')}
          onLogout={() => void logout().then(() => navigate('/masuk'))}
        />

        <div className="flex items-center justify-between gap-3 flex-wrap">
          <Button
            variant="surface"
            size="sm"
            onClick={() => navigate('/wali/siswa')}
            leftIcon={<ArrowLeft className="w-4 h-4" aria-hidden="true" />}
          >
            Kembali ke Daftar Siswa
          </Button>
        </div>

        {detailAsync.loading && !data ? (
          <div className="flex flex-col gap-4">
            <Skeleton className="h-32 w-full rounded-[32px]" />
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <Skeleton className="h-24 rounded-[26px]" />
              <Skeleton className="h-24 rounded-[26px]" />
              <Skeleton className="h-24 rounded-[26px]" />
              <Skeleton className="h-24 rounded-[26px]" />
            </div>
            <Skeleton className="h-64 w-full rounded-[32px]" />
          </div>
        ) : detailAsync.error ? (
          <Card tone="surface">
            <p className="text-sm font-bold text-[#9F1D2E]">{detailAsync.error}</p>
            <Button variant="cyan" size="sm" className="mt-3" onClick={() => void detailAsync.reload()}>
              Muat Ulang
            </Button>
          </Card>
        ) : data ? (
          <>
            {/* Kartu Profil Siswa */}
            <Card tone="cyan" padding="md" className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="flex items-center gap-4 min-w-0">
                <Avatar name={data.detail.profile.full_name} size="lg" tone="yellow" />
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className="font-display text-2xl font-bold text-[#06323F] truncate">
                      {data.detail.profile.full_name}
                    </h2>
                    <Chip tone="yellow">{data.detail.profile.class_name ?? 'Tanpa kelas'}</Chip>
                  </div>
                  <p className="text-xs font-bold text-[#06323F] mt-1 tabular-nums">
                    NIS {data.detail.profile.nis ?? '-'} · Ramadhan {data.season.hijri_year}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2.5 flex-wrap">
                <Button
                  variant="surface"
                  size="sm"
                  onClick={() => navigate(`/wali/rekap?studentId=${data.detail.profile.id}`)}
                  leftIcon={<Printer className="w-4 h-4" aria-hidden="true" />}
                >
                  Cetak Rekap A4
                </Button>
                <Button
                  variant="yellow"
                  size="sm"
                  loading={sendingReminder}
                  onClick={() => void handleSendReminder()}
                  leftIcon={<Send className="w-4 h-4" aria-hidden="true" />}
                >
                  Ingatkan
                </Button>
              </div>
            </Card>

            {/* 4 Kartu Ringkasan */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <Card tone="surface" padding="sm" className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-[16px] clay-cyan flex items-center justify-center shrink-0">
                  <CheckCircle2 className="w-5 h-5 text-[#06323F]" aria-hidden="true" />
                </div>
                <div>
                  <p className="text-xs font-bold text-[#3F6B78]">Kehadiran Sholat</p>
                  <p className="font-display text-xl font-bold text-[#0A3D4D] tabular-nums">
                    {summary.attendancePct}%
                  </p>
                  <p className="text-[11px] font-semibold text-[#3F6B78] tabular-nums">
                    {summary.completedPrayers} waktu
                  </p>
                </div>
              </Card>

              <Card tone="surface" padding="sm" className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-[16px] clay-yellow flex items-center justify-center shrink-0">
                  <BookOpen className="w-5 h-5 text-[#06323F]" aria-hidden="true" />
                </div>
                <div>
                  <p className="text-xs font-bold text-[#3F6B78]">Total Tilawah</p>
                  <p className="font-display text-xl font-bold text-[#0A3D4D] tabular-nums">
                    {summary.tilawahJuz} juz
                  </p>
                  <p className="text-[11px] font-semibold text-[#3F6B78] tabular-nums">
                    {data.detail.quran.length} catatan
                  </p>
                </div>
              </Card>

              <Card tone="surface" padding="sm" className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-[16px] bg-[#CEF3F8] flex items-center justify-center shrink-0">
                  <Mic className="w-5 h-5 text-[#0A3D4D]" aria-hidden="true" />
                </div>
                <div>
                  <p className="text-xs font-bold text-[#3F6B78]">Hafalan Lancar</p>
                  <p className="font-display text-xl font-bold text-[#0A3D4D] tabular-nums">
                    {summary.memorizedAyat} ayat
                  </p>
                  <p className="text-[11px] font-semibold text-[#3F6B78] tabular-nums">
                    {data.detail.memorizations.length} setoran
                  </p>
                </div>
              </Card>

              <Card tone="surface" padding="sm" className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-[16px] bg-[#FFE9A8] flex items-center justify-center shrink-0">
                  <UtensilsCrossed className="w-5 h-5 text-[#06323F]" aria-hidden="true" />
                </div>
                <div>
                  <p className="text-xs font-bold text-[#3F6B78]">Puasa Penuh</p>
                  <p className="font-display text-xl font-bold text-[#0A3D4D] tabular-nums">
                    {summary.fastingFullDays} hari
                  </p>
                  <p className="text-[11px] font-semibold text-[#3F6B78] tabular-nums">
                    {data.detail.fasting.length} tercatat
                  </p>
                </div>
              </Card>
            </div>

            {/* Grid Riwayat Per Hari + Catatan Pembinaan */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              {/* Riwayat Per Hari */}
              <div className="lg:col-span-8 flex flex-col gap-4">
                <Card tone="surface" className="flex flex-col gap-4">
                  <div className="flex items-center justify-between gap-3 flex-wrap">
                    <div>
                      <h3 className="font-display text-xl font-bold text-[#0A3D4D]">
                        Riwayat Ibadah Per Hari
                      </h3>
                      <p className="text-xs font-semibold text-[#3F6B78]">
                        Ringkasan laporan sholat, puasa, tilawah, dan setoran hafalan tiap tanggal
                      </p>
                    </div>

                    <div className="inline-flex p-1 rounded-[18px] clay-in gap-1" role="group" aria-label="Rentang riwayat hari">
                      <button
                        type="button"
                        aria-pressed={dayLimit === 'all'}
                        onClick={() => setDayLimit('all')}
                        className={`min-h-[44px] px-3.5 py-2 rounded-[14px] text-xs font-bold cursor-pointer transition-all ${
                          dayLimit === 'all' ? 'clay-cyan text-[#06323F]' : 'text-[#3F6B78]'
                        }`}
                      >
                        Semua hari
                      </button>
                      <button
                        type="button"
                        aria-pressed={dayLimit === '7'}
                        onClick={() => setDayLimit('7')}
                        className={`min-h-[44px] px-3.5 py-2 rounded-[14px] text-xs font-bold cursor-pointer transition-all ${
                          dayLimit === '7' ? 'clay-cyan text-[#06323F]' : 'text-[#3F6B78]'
                        }`}
                      >
                        7 hari terakhir
                      </button>
                    </div>
                  </div>

                  {groupedDays.length === 0 ? (
                    <EmptyState
                      icon={<CalendarDays className="w-6 h-6" />}
                      title="Belum ada riwayat laporan"
                      description="Siswa ini belum mengirimkan laporan ibadah pada periode Ramadhan aktif."
                    />
                  ) : (
                    <div className="flex flex-col gap-4">
                      {groupedDays.map((day) => {
                        const ramadhanDay =
                          diffDaysReportDate(data.season.start_date, day.date) + 1;
                        return (
                          <div
                            key={day.date}
                            className="rounded-[24px] bg-[#E8F8FB] p-4 flex flex-col gap-3 border border-[#0A3D4D]/10"
                          >
                            <div className="flex items-center justify-between gap-2 flex-wrap">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-display text-base font-bold text-[#0A3D4D]">
                                  {formatTanggalId(day.date)}
                                </span>
                                {ramadhanDay >= 1 && ramadhanDay <= 30 && (
                                  <Chip tone="cyan">Ramadhan Hari {ramadhanDay}</Chip>
                                )}
                              </div>

                              {day.fasting ? (
                                <Chip
                                  tone={
                                    day.fasting.status === 'penuh'
                                      ? 'success'
                                      : day.fasting.status === 'uzur'
                                        ? 'yellow'
                                        : 'danger'
                                  }
                                >
                                  Puasa:{' '}
                                  {day.fasting.status === 'penuh'
                                    ? 'Penuh'
                                    : day.fasting.status === 'uzur'
                                      ? `Uzur${day.fasting.reason ? ` (${day.fasting.reason})` : ''}`
                                      : 'Tidak'}
                                </Chip>
                              ) : (
                                <Chip tone="neutral">Puasa belum diisi</Chip>
                              )}
                            </div>

                            {/* 5 Waktu Sholat */}
                            <div className="grid grid-cols-1 sm:grid-cols-5 gap-2">
                              {PRAYER_ORDER.map((p) => {
                                const report = day.prayers.get(p.key);
                                if (!report) {
                                  return (
                                    <div
                                      key={p.key}
                                      className="rounded-[18px] bg-[#F4FDFE] p-2.5 text-center border border-dashed border-[#0A3D4D]/15"
                                    >
                                      <p className="text-xs font-extrabold text-[#3F6B78]">
                                        {p.label}
                                      </p>
                                      <p className="text-[11px] font-semibold text-[#3F6B78] mt-1">
                                        Belum lapor
                                      </p>
                                    </div>
                                  );
                                }

                                const hasSig = isValidSvgSignaturePath(report.signature_data);
                                const reviewTone =
                                  report.review_status === 'disetujui'
                                    ? 'text-[#0B5D47] bg-[#D9F7EE]'
                                    : report.review_status === 'ditolak'
                                      ? 'text-[#9F1D2E] bg-[#FDE8EA]'
                                      : 'text-[#06323F] bg-[#FFE9A8]';

                                return (
                                  <div
                                    key={p.key}
                                    className="rounded-[18px] bg-[#F4FDFE] p-2.5 flex flex-col gap-1 clay-sm"
                                  >
                                    <div className="flex items-center justify-between gap-1">
                                      <span className="text-xs font-extrabold text-[#0A3D4D]">
                                        {p.label}
                                      </span>
                                      <span
                                        className={`px-1.5 py-0.5 rounded-full text-[10px] font-extrabold ${reviewTone}`}
                                      >
                                        {report.review_status}
                                      </span>
                                    </div>
                                    <p className="text-[11px] font-bold text-[#0B6B7D]">
                                      {PRAYER_STATUS_LABEL[report.status]}
                                    </p>
                                    {report.imam_name && (
                                      <p className="text-[10px] font-semibold text-[#3F6B78] truncate">
                                        Imam: {report.imam_name}
                                      </p>
                                    )}
                                    {hasSig && report.signature_data && (
                                      <svg
                                        viewBox="0 0 300 120"
                                        className="w-full h-7 rounded-[8px] bg-[#E8F8FB] mt-0.5"
                                        aria-label={`Paraf imam ${p.label}`}
                                      >
                                        <path
                                          d={report.signature_data}
                                          fill="none"
                                          stroke="#0A3D4D"
                                          strokeWidth="4"
                                          strokeLinecap="round"
                                          strokeLinejoin="round"
                                        />
                                      </svg>
                                    )}
                                  </div>
                                );
                              })}
                            </div>

                            {/* Tilawah & Hafalan pada tanggal tsb */}
                            {(day.quran.length > 0 || day.memorizations.length > 0) && (
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                                {day.quran.map((q) => {
                                  const surahFrom = q.surah_from
                                    ? getSurahByNumber(q.surah_from)?.name
                                    : null;
                                  const surahTo = q.surah_to
                                    ? getSurahByNumber(q.surah_to)?.name
                                    : null;
                                  return (
                                    <div
                                      key={q.id}
                                      className="rounded-[18px] bg-[#F4FDFE] px-3 py-2.5 flex items-start gap-2.5"
                                    >
                                      <BookOpen
                                        className="w-4 h-4 text-[#0B6B7D] shrink-0 mt-0.5"
                                        aria-hidden="true"
                                      />
                                      <div className="min-w-0">
                                        <p className="text-xs font-extrabold text-[#0A3D4D] tabular-nums">
                                          Tilawah: {q.amount} {q.unit}
                                        </p>
                                        {surahFrom && (
                                          <p className="text-[11px] font-semibold text-[#3F6B78] truncate">
                                            {surahFrom} ({q.ayah_from ?? 1})
                                            {surahTo ? ` – ${surahTo} (${q.ayah_to ?? 1})` : ''}
                                          </p>
                                        )}
                                        {q.note && (
                                          <p className="text-[11px] text-[#3F6B78] italic mt-0.5">
                                            {q.note}
                                          </p>
                                        )}
                                      </div>
                                    </div>
                                  );
                                })}

                                {day.memorizations.map((m) => {
                                  const surah = getSurahByNumber(m.surah_no);
                                  const gradeBadge = m.grade ? GRADE_BADGE[m.grade] : null;
                                  return (
                                    <div
                                      key={m.id}
                                      className="rounded-[18px] bg-[#F4FDFE] px-3 py-2.5 flex items-start justify-between gap-2"
                                    >
                                      <div className="flex items-start gap-2 min-w-0">
                                        <Mic
                                          className="w-4 h-4 text-[#0B6B7D] shrink-0 mt-0.5"
                                          aria-hidden="true"
                                        />
                                        <div className="min-w-0">
                                          <p className="text-xs font-extrabold text-[#0A3D4D] truncate">
                                            Hafalan: {surah?.name ?? `Surah ${m.surah_no}`} (Ayat{' '}
                                            {m.ayah_from}–{m.ayah_to})
                                          </p>
                                          <p className="text-[11px] font-semibold text-[#3F6B78] tabular-nums">
                                            Durasi {m.duration_sec} dtk
                                          </p>
                                          {m.reviewer_note && (
                                            <p className="text-[11px] text-[#3F6B78] mt-0.5">
                                              Catatan: {m.reviewer_note}
                                            </p>
                                          )}
                                        </div>
                                      </div>
                                      {gradeBadge ? (
                                        <Chip tone={gradeBadge.tone}>{gradeBadge.label}</Chip>
                                      ) : (
                                        <Chip tone="neutral">Menunggu</Chip>
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </Card>
              </div>

              {/* Catatan Pembinaan Wali */}
              <div className="lg:col-span-4 flex flex-col gap-4">
                <Card tone="surface" className="flex flex-col gap-4">
                  <div className="flex items-center gap-2">
                    <MessageSquarePlus className="w-5 h-5 text-[#0A3D4D]" aria-hidden="true" />
                    <h3 className="font-display text-lg font-bold text-[#0A3D4D]">
                      Catatan Pembinaan
                    </h3>
                  </div>

                  <form onSubmit={(e) => void handleAddNote(e)} className="flex flex-col gap-3">
                    <label htmlFor="coaching-note" className="sr-only">
                      Tambahkan catatan pembinaan
                    </label>
                    <textarea
                      id="coaching-note"
                      rows={3}
                      value={noteInput}
                      onChange={(e) => setNoteInput(e.target.value)}
                      placeholder="Tuliskan catatan perkembangan, apresiasi, atau tindak lanjut pembinaan..."
                      className="w-full rounded-[20px] clay-in px-4 py-3 text-sm font-semibold text-[#0A3D4D] placeholder-[#3F6B78] resize-y"
                    />
                    <Button
                      type="submit"
                      variant="cyan"
                      size="sm"
                      loading={savingNote}
                      leftIcon={<MessageSquarePlus className="w-4 h-4" aria-hidden="true" />}
                    >
                      Simpan Catatan
                    </Button>
                  </form>

                  <div className="border-t border-[#0A3D4D]/10 pt-3 flex flex-col gap-2.5">
                    {data.detail.notes.length === 0 ? (
                      <EmptyState
                        icon={<MessageSquarePlus className="w-5 h-5" />}
                        title="Belum ada catatan pembinaan"
                        description="Catatan wali untuk siswa ini akan tersimpan rapi di sini."
                      />
                    ) : (
                      data.detail.notes.map((n) => (
                        <div
                          key={n.id}
                          className="rounded-[20px] bg-[#E8F8FB] p-3.5 flex flex-col gap-1"
                        >
                          <p className="text-xs font-semibold text-[#0A3D4D] leading-relaxed whitespace-pre-line">
                            {n.note}
                          </p>
                          <span className="text-[11px] font-bold text-[#3F6B78] tabular-nums">
                            {formatTanggalWaktuId(n.created_at)}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </Card>
              </div>
            </div>
          </>
        ) : null}
      </div>
    </AppShell>
  );
}
