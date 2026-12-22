import { useMemo, useState } from 'react';
import {
  CheckCheck,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  Filter,
  RotateCcw,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { ReviewDrawer } from '../../components/feature/ReviewDrawer';
import { mustCheckPhoto } from '../../lib/photoReview';
import { AppShell } from '../../components/layout/AppShell';
import { TopBar } from '../../components/layout/TopBar';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Chip, ChipTone } from '../../components/ui/Chip';
import { EmptyState } from '../../components/ui/EmptyState';
import { Skeleton } from '../../components/ui/Skeleton';
import { useAsync } from '../../hooks/useAsync';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { formatTanggalId, formatTanggalWaktuId } from '../../lib/dates';
import { adminService, reviewService } from '../../services';
import { MemorizationGrade, ReviewQueueItem } from '../../types';

type QueueStatusFilter = 'menunggu' | 'disetujui' | 'ditolak' | 'dinilai' | 'semua';

const PAGE_SIZE = 15;

function getRowStatusChip(item: ReviewQueueItem): { label: string; tone: ChipTone } {
  if (item.review_status === 'menunggu') return { label: 'Menunggu', tone: 'yellow' };
  if (item.review_status === 'disetujui') return { label: 'Disetujui', tone: 'success' };
  if (item.review_status === 'ditolak') return { label: 'Ditolak', tone: 'danger' };
  if (item.review_status === 'dinilai') {
    const g = item.memorization_submission?.grade;
    if (g === 'lancar') return { label: 'Lancar', tone: 'success' };
    if (g === 'perlu_diulang') return { label: 'Perlu diulang', tone: 'yellow' };
    if (g === 'belum_lancar') return { label: 'Belum lancar', tone: 'danger' };
    return { label: 'Dinilai', tone: 'cyan' };
  }
  return { label: String(item.review_status), tone: 'neutral' };
}

export function WaliQueuePage() {
  const { user, logout } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [includeAllClasses, setIncludeAllClasses] = useState(false);
  const [kindFilter, setKindFilter] = useState<'all' | 'prayer' | 'memorization'>('all');
  const [statusFilter, setStatusFilter] = useState<QueueStatusFilter>('menunggu');
  const [classFilter, setClassFilter] = useState<string>('all');
  const [dateFilter, setDateFilter] = useState<string>('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const [activeReview, setActiveReview] = useState<ReviewQueueItem | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkLoading, setBulkLoading] = useState(false);

  const classesAsync = useAsync(async () => {
    return adminService.listClasses();
  }, []);

  const queueAsync = useAsync(async () => {
    if (!user) throw new Error('Pengguna tidak ditemukan');
    return reviewService.getReviewQueue({
      waliId: user.id,
      includeAllClasses: includeAllClasses || classFilter !== 'all',
      kind: kindFilter,
      classId: classFilter,
      reportDate: dateFilter,
      status: statusFilter,
      search,
      page,
      pageSize: PAGE_SIZE,
    });
  }, [
    user?.id,
    includeAllClasses,
    kindFilter,
    classFilter,
    dateFilter,
    statusFilter,
    search,
    page,
  ]);

  const items = queueAsync.data?.items ?? [];
  const total = queueAsync.data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const selectablePrayerIds = useMemo(
    () =>
      items
        .filter(
          (i) => i.kind === 'prayer' && i.review_status === 'menunggu' && !mustCheckPhoto(i)
        )
        .map((i) => i.id),
    [items]
  );

  const allSelectedOnPage =
    selectablePrayerIds.length > 0 &&
    selectablePrayerIds.every((id) => selectedIds.includes(id));

  const toggleSelectAllOnPage = () => {
    if (allSelectedOnPage) {
      setSelectedIds((prev) => prev.filter((id) => !selectablePrayerIds.includes(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...selectablePrayerIds])));
    }
  };

  const resetFilters = () => {
    setKindFilter('all');
    setStatusFilter('menunggu');
    setClassFilter('all');
    setDateFilter('');
    setSearch('');
    setIncludeAllClasses(false);
    setPage(1);
    setSelectedIds([]);
  };

  const handleBulkApprove = async () => {
    if (!user || selectedIds.length === 0) return;
    setBulkLoading(true);
    try {
      const { approvedCount, cleanupFailedCount } =
        await reviewService.bulkApprovePrayerReports(selectedIds, user.id);
      setSelectedIds([]);
      if (cleanupFailedCount > 0) {
        showToast({
          variant: 'info',
          title: `${approvedCount} laporan disetujui (dengan peringatan)`,
          description: `${cleanupFailedCount} berkas bukti gagal dihapus sementara dan akan dituntaskan oleh cleanup-proofs.`,
        });
      } else {
        showToast({
          variant: 'success',
          title: `${approvedCount} laporan sholat disetujui`,
          description: 'Foto bukti terkait telah dihapus otomatis.',
        });
      }
      await queueAsync.reload();
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Gagal verifikasi massal',
        description: err instanceof Error ? err.message : 'Silakan coba lagi.',
      });
    } finally {
      setBulkLoading(false);
    }
  };

  return (
    <AppShell pendingReviewCount={statusFilter === 'menunggu' ? total : 0}>
      <div className="flex flex-col gap-5">
        <TopBar
          greeting="Antrean Verifikasi"
          subtitle="Klik baris laporan untuk memeriksa foto, tanda tangan imam, atau rekaman hafalan"
          searchValue={search}
          onSearchChange={(val) => {
            setSearch(val);
            setPage(1);
            setSelectedIds([]);
          }}
          onLogout={() => void logout().then(() => navigate('/masuk'))}
        />

        {/* Baris Filter Jenis, Status, Kelas, Tanggal & Aksi Massal */}
        <Card tone="surface" padding="sm" className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="inline-flex p-1 rounded-[20px] clay-in gap-1 flex-wrap" role="group" aria-label="Filter jenis laporan">
              {(
                [
                  { id: 'all', label: 'Semua Jenis' },
                  { id: 'prayer', label: 'Sholat' },
                  { id: 'memorization', label: 'Hafalan' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  aria-pressed={kindFilter === tab.id}
                  onClick={() => {
                    setKindFilter(tab.id);
                    setPage(1);
                    setSelectedIds([]);
                  }}
                  className={`min-h-[44px] px-4 py-2 rounded-[16px] text-xs font-bold cursor-pointer transition-all ${
                    kindFilter === tab.id ? 'clay-cyan text-[#06323F]' : 'text-[#3F6B78]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <div className="inline-flex p-1 rounded-[18px] clay-in gap-1" role="group" aria-label="Filter cakupan kelas">
                <button
                  type="button"
                  aria-pressed={!includeAllClasses && classFilter === 'all'}
                  onClick={() => {
                    setIncludeAllClasses(false);
                    setClassFilter('all');
                    setPage(1);
                    setSelectedIds([]);
                  }}
                  className={`min-h-[44px] px-3.5 py-2 rounded-[14px] text-xs font-bold cursor-pointer ${
                    !includeAllClasses && classFilter === 'all'
                      ? 'clay-yellow text-[#06323F]'
                      : 'text-[#3F6B78]'
                  }`}
                >
                  Binaan saya
                </button>
                <button
                  type="button"
                  aria-pressed={includeAllClasses || classFilter !== 'all'}
                  onClick={() => {
                    setIncludeAllClasses(true);
                    setPage(1);
                    setSelectedIds([]);
                  }}
                  className={`min-h-[44px] px-3.5 py-2 rounded-[14px] text-xs font-bold cursor-pointer ${
                    includeAllClasses || classFilter !== 'all'
                      ? 'clay-yellow text-[#06323F]'
                      : 'text-[#3F6B78]'
                  }`}
                >
                  Semua kelas
                </button>
              </div>

              {selectablePrayerIds.length > 0 && (
                <Button
                  variant="yellow"
                  size="sm"
                  loading={bulkLoading}
                  disabled={selectedIds.length === 0}
                  onClick={() => void handleBulkApprove()}
                  leftIcon={<CheckCheck className="w-4 h-4" aria-hidden="true" />}
                >
                  {selectedIds.length > 0
                    ? `Setujui semua yang dipilih (${selectedIds.length})`
                    : 'Setujui semua yang dipilih'}
                </Button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
            <div className="flex flex-col gap-1">
              <label htmlFor="queue-status" className="text-xs font-bold text-[#3F6B78] px-1">
                Status Verifikasi
              </label>
              <select
                id="queue-status"
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value as QueueStatusFilter);
                  setPage(1);
                  setSelectedIds([]);
                }}
                className="min-h-[44px] px-3.5 py-2 rounded-[16px] clay-in text-xs sm:text-sm font-bold text-[#0A3D4D]"
              >
                <option value="menunggu">Menunggu</option>
                <option value="disetujui">Disetujui (Sholat)</option>
                <option value="ditolak">Ditolak (Sholat)</option>
                <option value="dinilai">Dinilai (Hafalan)</option>
                <option value="semua">Semua Status</option>
              </select>
            </div>

            <div className="flex flex-col gap-1">
              <label htmlFor="queue-class" className="text-xs font-bold text-[#3F6B78] px-1">
                Kelas
              </label>
              <select
                id="queue-class"
                value={classFilter}
                onChange={(e) => {
                  setClassFilter(e.target.value);
                  setPage(1);
                  setSelectedIds([]);
                }}
                className="min-h-[44px] px-3.5 py-2 rounded-[16px] clay-in text-xs sm:text-sm font-bold text-[#0A3D4D]"
              >
                <option value="all">Semua Kelas</option>
                {(classesAsync.data ?? []).map((cls) => (
                  <option key={cls.id} value={cls.id}>
                    {cls.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col gap-1">
              <label htmlFor="queue-date" className="text-xs font-bold text-[#3F6B78] px-1">
                Tanggal Laporan
              </label>
              <input
                id="queue-date"
                type="date"
                value={dateFilter}
                onChange={(e) => {
                  setDateFilter(e.target.value);
                  setPage(1);
                  setSelectedIds([]);
                }}
                className="min-h-[44px] px-3.5 py-2 rounded-[16px] clay-in text-xs sm:text-sm font-bold text-[#0A3D4D]"
              />
            </div>

            <div className="flex items-end gap-2">
              <Button
                variant="surface"
                size="sm"
                onClick={resetFilters}
                leftIcon={<RotateCcw className="w-4 h-4" aria-hidden="true" />}
                className="w-full"
              >
                Reset Filter
              </Button>
            </div>
          </div>
        </Card>

        {/* Tabel Antrean Verifikasi */}
        <Card tone="surface" className="flex flex-col gap-4">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2">
              <Filter className="w-4 h-4 text-[#0A3D4D]" aria-hidden="true" />
              <span className="text-xs font-bold text-[#3F6B78] tabular-nums">
                Menampilkan {items.length} dari {total} kiriman
              </span>
            </div>
            <span className="text-xs font-semibold text-[#3F6B78]">
              Foto bertanda "Wajib periksa" dibuka satu per satu; sisanya boleh disetujui sekaligus
            </span>
          </div>

          {queueAsync.loading ? (
            <div className="space-y-3">
              <Skeleton className="h-12" />
              <Skeleton className="h-12" />
              <Skeleton className="h-12" />
            </div>
          ) : queueAsync.error ? (
            <div className="p-4 rounded-[22px] bg-[#FDE8EA] text-[#9F1D2E]">
              <p className="text-sm font-bold">{queueAsync.error}</p>
              <Button variant="cyan" size="sm" className="mt-3" onClick={() => void queueAsync.reload()}>
                Muat Ulang
              </Button>
            </div>
          ) : items.length === 0 ? (
            <EmptyState
              icon={<CheckCircle2 className="w-6 h-6" aria-hidden="true" />}
              title="Tidak ada data antrean"
              description="Semua kiriman pada kombinasi filter ini telah diperiksa atau belum ada laporan masuk."
            />
          ) : (
            <div className="w-full overflow-x-auto rounded-[22px] bg-[#E8F8FB] p-1">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-[#0A3D4D]/10 text-xs font-extrabold text-[#3F6B78]">
                    <th scope="col" className="py-2 px-2 w-12">
                      <label className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center cursor-pointer">
                        <input
                          type="checkbox"
                          checked={allSelectedOnPage}
                          disabled={selectablePrayerIds.length === 0}
                          onChange={toggleSelectAllOnPage}
                          aria-label="Pilih semua laporan sholat menunggu di halaman ini"
                          className="w-5 h-5 accent-[#29CFE0] cursor-pointer disabled:opacity-40"
                        />
                      </label>
                    </th>
                    <th scope="col" className="py-3 px-3 whitespace-nowrap">Siswa</th>
                    <th scope="col" className="py-3 px-3 whitespace-nowrap">Jenis</th>
                    <th scope="col" className="py-3 px-3 whitespace-nowrap">Tanggal</th>
                    <th scope="col" className="py-3 px-3 whitespace-nowrap">Bukti</th>
                    <th scope="col" className="py-3 px-3 whitespace-nowrap">Status</th>
                    <th scope="col" className="py-3 px-3 whitespace-nowrap">Dikirim</th>
                    <th scope="col" className="py-3 px-3 text-right whitespace-nowrap">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#0A3D4D]/8">
                  {items.map((item) => {
                    const chip = getRowStatusChip(item);
                    const canSelect =
                      item.kind === 'prayer' &&
                      item.review_status === 'menunggu' &&
                      !mustCheckPhoto(item);
                    const isDeleted =
                      Boolean(item.prayer_report?.proof_deleted_at) ||
                      Boolean(item.memorization_submission?.audio_deleted_at);

                    return (
                      <tr
                        key={item.id}
                        onClick={() => setActiveReview(item)}
                        className="hover:bg-[#F4FDFE] transition-colors cursor-pointer"
                      >
                        <td
                          className="py-1.5 px-2"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {canSelect && (
                            <label className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center cursor-pointer">
                              <input
                                type="checkbox"
                                checked={selectedIds.includes(item.id)}
                                onChange={() =>
                                  setSelectedIds((prev) =>
                                    prev.includes(item.id)
                                      ? prev.filter((x) => x !== item.id)
                                      : [...prev, item.id]
                                  )
                                }
                                aria-label={`Pilih ${item.student_name} - ${item.label}`}
                                className="w-5 h-5 accent-[#29CFE0] cursor-pointer"
                              />
                            </label>
                          )}
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <p className="font-bold text-[#0A3D4D]">{item.student_name}</p>
                          <p className="text-xs font-semibold text-[#3F6B78]">{item.class_name}</p>
                        </td>
                        <td className="py-3 px-3 font-semibold text-[#0A3D4D] whitespace-nowrap">
                          {item.label}
                        </td>
                        <td className="py-3 px-3 text-xs font-semibold text-[#3F6B78] whitespace-nowrap">
                          {formatTanggalId(item.report_date, false)}
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          {isDeleted ? (
                            <span className="text-xs font-semibold text-[#3F6B78]">
                              Bukti dihapus
                            </span>
                          ) : item.has_photo ? (
                            mustCheckPhoto(item) && item.review_status === 'menunggu' ? (
                              <Chip tone="danger">Wajib periksa foto</Chip>
                            ) : (
                              <Chip tone="yellow">Foto</Chip>
                            )
                          ) : item.has_audio ? (
                            <Chip tone="cyan">Suara</Chip>
                          ) : (
                            <span className="text-xs text-[#3F6B78]">Tanpa foto</span>
                          )}
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <Chip tone={chip.tone}>{chip.label}</Chip>
                        </td>
                        <td className="py-3 px-3 text-xs text-[#3F6B78] whitespace-nowrap tabular-nums">
                          {formatTanggalWaktuId(item.submitted_at)}
                        </td>
                        <td
                          className="py-3 px-3 text-right whitespace-nowrap"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <Button
                            variant="surface"
                            size="sm"
                            aria-label={`Periksa ${item.student_name} - ${item.label}`}
                            onClick={() => setActiveReview(item)}
                            leftIcon={<Eye className="w-4 h-4" aria-hidden="true" />}
                          >
                            Periksa
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* Paginasi */}
          {total > 0 && (
            <div className="flex items-center justify-between gap-3 flex-wrap pt-1">
              <span className="text-xs font-bold text-[#3F6B78] tabular-nums">
                Halaman {page} dari {totalPages}
              </span>
              <div className="flex items-center gap-2">
                <Button
                  variant="surface"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => {
                    setPage((p) => Math.max(1, p - 1));
                    setSelectedIds([]);
                  }}
                  leftIcon={<ChevronLeft className="w-4 h-4" aria-hidden="true" />}
                >
                  Sebelumnya
                </Button>
                <Button
                  variant="surface"
                  size="sm"
                  disabled={page >= totalPages}
                  onClick={() => {
                    setPage((p) => Math.min(totalPages, p + 1));
                    setSelectedIds([]);
                  }}
                  leftIcon={<ChevronRight className="w-4 h-4" aria-hidden="true" />}
                >
                  Berikutnya
                </Button>
              </div>
            </div>
          )}
        </Card>
      </div>

      <ReviewDrawer
        item={activeReview}
        onClose={() => setActiveReview(null)}
        onApprovePrayer={async (id, note) => {
          if (!user) return;
          const res = await reviewService.approvePrayerReport(id, user.id, note);
          if (res.cleanup_warning) {
            showToast({
              variant: 'info',
              title: 'Disetujui, penghapusan bukti tertunda',
              description:
                'Keputusan tetap tersimpan. Edge Function cleanup-proofs akan menghapus berkas otomatis.',
            });
          } else {
            showToast({ variant: 'success', title: 'Disetujui & bukti dihapus' });
          }
          await queueAsync.reload();
        }}
        onRejectPrayer={async (id, note) => {
          if (!user) return;
          await reviewService.rejectPrayerReport(id, user.id, note);
          showToast({
            variant: 'info',
            title: 'Dikembalikan ke siswa',
            description: 'Bukti tetap disimpan agar siswa dapat memperbaiki laporan.',
          });
          await queueAsync.reload();
        }}
        onGradeMemorization={async (id, grade: MemorizationGrade, note: string) => {
          if (!user) return;
          const res = await reviewService.gradeMemorization(id, user.id, grade, note);
          if (res.cleanup_warning) {
            showToast({
              variant: 'info',
              title: 'Nilai tersimpan, penghapusan audio tertunda',
              description:
                'Penilaian tetap tersimpan. Edge Function cleanup-proofs akan menghapus audio otomatis.',
            });
          } else {
            showToast({ variant: 'success', title: 'Nilai hafalan disimpan & audio dihapus' });
          }
          await queueAsync.reload();
        }}
      />
    </AppShell>
  );
}
