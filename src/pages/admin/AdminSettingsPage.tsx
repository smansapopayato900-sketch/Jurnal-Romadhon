import { FormEvent, useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Camera,
  Eye,
  MapPin,
  Plus,
  Save,
  Trash2,
  Trophy,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { AppShell } from '../../components/layout/AppShell';
import { TopBar } from '../../components/layout/TopBar';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Chip } from '../../components/ui/Chip';
import { Skeleton } from '../../components/ui/Skeleton';
import { useAsync } from '../../hooks/useAsync';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { getTodayReportDate } from '../../lib/dates';
import { ALL_PRAYER_NAMES, previewPhotoScheduleForStudent } from '../../lib/photoPreview';
import { adminService, photoRuleService } from '../../services';
import { PhotoRuleMode, PhotoRuleSetting, PrayerLocationSetting, PrayerName } from '../../types';

const METHOD_OPTIONS = [
  { value: 20, label: '20 - Kemenag RI (Indonesia)' },
  { value: 11, label: '11 - MUIS (Singapura)' },
  { value: 3, label: '3 - Muslim World League' },
  { value: 4, label: '4 - Umm Al-Qura (Makkah)' },
];

const TIMEZONE_OPTIONS = [
  { value: 'Asia/Jakarta', label: 'WIB (Asia/Jakarta)' },
  { value: 'Asia/Makassar', label: 'WITA (Asia/Makassar)' },
  { value: 'Asia/Jayapura', label: 'WIT (Asia/Jayapura)' },
];

const PRAYER_LABEL: Record<PrayerName, string> = {
  subuh: 'Subuh',
  dzuhur: 'Dzuhur',
  ashar: 'Ashar',
  maghrib: 'Maghrib',
  isya: 'Isya',
};

export function AdminSettingsPage() {
  const { logout } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const todayDate = getTodayReportDate();

  const [locationForm, setLocationForm] = useState<PrayerLocationSetting>({
    lat: -5.147665,
    lng: 119.432732,
    method: 20,
    timezone: 'Asia/Makassar',
    city_label: 'Makassar',
  });
  const [dailyTilawahJuz, setDailyTilawahJuz] = useState(1);
  const [hafalanTargetAyat, setHafalanTargetAyat] = useState(30);
  const [photoRule, setPhotoRule] = useState<PhotoRuleSetting>({
    mode: 'random_pairs',
    pairs: [
      ['subuh', 'dzuhur'],
      ['dzuhur', 'ashar'],
      ['ashar', 'maghrib'],
      ['maghrib', 'isya'],
      ['subuh', 'isya'],
    ],
    fixed_prayers: ['maghrib', 'isya'],
  });
  const [leaderboardEnabled, setLeaderboardEnabled] = useState(false);

  const [previewStudentId, setPreviewStudentId] = useState('usr-siswa-1');
  const [savingAll, setSavingAll] = useState<string | null>(null);

  const settingsAsync = useAsync(async () => {
    const [location, target, rule, leaderboard, studentsRes] = await Promise.all([
      adminService.getSetting('prayer_location'),
      adminService.getDefaultTarget(),
      photoRuleService.getPhotoRuleSetting(),
      adminService.getSetting('leaderboard_enabled'),
      adminService.listUsers({ role: 'siswa', page: 1, pageSize: 50 }),
    ]);
    return { location, target, rule, leaderboard, students: studentsRes.items };
  }, []);

  useEffect(() => {
    if (!settingsAsync.data) return;
    setLocationForm(settingsAsync.data.location);
    setDailyTilawahJuz(settingsAsync.data.target.daily_tilawah_juz);
    setHafalanTargetAyat(settingsAsync.data.target.hafalan_target_ayat);
    setPhotoRule(settingsAsync.data.rule);
    setLeaderboardEnabled(settingsAsync.data.leaderboard.enabled);
    if (settingsAsync.data.students[0]) {
      setPreviewStudentId(settingsAsync.data.students[0].id);
    }
  }, [settingsAsync.data]);

  const previewDays = useMemo(
    () => previewPhotoScheduleForStudent(previewStudentId, todayDate, photoRule, 7),
    [previewStudentId, todayDate, photoRule]
  );

  const handleSaveLocation = async (e: FormEvent) => {
    e.preventDefault();
    setSavingAll('location');
    try {
      await adminService.updateSetting('prayer_location', locationForm);
      showToast({ variant: 'success', title: 'Lokasi jadwal sholat disimpan' });
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Gagal menyimpan lokasi',
        description: err instanceof Error ? err.message : 'Silakan coba lagi.',
      });
    } finally {
      setSavingAll(null);
    }
  };

  const handleSaveTarget = async (e: FormEvent) => {
    e.preventDefault();
    setSavingAll('target');
    try {
      await adminService.updateDefaultTarget({
        daily_tilawah_juz: Number(dailyTilawahJuz) || 1,
        hafalan_target_ayat: Math.max(1, Number(hafalanTargetAyat) || 30),
      });
      showToast({ variant: 'success', title: 'Target default tilawah & hafalan diperbarui' });
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Gagal menyimpan target',
        description: err instanceof Error ? err.message : 'Silakan coba lagi.',
      });
    } finally {
      setSavingAll(null);
    }
  };

  const handleSavePhotoRule = async () => {
    if (photoRule.mode === 'random_pairs' && photoRule.pairs.length === 0) {
      showToast({
        variant: 'error',
        title: 'Daftar pasangan kosong',
        description: 'Tambahkan minimal satu pasangan waktu sholat.',
      });
      return;
    }
    if (photoRule.mode === 'fixed' && photoRule.fixed_prayers.length === 0) {
      showToast({
        variant: 'error',
        title: 'Waktu tetap belum dipilih',
        description: 'Pilih minimal satu waktu sholat wajib foto.',
      });
      return;
    }

    setSavingAll('photo');
    try {
      await photoRuleService.updatePhotoRuleSetting(photoRule);
      showToast({ variant: 'success', title: 'Aturan foto wajib berhasil disimpan' });
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Gagal menyimpan aturan foto',
        description: err instanceof Error ? err.message : 'Silakan coba lagi.',
      });
    } finally {
      setSavingAll(null);
    }
  };

  const handleToggleLeaderboard = async (next: boolean) => {
    setLeaderboardEnabled(next);
    setSavingAll('leaderboard');
    try {
      await adminService.updateSetting('leaderboard_enabled', { enabled: next });
      showToast({
        variant: 'success',
        title: next ? 'Papan peringkat diaktifkan' : 'Papan peringkat dinonaktifkan',
      });
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Gagal memperbarui papan peringkat',
        description: err instanceof Error ? err.message : 'Silakan coba lagi.',
      });
    } finally {
      setSavingAll(null);
    }
  };

  const updatePairAt = (idx: number, pos: 0 | 1, value: PrayerName) => {
    setPhotoRule((prev) => {
      const nextPairs = prev.pairs.map((pair, i) => {
        if (i !== idx) return pair;
        const copy: [PrayerName, PrayerName] = [pair[0], pair[1]];
        copy[pos] = value;
        return copy;
      });
      return { ...prev, pairs: nextPairs };
    });
  };

  const addPair = () => {
    setPhotoRule((prev) => ({
      ...prev,
      pairs: [...prev.pairs, ['subuh', 'maghrib']],
    }));
  };

  const removePair = (idx: number) => {
    setPhotoRule((prev) => ({
      ...prev,
      pairs: prev.pairs.filter((_, i) => i !== idx),
    }));
  };

  const toggleFixedPrayer = (p: PrayerName) => {
    setPhotoRule((prev) => {
      const exists = prev.fixed_prayers.includes(p);
      return {
        ...prev,
        fixed_prayers: exists
          ? prev.fixed_prayers.filter((x) => x !== p)
          : [...prev.fixed_prayers, p],
      };
    });
  };

  const students = settingsAsync.data?.students ?? [];
  const selectedStudentName =
    students.find((s) => s.id === previewStudentId)?.full_name ?? 'Siswa Contoh';

  return (
    <AppShell>
      <div className="flex flex-col gap-5">
        <TopBar
          greeting="Pengaturan Aplikasi"
          subtitle="Lokasi jadwal sholat, target default tilawah, aturan foto acak, dan papan peringkat"
          onLogout={() => void logout().then(() => navigate('/masuk'))}
        />

        {settingsAsync.loading && !settingsAsync.data ? (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <Skeleton className="h-64 rounded-[30px]" />
            <Skeleton className="h-64 rounded-[30px]" />
          </div>
        ) : settingsAsync.error ? (
          <Card tone="surface">
            <p className="text-sm font-bold text-[#9F1D2E]">{settingsAsync.error}</p>
            <Button variant="cyan" size="sm" className="mt-3" onClick={() => void settingsAsync.reload()}>
              Muat Ulang
            </Button>
          </Card>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Kolom Kiri: Lokasi Sholat + Target Default + Papan Peringkat */}
            <div className="lg:col-span-5 flex flex-col gap-5">
              {/* Lokasi Jadwal Sholat */}
              <Card tone="surface">
                <form onSubmit={(e) => void handleSaveLocation(e)} className="flex flex-col gap-3.5">
                  <div className="flex items-center gap-2">
                    <MapPin className="w-5 h-5 text-[#0B6B7D]" aria-hidden="true" />
                    <h2 className="font-display text-lg font-bold text-[#0A3D4D]">
                      Lokasi Jadwal Sholat
                    </h2>
                  </div>

                  <div>
                    <label htmlFor="setting-city" className="block text-xs font-bold text-[#3F6B78] mb-1">
                      Kota / Wilayah Sekolah
                    </label>
                    <input
                      id="setting-city"
                      type="text"
                      required
                      value={locationForm.city_label}
                      onChange={(e) =>
                        setLocationForm((p) => ({ ...p, city_label: e.target.value }))
                      }
                      className="w-full min-h-[44px] px-4 rounded-[16px] clay-in text-sm font-bold text-[#0A3D4D]"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="setting-lat" className="block text-xs font-bold text-[#3F6B78] mb-1">
                        Latitude
                      </label>
                      <input
                        id="setting-lat"
                        type="number"
                        step="0.000001"
                        required
                        value={locationForm.lat}
                        onChange={(e) =>
                          setLocationForm((p) => ({ ...p, lat: Number(e.target.value) }))
                        }
                        className="w-full min-h-[44px] px-4 rounded-[16px] clay-in text-sm font-bold text-[#0A3D4D] tabular-nums"
                      />
                    </div>
                    <div>
                      <label htmlFor="setting-lng" className="block text-xs font-bold text-[#3F6B78] mb-1">
                        Longitude
                      </label>
                      <input
                        id="setting-lng"
                        type="number"
                        step="0.000001"
                        required
                        value={locationForm.lng}
                        onChange={(e) =>
                          setLocationForm((p) => ({ ...p, lng: Number(e.target.value) }))
                        }
                        className="w-full min-h-[44px] px-4 rounded-[16px] clay-in text-sm font-bold text-[#0A3D4D] tabular-nums"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="setting-method" className="block text-xs font-bold text-[#3F6B78] mb-1">
                        Metode Hisab
                      </label>
                      <select
                        id="setting-method"
                        value={locationForm.method}
                        onChange={(e) =>
                          setLocationForm((p) => ({ ...p, method: Number(e.target.value) }))
                        }
                        className="w-full min-h-[44px] px-3 rounded-[16px] clay-in text-xs font-bold text-[#0A3D4D]"
                      >
                        {METHOD_OPTIONS.map((m) => (
                          <option key={m.value} value={m.value}>
                            {m.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="setting-tz" className="block text-xs font-bold text-[#3F6B78] mb-1">
                        Zona Waktu
                      </label>
                      <select
                        id="setting-tz"
                        value={locationForm.timezone}
                        onChange={(e) =>
                          setLocationForm((p) => ({ ...p, timezone: e.target.value }))
                        }
                        className="w-full min-h-[44px] px-3 rounded-[16px] clay-in text-xs font-bold text-[#0A3D4D]"
                      >
                        {TIMEZONE_OPTIONS.map((tz) => (
                          <option key={tz.value} value={tz.value}>
                            {tz.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <Button
                    type="submit"
                    variant="cyan"
                    size="sm"
                    loading={savingAll === 'location'}
                    leftIcon={<Save className="w-4 h-4" aria-hidden="true" />}
                  >
                    Simpan Lokasi Sholat
                  </Button>
                </form>
              </Card>

              {/* Target Default Tilawah & Hafalan */}
              <Card tone="surface">
                <form onSubmit={(e) => void handleSaveTarget(e)} className="flex flex-col gap-3.5">
                  <div className="flex items-center gap-2">
                    <BookOpen className="w-5 h-5 text-[#0B6B7D]" aria-hidden="true" />
                    <h2 className="font-display text-lg font-bold text-[#0A3D4D]">
                      Target Default Siswa
                    </h2>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="setting-tilawah" className="block text-xs font-bold text-[#3F6B78] mb-1">
                        Target Tilawah (Juz / Hari)
                      </label>
                      <input
                        id="setting-tilawah"
                        type="number"
                        step="0.5"
                        min="0.5"
                        max="5"
                        required
                        value={dailyTilawahJuz}
                        onChange={(e) => setDailyTilawahJuz(Number(e.target.value))}
                        className="w-full min-h-[44px] px-4 rounded-[16px] clay-in text-sm font-bold text-[#0A3D4D] tabular-nums"
                      />
                    </div>
                    <div>
                      <label htmlFor="setting-hafalan" className="block text-xs font-bold text-[#3F6B78] mb-1">
                        Target Hafalan (Ayat)
                      </label>
                      <input
                        id="setting-hafalan"
                        type="number"
                        min="1"
                        max="500"
                        required
                        value={hafalanTargetAyat}
                        onChange={(e) => setHafalanTargetAyat(Number(e.target.value))}
                        className="w-full min-h-[44px] px-4 rounded-[16px] clay-in text-sm font-bold text-[#0A3D4D] tabular-nums"
                      />
                    </div>
                  </div>

                  <Button
                    type="submit"
                    variant="cyan"
                    size="sm"
                    loading={savingAll === 'target'}
                    leftIcon={<Save className="w-4 h-4" aria-hidden="true" />}
                  >
                    Simpan Target Default
                  </Button>
                </form>
              </Card>

              {/* Toggle Papan Peringkat */}
              <Card tone="surface" className="flex items-center justify-between gap-4">
                <div className="flex items-start gap-3">
                  <div className="w-11 h-11 rounded-[16px] clay-yellow flex items-center justify-center shrink-0">
                    <Trophy className="w-5 h-5 text-[#06323F]" aria-hidden="true" />
                  </div>
                  <div>
                    <h2 className="font-display text-base font-bold text-[#0A3D4D]">
                      Papan Peringkat Kelas
                    </h2>
                    <p className="text-xs font-semibold text-[#3F6B78]">
                      Tampilkan peringkat keaktifan teman sekelas pada halaman Progres siswa.
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  aria-pressed={leaderboardEnabled}
                  aria-label="Aktifkan atau nonaktifkan papan peringkat kelas"
                  disabled={savingAll === 'leaderboard'}
                  onClick={() => void handleToggleLeaderboard(!leaderboardEnabled)}
                  className={`min-h-[44px] px-4 py-2 rounded-[16px] text-xs font-extrabold cursor-pointer transition-all shrink-0 ${
                    leaderboardEnabled
                      ? 'clay-cyan text-[#06323F]'
                      : 'bg-[#E8F8FB] text-[#3F6B78]'
                  }`}
                >
                  {leaderboardEnabled ? 'Aktif' : 'Nonaktif'}
                </button>
              </Card>
            </div>

            {/* Kolom Kanan: Aturan Foto Wajib + Pratinjau 7 Hari */}
            <Card tone="surface" className="lg:col-span-7 flex flex-col gap-4">
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <div className="flex items-center gap-2">
                  <Camera className="w-5 h-5 text-[#0B6B7D]" aria-hidden="true" />
                  <div>
                    <h2 className="font-display text-xl font-bold text-[#0A3D4D]">
                      Aturan Foto Wajib Berjamaah
                    </h2>
                    <p className="text-xs font-semibold text-[#3F6B78]">
                      Menentukan waktu sholat yang fotonya wajib diperiksa wali. Siswa tetap memotret di semua waktu.
                    </p>
                  </div>
                </div>
                <Button
                  variant="yellow"
                  size="sm"
                  loading={savingAll === 'photo'}
                  onClick={() => void handleSavePhotoRule()}
                  leftIcon={<Save className="w-4 h-4" aria-hidden="true" />}
                >
                  Simpan Aturan Foto
                </Button>
              </div>

              {/* Pilihan Mode */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5" role="group" aria-label="Mode aturan foto wajib">
                {(
                  [
                    {
                      mode: 'random_pairs' as PhotoRuleMode,
                      title: 'Pasangan Acak',
                      desc: '2 waktu acak deterministik per siswa/hari',
                    },
                    {
                      mode: 'fixed' as PhotoRuleMode,
                      title: 'Waktu Tetap',
                      desc: 'Waktu sholat pilihan admin setiap hari',
                    },
                    {
                      mode: 'all' as PhotoRuleMode,
                      title: 'Semua 5 Waktu',
                      desc: 'Seluruh sholat wajib foto (kuota lebih besar)',
                    },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.mode}
                    type="button"
                    aria-pressed={photoRule.mode === opt.mode}
                    onClick={() => setPhotoRule((p) => ({ ...p, mode: opt.mode }))}
                    className={`min-h-[68px] rounded-[20px] p-3.5 text-left transition-all cursor-pointer ${
                      photoRule.mode === opt.mode
                        ? 'clay-cyan text-[#06323F]'
                        : 'bg-[#E8F8FB] text-[#0A3D4D]'
                    }`}
                  >
                    <p className="font-display text-sm font-bold">{opt.title}</p>
                    <p className={`text-[11px] font-semibold mt-0.5 ${photoRule.mode === opt.mode ? 'text-[#06323F]' : 'text-[#3F6B78]'}`}>
                      {opt.desc}
                    </p>
                  </button>
                ))}
              </div>

              {/* Konfigurasi Pasangan atau Waktu Tetap */}
              {photoRule.mode === 'random_pairs' && (
                <div className="rounded-[22px] bg-[#E8F8FB] p-4 flex flex-col gap-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-extrabold text-[#0A3D4D]">
                      Daftar Pasangan Waktu ({photoRule.pairs.length})
                    </p>
                    <Button
                      variant="surface"
                      size="sm"
                      onClick={addPair}
                      leftIcon={<Plus className="w-3.5 h-3.5" aria-hidden="true" />}
                    >
                      Tambah Pasangan
                    </Button>
                  </div>

                  <div className="flex flex-col gap-2">
                    {photoRule.pairs.map((pair, idx) => (
                      <div key={idx} className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-bold text-[#3F6B78] w-14 tabular-nums">
                          Opsi {idx + 1}:
                        </span>
                        <select
                          aria-label={`Opsi ${idx + 1} waktu sholat pertama`}
                          value={pair[0]}
                          onChange={(e) => updatePairAt(idx, 0, e.target.value as PrayerName)}
                          className="min-h-[44px] px-3 py-2 rounded-[14px] bg-[#F4FDFE] text-xs font-bold text-[#0A3D4D]"
                        >
                          {ALL_PRAYER_NAMES.map((p) => (
                            <option key={p.key} value={p.key}>
                              {p.label}
                            </option>
                          ))}
                        </select>
                        <span className="text-xs font-bold text-[#3F6B78]">&amp;</span>
                        <select
                          aria-label={`Opsi ${idx + 1} waktu sholat kedua`}
                          value={pair[1]}
                          onChange={(e) => updatePairAt(idx, 1, e.target.value as PrayerName)}
                          className="min-h-[44px] px-3 py-2 rounded-[14px] bg-[#F4FDFE] text-xs font-bold text-[#0A3D4D]"
                        >
                          {ALL_PRAYER_NAMES.map((p) => (
                            <option key={p.key} value={p.key}>
                              {p.label}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => removePair(idx)}
                          aria-label={`Hapus pasangan ${idx + 1}`}
                          className="min-h-[44px] min-w-[44px] rounded-[14px] bg-[#FDE8EA] text-[#9F1D2E] flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {photoRule.mode === 'fixed' && (
                <div className="rounded-[22px] bg-[#E8F8FB] p-4 flex flex-col gap-2.5">
                  <p className="text-xs font-extrabold text-[#0A3D4D]">
                    Pilih Waktu Sholat Tetap Wajib Foto
                  </p>
                  <div className="flex items-center gap-2 flex-wrap" role="group" aria-label="Pilih waktu sholat tetap wajib foto">
                    {ALL_PRAYER_NAMES.map((p) => {
                      const active = photoRule.fixed_prayers.includes(p.key);
                      return (
                        <button
                          key={p.key}
                          type="button"
                          aria-pressed={active}
                          onClick={() => toggleFixedPrayer(p.key)}
                          className={`min-h-[44px] px-4 py-2 rounded-[16px] text-xs font-bold cursor-pointer transition-all ${
                            active
                              ? 'clay-cyan text-[#06323F]'
                              : 'bg-[#F4FDFE] text-[#3F6B78]'
                          }`}
                        >
                          {p.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Pratinjau Contoh Pembagian 7 Hari untuk Satu Siswa */}
              <div className="rounded-[24px] bg-[#FFE9A8] p-4 flex flex-col gap-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Eye className="w-4 h-4 text-[#06323F]" aria-hidden="true" />
                    <h3 className="font-display text-base font-bold text-[#06323F]">
                      Contoh Pembagian 7 Hari ({selectedStudentName})
                    </h3>
                  </div>

                  {students.length > 0 && (
                    <select
                      value={previewStudentId}
                      onChange={(e) => setPreviewStudentId(e.target.value)}
                      aria-label="Pilih siswa contoh pratinjau 7 hari"
                      className="min-h-[44px] px-3 py-2 rounded-[14px] bg-[#F4FDFE] text-xs font-bold text-[#0A3D4D]"
                    >
                      {students.map((stu) => (
                        <option key={stu.id} value={stu.id}>
                          {stu.full_name} ({stu.class_name ?? stu.nis})
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {previewDays.map((day) => (
                    <div
                      key={day.date}
                      className="rounded-[16px] bg-[#F4FDFE] px-3.5 py-2.5 flex items-center justify-between gap-2"
                    >
                      <span className="text-xs font-bold text-[#0A3D4D] truncate">
                        {day.dateLabel}
                      </span>
                      <div className="flex items-center gap-1 flex-wrap justify-end">
                        {day.prayers.map((pr, idx) => (
                          <Chip key={`${pr}-${idx}`} tone="cyan">
                            {PRAYER_LABEL[pr]}
                          </Chip>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </Card>
          </div>
        )}
      </div>
    </AppShell>
  );
}
