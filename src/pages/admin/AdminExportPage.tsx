import { FormEvent, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  CalendarClock,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Save,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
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
import {
  addDaysToReportDate,
  formatTanggalId,
  formatTanggalWaktuId,
  getTodayReportDate,
} from '../../lib/dates';
import { getDayNameId } from '../../lib/exportSchedule';
import { adminService, exportService } from '../../services';
import { ExportProgress } from '../../types';

const DAY_OPTIONS = [1, 2, 3, 4, 5, 6, 7];

export function AdminExportPage() {
  const { user, logout } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const todayDate = getTodayReportDate();
  const defaultWeekFrom = addDaysToReportDate(todayDate, -6);

  const [dayOfWeek, setDayOfWeek] = useState<number>(1);
  const [scheduleTime, setScheduleTime] = useState<string>('08:00');
  const [savingSchedule, setSavingSchedule] = useState(false);

  const [rangeFrom, setRangeFrom] = useState<string>(defaultWeekFrom);
  const [rangeTo, setRangeTo] = useState<string>(todayDate);
  const [exporting, setExporting] = useState(false);
  const [progress, setProgress] = useState<ExportProgress | null>(null);

  const exportAsync = useAsync(async () => {
    const [weeklyStatus, logs] = await Promise.all([
      exportService.getWeeklyExportStatus(todayDate),
      exportService.getExportLogs(),
    ]);
    return { weeklyStatus, logs };
  }, [todayDate]);

  useEffect(() => {
    if (exportAsync.data?.weeklyStatus) {
      setDayOfWeek(exportAsync.data.weeklyStatus.schedule.day_of_week);
      setScheduleTime(exportAsync.data.weeklyStatus.schedule.time);
    }
  }, [exportAsync.data?.weeklyStatus]);

  const handleSaveSchedule = async (e: FormEvent) => {
    e.preventDefault();
    setSavingSchedule(true);
    try {
      await adminService.updateSetting('export_schedule', {
        day_of_week: dayOfWeek,
        time: scheduleTime || '08:00',
      });
      showToast({
        variant: 'success',
        title: 'Jadwal ekspor diperbarui',
        description: `Pengingat aktif setiap ${getDayNameId(dayOfWeek)} pukul ${scheduleTime}.`,
      });
      await exportAsync.reload();
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Gagal menyimpan jadwal',
        description: err instanceof Error ? err.message : 'Silakan coba lagi.',
      });
    } finally {
      setSavingSchedule(false);
    }
  };

  const triggerZipExport = async (from: string, to: string, label: string) => {
    if (!user) return;
    if (!from || !to || from > to) {
      showToast({
        variant: 'error',
        title: 'Rentang tanggal tidak valid',
        description: 'Tanggal awal harus lebih kecil atau sama dengan tanggal akhir.',
      });
      return;
    }

    setExporting(true);
    setProgress({
      step: 'Menyiapkan proses ekspor...',
      current: 0,
      total: 7,
      percent: 4,
    });

    try {
      const result = await exportService.generateZipExport({
        exportedBy: user.id,
        rangeFrom: from,
        rangeTo: to,
        onProgress: (p) => setProgress(p),
      });

      const url = URL.createObjectURL(result.blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = result.filename;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      URL.revokeObjectURL(url);

      showToast({
        variant: 'success',
        title: `${label} berhasil`,
        description: `${result.log.row_count} baris dikemas ke ZIP (${result.filename}).`,
      });
      await exportAsync.reload();
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Ekspor ZIP gagal',
        description: err instanceof Error ? err.message : 'Terjadi kesalahan saat mengekspor.',
      });
    } finally {
      setExporting(false);
      setTimeout(() => setProgress(null), 1200);
    }
  };

  const weeklyStatus = exportAsync.data?.weeklyStatus;
  const logs = exportAsync.data?.logs ?? [];

  return (
    <AppShell>
      <div className="flex flex-col gap-5">
        <TopBar
          greeting="Ekspor Data Mingguan"
          subtitle="Unduh arsip ZIP berisi CSV (UTF-8 BOM) tanpa foto & audio serta atur jadwal pengingat"
          onLogout={() => void logout().then(() => navigate('/masuk'))}
        />

        {exportAsync.loading && !exportAsync.data ? (
          <div className="flex flex-col gap-4">
            <Skeleton className="h-28 rounded-[28px]" />
            <Skeleton className="h-64 rounded-[28px]" />
          </div>
        ) : exportAsync.error ? (
          <Card tone="surface">
            <p className="text-sm font-bold text-[#9F1D2E]">{exportAsync.error}</p>
            <Button
              variant="cyan"
              size="sm"
              className="mt-3"
              onClick={() => void exportAsync.reload()}
            >
              Muat Ulang
            </Button>
          </Card>
        ) : (
          <>
            {weeklyStatus?.overdue ? (
              <Card
                tone="softYellow"
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="flex items-start gap-3">
                  <AlertTriangle
                    className="w-5 h-5 text-[#06323F] shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <div>
                    <p className="font-display text-base font-bold text-[#06323F]">
                      Jadwal Ekspor Pekan Ini Sudah Terlewat ({weeklyStatus.scheduledLabel})
                    </p>
                    <p className="text-xs font-semibold text-[#06323F] mt-0.5">
                      Belum tercatat riwayat ekspor untuk pekan berjalan. Segera unduh cadangan
                      CSV mingguan.
                    </p>
                  </div>
                </div>
                <Button
                  variant="yellow"
                  loading={exporting}
                  onClick={() =>
                    void triggerZipExport(defaultWeekFrom, todayDate, 'Ekspor pekan ini')
                  }
                  leftIcon={<Download className="w-4 h-4" aria-hidden="true" />}
                >
                  Ekspor pekan ini
                </Button>
              </Card>
            ) : weeklyStatus ? (
              <Card tone="surface" className="flex items-center justify-between gap-3 flex-wrap">
                <div className="flex items-center gap-3">
                  <CheckCircle2 className="w-5 h-5 text-[#0B6B7D] shrink-0" aria-hidden="true" />
                  <div>
                    <p className="text-sm font-bold text-[#0A3D4D]">
                      Status Jadwal Mingguan: Aman ({weeklyStatus.scheduledLabel})
                    </p>
                    <p className="text-xs font-semibold text-[#3F6B78]">
                      {weeklyStatus.lastExportAt
                        ? `Ekspor terakhir tercatat pada ${formatTanggalWaktuId(weeklyStatus.lastExportAt)}`
                        : 'Jadwal pekan ini belum jatuh tempo.'}
                    </p>
                  </div>
                </div>
                <Chip tone="cyan">Tanpa Foto & Audio</Chip>
              </Card>
            ) : null}

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              {/* Panel Pengaturan Jadwal */}
              <Card tone="surface" className="lg:col-span-5 flex flex-col gap-4">
                <div className="flex items-center gap-2">
                  <CalendarClock className="w-5 h-5 text-[#0B6B7D]" aria-hidden="true" />
                  <h2 className="font-display text-lg font-bold text-[#0A3D4D]">
                    Jadwal Pengingat Mingguan
                  </h2>
                </div>
                <p className="text-xs font-semibold text-[#3F6B78] leading-relaxed">
                  Dasbor admin akan menampilkan pengingat otomatis bila hari dan jam jadwal
                  berikut sudah lewat tanpa catatan ekspor di pekan yang sama.
                </p>

                <form onSubmit={(e) => void handleSaveSchedule(e)} className="flex flex-col gap-3">
                  <div>
                    <label
                      htmlFor="export-day"
                      className="block text-xs font-bold text-[#3F6B78] mb-1"
                    >
                      Hari Jadwal Ekspor
                    </label>
                    <select
                      id="export-day"
                      value={dayOfWeek}
                      onChange={(e) => setDayOfWeek(Number(e.target.value))}
                      className="w-full min-h-[44px] px-4 rounded-[18px] clay-in text-sm font-bold text-[#0A3D4D]"
                    >
                      {DAY_OPTIONS.map((d) => (
                        <option key={d} value={d}>
                          {getDayNameId(d)}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="export-time"
                      className="block text-xs font-bold text-[#3F6B78] mb-1"
                    >
                      Jam (Waktu Sekolah)
                    </label>
                    <input
                      id="export-time"
                      type="time"
                      required
                      value={scheduleTime}
                      onChange={(e) => setScheduleTime(e.target.value)}
                      className="w-full min-h-[44px] px-4 rounded-[18px] clay-in text-sm font-bold text-[#0A3D4D] tabular-nums"
                    />
                  </div>

                  <Button
                    type="submit"
                    variant="cyan"
                    loading={savingSchedule}
                    leftIcon={<Save className="w-4 h-4" aria-hidden="true" />}
                  >
                    Simpan Jadwal
                  </Button>
                </form>
              </Card>

              {/* Panel Eksekusi Ekspor ZIP */}
              <Card tone="surface" className="lg:col-span-7 flex flex-col gap-4">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2">
                    <Archive className="w-5 h-5 text-[#0A3D4D]" aria-hidden="true" />
                    <h2 className="font-display text-lg font-bold text-[#0A3D4D]">
                      Unduh Paket Ekspor ZIP
                    </h2>
                  </div>
                  <Chip tone="yellow">7 Tabel · UTF-8 BOM</Chip>
                </div>

                <div className="rounded-[22px] bg-[#E8F8FB] p-4 text-xs font-semibold text-[#0A3D4D] leading-relaxed">
                  Berkas ZIP berisi CSV untuk{' '}
                  <span className="font-bold">
                    prayer_reports, sunnah_reports, quran_reports, memorization_submissions,
                    fasting_reports, student_notes, dan students_summary
                  </span>{' '}
                  tanpa file foto/audio. Pengambilan data dilakukan bertahap per 1.000 baris.
                </div>

                <div className="rounded-[22px] bg-[#FFF8E1] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-bold text-[#06323F]">
                      Ekspor Cepat Pekan Berjalan (7 Hari Terakhir)
                    </p>
                    <p className="text-xs font-semibold text-[#06323F] tabular-nums">
                      {formatTanggalId(defaultWeekFrom, false)} s.d.{' '}
                      {formatTanggalId(todayDate, false)}
                    </p>
                  </div>
                  <Button
                    variant="yellow"
                    loading={exporting}
                    onClick={() =>
                      void triggerZipExport(defaultWeekFrom, todayDate, 'Ekspor pekan ini')
                    }
                    leftIcon={<Download className="w-4 h-4" aria-hidden="true" />}
                  >
                    Ekspor pekan ini
                  </Button>
                </div>

                <div className="border-t border-[#0A3D4D]/10 pt-3 flex flex-col gap-3">
                  <p className="text-xs font-extrabold text-[#3F6B78]">
                    Atau pilih rentang tanggal kustom:
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor="range-from"
                        className="block text-xs font-bold text-[#3F6B78] mb-1"
                      >
                        Dari Tanggal
                      </label>
                      <input
                        id="range-from"
                        type="date"
                        value={rangeFrom}
                        onChange={(e) => setRangeFrom(e.target.value)}
                        className="w-full min-h-[44px] px-4 rounded-[18px] clay-in text-sm font-bold text-[#0A3D4D] tabular-nums"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="range-to"
                        className="block text-xs font-bold text-[#3F6B78] mb-1"
                      >
                        Sampai Tanggal
                      </label>
                      <input
                        id="range-to"
                        type="date"
                        value={rangeTo}
                        onChange={(e) => setRangeTo(e.target.value)}
                        className="w-full min-h-[44px] px-4 rounded-[18px] clay-in text-sm font-bold text-[#0A3D4D] tabular-nums"
                      />
                    </div>
                  </div>
                  <div className="flex justify-end">
                    <Button
                      variant="surface"
                      loading={exporting}
                      onClick={() =>
                        void triggerZipExport(rangeFrom, rangeTo, 'Ekspor rentang kustom')
                      }
                      leftIcon={<Download className="w-4 h-4" aria-hidden="true" />}
                    >
                      Ekspor Rentang Kustom
                    </Button>
                  </div>
                </div>

                {progress && (
                  <div
                    className="rounded-[22px] bg-[#E8F8FB] p-4 flex flex-col gap-2"
                    aria-live="polite"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs font-bold text-[#0A3D4D]">
                      <span>{progress.step}</span>
                      <span className="tabular-nums">
                        {progress.percent}% ({progress.current}/{progress.total})
                      </span>
                    </div>
                    <div className="h-3 w-full rounded-full bg-[#CEF3F8] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#29CFE0] transition-all duration-300"
                        style={{ width: `${Math.min(100, Math.max(4, progress.percent))}%` }}
                      />
                    </div>
                  </div>
                )}
              </Card>
            </div>

            {/* Daftar Riwayat Ekspor */}
            <Card tone="surface" className="flex flex-col gap-4">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <h2 className="font-display text-xl font-bold text-[#0A3D4D]">
                  Riwayat Ekspor Data ({logs.length})
                </h2>
                <span className="text-xs font-bold text-[#3F6B78]">
                  Tercatat di export_logs
                </span>
              </div>

              {logs.length === 0 ? (
                <EmptyState
                  icon={<FileSpreadsheet className="w-6 h-6" />}
                  title="Belum ada riwayat ekspor"
                  description="Klik tombol Ekspor pekan ini di atas untuk membuat arsip ZIP pertama."
                />
              ) : (
                <div className="w-full overflow-x-auto rounded-[24px] bg-[#E8F8FB] p-1">
                  <table className="w-full border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-[#0A3D4D]/10 text-xs font-extrabold text-[#3F6B78]">
                        <th scope="col" className="py-3 px-3">
                          Waktu Ekspor
                        </th>
                        <th scope="col" className="py-3 px-3">
                          Rentang Data
                        </th>
                        <th scope="col" className="py-3 px-3">
                          Total Baris
                        </th>
                        <th scope="col" className="py-3 px-3">
                          Berkas CSV Disertakan
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#0A3D4D]/8">
                      {logs.map((log) => (
                        <tr key={log.id} className="hover:bg-[#F4FDFE] transition-colors">
                          <td className="py-3 px-3 whitespace-nowrap font-bold text-[#0A3D4D] tabular-nums">
                            {formatTanggalWaktuId(log.created_at)}
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap font-semibold text-[#0A3D4D] tabular-nums">
                            {log.range_from} s.d. {log.range_to}
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap font-extrabold text-[#0B6B7D] tabular-nums">
                            {log.row_count} baris
                          </td>
                          <td className="py-3 px-3 text-xs font-semibold text-[#3F6B78]">
                            {log.tables.join(', ')}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          </>
        )}
      </div>
    </AppShell>
  );
}
