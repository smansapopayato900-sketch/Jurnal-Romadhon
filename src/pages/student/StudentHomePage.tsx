import { useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Camera,
  CheckCircle2,
  Clock,
  Flame,
  Megaphone,
  TrendingUp,
  UtensilsCrossed,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { DayStrip } from '../../components/feature/DayStrip';
import { AppShell } from '../../components/layout/AppShell';
import { TopBar } from '../../components/layout/TopBar';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Chip } from '../../components/ui/Chip';
import { Input } from '../../components/ui/Input';
import { Skeleton } from '../../components/ui/Skeleton';
import { useAsync } from '../../hooks/useAsync';
import { useAuth } from '../../hooks/useAuth';
import { usePrayerSchedule } from '../../hooks/usePrayerSchedule';
import { useToast } from '../../hooks/useToast';
import { formatTanggalId, getRamadhanDayNumber, getTodayReportDate } from '../../lib/dates';
import { env } from '../../lib/env';
import {
  announcementService,
  fastingService,
  photoRuleService,
  prayerReportService,
  statsService,
} from '../../services';
import { FastingStatus, PrayerName } from '../../types';

const PRAYER_LIST: Array<{ id: PrayerName; label: string }> = [
  { id: 'subuh', label: 'Subuh' },
  { id: 'dzuhur', label: 'Dzuhur' },
  { id: 'ashar', label: 'Ashar' },
  { id: 'maghrib', label: 'Maghrib' },
  { id: 'isya', label: 'Isya' },
];

const FASTING_OPTIONS: Array<{ id: FastingStatus; label: string }> = [
  { id: 'penuh', label: 'Puasa Penuh' },
  { id: 'uzur', label: 'Uzur' },
  { id: 'tidak', label: 'Tidak Puasa' },
];

function formatFastingLabel(status: FastingStatus | null | undefined): string {
  if (status === 'penuh') return 'Puasa Penuh';
  if (status === 'uzur') return 'Uzur';
  if (status === 'tidak') return 'Tidak Puasa';
  return 'Belum diisi';
}

export function StudentHomePage() {
  const { user, logout } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const todayDate = getTodayReportDate();
  const { schedule, nextPrayer } = usePrayerSchedule(todayDate);

  const [fastingReasonDraft, setFastingReasonDraft] = useState<string | null>(null);
  const [savingFasting, setSavingFasting] = useState(false);

  const homeAsync = useAsync(async () => {
    if (!user) throw new Error('Pengguna tidak ditemukan');
    const season = await prayerReportService.getActiveSeason();
    const [summary, requiredPrayers, strip, announcements, fastingTodayList] = await Promise.all([
      statsService.getStudentHomeSummary(user.id, todayDate),
      photoRuleService.getPhotoRequirement(user.id, todayDate),
      statsService.getRamadhanDayStrip(season.start_date, todayDate, user.id),
      announcementService.listAnnouncements(user.class_id),
      fastingService.getStudentFastingRange(user.id, todayDate, todayDate),
    ]);
    return {
      season,
      summary,
      requiredPrayers,
      strip,
      announcements,
      fastingToday: fastingTodayList[0] ?? null,
    };
  }, [user?.id, todayDate]);

  const data = homeAsync.data;
  const ramadhanDay = data ? getRamadhanDayNumber(data.season.start_date, todayDate) : 1;
  const requiredNames = PRAYER_LIST.filter((p) =>
    data?.requiredPrayers.includes(p.id)
  ).map((p) => p.label);

  const currentFastingReason = fastingReasonDraft ?? data?.fastingToday?.reason ?? '';

  const handleSaveFasting = async (nextStatus: FastingStatus, customReason?: string) => {
    if (!user) return;
    setSavingFasting(true);
    try {
      const reasonText =
        nextStatus === 'uzur' ? (customReason ?? currentFastingReason).trim() || 'Uzur syar’i' : null;
      await fastingService.upsertFasting({
        student_id: user.id,
        report_date: todayDate,
        status: nextStatus,
        reason: reasonText,
      });
      setFastingReasonDraft(null);
      showToast({
        variant: 'success',
        title: `Puasa hari ini: ${formatFastingLabel(nextStatus)}`,
      });
      await homeAsync.reload();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal menyimpan status puasa.';
      showToast({ variant: 'error', title: 'Gagal menyimpan', description: msg });
    } finally {
      setSavingFasting(false);
    }
  };

  const scheduleSourceLabel =
    schedule?.source === 'cache'
      ? 'Cache hari ini'
      : schedule?.source === 'aladhan'
        ? 'API Aladhan'
        : 'Cadangan luring';

  return (
    <AppShell>
      <div className="flex flex-col gap-5">
        <TopBar
          greeting={`Assalamu'alaikum, ${user?.full_name.split(' ')[0] ?? 'Siswa'}`}
          subtitle={`${user?.class_name ?? 'Siswa'} · ${formatTanggalId(todayDate)}`}
          onLogout={() => void logout().then(() => navigate('/masuk'))}
        />

        {homeAsync.loading && !data ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <Skeleton className="h-56 lg:col-span-8 rounded-[34px]" />
            <Skeleton className="h-56 lg:col-span-4 rounded-[34px]" />
          </div>
        ) : homeAsync.error ? (
          <Card tone="surface" className="flex flex-col items-start gap-3">
            <p className="text-sm font-bold text-[#9F1D2E]">{homeAsync.error}</p>
            <Button variant="cyan" size="sm" onClick={() => void homeAsync.reload()}>
              Muat Ulang Beranda
            </Button>
          </Card>
        ) : data ? (
          <>
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
              {/* Kartu Hero Jadwal Sholat & Hitung Mundur */}
              <Card tone="cyan" padding="lg" className="lg:col-span-8 flex flex-col justify-between gap-4">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2 flex-wrap">
                    <Chip tone="yellow">Hari ke-{ramadhanDay} dari 30</Chip>
                    {schedule && <Chip tone="cyan">Imsak {schedule.imsak}</Chip>}
                  </div>
                  {schedule && (
                    <span className="text-[11px] font-bold text-[#06323F]">
                      Metode {env.prayerMethod} · {scheduleSourceLabel}
                    </span>
                  )}
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#06323F]">
                      {nextPrayer
                        ? `Menuju ${nextPrayer.label}${nextPrayer.isTomorrow ? ' Besok' : ''} (${nextPrayer.time})`
                        : 'Jadwal Sholat Hari Ini'}
                    </h2>
                    {nextPrayer && (
                      <p className="text-sm font-bold text-[#06323F] mt-1 flex items-center gap-1.5">
                        <Clock className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span>{nextPrayer.countdownText}</span>
                      </p>
                    )}
                  </div>

                  {nextPrayer && (
                    <div className="clay-yellow rounded-[22px] px-4 py-2.5 text-center shrink-0 self-start sm:self-auto">
                      <p className="text-[10px] font-extrabold uppercase tracking-wide text-[#06323F]">
                        Hitung Mundur
                      </p>
                      <p className="font-display text-2xl font-bold text-[#06323F] tabular-nums leading-tight">
                        {nextPrayer.clockCountdown}
                      </p>
                    </div>
                  )}
                </div>

                {schedule && (
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                    {PRAYER_LIST.map((p) => {
                      const isNext = nextPrayer?.prayer === p.id;
                      const isPhotoReq = data.requiredPrayers.includes(p.id);
                      return (
                        <div
                          key={p.id}
                          className={`rounded-[20px] p-2.5 text-center ${
                            isNext ? 'clay-yellow text-[#06323F]' : 'bg-[#F4FDFE] text-[#0A3D4D]'
                          }`}
                        >
                          <p className="text-xs font-bold">{p.label}</p>
                          <p className="font-display text-sm sm:text-base font-bold tabular-nums mt-0.5">
                            {schedule[p.id]}
                          </p>
                          {isPhotoReq && (
                            <p className="text-[10px] font-extrabold text-[#06323F] mt-0.5">
                              Wajib Foto
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                <div className="flex items-center justify-between gap-3 flex-wrap pt-1">
                  <div className="flex items-center gap-2 text-xs font-extrabold text-[#06323F]">
                    <Camera className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>Hari ini wajib foto pada: {requiredNames.join(' & ')}</span>
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <Button variant="yellow" onClick={() => navigate('/siswa/lapor')}>
                      Lapor Sholat
                    </Button>
                    <Button
                      variant="surface"
                      size="sm"
                      onClick={() => navigate('/siswa/tilawah')}
                      leftIcon={<BookOpen className="w-4 h-4" aria-hidden="true" />}
                    >
                      Catat Tilawah
                    </Button>
                  </div>
                </div>
              </Card>

              {/* Ringkasan Pribadi */}
              <Card tone="surface" className="lg:col-span-4 grid grid-cols-2 gap-3 content-center">
                <button
                  type="button"
                  onClick={() => navigate('/siswa/lapor')}
                  className="min-h-[88px] rounded-[22px] bg-[#E8F8FB] p-3.5 text-left hover:bg-[#CEF3F8] transition-colors cursor-pointer"
                >
                  <CheckCircle2 className="w-5 h-5 text-[#0A3D4D]" aria-hidden="true" />
                  <p className="text-xs font-bold text-[#3F6B78] mt-2">Sholat hari ini</p>
                  <p className="font-display text-xl font-bold text-[#0A3D4D] tabular-nums">
                    {data.summary.prayers_done} / 5
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => navigate('/siswa/progres')}
                  className="min-h-[88px] rounded-[22px] bg-[#FFE9A8] p-3.5 text-left hover:brightness-[0.98] transition-all cursor-pointer"
                >
                  <Flame className="w-5 h-5 text-[#06323F]" aria-hidden="true" />
                  <p className="text-xs font-bold text-[#06323F] mt-2">Streak</p>
                  <p className="font-display text-xl font-bold text-[#06323F] tabular-nums">
                    {data.summary.streak_days} hari
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => navigate('/siswa/tilawah')}
                  className="min-h-[88px] rounded-[22px] bg-[#E8F8FB] p-3.5 text-left hover:bg-[#CEF3F8] transition-colors cursor-pointer"
                >
                  <BookOpen className="w-5 h-5 text-[#0A3D4D]" aria-hidden="true" />
                  <p className="text-xs font-bold text-[#3F6B78] mt-2">Total tilawah</p>
                  <p className="font-display text-xl font-bold text-[#0A3D4D] tabular-nums">
                    {data.summary.tilawah_juz_total} juz
                  </p>
                </button>

                <div className="min-h-[88px] rounded-[22px] bg-[#E8F8FB] p-3.5">
                  <UtensilsCrossed className="w-5 h-5 text-[#0A3D4D]" aria-hidden="true" />
                  <p className="text-xs font-bold text-[#3F6B78] mt-2">Puasa hari ini</p>
                  <p className="font-display text-base font-bold text-[#0A3D4D]">
                    {formatFastingLabel(data.summary.fasting_today)}
                  </p>
                </div>
              </Card>
            </div>

            {/* Kartu Puasa Harian Cepat & Pintasan Tilawah/Progres */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
              <Card tone="surface" className="lg:col-span-7 flex flex-col gap-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2">
                    <UtensilsCrossed className="w-5 h-5 text-[#0A3D4D]" aria-hidden="true" />
                    <h2 className="font-display text-lg font-bold text-[#0A3D4D]">
                      Puasa Hari Ini
                    </h2>
                  </div>
                  <Chip tone={data.fastingToday?.status === 'penuh' ? 'success' : 'neutral'}>
                    {formatFastingLabel(data.fastingToday?.status)}
                  </Chip>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2" role="group" aria-label="Pilih status puasa hari ini">
                  {FASTING_OPTIONS.map((opt) => {
                    const active = data.fastingToday?.status === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        aria-pressed={active}
                        disabled={savingFasting}
                        onClick={() => void handleSaveFasting(opt.id)}
                        className={`min-h-[46px] px-3 py-2 rounded-[18px] text-xs sm:text-sm font-bold cursor-pointer transition-all disabled:opacity-60 ${
                          active ? 'clay-yellow text-[#06323F]' : 'bg-[#E8F8FB] text-[#3F6B78]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>

                {(data.fastingToday?.status === 'uzur' || currentFastingReason.trim().length > 0) && (
                  <div className="flex flex-col sm:flex-row sm:items-end gap-2">
                    <Input
                      label="Keterangan Uzur"
                      value={currentFastingReason}
                      onChange={(e) => setFastingReasonDraft(e.target.value)}
                      placeholder="Contoh: Sakit / Haid / Safar"
                    />
                    <Button
                      variant="cyan"
                      size="sm"
                      loading={savingFasting}
                      onClick={() => void handleSaveFasting('uzur', currentFastingReason)}
                    >
                      Simpan Alasan
                    </Button>
                  </div>
                )}
              </Card>

              <Card tone="softYellow" className="lg:col-span-5 flex flex-col justify-between gap-4">
                <div>
                  <h2 className="font-display text-lg font-bold text-[#06323F]">
                    Lanjutkan Ibadah & Pantau Progres
                  </h2>
                  <p className="text-xs font-semibold text-[#06323F] mt-1">
                    Catat bacaan Al-Qur’an harianmu untuk target khatam 30 juz dan cek kalender ibadahmu.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="yellow"
                    size="sm"
                    onClick={() => navigate('/siswa/tilawah')}
                    leftIcon={<BookOpen className="w-4 h-4" aria-hidden="true" />}
                  >
                    Buka Tilawah
                  </Button>
                  <Button
                    variant="surface"
                    size="sm"
                    onClick={() => navigate('/siswa/progres')}
                    leftIcon={<TrendingUp className="w-4 h-4" aria-hidden="true" />}
                  >
                    Kalender & Progres
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => navigate('/siswa/hafalan')}
                    leftIcon={<ArrowRight className="w-4 h-4" aria-hidden="true" />}
                  >
                    Hafalan
                  </Button>
                </div>
              </Card>
            </div>

            <Card tone="surface" className="flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <h2 className="font-display text-lg font-bold text-[#0A3D4D]">
                  Perjalanan 30 Hari Ramadhan
                </h2>
                <button
                  type="button"
                  onClick={() => navigate('/siswa/progres')}
                  className="min-h-[44px] px-2.5 text-xs font-extrabold text-[#0A3D4D] hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  <span>Lihat kalender lengkap</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
              <DayStrip days={data.strip} />
            </Card>

            {data.announcements.length > 0 && (
              <Card tone="surface" className="flex flex-col gap-3">
                <div className="flex items-center gap-2">
                  <Megaphone className="w-5 h-5 text-[#0A3D4D]" aria-hidden="true" />
                  <h2 className="font-display text-lg font-bold text-[#0A3D4D]">
                    Pengumuman Sekolah
                  </h2>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {data.announcements.slice(0, 2).map((ann) => (
                    <div key={ann.id} className="rounded-[22px] bg-[#E8F8FB] p-4">
                      <p className="font-bold text-sm text-[#0A3D4D]">{ann.title}</p>
                      <p className="text-xs font-semibold text-[#3F6B78] mt-1">{ann.body}</p>
                    </div>
                  ))}
                </div>
              </Card>
            )}
          </>
        ) : null}
      </div>
    </AppShell>
  );
}

