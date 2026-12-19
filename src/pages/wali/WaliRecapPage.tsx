import { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  CalendarRange,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Mic,
  Printer,
  School,
  Users,
  X,
} from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AppShell } from '../../components/layout/AppShell';
import { TopBar } from '../../components/layout/TopBar';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Chip } from '../../components/ui/Chip';
import { EmptyState } from '../../components/ui/EmptyState';
import { Skeleton } from '../../components/ui/Skeleton';
import { useAsync } from '../../hooks/useAsync';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { addDaysToReportDate, formatTanggalId, getTodayReportDate } from '../../lib/dates';
import { env } from '../../lib/env';
import { adminService, prayerReportService, reviewService, statsService } from '../../services';
import { WaliRecapClassRow, WaliRecapStudentRow } from '../../types';

type PeriodPreset = 'pekan1' | 'pekan2' | 'pekan3' | 'pekan4' | 'akhir' | 'kustom';
type ViewMode = 'students' | 'classes' | 'print';

const PERIOD_OPTIONS: Array<{ key: PeriodPreset; label: string }> = [
  { key: 'pekan1', label: 'Pekan 1 (Hari 1–7)' },
  { key: 'pekan2', label: 'Pekan 2 (Hari 8–14)' },
  { key: 'pekan3', label: 'Pekan 3 (Hari 15–21)' },
  { key: 'pekan4', label: 'Pekan 4 (Hari 22–30)' },
  { key: 'akhir', label: 'Akhir Ramadhan (Hari 1–30)' },
  { key: 'kustom', label: 'Rentang Kustom' },
];

function csvEscape(value: string | number | null | undefined): string {
  const raw = value === null || value === undefined ? '' : String(value);
  if (raw.includes(',') || raw.includes('"') || raw.includes('\n')) {
    return `"${raw.replace(/"/g, '""')}"`;
  }
  return raw;
}

function downloadCsv(filename: string, headers: string[], rows: Array<Array<string | number>>) {
  const lines = [
    headers.map(csvEscape).join(','),
    ...rows.map((r) => r.map(csvEscape).join(',')),
  ];
  const csvContent = `\uFEFF${lines.join('\r\n')}`;
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

interface PrintSheetProps {
  schoolName: string;
  hijriYear: string;
  periodLabel: string;
  fromDate: string;
  toDate: string;
  scopeLabel: string;
  waliName: string;
  printedDate: string;
  mode: 'students' | 'classes';
  students: WaliRecapStudentRow[];
  classes: WaliRecapClassRow[];
}

function PrintSheet({
  schoolName,
  hijriYear,
  periodLabel,
  fromDate,
  toDate,
  scopeLabel,
  waliName,
  printedDate,
  mode,
  students,
  classes,
}: PrintSheetProps) {
  return (
    <section
      aria-label="Lembar Cetak A4 Rekap Ibadah"
      className="print-sheet bg-white text-slate-900 rounded-[28px] p-6 sm:p-8 shadow-md border border-slate-200"
    >
      {/* Kop Sekolah */}
      <div className="border-b-2 border-slate-900 pb-4 mb-5 text-center">
        <p className="text-base sm:text-lg font-extrabold uppercase tracking-wide text-slate-900">
          {schoolName}
        </p>
        <h2 className="text-sm sm:text-base font-bold uppercase mt-1 text-slate-800">
          Laporan Rekapitulasi Ibadah Siswa Bulan Ramadhan {hijriYear}
        </h2>
        <p className="text-xs text-slate-600 mt-0.5">
          {periodLabel} · {formatTanggalId(fromDate, false)} s.d. {formatTanggalId(toDate, false)}
        </p>
      </div>

      {/* Identitas Cakupan */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs mb-4 text-slate-800">
        <p>
          <span className="font-bold">Cakupan / Kelas:</span> {scopeLabel}
        </p>
        <p className="sm:text-right">
          <span className="font-bold">Wali Kelas:</span> {waliName}
        </p>
      </div>

      {/* Tabel Rekap */}
      {mode === 'classes' ? (
        <div className="overflow-x-auto">
          <table className="print-table w-full border-collapse text-xs text-left">
            <thead>
              <tr className="bg-slate-100 text-slate-900">
                <th className="border border-slate-400 px-2.5 py-2 text-center w-10">No</th>
                <th className="border border-slate-400 px-2.5 py-2">Kelas</th>
                <th className="border border-slate-400 px-2.5 py-2 text-center">Siswa</th>
                <th className="border border-slate-400 px-2.5 py-2 text-center">Kehadiran Sholat</th>
                <th className="border border-slate-400 px-2.5 py-2 text-center">Total Waktu Sholat</th>
                <th className="border border-slate-400 px-2.5 py-2 text-center">Tilawah (Juz)</th>
                <th className="border border-slate-400 px-2.5 py-2 text-center">Hafalan Lancar</th>
                <th className="border border-slate-400 px-2.5 py-2 text-center">Rata-rata Puasa</th>
                <th className="border border-slate-400 px-2.5 py-2 text-center w-24">Paraf Imam</th>
              </tr>
            </thead>
            <tbody>
              {classes.map((cls, idx) => (
                <tr key={cls.class_id}>
                  <td className="border border-slate-400 px-2.5 py-2 text-center tabular-nums">
                    {idx + 1}
                  </td>
                  <td className="border border-slate-400 px-2.5 py-2 font-semibold">
                    {cls.class_name}
                  </td>
                  <td className="border border-slate-400 px-2.5 py-2 text-center tabular-nums">
                    {cls.student_count}
                  </td>
                  <td className="border border-slate-400 px-2.5 py-2 text-center tabular-nums">
                    {cls.avg_prayer_attendance_pct}%
                  </td>
                  <td className="border border-slate-400 px-2.5 py-2 text-center tabular-nums">
                    {cls.total_prayers_completed}
                  </td>
                  <td className="border border-slate-400 px-2.5 py-2 text-center tabular-nums">
                    {cls.total_tilawah_juz} juz
                  </td>
                  <td className="border border-slate-400 px-2.5 py-2 text-center tabular-nums">
                    {cls.total_memorization_ayat_lancar} ayat
                  </td>
                  <td className="border border-slate-400 px-2.5 py-2 text-center tabular-nums">
                    {cls.avg_fasting_full_days} hr
                  </td>
                  <td className="border border-slate-400 px-2.5 py-2" />
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="print-table w-full border-collapse text-xs text-left">
            <thead>
              <tr className="bg-slate-100 text-slate-900">
                <th className="border border-slate-400 px-2 py-2 text-center w-9">No</th>
                <th className="border border-slate-400 px-2 py-2">Nama Siswa & NIS</th>
                <th className="border border-slate-400 px-2 py-2">Kelas</th>
                <th className="border border-slate-400 px-2 py-2 text-center">Sholat</th>
                <th className="border border-slate-400 px-2 py-2 text-center">Jamaah Masjid</th>
                <th className="border border-slate-400 px-2 py-2 text-center">Tilawah</th>
                <th className="border border-slate-400 px-2 py-2 text-center">Hafalan Lancar</th>
                <th className="border border-slate-400 px-2 py-2 text-center">Puasa Penuh</th>
                <th className="border border-slate-400 px-2 py-2 text-center w-20">Paraf Imam</th>
              </tr>
            </thead>
            <tbody>
              {students.map((stu, idx) => (
                <tr key={stu.student_id}>
                  <td className="border border-slate-400 px-2 py-2 text-center tabular-nums">
                    {idx + 1}
                  </td>
                  <td className="border border-slate-400 px-2 py-2">
                    <p className="font-semibold text-slate-900">{stu.student_name}</p>
                    <p className="text-[10px] text-slate-600 tabular-nums">NIS: {stu.nis ?? '-'}</p>
                  </td>
                  <td className="border border-slate-400 px-2 py-2 whitespace-nowrap">
                    {stu.class_name}
                  </td>
                  <td className="border border-slate-400 px-2 py-2 text-center tabular-nums whitespace-nowrap">
                    {stu.prayers_completed}/{stu.prayers_expected} ({stu.prayer_attendance_pct}%)
                  </td>
                  <td className="border border-slate-400 px-2 py-2 text-center tabular-nums">
                    {stu.prayers_jamaah_masjid}
                  </td>
                  <td className="border border-slate-400 px-2 py-2 text-center tabular-nums whitespace-nowrap">
                    {stu.tilawah_juz} juz
                  </td>
                  <td className="border border-slate-400 px-2 py-2 text-center tabular-nums whitespace-nowrap">
                    {stu.memorization_ayat_lancar} ayat
                  </td>
                  <td className="border border-slate-400 px-2 py-2 text-center tabular-nums whitespace-nowrap">
                    {stu.fasting_full_days} hari
                  </td>
                  <td className="border border-slate-400 px-2 py-2" />
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Kolom Tanda Tangan Imam & Wali */}
      <div className="print-avoid-break mt-8 grid grid-cols-2 gap-8 text-xs text-slate-900">
        <div className="text-center">
          <p className="font-semibold">Mengetahui,</p>
          <p className="font-bold mt-0.5">Imam Masjid / Orang Tua / Wali Murid</p>
          <div className="h-20" />
          <p className="font-semibold">( .................................................. )</p>
        </div>

        <div className="text-center">
          <p className="font-semibold">{formatTanggalId(printedDate, false)}</p>
          <p className="font-bold mt-0.5">Wali Kelas</p>
          <div className="h-20" />
          <p className="font-bold underline">{waliName}</p>
        </div>
      </div>
    </section>
  );
}

export function WaliRecapPage() {
  const { user, logout } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const focusedStudentId = searchParams.get('studentId') ?? '';
  const todayDate = getTodayReportDate();

  const [period, setPeriod] = useState<PeriodPreset>('akhir');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const [includeAllClasses, setIncludeAllClasses] = useState(false);
  const [classId, setClassId] = useState('');
  const [viewMode, setViewMode] = useState<ViewMode>(focusedStudentId ? 'print' : 'students');
  const [search, setSearch] = useState('');

  const metaAsync = useAsync(async () => {
    if (!user) throw new Error('Pengguna tidak ditemukan');
    const [season, classes, queue] = await Promise.all([
      prayerReportService.getActiveSeason(),
      adminService.listClasses(),
      reviewService.getReviewQueue({
        waliId: user.id,
        status: 'menunggu',
        page: 1,
        pageSize: 1,
      }),
    ]);
    return { season, classes, pendingCount: queue.total };
  }, [user?.id]);

  const season = metaAsync.data?.season;

  useEffect(() => {
    if (season && !customFrom && !customTo) {
      setCustomFrom(season.start_date);
      setCustomTo(season.end_date);
    }
  }, [season, customFrom, customTo]);

  const { fromDate, toDate, periodLabel } = useMemo(() => {
    const start = season?.start_date ?? todayDate;
    const end = season?.end_date ?? todayDate;

    switch (period) {
      case 'pekan1':
        return {
          fromDate: start,
          toDate: addDaysToReportDate(start, 6),
          periodLabel: 'Rekap Pekan 1 (Hari 1–7)',
        };
      case 'pekan2':
        return {
          fromDate: addDaysToReportDate(start, 7),
          toDate: addDaysToReportDate(start, 13),
          periodLabel: 'Rekap Pekan 2 (Hari 8–14)',
        };
      case 'pekan3':
        return {
          fromDate: addDaysToReportDate(start, 14),
          toDate: addDaysToReportDate(start, 20),
          periodLabel: 'Rekap Pekan 3 (Hari 15–21)',
        };
      case 'pekan4':
        return {
          fromDate: addDaysToReportDate(start, 21),
          toDate: end,
          periodLabel: 'Rekap Pekan 4 (Hari 22–30)',
        };
      case 'kustom': {
        const f = customFrom || start;
        const t = customTo && customTo >= f ? customTo : f;
        return {
          fromDate: f,
          toDate: t,
          periodLabel: 'Rekap Periode Kustom',
        };
      }
      case 'akhir':
      default:
        return {
          fromDate: start,
          toDate: end,
          periodLabel: 'Rekap Akhir Ramadhan (Hari 1–30)',
        };
    }
  }, [period, season, todayDate, customFrom, customTo]);

  const recapAsync = useAsync(async () => {
    if (!user || !season) return null;
    return statsService.getWaliRecap({
      waliId: user.id,
      includeAllClasses: includeAllClasses || Boolean(focusedStudentId),
      classId: classId || undefined,
      fromDate,
      toDate,
    });
  }, [user?.id, season?.id, includeAllClasses, classId, fromDate, toDate, focusedStudentId]);

  const filteredStudents = useMemo(() => {
    const all = recapAsync.data?.students ?? [];
    const byStudent = focusedStudentId
      ? all.filter((s) => s.student_id === focusedStudentId)
      : all;
    const q = search.trim().toLowerCase();
    if (!q) return byStudent;
    return byStudent.filter(
      (s) =>
        s.student_name.toLowerCase().includes(q) ||
        s.class_name.toLowerCase().includes(q) ||
        (s.nis ?? '').toLowerCase().includes(q)
    );
  }, [recapAsync.data?.students, focusedStudentId, search]);

  const classesData = useMemo(() => {
    const list = recapAsync.data?.classes ?? [];
    const q = search.trim().toLowerCase();
    if (!q) return list;
    return list.filter((c) => c.class_name.toLowerCase().includes(q));
  }, [recapAsync.data?.classes, search]);

  const aggregateStats = useMemo(() => {
    const count = filteredStudents.length;
    if (count === 0) {
      return {
        avgAttendance: 0,
        totalTilawah: 0,
        totalMemorizedAyat: 0,
      };
    }
    const avgAttendance = Math.round(
      filteredStudents.reduce((acc, s) => acc + s.prayer_attendance_pct, 0) / count
    );
    const totalTilawah =
      Math.round(filteredStudents.reduce((acc, s) => acc + s.tilawah_juz, 0) * 100) / 100;
    const totalMemorizedAyat = filteredStudents.reduce(
      (acc, s) => acc + s.memorization_ayat_lancar,
      0
    );
    return { avgAttendance, totalTilawah, totalMemorizedAyat };
  }, [filteredStudents]);

  const scopeLabel = useMemo(() => {
    if (focusedStudentId && filteredStudents[0]) {
      return `Individu: ${filteredStudents[0].student_name} (${filteredStudents[0].class_name})`;
    }
    if (classId) {
      const found = metaAsync.data?.classes.find((c) => c.id === classId);
      return found ? `Kelas ${found.name}` : 'Kelas Terpilih';
    }
    if (includeAllClasses) return 'Seluruh Kelas';
    return user?.class_name ? `Siswa Binaan (${user.class_name})` : 'Siswa Binaan';
  }, [focusedStudentId, filteredStudents, classId, metaAsync.data?.classes, includeAllClasses, user?.class_name]);

  const handleExportCsv = () => {
    if (!recapAsync.data) return;

    if (viewMode === 'classes') {
      if (classesData.length === 0) {
        showToast({ variant: 'error', title: 'Tidak ada data kelas untuk diekspor' });
        return;
      }
      downloadCsv(
        `rekap-kelas-ramadhan-${fromDate}_${toDate}.csv`,
        [
          'Kelas',
          'Jumlah Siswa',
          'Rata-rata Kehadiran Sholat (%)',
          'Total Sholat Selesai',
          'Total Tilawah (Juz)',
          'Total Hafalan Lancar (Ayat)',
          'Rata-rata Puasa Penuh (Hari)',
        ],
        classesData.map((c) => [
          c.class_name,
          c.student_count,
          c.avg_prayer_attendance_pct,
          c.total_prayers_completed,
          c.total_tilawah_juz,
          c.total_memorization_ayat_lancar,
          c.avg_fasting_full_days,
        ])
      );
      showToast({
        variant: 'success',
        title: 'CSV rekap per kelas diunduh',
      });
      return;
    }

    if (filteredStudents.length === 0) {
      showToast({ variant: 'error', title: 'Tidak ada data siswa untuk diekspor' });
      return;
    }

    downloadCsv(
      `rekap-siswa-ramadhan-${fromDate}_${toDate}.csv`,
      [
        'Nama Siswa',
        'NIS',
        'Kelas',
        'Hari Periode',
        'Sholat Selesai',
        'Target Sholat',
        'Kehadiran Sholat (%)',
        'Jamaah Masjid',
        'Jamaah Rumah',
        'Munfarid',
        'Tidak Sholat',
        'Tilawah (Juz)',
        'Hafalan Lancar (Ayat)',
        'Puasa Penuh (Hari)',
        'Uzur Puasa (Hari)',
      ],
      filteredStudents.map((s) => [
        s.student_name,
        s.nis ?? '-',
        s.class_name,
        s.days_count,
        s.prayers_completed,
        s.prayers_expected,
        s.prayer_attendance_pct,
        s.prayers_jamaah_masjid,
        s.prayers_jamaah_rumah,
        s.prayers_munfarid,
        s.prayers_tidak,
        s.tilawah_juz,
        s.memorization_ayat_lancar,
        s.fasting_full_days,
        s.fasting_uzur_days,
      ])
    );
    showToast({
      variant: 'success',
      title: 'CSV rekap per siswa diunduh',
    });
  };

  const handlePrint = () => {
    window.print();
  };

  const clearFocusedStudent = () => {
    const next = new URLSearchParams(searchParams);
    next.delete('studentId');
    setSearchParams(next, { replace: true });
    if (viewMode === 'print') {
      setViewMode('students');
    }
  };

  const classes = metaAsync.data?.classes ?? [];
  const printMode: 'students' | 'classes' = viewMode === 'classes' ? 'classes' : 'students';

  return (
    <AppShell pendingReviewCount={metaAsync.data?.pendingCount ?? 0}>
      <div className="flex flex-col gap-5">
        <div className="no-print flex flex-col gap-5">
          <TopBar
            greeting="Rekap & Laporan Ramadhan"
            subtitle={`Agregasi mingguan & akhir Ramadhan · ${env.schoolName}`}
            searchValue={search}
            onSearchChange={setSearch}
            searchPlaceholder="Cari siswa atau kelas..."
            notificationCount={metaAsync.data?.pendingCount ?? 0}
            onNotificationClick={() => navigate('/wali/antrean')}
            onLogout={() => void logout().then(() => navigate('/masuk'))}
          />

          {focusedStudentId && filteredStudents[0] && (
            <div className="rounded-[22px] bg-[#FFE9A8] px-4 py-3 flex items-center justify-between gap-3 flex-wrap">
              <p className="text-xs font-bold text-[#06323F]">
                Menampilkan rekap khusus siswa:{' '}
                <strong>{filteredStudents[0].student_name}</strong> ({filteredStudents[0].class_name})
              </p>
              <Button
                variant="surface"
                size="sm"
                onClick={clearFocusedStudent}
                leftIcon={<X className="w-3.5 h-3.5" aria-hidden="true" />}
              >
                Tampilkan Semua Siswa
              </Button>
            </div>
          )}

          {/* Panel Filter & Aksi */}
          <Card tone="surface" className="flex flex-col gap-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              {/* Pilihan Periode */}
              <div className="flex items-center gap-2 flex-wrap" role="group" aria-label="Pilih periode rekap">
                <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#3F6B78] mr-1">
                  <CalendarRange className="w-4 h-4 text-[#0A3D4D]" aria-hidden="true" />
                  Periode:
                </span>
                {PERIOD_OPTIONS.map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    aria-pressed={period === opt.key}
                    onClick={() => setPeriod(opt.key)}
                    className={`min-h-[44px] px-3.5 py-2 rounded-[16px] text-xs font-bold cursor-pointer transition-all ${
                      period === opt.key
                        ? 'clay-cyan text-[#06323F]'
                        : 'bg-[#E8F8FB] text-[#3F6B78] hover:text-[#0A3D4D]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {/* Tombol Ekspor & Cetak */}
              <div className="flex items-center gap-2.5 flex-wrap shrink-0">
                <Button
                  variant="surface"
                  size="sm"
                  onClick={handleExportCsv}
                  disabled={!recapAsync.data}
                  leftIcon={<Download className="w-4 h-4" aria-hidden="true" />}
                >
                  Ekspor CSV
                </Button>
                <Button
                  variant="yellow"
                  size="sm"
                  onClick={handlePrint}
                  disabled={!recapAsync.data}
                  leftIcon={<Printer className="w-4 h-4" aria-hidden="true" />}
                >
                  Cetak A4
                </Button>
              </div>
            </div>

            {period === 'kustom' && (
              <div className="flex items-center gap-3 flex-wrap pt-1">
                <label className="flex items-center gap-2 text-xs font-bold text-[#0A3D4D]">
                  <span>Dari:</span>
                  <input
                    type="date"
                    value={customFrom}
                    onChange={(e) => setCustomFrom(e.target.value)}
                    className="min-h-[44px] px-3.5 py-2 rounded-[14px] clay-in text-xs font-bold text-[#0A3D4D]"
                  />
                </label>
                <label className="flex items-center gap-2 text-xs font-bold text-[#0A3D4D]">
                  <span>Sampai:</span>
                  <input
                    type="date"
                    value={customTo}
                    onChange={(e) => setCustomTo(e.target.value)}
                    className="min-h-[44px] px-3.5 py-2 rounded-[14px] clay-in text-xs font-bold text-[#0A3D4D]"
                  />
                </label>
              </div>
            )}

            <div className="border-t border-[#0A3D4D]/10 pt-3 flex flex-col md:flex-row md:items-center justify-between gap-3">
              {/* Cakupan Kelas */}
              <div className="flex items-center gap-2 flex-wrap">
                <div className="inline-flex p-1 rounded-[20px] clay-in gap-1" role="group" aria-label="Cakupan kelas rekap">
                  <button
                    type="button"
                    aria-pressed={!includeAllClasses}
                    onClick={() => {
                      setIncludeAllClasses(false);
                      setClassId('');
                    }}
                    className={`min-h-[44px] px-3.5 py-2 rounded-[16px] text-xs font-bold cursor-pointer transition-all ${
                      !includeAllClasses ? 'clay-cyan text-[#06323F]' : 'text-[#3F6B78]'
                    }`}
                  >
                    Siswa binaan saya
                  </button>
                  <button
                    type="button"
                    aria-pressed={includeAllClasses}
                    onClick={() => setIncludeAllClasses(true)}
                    className={`min-h-[44px] px-3.5 py-2 rounded-[16px] text-xs font-bold cursor-pointer transition-all ${
                      includeAllClasses ? 'clay-cyan text-[#06323F]' : 'text-[#3F6B78]'
                    }`}
                  >
                    Semua kelas
                  </button>
                </div>

                {includeAllClasses && (
                  <select
                    value={classId}
                    onChange={(e) => setClassId(e.target.value)}
                    aria-label="Filter kelas rekap"
                    className="min-h-[44px] px-3.5 py-2 rounded-[16px] clay-in text-xs font-bold text-[#0A3D4D]"
                  >
                    <option value="">Semua kelas ({classes.length})</option>
                    {classes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              {/* Tab Tampilan */}
              <div
                className="inline-flex p-1 rounded-[20px] clay-in gap-1 self-start md:self-auto flex-wrap"
                role="tablist"
                aria-label="Mode tampilan rekap"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={viewMode === 'students'}
                  onClick={() => setViewMode('students')}
                  className={`min-h-[44px] px-3.5 py-2 rounded-[16px] text-xs font-bold cursor-pointer transition-all inline-flex items-center gap-1.5 ${
                    viewMode === 'students' ? 'clay-yellow text-[#06323F]' : 'text-[#3F6B78]'
                  }`}
                >
                  <Users className="w-3.5 h-3.5" aria-hidden="true" />
                  Per Siswa
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={viewMode === 'classes'}
                  onClick={() => setViewMode('classes')}
                  className={`min-h-[44px] px-3.5 py-2 rounded-[16px] text-xs font-bold cursor-pointer transition-all inline-flex items-center gap-1.5 ${
                    viewMode === 'classes' ? 'clay-yellow text-[#06323F]' : 'text-[#3F6B78]'
                  }`}
                >
                  <School className="w-3.5 h-3.5" aria-hidden="true" />
                  Per Kelas
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={viewMode === 'print'}
                  onClick={() => setViewMode('print')}
                  className={`min-h-[44px] px-3.5 py-2 rounded-[16px] text-xs font-bold cursor-pointer transition-all inline-flex items-center gap-1.5 ${
                    viewMode === 'print' ? 'clay-yellow text-[#06323F]' : 'text-[#3F6B78]'
                  }`}
                >
                  <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                  Pratinjau Cetak A4
                </button>
              </div>
            </div>
          </Card>

          {/* Ringkasan Angka */}
          {recapAsync.data && viewMode !== 'print' && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <Card tone="surface" padding="sm" className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-[16px] clay-cyan flex items-center justify-center shrink-0">
                  <CheckCircle2 className="w-5 h-5 text-[#06323F]" aria-hidden="true" />
                </div>
                <div>
                  <p className="text-xs font-bold text-[#3F6B78]">Rata-rata Kehadiran Sholat</p>
                  <p className="font-display text-2xl font-bold text-[#0A3D4D] tabular-nums">
                    {aggregateStats.avgAttendance}%
                  </p>
                </div>
              </Card>

              <Card tone="surface" padding="sm" className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-[16px] clay-yellow flex items-center justify-center shrink-0">
                  <BookOpen className="w-5 h-5 text-[#06323F]" aria-hidden="true" />
                </div>
                <div>
                  <p className="text-xs font-bold text-[#3F6B78]">Akumulasi Tilawah</p>
                  <p className="font-display text-2xl font-bold text-[#0A3D4D] tabular-nums">
                    {aggregateStats.totalTilawah} juz
                  </p>
                </div>
              </Card>

              <Card tone="surface" padding="sm" className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-[16px] bg-[#CEF3F8] flex items-center justify-center shrink-0">
                  <Mic className="w-5 h-5 text-[#0A3D4D]" aria-hidden="true" />
                </div>
                <div>
                  <p className="text-xs font-bold text-[#3F6B78]">Hafalan Lancar Terilai</p>
                  <p className="font-display text-2xl font-bold text-[#0A3D4D] tabular-nums">
                    {aggregateStats.totalMemorizedAyat} ayat
                  </p>
                </div>
              </Card>
            </div>
          )}

          {/* Konten Utama Layar */}
          {recapAsync.loading && !recapAsync.data ? (
            <Card tone="surface" className="flex flex-col gap-3">
              <Skeleton className="h-12 w-full rounded-[20px]" />
              <Skeleton className="h-16 w-full rounded-[20px]" />
              <Skeleton className="h-16 w-full rounded-[20px]" />
              <Skeleton className="h-16 w-full rounded-[20px]" />
            </Card>
          ) : recapAsync.error ? (
            <Card tone="surface">
              <p className="text-sm font-bold text-[#9F1D2E]">{recapAsync.error}</p>
              <Button variant="cyan" size="sm" className="mt-3" onClick={() => void recapAsync.reload()}>
                Muat Ulang
              </Button>
            </Card>
          ) : recapAsync.data ? (
            <>
              {viewMode === 'students' && (
                <Card tone="surface" className="flex flex-col gap-4">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div>
                      <h2 className="font-display text-xl font-bold text-[#0A3D4D]">
                        Rekap Per Siswa ({filteredStudents.length})
                      </h2>
                      <p className="text-xs font-semibold text-[#3F6B78]">
                        {formatTanggalId(fromDate, false)} s.d. {formatTanggalId(toDate, false)} ({recapAsync.data.days_count} hari)
                      </p>
                    </div>
                    <Chip tone="cyan">{scopeLabel}</Chip>
                  </div>

                  {filteredStudents.length === 0 ? (
                    <EmptyState
                      icon={<FileSpreadsheet className="w-6 h-6" />}
                      title="Data rekap siswa kosong"
                      description="Tidak ada siswa yang sesuai dengan filter kelas atau pencarian."
                    />
                  ) : (
                    <div className="w-full overflow-x-auto rounded-[24px] bg-[#E8F8FB] p-1">
                      <table className="w-full border-collapse text-left text-sm">
                        <thead>
                          <tr className="border-b border-[#0A3D4D]/10 text-xs font-extrabold text-[#3F6B78]">
                            <th scope="col" className="py-3 px-3">Siswa</th>
                            <th scope="col" className="py-3 px-3">Kelas</th>
                            <th scope="col" className="py-3 px-3">Sholat</th>
                            <th scope="col" className="py-3 px-3">Jamaah Masjid</th>
                            <th scope="col" className="py-3 px-3">Tilawah</th>
                            <th scope="col" className="py-3 px-3">Hafalan Lancar</th>
                            <th scope="col" className="py-3 px-3">Puasa Penuh</th>
                            <th scope="col" className="py-3 px-3 text-right">Detail</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#0A3D4D]/8">
                          {filteredStudents.map((stu) => (
                            <tr key={stu.student_id} className="hover:bg-[#F4FDFE] transition-colors">
                              <td className="py-3 px-3">
                                <p className="font-bold text-[#0A3D4D] whitespace-nowrap">
                                  {stu.student_name}
                                </p>
                                <p className="text-xs font-semibold text-[#3F6B78] tabular-nums">
                                  NIS {stu.nis ?? '-'}
                                </p>
                              </td>
                              <td className="py-3 px-3 whitespace-nowrap font-semibold text-[#0A3D4D]">
                                {stu.class_name}
                              </td>
                              <td className="py-3 px-3 whitespace-nowrap tabular-nums">
                                <span className="font-extrabold text-[#0A3D4D]">
                                  {stu.prayer_attendance_pct}%
                                </span>{' '}
                                <span className="text-xs font-semibold text-[#3F6B78]">
                                  ({stu.prayers_completed}/{stu.prayers_expected})
                                </span>
                              </td>
                              <td className="py-3 px-3 whitespace-nowrap font-bold text-[#0B6B7D] tabular-nums">
                                {stu.prayers_jamaah_masjid} kali
                              </td>
                              <td className="py-3 px-3 whitespace-nowrap font-bold text-[#0A3D4D] tabular-nums">
                                {stu.tilawah_juz} juz
                              </td>
                              <td className="py-3 px-3 whitespace-nowrap font-bold text-[#0A3D4D] tabular-nums">
                                {stu.memorization_ayat_lancar} ayat
                              </td>
                              <td className="py-3 px-3 whitespace-nowrap tabular-nums">
                                <Chip tone={stu.fasting_full_days >= 10 ? 'success' : 'neutral'}>
                                  {stu.fasting_full_days} hari
                                </Chip>
                              </td>
                              <td className="py-3 px-3 text-right whitespace-nowrap">
                                <Button
                                  variant="surface"
                                  size="sm"
                                  aria-label={`Buka detail ${stu.student_name}`}
                                  onClick={() => navigate(`/wali/siswa/${stu.student_id}`)}
                                >
                                  Buka
                                </Button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </Card>
              )}

              {viewMode === 'classes' && (
                <Card tone="surface" className="flex flex-col gap-4">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div>
                      <h2 className="font-display text-xl font-bold text-[#0A3D4D]">
                        Rekap Per Kelas ({classesData.length})
                      </h2>
                      <p className="text-xs font-semibold text-[#3F6B78]">
                        {formatTanggalId(fromDate, false)} s.d. {formatTanggalId(toDate, false)} ({recapAsync.data.days_count} hari)
                      </p>
                    </div>
                    <Chip tone="cyan">{scopeLabel}</Chip>
                  </div>

                  {classesData.length === 0 ? (
                    <EmptyState
                      icon={<School className="w-6 h-6" />}
                      title="Data rekap kelas kosong"
                      description="Tidak ada kelas yang sesuai dengan filter saat ini."
                    />
                  ) : (
                    <div className="w-full overflow-x-auto rounded-[24px] bg-[#E8F8FB] p-1">
                      <table className="w-full border-collapse text-left text-sm">
                        <thead>
                          <tr className="border-b border-[#0A3D4D]/10 text-xs font-extrabold text-[#3F6B78]">
                            <th scope="col" className="py-3 px-3">Kelas</th>
                            <th scope="col" className="py-3 px-3">Jumlah Siswa</th>
                            <th scope="col" className="py-3 px-3">Rata-rata Kehadiran Sholat</th>
                            <th scope="col" className="py-3 px-3">Total Waktu Sholat</th>
                            <th scope="col" className="py-3 px-3">Total Tilawah</th>
                            <th scope="col" className="py-3 px-3">Hafalan Lancar</th>
                            <th scope="col" className="py-3 px-3">Rata-rata Puasa Penuh</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#0A3D4D]/8">
                          {classesData.map((cls) => (
                            <tr key={cls.class_id} className="hover:bg-[#F4FDFE] transition-colors">
                              <td className="py-3 px-3 font-bold text-[#0A3D4D] whitespace-nowrap">
                                {cls.class_name}
                              </td>
                              <td className="py-3 px-3 font-semibold text-[#0A3D4D] tabular-nums">
                                {cls.student_count} siswa
                              </td>
                              <td className="py-3 px-3 font-extrabold text-[#0B6B7D] tabular-nums">
                                {cls.avg_prayer_attendance_pct}%
                              </td>
                              <td className="py-3 px-3 font-semibold text-[#0A3D4D] tabular-nums">
                                {cls.total_prayers_completed} waktu
                              </td>
                              <td className="py-3 px-3 font-bold text-[#0A3D4D] tabular-nums">
                                {cls.total_tilawah_juz} juz
                              </td>
                              <td className="py-3 px-3 font-bold text-[#0A3D4D] tabular-nums">
                                {cls.total_memorization_ayat_lancar} ayat
                              </td>
                              <td className="py-3 px-3 font-bold text-[#0A3D4D] tabular-nums">
                                {cls.avg_fasting_full_days} hari
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </Card>
              )}
            </>
          ) : null}
        </div>

        {/* Lembar Cetak A4: tampil di layar saat mode Pratinjau Cetak A4, atau otomatis saat print dari tab mana saja */}
        {recapAsync.data && season && user && (
          <div className={viewMode === 'print' ? 'block' : 'print-only'}>
            <PrintSheet
              schoolName={env.schoolName}
              hijriYear={season.hijri_year}
              periodLabel={periodLabel}
              fromDate={fromDate}
              toDate={toDate}
              scopeLabel={scopeLabel}
              waliName={user.full_name}
              printedDate={todayDate}
              mode={printMode}
              students={filteredStudents}
              classes={classesData}
            />
          </div>
        )}
      </div>
    </AppShell>
  );
}
