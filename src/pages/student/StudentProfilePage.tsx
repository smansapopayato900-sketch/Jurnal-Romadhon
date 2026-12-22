import { useEffect, useState, type FormEvent } from 'react';
import {
  Bell,
  BellOff,
  BellRing,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Info,
  LogOut,
  Mic,
  Save,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { AppShell } from '../../components/layout/AppShell';
import { TopBar } from '../../components/layout/TopBar';
import { Avatar } from '../../components/ui/Avatar';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Chip } from '../../components/ui/Chip';
import { Input } from '../../components/ui/Input';
import { PWAInstallButton } from '../../components/ui/PWAControls';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import {
  DEFAULT_STUDENT_REMINDER_SETTINGS,
  getNotificationSupport,
  getWebPushStubState,
  loadReminderSettings,
  requestNotificationPermission,
  saveReminderSettings,
  sendBrowserNotification,
  StudentReminderSettings,
  toggleWebPushStub,
  WebPushSubscriptionState,
} from '../../lib/notifications';

export function StudentProfilePage() {
  const { user, logout } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [settings, setSettings] = useState<StudentReminderSettings>(
    DEFAULT_STUDENT_REMINDER_SETTINGS
  );
  const [notifPermission, setNotifPermission] = useState<NotificationPermission | 'unsupported'>(
    () => getNotificationSupport().permission
  );
  const [pushState, setPushState] = useState<WebPushSubscriptionState | null>(null);
  const [testingNotif, setTestingNotif] = useState(false);

  useEffect(() => {
    if (!user) return;
    const loaded = loadReminderSettings(user.id);
    setSettings(loaded);
    setNotifPermission(getNotificationSupport().permission);
    void getWebPushStubState(loaded).then(setPushState);
  }, [user?.id]);

  if (!user) return null;

  const persistSettings = (next: StudentReminderSettings, showSavedToast = true) => {
    const normalized: StudentReminderSettings = {
      ...next,
      prayerMinutesBefore: Math.min(45, Math.max(5, Number(next.prayerMinutesBefore) || 10)),
    };
    setSettings(normalized);
    saveReminderSettings(user.id, normalized);
    void getWebPushStubState(normalized).then(setPushState);
    if (showSavedToast) {
      showToast({
        variant: 'success',
        title: 'Pengaturan pengingat disimpan',
        description: normalized.enabled
          ? 'Pengingat aktif selama aplikasi terbuka.'
          : 'Pengingat lokal dijeda.',
      });
    }
  };

  const handleRequestPermission = async () => {
    const support = getNotificationSupport();
    if (!support.supported) {
      setNotifPermission('unsupported');
      showToast({
        variant: 'error',
        title: 'Perangkat belum mendukung notifikasi browser',
        description: 'Di iPhone/iPad, pasang aplikasi ke Layar Utama terlebih dahulu (iOS 16.4+).',
      });
      return;
    }

    const perm = await requestNotificationPermission();
    setNotifPermission(perm);

    if (perm === 'granted') {
      const next: StudentReminderSettings = { ...settings, enabled: true };
      persistSettings(next, false);
      await sendBrowserNotification(
        'Pengingat Jurnal Ramadhan Aktif',
        `Anda akan diingatkan ${next.prayerMinutesBefore} menit sebelum adzan, jadwal tilawah (${next.tilawahTime}), hafalan (${next.memorizationTime}), dan kelengkapan laporan (${next.missingReportTime}).`,
        'jr-test-enable'
      );
      showToast({
        variant: 'success',
        title: 'Izin notifikasi aktif',
        description: 'Pengingat ibadah lokal siap berjalan saat aplikasi terbuka.',
      });
    } else if (perm === 'denied') {
      showToast({
        variant: 'info',
        title: 'Izin notifikasi ditolak browser',
        description: 'Anda tetap bisa mengaktifkannya kapan saja lewat ikon gembok di bilah alamat.',
      });
    } else {
      showToast({
        variant: 'info',
        title: 'Izin notifikasi ditunda',
        description: 'Tekan Izinkan Notifikasi kapan pun Anda siap menerima pengingat.',
      });
    }
  };

  const handleTestNotification = async () => {
    setTestingNotif(true);
    try {
      const ok = await sendBrowserNotification(
        'Uji Pengingat Jurnal Ramadhan',
        `Notifikasi uji berhasil. Pengingat sholat disetel ${settings.prayerMinutesBefore} menit sebelum adzan.`,
        'jr-test-manual'
      );
      if (ok) {
        showToast({ variant: 'success', title: 'Notifikasi uji dikirim' });
      } else {
        showToast({
          variant: 'error',
          title: 'Izin notifikasi belum aktif',
          description: 'Berikan izin notifikasi terlebih dahulu.',
        });
      }
    } finally {
      setTestingNotif(false);
    }
  };

  const handleSaveForm = (e: FormEvent) => {
    e.preventDefault();
    persistSettings(settings, true);
  };

  const handleToggleWebPush = async () => {
    try {
      const nextEnable = !settings.webPushOptIn;
      const nextState = await toggleWebPushStub(user.id, nextEnable);
      setSettings(loadReminderSettings(user.id));
      setNotifPermission(nextState.permission);
      setPushState(nextState);
      showToast({
        variant: 'info',
        title: nextEnable ? 'Preferensi Web Push dicatat' : 'Preferensi Web Push dinonaktifkan',
        description: nextState.note,
      });
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Gagal memperbarui Web Push',
        description: err instanceof Error ? err.message : 'Periksa izin notifikasi.',
      });
    }
  };

  return (
    <AppShell>
      <div className="flex flex-col gap-5 max-w-3xl">
        <TopBar
          greeting="Profil & Pengingat Ibadah"
          subtitle="Informasi akun siswa, izin notifikasi, dan jadwal pengingat lokal"
          onLogout={() => void logout().then(() => navigate('/masuk'))}
        />

        {/* Kartu Profil */}
        <Card tone="surface" className="flex items-center justify-between gap-4 flex-wrap">
          <div className="flex items-center gap-4">
            <Avatar name={user.full_name} tone="cyan" size="lg" />
            <div>
              <h2 className="font-display text-xl font-bold text-[#0A3D4D]">{user.full_name}</h2>
              <p className="text-xs font-bold text-[#3F6B78] mt-0.5">
                NIS: {user.nis ?? '-'} · Kelas: {user.class_name ?? '-'}
              </p>
              <span className="inline-flex items-center gap-1 text-xs font-bold text-[#0B5D47] mt-1">
                <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                Akun Siswa Aktif
              </span>
            </div>
          </div>
          <PWAInstallButton />
        </Card>

        {/* Penjelasan Izin Notifikasi yang Ramah */}
        <Card
          tone={notifPermission === 'granted' ? 'surface' : 'softYellow'}
          className="flex flex-col gap-3"
        >
          <div className="flex items-start justify-between gap-3 flex-wrap">
            <div className="flex items-start gap-3 max-w-xl">
              {notifPermission === 'granted' ? (
                <BellRing className="w-5 h-5 text-[#0B6B7D] shrink-0 mt-0.5" aria-hidden="true" />
              ) : notifPermission === 'denied' ? (
                <BellOff className="w-5 h-5 text-[#9F1D2E] shrink-0 mt-0.5" aria-hidden="true" />
              ) : (
                <Bell className="w-5 h-5 text-[#06323F] shrink-0 mt-0.5" aria-hidden="true" />
              )}
              <div>
                <h2 className="font-display text-lg font-bold text-[#0A3D4D]">
                  {notifPermission === 'granted'
                    ? 'Izin Notifikasi Browser Sudah Aktif'
                    : notifPermission === 'denied'
                      ? 'Izin Notifikasi Sedang Diblokir Browser'
                      : notifPermission === 'unsupported'
                        ? 'Notifikasi Belum Tersedia di Peramban Ini'
                        : 'Aktifkan Pengingat Ibadah yang Lembut & Tepat Waktu'}
                </h2>
                <p className="text-xs font-semibold text-[#0A3D4D] mt-1 leading-relaxed">
                  {notifPermission === 'granted'
                    ? 'Jurnal Ramadhan hanya mengirim pengingat ibadah sesuai jadwal yang Anda pilih saat aplikasi sedang dibuka. Tidak ada iklan atau pesan mengganggu.'
                    : notifPermission === 'denied'
                      ? 'Tidak masalah! Anda masih bisa memakai seluruh fitur Jurnal Ramadhan. Jika ingin mengaktifkannya kembali, ketuk ikon pengaturan situs (gembok) di sebelah alamat web browser lalu ubah Notifikasi menjadi Izinkan.'
                      : notifPermission === 'unsupported'
                        ? 'Browser ini belum mendukung Notification API. Jika memakai iPhone/iPad, pasang Jurnal Ramadhan ke Layar Utama lewat menu Bagikan Safari lalu buka dari ikon Layar Utama.'
                        : 'Kami hanya memakai izin notifikasi untuk mengingatkan waktu sholat sebelum adzan, jadwal tilawah, setoran hafalan, serta laporan harian yang belum lengkap saat aplikasi terbuka.'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              {notifPermission === 'granted' ? (
                <Button
                  variant="cyan"
                  size="sm"
                  loading={testingNotif}
                  onClick={() => void handleTestNotification()}
                  leftIcon={<BellRing className="w-4 h-4" aria-hidden="true" />}
                >
                  Kirim Uji Notifikasi
                </Button>
              ) : notifPermission === 'default' ? (
                <Button
                  variant="yellow"
                  size="sm"
                  onClick={() => void handleRequestPermission()}
                  leftIcon={<Bell className="w-4 h-4" aria-hidden="true" />}
                >
                  Izinkan Notifikasi
                </Button>
              ) : null}
            </div>
          </div>
        </Card>

        {/* Form Pengaturan 4 Jenis Pengingat */}
        <Card tone="surface" className="flex flex-col gap-4">
          <form onSubmit={handleSaveForm} className="flex flex-col gap-4">
            <div className="flex items-center justify-between gap-3 flex-wrap border-b border-[#0A3D4D]/10 pb-3">
              <div className="flex items-center gap-2">
                <Clock className="w-5 h-5 text-[#0B6B7D]" aria-hidden="true" />
                <div>
                  <h2 className="font-display text-lg font-bold text-[#0A3D4D]">
                    Jadwal Pengingat Lokal Siswa
                  </h2>
                  <p className="text-xs font-semibold text-[#3F6B78]">
                    Berjalan otomatis saat aplikasi Jurnal Ramadhan terbuka
                  </p>
                </div>
              </div>

              <label className="min-h-[44px] inline-flex items-center gap-2.5 cursor-pointer select-none rounded-[18px] bg-[#E8F8FB] px-3.5 py-2">
                <input
                  type="checkbox"
                  checked={settings.enabled}
                  onChange={(e) => {
                    const nextEnabled = e.target.checked;
                    if (nextEnabled && notifPermission === 'default') {
                      void handleRequestPermission();
                    } else {
                      persistSettings({ ...settings, enabled: nextEnabled }, false);
                    }
                  }}
                  className="w-5 h-5 accent-[#0B6B7D] cursor-pointer"
                />
                <span className="text-xs font-extrabold text-[#0A3D4D]">
                  {settings.enabled ? 'Pengingat Aktif' : 'Nonaktif'}
                </span>
              </label>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {/* 1. Sholat X menit sebelum adzan */}
              <div className="rounded-[22px] bg-[#E8F8FB] p-4 flex flex-col gap-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Bell className="w-4 h-4 text-[#0B6B7D]" aria-hidden="true" />
                    <span className="text-sm font-extrabold text-[#0A3D4D]">
                      Sholat 5 Waktu
                    </span>
                  </div>
                  <label className="min-h-[44px] min-w-[44px] -my-2 -mr-2 inline-flex items-center justify-center cursor-pointer">
                    <input
                      type="checkbox"
                      aria-label="Aktifkan pengingat sholat"
                      checked={settings.prayerEnabled}
                      onChange={(e) =>
                        setSettings({ ...settings, prayerEnabled: e.target.checked })
                      }
                      className="w-5 h-5 accent-[#0B6B7D] cursor-pointer"
                    />
                  </label>
                </div>
                <Input
                  label="Menit sebelum waktu adzan"
                  type="number"
                  min={5}
                  max={45}
                  value={String(settings.prayerMinutesBefore)}
                  disabled={!settings.prayerEnabled}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      prayerMinutesBefore: Number(e.target.value) || 10,
                    })
                  }
                />
                <p className="text-[11px] font-semibold text-[#3F6B78]">
                  Mengikuti jadwal sholat Aladhan harian sekolah Anda.
                </p>
              </div>

              {/* 2. Jam Tilawah */}
              <div className="rounded-[22px] bg-[#E8F8FB] p-4 flex flex-col gap-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <BookOpen className="w-4 h-4 text-[#0B6B7D]" aria-hidden="true" />
                    <span className="text-sm font-extrabold text-[#0A3D4D]">
                      Jam Tilawah Harian
                    </span>
                  </div>
                  <label className="min-h-[44px] min-w-[44px] -my-2 -mr-2 inline-flex items-center justify-center cursor-pointer">
                    <input
                      type="checkbox"
                      aria-label="Aktifkan pengingat tilawah"
                      checked={settings.tilawahEnabled}
                      onChange={(e) =>
                        setSettings({ ...settings, tilawahEnabled: e.target.checked })
                      }
                      className="w-5 h-5 accent-[#0B6B7D] cursor-pointer"
                    />
                  </label>
                </div>
                <Input
                  label="Jam pengingat tilawah"
                  type="time"
                  value={settings.tilawahTime}
                  disabled={!settings.tilawahEnabled}
                  onChange={(e) =>
                    setSettings({ ...settings, tilawahTime: e.target.value })
                  }
                />
                <p className="text-[11px] font-semibold text-[#3F6B78]">
                  Mengingatkan bacaan Al-Qur’an untuk progres khatam 30 juz.
                </p>
              </div>

              {/* 3. Jam Setor Hafalan */}
              <div className="rounded-[22px] bg-[#E8F8FB] p-4 flex flex-col gap-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Mic className="w-4 h-4 text-[#0B6B7D]" aria-hidden="true" />
                    <span className="text-sm font-extrabold text-[#0A3D4D]">
                      Jam Setor Hafalan
                    </span>
                  </div>
                  <label className="min-h-[44px] min-w-[44px] -my-2 -mr-2 inline-flex items-center justify-center cursor-pointer">
                    <input
                      type="checkbox"
                      aria-label="Aktifkan pengingat setor hafalan"
                      checked={settings.memorizationEnabled}
                      onChange={(e) =>
                        setSettings({ ...settings, memorizationEnabled: e.target.checked })
                      }
                      className="w-5 h-5 accent-[#0B6B7D] cursor-pointer"
                    />
                  </label>
                </div>
                <Input
                  label="Jam pengingat setor hafalan"
                  type="time"
                  value={settings.memorizationTime}
                  disabled={!settings.memorizationEnabled}
                  onChange={(e) =>
                    setSettings({ ...settings, memorizationTime: e.target.value })
                  }
                />
                <p className="text-[11px] font-semibold text-[#3F6B78]">
                  Pengingat rutin murajaah dan kirim rekaman suara hafalan.
                </p>
              </div>

              {/* 4. Pengingat Laporan Belum Diisi */}
              <div className="rounded-[22px] bg-[#E8F8FB] p-4 flex flex-col gap-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <ClipboardCheck className="w-4 h-4 text-[#0B6B7D]" aria-hidden="true" />
                    <span className="text-sm font-extrabold text-[#0A3D4D]">
                      Laporan Belum Diisi
                    </span>
                  </div>
                  <label className="min-h-[44px] min-w-[44px] -my-2 -mr-2 inline-flex items-center justify-center cursor-pointer">
                    <input
                      type="checkbox"
                      aria-label="Aktifkan pengingat laporan belum diisi"
                      checked={settings.missingReportEnabled}
                      onChange={(e) =>
                        setSettings({ ...settings, missingReportEnabled: e.target.checked })
                      }
                      className="w-5 h-5 accent-[#0B6B7D] cursor-pointer"
                    />
                  </label>
                </div>
                <Input
                  label="Jam cek kelengkapan harian"
                  type="time"
                  value={settings.missingReportTime}
                  disabled={!settings.missingReportEnabled}
                  onChange={(e) =>
                    setSettings({ ...settings, missingReportTime: e.target.value })
                  }
                />
                <p className="text-[11px] font-semibold text-[#3F6B78]">
                  Hanya berbunyi bila sholat 5 waktu atau puasa hari ini belum lengkap.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 flex-wrap pt-1">
              <span className="text-xs font-semibold text-[#3F6B78] flex items-center gap-1.5">
                {notifPermission === 'granted' && settings.enabled ? (
                  <>
                    <CheckCircle2 className="w-4 h-4 text-[#0B5D47]" aria-hidden="true" />
                    <span>Jadwal pengingat aktif saat aplikasi terbuka</span>
                  </>
                ) : (
                  <>
                    <Info className="w-4 h-4 text-[#3F6B78]" aria-hidden="true" />
                    <span>Simpan pengaturan Anda untuk menerapkannya ke jadwal lokal</span>
                  </>
                )}
              </span>

              <Button
                type="submit"
                variant="yellow"
                leftIcon={<Save className="w-4 h-4" aria-hidden="true" />}
              >
                Simpan Pengaturan Pengingat
              </Button>
            </div>
          </form>
        </Card>

        {/* Antarmuka Web Push (Tanpa Server — TODO) */}
        <Card tone="surface" className="flex flex-col gap-3">
          <div className="flex items-start justify-between gap-3 flex-wrap">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-[16px] bg-[#E8F8FB] flex items-center justify-center shrink-0">
                <Smartphone className="w-5 h-5 text-[#0B6B7D]" aria-hidden="true" />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="font-display text-base font-bold text-[#0A3D4D]">
                    Notifikasi Latar Belakang (Web Push)
                  </h2>
                  <Chip tone={pushState?.subscribed ? 'cyan' : 'neutral'}>
                    {pushState?.subscribed ? 'Terdaftar (Pratinjau)' : 'Tahap Lanjutan (TODO)'}
                  </Chip>
                </div>
                <p className="text-xs font-semibold text-[#3F6B78] mt-1 leading-relaxed">
                  {pushState?.note ??
                    'Struktur antarmuka Web Push siap dihubungkan dengan VAPID server.'}
                </p>
                {pushState?.endpointPreview && (
                  <p className="text-[11px] font-bold text-[#0B6B7D] mt-1">
                    Endpoint stub: {pushState.endpointPreview}
                  </p>
                )}
              </div>
            </div>

            <Button
              variant="surface"
              size="sm"
              disabled={!pushState?.supported}
              onClick={() => void handleToggleWebPush()}
            >
              {settings.webPushOptIn ? 'Nonaktifkan Opt-In' : 'Daftar Web Push'}
            </Button>
          </div>
        </Card>

        <div className="flex justify-end">
          <Button
            variant="danger"
            onClick={() => void logout().then(() => navigate('/masuk', { replace: true }))}
            leftIcon={<LogOut className="w-4 h-4" aria-hidden="true" />}
          >
            Keluar dari Akun
          </Button>
        </div>
      </div>
    </AppShell>
  );
}
