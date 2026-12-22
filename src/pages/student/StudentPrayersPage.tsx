import React, { useEffect, useState } from 'react';
import { Camera, CheckCircle2, Send } from 'lucide-react';
import { CameraCapture } from '../../components/feature/CameraCapture';
import { PrayerCard } from '../../components/feature/PrayerCard';
import { SignaturePad } from '../../components/feature/SignaturePad';
import { AppShell } from '../../components/layout/AppShell';
import { TopBar } from '../../components/layout/TopBar';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Chip } from '../../components/ui/Chip';
import { Input } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { Skeleton } from '../../components/ui/Skeleton';
import { useAsync } from '../../hooks/useAsync';
import { useAuth } from '../../hooks/useAuth';
import { usePrayerSchedule } from '../../hooks/usePrayerSchedule';
import { useToast } from '../../hooks/useToast';
import { formatTanggalId, getCurrentTimeInTimezone, getTodayReportDate } from '../../lib/dates';
import { CompressedImageResult } from '../../lib/image';
import { fastingService, prayerReportService } from '../../services';
import {
  AbsenceReason,
  FastingStatus,
  PrayerName,
  PrayerStatus,
  SunnahType,
} from '../../types';

const PRAYERS: Array<{ id: PrayerName; label: string }> = [
  { id: 'subuh', label: 'Subuh' },
  { id: 'dzuhur', label: 'Dzuhur' },
  { id: 'ashar', label: 'Ashar' },
  { id: 'maghrib', label: 'Maghrib' },
  { id: 'isya', label: 'Isya' },
];

const SUNNAH_LIST: Array<{ id: SunnahType; label: string }> = [
  { id: 'tarawih', label: 'Tarawih' },
  { id: 'witir', label: 'Witir' },
  { id: 'dhuha', label: 'Dhuha' },
  { id: 'tahajud', label: 'Tahajud' },
  { id: 'rawatib', label: 'Rawatib' },
];

const STATUS_OPTIONS: Array<{ id: PrayerStatus; label: string; desc: string }> = [
  { id: 'jamaah_masjid', label: 'Berjamaah di Masjid', desc: 'Sholat berjamaah di masjid/mushalla' },
  { id: 'jamaah_rumah', label: 'Berjamaah di Rumah', desc: 'Sholat berjamaah bersama keluarga' },
  { id: 'munfarid', label: 'Sendirian (Munfarid)', desc: 'Melaksanakan sholat sendiri' },
  { id: 'tidak', label: 'Tidak Sholat', desc: 'Ada uzur syar’i atau alasan tertentu' },
];

const ABSENCE_REASONS: Array<{ id: AbsenceReason; label: string }> = [
  { id: 'haid', label: 'Haid' },
  { id: 'sakit', label: 'Sakit' },
  { id: 'safar', label: 'Safar (Perjalanan)' },
  { id: 'lainnya', label: 'Lainnya' },
];

export function StudentPrayersPage() {
  const { user, logout } = useAuth();
  const { showToast } = useToast();
  const todayDate = getTodayReportDate();
  const { schedule, nextPrayer } = usePrayerSchedule(todayDate);

  const [activePrayer, setActivePrayer] = useState<PrayerName | null>(null);
  const [status, setStatus] = useState<PrayerStatus>('jamaah_masjid');
  const [absenceReason, setAbsenceReason] = useState<AbsenceReason>('sakit');
  const [imamName, setImamName] = useState('');
  const [capturedPhoto, setCapturedPhoto] = useState<CompressedImageResult | null>(null);
  const [signatureData, setSignatureData] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [fastingReasonDraft, setFastingReasonDraft] = useState<string | null>(null);
  const [savingFasting, setSavingFasting] = useState(false);

  const pageAsync = useAsync(async () => {
    if (!user) throw new Error('Pengguna tidak ditemukan');
    const [season, reports, recentImams, sunnahList, fastingList] =
      await Promise.all([
        prayerReportService.getActiveSeason(),
        prayerReportService.getStudentReportsForDate(user.id, todayDate),
        prayerReportService.getRecentImamNames(user.id),
        prayerReportService.getSunnahForDate(user.id, todayDate),
        fastingService.getStudentFastingRange(user.id, todayDate, todayDate),
      ]);
    return {
      season,
      reports,
      recentImams,
      sunnahList,
      fastingToday: fastingList[0] ?? null,
    };
  }, [user?.id, todayDate]);

  const data = pageAsync.data;

  useEffect(() => {
    const onSynced = () => void pageAsync.reload();
    window.addEventListener('jr-offline-synced', onSynced);
    return () => window.removeEventListener('jr-offline-synced', onSynced);
  }, [pageAsync.reload]);

  // Sholat hanya bisa dilaporkan sejak waktunya masuk sampai 60 menit sesudahnya.
  // Server (migrasi 004) tetap menjadi penentu, ini hanya agar siswa cepat tahu.
  const getWindowError = (prayer: PrayerName, prayed: boolean): string | null => {
    if (!schedule) return 'Jadwal sholat sedang dimuat, coba sebentar lagi.';
    if (schedule.source === 'fallback') return null;
    const [h, m] = schedule[prayer].split(':').map(Number);
    const now = getCurrentTimeInTimezone();
    const late = now.hours * 60 + now.minutes - (h * 60 + m);
    const label = PRAYERS.find((p) => p.id === prayer)?.label ?? prayer;
    if (late < 0) return `Belum masuk waktu ${label} (${schedule[prayer]}).`;
    if (prayed && late > 60) {
      return `Batas lapor ${label} sudah lewat (maksimal 60 menit setelah ${schedule[prayer]}).`;
    }
    return null;
  };

  const openPrayerModal = (prayer: PrayerName) => {
    const existing = data?.reports.find((r) => r.prayer === prayer);
    const notStarted = getWindowError(prayer, false);
    const closed = getWindowError(prayer, true);
    // Lewat batas: laporan yang sudah ada dikunci, yang belum ada hanya bisa "Tidak Sholat"
    if (notStarted || (closed && existing)) {
      showToast({ variant: 'info', title: 'Tidak bisa melapor', description: notStarted ?? closed ?? '' });
      return;
    }
    if (closed) {
      showToast({
        variant: 'info',
        title: 'Waktu lapor sudah lewat',
        description: `${closed} Hanya "Tidak Sholat" (haid, sakit, safar, lainnya) yang bisa diisi.`,
      });
    }
    setActivePrayer(prayer);
    setStatus(closed ? 'tidak' : (existing?.status ?? 'jamaah_masjid'));
    setAbsenceReason(existing?.absence_reason ?? 'sakit');
    setImamName(existing?.imam_name ?? '');
    setCapturedPhoto(null);
    setSignatureData(existing?.signature_data ?? null);
    setFormError(null);
  };

  const activeExisting = activePrayer
    ? data?.reports.find((r) => r.prayer === activePrayer)
    : undefined;

  // Foto kamera diminta di semua waktu sholat; waktu yang diperiksa wali dipilih server secara rahasia.
  const needsPhoto = status === 'jamaah_masjid';

  const handleSubmitPrayer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !data || !activePrayer) return;
    setFormError(null);

    const windowError = getWindowError(activePrayer, status !== 'tidak');
    if (windowError) {
      setFormError(windowError);
      return;
    }

    if (needsPhoto) {
      const hasAnyPhoto = Boolean(capturedPhoto || activeExisting?.photo_path);
      if (!hasAnyPhoto) {
        setFormError('Foto bersama imam wajib diambil langsung dari kamera.');
        return;
      }
    }

    setSubmitting(true);
    try {
      const res = await prayerReportService.submitPrayerReport({
        student_id: user.id,
        season_id: data.season.id,
        report_date: todayDate,
        prayer: activePrayer,
        status,
        absence_reason: status === 'tidak' ? absenceReason : null,
        imam_name: status === 'tidak' ? null : imamName.trim() || null,
        photo_blob: capturedPhoto?.blob ?? null,
        photo_path: activeExisting?.photo_path ?? null,
        signature_data: status === 'tidak' ? null : signatureData,
        photo_required: false,
        captured_at: capturedPhoto?.capturedAt ?? new Date().toISOString(),
      });

      showToast({
        variant: 'success',
        title: res.queuedOffline
          ? 'Disimpan sementara (Luring)'
          : `Laporan ${PRAYERS.find((p) => p.id === activePrayer)?.label ?? ''} terkirim`,
        description: res.queuedOffline
          ? 'Laporan akan dikirim otomatis saat koneksi kembali.'
          : 'Menunggu pemeriksaan wali kelas.',
      });
      setActivePrayer(null);
      await pageAsync.reload();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal mengirim laporan sholat.';
      setFormError(msg);
      showToast({ variant: 'error', title: 'Gagal mengirim', description: msg });
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleSunnah = async (type: SunnahType, currentDone: boolean) => {
    if (!user) return;
    try {
      await prayerReportService.toggleSunnah(user.id, todayDate, type, !currentDone);
      await pageAsync.reload();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal menyimpan amalan sunnah.';
      showToast({ variant: 'error', title: 'Gagal menyimpan', description: msg });
    }
  };

  const currentFastingReason = fastingReasonDraft ?? data?.fastingToday?.reason ?? '';

  const handleFastingChange = async (nextStatus: FastingStatus, explicitReason?: string) => {
    if (!user) return;
    setSavingFasting(true);
    try {
      const reasonValue =
        nextStatus === 'uzur'
          ? (explicitReason ?? currentFastingReason).trim() || 'Uzur syar’i'
          : null;
      await fastingService.upsertFasting({
        student_id: user.id,
        report_date: todayDate,
        status: nextStatus,
        reason: reasonValue,
      });
      setFastingReasonDraft(null);
      showToast({ variant: 'success', title: 'Status puasa hari ini disimpan' });
      await pageAsync.reload();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal menyimpan status puasa.';
      showToast({ variant: 'error', title: 'Gagal menyimpan', description: msg });
    } finally {
      setSavingFasting(false);
    }
  };

  return (
    <AppShell>
      <div className="flex flex-col gap-5">
        <TopBar
          greeting="Lapor Ibadah Harian"
          subtitle={formatTanggalId(todayDate)}
          onLogout={() => void logout()}
        />

        {pageAsync.loading && !data ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Skeleton className="h-24 md:col-span-2 rounded-[28px]" />
            <Skeleton className="h-40 rounded-[28px]" />
            <Skeleton className="h-40 rounded-[28px]" />
          </div>
        ) : pageAsync.error ? (
          <Card tone="surface" className="flex flex-col items-start gap-3">
            <p className="text-sm font-bold text-[#9F1D2E]">{pageAsync.error}</p>
            <Button variant="cyan" size="sm" onClick={() => void pageAsync.reload()}>
              Muat Ulang
            </Button>
          </Card>
        ) : data ? (
          <>
            {/* Pengingat foto kamera untuk semua waktu sholat */}
            <Card tone="cyan" padding="md" className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="w-11 h-11 rounded-[16px] clay-yellow flex items-center justify-center shrink-0">
                  <Camera className="w-5 h-5 text-[#06323F]" aria-hidden="true" />
                </div>
                <div>
                  <p className="font-display text-base sm:text-lg font-bold text-[#06323F]">
                    Berjamaah di masjid? Siapkan foto kamera bersama imam
                  </p>
                  <p className="text-xs font-semibold text-[#06323F] mt-0.5">
                    Setiap laporan Berjamaah di Masjid wajib disertai foto langsung dari kamera.
                  </p>
                </div>
              </div>
              <Chip tone="yellow">
                {data.reports.filter((r) => r.status !== 'tidak').length} dari 5 sholat
              </Chip>
            </Card>

            {/* Daftar 5 Waktu Sholat */}
            <section aria-label="Daftar sholat wajib 5 waktu" className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {PRAYERS.map((p) => {
                const existing = data.reports.find((r) => r.prayer === p.id);
                const time = schedule ? schedule[p.id] : '--:--';
                return (
                  <PrayerCard
                    key={p.id}
                    prayer={p.id}
                    scheduledTime={time}
                    report={existing}
                    isNext={nextPrayer?.prayer === p.id}
                    onAction={openPrayerModal}
                  />
                );
              })}
            </section>

            {/* Sunnah & Puasa Hari Ini */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <Card tone="surface" className="flex flex-col gap-3">
                <h2 className="font-display text-lg font-bold text-[#0A3D4D]">
                  Amalan Sunnah Hari Ini
                </h2>
                <div className="flex flex-wrap gap-2" role="group" aria-label="Amalan sunnah hari ini">
                  {SUNNAH_LIST.map((s) => {
                    const done =
                      data.sunnahList.find((item) => item.type === s.id)?.done ?? false;
                    return (
                      <button
                        key={s.id}
                        type="button"
                        aria-pressed={done}
                        onClick={() => void handleToggleSunnah(s.id, done)}
                        className={`min-h-[44px] px-4 py-2 rounded-[18px] text-sm font-bold flex items-center gap-2 cursor-pointer transition-all ${
                          done ? 'clay-cyan text-[#06323F]' : 'bg-[#E8F8FB] text-[#3F6B78]'
                        }`}
                      >
                        <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                        <span>{s.label}</span>
                      </button>
                    );
                  })}
                </div>
              </Card>

              <Card tone="surface" className="flex flex-col gap-3">
                <h2 className="font-display text-lg font-bold text-[#0A3D4D]">
                  Status Puasa Hari Ini
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2" role="group" aria-label="Status puasa hari ini">
                  {(
                    [
                      { id: 'penuh', label: 'Puasa Penuh' },
                      { id: 'uzur', label: 'Uzur' },
                      { id: 'tidak', label: 'Tidak Puasa' },
                    ] as const
                  ).map((opt) => {
                    const active = data.fastingToday?.status === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        aria-pressed={active}
                        disabled={savingFasting}
                        onClick={() => void handleFastingChange(opt.id)}
                        className={`min-h-[44px] px-3 py-2 rounded-[18px] text-xs sm:text-sm font-bold cursor-pointer transition-all disabled:opacity-60 ${
                          active ? 'clay-yellow text-[#06323F]' : 'bg-[#E8F8FB] text-[#3F6B78]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
                <div className="flex flex-col sm:flex-row sm:items-end gap-2">
                  <Input
                    label="Keterangan Uzur (Opsional)"
                    value={currentFastingReason}
                    onChange={(e) => setFastingReasonDraft(e.target.value)}
                    placeholder="Contoh: Sakit / Haid / Safar"
                  />
                  <Button
                    variant="cyan"
                    size="sm"
                    loading={savingFasting}
                    onClick={() =>
                      void handleFastingChange(
                        data.fastingToday?.status ?? 'uzur',
                        currentFastingReason
                      )
                    }
                  >
                    Simpan Puasa
                  </Button>
                </div>
              </Card>
            </div>
          </>
        ) : null}
      </div>

      {/* Modal Form Lapor Sholat */}
      <Modal
        open={Boolean(activePrayer)}
        onClose={() => setActivePrayer(null)}
        title={`Lapor Sholat ${PRAYERS.find((p) => p.id === activePrayer)?.label ?? ''}`}
        maxWidthClass="max-w-xl"
      >
        <form onSubmit={(e) => void handleSubmitPrayer(e)} className="flex flex-col gap-4">
          {/* Pilih Status Pelaksanaan */}
          <div className="flex flex-col gap-2" role="group" aria-label="Pelaksanaan sholat">
            <span className="text-sm font-bold text-[#0A3D4D]">Pelaksanaan Sholat</span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {STATUS_OPTIONS.map((opt) => {
                const selected = status === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={selected}
                    disabled={Boolean(
                      opt.id !== 'tidak' && activePrayer && getWindowError(activePrayer, true)
                    )}
                    onClick={() => setStatus(opt.id)}
                    className={`min-h-[54px] p-3 rounded-[20px] text-left cursor-pointer transition-all disabled:opacity-40 disabled:cursor-not-allowed ${
                      selected ? 'clay-cyan text-[#06323F]' : 'bg-[#E8F8FB] text-[#0A3D4D]'
                    }`}
                  >
                    <p className="text-sm font-extrabold">{opt.label}</p>
                    <p className={`text-[11px] font-semibold ${selected ? 'text-[#06323F]' : 'text-[#3F6B78]'}`}>
                      {opt.desc}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {status === 'tidak' && (
            <div className="flex flex-col gap-1.5" role="group" aria-label="Alasan tidak sholat">
              <span className="text-sm font-bold text-[#0A3D4D]">Alasan Tidak Sholat (Wajib)</span>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {ABSENCE_REASONS.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    aria-pressed={absenceReason === r.id}
                    onClick={() => setAbsenceReason(r.id)}
                    className={`min-h-[44px] px-3 py-2 rounded-[16px] text-xs font-bold cursor-pointer ${
                      absenceReason === r.id
                        ? 'clay-yellow text-[#06323F]'
                        : 'bg-[#E8F8FB] text-[#3F6B78]'
                    }`}
                  >
                    {r.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {status !== 'tidak' && (
            <>
              <div className="flex flex-col gap-2">
                <Input
                  label="Nama Imam (Opsional)"
                  value={imamName}
                  onChange={(e) => setImamName(e.target.value)}
                  placeholder="Ketik nama imam sholat..."
                  list="recent-imams-datalist"
                />
                {data && data.recentImams.length > 0 && (
                  <>
                    <datalist id="recent-imams-datalist">
                      {data.recentImams.map((name) => (
                        <option key={name} value={name} />
                      ))}
                    </datalist>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-bold text-[#3F6B78]">Pernah diisi:</span>
                      {data.recentImams.slice(0, 4).map((name) => (
                        <button
                          key={name}
                          type="button"
                          onClick={() => setImamName(name)}
                          className="min-h-[44px] px-3.5 py-2 rounded-full bg-[#E8F8FB] hover:bg-[#CEF3F8] text-xs font-bold text-[#0A3D4D] cursor-pointer"
                        >
                          {name}
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </div>

              {needsPhoto && (
                <CameraCapture
                  value={capturedPhoto}
                  onCapture={setCapturedPhoto}
                  required={true}
                />
              )}

              <SignaturePad
                value={signatureData}
                onChange={setSignatureData}
                required={false}
              />
            </>
          )}

          {formError && (
            <div className="rounded-[18px] bg-[#FDE8EA] text-[#9F1D2E] px-4 py-3 text-xs font-bold">
              {formError}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={() => setActivePrayer(null)}>
              Batal
            </Button>
            <Button
              type="submit"
              variant="yellow"
              loading={submitting}
              leftIcon={<Send className="w-4 h-4" aria-hidden="true" />}
            >
              Kirim Laporan
            </Button>
          </div>
        </form>
      </Modal>
    </AppShell>
  );
}
