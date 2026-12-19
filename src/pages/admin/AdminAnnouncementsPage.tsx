import { FormEvent, useMemo, useState } from 'react';
import { Megaphone, Plus, Trash2 } from 'lucide-react';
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
import { formatTanggalWaktuId } from '../../lib/dates';
import { adminService, announcementService } from '../../services';

export function AdminAnnouncementsPage() {
  const { user, logout } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [targetClassId, setTargetClassId] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const dataAsync = useAsync(async () => {
    const [announcements, classes] = await Promise.all([
      announcementService.listAnnouncements(),
      adminService.listClasses(),
    ]);
    return { announcements, classes };
  }, []);

  const classMap = useMemo(() => {
    const m = new Map<string, string>();
    (dataAsync.data?.classes ?? []).forEach((c) => m.set(c.id, c.name));
    return m;
  }, [dataAsync.data?.classes]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (!title.trim() || !body.trim()) return;

    setSubmitting(true);
    try {
      await announcementService.createAnnouncement({
        title: title.trim(),
        body: body.trim(),
        target_class_id: targetClassId || null,
        created_by: user.id,
      });
      setTitle('');
      setBody('');
      setTargetClassId('');
      showToast({ variant: 'success', title: 'Pengumuman berhasil diterbitkan' });
      await dataAsync.reload();
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Gagal menerbitkan pengumuman',
        description: err instanceof Error ? err.message : 'Silakan coba lagi.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await announcementService.deleteAnnouncement(id);
      showToast({ variant: 'info', title: 'Pengumuman dihapus' });
      await dataAsync.reload();
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Gagal menghapus pengumuman',
        description: err instanceof Error ? err.message : 'Silakan coba lagi.',
      });
    }
  };

  return (
    <AppShell>
      <div className="flex flex-col gap-5">
        <TopBar
          greeting="Pengumuman Sekolah & Kelas"
          subtitle="Siarkan informasi Ramadhan untuk seluruh sekolah atau kelas tertentu"
          onLogout={() => void logout().then(() => navigate('/masuk'))}
        />

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <Card tone="surface" className="lg:col-span-5">
            <form onSubmit={(e) => void handleCreate(e)} className="flex flex-col gap-3.5">
              <div className="flex items-center gap-2">
                <Megaphone className="w-5 h-5 text-[#0B6B7D]" aria-hidden="true" />
                <h2 className="font-display text-lg font-bold text-[#0A3D4D]">
                  Buat Pengumuman Baru
                </h2>
              </div>

              <div>
                <label htmlFor="ann-title" className="block text-xs font-bold text-[#3F6B78] mb-1">
                  Judul Pengumuman
                </label>
                <input
                  id="ann-title"
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Contoh: Jadwal Pesantren Kilat Pekan ke-3"
                  className="w-full min-h-[44px] px-4 rounded-[18px] clay-in text-sm font-bold text-[#0A3D4D] placeholder-[#3F6B78]"
                />
              </div>

              <div>
                <label htmlFor="ann-target" className="block text-xs font-bold text-[#3F6B78] mb-1">
                  Sasaran Penerima
                </label>
                <select
                  id="ann-target"
                  value={targetClassId}
                  onChange={(e) => setTargetClassId(e.target.value)}
                  className="w-full min-h-[44px] px-4 rounded-[18px] clay-in text-sm font-bold text-[#0A3D4D]"
                >
                  <option value="">Semua Sekolah (Seluruh Kelas)</option>
                  {(dataAsync.data?.classes ?? []).map((cls) => (
                    <option key={cls.id} value={cls.id}>
                      Khusus Kelas {cls.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="ann-body" className="block text-xs font-bold text-[#3F6B78] mb-1">
                  Isi Pengumuman
                </label>
                <textarea
                  id="ann-body"
                  rows={4}
                  required
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  placeholder="Tuliskan pesan atau instruksi untuk siswa dan wali..."
                  className="w-full rounded-[18px] clay-in p-3.5 text-sm font-semibold text-[#0A3D4D] placeholder-[#3F6B78]"
                />
              </div>

              <Button
                type="submit"
                variant="yellow"
                loading={submitting}
                leftIcon={<Plus className="w-4 h-4" aria-hidden="true" />}
              >
                Terbitkan Pengumuman
              </Button>
            </form>
          </Card>

          <Card tone="surface" className="lg:col-span-7 flex flex-col gap-4">
            <h2 className="font-display text-xl font-bold text-[#0A3D4D]">
              Daftar Pengumuman ({dataAsync.data?.announcements.length ?? 0})
            </h2>

            {dataAsync.loading && !dataAsync.data ? (
              <div className="flex flex-col gap-3">
                <Skeleton className="h-24 rounded-[22px]" />
                <Skeleton className="h-24 rounded-[22px]" />
              </div>
            ) : dataAsync.error ? (
              <div className="p-4 rounded-[22px] bg-[#FDE8EA] text-[#9F1D2E]">
                <p className="text-sm font-bold">{dataAsync.error}</p>
                <Button variant="cyan" size="sm" className="mt-3" onClick={() => void dataAsync.reload()}>
                  Muat Ulang
                </Button>
              </div>
            ) : (dataAsync.data?.announcements.length ?? 0) === 0 ? (
              <EmptyState
                icon={<Megaphone className="w-6 h-6" />}
                title="Belum ada pengumuman"
                description="Pengumuman yang diterbitkan akan langsung muncul di beranda siswa."
              />
            ) : (
              <div className="flex flex-col gap-3">
                {dataAsync.data?.announcements.map((ann) => (
                  <div
                    key={ann.id}
                    className="rounded-[24px] bg-[#E8F8FB] p-4 flex flex-col gap-2"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="font-display text-base font-bold text-[#0A3D4D]">
                            {ann.title}
                          </h3>
                          <Chip tone={ann.target_class_id ? 'cyan' : 'yellow'}>
                            {ann.target_class_id
                              ? classMap.get(ann.target_class_id) ?? 'Kelas tertentu'
                              : 'Semua Sekolah'}
                          </Chip>
                        </div>
                        <p className="text-[11px] font-bold text-[#3F6B78] mt-0.5 tabular-nums">
                          {formatTanggalWaktuId(ann.created_at)}
                        </p>
                      </div>

                      {user?.role === 'admin' && (
                        <Button
                          variant="danger"
                          size="sm"
                          aria-label={`Hapus pengumuman ${ann.title}`}
                          onClick={() => void handleDelete(ann.id)}
                          leftIcon={<Trash2 className="w-3.5 h-3.5" aria-hidden="true" />}
                        >
                          Hapus
                        </Button>
                      )}
                    </div>
                    <p className="text-sm font-semibold text-[#0A3D4D] leading-relaxed whitespace-pre-line">
                      {ann.body}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>
    </AppShell>
  );
}
