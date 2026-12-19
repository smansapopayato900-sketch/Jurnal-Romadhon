import { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CalendarDays,
  Download,
  FileSpreadsheet,
  Megaphone,
  School,
  Settings,
  Users,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { AppShell } from '../../components/layout/AppShell';
import { TopBar } from '../../components/layout/TopBar';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { Skeleton } from '../../components/ui/Skeleton';
import { useAsync } from '../../hooks/useAsync';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { addDaysToReportDate, formatTanggalWaktuId, getTodayReportDate } from '../../lib/dates';
import { adminService, exportService } from '../../services';
import { ExportProgress } from '../../types';

export function AdminDashboardPage() {
  const { user, logout } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const todayDate = getTodayReportDate();
  const [exporting, setExporting] = useState(false);
  const [progress, setProgress] = useState<ExportProgress | null>(null);

  const adminAsync = useAsync(async () => {
    const [usersRes, classes, seasons, exportStatus, exportLogs] = await Promise.all([
      adminService.listUsers({ page: 1, pageSize: 50 }),
      adminService.listClasses(),
      adminService.listSeasons(),
      exportService.getWeeklyExportStatus(todayDate),
      exportService.getExportLogs(),
    ]);
    return { usersRes, classes, seasons, exportStatus, exportLogs };
  }, [todayDate]);

  const data = adminAsync.data;

  const handleQuickExport = async () => {
    if (!user) return;
    setExporting(true);
    setProgress({
      step: 'Menyiapkan ekspor pekan ini...',
      current: 0,
      total: 7,
      percent: 5,
    });
    try {
      const fromDate = addDaysToReportDate(todayDate, -6);
      const result = await exportService.generateZipExport({
        exportedBy: user.id,
        rangeFrom: fromDate,
        rangeTo: todayDate,
        onProgress: (p) => setProgress(p),
      });
      const url = URL.createObjectURL(result.blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = result.filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      showToast({
        variant: 'success',
        title: 'Ekspor pekan ini berhasil',
        description: `${result.log.row_count} baris dikemas ke dalam ZIP CSV.`,
      });
      await adminAsync.reload();
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Gagal mengekspor data',
        description: err instanceof Error ? err.message : 'Terjadi kesalahan.',
      });
    } finally {
      setExporting(false);
      setTimeout(() => setProgress(null), 1000);
    }
  };

  return (
    <AppShell>
      <div className="flex flex-col gap-5">
        <TopBar
          greeting="Dasbor Admin Sekolah"
          subtitle="Ringkasan pengguna, kelas, musim Ramadhan, dan jadwal ekspor data mingguan"
          onLogout={() => void logout().then(() => navigate('/masuk'))}
        />

        {adminAsync.loading && !data ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Skeleton className="h-32 rounded-[28px]" />
            <Skeleton className="h-32 rounded-[28px]" />
            <Skeleton className="h-32 rounded-[28px]" />
          </div>
        ) : adminAsync.error ? (
          <Card tone="surface">
            <p className="text-sm font-bold text-[#9F1D2E]">{adminAsync.error}</p>
            <Button variant="cyan" size="sm" className="mt-3" onClick={() => void adminAsync.reload()}>
              Muat Ulang
            </Button>
          </Card>
        ) : data ? (
          <>
            {data.exportStatus.overdue && (
              <Card tone="softYellow" className="flex flex-col gap-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <AlertTriangle
                      className="w-5 h-5 text-[#06323F] shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                    <div>
                      <p className="font-display text-base font-bold text-[#06323F]">
                        Pengingat Ekspor Data Mingguan (Jadwal: {data.exportStatus.scheduledLabel})
                      </p>
                      <p className="text-xs font-semibold text-[#06323F]">
                        Jadwal ekspor pekan ini sudah lewat dan belum ada catatan di export_logs.
                        Unduh cadangan CSV (tanpa foto/audio) sekarang.
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <Button
                      variant="surface"
                      size="sm"
                      onClick={() => navigate('/admin/ekspor')}
                    >
                      Buka Halaman Ekspor
                    </Button>
                    <Button
                      variant="yellow"
                      size="sm"
                      loading={exporting}
                      onClick={() => void handleQuickExport()}
                      leftIcon={<Download className="w-4 h-4" aria-hidden="true" />}
                    >
                      Ekspor pekan ini
                    </Button>
                  </div>
                </div>

                {progress && (
                  <div className="rounded-[18px] bg-[#F4FDFE] p-3 flex flex-col gap-1.5">
                    <div className="flex items-center justify-between text-xs font-bold text-[#06323F]">
                      <span>{progress.step}</span>
                      <span className="tabular-nums">{progress.percent}%</span>
                    </div>
                    <div className="h-2.5 rounded-full bg-[#CEF3F8] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#29CFE0] transition-all duration-300"
                        style={{ width: `${Math.min(100, Math.max(5, progress.percent))}%` }}
                      />
                    </div>
                  </div>
                )}
              </Card>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <Card tone="surface" className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-[18px] clay-cyan flex items-center justify-center shrink-0">
                  <Users className="w-6 h-6 text-[#06323F]" aria-hidden="true" />
                </div>
                <div>
                  <p className="text-xs font-bold text-[#3F6B78]">Total Pengguna</p>
                  <p className="font-display text-2xl font-bold text-[#0A3D4D] tabular-nums">
                    {data.usersRes.total}
                  </p>
                </div>
              </Card>

              <Card tone="surface" className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-[18px] bg-[#CEF3F8] flex items-center justify-center shrink-0">
                  <School className="w-6 h-6 text-[#0A3D4D]" aria-hidden="true" />
                </div>
                <div>
                  <p className="text-xs font-bold text-[#3F6B78]">Jumlah Kelas</p>
                  <p className="font-display text-2xl font-bold text-[#0A3D4D] tabular-nums">
                    {data.classes.length}
                  </p>
                </div>
              </Card>

              <Card tone="surface" className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-[18px] clay-yellow flex items-center justify-center shrink-0">
                  <CalendarDays className="w-6 h-6 text-[#06323F]" aria-hidden="true" />
                </div>
                <div>
                  <p className="text-xs font-bold text-[#3F6B78]">Musim Ramadhan Aktif</p>
                  <p className="font-display text-2xl font-bold text-[#0A3D4D]">
                    {data.seasons.find((s) => s.is_active)?.hijri_year ?? '-'}
                  </p>
                </div>
              </Card>

              <Card tone="surface" className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-[18px] bg-[#CEF3F8] flex items-center justify-center shrink-0">
                  <Download className="w-6 h-6 text-[#0A3D4D]" aria-hidden="true" />
                </div>
                <div>
                  <p className="text-xs font-bold text-[#3F6B78]">Riwayat Ekspor ZIP</p>
                  <p className="font-display text-2xl font-bold text-[#0A3D4D] tabular-nums">
                    {data.exportLogs.length}
                  </p>
                </div>
              </Card>
            </div>

            {/* Akses Cepat Modul Admin */}
            <Card tone="surface" className="flex flex-col gap-3">
              <h2 className="font-display text-lg font-bold text-[#0A3D4D]">
                Menu Cepat Administrasi
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                <button
                  type="button"
                  onClick={() => navigate('/admin/pengguna')}
                  className="min-h-[68px] rounded-[22px] bg-[#E8F8FB] hover:bg-[#D8F2F7] p-4 text-left flex items-center justify-between gap-3 cursor-pointer transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <Users className="w-5 h-5 text-[#0B6B7D] shrink-0" aria-hidden="true" />
                    <div>
                      <p className="text-sm font-bold text-[#0A3D4D]">Manajemen Pengguna & CSV</p>
                      <p className="text-xs font-semibold text-[#3F6B78]">
                        Tambah, nonaktifkan, reset sandi, impor siswa
                      </p>
                    </div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-[#3F6B78] shrink-0" aria-hidden="true" />
                </button>

                <button
                  type="button"
                  onClick={() => navigate('/admin/kelas')}
                  className="min-h-[68px] rounded-[22px] bg-[#E8F8FB] hover:bg-[#D8F2F7] p-4 text-left flex items-center justify-between gap-3 cursor-pointer transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <CalendarDays className="w-5 h-5 text-[#0B6B7D] shrink-0" aria-hidden="true" />
                    <div>
                      <p className="text-sm font-bold text-[#0A3D4D]">Kelas, Wali & Musim</p>
                      <p className="text-xs font-semibold text-[#3F6B78]">
                        Penetapan wali massal & musim Ramadhan
                      </p>
                    </div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-[#3F6B78] shrink-0" aria-hidden="true" />
                </button>

                <button
                  type="button"
                  onClick={() => navigate('/admin/rekap')}
                  className="min-h-[68px] rounded-[22px] bg-[#E8F8FB] hover:bg-[#D8F2F7] p-4 text-left flex items-center justify-between gap-3 cursor-pointer transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <FileSpreadsheet
                      className="w-5 h-5 text-[#0B6B7D] shrink-0"
                      aria-hidden="true"
                    />
                    <div>
                      <p className="text-sm font-bold text-[#0A3D4D]">Rekap Seluruh Sekolah</p>
                      <p className="text-xs font-semibold text-[#3F6B78]">
                        Rekap per kelas, per siswa & cetak A4
                      </p>
                    </div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-[#3F6B78] shrink-0" aria-hidden="true" />
                </button>

                <button
                  type="button"
                  onClick={() => navigate('/admin/ekspor')}
                  className="min-h-[68px] rounded-[22px] bg-[#E8F8FB] hover:bg-[#D8F2F7] p-4 text-left flex items-center justify-between gap-3 cursor-pointer transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <Download className="w-5 h-5 text-[#0B6B7D] shrink-0" aria-hidden="true" />
                    <div>
                      <p className="text-sm font-bold text-[#0A3D4D]">Ekspor Data ZIP</p>
                      <p className="text-xs font-semibold text-[#3F6B78]">
                        Jadwal {data.exportStatus.scheduledLabel}
                      </p>
                    </div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-[#3F6B78] shrink-0" aria-hidden="true" />
                </button>

                <button
                  type="button"
                  onClick={() => navigate('/admin/pengumuman')}
                  className="min-h-[68px] rounded-[22px] bg-[#E8F8FB] hover:bg-[#D8F2F7] p-4 text-left flex items-center justify-between gap-3 cursor-pointer transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <Megaphone className="w-5 h-5 text-[#0B6B7D] shrink-0" aria-hidden="true" />
                    <div>
                      <p className="text-sm font-bold text-[#0A3D4D]">Pengumuman Sekolah</p>
                      <p className="text-xs font-semibold text-[#3F6B78]">
                        Semua sekolah atau kelas tertentu
                      </p>
                    </div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-[#3F6B78] shrink-0" aria-hidden="true" />
                </button>

                <button
                  type="button"
                  onClick={() => navigate('/admin/pengaturan')}
                  className="min-h-[68px] rounded-[22px] bg-[#E8F8FB] hover:bg-[#D8F2F7] p-4 text-left flex items-center justify-between gap-3 cursor-pointer transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <Settings className="w-5 h-5 text-[#0B6B7D] shrink-0" aria-hidden="true" />
                    <div>
                      <p className="text-sm font-bold text-[#0A3D4D]">Pengaturan Aplikasi</p>
                      <p className="text-xs font-semibold text-[#3F6B78]">
                        Lokasi sholat, aturan foto 7 hari, papan peringkat
                      </p>
                    </div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-[#3F6B78] shrink-0" aria-hidden="true" />
                </button>
              </div>
            </Card>

            <Card tone="surface" className="flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-lg font-bold text-[#0A3D4D]">
                  Riwayat Ekspor Terbaru
                </h2>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => navigate('/admin/ekspor')}
                >
                  Lihat semua
                </Button>
              </div>
              {data.exportLogs.length === 0 ? (
                <EmptyState
                  icon={<Download className="w-6 h-6" aria-hidden="true" />}
                  title="Belum ada riwayat ekspor"
                  description="Cadangkan data ibadah siswa ke paket ZIP CSV dari halaman Ekspor Data."
                  action={
                    <Button
                      variant="cyan"
                      size="sm"
                      onClick={() => navigate('/admin/ekspor')}
                    >
                      Buka Ekspor Data
                    </Button>
                  }
                />
              ) : (
                <div className="space-y-2">
                  {data.exportLogs.slice(0, 5).map((log) => (
                    <div
                      key={log.id}
                      className="rounded-[20px] bg-[#E8F8FB] px-4 py-3 flex items-center justify-between gap-2 text-xs font-bold flex-wrap"
                    >
                      <span className="text-[#0A3D4D]">
                        Rentang {log.range_from} s.d. {log.range_to} ({log.row_count} baris)
                      </span>
                      <span className="text-[#3F6B78] tabular-nums">
                        {formatTanggalWaktuId(log.created_at)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </>
        ) : null}
      </div>
    </AppShell>
  );
}
