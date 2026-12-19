import { useMemo, useState, type FormEvent } from 'react';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Mic,
  PlusCircle,
  Sparkles,
  Target as TargetIcon,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { AppShell } from '../../components/layout/AppShell';
import { TopBar } from '../../components/layout/TopBar';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Chip } from '../../components/ui/Chip';
import { EmptyState } from '../../components/ui/EmptyState';
import { Input } from '../../components/ui/Input';
import { ProgressRing } from '../../components/ui/ProgressRing';
import { Skeleton } from '../../components/ui/Skeleton';
import { useAsync } from '../../hooks/useAsync';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { formatTanggalId, formatWaktuSingkat, getTodayReportDate } from '../../lib/dates';
import { getSurahByNumber, QURAN_SURAHS } from '../../lib/quranData';
import { prayerReportService, quranReportService } from '../../services';
import { QuranUnit } from '../../types';

const UNIT_OPTIONS: Array<{ id: QuranUnit; label: string; hint: string }> = [
  { id: 'halaman', label: 'Halaman', hint: '1 juz = 20 halaman' },
  { id: 'juz', label: 'Juz', hint: 'Bisa pecahan, mis. 0.5' },
  { id: 'ayat', label: 'Ayat', hint: 'Perkiraan 200 ayat/juz' },
];

function toJuz(unit: QuranUnit, amount: number): number {
  if (unit === 'juz') return amount;
  if (unit === 'halaman') return amount / 20;
  return amount / 200;
}

function roundOneDecimal(val: number): number {
  return Math.round(val * 10) / 10;
}

export function StudentTilawahPage() {
  const { user, logout } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const todayDate = getTodayReportDate();

  const [unit, setUnit] = useState<QuranUnit>('halaman');
  const [amount, setAmount] = useState('10');
  const [surahFrom, setSurahFrom] = useState<string>('');
  const [ayahFrom, setAyahFrom] = useState<string>('');
  const [surahTo, setSurahTo] = useState<string>('');
  const [ayahTo, setAyahTo] = useState<string>('');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const pageAsync = useAsync(async () => {
    if (!user) throw new Error('Pengguna tidak ditemukan');
    const season = await prayerReportService.getActiveSeason();
    const [target, reports] = await Promise.all([
      quranReportService.getStudentTarget(user.id),
      quranReportService.getStudentQuranReports(user.id, season.id),
    ]);
    return { season, target, reports };
  }, [user?.id, todayDate]);

  const data = pageAsync.data;

  const summary = useMemo(() => {
    const reports = data?.reports ?? [];
    const totalJuzRaw = reports.reduce((acc, r) => acc + toJuz(r.unit, r.amount), 0);
    const todayJuzRaw = reports
      .filter((r) => r.report_date === todayDate)
      .reduce((acc, r) => acc + toJuz(r.unit, r.amount), 0);

    const dailyTargetJuz = data?.target.daily_tilawah_juz ?? 1;
    const totalJuz = roundOneDecimal(totalJuzRaw);
    const todayJuz = roundOneDecimal(todayJuzRaw);
    const khatamPct = Math.min(100, Math.round((totalJuzRaw / 30) * 100));
    const dailyPct = Math.min(100, Math.round((todayJuzRaw / Math.max(0.1, dailyTargetJuz)) * 100));
    const remainingJuz = Math.max(0, roundOneDecimal(30 - totalJuzRaw));
    const estimatedPages = Math.min(604, Math.round(totalJuzRaw * 20));
    const dailyRemaining = Math.max(0, roundOneDecimal(dailyTargetJuz - todayJuzRaw));

    return {
      totalJuz,
      todayJuz,
      dailyTargetJuz,
      khatamPct,
      dailyPct,
      remainingJuz,
      estimatedPages,
      dailyRemaining,
      dailyAchieved: todayJuzRaw >= dailyTargetJuz,
    };
  }, [data, todayDate]);

  const parsedAmount = Number(amount);
  const previewJuz =
    Number.isFinite(parsedAmount) && parsedAmount > 0
      ? roundOneDecimal(toJuz(unit, parsedAmount))
      : 0;

  const selectedFromSurah = surahFrom ? getSurahByNumber(Number(surahFrom)) : undefined;
  const selectedToSurah = surahTo ? getSurahByNumber(Number(surahTo)) : undefined;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!user || !data) return;
    setFormError(null);

    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setFormError('Masukkan jumlah bacaan yang lebih dari 0.');
      return;
    }

    const sFrom = surahFrom ? Number(surahFrom) : null;
    const aFrom = ayahFrom ? Number(ayahFrom) : null;
    const sTo = surahTo ? Number(surahTo) : null;
    const aTo = ayahTo ? Number(ayahTo) : null;

    if ((aFrom !== null && aFrom < 1) || (aTo !== null && aTo < 1)) {
      setFormError('Nomor ayat harus minimal 1.');
      return;
    }

    setSubmitting(true);
    try {
      await quranReportService.addQuranReport({
        student_id: user.id,
        season_id: data.season.id,
        report_date: todayDate,
        unit,
        amount: parsedAmount,
        surah_from: sFrom,
        ayah_from: aFrom,
        surah_to: sTo,
        ayah_to: aTo,
        note: note.trim() || null,
      });

      showToast({
        variant: 'success',
        title: 'Tilawah berhasil dicatat',
        description: `Bertambah ${parsedAmount} ${unit} (+${previewJuz} juz).`,
      });
      setAmount(unit === 'juz' ? '0.5' : unit === 'halaman' ? '10' : '20');
      setNote('');
      await pageAsync.reload();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal menyimpan laporan tilawah.';
      setFormError(msg);
      showToast({ variant: 'error', title: 'Gagal menyimpan', description: msg });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppShell>
      <div className="flex flex-col gap-5">
        <TopBar
          greeting="Tilawah & Target Khatam"
          subtitle={`Musim ${data?.season.hijri_year ?? 'Ramadhan'} · ${formatTanggalId(todayDate)}`}
          onLogout={() => void logout().then(() => navigate('/masuk'))}
        />

        {pageAsync.loading && !data ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <Skeleton className="h-48 lg:col-span-6 rounded-[32px]" />
            <Skeleton className="h-48 lg:col-span-6 rounded-[32px]" />
            <Skeleton className="h-72 lg:col-span-12 rounded-[32px]" />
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
            {/* Ringkasan Khatam 30 Juz & Target Harian */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
              <Card tone="cyan" padding="md" className="lg:col-span-6 flex flex-col sm:flex-row items-center text-center sm:text-left gap-4 sm:gap-5">
                <div className="bg-[#F4FDFE] rounded-[28px] p-3 clay-sm shrink-0">
                  <ProgressRing
                    percent={summary.khatamPct}
                    size={118}
                    strokeWidth={12}
                    label="Khatam"
                    accent="yellow"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <Chip tone="yellow" icon={<Sparkles className="w-3.5 h-3.5" aria-hidden="true" />}>
                    Target Khatam 30 Juz
                  </Chip>
                  <p className="font-display text-2xl sm:text-3xl font-bold text-[#06323F] tabular-nums mt-2">
                    {summary.totalJuz} / 30 Juz
                  </p>
                  <p className="text-xs font-bold text-[#06323F] mt-1 tabular-nums">
                    Setara {summary.estimatedPages} dari 604 halaman ·{' '}
                    {summary.remainingJuz > 0
                      ? `Sisa ${summary.remainingJuz} juz`
                      : 'Alhamdulillah khatam!'}
                  </p>
                </div>
              </Card>

              <Card tone="surface" padding="md" className="lg:col-span-6 flex flex-col justify-between gap-4">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2">
                    <div className="w-10 h-10 rounded-[14px] clay-yellow flex items-center justify-center shrink-0">
                      <TargetIcon className="w-5 h-5 text-[#06323F]" aria-hidden="true" />
                    </div>
                    <div>
                      <h2 className="font-display text-lg font-bold text-[#0A3D4D]">
                        Target Harian Hari Ini
                      </h2>
                      <p className="text-xs font-semibold text-[#3F6B78]">
                        Minimal {summary.dailyTargetJuz} juz per hari ({Math.round(summary.dailyTargetJuz * 20)} halaman)
                      </p>
                    </div>
                  </div>
                  <Chip
                    tone={summary.dailyAchieved ? 'success' : 'neutral'}
                    icon={
                      summary.dailyAchieved ? (
                        <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                      ) : undefined
                    }
                  >
                    {summary.dailyAchieved
                      ? 'Target tercapai'
                      : `Kurang ${summary.dailyRemaining} juz`}
                  </Chip>
                </div>

                <div>
                  <div className="flex items-center justify-between text-xs font-extrabold text-[#0A3D4D] mb-1.5 tabular-nums">
                    <span>Capaian hari ini: {summary.todayJuz} juz</span>
                    <span>{summary.dailyPct}%</span>
                  </div>
                  <div className="w-full h-4 rounded-full bg-[#E8F8FB] clay-in p-0.5 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        summary.dailyAchieved ? 'clay-yellow' : 'clay-cyan'
                      }`}
                      style={{ width: `${Math.max(4, summary.dailyPct)}%` }}
                    />
                  </div>
                </div>
              </Card>
            </div>

            {/* Form Catat Tilawah & Pintasan Hafalan */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              <Card tone="surface" className="lg:col-span-7">
                <div className="flex items-center gap-2 mb-4">
                  <BookOpen className="w-5 h-5 text-[#0A3D4D]" aria-hidden="true" />
                  <h2 className="font-display text-xl font-bold text-[#0A3D4D]">
                    Catat Bacaan Tilawah
                  </h2>
                </div>

                <form onSubmit={(e) => void handleSubmit(e)} className="flex flex-col gap-4">
                  <div className="flex flex-col gap-1.5" role="group" aria-label="Satuan bacaan">
                    <span className="text-sm font-bold text-[#0A3D4D] px-1">Satuan Bacaan</span>
                    <div className="grid grid-cols-3 gap-2">
                      {UNIT_OPTIONS.map((opt) => {
                        const active = unit === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            aria-pressed={active}
                            onClick={() => {
                              setUnit(opt.id);
                              setAmount(opt.id === 'juz' ? '0.5' : opt.id === 'halaman' ? '10' : '25');
                            }}
                            className={`min-h-[48px] px-3 py-2 rounded-[18px] text-center cursor-pointer transition-all ${
                              active ? 'clay-yellow text-[#06323F]' : 'bg-[#E8F8FB] text-[#3F6B78]'
                            }`}
                          >
                            <p className="text-sm font-extrabold">{opt.label}</p>
                            <p
                              className={`text-[10px] font-semibold hidden sm:block ${
                                active ? 'text-[#06323F]' : 'text-[#3F6B78]'
                              }`}
                            >
                              {opt.hint}
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                    <Input
                      label={`Jumlah (${unit})`}
                      type="number"
                      min="0.1"
                      step={unit === 'juz' ? '0.1' : '1'}
                      value={amount}
                      onChange={(e) => setAmount(e.target.value)}
                      required
                    />
                    <div className="rounded-[18px] bg-[#E8F8FB] px-4 py-3 min-h-[46px] flex items-center justify-between">
                      <span className="text-xs font-bold text-[#3F6B78]">Konversi khatam</span>
                      <span className="font-display text-base font-bold text-[#0A3D4D] tabular-nums">
                        +{previewJuz} juz
                      </span>
                    </div>
                  </div>

                  {/* Pilihan Surah & Ayat Opsional */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="rounded-[22px] bg-[#E8F8FB] p-3 flex flex-col gap-2">
                      <label
                        htmlFor="surah-from"
                        className="text-xs font-extrabold text-[#0A3D4D]"
                      >
                        Dari Surah & Ayat (Opsional)
                      </label>
                      <select
                        id="surah-from"
                        value={surahFrom}
                        onChange={(e) => {
                          setSurahFrom(e.target.value);
                          if (!surahTo) setSurahTo(e.target.value);
                        }}
                        className="w-full min-h-[44px] px-3 py-2 rounded-[14px] clay-in text-sm font-semibold text-[#0A3D4D]"
                      >
                        <option value="">Pilih surah awal</option>
                        {QURAN_SURAHS.map((s) => (
                          <option key={s.number} value={s.number}>
                            {s.number}. {s.name} ({s.ayahCount} ayat)
                          </option>
                        ))}
                      </select>
                      <label htmlFor="ayah-from" className="sr-only">
                        Nomor ayat awal tilawah
                      </label>
                      <input
                        id="ayah-from"
                        type="number"
                        min="1"
                        max={selectedFromSurah?.ayahCount ?? 286}
                        value={ayahFrom}
                        onChange={(e) => setAyahFrom(e.target.value)}
                        placeholder={
                          selectedFromSurah
                            ? `Ayat 1 - ${selectedFromSurah.ayahCount}`
                            : 'Nomor ayat awal'
                        }
                        className="w-full min-h-[44px] px-3 py-2 rounded-[14px] clay-in text-sm font-semibold text-[#0A3D4D] placeholder-[#3F6B78]"
                      />
                    </div>

                    <div className="rounded-[22px] bg-[#E8F8FB] p-3 flex flex-col gap-2">
                      <label
                        htmlFor="surah-to"
                        className="text-xs font-extrabold text-[#0A3D4D]"
                      >
                        Sampai Surah & Ayat (Opsional)
                      </label>
                      <select
                        id="surah-to"
                        value={surahTo}
                        onChange={(e) => setSurahTo(e.target.value)}
                        className="w-full min-h-[44px] px-3 py-2 rounded-[14px] clay-in text-sm font-semibold text-[#0A3D4D]"
                      >
                        <option value="">Pilih surah akhir</option>
                        {QURAN_SURAHS.map((s) => (
                          <option key={s.number} value={s.number}>
                            {s.number}. {s.name} ({s.ayahCount} ayat)
                          </option>
                        ))}
                      </select>
                      <label htmlFor="ayah-to" className="sr-only">
                        Nomor ayat akhir tilawah
                      </label>
                      <input
                        id="ayah-to"
                        type="number"
                        min="1"
                        max={selectedToSurah?.ayahCount ?? 286}
                        value={ayahTo}
                        onChange={(e) => setAyahTo(e.target.value)}
                        placeholder={
                          selectedToSurah
                            ? `Ayat 1 - ${selectedToSurah.ayahCount}`
                            : 'Nomor ayat akhir'
                        }
                        className="w-full min-h-[44px] px-3 py-2 rounded-[14px] clay-in text-sm font-semibold text-[#0A3D4D] placeholder-[#3F6B78]"
                      />
                    </div>
                  </div>

                  <Input
                    label="Catatan Bacaan (Opsional)"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Contoh: Bacaan bakda Subuh bersama keluarga"
                  />

                  {formError && (
                    <div className="rounded-[18px] bg-[#FDE8EA] text-[#9F1D2E] px-4 py-3 text-xs font-bold">
                      {formError}
                    </div>
                  )}

                  <div className="flex justify-end">
                    <Button
                      type="submit"
                      variant="yellow"
                      loading={submitting}
                      leftIcon={<PlusCircle className="w-4 h-4" aria-hidden="true" />}
                    >
                      Simpan Tilawah
                    </Button>
                  </div>
                </form>
              </Card>

              {/* Riwayat Tilawah + Pintasan Setoran Hafalan */}
              <div className="lg:col-span-5 flex flex-col gap-5">
                <Card tone="softYellow" className="flex items-center justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div className="w-11 h-11 rounded-[16px] clay-cyan flex items-center justify-center shrink-0">
                      <Mic className="w-5 h-5 text-[#06323F]" aria-hidden="true" />
                    </div>
                    <div>
                      <h3 className="font-display text-base font-bold text-[#06323F]">
                        Setoran Hafalan Surah
                      </h3>
                      <p className="text-xs font-semibold text-[#06323F] mt-0.5">
                        Rekam suara hafalan untuk dinilai oleh wali kelas.
                      </p>
                    </div>
                  </div>
                  <Button
                    variant="surface"
                    size="sm"
                    onClick={() => navigate('/siswa/hafalan')}
                    leftIcon={<ArrowRight className="w-4 h-4" aria-hidden="true" />}
                  >
                    Buka
                  </Button>
                </Card>

                <Card tone="surface" className="flex flex-col gap-3">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-display text-lg font-bold text-[#0A3D4D]">
                      Riwayat Tilawah
                    </h2>
                    <Chip tone="cyan">{data.reports.length} catatan</Chip>
                  </div>

                  {data.reports.length === 0 ? (
                    <EmptyState
                      icon={<BookOpen className="w-6 h-6" aria-hidden="true" />}
                      title="Belum ada catatan tilawah"
                      description="Mulai catat bacaan harianmu di formulir sebelah kiri untuk mengisi progres khatam."
                    />
                  ) : (
                    <div className="flex flex-col gap-2.5 max-h-[440px] overflow-y-auto pr-1">
                      {data.reports.map((item) => {
                        const sFromInfo = item.surah_from
                          ? getSurahByNumber(item.surah_from)
                          : undefined;
                        const sToInfo = item.surah_to
                          ? getSurahByNumber(item.surah_to)
                          : undefined;

                        let rangeLabel = '';
                        if (sFromInfo) {
                          rangeLabel = sFromInfo.name;
                          if (item.ayah_from) rangeLabel += ` : ${item.ayah_from}`;
                          if (sToInfo && sToInfo.number !== sFromInfo.number) {
                            rangeLabel += ` s.d. ${sToInfo.name}${item.ayah_to ? ` : ${item.ayah_to}` : ''}`;
                          } else if (item.ayah_to && item.ayah_to !== item.ayah_from) {
                            rangeLabel += `-${item.ayah_to}`;
                          }
                        }

                        return (
                          <div
                            key={item.id}
                            className="rounded-[22px] bg-[#E8F8FB] p-3.5 flex flex-col gap-1.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-display text-base font-bold text-[#0A3D4D] tabular-nums">
                                {item.amount} {item.unit}
                              </span>
                              <Chip tone="yellow">
                                +{roundOneDecimal(toJuz(item.unit, item.amount))} juz
                              </Chip>
                            </div>
                            {rangeLabel && (
                              <p className="text-xs font-extrabold text-[#0A3D4D]">
                                {rangeLabel}
                              </p>
                            )}
                            {item.note && (
                              <p className="text-xs font-semibold text-[#3F6B78]">{item.note}</p>
                            )}
                            <p className="text-[11px] font-bold text-[#3F6B78]">
                              {formatTanggalId(item.report_date, false)} ·{' '}
                              {formatWaktuSingkat(item.created_at)}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </Card>
              </div>
            </div>
          </>
        ) : null}
      </div>
    </AppShell>
  );
}
