import { ChangeEvent, FormEvent, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  Edit3,
  FileSpreadsheet,
  KeyRound,
  Power,
  Upload,
  UserPlus,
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
import { Modal } from '../../components/ui/Modal';
import { Skeleton } from '../../components/ui/Skeleton';
import { useAsync } from '../../hooks/useAsync';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { adminService } from '../../services';
import { AdminBulkImportResult, AdminCreateUserInput, Profile, UserRole } from '../../types';

const PAGE_SIZE = 20;

interface CsvPreviewRow {
  rowNumber: number;
  nama: string;
  nis: string;
  kelas: string;
  wali_username: string;
  class_id: string | null;
  wali_id: string | null;
  errors: string[];
}

function splitCsvLine(line: string, delimiter: ',' | ';'): string[] {
  const cells: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      cells.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

function downloadSampleCsv() {
  const sample =
    '\uFEFFnama,nis,kelas,wali_username\r\n' +
    'Budi Santoso,2026101,XI IPA 1,ust.ridwan\r\n' +
    'Siti Aisyah,2026102,X Merdeka A,ustz.aminah\r\n';
  const blob = new Blob([sample], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'template-impor-siswa.csv';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function downloadErrorReportCsv(rows: CsvPreviewRow[]) {
  const errorRows = rows.filter((r) => r.errors.length > 0);
  if (errorRows.length === 0) return;
  const esc = (v: string) => (v.includes(',') || v.includes('"') ? `"${v.replace(/"/g, '""')}"` : v);
  const lines = [
    'baris,nama,nis,kelas,wali_username,keterangan_error',
    ...errorRows.map((r) =>
      [
        String(r.rowNumber),
        esc(r.nama),
        esc(r.nis),
        esc(r.kelas),
        esc(r.wali_username),
        esc(r.errors.join('; ')),
      ].join(',')
    ),
  ];
  const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'laporan-baris-error-csv.csv';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

const ROLE_LABEL: Record<UserRole, string> = {
  siswa: 'Siswa',
  wali: 'Wali Kelas',
  admin: 'Admin',
};

export function AdminUsersPage() {
  const { logout } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [roleFilter, setRoleFilter] = useState<UserRole | 'all'>('all');
  const [classFilter, setClassFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  // Modal Tambah / Ubah Pengguna
  const [userModalOpen, setUserModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<Profile | null>(null);
  const [formRole, setFormRole] = useState<UserRole>('siswa');
  const [formName, setFormName] = useState('');
  const [formNis, setFormNis] = useState('');
  const [formUsername, setFormUsername] = useState('');
  const [formClassId, setFormClassId] = useState('');
  const [formWaliId, setFormWaliId] = useState('');
  const [formPassword, setFormPassword] = useState('ramadhan1448');
  const [formActive, setFormActive] = useState(true);
  const [savingUser, setSavingUser] = useState(false);

  // Modal Reset Kata Sandi
  const [resetTarget, setResetTarget] = useState<Profile | null>(null);
  const [resetPassword, setResetPassword] = useState('');
  const [resetting, setResetting] = useState(false);

  // Modal Impor CSV
  const [csvModalOpen, setCsvModalOpen] = useState(false);
  const [csvText, setCsvText] = useState('');
  const [csvDefaultPassword, setCsvDefaultPassword] = useState('ramadhan1448');
  const [csvHeaderError, setCsvHeaderError] = useState<string | null>(null);
  const [csvPreview, setCsvPreview] = useState<CsvPreviewRow[]>([]);
  const [importingCsv, setImportingCsv] = useState(false);
  const [importResult, setImportResult] = useState<AdminBulkImportResult | null>(null);

  const metaAsync = useAsync(async () => {
    const [classes, walis, allForCheck] = await Promise.all([
      adminService.listClasses(),
      adminService.listWaliProfiles(),
      adminService.listUsers({ role: 'siswa', page: 1, pageSize: 1000 }),
    ]);
    return { classes, walis, existingStudents: allForCheck.items };
  }, []);

  const usersAsync = useAsync(async () => {
    return adminService.listUsers({
      role: roleFilter,
      classId: classFilter,
      search,
      page,
      pageSize: PAGE_SIZE,
    });
  }, [roleFilter, classFilter, search, page]);

  const waliMap = useMemo(() => {
    const m = new Map<string, Profile>();
    (metaAsync.data?.walis ?? []).forEach((w) => m.set(w.id, w));
    return m;
  }, [metaAsync.data?.walis]);

  const openCreateModal = () => {
    setEditingUser(null);
    setFormRole('siswa');
    setFormName('');
    setFormNis('');
    setFormUsername('');
    setFormClassId(metaAsync.data?.classes[0]?.id ?? '');
    setFormWaliId(metaAsync.data?.walis[0]?.id ?? '');
    setFormPassword('ramadhan1448');
    setFormActive(true);
    setUserModalOpen(true);
  };

  const openEditModal = (u: Profile) => {
    setEditingUser(u);
    setFormRole(u.role);
    setFormName(u.full_name);
    setFormNis(u.nis ?? '');
    setFormUsername(u.username ?? '');
    setFormClassId(u.class_id ?? '');
    setFormWaliId(u.wali_id ?? '');
    setFormActive(u.is_active);
    setUserModalOpen(true);
  };

  const handleSaveUser = async (e: FormEvent) => {
    e.preventDefault();
    setSavingUser(true);
    try {
      if (editingUser) {
        await adminService.updateUser({
          id: editingUser.id,
          role: formRole,
          full_name: formName,
          nis: formRole === 'siswa' ? formNis : null,
          username: formRole !== 'siswa' ? formUsername : null,
          class_id: formRole === 'admin' ? null : formClassId || null,
          wali_id: formRole === 'siswa' ? formWaliId || null : null,
          is_active: formActive,
        });
        showToast({ variant: 'success', title: 'Data pengguna diperbarui' });
      } else {
        await adminService.createUser({
          role: formRole,
          full_name: formName,
          nis: formRole === 'siswa' ? formNis : null,
          username: formRole !== 'siswa' ? formUsername : null,
          password: formPassword,
          class_id: formRole === 'admin' ? null : formClassId || null,
          wali_id: formRole === 'siswa' ? formWaliId || null : null,
        });
        showToast({ variant: 'success', title: 'Pengguna baru berhasil ditambahkan' });
      }
      setUserModalOpen(false);
      await Promise.all([usersAsync.reload(), metaAsync.reload()]);
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Gagal menyimpan pengguna',
        description: err instanceof Error ? err.message : 'Silakan periksa kembali data.',
      });
    } finally {
      setSavingUser(false);
    }
  };

  const handleToggleActive = async (u: Profile) => {
    try {
      await adminService.toggleUserActive(u.id, !u.is_active);
      showToast({
        variant: 'success',
        title: u.is_active ? `${u.full_name} dinonaktifkan` : `${u.full_name} diaktifkan`,
      });
      await usersAsync.reload();
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Gagal mengubah status',
        description: err instanceof Error ? err.message : 'Silakan coba lagi.',
      });
    }
  };

  const handleResetPassword = async (e: FormEvent) => {
    e.preventDefault();
    if (!resetTarget) return;
    if (resetPassword.trim().length < 6) {
      showToast({
        variant: 'error',
        title: 'Kata sandi terlalu pendek',
        description: 'Gunakan minimal 6 karakter.',
      });
      return;
    }

    setResetting(true);
    try {
      await adminService.resetUserPassword(resetTarget.id, resetPassword.trim());
      showToast({
        variant: 'success',
        title: `Kata sandi ${resetTarget.full_name} berhasil direset`,
      });
      setResetTarget(null);
      setResetPassword('');
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Gagal mereset kata sandi',
        description: err instanceof Error ? err.message : 'Silakan coba lagi.',
      });
    } finally {
      setResetting(false);
    }
  };

  const parseAndValidateCsv = (raw: string) => {
    setCsvText(raw);
    setImportResult(null);
    setCsvHeaderError(null);

    const cleaned = raw.replace(/^\uFEFF/, '').trim();
    if (!cleaned) {
      setCsvPreview([]);
      return;
    }

    const lines = cleaned.split(/\r?\n/).filter((l) => l.trim().length > 0);
    if (lines.length < 2) {
      setCsvHeaderError('File CSV minimal memiliki 1 baris header dan 1 baris data siswa.');
      setCsvPreview([]);
      return;
    }

    const delimiter: ',' | ';' =
      lines[0].split(';').length > lines[0].split(',').length ? ';' : ',';
    const headers = splitCsvLine(lines[0], delimiter).map((h) => h.toLowerCase());

    const idxNama = headers.indexOf('nama');
    const idxNis = headers.indexOf('nis');
    const idxKelas = headers.indexOf('kelas');
    const idxWali = headers.indexOf('wali_username');

    if (idxNama === -1 || idxNis === -1 || idxKelas === -1 || idxWali === -1) {
      setCsvHeaderError(
        'Header wajib mengandung kolom: nama, nis, kelas, wali_username (urutan boleh bebas).'
      );
      setCsvPreview([]);
      return;
    }

    const classLookup = new Map<string, string>();
    (metaAsync.data?.classes ?? []).forEach((c) => {
      classLookup.set(c.name.trim().toLowerCase(), c.id);
    });

    const waliLookup = new Map<string, string>();
    (metaAsync.data?.walis ?? []).forEach((w) => {
      if (w.username) waliLookup.set(w.username.trim().toLowerCase(), w.id);
    });

    const existingNisSet = new Set(
      (metaAsync.data?.existingStudents ?? [])
        .map((s) => (s.nis ?? '').trim().toLowerCase())
        .filter(Boolean)
    );
    const seenCsvNis = new Set<string>();

    const parsedRows: CsvPreviewRow[] = lines.slice(1).map((line, i) => {
      const cols = splitCsvLine(line, delimiter);
      const nama = cols[idxNama] ?? '';
      const nis = cols[idxNis] ?? '';
      const kelas = cols[idxKelas] ?? '';
      const wali_username = cols[idxWali] ?? '';

      const errors: string[] = [];
      if (!nama.trim()) errors.push('Kolom nama kosong');

      const nisNorm = nis.trim().toLowerCase();
      if (!nisNorm) {
        errors.push('Kolom NIS kosong');
      } else {
        if (existingNisSet.has(nisNorm)) errors.push('NIS sudah terdaftar di sistem');
        if (seenCsvNis.has(nisNorm)) errors.push('NIS ganda di dalam file CSV');
        seenCsvNis.add(nisNorm);
      }

      const classId = classLookup.get(kelas.trim().toLowerCase()) ?? null;
      if (!kelas.trim()) {
        errors.push('Kolom kelas kosong');
      } else if (!classId) {
        errors.push(`Kelas "${kelas}" tidak ditemukan`);
      }

      let waliId: string | null = null;
      if (wali_username.trim()) {
        waliId = waliLookup.get(wali_username.trim().toLowerCase()) ?? null;
        if (!waliId) {
          errors.push(`wali_username "${wali_username}" tidak ditemukan`);
        }
      }

      return {
        rowNumber: i + 2,
        nama: nama.trim(),
        nis: nis.trim(),
        kelas: kelas.trim(),
        wali_username: wali_username.trim(),
        class_id: classId,
        wali_id: waliId,
        errors,
      };
    });

    setCsvPreview(parsedRows);
  };

  const handleCsvFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    parseAndValidateCsv(text);
    e.target.value = '';
  };

  const validCsvRows = useMemo(
    () => csvPreview.filter((r) => r.errors.length === 0),
    [csvPreview]
  );
  const errorCsvRows = useMemo(
    () => csvPreview.filter((r) => r.errors.length > 0),
    [csvPreview]
  );

  const handleImportValidCsv = async () => {
    if (validCsvRows.length === 0) return;
    if (csvDefaultPassword.trim().length < 6) {
      showToast({
        variant: 'error',
        title: 'Kata sandi bawaan terlalu singkat',
        description: 'Gunakan minimal 6 karakter untuk kata sandi awal siswa.',
      });
      return;
    }

    setImportingCsv(true);
    try {
      const payload: AdminCreateUserInput[] = validCsvRows.map((r) => ({
        role: 'siswa',
        full_name: r.nama,
        nis: r.nis,
        class_id: r.class_id,
        wali_id: r.wali_id,
        password: csvDefaultPassword.trim(),
      }));
      const res = await adminService.createUsersBulk(payload);
      setImportResult(res);
      showToast({
        variant: res.failedCount === 0 ? 'success' : 'info',
        title: `Impor selesai: ${res.successCount} berhasil, ${res.failedCount} gagal`,
      });
      await Promise.all([usersAsync.reload(), metaAsync.reload()]);
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Gagal menjalankan impor CSV',
        description: err instanceof Error ? err.message : 'Silakan coba lagi.',
      });
    } finally {
      setImportingCsv(false);
    }
  };

  const total = usersAsync.data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const users = usersAsync.data?.items ?? [];
  const classes = metaAsync.data?.classes ?? [];
  const walis = metaAsync.data?.walis ?? [];

  return (
    <AppShell>
      <div className="flex flex-col gap-5">
        <TopBar
          greeting="Manajemen Pengguna"
          subtitle="Kelola akun siswa, wali kelas, admin, serta impor CSV massal"
          searchValue={search}
          onSearchChange={(val) => {
            setSearch(val);
            setPage(1);
          }}
          searchPlaceholder="Cari nama, NIS, atau username..."
          onLogout={() => void logout().then(() => navigate('/masuk'))}
        />

        {/* Bar Aksi & Filter */}
        <Card tone="surface" padding="sm" className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-2 flex-wrap">
            <div className="inline-flex p-1 rounded-[20px] clay-in gap-1 flex-wrap" role="group" aria-label="Filter peran pengguna">
              {(
                [
                  { key: 'all', label: 'Semua' },
                  { key: 'siswa', label: 'Siswa' },
                  { key: 'wali', label: 'Wali' },
                  { key: 'admin', label: 'Admin' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  aria-pressed={roleFilter === tab.key}
                  onClick={() => {
                    setRoleFilter(tab.key);
                    setPage(1);
                  }}
                  className={`min-h-[44px] px-4 py-2 rounded-[16px] text-xs font-bold cursor-pointer transition-all ${
                    roleFilter === tab.key ? 'clay-cyan text-[#06323F]' : 'text-[#3F6B78]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <select
              value={classFilter}
              onChange={(e) => {
                setClassFilter(e.target.value);
                setPage(1);
              }}
              aria-label="Filter berdasarkan kelas"
              className="min-h-[44px] px-3.5 py-2 rounded-[16px] clay-in text-xs font-bold text-[#0A3D4D]"
            >
              <option value="all">Semua kelas</option>
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            <Button
              variant="surface"
              size="sm"
              onClick={() => {
                setCsvText('');
                setCsvPreview([]);
                setCsvHeaderError(null);
                setImportResult(null);
                setCsvModalOpen(true);
              }}
              leftIcon={<FileSpreadsheet className="w-4 h-4" aria-hidden="true" />}
            >
              Impor CSV Siswa
            </Button>
            <Button
              variant="yellow"
              size="sm"
              onClick={openCreateModal}
              leftIcon={<UserPlus className="w-4 h-4" aria-hidden="true" />}
            >
              Tambah Pengguna
            </Button>
          </div>
        </Card>

        {/* Tabel Pengguna */}
        <Card tone="surface" className="flex flex-col gap-4">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <h2 className="font-display text-xl font-bold text-[#0A3D4D]">
              Daftar Pengguna ({total})
            </h2>
            <p className="text-xs font-semibold text-[#3F6B78]">
              Di mode Supabase, pembuatan akun dan reset kata sandi diproses aman lewat Edge Function.
            </p>
          </div>

          {usersAsync.loading && !usersAsync.data ? (
            <div className="flex flex-col gap-3">
              <Skeleton className="h-12 w-full rounded-[20px]" />
              <Skeleton className="h-14 w-full rounded-[20px]" />
              <Skeleton className="h-14 w-full rounded-[20px]" />
            </div>
          ) : usersAsync.error ? (
            <div className="p-4 rounded-[22px] bg-[#FDE8EA] text-[#9F1D2E]">
              <p className="text-sm font-bold">{usersAsync.error}</p>
              <Button variant="cyan" size="sm" className="mt-3" onClick={() => void usersAsync.reload()}>
                Muat Ulang
              </Button>
            </div>
          ) : users.length === 0 ? (
            <EmptyState
              icon={<Users className="w-6 h-6" />}
              title="Belum ada pengguna ditemukan"
              description="Ubah filter pencarian atau tambahkan pengguna baru."
            />
          ) : (
            <div className="w-full overflow-x-auto rounded-[24px] bg-[#E8F8FB] p-1">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-[#0A3D4D]/10 text-xs font-extrabold text-[#3F6B78]">
                    <th scope="col" className="py-3 px-3">Pengguna</th>
                    <th scope="col" className="py-3 px-3">Peran</th>
                    <th scope="col" className="py-3 px-3">NIS / Username</th>
                    <th scope="col" className="py-3 px-3">Kelas & Wali</th>
                    <th scope="col" className="py-3 px-3">Status</th>
                    <th scope="col" className="py-3 px-3 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#0A3D4D]/8">
                  {users.map((u) => {
                    const waliName = u.wali_id ? waliMap.get(u.wali_id)?.full_name : null;
                    return (
                      <tr key={u.id} className="hover:bg-[#F4FDFE] transition-colors">
                        <td className="py-3 px-3">
                          <div className="flex items-center gap-2.5 min-w-[180px]">
                            <Avatar
                              name={u.full_name}
                              size="sm"
                              tone={u.role === 'admin' ? 'yellow' : 'cyan'}
                            />
                            <span className="font-bold text-[#0A3D4D]">{u.full_name}</span>
                          </div>
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <Chip tone={u.role === 'admin' ? 'yellow' : u.role === 'wali' ? 'cyan' : 'neutral'}>
                            {ROLE_LABEL[u.role]}
                          </Chip>
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap text-xs font-bold text-[#0A3D4D] tabular-nums">
                          {u.role === 'siswa' ? `NIS ${u.nis ?? '-'}` : `@${u.username ?? '-'}`}
                        </td>
                        <td className="py-3 px-3 text-xs font-semibold text-[#3F6B78]">
                          <p className="text-[#0A3D4D] font-bold">{u.class_name ?? '-'}</p>
                          {u.role === 'siswa' && (
                            <p className="truncate max-w-[180px]">
                              Wali: {waliName ?? 'Belum ditetapkan'}
                            </p>
                          )}
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <Chip tone={u.is_active ? 'success' : 'danger'}>
                            {u.is_active ? 'Aktif' : 'Nonaktif'}
                          </Chip>
                        </td>
                        <td className="py-3 px-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <Button
                              variant="surface"
                              size="sm"
                              aria-label={`Ubah data ${u.full_name}`}
                              onClick={() => openEditModal(u)}
                              leftIcon={<Edit3 className="w-3.5 h-3.5" aria-hidden="true" />}
                            >
                              Ubah
                            </Button>
                            <Button
                              variant="surface"
                              size="sm"
                              aria-label={`Reset kata sandi ${u.full_name}`}
                              onClick={() => {
                                setResetTarget(u);
                                setResetPassword('');
                              }}
                              leftIcon={<KeyRound className="w-3.5 h-3.5" aria-hidden="true" />}
                            >
                              Reset Sandi
                            </Button>
                            <Button
                              variant={u.is_active ? 'danger' : 'cyan'}
                              size="sm"
                              aria-label={`${u.is_active ? 'Nonaktifkan' : 'Aktifkan'} akun ${u.full_name}`}
                              onClick={() => void handleToggleActive(u)}
                              leftIcon={<Power className="w-3.5 h-3.5" aria-hidden="true" />}
                            >
                              {u.is_active ? 'Nonaktifkan' : 'Aktifkan'}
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

          {total > PAGE_SIZE && (
            <div className="flex items-center justify-between gap-3 flex-wrap pt-1">
              <p className="text-xs font-bold text-[#3F6B78] tabular-nums">
                Halaman {page} dari {totalPages}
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
      </div>

      {/* Modal Tambah / Ubah Pengguna */}
      <Modal
        open={userModalOpen}
        onClose={() => setUserModalOpen(false)}
        title={editingUser ? 'Ubah Data Pengguna' : 'Tambah Pengguna Baru'}
      >
        <form onSubmit={(e) => void handleSaveUser(e)} className="flex flex-col gap-3.5">
          <div>
            <label htmlFor="user-role" className="block text-xs font-bold text-[#3F6B78] mb-1">Peran</label>
            <select
              id="user-role"
              value={formRole}
              onChange={(e) => setFormRole(e.target.value as UserRole)}
              className="w-full min-h-[44px] px-4 rounded-[18px] clay-in text-sm font-bold text-[#0A3D4D]"
            >
              <option value="siswa">Siswa</option>
              <option value="wali">Wali Kelas</option>
              <option value="admin">Admin Sekolah</option>
            </select>
          </div>

          <div>
            <label htmlFor="user-fullname" className="block text-xs font-bold text-[#3F6B78] mb-1">Nama Lengkap</label>
            <input
              id="user-fullname"
              type="text"
              required
              value={formName}
              onChange={(e) => setFormName(e.target.value)}
              placeholder="Contoh: Ahmad Fauzan"
              className="w-full min-h-[44px] px-4 rounded-[18px] clay-in text-sm font-semibold text-[#0A3D4D] placeholder-[#3F6B78]"
            />
          </div>

          {formRole === 'siswa' ? (
            <div>
              <label htmlFor="user-nis" className="block text-xs font-bold text-[#3F6B78] mb-1">NIS Siswa</label>
              <input
                id="user-nis"
                type="text"
                required
                value={formNis}
                onChange={(e) => setFormNis(e.target.value)}
                placeholder="Contoh: 2026123"
                className="w-full min-h-[44px] px-4 rounded-[18px] clay-in text-sm font-semibold text-[#0A3D4D] placeholder-[#3F6B78]"
              />
            </div>
          ) : (
            <div>
              <label htmlFor="user-username" className="block text-xs font-bold text-[#3F6B78] mb-1">Username Masuk</label>
              <input
                id="user-username"
                type="text"
                required
                value={formUsername}
                onChange={(e) => setFormUsername(e.target.value)}
                placeholder="Contoh: ust.ridwan"
                className="w-full min-h-[44px] px-4 rounded-[18px] clay-in text-sm font-semibold text-[#0A3D4D] placeholder-[#3F6B78]"
              />
            </div>
          )}

          {formRole !== 'admin' && (
            <div>
              <label htmlFor="user-class" className="block text-xs font-bold text-[#3F6B78] mb-1">Kelas</label>
              <select
                id="user-class"
                value={formClassId}
                onChange={(e) => setFormClassId(e.target.value)}
                className="w-full min-h-[44px] px-4 rounded-[18px] clay-in text-sm font-bold text-[#0A3D4D]"
              >
                <option value="">-- Belum dipilih --</option>
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {formRole === 'siswa' && (
            <div>
              <label htmlFor="user-wali" className="block text-xs font-bold text-[#3F6B78] mb-1">Wali Pembimbing</label>
              <select
                id="user-wali"
                value={formWaliId}
                onChange={(e) => setFormWaliId(e.target.value)}
                className="w-full min-h-[44px] px-4 rounded-[18px] clay-in text-sm font-bold text-[#0A3D4D]"
              >
                <option value="">-- Belum ditetapkan --</option>
                {walis.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.full_name} ({w.username})
                  </option>
                ))}
              </select>
            </div>
          )}

          {!editingUser && (
            <div>
              <label htmlFor="user-password" className="block text-xs font-bold text-[#3F6B78] mb-1">Kata Sandi Awal</label>
              <input
                id="user-password"
                type="password"
                required
                minLength={6}
                value={formPassword}
                onChange={(e) => setFormPassword(e.target.value)}
                className="w-full min-h-[44px] px-4 rounded-[18px] clay-in text-sm font-semibold text-[#0A3D4D]"
              />
            </div>
          )}

          {editingUser && (
            <label htmlFor="user-active" className="min-h-[44px] flex items-center gap-3 text-sm font-bold text-[#0A3D4D] cursor-pointer pt-1">
              <input
                id="user-active"
                type="checkbox"
                checked={formActive}
                onChange={(e) => setFormActive(e.target.checked)}
                className="w-5 h-5 accent-[#29CFE0]"
              />
              <span>Akun aktif (dapat masuk ke aplikasi)</span>
            </label>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="surface" onClick={() => setUserModalOpen(false)}>
              Batal
            </Button>
            <Button type="submit" variant="yellow" loading={savingUser}>
              {editingUser ? 'Simpan Perubahan' : 'Buat Akun'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal Reset Kata Sandi */}
      <Modal
        open={Boolean(resetTarget)}
        onClose={() => setResetTarget(null)}
        title="Reset Kata Sandi Pengguna"
      >
        {resetTarget && (
          <form onSubmit={(e) => void handleResetPassword(e)} className="flex flex-col gap-4">
            <p className="text-sm font-semibold text-[#0A3D4D]">
              Masukkan kata sandi baru untuk <strong>{resetTarget.full_name}</strong> (
              {resetTarget.nis ? `NIS ${resetTarget.nis}` : `@${resetTarget.username}`}).
            </p>
            <div>
              <label htmlFor="reset-password-input" className="block text-xs font-bold text-[#3F6B78] mb-1">
                Kata Sandi Baru (minimal 6 karakter)
              </label>
              <input
                id="reset-password-input"
                type="password"
                required
                minLength={6}
                value={resetPassword}
                onChange={(e) => setResetPassword(e.target.value)}
                placeholder="Ketik kata sandi baru..."
                className="w-full min-h-[44px] px-4 rounded-[18px] clay-in text-sm font-semibold text-[#0A3D4D] placeholder-[#3F6B78]"
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="surface" onClick={() => setResetTarget(null)}>
                Batal
              </Button>
              <Button type="submit" variant="yellow" loading={resetting}>
                Simpan Kata Sandi
              </Button>
            </div>
          </form>
        )}
      </Modal>

      {/* Modal Impor CSV Siswa */}
      <Modal
        open={csvModalOpen}
        onClose={() => setCsvModalOpen(false)}
        title="Impor CSV Data Siswa"
        maxWidthClass="max-w-4xl"
      >
        <div className="flex flex-col gap-4">
          <div className="rounded-[20px] bg-[#E8F8FB] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-xs font-semibold text-[#0A3D4D]">
              <p className="font-extrabold">Format kolom wajib: nama, nis, kelas, wali_username</p>
              <p className="text-[#3F6B78] mt-0.5">
                Nama kelas dan wali_username harus sesuai dengan data kelas & wali yang sudah terdaftar.
              </p>
            </div>
            <Button
              variant="surface"
              size="sm"
              onClick={downloadSampleCsv}
              leftIcon={<Download className="w-4 h-4" aria-hidden="true" />}
            >
              Unduh Template CSV
            </Button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <span className="block text-xs font-bold text-[#3F6B78] mb-1">
                Pilih Berkas CSV (.csv)
              </span>
              <label
                htmlFor="csv-file-input"
                className="min-h-[44px] px-4 py-2 rounded-[18px] clay-cyan text-[#06323F] text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
              >
                <Upload className="w-4 h-4" aria-hidden="true" />
                <span>Unggah File CSV</span>
                <input
                  id="csv-file-input"
                  type="file"
                  accept=".csv,text/csv"
                  onChange={(e) => void handleCsvFileChange(e)}
                  className="sr-only"
                />
              </label>
            </div>

            <div>
              <label htmlFor="csv-default-password" className="block text-xs font-bold text-[#3F6B78] mb-1">
                Kata Sandi Bawaan Siswa Baru
              </label>
              <input
                id="csv-default-password"
                type="text"
                value={csvDefaultPassword}
                onChange={(e) => setCsvDefaultPassword(e.target.value)}
                className="w-full min-h-[44px] px-4 rounded-[18px] clay-in text-sm font-bold text-[#0A3D4D]"
              />
            </div>
          </div>

          <div>
            <label htmlFor="csv-textarea" className="block text-xs font-bold text-[#3F6B78] mb-1">
              Atau Tempel Isi CSV Langsung
            </label>
            <textarea
              id="csv-textarea"
              rows={4}
              value={csvText}
              onChange={(e) => parseAndValidateCsv(e.target.value)}
              placeholder={'nama,nis,kelas,wali_username\nBudi Santoso,2026101,XI IPA 1,ust.ridwan'}
              className="w-full rounded-[18px] clay-in p-3 text-xs font-mono text-[#0A3D4D] placeholder-[#3F6B78]"
            />
          </div>

          {csvHeaderError && (
            <div className="rounded-[18px] bg-[#FDE8EA] px-4 py-3 text-xs font-bold text-[#9F1D2E]">
              {csvHeaderError}
            </div>
          )}

          {csvPreview.length > 0 && (
            <div className="flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2 flex-wrap">
                  <Chip tone="success">{validCsvRows.length} baris valid</Chip>
                  {errorCsvRows.length > 0 && (
                    <Chip tone="danger">{errorCsvRows.length} baris error</Chip>
                  )}
                </div>
                {errorCsvRows.length > 0 && (
                  <Button
                    variant="danger"
                    size="sm"
                    onClick={() => downloadErrorReportCsv(csvPreview)}
                    leftIcon={<Download className="w-3.5 h-3.5" aria-hidden="true" />}
                  >
                    Unduh Laporan Error
                  </Button>
                )}
              </div>

              <div className="w-full max-h-64 overflow-auto rounded-[20px] bg-[#E8F8FB] p-1">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#0A3D4D]/10 font-extrabold text-[#3F6B78]">
                      <th className="py-2 px-2.5">Baris</th>
                      <th className="py-2 px-2.5">Nama</th>
                      <th className="py-2 px-2.5">NIS</th>
                      <th className="py-2 px-2.5">Kelas</th>
                      <th className="py-2 px-2.5">Wali</th>
                      <th className="py-2 px-2.5">Status / Error</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#0A3D4D]/8">
                    {csvPreview.map((row) => (
                      <tr key={row.rowNumber}>
                        <td className="py-2 px-2.5 tabular-nums font-bold">{row.rowNumber}</td>
                        <td className="py-2 px-2.5 font-bold text-[#0A3D4D]">{row.nama || '-'}</td>
                        <td className="py-2 px-2.5 tabular-nums">{row.nis || '-'}</td>
                        <td className="py-2 px-2.5">{row.kelas || '-'}</td>
                        <td className="py-2 px-2.5">{row.wali_username || '-'}</td>
                        <td className="py-2 px-2.5">
                          {row.errors.length === 0 ? (
                            <Chip tone="success">Siap diimpor</Chip>
                          ) : (
                            <span className="font-bold text-[#9F1D2E]">
                              {row.errors.join(' · ')}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {importResult && (
            <div className="rounded-[20px] bg-[#D9F7EE] p-3.5 text-xs font-bold text-[#0B5D47] flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                Hasil eksekusi: {importResult.successCount} akun siswa berhasil dibuat,{' '}
                {importResult.failedCount} gagal.
              </span>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-1">
            <Button variant="surface" onClick={() => setCsvModalOpen(false)}>
              Tutup
            </Button>
            <Button
              variant="yellow"
              loading={importingCsv}
              disabled={validCsvRows.length === 0}
              onClick={() => void handleImportValidCsv()}
            >
              Impor {validCsvRows.length} Siswa Valid
            </Button>
          </div>
        </div>
      </Modal>
    </AppShell>
  );
}
