import { FormEvent, useMemo, useState } from 'react';
import {
  CalendarDays,
  CheckCircle2,
  Edit3,
  Plus,
  School,
  Trash2,
  UserCheck,
  Users,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { AppShell } from '../../components/layout/AppShell';
import { TopBar } from '../../components/layout/TopBar';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Chip } from '../../components/ui/Chip';
import { EmptyState } from '../../components/ui/EmptyState';
import { Modal } from '../../components/ui/Modal';
import { Skeleton } from '../../components/ui/Skeleton';
import { useAsync } from '../../hooks/useAsync';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { formatTanggalId } from '../../lib/dates';
import { adminService } from '../../services';
import { SchoolClass, Season } from '../../types';

export function AdminClassesSeasonsPage() {
  const { logout } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState<'classes' | 'seasons'>('classes');

  // Form Kelas
  const [classModalOpen, setClassModalOpen] = useState(false);
  const [editingClass, setEditingClass] = useState<SchoolClass | null>(null);
  const [classNameInput, setClassNameInput] = useState('');
  const [classGradeInput, setClassGradeInput] = useState('11');
  const [savingClass, setSavingClass] = useState(false);

  // Penetapan Wali per Kelas & Massal
  const [bulkClassFilter, setBulkClassFilter] = useState('all');
  const [selectedStudentIds, setSelectedStudentIds] = useState<string[]>([]);
  const [bulkWaliId, setBulkWaliId] = useState('');
  const [assigningWali, setAssigningWali] = useState(false);
  const [classWaliMap, setClassWaliMap] = useState<Record<string, string>>({});

  // Form Musim Ramadhan
  const [seasonModalOpen, setSeasonModalOpen] = useState(false);
  const [editingSeason, setEditingSeason] = useState<Season | null>(null);
  const [hijriYear, setHijriYear] = useState('1449 H');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [isActiveSeason, setIsActiveSeason] = useState(false);
  const [savingSeason, setSavingSeason] = useState(false);

  const dataAsync = useAsync(async () => {
    const [classes, seasons, walis, studentsRes] = await Promise.all([
      adminService.listClasses(),
      adminService.listSeasons(),
      adminService.listWaliProfiles(),
      adminService.listUsers({ role: 'siswa', page: 1, pageSize: 1000 }),
    ]);
    return { classes, seasons, walis, students: studentsRes.items };
  }, []);

  const data = dataAsync.data;

  const waliNameById = useMemo(() => {
    const m = new Map<string, string>();
    (data?.walis ?? []).forEach((w) => m.set(w.id, w.full_name));
    return m;
  }, [data?.walis]);

  const filteredStudents = useMemo(() => {
    const list = data?.students ?? [];
    if (bulkClassFilter === 'all') return list;
    if (bulkClassFilter === 'no-wali') return list.filter((s) => !s.wali_id);
    return list.filter((s) => s.class_id === bulkClassFilter);
  }, [data?.students, bulkClassFilter]);

  const allFilteredSelected =
    filteredStudents.length > 0 &&
    filteredStudents.every((s) => selectedStudentIds.includes(s.id));

  const toggleSelectAllFiltered = () => {
    if (allFilteredSelected) {
      const filteredSet = new Set(filteredStudents.map((s) => s.id));
      setSelectedStudentIds((prev) => prev.filter((id) => !filteredSet.has(id)));
    } else {
      const merged = new Set([...selectedStudentIds, ...filteredStudents.map((s) => s.id)]);
      setSelectedStudentIds(Array.from(merged));
    }
  };

  const toggleStudent = (id: string) => {
    setSelectedStudentIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleSaveClass = async (e: FormEvent) => {
    e.preventDefault();
    setSavingClass(true);
    try {
      if (editingClass) {
        await adminService.updateClass(editingClass.id, {
          name: classNameInput,
          grade: classGradeInput,
        });
        showToast({ variant: 'success', title: 'Data kelas diperbarui' });
      } else {
        await adminService.createClass({
          name: classNameInput,
          grade: classGradeInput,
        });
        showToast({ variant: 'success', title: 'Kelas baru berhasil dibuat' });
      }
      setClassModalOpen(false);
      await dataAsync.reload();
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Gagal menyimpan kelas',
        description: err instanceof Error ? err.message : 'Silakan coba lagi.',
      });
    } finally {
      setSavingClass(false);
    }
  };

  const handleDeleteClass = async (cls: SchoolClass) => {
    try {
      await adminService.deleteClass(cls.id);
      showToast({ variant: 'info', title: `Kelas ${cls.name} dihapus` });
      await dataAsync.reload();
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Gagal menghapus kelas',
        description: err instanceof Error ? err.message : 'Silakan coba lagi.',
      });
    }
  };

  const handleAssignClassWali = async (cls: SchoolClass) => {
    const waliId = classWaliMap[cls.id] || '';
    if (!waliId) {
      showToast({ variant: 'error', title: 'Pilih wali kelas terlebih dahulu' });
      return;
    }
    setAssigningWali(true);
    try {
      const updated = await adminService.assignClassWali(cls.id, waliId);
      showToast({
        variant: 'success',
        title: `Wali kelas ${cls.name} ditetapkan`,
        description: `${updated} siswa pada kelas ini sekarang dibimbing wali terpilih.`,
      });
      await dataAsync.reload();
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Gagal menetapkan wali kelas',
        description: err instanceof Error ? err.message : 'Silakan coba lagi.',
      });
    } finally {
      setAssigningWali(false);
    }
  };

  const handleBulkAssignWali = async () => {
    if (selectedStudentIds.length === 0) return;
    setAssigningWali(true);
    try {
      const count = await adminService.bulkAssignStudentsWali(
        selectedStudentIds,
        bulkWaliId || null
      );
      setSelectedStudentIds([]);
      showToast({
        variant: 'success',
        title: `Penetapan wali massal selesai (${count} siswa)`,
      });
      await dataAsync.reload();
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Gagal menetapkan wali massal',
        description: err instanceof Error ? err.message : 'Silakan coba lagi.',
      });
    } finally {
      setAssigningWali(false);
    }
  };

  const openCreateSeason = () => {
    setEditingSeason(null);
    setHijriYear('1449 H');
    setStartDate('');
    setEndDate('');
    setIsActiveSeason(false);
    setSeasonModalOpen(true);
  };

  const openEditSeason = (s: Season) => {
    setEditingSeason(s);
    setHijriYear(s.hijri_year);
    setStartDate(s.start_date);
    setEndDate(s.end_date);
    setIsActiveSeason(s.is_active);
    setSeasonModalOpen(true);
  };

  const handleSaveSeason = async (e: FormEvent) => {
    e.preventDefault();
    if (!hijriYear.trim() || !startDate || !endDate) return;
    if (endDate < startDate) {
      showToast({ variant: 'error', title: 'Tanggal selesai harus setelah tanggal mulai' });
      return;
    }

    setSavingSeason(true);
    try {
      if (editingSeason) {
        await adminService.updateSeason(editingSeason.id, {
          hijri_year: hijriYear.trim(),
          start_date: startDate,
          end_date: endDate,
          is_active: isActiveSeason,
        });
        showToast({ variant: 'success', title: 'Musim Ramadhan diperbarui' });
      } else {
        await adminService.createSeason({
          hijri_year: hijriYear.trim(),
          start_date: startDate,
          end_date: endDate,
          is_active: isActiveSeason,
        });
        showToast({ variant: 'success', title: 'Musim Ramadhan baru ditambahkan' });
      }
      setSeasonModalOpen(false);
      await dataAsync.reload();
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Gagal menyimpan musim',
        description: err instanceof Error ? err.message : 'Silakan coba lagi.',
      });
    } finally {
      setSavingSeason(false);
    }
  };

  const handleActivateSeason = async (season: Season) => {
    try {
      await adminService.setActiveSeason(season.id);
      showToast({ variant: 'success', title: `Musim ${season.hijri_year} diaktifkan` });
      await dataAsync.reload();
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Gagal mengaktifkan musim',
        description: err instanceof Error ? err.message : 'Silakan coba lagi.',
      });
    }
  };

  return (
    <AppShell>
      <div className="flex flex-col gap-5">
        <TopBar
          greeting="Kelas & Musim Ramadhan"
          subtitle="Atur kelas, penetapan wali siswa secara massal, dan periode Ramadhan aktif"
          onLogout={() => void logout().then(() => navigate('/masuk'))}
        />

        {/* Tab Navigasi */}
        <div
          className="inline-flex p-1 rounded-[22px] clay-in gap-1 self-start flex-wrap"
          role="tablist"
          aria-label="Manajemen kelas dan musim Ramadhan"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'classes'}
            onClick={() => setActiveTab('classes')}
            className={`min-h-[44px] px-4 py-2 rounded-[18px] text-xs font-bold cursor-pointer transition-all inline-flex items-center gap-2 ${
              activeTab === 'classes' ? 'clay-cyan text-[#06323F]' : 'text-[#3F6B78]'
            }`}
          >
            <School className="w-4 h-4" aria-hidden="true" />
            <span>Kelas & Penetapan Wali</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'seasons'}
            onClick={() => setActiveTab('seasons')}
            className={`min-h-[44px] px-4 py-2 rounded-[18px] text-xs font-bold cursor-pointer transition-all inline-flex items-center gap-2 ${
              activeTab === 'seasons' ? 'clay-cyan text-[#06323F]' : 'text-[#3F6B78]'
            }`}
          >
            <CalendarDays className="w-4 h-4" aria-hidden="true" />
            <span>Musim Ramadhan</span>
          </button>
        </div>

        {dataAsync.loading && !data ? (
          <div className="flex flex-col gap-4">
            <Skeleton className="h-44 rounded-[28px]" />
            <Skeleton className="h-64 rounded-[28px]" />
          </div>
        ) : dataAsync.error ? (
          <Card tone="surface">
            <p className="text-sm font-bold text-[#9F1D2E]">{dataAsync.error}</p>
            <Button variant="cyan" size="sm" className="mt-3" onClick={() => void dataAsync.reload()}>
              Muat Ulang
            </Button>
          </Card>
        ) : data ? (
          activeTab === 'classes' ? (
            <div className="flex flex-col gap-5">
              {/* Manajemen Kelas */}
              <Card tone="surface" className="flex flex-col gap-4">
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <div>
                    <h2 className="font-display text-xl font-bold text-[#0A3D4D]">
                      Daftar Kelas ({data.classes.length})
                    </h2>
                    <p className="text-xs font-semibold text-[#3F6B78]">
                      Anda dapat langsung menetapkan satu wali untuk seluruh siswa dalam kelas.
                    </p>
                  </div>
                  <Button
                    variant="yellow"
                    size="sm"
                    onClick={() => {
                      setEditingClass(null);
                      setClassNameInput('');
                      setClassGradeInput('11');
                      setClassModalOpen(true);
                    }}
                    leftIcon={<Plus className="w-4 h-4" aria-hidden="true" />}
                  >
                    Tambah Kelas
                  </Button>
                </div>

                {data.classes.length === 0 ? (
                  <EmptyState
                    icon={<School className="w-6 h-6" />}
                    title="Belum ada kelas"
                    description="Tambahkan kelas terlebih dahulu sebelum mengimpor siswa."
                  />
                ) : (
                  <div className="w-full overflow-x-auto rounded-[24px] bg-[#E8F8FB] p-1">
                    <table className="w-full border-collapse text-left text-sm">
                      <thead>
                        <tr className="border-b border-[#0A3D4D]/10 text-xs font-extrabold text-[#3F6B78]">
                          <th scope="col" className="py-3 px-3">Nama Kelas</th>
                          <th scope="col" className="py-3 px-3">Tingkat</th>
                          <th scope="col" className="py-3 px-3">Jumlah Siswa</th>
                          <th scope="col" className="py-3 px-3">Tetapkan Wali Satu Kelas</th>
                          <th scope="col" className="py-3 px-3 text-right">Aksi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#0A3D4D]/8">
                        {data.classes.map((cls) => {
                          const count = data.students.filter((s) => s.class_id === cls.id).length;
                          return (
                            <tr key={cls.id} className="hover:bg-[#F4FDFE] transition-colors">
                              <td className="py-3 px-3 font-bold text-[#0A3D4D]">{cls.name}</td>
                              <td className="py-3 px-3 text-xs font-bold text-[#3F6B78]">
                                Kelas {cls.grade}
                              </td>
                              <td className="py-3 px-3 tabular-nums font-bold text-[#0A3D4D]">
                                {count} siswa
                              </td>
                              <td className="py-3 px-3">
                                <div className="inline-flex items-center gap-2">
                                  <select
                                    value={classWaliMap[cls.id] ?? ''}
                                    onChange={(e) =>
                                      setClassWaliMap((prev) => ({
                                        ...prev,
                                        [cls.id]: e.target.value,
                                      }))
                                    }
                                    aria-label={`Pilih wali untuk kelas ${cls.name}`}
                                    className="min-h-[44px] px-3 py-2 rounded-[14px] clay-in text-xs font-bold text-[#0A3D4D]"
                                  >
                                    <option value="">-- Pilih wali --</option>
                                    {data.walis.map((w) => (
                                      <option key={w.id} value={w.id}>
                                        {w.full_name}
                                      </option>
                                    ))}
                                  </select>
                                  <Button
                                    variant="cyan"
                                    size="sm"
                                    aria-label={`Terapkan wali untuk kelas ${cls.name}`}
                                    loading={assigningWali}
                                    onClick={() => void handleAssignClassWali(cls)}
                                  >
                                    Terapkan
                                  </Button>
                                </div>
                              </td>
                              <td className="py-3 px-3 text-right whitespace-nowrap">
                                <div className="inline-flex items-center gap-1.5">
                                  <Button
                                    variant="surface"
                                    size="sm"
                                    aria-label={`Ubah kelas ${cls.name}`}
                                    onClick={() => {
                                      setEditingClass(cls);
                                      setClassNameInput(cls.name);
                                      setClassGradeInput(cls.grade);
                                      setClassModalOpen(true);
                                    }}
                                    leftIcon={<Edit3 className="w-3.5 h-3.5" aria-hidden="true" />}
                                  >
                                    Ubah
                                  </Button>
                                  <Button
                                    variant="danger"
                                    size="sm"
                                    aria-label={`Hapus kelas ${cls.name}`}
                                    onClick={() => void handleDeleteClass(cls)}
                                    leftIcon={<Trash2 className="w-3.5 h-3.5" aria-hidden="true" />}
                                  >
                                    Hapus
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
              </Card>

              {/* Penetapan Wali Massal per Siswa */}
              <Card tone="surface" className="flex flex-col gap-4">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display text-xl font-bold text-[#0A3D4D]">
                      Penetapan Wali Siswa Massal
                    </h2>
                    <p className="text-xs font-semibold text-[#3F6B78]">
                      Centang beberapa siswa lalu pilih wali pembimbing untuk ditetapkan sekaligus.
                    </p>
                  </div>

                  <div className="flex items-center gap-2.5 flex-wrap">
                    <select
                      value={bulkClassFilter}
                      onChange={(e) => setBulkClassFilter(e.target.value)}
                      aria-label="Filter siswa berdasarkan kelas"
                      className="min-h-[44px] px-3.5 py-2 rounded-[16px] clay-in text-xs font-bold text-[#0A3D4D]"
                    >
                      <option value="all">Semua kelas ({data.students.length})</option>
                      <option value="no-wali">Belum punya wali</option>
                      {data.classes.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>

                    <select
                      value={bulkWaliId}
                      onChange={(e) => setBulkWaliId(e.target.value)}
                      aria-label="Pilih wali target penetapan massal"
                      className="min-h-[44px] px-3.5 py-2 rounded-[16px] clay-in text-xs font-bold text-[#0A3D4D]"
                    >
                      <option value="">-- Kosongkan wali --</option>
                      {data.walis.map((w) => (
                        <option key={w.id} value={w.id}>
                          {w.full_name}
                        </option>
                      ))}
                    </select>

                    <Button
                      variant="yellow"
                      size="sm"
                      loading={assigningWali}
                      disabled={selectedStudentIds.length === 0}
                      onClick={() => void handleBulkAssignWali()}
                      leftIcon={<UserCheck className="w-4 h-4" aria-hidden="true" />}
                    >
                      Tetapkan ({selectedStudentIds.length})
                    </Button>
                  </div>
                </div>

                {filteredStudents.length === 0 ? (
                  <EmptyState
                    icon={<Users className="w-6 h-6" />}
                    title="Tidak ada siswa pada filter ini"
                    description="Pilih filter kelas lain untuk menetapkan wali siswa."
                  />
                ) : (
                  <div className="w-full overflow-x-auto rounded-[24px] bg-[#E8F8FB] p-1">
                    <table className="w-full border-collapse text-left text-sm">
                      <thead>
                        <tr className="border-b border-[#0A3D4D]/10 text-xs font-extrabold text-[#3F6B78]">
                          <th scope="col" className="py-2 px-2 w-12">
                            <label className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center cursor-pointer">
                              <input
                                type="checkbox"
                                checked={allFilteredSelected}
                                onChange={toggleSelectAllFiltered}
                                aria-label="Pilih semua siswa yang tampil"
                                className="w-5 h-5 accent-[#29CFE0] cursor-pointer"
                              />
                            </label>
                          </th>
                          <th scope="col" className="py-3 px-3">Siswa</th>
                          <th scope="col" className="py-3 px-3">Kelas</th>
                          <th scope="col" className="py-3 px-3">Wali Saat Ini</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#0A3D4D]/8">
                        {filteredStudents.map((stu) => (
                          <tr key={stu.id} className="hover:bg-[#F4FDFE] transition-colors">
                            <td className="py-1.5 px-2">
                              <label className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={selectedStudentIds.includes(stu.id)}
                                  onChange={() => toggleStudent(stu.id)}
                                  aria-label={`Pilih ${stu.full_name}`}
                                  className="w-5 h-5 accent-[#29CFE0] cursor-pointer"
                                />
                              </label>
                            </td>
                            <td className="py-2.5 px-3">
                              <p className="font-bold text-[#0A3D4D]">{stu.full_name}</p>
                              <p className="text-xs font-semibold text-[#3F6B78] tabular-nums">
                                NIS {stu.nis ?? '-'}
                              </p>
                            </td>
                            <td className="py-2.5 px-3 font-semibold text-[#0A3D4D]">
                              {stu.class_name ?? '-'}
                            </td>
                            <td className="py-2.5 px-3">
                              {stu.wali_id ? (
                                <Chip tone="cyan">
                                  {waliNameById.get(stu.wali_id) ?? 'Wali terdaftar'}
                                </Chip>
                              ) : (
                                <Chip tone="yellow">Belum ditetapkan</Chip>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </Card>
            </div>
          ) : (
            /* Tab Musim Ramadhan */
            <Card tone="surface" className="flex flex-col gap-4">
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <div>
                  <h2 className="font-display text-xl font-bold text-[#0A3D4D]">
                    Daftar Musim Ramadhan
                  </h2>
                  <p className="text-xs font-semibold text-[#3F6B78]">
                    Hanya satu musim Ramadhan yang berstatus aktif pada satu waktu.
                  </p>
                </div>
                <Button
                  variant="yellow"
                  size="sm"
                  onClick={openCreateSeason}
                  leftIcon={<Plus className="w-4 h-4" aria-hidden="true" />}
                >
                  Tambah Musim
                </Button>
              </div>

              {data.seasons.length === 0 ? (
                <EmptyState
                  icon={<CalendarDays className="w-6 h-6" />}
                  title="Belum ada musim Ramadhan"
                  description="Buat periode Ramadhan pertama untuk memulai pelaporan siswa."
                />
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {data.seasons.map((season) => (
                    <div
                      key={season.id}
                      className={`rounded-[24px] p-5 flex flex-col justify-between gap-4 ${
                        season.is_active ? 'clay-cyan text-[#06323F]' : 'bg-[#E8F8FB] text-[#0A3D4D]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <h3 className="font-display text-xl font-bold">
                            Ramadhan {season.hijri_year}
                          </h3>
                          <p className={`text-xs font-bold mt-1 tabular-nums ${season.is_active ? 'text-[#06323F]' : 'text-[#3F6B78]'}`}>
                            {formatTanggalId(season.start_date, false)} s.d.{' '}
                            {formatTanggalId(season.end_date, false)}
                          </p>
                        </div>
                        <Chip tone={season.is_active ? 'yellow' : 'neutral'}>
                          {season.is_active ? 'Aktif' : 'Nonaktif'}
                        </Chip>
                      </div>

                      <div className="flex items-center gap-2 flex-wrap">
                        <Button
                          variant="surface"
                          size="sm"
                          onClick={() => openEditSeason(season)}
                          leftIcon={<Edit3 className="w-3.5 h-3.5" aria-hidden="true" />}
                        >
                          Ubah Tanggal
                        </Button>
                        {!season.is_active && (
                          <Button
                            variant="yellow"
                            size="sm"
                            onClick={() => void handleActivateSeason(season)}
                            leftIcon={<CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />}
                          >
                            Aktifkan Musim
                          </Button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          )
        ) : null}
      </div>

      {/* Modal Tambah / Ubah Kelas */}
      <Modal
        open={classModalOpen}
        onClose={() => setClassModalOpen(false)}
        title={editingClass ? 'Ubah Kelas' : 'Tambah Kelas Baru'}
      >
        <form onSubmit={(e) => void handleSaveClass(e)} className="flex flex-col gap-4">
          <div>
            <label htmlFor="class-name-input" className="block text-xs font-bold text-[#3F6B78] mb-1">Nama Kelas</label>
            <input
              id="class-name-input"
              type="text"
              required
              value={classNameInput}
              onChange={(e) => setClassNameInput(e.target.value)}
              placeholder="Contoh: XI IPA 3"
              className="w-full min-h-[44px] px-4 rounded-[18px] clay-in text-sm font-bold text-[#0A3D4D] placeholder-[#3F6B78]"
            />
          </div>
          <div>
            <label htmlFor="class-grade-input" className="block text-xs font-bold text-[#3F6B78] mb-1">Tingkat</label>
            <input
              id="class-grade-input"
              type="text"
              required
              value={classGradeInput}
              onChange={(e) => setClassGradeInput(e.target.value)}
              placeholder="Contoh: 11"
              className="w-full min-h-[44px] px-4 rounded-[18px] clay-in text-sm font-bold text-[#0A3D4D] placeholder-[#3F6B78]"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="surface" onClick={() => setClassModalOpen(false)}>
              Batal
            </Button>
            <Button type="submit" variant="yellow" loading={savingClass}>
              Simpan Kelas
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal Tambah / Ubah Musim Ramadhan */}
      <Modal
        open={seasonModalOpen}
        onClose={() => setSeasonModalOpen(false)}
        title={editingSeason ? 'Ubah Musim Ramadhan' : 'Tambah Musim Ramadhan'}
      >
        <form onSubmit={(e) => void handleSaveSeason(e)} className="flex flex-col gap-4">
          <div>
            <label htmlFor="season-hijri-year" className="block text-xs font-bold text-[#3F6B78] mb-1">Tahun Hijriah</label>
            <input
              id="season-hijri-year"
              type="text"
              required
              value={hijriYear}
              onChange={(e) => setHijriYear(e.target.value)}
              placeholder="Contoh: 1448 H"
              className="w-full min-h-[44px] px-4 rounded-[18px] clay-in text-sm font-bold text-[#0A3D4D] placeholder-[#3F6B78]"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="season-start-date" className="block text-xs font-bold text-[#3F6B78] mb-1">Tanggal Mulai</label>
              <input
                id="season-start-date"
                type="date"
                required
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full min-h-[44px] px-4 rounded-[18px] clay-in text-sm font-bold text-[#0A3D4D]"
              />
            </div>
            <div>
              <label htmlFor="season-end-date" className="block text-xs font-bold text-[#3F6B78] mb-1">Tanggal Selesai</label>
              <input
                id="season-end-date"
                type="date"
                required
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full min-h-[44px] px-4 rounded-[18px] clay-in text-sm font-bold text-[#0A3D4D]"
              />
            </div>
          </div>
          <label htmlFor="season-active-checkbox" className="min-h-[44px] flex items-center gap-3 text-sm font-bold text-[#0A3D4D] cursor-pointer">
            <input
              id="season-active-checkbox"
              type="checkbox"
              checked={isActiveSeason}
              onChange={(e) => setIsActiveSeason(e.target.checked)}
              className="w-5 h-5 accent-[#29CFE0]"
            />
            <span>Jadikan sebagai musim Ramadhan aktif sekarang</span>
          </label>
          <div className="flex justify-end gap-2">
            <Button variant="surface" onClick={() => setSeasonModalOpen(false)}>
              Batal
            </Button>
            <Button type="submit" variant="yellow" loading={savingSeason}>
              Simpan Musim
            </Button>
          </div>
        </form>
      </Modal>
    </AppShell>
  );
}
