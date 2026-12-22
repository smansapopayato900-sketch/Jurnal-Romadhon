import { useMemo, useState } from 'react';
import {
  Award,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  Flame,
  Star,
  Sunrise,
  Trophy,
  UtensilsCrossed,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { AppShell } from '../../components/layout/AppShell';
import { TopBar } from '../../components/layout/TopBar';
import { BarChart } from '../../components/ui/BarChart';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Chip } from '../../components/ui/Chip';
import { EmptyState } from '../../components/ui/EmptyState';
import { Skeleton } from '../../components/ui/Skeleton';
import { useAsync } from '../../hooks/useAsync';
import { useAuth } from '../../hooks/useAuth';
import { formatTanggalId, getTodayReportDate } from '../../lib/dates';
import { prayerReportService, statsService } from '../../services';
import { FastingStatus, PrayerName, PrayerStatus, StudentCalendarDay } from '../../types';

const PRAYER_LABELS: Array<{ id: PrayerName; label: string }> = [
  { id: 'subuh', label: 'Subuh' },
  { id: 'dzuhur', label: 'Dzuhur' },
  { id: 'ashar', label: 'Ashar' },
  { id: 'maghrib', label: 'Maghrib' },
  { id: 'isya', label: 'Isya' },
];

const STATUS_META: Array<{ id: PrayerStatus; label: string; barClass: string }> = [
  { id: 'jamaah_masjid', label: 'Berjamaah di Masjid', barClass: 'clay-cyan' },
  { id: 'jamaah_rumah', label: 'Berjamaah di Rumah', barClass: 'clay-yellow' },
  { id: 'munfarid', label: 'Sendirian (Munfarid)', barClass: 'bg-[#8AE5F0]' },
  { id: 'tidak', label: 'Tidak Sholat (Uzur)', barClass: 'bg-[#F5B7BE]' },
];

function formatFastingText(status: FastingStatus | null): string {
  if (status === 'penuh') return 'Puasa Penuh';
  if (status === 'uzur') return 'Uzur';
  if (status === 'tidak') return 'Tidak Puasa';
  return 'Belum dicatat';
}

function getCalendarStyle(state: StudentCalendarDay['state'], selected: boolean): string {
  const ring = selected ? 'ring-2 ring-[#06323F]' : '';
  if (state === 'today') return `clay-yellow text-[#06323F] ${ring}`;
  if (state === 'full') return `clay-cyan text-[#06323F] ${ring}`;
  if (state === 'partial') return `bg-[#CEF3F8] text-[#0A3D4D] clay-sm ${ring}`;
  if (state === 'missed') return `bg-[#FDE8EA] text-[#9F1D2E] ${ring}`;
  return `bg-[#E8F8FB] text-[#3F6B78] ${ring}`;
}

export function StudentProgressPage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const todayDate = getTodayReportDate();
  const [selectedDate, setSelectedDate] = useState<string | null>(null);

  const progressAsync = useAsync(async () => {
    if (!user) throw new Error('Pengguna tidak ditemukan');
    const season = await prayerReportService.getActiveSeason();
    const analytics = await statsService.getStudentProgressAnalytics({
      studentId: user.id,
      classId: user.class_id,
      seasonId: season.id,
      seasonStartDate: season.start_date,
      todayDate,
    });
    return { season, analytics };
  }, [user?.id, user?.class_id, todayDate]);

  const data = progressAsync.data?.analytics;
  const season = progressAsync.data?.season;

  const selectedDay = useMemo(() => {
    if (!data || data.calendar_days.length === 0) return null;
    if (selectedDate) {
      const found = data.calendar_days.find((d) => d.date === selectedDate);
      if (found) return found;
    }
    return (
      data.calendar_days.find((d) => d.state === 'today') ??
      data.calendar_days[0]
    );
  }, [data, selectedDate]);

  const chartData = useMemo(() => {
    if (!data) return [];
    return PRAYER_LABELS.map((p) => ({
      key: p.id,
      label: p.label,
      value: data.prayers_by_time[p.id],
    }));
  }, [data]);

  const totalStatusEntries = useMemo(() => {
    if (!data) return 0;
    return (
      data.status_counts.jamaah_masjid +
      data.status_counts.jamaah_rumah +
      data.status_counts.munfarid +
      data.status_counts.tidak
    );
  }, [data]);

  const badges = useMemo(() => {
    if (!data) return [];
    return [
      {
        id: 'streak-3',
        title: 'Istiqomah 3 Hari',
        desc: 'Melapor sholat 3 hari beruntun tanpa putus',
        current: Math.min(3, data.streak_days),
        target: 3,
        unit: 'hari',
        unlocked: data.streak_days >= 3,
        icon: <Flame className="w-5 h-5" aria-hidden="true" />,
      },
      {
        id: 'streak-7',
        title: 'Pejuang 7 Hari',
        desc: 'Konsisten menjaga laporan selama 7 hari berturut-turut',
        current: Math.min(7, data.streak_days),
        target: 7,
        unit: 'hari',
        unlocked: data.streak_days >= 7,
        icon: <Star className="w-5 h-5" aria-hidden="true" />,
      },
      {
        id: 'subuh-7',
        title: '7 Hari Subuh Berjamaah',
        desc: 'Sholat Subuh berjamaah minimal 7 hari Ramadhan',
        current: Math.min(7, data.subuh_jamaah_days),
        target: 7,
        unit: 'hari',
        unlocked: data.subuh_jamaah_days >= 7,
        icon: <Sunrise className="w-5 h-5" aria-hidden="true" />,
      },
      {
        id: 'tilawah-5',
        title: 'Sahabat Al-Qur’an 5 Juz',
        desc: 'Menyelesaikan bacaan tilawah minimal 5 juz',
        current: Math.min(5, data.total_tilawah_juz),
        target: 5,
        unit: 'juz',
        unlocked: data.total_tilawah_juz >= 5,
        icon: <BookOpen className="w-5 h-5" aria-hidden="true" />,
      },
      {
        id: 'puasa-7',
        title: 'Puasa Penuh Sepekan',
        desc: 'Menjalankan puasa penuh minimal 7 hari',
        current: Math.min(7, data.full_fasting_days),
        target: 7,
        unit: 'hari',
        unlocked: data.full_fasting_days >= 7,
        icon: <UtensilsCrossed className="w-5 h-5" aria-hidden="true" />,
      },
      {
        id: 'khatam-30',
        title: 'Khatam 30 Juz',
        desc: 'Menuntaskan tilawah 30 juz selama bulan Ramadhan',
        current: Math.min(30, data.total_tilawah_juz),
        target: 30,
        unit: 'juz',
        unlocked: data.total_tilawah_juz >= 30,
        icon: <Trophy className="w-5 h-5" aria-hidden="true" />,
      },
    ];
  }, [data]);

  const unlockedCount = badges.filter((b) => b.unlocked).length;
  const allUnlocked = badges.length > 0 && unlockedCount === badges.length;
  const [creatingCert, setCreatingCert] = useState(false);
  const [certError, setCertError] = useState<string | null>(null);

  const handleDownloadCertificate = async () => {
    if (!user) return;
    setCreatingCert(true);
    setCertError(null);
    try {
      // Dimuat saat diperlukan agar aplikasi tetap ringan
      const { downloadCertificate } = await import('../../lib/certificate');
      await downloadCertificate({
        studentName: user.full_name,
        className: user.class_name ?? '-',
        hijriYear: String(season?.hijri_year ?? '1448 H'),
        dateLabel: `Popayato, ${formatTanggalId(todayDate, false)}`,
        waliId: user.wali_id,
        achievements: badges.map((b) => b.title),
      });
    } catch (err) {
      // Menutup menu Bagikan bukan kegagalan
      const msg = err instanceof Error ? err.message : '';
      if (!/cancel/i.test(msg)) setCertError('Sertifikat gagal dibuat. Coba lagi.');
    } finally {
      setCreatingCert(false);
    }
  };

  return (
    <AppShell>
      <div className="flex flex-col gap-5">
        <TopBar
          greeting="Progres Ibadah Ramadhan"
          subtitle={`${user?.class_name ?? 'Siswa'} · Musim ${season?.hijri_year ?? '1448 H'}`}
          onLogout={() => void logout().then(() => navigate('/masuk'))}
        />

        {progressAsync.loading && !data ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <Skeleton className="h-28 rounded-[28px]" />
            <Skeleton className="h-28 rounded-[28px]" />
            <Skeleton className="h-28 rounded-[28px]" />
            <Skeleton className="h-28 rounded-[28px]" />
            <Skeleton className="h-64 md:col-span-2 lg:col-span-4 rounded-[32px]" />
          </div>
        ) : progressAsync.error ? (
          <Card tone="surface" className="flex flex-col items-start gap-3">
            <p className="text-sm font-bold text-[#9F1D2E]">{progressAsync.error}</p>
            <Button variant="cyan" size="sm" onClick={() => void progressAsync.reload()}>
              Muat Ulang Progres
            </Button>
          </Card>
        ) : data ? (
          <>
            {/* 4 Kartu Ringkasan Utama */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <Card tone="softYellow" padding="sm" className="flex flex-col justify-between gap-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#06323F]">Streak Ibadah</span>
                  <Flame className="w-5 h-5 text-[#06323F]" aria-hidden="true" />
                </div>
                <div>
                  <p className="font-display text-2xl sm:text-3xl font-bold text-[#06323F] tabular-nums">
                    {data.streak_days} hari
                  </p>
                  <p className="text-[11px] font-semibold text-[#06323F]">
                    Beruntun melapor
                  </p>
                </div>
              </Card>

              <Card tone="surface" padding="sm" className="flex flex-col justify-between gap-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#3F6B78]">Kehadiran Sholat</span>
                  <CheckCircle2 className="w-5 h-5 text-[#0A3D4D]" aria-hidden="true" />
                </div>
                <div>
                  <p className="font-display text-2xl sm:text-3xl font-bold text-[#0A3D4D] tabular-nums">
                    {data.attendance_pct}%
                  </p>
                  <p className="text-[11px] font-semibold text-[#3F6B78] tabular-nums">
                    {data.total_reported_prayers} waktu tercatat
                  </p>
                </div>
              </Card>

              <Card tone="surface" padding="sm" className="flex flex-col justify-between gap-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#3F6B78]">Total Tilawah</span>
                  <BookOpen className="w-5 h-5 text-[#0A3D4D]" aria-hidden="true" />
                </div>
                <div>
                  <p className="font-display text-2xl sm:text-3xl font-bold text-[#0A3D4D] tabular-nums">
                    {data.total_tilawah_juz} juz
                  </p>
                  <p className="text-[11px] font-semibold text-[#3F6B78] tabular-nums">
                    {Math.min(100, Math.round((data.total_tilawah_juz / 30) * 100))}% target khatam
                  </p>
                </div>
              </Card>

              <Card tone="surface" padding="sm" className="flex flex-col justify-between gap-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#3F6B78]">Puasa Penuh</span>
                  <UtensilsCrossed className="w-5 h-5 text-[#0A3D4D]" aria-hidden="true" />
                </div>
                <div>
                  <p className="font-display text-2xl sm:text-3xl font-bold text-[#0A3D4D] tabular-nums">
                    {data.full_fasting_days} hari
                  </p>
                  <p className="text-[11px] font-semibold text-[#3F6B78] tabular-nums">
                    Subuh berjamaah: {data.subuh_jamaah_days} hari
                  </p>
                </div>
              </Card>
            </div>

            {/* Grafik Kehadiran Sholat + Komposisi Pelaksanaan */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
              <Card tone="surface" className="lg:col-span-7 flex flex-col justify-between gap-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div>
                    <h2 className="font-display text-lg font-bold text-[#0A3D4D]">
                      Grafik Kehadiran Sholat 5 Waktu
                    </h2>
                    <p className="text-xs font-semibold text-[#3F6B78]">
                      Jumlah pelaksanaan yang tercatat per waktu sholat selama musim ini
                    </p>
                  </div>
                  <Chip tone="cyan">{data.total_reported_prayers} sholat</Chip>
                </div>

                <BarChart data={chartData} unitLabel="kali" />
              </Card>

              <Card tone="surface" className="lg:col-span-5 flex flex-col justify-between gap-4">
                <div>
                  <h2 className="font-display text-lg font-bold text-[#0A3D4D]">
                    Komposisi Pelaksanaan
                  </h2>
                  <p className="text-xs font-semibold text-[#3F6B78]">
                    Distribusi berjamaah, munfarid, dan alasan uzur
                  </p>
                </div>

                <div className="flex flex-col gap-3">
                  {STATUS_META.map((item) => {
                    const count = data.status_counts[item.id];
                    const pct =
                      totalStatusEntries > 0
                        ? Math.round((count / totalStatusEntries) * 100)
                        : 0;
                    return (
                      <div key={item.id} className="flex flex-col gap-1">
                        <div className="flex items-center justify-between text-xs font-bold text-[#0A3D4D]">
                          <span>{item.label}</span>
                          <span className="tabular-nums">
                            {count} ({pct}%)
                          </span>
                        </div>
                        <div className="w-full h-3 rounded-full bg-[#E8F8FB] clay-in overflow-hidden p-0.5">
                          <div
                            className={`h-full rounded-full transition-all duration-300 ${item.barClass}`}
                            style={{ width: `${count > 0 ? Math.max(5, pct) : 0}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </Card>
            </div>

            {/* Kalender 30 Hari Berwarna */}
            <Card tone="surface" className="flex flex-col gap-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <CalendarDays className="w-5 h-5 text-[#0A3D4D]" aria-hidden="true" />
                  <div>
                    <h2 className="font-display text-lg font-bold text-[#0A3D4D]">
                      Kalender 30 Hari Ramadhan
                    </h2>
                    <p className="text-xs font-semibold text-[#3F6B78]">
                      Ketuk tanggal untuk melihat ringkasan ibadah pada hari tersebut
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 flex-wrap text-[11px] font-bold text-[#3F6B78]">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-3 h-3 rounded-full bg-[#FFC93C]" />
                    Hari ini
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-3 h-3 rounded-full bg-[#29CFE0]" />
                    Penuh (5/5)
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-3 h-3 rounded-full bg-[#CEF3F8]" />
                    Sebagian
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-3 h-3 rounded-full bg-[#FDE8EA] border border-[#9F1D2E]/30" />
                    Terlewat
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-3 h-3 rounded-full bg-[#E8F8FB] border border-[#3F6B78]/20" />
                    Mendatang
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-5 sm:grid-cols-6 lg:grid-cols-10 gap-2">
                {data.calendar_days.map((day) => {
                  const isSelected = selectedDay?.date === day.date;
                  const statusLabel =
                    day.state === 'upcoming'
                      ? 'mendatang'
                      : `${day.prayers_count} dari 5 sholat`;
                  return (
                    <button
                      key={day.date}
                      type="button"
                      aria-pressed={isSelected}
                      aria-label={`Hari ke-${day.day} Ramadhan, ${formatTanggalId(day.date, false)}, ${statusLabel}`}
                      onClick={() => setSelectedDate(day.date)}
                      className={`min-h-[60px] rounded-[20px] p-2 flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-transform active:scale-95 ${getCalendarStyle(
                        day.state,
                        isSelected
                      )}`}
                    >
                      <span className="font-display text-base font-bold tabular-nums leading-none">
                        {day.day}
                      </span>
                      <span className="text-[10px] font-extrabold tabular-nums">
                        {day.state === 'upcoming' ? '-' : `${day.prayers_count}/5`}
                      </span>
                    </button>
                  );
                })}
              </div>

              {selectedDay && (
                <div className="rounded-[24px] bg-[#E8F8FB] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <p className="font-display text-base font-bold text-[#0A3D4D]">
                      Hari ke-{selectedDay.day} · {formatTanggalId(selectedDay.date)}
                    </p>
                    <p className="text-xs font-semibold text-[#3F6B78] mt-0.5">
                      Ringkasan catatan ibadah pada tanggal terpilih
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Chip tone={selectedDay.prayers_count >= 5 ? 'cyan' : 'neutral'}>
                      Sholat {selectedDay.prayers_count}/5
                    </Chip>
                    <Chip tone={selectedDay.fasting_status === 'penuh' ? 'success' : 'neutral'}>
                      Puasa: {formatFastingText(selectedDay.fasting_status)}
                    </Chip>
                    <Chip tone={selectedDay.tilawah_juz > 0 ? 'yellow' : 'neutral'}>
                      Tilawah: {selectedDay.tilawah_juz} juz
                    </Chip>
                  </div>
                </div>
              )}
            </Card>

            {/* Badge Capaian */}
            <Card tone="surface" className="flex flex-col gap-4">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2">
                  <Award className="w-5 h-5 text-[#0A3D4D]" aria-hidden="true" />
                  <div>
                    <h2 className="font-display text-lg font-bold text-[#0A3D4D]">
                      Badge Capaian Ibadah
                    </h2>
                    <p className="text-xs font-semibold text-[#3F6B78]">
                      Terhitung otomatis dari catatan sholat, tilawah, dan puasa Anda
                    </p>
                  </div>
                </div>
                <Chip tone="yellow">
                  {unlockedCount} / {badges.length} terbuka
                </Chip>
              </div>

              {allUnlocked && (
                <div className="rounded-[24px] bg-[#FFE9A8] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <p className="text-sm font-bold text-[#06323F]">
                    Masya Allah, semua badge tercapai. Sertifikat dari perwalian sudah bisa diunduh.
                  </p>
                  <Button
                    variant="cyan"
                    size="sm"
                    loading={creatingCert}
                    onClick={() => void handleDownloadCertificate()}
                  >
                    Unduh Sertifikat (PDF)
                  </Button>
                  {certError && <p className="text-xs font-bold text-[#9F1D2E]">{certError}</p>}
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {badges.map((badge) => {
                  const pct = Math.min(100, Math.round((badge.current / badge.target) * 100));
                  return (
                    <div
                      key={badge.id}
                      className={`rounded-[24px] p-4 flex flex-col justify-between gap-3 ${
                        badge.unlocked ? 'bg-[#FFE9A8] clay-sm' : 'bg-[#E8F8FB]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-start gap-3">
                          <div
                            className={`w-10 h-10 rounded-[14px] flex items-center justify-center shrink-0 ${
                              badge.unlocked
                                ? 'clay-yellow text-[#06323F]'
                                : 'bg-[#CEF3F8] text-[#3F6B78]'
                            }`}
                          >
                            {badge.icon}
                          </div>
                          <div>
                            <h3 className="font-display text-base font-bold text-[#0A3D4D]">
                              {badge.title}
                            </h3>
                            <p className="text-xs font-semibold text-[#3F6B78] mt-0.5">
                              {badge.desc}
                            </p>
                          </div>
                        </div>
                        <Chip tone={badge.unlocked ? 'success' : 'neutral'}>
                          {badge.unlocked ? 'Tercapai' : 'Proses'}
                        </Chip>
                      </div>

                      <div>
                        <div className="flex items-center justify-between text-[11px] font-extrabold text-[#0A3D4D] mb-1 tabular-nums">
                          <span>
                            {badge.current} / {badge.target} {badge.unit}
                          </span>
                          <span>{pct}%</span>
                        </div>
                        <div className="w-full h-2.5 rounded-full bg-[#F4FDFE] overflow-hidden p-0.5">
                          <div
                            className={`h-full rounded-full ${
                              badge.unlocked ? 'clay-yellow' : 'clay-cyan'
                            }`}
                            style={{ width: `${badge.current > 0 ? Math.max(6, pct) : 0}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </Card>

            {/* Papan Peringkat Kelas Opsional */}
            {data.leaderboard_enabled && (
              <Card tone="surface" className="flex flex-col gap-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2">
                    <Trophy className="w-5 h-5 text-[#0A3D4D]" aria-hidden="true" />
                    <div>
                      <h2 className="font-display text-lg font-bold text-[#0A3D4D]">
                        Papan Peringkat Kelas
                      </h2>
                      <p className="text-xs font-semibold text-[#3F6B78]">
                        Apresiasi keaktifan sholat & tilawah kelas {user?.class_name ?? ''}
                      </p>
                    </div>
                  </div>
                  <Chip tone="cyan">Aktif dari sekolah</Chip>
                </div>

                {data.class_leaderboard.length === 0 ? (
                  <EmptyState
                    icon={<Trophy className="w-6 h-6" aria-hidden="true" />}
                    title="Belum ada data peringkat"
                    description="Peringkat akan muncul setelah siswa di kelas mulai mengirim laporan."
                  />
                ) : (
                  <div className="flex flex-col gap-2">
                    {data.class_leaderboard.map((row, idx) => {
                      const isMe = row.student_id === user?.id;
                      return (
                        <div
                          key={row.student_id}
                          className={`rounded-[20px] px-4 py-3 flex items-center justify-between gap-3 ${
                            isMe ? 'clay-yellow text-[#06323F]' : 'bg-[#E8F8FB] text-[#0A3D4D]'
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span className="w-8 h-8 rounded-[12px] bg-[#F4FDFE] flex items-center justify-center font-display text-sm font-bold tabular-nums shrink-0">
                              #{idx + 1}
                            </span>
                            <div className="min-w-0">
                              <p className="font-bold text-sm truncate">
                                {row.student_name} {isMe ? '(Anda)' : ''}
                              </p>
                              <p
                                className={`text-[11px] font-semibold tabular-nums ${
                                  isMe ? 'text-[#06323F]' : 'text-[#3F6B78]'
                                }`}
                              >
                                {row.prayers_count} sholat · {row.tilawah_juz} juz tilawah
                              </p>
                            </div>
                          </div>
                          <span className="font-display text-base font-bold tabular-nums shrink-0">
                            {row.score} poin
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </Card>
            )}
          </>
        ) : null}
      </div>
    </AppShell>
  );
}
