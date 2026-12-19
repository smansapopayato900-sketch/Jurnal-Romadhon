import { useState } from 'react';
import {
  BellRing,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Eye,
  Flame,
  Mic,
  Send,
  Users,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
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
import { getTodayReportDate } from '../../lib/dates';
import { adminService, prayerReportService, reviewService, statsService } from '../../services';
import { FastingStatus } from '../../types';

const PAGE_SIZE = 15;

function getFastingBadge(status?: FastingStatus | null): {
  label: string;
  tone: 'success' | 'yellow' | 'danger' | 'neutral';
} {
  if (status === 'penuh') return { label: 'Puasa penuh', tone: 'success' };
  if (status === 'uzur') return { label: 'Uzur syar’i', tone: 'yellow' };
  if (status === 'tidak') return { label: 'Tidak puasa', tone: 'danger' };
  return { label: 'Puasa belum diisi', tone: 'neutral' };
}

export function WaliStudentsPage() {
  const { user, logout } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const todayDate = getTodayReportDate();

  const [includeAllClasses, setIncludeAllClasses] = useState(false);
  const [classId, setClassId] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [remindingId, setRemindingId] = useState<string | null>(null);

  const metaAsync = useAsync(async () => {
    if (!user) throw new Error('Pengguna tidak ditemukan');
    const [classes, season, queue] = await Promise.all([
      adminService.listClasses(),
      prayerReportService.getActiveSeason(),
      reviewService.getReviewQueue({
        waliId: user.id,
        includeAllClasses: false,
        status: 'menunggu',
        page: 1,
        pageSize: 1,
      }),
    ]);
    return { classes, season, pendingCount: queue.total };
  }, [user?.id]);

  const studentsAsync = useAsync(async () => {
    if (!user) throw new Error('Pengguna tidak ditemukan');
    const season = metaAsync.data?.season ?? (await prayerReportService.getActiveSeason());
    return statsService.getStudentsProgress({
      waliId: user.id,
      includeAllClasses,
      classId: classId || undefined,
      reportDate: todayDate,
      seasonStartDate: season.start_date,
      search,
      page,
      pageSize: PAGE_SIZE,
    });
  }, [user?.id, includeAllClasses, classId, todayDate, search, page, metaAsync.data?.season.start_date]);

  const handleRemind = async (studentId: string, studentName: string) => {
    if (!user) return;
    setRemindingId(studentId);
    try {
      await statsService.sendReminder(studentId, user.id, 'daily_report');
      showToast({
        variant: 'success',
        title: `Pengingat dikirim ke ${studentName}`,
        description: 'Log pengingat harian telah dicatat ke sistem.',
      });
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Gagal mengirim pengingat',
        description: err instanceof Error ? err.message : 'Silakan coba lagi.',
      });
    } finally {
      setRemindingId(null);
    }
  };

  const total = studentsAsync.data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const items = studentsAsync.data?.items ?? [];
  const classes = metaAsync.data?.classes ?? [];

  return (
    <AppShell pendingReviewCount={metaAsync.data?.pendingCount ?? 0}>
      <div className="flex flex-col gap-5">
        <TopBar
          greeting="Siswa Binaan"
          subtitle={`${user?.class_name ? `Perwalian ${user.class_name}` : 'Seluruh Kelas'} · Pantau status harian, kehadiran sholat, tilawah, dan hafalan`}
          searchValue={search}
          onSearchChange={(val) => {
            setSearch(val);
            setPage(1);
          }}
          searchPlaceholder="Cari nama siswa atau NIS..."
          notificationCount={metaAsync.data?.pendingCount ?? 0}
          onNotificationClick={() => navigate('/wali/antrean')}
          onLogout={() => void logout().then(() => navigate('/masuk'))}
        />

        {/* Bar Filter */}
        <Card tone="surface" padding="sm" className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-2 flex-wrap">
            <div className="inline-flex p-1 rounded-[20px] clay-in gap-1" role="group" aria-label="Cakupan siswa">
              <button
                type="button"
                aria-pressed={!includeAllClasses}
                onClick={() => {
                  setIncludeAllClasses(false);
                  setClassId('');
                  setPage(1);
                }}
                className={`min-h-[44px] px-4 py-2 rounded-[16px] text-xs font-bold cursor-pointer transition-all ${
                  !includeAllClasses ? 'clay-cyan text-[#06323F]' : 'text-[#3F6B78]'
                }`}
              >
                Siswa binaan saya
              </button>
              <button
                type="button"
                aria-pressed={includeAllClasses}
                onClick={() => {
                  setIncludeAllClasses(true);
                  setPage(1);
                }}
                className={`min-h-[44px] px-4 py-2 rounded-[16px] text-xs font-bold cursor-pointer transition-all ${
                  includeAllClasses ? 'clay-cyan text-[#06323F]' : 'text-[#3F6B78]'
                }`}
              >
                Semua kelas
              </button>
            </div>

            {includeAllClasses && (
              <>
                <label htmlFor="wali-students-class-filter" className="sr-only">
                  Filter kelas
                </label>
                <select
                  id="wali-students-class-filter"
                  value={classId}
                  onChange={(e) => {
                    setClassId(e.target.value);
                    setPage(1);
                  }}
                  aria-label="Filter kelas"
                  className="min-h-[44px] px-3.5 py-2 rounded-[16px] clay-in text-xs font-bold text-[#0A3D4D]"
                >
                  <option value="">Semua kelas ({classes.length})</option>
                  {classes.map((cls) => (
                    <option key={cls.id} value={cls.id}>
                      {cls.name}
                    </option>
                  ))}
                </select>
              </>
            )}
          </div>

          <div className="flex items-center gap-2 text-xs font-bold text-[#3F6B78] tabular-nums">
            <Users className="w-4 h-4 text-[#0A3D4D]" aria-hidden="true" />
            <span>Total {total} siswa terdaftar</span>
          </div>
        </Card>

        {/* Tabel Siswa Binaan */}
        <Card tone="surface" className="flex flex-col gap-4">
          {studentsAsync.loading && !studentsAsync.data ? (
            <div className="flex flex-col gap-3">
              <Skeleton className="h-12 w-full rounded-[20px]" />
              <Skeleton className="h-16 w-full rounded-[20px]" />
              <Skeleton className="h-16 w-full rounded-[20px]" />
              <Skeleton className="h-16 w-full rounded-[20px]" />
            </div>
          ) : studentsAsync.error ? (
            <div className="p-4 rounded-[22px] bg-[#FDE8EA] text-[#9F1D2E]">
              <p className="text-sm font-bold">{studentsAsync.error}</p>
              <Button variant="cyan" size="sm" className="mt-3" onClick={() => void studentsAsync.reload()}>
                Coba Lagi
              </Button>
            </div>
          ) : items.length === 0 ? (
            <EmptyState
              icon={<Users className="w-6 h-6" />}
              title="Belum ada siswa yang cocok"
              description="Coba ubah kata kunci pencarian atau pilih cakupan semua kelas."
            />
          ) : (
            <div className="w-full overflow-x-auto rounded-[24px] bg-[#E8F8FB] p-1">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-[#0A3D4D]/10 text-xs font-extrabold text-[#3F6B78]">
                    <th scope="col" className="py-3 px-3">Siswa</th>
                    <th scope="col" className="py-3 px-3">Kelas</th>
                    <th scope="col" className="py-3 px-3">Status Hari Ini</th>
                    <th scope="col" className="py-3 px-3">Kehadiran Sholat</th>
                    <th scope="col" className="py-3 px-3">Tilawah</th>
                    <th scope="col" className="py-3 px-3">Hafalan Lancar</th>
                    <th scope="col" className="py-3 px-3">Streak</th>
                    <th scope="col" className="py-3 px-3 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#0A3D4D]/8">
                  {items.map((row) => {
                    const fastingInfo = getFastingBadge(row.today_fasting);
                    return (
                      <tr
                        key={row.student_id}
                        className="hover:bg-[#F4FDFE] transition-colors"
                      >
                        <td className="py-2.5 px-3">
                          <div className="flex items-center gap-2.5 min-w-[180px]">
                            <Avatar name={row.student_name} size="sm" tone="cyan" />
                            <div className="min-w-0">
                              <button
                                type="button"
                                onClick={() => navigate(`/wali/siswa/${row.student_id}`)}
                                className="min-h-[44px] py-2 font-bold text-[#0A3D4D] hover:underline text-left truncate block w-full cursor-pointer"
                              >
                                {row.student_name}
                              </button>
                              <p className="text-xs font-semibold text-[#3F6B78] tabular-nums -mt-1.5">
                                NIS {row.nis ?? '-'}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap font-semibold text-[#0A3D4D]">
                          {row.class_name}
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <div className="flex flex-col gap-1 items-start">
                            <span className="text-xs font-extrabold text-[#0A3D4D] tabular-nums">
                              {row.today_prayers_count}/5 sholat hari ini
                            </span>
                            <Chip tone={fastingInfo.tone}>{fastingInfo.label}</Chip>
                          </div>
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <div className="flex items-center gap-2 min-w-[115px]">
                            <div className="flex-1 h-2.5 rounded-full clay-in overflow-hidden">
                              <div
                                className="h-full rounded-full bg-[#29CFE0]"
                                style={{ width: `${Math.max(4, row.prayer_attendance_pct)}%` }}
                              />
                            </div>
                            <span className="text-xs font-extrabold text-[#0A3D4D] tabular-nums w-10 text-right">
                              {row.prayer_attendance_pct}%
                            </span>
                          </div>
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0A3D4D] tabular-nums">
                            <BookOpen className="w-3.5 h-3.5 text-[#0B6B7D]" aria-hidden="true" />
                            {row.tilawah_total_juz} juz
                          </span>
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0A3D4D] tabular-nums">
                            <Mic className="w-3.5 h-3.5 text-[#0B6B7D]" aria-hidden="true" />
                            {row.memorization_approved_ayat} ayat
                          </span>
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <Chip tone={row.streak_days >= 3 ? 'yellow' : 'neutral'} icon={<Flame className="w-3.5 h-3.5" />}>
                            <span className="tabular-nums">{row.streak_days} hr</span>
                          </Chip>
                        </td>
                        <td className="py-3 px-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-2">
                            <Button
                              variant="surface"
                              size="sm"
                              aria-label={`Lihat detail ${row.student_name}`}
                              onClick={() => navigate(`/wali/siswa/${row.student_id}`)}
                              leftIcon={<Eye className="w-3.5 h-3.5" aria-hidden="true" />}
                            >
                              Detail
                            </Button>
                            <Button
                              variant="yellow"
                              size="sm"
                              aria-label={`Kirim pengingat ke ${row.student_name}`}
                              loading={remindingId === row.student_id}
                              onClick={() => void handleRemind(row.student_id, row.student_name)}
                              leftIcon={<Send className="w-3.5 h-3.5" aria-hidden="true" />}
                            >
                              Ingatkan
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* Paginasi */}
          {total > PAGE_SIZE && (
            <div className="flex items-center justify-between gap-3 flex-wrap pt-1">
              <p className="text-xs font-bold text-[#3F6B78] tabular-nums">
                Halaman {page} dari {totalPages} ({total} siswa)
              </p>
              <div className="flex items-center gap-2">
                <Button
                  variant="surface"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  leftIcon={<ChevronLeft className="w-4 h-4" />}
                >
                  Sebelumnya
                </Button>
                <Button
                  variant="surface"
                  size="sm"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                >
                  <span className="inline-flex items-center gap-1.5">
                    <span>Berikutnya</span>
                    <ChevronRight className="w-4 h-4" aria-hidden="true" />
                  </span>
                </Button>
              </div>
            </div>
          )}
        </Card>

        {/* Catatan informasi pengingat */}
        <div className="rounded-[22px] bg-[#FFE9A8] px-4 py-3 flex items-center gap-2.5 text-xs font-bold text-[#06323F]">
          <BellRing className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>
            Menekan tombol Ingatkan mencatat pengingat ke riwayat pembinaan siswa agar wali mudah memantau tindak lanjut.
          </span>
        </div>
      </div>
    </AppShell>
  );
}
