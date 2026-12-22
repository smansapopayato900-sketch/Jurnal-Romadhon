import { useMemo, useState } from 'react';
import {
  BellRing,
  CheckCheck,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Eye,
  FileSpreadsheet,
  Mic,
  Send,
  UtensilsCrossed,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { DayStrip } from '../../components/feature/DayStrip';
import { ReviewDrawer } from '../../components/feature/ReviewDrawer';
import { mustCheckPhoto } from '../../lib/photoReview';
import { AppShell } from '../../components/layout/AppShell';
import { TopBar } from '../../components/layout/TopBar';
import { BarChart } from '../../components/ui/BarChart';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Chip } from '../../components/ui/Chip';
import { EmptyState } from '../../components/ui/EmptyState';
import { ProgressRing } from '../../components/ui/ProgressRing';
import { Skeleton } from '../../components/ui/Skeleton';
import { useAsync } from '../../hooks/useAsync';
import { useAuth } from '../../hooks/useAuth';
import { usePrayerSchedule } from '../../hooks/usePrayerSchedule';
import { useToast } from '../../hooks/useToast';
import { formatTanggalWaktuId, getRamadhanDayNumber, getTodayReportDate } from '../../lib/dates';
import { prayerReportService, reviewService, statsService } from '../../services';
import { MemorizationGrade, PrayerName, ReviewQueueItem } from '../../types';

const PRAYER_SHORT: Array<{ key: PrayerName; label: string }> = [
  { key: 'subuh', label: 'Subuh' },
  { key: 'dzuhur', label: 'Dzuhur' },
  { key: 'ashar', label: 'Ashar' },
  { key: 'maghrib', label: 'Maghrib' },
  { key: 'isya', label: 'Isya' },
];

export function WaliDashboardPage() {
  const { user, logout } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const todayDate = getTodayReportDate();
  const { schedule, nextPrayer } = usePrayerSchedule(todayDate);

  const [includeAllClasses, setIncludeAllClasses] = useState(false);
  const [search, setSearch] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [activeReview, setActiveReview] = useState<ReviewQueueItem | null>(null);
  const [bulkApproving, setBulkApproving] = useState(false);
  const [remindingId, setRemindingId] = useState<string | null>(null);

  const dashboardAsync = useAsync(async () => {
    if (!user) throw new Error('Pengguna tidak ditemukan');
    const season = await prayerReportService.getActiveSeason();
    const [stats, queueRes, attention, strip] = await Promise.all([
      statsService.getWaliDashboardStats(user.id, todayDate, includeAllClasses),
      reviewService.getReviewQueue({
        waliId: user.id,
        includeAllClasses,
        status: 'menunggu',
        search,
        page: 1,
        pageSize: 15,
      }),
      statsService.getStudentsAttention(user.id, todayDate, includeAllClasses),
      statsService.getRamadhanDayStrip(season.start_date, todayDate),
    ]);
    return { season, stats, queue: queueRes.items, totalQueue: queueRes.total, attention, strip };
  }, [user?.id, todayDate, includeAllClasses, search]);

  const data = dashboardAsync.data;
  const prayerItemsInQueue = useMemo(
    () => (data?.queue ?? []).filter((q) => q.kind === 'prayer' && !mustCheckPhoto(q)),
    [data?.queue]
  );

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleBulkApprove = async () => {
    if (!user) return;
    const targetIds =
      selectedIds.length > 0 ? selectedIds : prayerItemsInQueue.map((item) => item.id);
    if (targetIds.length === 0) return;

    setBulkApproving(true);
    try {
      const { approvedCount, cleanupFailedCount } =
        await reviewService.bulkApprovePrayerReports(targetIds, user.id);
      setSelectedIds([]);
      if (cleanupFailedCount > 0) {
        showToast({
          variant: 'info',
          title: `${approvedCount} laporan disetujui (dengan peringatan)`,
          description: `${cleanupFailedCount} foto bukti belum terhapus dan akan dituntaskan otomatis oleh cleanup-proofs.`,
        });
      } else {
        showToast({
          variant: 'success',
          title: `${approvedCount} laporan disetujui`,
          description: 'Foto bukti terkait telah dihapus otomatis.',
        });
      }
      await dashboardAsync.reload();
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Gagal menyetujui massal',
        description: err instanceof Error ? err.message : 'Silakan coba lagi.',
      });
    } finally {
      setBulkApproving(false);
    }
  };

  const handleApprovePrayer = async (reportId: string, note?: string) => {
    if (!user) return;
    const res = await reviewService.approvePrayerReport(reportId, user.id, note);
    if (res.cleanup_warning) {
      showToast({
        variant: 'info',
        title: 'Laporan disetujui, penghapusan bukti tertunda',
        description: 'Keputusan tetap tersimpan. Sistem cleanup-proofs akan menghapus berkas otomatis.',
      });
    } else {
      showToast({
        variant: 'success',
        title: 'Laporan sholat disetujui',
        description: 'Bukti foto telah dihapus otomatis.',
      });
    }
    await dashboardAsync.reload();
  };

  const handleRejectPrayer = async (reportId: string, note: string) => {
    if (!user) return;
    await reviewService.rejectPrayerReport(reportId, user.id, note);
    showToast({
      variant: 'info',
      title: 'Catatan dikirim ke siswa',
      description: 'Bukti tetap disimpan agar siswa dapat memperbaiki laporan.',
    });
    await dashboardAsync.reload();
  };

  const handleGradeMemo = async (
    submissionId: string,
    grade: MemorizationGrade,
    note: string
  ) => {
    if (!user) return;
    const res = await reviewService.gradeMemorization(submissionId, user.id, grade, note);
    if (res.cleanup_warning) {
      showToast({
        variant: 'info',
        title: 'Nilai tersimpan, penghapusan audio tertunda',
        description: 'Penilaian tetap tersimpan. Sistem cleanup-proofs akan menuntaskan penghapusan.',
      });
    } else {
      showToast({
        variant: 'success',
        title: 'Nilai hafalan tersimpan',
        description: 'Audio setoran telah dihapus otomatis.',
      });
    }
    await dashboardAsync.reload();
  };

  const handleRemindStudent = async (studentId: string, studentName: string) => {
    if (!user) return;
    setRemindingId(studentId);
    try {
      await statsService.sendReminder(studentId, user.id, 'daily_report');
      showToast({
        variant: 'success',
        title: `Pengingat dikirim ke ${studentName}`,
      });
    } finally {
      setRemindingId(null);
    }
  };

  const firstName = user?.full_name.split(',')[0] ?? 'Wali';
  const ramadhanDay = data ? getRamadhanDayNumber(data.season.start_date, todayDate) : 1;

  const barData = PRAYER_SHORT.map((p) => ({
    key: p.key,
    label: p.label,
    value: data?.stats.jamaah_by_prayer[p.key] ?? 0,
  }));

  return (
    <AppShell pendingReviewCount={data?.totalQueue ?? 0}>
      <div className="flex flex-col gap-6">
        <TopBar
          greeting={`Assalamu'alaikum, Ust. ${firstName}`}
          subtitle={`${user?.class_name ? `Wali ${user.class_name}` : 'Koordinator Perwalian'} · Ramadhan ${data?.season.hijri_year ?? '1448 H'}`}
          searchValue={search}
          onSearchChange={setSearch}
          notificationCount={data?.totalQueue ?? 0}
          onNotificationClick={() => navigate('/wali/antrean')}
          onLogout={() => void logout().then(() => navigate('/masuk'))}
        />

        {/* Filter Cakupan */}
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="inline-flex p-1 rounded-[20px] clay-in gap-1" role="group" aria-label="Cakupan data siswa">
            <button
              type="button"
              aria-pressed={!includeAllClasses}
              onClick={() => setIncludeAllClasses(false)}
              className={`min-h-[44px] px-4 py-2 rounded-[16px] text-xs font-bold cursor-pointer transition-all ${
                !includeAllClasses ? 'clay-cyan text-[#06323F]' : 'text-[#3F6B78]'
              }`}
            >
              Siswa binaan saya
            </button>
            <button
              type="button"
              aria-pressed={includeAllClasses}
              onClick={() => setIncludeAllClasses(true)}
              className={`min-h-[44px] px-4 py-2 rounded-[16px] text-xs font-bold cursor-pointer transition-all ${
                includeAllClasses ? 'clay-cyan text-[#06323F]' : 'text-[#3F6B78]'
              }`}
            >
              Semua kelas
            </button>
          </div>
          {nextPrayer && (
            <p className="text-xs font-bold text-[#3F6B78] tabular-nums">
              Waktu berikutnya: <strong className="text-[#0A3D4D]">{nextPrayer.label} {nextPrayer.time}</strong> ({nextPrayer.countdownText})
            </p>
          )}
        </div>

        {dashboardAsync.loading && !data ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <Skeleton className="h-56 lg:col-span-8 rounded-[34px]" />
            <Skeleton className="h-56 lg:col-span-4 rounded-[34px]" />
            <Skeleton className="h-32 lg:col-span-12 rounded-[32px]" />
          </div>
        ) : dashboardAsync.error ? (
          <Card tone="surface">
            <p className="text-sm font-bold text-[#9F1D2E]">{dashboardAsync.error}</p>
            <Button variant="cyan" size="sm" className="mt-3" onClick={() => void dashboardAsync.reload()}>
              Muat Ulang
            </Button>
          </Card>
        ) : data ? (
          <>
            {/* Hero Row: Kartu Hero Cyan + Kartu Ring Persentase */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
              <Card tone="cyan" padding="lg" className="lg:col-span-8 flex flex-col justify-between gap-5">
                <div className="flex flex-col gap-3">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <Chip tone="yellow">Hari ke-{ramadhanDay} dari 30</Chip>
                    {schedule && (
                      <span className="text-xs font-bold text-[#06323F] tabular-nums">
                        Imsak {schedule.imsak}
                      </span>
                    )}
                  </div>

                  <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#06323F] [text-wrap:balance]">
                    {data.stats.reported_today} dari {data.stats.total_students} siswa sudah melapor hari ini
                  </h2>
                  <p className="text-sm font-semibold text-[#06323F]">
                    Ada <strong className="tabular-nums">{data.totalQueue}</strong> kiriman menunggu diperiksa dan diverifikasi.
                  </p>

                  <div className="flex items-center gap-3 flex-wrap pt-1">
                    <Button
                      variant="yellow"
                      onClick={() => navigate('/wali/antrean')}
                      leftIcon={<ClipboardCheck className="w-4 h-4" aria-hidden="true" />}
                    >
                      Periksa antrean
                    </Button>
                    <Button
                      variant="surface"
                      onClick={() => navigate('/wali/rekap')}
                      leftIcon={<FileSpreadsheet className="w-4 h-4" aria-hidden="true" />}
                    >
                      Lihat rekap
                    </Button>
                  </div>
                </div>

                {/* Lima kartu jadwal sholat */}
                {schedule && (
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                    {PRAYER_SHORT.map((p) => {
                      const isNext = nextPrayer?.prayer === p.key;
                      return (
                        <div
                          key={p.key}
                          className={`rounded-[20px] p-2.5 text-center transition-transform ${
                            isNext ? 'clay-yellow text-[#06323F]' : 'bg-[#F4FDFE] text-[#0A3D4D]'
                          }`}
                        >
                          <p className="text-[11px] font-bold truncate">{p.label}</p>
                          <p className="font-display text-sm sm:text-base font-bold tabular-nums mt-0.5">
                            {schedule[p.key]}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                )}
              </Card>

              <Card tone="surface" padding="lg" className="lg:col-span-4 flex flex-col items-center justify-center text-center gap-3">
                <ProgressRing
                  percent={data.stats.report_completion_pct}
                  size={134}
                  strokeWidth={13}
                  label="Laporan masuk"
                  accent="cyan"
                />
                <div>
                  <h3 className="font-display text-lg font-bold text-[#0A3D4D]">
                    Partisipasi Harian
                  </h3>
                  <p className="text-xs font-semibold text-[#3F6B78] mt-0.5 tabular-nums">
                    {data.stats.reported_today} siswa aktif melapor hari ini
                  </p>
                </div>
              </Card>
            </div>

            {/* Empat Kartu Ringkasan */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <Card tone="surface" padding="sm" className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-[16px] clay-cyan flex items-center justify-center shrink-0">
                  <CheckCircle2 className="w-5 h-5 text-[#06323F]" aria-hidden="true" />
                </div>
                <div>
                  <p className="text-xs font-bold text-[#3F6B78]">Laporan masuk</p>
                  <p className="font-display text-2xl font-bold text-[#0A3D4D] tabular-nums">
                    {data.stats.reported_today}
                  </p>
                </div>
              </Card>

              <Card tone="surface" padding="sm" className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-[16px] clay-yellow flex items-center justify-center shrink-0">
                  <Clock className="w-5 h-5 text-[#06323F]" aria-hidden="true" />
                </div>
                <div>
                  <p className="text-xs font-bold text-[#3F6B78]">Menunggu verifikasi</p>
                  <p className="font-display text-2xl font-bold text-[#0A3D4D] tabular-nums">
                    {data.stats.pending_reviews}
                  </p>
                </div>
              </Card>

              <Card tone="surface" padding="sm" className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-[16px] bg-[#CEF3F8] flex items-center justify-center shrink-0">
                  <Mic className="w-5 h-5 text-[#0A3D4D]" aria-hidden="true" />
                </div>
                <div>
                  <p className="text-xs font-bold text-[#3F6B78]">Setoran hafalan</p>
                  <p className="font-display text-2xl font-bold text-[#0A3D4D] tabular-nums">
                    {data.stats.pending_memorizations}
                  </p>
                </div>
              </Card>

              <Card tone="surface" padding="sm" className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-[16px] bg-[#FFE9A8] flex items-center justify-center shrink-0">
                  <UtensilsCrossed className="w-5 h-5 text-[#06323F]" aria-hidden="true" />
                </div>
                <div>
                  <p className="text-xs font-bold text-[#3F6B78]">Puasa penuh</p>
                  <p className="font-display text-2xl font-bold text-[#0A3D4D] tabular-nums">
                    {data.stats.full_fasting_today}
                  </p>
                </div>
              </Card>
            </div>

            {/* Grafik Batang + Progres Target Ramadhan */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <Card tone="surface" className="lg:col-span-6 flex flex-col justify-between gap-2">
                <div>
                  <h2 className="font-display text-xl font-bold text-[#0A3D4D]">
                    Sholat berjamaah hari ini
                  </h2>
                  <p className="text-xs font-semibold text-[#3F6B78]">
                    Waktu dengan jamaah tertinggi ditandai kuning
                  </p>
                </div>
                <BarChart data={barData} unitLabel="siswa berjamaah" />
              </Card>

              <Card tone="surface" className="lg:col-span-6 flex flex-col justify-between gap-4">
                <div>
                  <h2 className="font-display text-xl font-bold text-[#0A3D4D]">
                    Progres target Ramadhan
                  </h2>
                  <p className="text-xs font-semibold text-[#3F6B78]">
                    Capaian kumulatif siswa binaan hingga hari ke-{ramadhanDay}
                  </p>
                </div>
                <div className="flex flex-col gap-3.5">
                  {[
                    {
                      label: 'Kehadiran Sholat 5 Waktu',
                      pct: data.stats.ramadhan_targets.sholat_pct,
                      tone: 'clay-cyan',
                    },
                    {
                      label: 'Target Tilawah Harian',
                      pct: data.stats.ramadhan_targets.tilawah_pct,
                      tone: 'clay-yellow',
                    },
                    {
                      label: 'Setoran Hafalan Terilai',
                      pct: data.stats.ramadhan_targets.hafalan_pct,
                      tone: 'clay-cyan',
                    },
                    {
                      label: 'Puasa Ramadhan Penuh',
                      pct: data.stats.ramadhan_targets.puasa_pct,
                      tone: 'clay-yellow',
                    },
                  ].map((item) => (
                    <div key={item.label} className="flex flex-col gap-1.5">
                      <div className="flex items-center justify-between text-xs font-bold">
                        <span className="text-[#0A3D4D]">{item.label}</span>
                        <span className="text-[#3F6B78] tabular-nums">{item.pct}%</span>
                      </div>
                      <div className="h-4 rounded-full clay-in p-0.5">
                        <div
                          className={`h-full rounded-full ${item.tone}`}
                          style={{ width: `${Math.max(4, item.pct)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </Card>
            </div>

            {/* Antrean Verifikasi (HTML table asli) + Perlu Perhatian */}
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
              <Card tone="surface" className="xl:col-span-8 flex flex-col gap-4">
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <div>
                    <h2 className="font-display text-xl font-bold text-[#0A3D4D]">
                      Antrean verifikasi
                    </h2>
                    <p className="text-xs font-semibold text-[#3F6B78]">
                      Foto dan suara baru dimuat saat tombol Periksa dibuka
                    </p>
                  </div>
                  {prayerItemsInQueue.length > 0 && (
                    <Button
                      variant="yellow"
                      size="sm"
                      loading={bulkApproving}
                      onClick={() => void handleBulkApprove()}
                      leftIcon={<CheckCheck className="w-4 h-4" aria-hidden="true" />}
                    >
                      {selectedIds.length > 0
                        ? `Setujui (${selectedIds.length})`
                        : 'Setujui semua'}
                    </Button>
                  )}
                </div>

                {data.queue.length === 0 ? (
                  <EmptyState
                    icon={<CheckCircle2 className="w-6 h-6" />}
                    title="Antrean verifikasi kosong"
                    description="Seluruh laporan sholat dan setoran hafalan siswa sudah diperiksa."
                  />
                ) : (
                  <div className="w-full overflow-x-auto rounded-[24px] bg-[#E8F8FB] p-1">
                    <table className="w-full border-collapse text-left text-sm">
                      <thead>
                        <tr className="border-b border-[#0A3D4D]/10 text-xs font-extrabold text-[#3F6B78]">
                          <th scope="col" className="py-3 px-2 w-12">
                            <span className="sr-only">Pilih</span>
                          </th>
                          <th scope="col" className="py-3 px-3">Siswa</th>
                          <th scope="col" className="py-3 px-3">Jenis</th>
                          <th scope="col" className="py-3 px-3">Bukti</th>
                          <th scope="col" className="py-3 px-3">Dikirim</th>
                          <th scope="col" className="py-3 px-3">Status</th>
                          <th scope="col" className="py-3 px-3 text-right">Aksi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#0A3D4D]/8">
                        {data.queue.map((item) => (
                          <tr key={item.id} className="hover:bg-[#F4FDFE] transition-colors">
                            <td className="py-1.5 px-2">
                              {item.kind === 'prayer' && !mustCheckPhoto(item) && (
                                <label className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={selectedIds.includes(item.id)}
                                    onChange={() => toggleSelect(item.id)}
                                    aria-label={`Pilih laporan ${item.student_name}`}
                                    className="w-5 h-5 accent-[#29CFE0] cursor-pointer"
                                  />
                                </label>
                              )}
                            </td>
                            <td className="py-3 px-3">
                              <p className="font-bold text-[#0A3D4D] whitespace-nowrap">
                                {item.student_name}
                              </p>
                              <p className="text-xs font-semibold text-[#3F6B78]">
                                {item.class_name}
                              </p>
                            </td>
                            <td className="py-3 px-3 font-semibold text-[#0A3D4D] whitespace-nowrap">
                              {item.label}
                            </td>
                            <td className="py-3 px-3 whitespace-nowrap">
                              {item.has_photo ? (
                                mustCheckPhoto(item) ? (
                                  <Chip tone="danger">Wajib periksa foto</Chip>
                                ) : (
                                  <Chip tone="yellow">Foto</Chip>
                                )
                              ) : item.has_audio ? (
                                <Chip tone="cyan">Suara</Chip>
                              ) : (
                                <span className="text-xs font-semibold text-[#3F6B78]">
                                  Tanpa foto
                                </span>
                              )}
                            </td>
                            <td className="py-3 px-3 text-xs font-semibold text-[#3F6B78] whitespace-nowrap tabular-nums">
                              {formatTanggalWaktuId(item.submitted_at)}
                            </td>
                            <td className="py-3 px-3 whitespace-nowrap">
                              <Chip tone="neutral">Menunggu</Chip>
                            </td>
                            <td className="py-3 px-3 text-right">
                              <Button
                                variant="surface"
                                size="sm"
                                aria-label={`Periksa laporan ${item.student_name}`}
                                onClick={() => setActiveReview(item)}
                                leftIcon={<Eye className="w-4 h-4" aria-hidden="true" />}
                              >
                                Periksa
                              </Button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </Card>

              <Card tone="surface" className="xl:col-span-4 flex flex-col gap-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="font-display text-xl font-bold text-[#0A3D4D]">
                      Perlu perhatian
                    </h2>
                    <p className="text-xs font-semibold text-[#3F6B78]">
                      Siswa yang belum melapor hari ini
                    </p>
                  </div>
                  <BellRing className="w-5 h-5 text-[#0A3D4D]" aria-hidden="true" />
                </div>

                {data.attention.length === 0 ? (
                  <EmptyState
                    icon={<CheckCircle2 className="w-6 h-6" />}
                    title="Semua siswa sudah melapor"
                    description="Tidak ada siswa binaan yang terlewat hari ini."
                  />
                ) : (
                  <div className="flex flex-col gap-2.5">
                    {data.attention.map((stu) => (
                      <div
                        key={stu.student_id}
                        className="rounded-[22px] bg-[#E8F8FB] p-3.5 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <p className="font-bold text-sm text-[#0A3D4D] truncate">
                            {stu.student_name}
                          </p>
                          <p className="text-xs font-semibold text-[#3F6B78] truncate">
                            {stu.class_name} · {stu.reason}
                          </p>
                        </div>
                        <Button
                          variant="yellow"
                          size="sm"
                          aria-label={`Kirim pengingat ke ${stu.student_name}`}
                          loading={remindingId === stu.student_id}
                          onClick={() => void handleRemindStudent(stu.student_id, stu.student_name)}
                          leftIcon={<Send className="w-3.5 h-3.5" aria-hidden="true" />}
                        >
                          Ingatkan
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </Card>
            </div>

            {/* Strip 30 Hari Perjalanan Ramadhan */}
            <Card tone="surface" className="flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div>
                  <h2 className="font-display text-xl font-bold text-[#0A3D4D]">
                    Perjalanan Ramadhan
                  </h2>
                  <p className="text-xs font-semibold text-[#3F6B78]">
                    Selesai (cyan), hari ini (kuning), akan datang (pucat)
                  </p>
                </div>
                <span className="text-xs font-bold text-[#3F6B78] tabular-nums">
                  {data.season.hijri_year} · Hari ke-{ramadhanDay} dari 30
                </span>
              </div>
              <DayStrip days={data.strip} />
            </Card>
          </>
        ) : null}
      </div>

      <ReviewDrawer
        item={activeReview}
        onClose={() => setActiveReview(null)}
        onApprovePrayer={handleApprovePrayer}
        onRejectPrayer={handleRejectPrayer}
        onGradeMemorization={handleGradeMemo}
      />
    </AppShell>
  );
}
