import { zipSync, strToU8 } from 'fflate';
import { addDaysToReportDate, diffDaysReportDate } from '../../lib/dates';
import { evaluateWeeklyExportStatus } from '../../lib/exportSchedule';
import {
  addOfflineConflict,
  enqueueOfflineMemorization,
  listOfflineMemorizations,
  removeOfflineMemorization,
} from '../../lib/offlineQueue';
import { cachedRead } from '../../lib/offlineCache';
import { getSupabaseClient } from '../../lib/supabaseClient';
import { isSupabaseNetworkError, translateSupabaseError } from '../../lib/supabaseErrors';
import {
  AdminBulkImportResult,
  Announcement,
  AppSettingKey,
  AppSettingsMap,
  ExportLog,
  ExportScheduleSetting,
  FastingReport,
  MemorizationSubmission,
  OfflineSyncResult,
  PrayerName,
  PrayerReport,
  PrayerStatus,
  Profile,
  QuranReport,
  ReminderLog,
  SchoolClass,
  Season,
  StudentAttentionItem,
  StudentCalendarDay,
  StudentNote,
  StudentProgressSummary,
  Target,
  WaliRecapClassRow,
  WaliRecapStudentRow,
} from '../../types';
import {
  AdminService,
  AnnouncementService,
  ExportService,
  FastingService,
  MemorizationService,
  QuranReportService,
  StatsService,
} from '../contracts';
import { supabaseStorageService } from './prayerSupabase';

const TARGET_COLUMNS = 'id, student_id, daily_tilawah_juz, hafalan_target_ayat';
const QURAN_REPORT_COLUMNS =
  'id, student_id, season_id, report_date, unit, amount, surah_from, ayah_from, surah_to, ayah_to, note, created_at';
const MEMORIZATION_COLUMNS =
  'id, student_id, season_id, report_date, surah_no, ayah_from, ayah_to, audio_path, audio_deleted_at, duration_sec, review_status, grade, reviewer_note, reviewed_by, reviewed_at, created_at';
const FASTING_REPORT_COLUMNS = 'id, student_id, report_date, status, reason';
const PRAYER_REPORT_COLUMNS =
  'id, student_id, season_id, report_date, prayer, status, absence_reason, imam_name, photo_path, signature_data, photo_required, proof_deleted_at, captured_at, review_status, reviewed_by, reviewed_at, reviewer_note, created_at, updated_at';
const STUDENT_NOTE_COLUMNS = 'id, student_id, wali_id, note, created_at';
const REMINDER_LOG_COLUMNS = 'id, student_id, sent_by, kind, sent_at';
const ANNOUNCEMENT_COLUMNS = 'id, title, body, target_class_id, created_by, created_at';
const PROFILE_WITH_CLASS_COLUMNS =
  'id, role, full_name, nis, username, class_id, wali_id, is_active, created_at, classes(name)';
const CLASS_COLUMNS = 'id, name, grade';
const SEASON_COLUMNS = 'id, hijri_year, start_date, end_date, is_active';
const EXPORT_LOG_COLUMNS = 'id, exported_by, range_from, range_to, tables, row_count, created_at';

function mapTargetRow(row: Record<string, unknown>): Target {
  return {
    id: row.id as string,
    student_id: (row.student_id as string | null) ?? null,
    daily_tilawah_juz: Number(row.daily_tilawah_juz ?? 1),
    hafalan_target_ayat: Number(row.hafalan_target_ayat ?? 30),
  };
}

function mapQuranRow(row: Record<string, unknown>): QuranReport {
  return {
    id: row.id as string,
    student_id: row.student_id as string,
    season_id: row.season_id as string,
    report_date: row.report_date as string,
    unit: row.unit as QuranReport['unit'],
    amount: Number(row.amount),
    surah_from: row.surah_from === null || row.surah_from === undefined ? null : Number(row.surah_from),
    ayah_from: row.ayah_from === null || row.ayah_from === undefined ? null : Number(row.ayah_from),
    surah_to: row.surah_to === null || row.surah_to === undefined ? null : Number(row.surah_to),
    ayah_to: row.ayah_to === null || row.ayah_to === undefined ? null : Number(row.ayah_to),
    note: (row.note as string | null) ?? null,
    created_at: row.created_at as string,
  };
}

function clampDurationSec(sec: number): number {
  if (!Number.isFinite(sec)) return 1;
  return Math.min(90, Math.max(1, Math.round(sec)));
}

export const supabaseQuranReportService: QuranReportService = {
  async getStudentTarget(studentId) {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('targets')
      .select(TARGET_COLUMNS)
      .or(`student_id.eq.${studentId},student_id.is.null`)
      .limit(5);

    if (error) {
      throw new Error(translateSupabaseError(error, 'Gagal memuat target tilawah dan hafalan.'));
    }

    const rows = ((data as Array<Record<string, unknown>>) ?? []).map(mapTargetRow);
    const specific = rows.find((t) => t.student_id === studentId);
    const fallback = rows.find((t) => t.student_id === null);
    return (
      specific ??
      fallback ?? {
        id: 'target-default',
        student_id: null,
        daily_tilawah_juz: 1,
        hafalan_target_ayat: 30,
      }
    );
  },

  async getStudentQuranReports(studentId, seasonId) {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('quran_reports')
      .select(QURAN_REPORT_COLUMNS)
      .eq('student_id', studentId)
      .eq('season_id', seasonId)
      .order('report_date', { ascending: false })
      .order('created_at', { ascending: false });
    if (error) {
      throw new Error(translateSupabaseError(error, 'Gagal memuat catatan tilawah.'));
    }
    return ((data as Array<Record<string, unknown>>) ?? []).map(mapQuranRow);
  },

  async addQuranReport(input) {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('quran_reports')
      .insert(input)
      .select(QURAN_REPORT_COLUMNS)
      .single();
    if (error || !data) {
      throw new Error(translateSupabaseError(error, 'Gagal menyimpan laporan tilawah.'));
    }
    return mapQuranRow(data as unknown as Record<string, unknown>);
  },
};

export const supabaseMemorizationService: MemorizationService = {
  async getStudentSubmissions(studentId, seasonId) {
    const supabase = getSupabaseClient();
    let serverRows: MemorizationSubmission[] = [];
    try {
      const { data, error } = await supabase
        .from('memorization_submissions')
        .select(MEMORIZATION_COLUMNS)
        .eq('student_id', studentId)
        .eq('season_id', seasonId)
        .order('created_at', { ascending: false });
      if (error) {
        throw new Error(translateSupabaseError(error, 'Gagal memuat riwayat setoran hafalan.'));
      }
      serverRows = (data as MemorizationSubmission[]) ?? [];
    } catch (err) {
      if (typeof navigator === 'undefined' || navigator.onLine) {
        if (!isSupabaseNetworkError(err)) throw err;
      }
    }

    const queued = await listOfflineMemorizations();
    const queuedRows: MemorizationSubmission[] = queued
      .filter((q) => q.student_id === studentId && q.season_id === seasonId)
      .filter((q) => !serverRows.some((s) => s.id === q.id))
      .map((q) => ({
        id: q.id,
        student_id: q.student_id,
        season_id: q.season_id,
        report_date: q.report_date,
        surah_no: q.surah_no,
        ayah_from: q.ayah_from,
        ayah_to: q.ayah_to,
        audio_path: null,
        audio_deleted_at: null,
        duration_sec: q.duration_sec,
        review_status: 'menunggu' as const,
        grade: null,
        reviewer_note: null,
        reviewed_by: null,
        reviewed_at: null,
        created_at: q.queued_at,
        queued_offline: true,
      }));

    return [...queuedRows, ...serverRows].sort((a, b) =>
      b.created_at.localeCompare(a.created_at)
    );
  },

  async submitMemorization(input) {
    const supabase = getSupabaseClient();
    const id = crypto.randomUUID();
    const safeDuration = clampDurationSec(input.duration_sec);

    const queueOffline = async (): Promise<MemorizationSubmission> => {
      const queuedAt = new Date().toISOString();
      await enqueueOfflineMemorization({
        id,
        student_id: input.student_id,
        season_id: input.season_id,
        report_date: input.report_date,
        surah_no: input.surah_no,
        ayah_from: input.ayah_from,
        ayah_to: input.ayah_to,
        duration_sec: safeDuration,
        audio_blob: input.audio_blob,
        queued_at: queuedAt,
      });
      return {
        id,
        student_id: input.student_id,
        season_id: input.season_id,
        report_date: input.report_date,
        surah_no: input.surah_no,
        ayah_from: input.ayah_from,
        ayah_to: input.ayah_to,
        audio_path: null,
        audio_deleted_at: null,
        duration_sec: safeDuration,
        review_status: 'menunggu',
        grade: null,
        reviewer_note: null,
        reviewed_by: null,
        reviewed_at: null,
        created_at: queuedAt,
        queued_offline: true,
      };
    };

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      return queueOffline();
    }

    try {
      const path = `${input.student_id}/${input.report_date}/${id}.webm`;
      await supabaseStorageService.uploadProof('voice-notes', path, input.audio_blob);

      const { data, error } = await supabase
        .from('memorization_submissions')
        .insert({
          id,
          student_id: input.student_id,
          season_id: input.season_id,
          report_date: input.report_date,
          surah_no: input.surah_no,
          ayah_from: input.ayah_from,
          ayah_to: input.ayah_to,
          audio_path: path,
          duration_sec: safeDuration,
          review_status: 'menunggu',
        })
        .select(MEMORIZATION_COLUMNS)
        .single();

      if (error || !data) {
        throw new Error(translateSupabaseError(error, 'Gagal mengirim setoran hafalan.'));
      }
      return data as MemorizationSubmission;
    } catch (err) {
      if (isSupabaseNetworkError(err)) {
        return queueOffline();
      }
      throw err;
    }
  },

  async syncOfflineSubmissions(): Promise<OfflineSyncResult> {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      return { syncedCount: 0, conflictCount: 0, failedCount: 0 };
    }
    const supabase = getSupabaseClient();
    const items = await listOfflineMemorizations();
    let syncedCount = 0;
    let conflictCount = 0;
    let failedCount = 0;

    for (const item of items) {
      try {
        const { data: existing, error: checkErr } = await supabase
          .from('memorization_submissions')
          .select('id, review_status')
          .eq('id', item.id)
          .maybeSingle();

        if (checkErr) {
          throw new Error(translateSupabaseError(checkErr, 'Gagal memeriksa status setoran.'));
        }

        if (existing?.review_status === 'dinilai') {
          await addOfflineConflict({
            id: item.id,
            kind: 'memorization',
            label: `Hafalan Surah ${item.surah_no} (${item.ayah_from}-${item.ayah_to})`,
            report_date: item.report_date,
            reason: 'Setoran sudah dinilai wali sehingga data luring tidak menimpa.',
            detected_at: new Date().toISOString(),
          });
          await removeOfflineMemorization(item.id);
          conflictCount += 1;
          continue;
        }

        // Jika baris sudah masuk sebelumnya (status menunggu), tidak perlu insert ulang karena siswa tidak punya RLS UPDATE
        if (existing) {
          await removeOfflineMemorization(item.id);
          syncedCount += 1;
          continue;
        }

        const path = `${item.student_id}/${item.report_date}/${item.id}.webm`;
        await supabaseStorageService.uploadProof('voice-notes', path, item.audio_blob);

        const { error } = await supabase.from('memorization_submissions').insert({
          id: item.id,
          student_id: item.student_id,
          season_id: item.season_id,
          report_date: item.report_date,
          surah_no: item.surah_no,
          ayah_from: item.ayah_from,
          ayah_to: item.ayah_to,
          audio_path: path,
          duration_sec: clampDurationSec(item.duration_sec),
          review_status: 'menunggu',
        });
        if (error) {
          throw new Error(translateSupabaseError(error, 'Gagal menyinkronkan setoran hafalan.'));
        }
        await removeOfflineMemorization(item.id);
        syncedCount += 1;
      } catch {
        failedCount += 1;
      }
    }

    return { syncedCount, conflictCount, failedCount };
  },
};

export const supabaseFastingService: FastingService = {
  async getStudentFastingRange(studentId, fromDate, toDate) {
    return cachedRead(`fasting_${studentId}_${fromDate}_${toDate}`, async () => {
      const supabase = getSupabaseClient();
      const { data, error } = await supabase
        .from('fasting_reports')
        .select(FASTING_REPORT_COLUMNS)
        .eq('student_id', studentId)
        .gte('report_date', fromDate)
        .lte('report_date', toDate)
        .order('report_date', { ascending: true });
      if (error) {
        throw new Error(translateSupabaseError(error, 'Gagal memuat laporan puasa.'));
      }
      return (data as FastingReport[]) ?? [];
    });
  },

  async upsertFasting(input) {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('fasting_reports')
      .upsert(input, { onConflict: 'student_id,report_date' })
      .select(FASTING_REPORT_COLUMNS)
      .single();
    if (error || !data) {
      throw new Error(translateSupabaseError(error, 'Gagal menyimpan status puasa.'));
    }
    return data as FastingReport;
  },
};

export const supabaseStatsService: StatsService = {
  async getWaliDashboardStats(waliId, reportDate, includeAllClasses = false) {
    const supabase = getSupabaseClient();
    let stuQuery = supabase
      .from('profiles')
      .select('id')
      .eq('role', 'siswa')
      .eq('is_active', true);
    if (!includeAllClasses) stuQuery = stuQuery.eq('wali_id', waliId);

    const { data: students, error: stuErr } = await stuQuery;
    if (stuErr) {
      throw new Error(translateSupabaseError(stuErr, 'Gagal memuat daftar siswa binaan.'));
    }

    const studentIds = (students ?? []).map((s) => s.id as string);
    if (studentIds.length === 0) {
      return {
        total_students: 0,
        reported_today: 0,
        pending_reviews: 0,
        pending_memorizations: 0,
        full_fasting_today: 0,
        report_completion_pct: 0,
        jamaah_by_prayer: { subuh: 0, dzuhur: 0, ashar: 0, maghrib: 0, isya: 0 },
        ramadhan_targets: { sholat_pct: 0, tilawah_pct: 0, hafalan_pct: 0, puasa_pct: 0 },
      };
    }

    const [
      { data: todayReports, error: prayerErr },
      { count: pendingReviews, error: pendRevErr },
      { count: pendingMemos, error: pendMemoErr },
      { data: fastToday, error: fastErr },
      { data: activeSeason },
      { data: defaultTargetRow },
    ] = await Promise.all([
      supabase
        .from('prayer_reports')
        .select('student_id, prayer, status')
        .in('student_id', studentIds)
        .eq('report_date', reportDate),
      supabase
        .from('prayer_reports')
        .select('id', { count: 'exact', head: true })
        .in('student_id', studentIds)
        .eq('review_status', 'menunggu'),
      supabase
        .from('memorization_submissions')
        .select('id', { count: 'exact', head: true })
        .in('student_id', studentIds)
        .eq('review_status', 'menunggu'),
      supabase
        .from('fasting_reports')
        .select('student_id')
        .in('student_id', studentIds)
        .eq('report_date', reportDate)
        .eq('status', 'penuh'),
      supabase
        .from('seasons')
        .select('id, start_date')
        .eq('is_active', true)
        .limit(1)
        .maybeSingle(),
      supabase
        .from('targets')
        .select('daily_tilawah_juz, hafalan_target_ayat')
        .is('student_id', null)
        .limit(1)
        .maybeSingle(),
    ]);

    if (prayerErr || pendRevErr || pendMemoErr || fastErr) {
      throw new Error(
        translateSupabaseError(
          prayerErr || pendRevErr || pendMemoErr || fastErr,
          'Gagal memuat statistik dasbor wali.'
        )
      );
    }

    const seasonStart = (activeSeason?.start_date as string | undefined) ?? reportDate;
    const elapsedDays = Math.max(1, Math.min(30, diffDaysReportDate(seasonStart, reportDate) + 1));
    const dailyTilawahTarget = Number(defaultTargetRow?.daily_tilawah_juz ?? 1);
    const hafalanTargetAyat = Number(defaultTargetRow?.hafalan_target_ayat ?? 30);

    let quranQuery = supabase
      .from('quran_reports')
      .select('unit, amount')
      .in('student_id', studentIds)
      .gte('report_date', seasonStart)
      .lte('report_date', reportDate);
    if (activeSeason?.id) {
      quranQuery = quranQuery.eq('season_id', activeSeason.id as string);
    }

    let memoApprovedQuery = supabase
      .from('memorization_submissions')
      .select('ayah_from, ayah_to')
      .in('student_id', studentIds)
      .eq('review_status', 'dinilai')
      .eq('grade', 'lancar');
    if (activeSeason?.id) {
      memoApprovedQuery = memoApprovedQuery.eq('season_id', activeSeason.id as string);
    }

    const [{ data: quranRows }, { data: memoApprovedRows }] = await Promise.all([
      quranQuery,
      memoApprovedQuery,
    ]);

    const totalTilawahJuz = (quranRows ?? []).reduce((acc, q) => {
      const amt = Number(q.amount ?? 0);
      return acc + (q.unit === 'juz' ? amt : q.unit === 'halaman' ? amt / 20 : amt / 200);
    }, 0);
    const totalApprovedAyat = (memoApprovedRows ?? []).reduce(
      (acc, m) => acc + Math.max(0, Number(m.ayah_to) - Number(m.ayah_from) + 1),
      0
    );

    const reportedSet = new Set((todayReports ?? []).map((r) => r.student_id as string));
    const jamaahByPrayer: Record<PrayerName, number> = {
      subuh: 0,
      dzuhur: 0,
      ashar: 0,
      maghrib: 0,
      isya: 0,
    };
    let doneTodayCount = 0;
    (todayReports ?? []).forEach((r) => {
      if (r.status !== 'tidak') doneTodayCount += 1;
      if (r.status === 'jamaah_masjid' || r.status === 'jamaah_rumah') {
        const p = r.prayer as PrayerName;
        jamaahByPrayer[p] += 1;
      }
    });

    const totalStu = studentIds.length;
    const fullFastingToday = (fastToday ?? []).length;
    const expectedTilawahTotal = Math.max(1, totalStu * dailyTilawahTarget * elapsedDays);
    const expectedHafalanTotal = Math.max(1, totalStu * hafalanTargetAyat);

    return {
      total_students: totalStu,
      reported_today: reportedSet.size,
      pending_reviews: pendingReviews ?? 0,
      pending_memorizations: pendingMemos ?? 0,
      full_fasting_today: fullFastingToday,
      report_completion_pct: Math.round((reportedSet.size / totalStu) * 100),
      jamaah_by_prayer: jamaahByPrayer,
      ramadhan_targets: {
        sholat_pct: Math.min(100, Math.round((doneTodayCount / (totalStu * 5)) * 100)),
        tilawah_pct: Math.min(100, Math.round((totalTilawahJuz / expectedTilawahTotal) * 100)),
        hafalan_pct: Math.min(100, Math.round((totalApprovedAyat / expectedHafalanTotal) * 100)),
        puasa_pct: Math.round((fullFastingToday / totalStu) * 100),
      },
    };
  },

  async getStudentsAttention(waliId, reportDate, includeAllClasses = false) {
    const supabase = getSupabaseClient();
    let stuQuery = supabase
      .from('profiles')
      .select('id, full_name, nis, classes(name)')
      .eq('role', 'siswa')
      .eq('is_active', true)
      .order('full_name', { ascending: true })
      .limit(1000);
    if (!includeAllClasses) stuQuery = stuQuery.eq('wali_id', waliId);

    const { data: students, error: stuErr } = await stuQuery;
    if (stuErr) {
      throw new Error(translateSupabaseError(stuErr, 'Gagal memuat daftar siswa binaan.'));
    }

    const stuIds = (students ?? []).map((s) => s.id as string);
    if (stuIds.length === 0) return [];

    const sinceDate = addDaysToReportDate(reportDate, -30);
    // Ambil per kelompok id (hindari URL terlalu panjang) dan per halaman 1000 baris (batas server)
    const recentReports: Array<{ student_id: string; report_date: string }> = [];
    const ID_CHUNK = 40;
    const PAGE_SIZE = 1000;
    for (let i = 0; i < stuIds.length; i += ID_CHUNK) {
      const chunk = stuIds.slice(i, i + ID_CHUNK);
      for (let offset = 0; ; offset += PAGE_SIZE) {
        const { data: rows, error: repErr } = await supabase
          .from('prayer_reports')
          .select('student_id, report_date')
          .in('student_id', chunk)
          .gte('report_date', sinceDate)
          .lte('report_date', reportDate)
          .order('report_date', { ascending: false })
          .order('id', { ascending: true })
          .range(offset, offset + PAGE_SIZE - 1);
        if (repErr) {
          throw new Error(
            translateSupabaseError(repErr, 'Gagal memeriksa aktivitas laporan siswa.')
          );
        }
        const batch = (rows ?? []) as Array<{ student_id: string; report_date: string }>;
        recentReports.push(...batch);
        if (batch.length < PAGE_SIZE) break;
      }
    }

    const reportedToday = new Set<string>();
    const lastDateByStudent = new Map<string, string>();
    (recentReports ?? []).forEach((r) => {
      const sid = r.student_id as string;
      const rDate = r.report_date as string;
      if (rDate === reportDate) reportedToday.add(sid);
      if (!lastDateByStudent.has(sid)) {
        lastDateByStudent.set(sid, rDate);
      }
    });

    const result: StudentAttentionItem[] = [];
    for (const s of students ?? []) {
      const sid = s.id as string;
      if (!reportedToday.has(sid)) {
        const cls = s.classes as { name?: string } | null;
        const lastDate = lastDateByStudent.get(sid) ?? null;
        const missingDays = lastDate ? Math.max(1, diffDaysReportDate(lastDate, reportDate)) : 3;
        result.push({
          student_id: sid,
          student_name: s.full_name as string,
          class_name: cls?.name ?? '-',
          nis: (s.nis as string | null) ?? null,
          missing_days: missingDays,
          last_report_date: lastDate,
          reason:
            missingDays > 1
              ? `Belum melapor selama ${missingDays} hari terakhir`
              : 'Belum ada laporan sholat hari ini',
        });
      }
    }
    return result.slice(0, 20);
  },

  async getRamadhanDayStrip(seasonStartDate, todayDate, studentId) {
    const supabase = getSupabaseClient();
    let reportedDates = new Set<string>();
    if (studentId) {
      const seasonEndDate = addDaysToReportDate(seasonStartDate, 29);
      const { data, error } = await supabase
        .from('prayer_reports')
        .select('report_date')
        .eq('student_id', studentId)
        .gte('report_date', seasonStartDate)
        .lte('report_date', seasonEndDate);
      if (error) {
        throw new Error(translateSupabaseError(error, 'Gagal memuat kalender 30 hari Ramadhan.'));
      }
      reportedDates = new Set((data ?? []).map((r) => r.report_date as string));
    }

    const result: Array<{ day: number; date: string; state: 'done' | 'today' | 'upcoming' }> = [];
    for (let i = 0; i < 30; i++) {
      const date = addDaysToReportDate(seasonStartDate, i);
      if (date === todayDate) result.push({ day: i + 1, date, state: 'today' });
      else if (date > todayDate) result.push({ day: i + 1, date, state: 'upcoming' });
      else {
        const isDone = studentId ? reportedDates.has(date) : true;
        result.push({ day: i + 1, date, state: isDone ? 'done' : 'upcoming' });
      }
    }
    return result;
  },

  async getStudentHomeSummary(studentId, reportDate) {
    const supabase = getSupabaseClient();
    const { data: activeSeason } = await supabase
      .from('seasons')
      .select('id')
      .eq('is_active', true)
      .limit(1)
      .maybeSingle();

    let quranQuery = supabase
      .from('quran_reports')
      .select('unit, amount')
      .eq('student_id', studentId);
    if (activeSeason?.id) {
      quranQuery = quranQuery.eq('season_id', activeSeason.id as string);
    }

    const [
      { data: prayers, error: prayerErr },
      { data: quran, error: quranErr },
      { data: fasting, error: fastErr },
    ] = await Promise.all([
      supabase
        .from('prayer_reports')
        .select('report_date, status')
        .eq('student_id', studentId)
        .gte('report_date', addDaysToReportDate(reportDate, -30))
        .lte('report_date', reportDate),
      quranQuery,
      supabase
        .from('fasting_reports')
        .select('status')
        .eq('student_id', studentId)
        .eq('report_date', reportDate)
        .maybeSingle(),
    ]);

    if (prayerErr || quranErr || fastErr) {
      throw new Error(
        translateSupabaseError(prayerErr || quranErr || fastErr, 'Gagal memuat ringkasan beranda.')
      );
    }

    const todayCount = (prayers ?? []).filter(
      (r) => r.report_date === reportDate && r.status !== 'tidak'
    ).length;
    const tilawahTotal = (quran ?? []).reduce(
      (acc, q) =>
        acc +
        (q.unit === 'juz'
          ? Number(q.amount)
          : q.unit === 'halaman'
          ? Number(q.amount) / 20
          : Number(q.amount) / 200),
      0
    );

    const dateSet = new Set((prayers ?? []).map((r) => r.report_date as string));
    let streak = 0;
    for (let i = 0; i < 30; i++) {
      const d = addDaysToReportDate(reportDate, -i);
      if (dateSet.has(d)) streak += 1;
      else if (i > 0) break;
    }

    return {
      prayers_done: todayCount,
      tilawah_juz_total: Math.round(tilawahTotal * 10) / 10,
      fasting_today: (fasting?.status as FastingReport['status'] | undefined) ?? null,
      streak_days: streak,
    };
  },

  async getStudentsProgress(params) {
    const supabase = getSupabaseClient();
    const page = params.page ?? 1;
    const pageSize = params.pageSize ?? 20;
    const offset = (page - 1) * pageSize;

    let seasonStart = params.seasonStartDate;
    if (!seasonStart) {
      const { data: activeSeason } = await supabase
        .from('seasons')
        .select('start_date')
        .eq('is_active', true)
        .limit(1)
        .maybeSingle();
      seasonStart = (activeSeason?.start_date as string | undefined) ?? params.reportDate;
    }

    const { data, error } = await supabase.rpc('get_students_progress_summary', {
      p_wali_id: params.waliId ?? null,
      p_include_all: Boolean(params.includeAllClasses),
      p_class_id: params.classId && params.classId !== 'all' ? params.classId : null,
      p_report_date: params.reportDate,
      p_season_start: seasonStart,
      p_search: params.search?.trim() ?? '',
      p_limit: pageSize,
      p_offset: offset,
    });

    if (error) {
      throw new Error(
        translateSupabaseError(error, 'Gagal memuat ringkasan progres siswa dari server.')
      );
    }

    const rows = (data as Array<Record<string, unknown>>) ?? [];
    const total = rows.length > 0 ? Number(rows[0].total_count ?? rows.length) : 0;

    const items: StudentProgressSummary[] = rows.map((row) => ({
      student_id: row.student_id as string,
      student_name: row.student_name as string,
      nis: (row.nis as string | null) ?? null,
      class_id: (row.class_id as string | null) ?? null,
      class_name: (row.class_name as string | null) ?? '-',
      today_prayers_count: Number(row.today_prayers_count ?? 0),
      today_fasting: (row.today_fasting as FastingReport['status'] | null) ?? null,
      prayer_attendance_pct: Number(row.prayer_attendance_pct ?? 0),
      tilawah_total_juz: Number(row.tilawah_total_juz ?? 0),
      memorization_approved_ayat: Number(row.memorization_approved_ayat ?? 0),
      fasting_full_days: Number(row.fasting_full_days ?? 0),
      streak_days: Number(row.streak_days ?? 0),
    }));

    return { items, total };
  },

  async getWaliRecap({ waliId, includeAllClasses = false, classId, fromDate, toDate }) {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.rpc('get_wali_recap', {
      p_wali_id: waliId,
      p_include_all: Boolean(includeAllClasses),
      p_class_id: classId && classId !== 'all' ? classId : null,
      p_from_date: fromDate,
      p_to_date: toDate,
    });

    if (error) {
      throw new Error(translateSupabaseError(error, 'Gagal memuat rekap ibadah dari server.'));
    }

    const rows = (data as Array<Record<string, unknown>>) ?? [];
    const daysCount =
      rows.length > 0
        ? Number(rows[0].days_count ?? Math.max(1, diffDaysReportDate(fromDate, toDate) + 1))
        : Math.max(1, diffDaysReportDate(fromDate, toDate) + 1);
    const expected = daysCount * 5;

    const studentRows: WaliRecapStudentRow[] = rows.map((row) => ({
      student_id: row.student_id as string,
      student_name: row.student_name as string,
      nis: (row.nis as string | null) ?? null,
      class_id: (row.class_id as string | null) ?? null,
      class_name: (row.class_name as string | null) ?? '-',
      days_count: daysCount,
      prayers_completed: Number(row.prayers_completed ?? 0),
      prayers_expected: expected,
      prayers_jamaah_masjid: Number(row.prayers_jamaah_masjid ?? 0),
      prayers_jamaah_rumah: Number(row.prayers_jamaah_rumah ?? 0),
      prayers_munfarid: Number(row.prayers_munfarid ?? 0),
      prayers_tidak: Number(row.prayers_tidak ?? 0),
      prayer_attendance_pct: Number(row.prayer_attendance_pct ?? 0),
      tilawah_juz: Number(row.tilawah_juz ?? 0),
      memorization_ayat_lancar: Number(row.memorization_ayat_lancar ?? 0),
      fasting_full_days: Number(row.fasting_full_days ?? 0),
      fasting_uzur_days: Number(row.fasting_uzur_days ?? 0),
    }));

    const classGroups = new Map<string, WaliRecapStudentRow[]>();
    studentRows.forEach((row) => {
      const key = row.class_id ?? row.class_name;
      const list = classGroups.get(key) ?? [];
      list.push(row);
      classGroups.set(key, list);
    });

    const classRows: WaliRecapClassRow[] = Array.from(classGroups.entries()).map(([cid, list]) => {
      const count = list.length;
      return {
        class_id: cid,
        class_name: list[0]?.class_name ?? '-',
        student_count: count,
        avg_prayer_attendance_pct: Math.round(
          list.reduce((acc, r) => acc + r.prayer_attendance_pct, 0) / Math.max(1, count)
        ),
        total_prayers_completed: list.reduce((acc, r) => acc + r.prayers_completed, 0),
        total_tilawah_juz:
          Math.round(list.reduce((acc, r) => acc + r.tilawah_juz, 0) * 10) / 10,
        total_memorization_ayat_lancar: list.reduce(
          (acc, r) => acc + r.memorization_ayat_lancar,
          0
        ),
        avg_fasting_full_days:
          Math.round(
            (list.reduce((acc, r) => acc + r.fasting_full_days, 0) / Math.max(1, count)) * 10
          ) / 10,
      };
    });

    return {
      from_date: fromDate,
      to_date: toDate,
      days_count: daysCount,
      students: studentRows,
      classes: classRows,
    };
  },

  async getStudentDetail(studentId) {
    const supabase = getSupabaseClient();
    const [
      { data: profile, error: profErr },
      { data: prayers, error: prayerErr },
      { data: quran, error: quranErr },
      { data: memorizations, error: memoErr },
      { data: fasting, error: fastErr },
      { data: notes, error: notesErr },
    ] = await Promise.all([
      supabase
        .from('profiles')
        .select(PROFILE_WITH_CLASS_COLUMNS)
        .eq('id', studentId)
        .single(),
      supabase
        .from('prayer_reports')
        .select(PRAYER_REPORT_COLUMNS)
        .eq('student_id', studentId)
        .order('report_date', { ascending: false })
        .order('prayer', { ascending: true }),
      supabase
        .from('quran_reports')
        .select(QURAN_REPORT_COLUMNS)
        .eq('student_id', studentId)
        .order('report_date', { ascending: false })
        .order('created_at', { ascending: false }),
      supabase
        .from('memorization_submissions')
        .select(MEMORIZATION_COLUMNS)
        .eq('student_id', studentId)
        .order('report_date', { ascending: false })
        .order('created_at', { ascending: false }),
      supabase
        .from('fasting_reports')
        .select(FASTING_REPORT_COLUMNS)
        .eq('student_id', studentId)
        .order('report_date', { ascending: false }),
      supabase
        .from('student_notes')
        .select(STUDENT_NOTE_COLUMNS)
        .eq('student_id', studentId)
        .order('created_at', { ascending: false }),
    ]);

    if (profErr || !profile) {
      throw new Error(translateSupabaseError(profErr, 'Profil siswa tidak ditemukan.'));
    }
    const detailErr = prayerErr || quranErr || memoErr || fastErr || notesErr;
    if (detailErr) {
      throw new Error(translateSupabaseError(detailErr, 'Gagal memuat detail riwayat siswa.'));
    }

    const rawProfile = profile as unknown as Profile & { classes?: { name?: string } | null };
    return {
      profile: {
        ...rawProfile,
        class_name: rawProfile.class_name ?? rawProfile.classes?.name,
      },
      prayers: (prayers as PrayerReport[]) ?? [],
      quran: ((quran as Array<Record<string, unknown>>) ?? []).map(mapQuranRow),
      memorizations: (memorizations as MemorizationSubmission[]) ?? [],
      fasting: (fasting as FastingReport[]) ?? [],
      notes: (notes as StudentNote[]) ?? [],
    };
  },

  async getStudentProgressAnalytics({
    studentId,
    classId,
    seasonId,
    seasonStartDate,
    todayDate,
  }) {
    const supabase = getSupabaseClient();
    const seasonEndDate = addDaysToReportDate(seasonStartDate, 29);

    const [
      { data: prayerRows, error: prayerErr },
      { data: quranRows, error: quranErr },
      { data: fastingRows, error: fastErr },
      { data: lbSetting, error: lbErr },
    ] = await Promise.all([
      supabase
        .from('prayer_reports')
        .select('report_date, prayer, status')
        .eq('student_id', studentId)
        .eq('season_id', seasonId)
        .order('report_date', { ascending: true }),
      supabase
        .from('quran_reports')
        .select('report_date, unit, amount')
        .eq('student_id', studentId)
        .eq('season_id', seasonId)
        .order('report_date', { ascending: true }),
      supabase
        .from('fasting_reports')
        .select('report_date, status')
        .eq('student_id', studentId)
        .gte('report_date', seasonStartDate)
        .lte('report_date', seasonEndDate)
        .order('report_date', { ascending: true }),
      supabase
        .from('app_settings')
        .select('value')
        .eq('key', 'leaderboard_enabled')
        .maybeSingle(),
    ]);

    if (prayerErr || quranErr || fastErr || lbErr) {
      throw new Error(
        translateSupabaseError(
          prayerErr || quranErr || fastErr || lbErr,
          'Gagal memuat analitik progres siswa.'
        )
      );
    }

    const prayers =
      (prayerRows as Array<{ report_date: string; prayer: PrayerName; status: PrayerStatus }>) ?? [];
    const quran = (quranRows as Array<{ report_date: string; unit: string; amount: number }>) ?? [];
    const fasting =
      (fastingRows as Array<{ report_date: string; status: FastingReport['status'] }>) ?? [];

    const prayersByTime: Record<PrayerName, number> = {
      subuh: 0,
      dzuhur: 0,
      ashar: 0,
      maghrib: 0,
      isya: 0,
    };
    const statusCounts: Record<PrayerStatus, number> = {
      jamaah_masjid: 0,
      jamaah_rumah: 0,
      munfarid: 0,
      tidak: 0,
    };

    const subuhJamaahDates = new Set<string>();
    prayers.forEach((r) => {
      statusCounts[r.status] += 1;
      if (r.status !== 'tidak') prayersByTime[r.prayer] += 1;
      if (
        r.prayer === 'subuh' &&
        (r.status === 'jamaah_masjid' || r.status === 'jamaah_rumah')
      ) {
        subuhJamaahDates.add(r.report_date);
      }
    });

    const totalReportedPrayers = prayers.filter((r) => r.status !== 'tidak').length;
    const elapsedDays = Math.max(1, Math.min(30, diffDaysReportDate(seasonStartDate, todayDate) + 1));
    const attendancePct = Math.min(
      100,
      Math.round((totalReportedPrayers / (elapsedDays * 5)) * 100)
    );

    const toJuz = (unit: string, amount: number) =>
      unit === 'juz' ? Number(amount) : unit === 'halaman' ? Number(amount) / 20 : Number(amount) / 200;

    const totalTilawahJuz =
      Math.round(quran.reduce((acc, q) => acc + toJuz(q.unit, q.amount), 0) * 10) / 10;

    const fullFastingDays = fasting.filter((f) => f.status === 'penuh').length;

    let streakDays = 0;
    for (let i = 0; i < 30; i++) {
      const d = addDaysToReportDate(todayDate, -i);
      const count = prayers.filter((r) => r.report_date === d && r.status !== 'tidak').length;
      if (count > 0) streakDays += 1;
      else if (i > 0) break;
    }

    const calendarDays: StudentCalendarDay[] = [];
    for (let i = 0; i < 30; i++) {
      const date = addDaysToReportDate(seasonStartDate, i);
      const dayPrayers = prayers.filter(
        (r) => r.report_date === date && r.status !== 'tidak'
      ).length;
      const dayFast = fasting.find((f) => f.report_date === date)?.status ?? null;
      const dayTilawah =
        Math.round(
          quran
            .filter((q) => q.report_date === date)
            .reduce((acc, q) => acc + toJuz(q.unit, q.amount), 0) * 10
        ) / 10;

      let state: StudentCalendarDay['state'] = 'upcoming';
      if (date === todayDate) state = 'today';
      else if (date > todayDate) state = 'upcoming';
      else if (dayPrayers >= 5) state = 'full';
      else if (dayPrayers > 0) state = 'partial';
      else state = 'missed';

      calendarDays.push({
        day: i + 1,
        date,
        state,
        prayers_count: dayPrayers,
        fasting_status: dayFast,
        tilawah_juz: dayTilawah,
      });
    }

    const leaderboardEnabled = Boolean(
      (lbSetting?.value as { enabled?: boolean } | undefined)?.enabled
    );
    let classLeaderboard: Array<{
      student_id: string;
      student_name: string;
      score: number;
      prayers_count: number;
      tilawah_juz: number;
    }> = [];

    if (leaderboardEnabled && classId) {
      const { data: classmates } = await supabase
        .from('profiles')
        .select('id, full_name')
        .eq('role', 'siswa')
        .eq('is_active', true)
        .eq('class_id', classId)
        .order('full_name', { ascending: true })
        .limit(40);
      const mateIds = (classmates ?? []).map((c) => c.id as string);
      if (mateIds.length > 0) {
        const [{ data: matePrayers }, { data: mateQuran }] = await Promise.all([
          supabase
            .from('prayer_reports')
            .select('student_id, status')
            .in('student_id', mateIds)
            .eq('season_id', seasonId),
          supabase
            .from('quran_reports')
            .select('student_id, unit, amount')
            .in('student_id', mateIds)
            .eq('season_id', seasonId),
        ]);
        classLeaderboard = (classmates ?? [])
          .map((mate) => {
            const sid = mate.id as string;
            const pCount = (matePrayers ?? []).filter(
              (r) => r.student_id === sid && r.status !== 'tidak'
            ).length;
            const tJuz =
              Math.round(
                (mateQuran ?? [])
                  .filter((q) => q.student_id === sid)
                  .reduce((acc, q) => acc + toJuz(q.unit as string, Number(q.amount)), 0) * 10
              ) / 10;
            return {
              student_id: sid,
              student_name: mate.full_name as string,
              prayers_count: pCount,
              tilawah_juz: tJuz,
              score: Math.round(pCount * 10 + tJuz * 20),
            };
          })
          .sort((a, b) => b.score - a.score)
          .slice(0, 10);
      }
    }

    return {
      prayers_by_time: prayersByTime,
      status_counts: statusCounts,
      attendance_pct: attendancePct,
      total_reported_prayers: totalReportedPrayers,
      subuh_jamaah_days: subuhJamaahDates.size,
      streak_days: streakDays,
      total_tilawah_juz: totalTilawahJuz,
      full_fasting_days: fullFastingDays,
      calendar_days: calendarDays,
      leaderboard_enabled: leaderboardEnabled,
      class_leaderboard: classLeaderboard,
    };
  },

  async addStudentNote(studentId, waliId, note) {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('student_notes')
      .insert({ student_id: studentId, wali_id: waliId, note: note.trim() })
      .select(STUDENT_NOTE_COLUMNS)
      .single();
    if (error || !data) {
      throw new Error(translateSupabaseError(error, 'Gagal menambahkan catatan pembinaan.'));
    }
    return data as StudentNote;
  },

  async sendReminder(studentId, sentBy, kind = 'daily_report') {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('reminders_log')
      .insert({ student_id: studentId, sent_by: sentBy, kind })
      .select(REMINDER_LOG_COLUMNS)
      .single();
    if (error || !data) {
      throw new Error(translateSupabaseError(error, 'Gagal mencatat pengingat.'));
    }
    return data as ReminderLog;
  },
};

export const supabaseAnnouncementService: AnnouncementService = {
  async listAnnouncements(classId) {
    const supabase = getSupabaseClient();
    let query = supabase
      .from('announcements')
      .select(ANNOUNCEMENT_COLUMNS)
      .order('created_at', { ascending: false });
    if (classId) {
      query = query.or(`target_class_id.is.null,target_class_id.eq.${classId}`);
    }
    const { data, error } = await query;
    if (error) {
      throw new Error(translateSupabaseError(error, 'Gagal memuat pengumuman.'));
    }
    return (data as Announcement[]) ?? [];
  },

  async createAnnouncement(input) {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('announcements')
      .insert(input)
      .select(ANNOUNCEMENT_COLUMNS)
      .single();
    if (error || !data) {
      throw new Error(translateSupabaseError(error, 'Gagal membuat pengumuman.'));
    }
    return data as Announcement;
  },

  async deleteAnnouncement(id) {
    const supabase = getSupabaseClient();
    const { error } = await supabase.from('announcements').delete().eq('id', id);
    if (error) {
      throw new Error(translateSupabaseError(error, 'Gagal menghapus pengumuman.'));
    }
  },
};

function mapProfileRow(row: Record<string, unknown>): Profile {
  const cls = row.classes as { name?: string } | null | undefined;
  return {
    id: row.id as string,
    role: row.role as Profile['role'],
    full_name: row.full_name as string,
    nis: (row.nis as string | null) ?? null,
    username: (row.username as string | null) ?? null,
    class_id: (row.class_id as string | null) ?? null,
    wali_id: (row.wali_id as string | null) ?? null,
    is_active: Boolean(row.is_active),
    created_at: row.created_at as string,
    class_name: cls?.name ?? undefined,
  };
}

export const supabaseAdminService: AdminService = {
  async listUsers(params = {}) {
    const supabase = getSupabaseClient();
    const page = params.page ?? 1;
    const pageSize = params.pageSize ?? 25;
    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;

    let query = supabase
      .from('profiles')
      .select(PROFILE_WITH_CLASS_COLUMNS, { count: 'exact' })
      .order('created_at', { ascending: false })
      .range(from, to);

    if (params.role && params.role !== 'all') {
      query = query.eq('role', params.role);
    }
    if (params.classId && params.classId !== 'all') {
      query = query.eq('class_id', params.classId);
    }
    if (params.search?.trim()) {
      const q = params.search.trim();
      query = query.or(`full_name.ilike.%${q}%,nis.ilike.%${q}%,username.ilike.%${q}%`);
    }

    const { data, count, error } = await query;
    if (error) {
      throw new Error(translateSupabaseError(error, 'Gagal memuat daftar pengguna.'));
    }
    const items = ((data as Array<Record<string, unknown>>) ?? []).map(mapProfileRow);
    return { items, total: count ?? 0 };
  },

  async listWaliProfiles() {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('profiles')
      .select(PROFILE_WITH_CLASS_COLUMNS)
      .eq('role', 'wali')
      .eq('is_active', true)
      .order('full_name', { ascending: true });
    if (error) {
      throw new Error(translateSupabaseError(error, 'Gagal memuat daftar wali kelas.'));
    }
    return ((data as Array<Record<string, unknown>>) ?? []).map(mapProfileRow);
  },

  async createUser(input) {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.functions.invoke('admin-create-user', {
      body: {
        action: 'create',
        users: [input],
      },
    });
    if (error) {
      throw new Error(
        translateSupabaseError(error, 'Gagal memanggil Edge Function admin-create-user.')
      );
    }
    const payload = data as {
      results?: Array<{ ok: boolean; error?: string; profile?: Record<string, unknown>; id?: string }>;
      error?: string;
    };
    if (payload.error) {
      throw new Error(translateSupabaseError(payload.error, 'Gagal membuat akun pengguna.'));
    }
    const first = payload.results?.[0];
    if (!first?.ok || !first.id) {
      throw new Error(
        translateSupabaseError(first?.error, 'Gagal membuat akun pengguna.')
      );
    }
    if (first.profile) return mapProfileRow(first.profile);

    const { data: prof, error: profErr } = await supabase
      .from('profiles')
      .select(PROFILE_WITH_CLASS_COLUMNS)
      .eq('id', first.id)
      .single();
    if (profErr || !prof) {
      throw new Error(
        translateSupabaseError(profErr, 'Akun dibuat, namun gagal memuat profil terbaru.')
      );
    }
    return mapProfileRow(prof as Record<string, unknown>);
  },

  async createUsersBulk(users) {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.functions.invoke('admin-create-user', {
      body: {
        action: 'create',
        users,
      },
    });
    if (error) {
      throw new Error(
        translateSupabaseError(error, 'Gagal memanggil Edge Function impor pengguna.')
      );
    }
    const payload = data as {
      results?: Array<{ identifier: string; full_name?: string; ok: boolean; error?: string }>;
      error?: string;
    };
    if (payload.error) {
      throw new Error(translateSupabaseError(payload.error, 'Gagal mengimpor pengguna.'));
    }
    const rows = payload.results ?? [];
    const results: AdminBulkImportResult['results'] = rows.map((r, idx) => ({
      identifier: r.identifier,
      full_name: r.full_name ?? users[idx]?.full_name ?? r.identifier,
      ok: r.ok,
      error: r.error ? translateSupabaseError(r.error, r.error) : undefined,
    }));
    const successCount = results.filter((r) => r.ok).length;
    return {
      successCount,
      failedCount: results.length - successCount,
      results,
    };
  },

  async updateUser(input) {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.functions.invoke('admin-create-user', {
      body: {
        action: 'update',
        user: input,
      },
    });
    if (error) {
      throw new Error(
        translateSupabaseError(error, 'Gagal memperbarui pengguna melalui Edge Function.')
      );
    }
    const payload = data as { ok?: boolean; error?: string; profile?: Record<string, unknown> };
    if (!payload.ok) {
      throw new Error(translateSupabaseError(payload.error, 'Gagal memperbarui data pengguna.'));
    }
    if (payload.profile) return mapProfileRow(payload.profile);

    const { data: prof, error: fetchErr } = await supabase
      .from('profiles')
      .select(PROFILE_WITH_CLASS_COLUMNS)
      .eq('id', input.id)
      .single();
    if (fetchErr || !prof) {
      throw new Error(translateSupabaseError(fetchErr, 'Gagal memuat ulang profil pengguna.'));
    }
    return mapProfileRow(prof as Record<string, unknown>);
  },

  async resetUserPassword(userId, newPassword) {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.functions.invoke('admin-create-user', {
      body: {
        action: 'reset_password',
        user_id: userId,
        new_password: newPassword,
      },
    });
    if (error) {
      throw new Error(translateSupabaseError(error, 'Gagal mengatur ulang kata sandi.'));
    }
    const payload = data as { ok?: boolean; error?: string };
    if (!payload.ok) {
      throw new Error(
        translateSupabaseError(payload.error, 'Gagal mengatur ulang kata sandi pengguna.')
      );
    }
  },

  async listClasses() {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('classes')
      .select(CLASS_COLUMNS)
      .order('name', { ascending: true });
    if (error) {
      throw new Error(translateSupabaseError(error, 'Gagal memuat daftar kelas.'));
    }
    return (data as SchoolClass[]) ?? [];
  },

  async createClass(input) {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('classes')
      .insert({ name: input.name.trim(), grade: input.grade.trim() })
      .select(CLASS_COLUMNS)
      .single();
    if (error || !data) {
      throw new Error(translateSupabaseError(error, 'Gagal menambah kelas.'));
    }
    return data as SchoolClass;
  },

  async updateClass(id, input) {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('classes')
      .update({ name: input.name.trim(), grade: input.grade.trim() })
      .eq('id', id)
      .select(CLASS_COLUMNS)
      .single();
    if (error || !data) {
      throw new Error(translateSupabaseError(error, 'Gagal memperbarui kelas.'));
    }
    return data as SchoolClass;
  },

  async deleteClass(id) {
    const supabase = getSupabaseClient();
    const { error } = await supabase.from('classes').delete().eq('id', id);
    if (error) {
      throw new Error(translateSupabaseError(error, 'Gagal menghapus kelas.'));
    }
  },

  async listSeasons() {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('seasons')
      .select(SEASON_COLUMNS)
      .order('start_date', { ascending: false });
    if (error) {
      throw new Error(translateSupabaseError(error, 'Gagal memuat daftar musim Ramadhan.'));
    }
    return (data as Season[]) ?? [];
  },

  async getSetting<K extends AppSettingKey>(key: K): Promise<AppSettingsMap[K]> {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('app_settings')
      .select('value')
      .eq('key', key)
      .single();
    if (error || !data) {
      throw new Error(translateSupabaseError(error, `Gagal memuat pengaturan ${key}.`));
    }
    return data.value as AppSettingsMap[K];
  },

  async updateSetting<K extends AppSettingKey>(key: K, value: AppSettingsMap[K]) {
    const supabase = getSupabaseClient();
    const { error } = await supabase.from('app_settings').upsert({ key, value });
    if (error) {
      throw new Error(translateSupabaseError(error, `Gagal menyimpan pengaturan ${key}.`));
    }
  },

  async getDefaultTarget() {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('targets')
      .select(TARGET_COLUMNS)
      .is('student_id', null)
      .limit(1)
      .maybeSingle();
    if (error) {
      throw new Error(translateSupabaseError(error, 'Gagal memuat target default.'));
    }
    return data
      ? mapTargetRow(data as unknown as Record<string, unknown>)
      : {
          id: 'target-default',
          student_id: null,
          daily_tilawah_juz: 1,
          hafalan_target_ayat: 30,
        };
  },

  async updateDefaultTarget(input) {
    const supabase = getSupabaseClient();
    const existing = await this.getDefaultTarget();
    if (existing.id && existing.id !== 'target-default') {
      const { data, error } = await supabase
        .from('targets')
        .update({
          daily_tilawah_juz: input.daily_tilawah_juz,
          hafalan_target_ayat: input.hafalan_target_ayat,
        })
        .eq('id', existing.id)
        .select(TARGET_COLUMNS)
        .single();
      if (error || !data) {
        throw new Error(translateSupabaseError(error, 'Gagal memperbarui target default.'));
      }
      return mapTargetRow(data as unknown as Record<string, unknown>);
    }
    const { data, error } = await supabase
      .from('targets')
      .insert({
        student_id: null,
        daily_tilawah_juz: input.daily_tilawah_juz,
        hafalan_target_ayat: input.hafalan_target_ayat,
      })
      .select(TARGET_COLUMNS)
      .single();
    if (error || !data) {
      throw new Error(translateSupabaseError(error, 'Gagal menyimpan target default.'));
    }
    return mapTargetRow(data as unknown as Record<string, unknown>);
  },

  async toggleUserActive(userId, isActive) {
    const supabase = getSupabaseClient();
    const { error } = await supabase
      .from('profiles')
      .update({ is_active: isActive })
      .eq('id', userId);
    if (error) {
      throw new Error(translateSupabaseError(error, 'Gagal memperbarui status pengguna.'));
    }
  },

  async assignStudentWali(studentId, waliId) {
    const supabase = getSupabaseClient();
    const { error } = await supabase
      .from('profiles')
      .update({ wali_id: waliId })
      .eq('id', studentId);
    if (error) {
      throw new Error(translateSupabaseError(error, 'Gagal menetapkan wali siswa.'));
    }
  },

  async bulkAssignStudentsWali(studentIds, waliId) {
    if (studentIds.length === 0) return 0;
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('profiles')
      .update({ wali_id: waliId })
      .in('id', studentIds)
      .eq('role', 'siswa')
      .select('id');
    if (error) {
      throw new Error(translateSupabaseError(error, 'Gagal menetapkan wali secara massal.'));
    }
    return (data ?? []).length;
  },

  async assignClassWali(classId, waliId) {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('profiles')
      .update({ wali_id: waliId })
      .eq('class_id', classId)
      .eq('role', 'siswa')
      .select('id');
    if (error) {
      throw new Error(
        translateSupabaseError(error, 'Gagal menetapkan wali untuk seluruh siswa kelas.')
      );
    }
    return (data ?? []).length;
  },

  async createSeason(input) {
    const supabase = getSupabaseClient();
    if (input.is_active) {
      const { error: resetErr } = await supabase
        .from('seasons')
        .update({ is_active: false })
        .eq('is_active', true);
      if (resetErr) {
        throw new Error(
          translateSupabaseError(resetErr, 'Gagal menonaktifkan musim Ramadhan sebelumnya.')
        );
      }
    }
    const { data, error } = await supabase
      .from('seasons')
      .insert(input)
      .select(SEASON_COLUMNS)
      .single();
    if (error || !data) {
      throw new Error(translateSupabaseError(error, 'Gagal membuat musim Ramadhan baru.'));
    }
    return data as Season;
  },

  async updateSeason(id, input) {
    const supabase = getSupabaseClient();
    if (input.is_active) {
      const { error: resetErr } = await supabase
        .from('seasons')
        .update({ is_active: false })
        .neq('id', id)
        .eq('is_active', true);
      if (resetErr) {
        throw new Error(
          translateSupabaseError(resetErr, 'Gagal menonaktifkan musim Ramadhan sebelumnya.')
        );
      }
    }
    const { data, error } = await supabase
      .from('seasons')
      .update(input)
      .eq('id', id)
      .select(SEASON_COLUMNS)
      .single();
    if (error || !data) {
      throw new Error(translateSupabaseError(error, 'Gagal memperbarui musim Ramadhan.'));
    }
    return data as Season;
  },

  async setActiveSeason(seasonId) {
    const supabase = getSupabaseClient();
    const { error: resetErr } = await supabase
      .from('seasons')
      .update({ is_active: false })
      .neq('id', seasonId)
      .eq('is_active', true);
    if (resetErr) {
      throw new Error(
        translateSupabaseError(resetErr, 'Gagal menonaktifkan musim Ramadhan lainnya.')
      );
    }
    const { error } = await supabase
      .from('seasons')
      .update({ is_active: true })
      .eq('id', seasonId);
    if (error) {
      throw new Error(translateSupabaseError(error, 'Gagal mengaktifkan musim Ramadhan.'));
    }
  },
};

async function fetchAllPaged<T>(
  table: string,
  columns: string,
  orderColumn: string,
  dateFilter?: { from: string; to: string },
  onBatch?: (fetchedCount: number) => void
): Promise<T[]> {
  const supabase = getSupabaseClient();
  const pageSize = 1000;
  let offset = 0;
  const all: T[] = [];

  while (true) {
    let query = supabase
      .from(table)
      .select(columns)
      .order(orderColumn, { ascending: true })
      .order('id', { ascending: true })
      .range(offset, offset + pageSize - 1);
    if (dateFilter) {
      query = query.gte('report_date', dateFilter.from).lte('report_date', dateFilter.to);
    }
    const { data, error } = await query;
    if (error) {
      throw new Error(translateSupabaseError(error, `Gagal mengekspor tabel ${table}.`));
    }
    const rows = (data as T[]) ?? [];
    all.push(...rows);
    onBatch?.(all.length);
    if (rows.length < pageSize) break;
    offset += pageSize;
  }

  return all;
}

function rowsToCsv(rows: Record<string, unknown>[], fallbackHeaders: string[]): string {
  const headers = rows.length > 0 ? Object.keys(rows[0]) : fallbackHeaders;
  const esc = (v: unknown): string => {
    const raw = v === null || v === undefined ? '' : String(v);
    // Cegah formula injection di Excel/Sheets: sel teks berawalan = + - @ tab CR diberi awalan '
    const str =
      typeof v === 'string' && /^[=+\-@\t\r]/.test(raw) && !/^-?\d+(\.\d+)?$/.test(raw)
        ? `'${raw}`
        : raw;
    return str.includes(',') || str.includes('"') || str.includes('\n')
      ? `"${str.replace(/"/g, '""')}"`
      : str;
  };
  const lines = [
    headers.join(','),
    ...rows.map((r) => headers.map((h) => esc(r[h])).join(',')),
  ];
  return '\uFEFF' + lines.join('\r\n');
}

export const supabaseExportService: ExportService = {
  async getExportLogs() {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('export_logs')
      .select(EXPORT_LOG_COLUMNS)
      .order('created_at', { ascending: false })
      .limit(30);
    if (error) {
      throw new Error(translateSupabaseError(error, 'Gagal memuat riwayat ekspor.'));
    }
    return (data as ExportLog[]) ?? [];
  },

  async getWeeklyExportStatus(todayDate) {
    const supabase = getSupabaseClient();
    const [{ data: settingRow, error: settingErr }, logs] = await Promise.all([
      supabase
        .from('app_settings')
        .select('value')
        .eq('key', 'export_schedule')
        .maybeSingle(),
      this.getExportLogs(),
    ]);

    if (settingErr) {
      throw new Error(translateSupabaseError(settingErr, 'Gagal memuat jadwal ekspor mingguan.'));
    }

    const schedule: ExportScheduleSetting = (settingRow?.value as ExportScheduleSetting | undefined) ?? {
      day_of_week: 1,
      time: '08:00',
    };

    return evaluateWeeklyExportStatus(todayDate, schedule, logs);
  },

  async isWeeklyExportOverdue(todayDate) {
    const status = await this.getWeeklyExportStatus(todayDate);
    return status.overdue;
  },

  async generateZipExport({ exportedBy, rangeFrom, rangeTo, onProgress }) {
    const totalSteps = 7;
    const emit = (stepIdx: number, stepLabel: string) => {
      onProgress?.({
        step: stepLabel,
        current: stepIdx,
        total: totalSteps,
        percent: Math.min(99, Math.round((stepIdx / totalSteps) * 100)),
      });
    };

    emit(0, 'Mengambil prayer_reports (per 1000 baris)...');
    const prayers = await fetchAllPaged<Record<string, unknown>>(
      'prayer_reports',
      'id, student_id, season_id, report_date, prayer, status, absence_reason, imam_name, photo_required, review_status, reviewed_by, reviewed_at, reviewer_note, created_at',
      'report_date',
      { from: rangeFrom, to: rangeTo }
    );

    emit(1, 'Mengambil sunnah_reports (per 1000 baris)...');
    const sunnah = await fetchAllPaged<Record<string, unknown>>(
      'sunnah_reports',
      'id, student_id, report_date, type, done',
      'report_date',
      { from: rangeFrom, to: rangeTo }
    );

    emit(2, 'Mengambil quran_reports (per 1000 baris)...');
    const quran = await fetchAllPaged<Record<string, unknown>>(
      'quran_reports',
      'id, student_id, season_id, report_date, unit, amount, surah_from, ayah_from, surah_to, ayah_to, note, created_at',
      'report_date',
      { from: rangeFrom, to: rangeTo }
    );

    emit(3, 'Mengambil memorization_submissions (per 1000 baris)...');
    const memo = await fetchAllPaged<Record<string, unknown>>(
      'memorization_submissions',
      'id, student_id, season_id, report_date, surah_no, ayah_from, ayah_to, duration_sec, review_status, grade, reviewer_note, reviewed_by, reviewed_at, created_at',
      'report_date',
      { from: rangeFrom, to: rangeTo }
    );

    emit(4, 'Mengambil fasting_reports (per 1000 baris)...');
    const fasting = await fetchAllPaged<Record<string, unknown>>(
      'fasting_reports',
      'id, student_id, report_date, status, reason',
      'report_date',
      { from: rangeFrom, to: rangeTo }
    );

    emit(5, 'Mengambil student_notes (per 1000 baris)...');
    const notes = await fetchAllPaged<Record<string, unknown>>(
      'student_notes',
      'id, student_id, wali_id, note, created_at',
      'created_at'
    );

    emit(6, 'Mengambil ringkasan profil siswa (per 1000 baris)...');
    const profiles = await fetchAllPaged<Record<string, unknown>>(
      'profiles',
      'id, role, full_name, nis, class_id, wali_id, is_active, created_at',
      'full_name'
    );

    const waliNameMap = new Map<string, string>();
    profiles.forEach((p) => {
      if (p.role === 'wali') {
        waliNameMap.set(p.id as string, p.full_name as string);
      }
    });

    const supabase = getSupabaseClient();
    const { data: clsData, error: clsErr } = await supabase
      .from('classes')
      .select('id, name')
      .order('name', { ascending: true });
    if (clsErr) {
      throw new Error(translateSupabaseError(clsErr, 'Gagal memuat data kelas untuk ekspor.'));
    }
    const classMap = new Map<string, string>();
    ((clsData as Array<{ id: string; name: string }>) ?? []).forEach((c) => {
      classMap.set(c.id, c.name);
    });

    const studentRows = profiles
      .filter((s) => s.role === 'siswa')
      .map((s) => ({
        id: s.id,
        full_name: s.full_name,
        nis: s.nis ?? '',
        class_name: s.class_id ? classMap.get(s.class_id as string) ?? '' : '',
        wali_name: s.wali_id ? waliNameMap.get(s.wali_id as string) ?? '' : '',
        is_active: s.is_active ? 'aktif' : 'nonaktif',
      }));

    // Tanpa foto dan audio
    const files: Record<string, Uint8Array> = {
      'students_summary.csv': strToU8(
        rowsToCsv(studentRows, ['id', 'full_name', 'nis', 'class_name', 'wali_name', 'is_active'])
      ),
      'prayer_reports.csv': strToU8(
        rowsToCsv(prayers, [
          'id',
          'student_id',
          'season_id',
          'report_date',
          'prayer',
          'status',
          'absence_reason',
          'imam_name',
          'photo_required',
          'review_status',
          'reviewed_by',
          'reviewed_at',
          'reviewer_note',
          'created_at',
        ])
      ),
      'sunnah_reports.csv': strToU8(
        rowsToCsv(sunnah, ['id', 'student_id', 'report_date', 'type', 'done'])
      ),
      'quran_reports.csv': strToU8(
        rowsToCsv(quran, [
          'id',
          'student_id',
          'season_id',
          'report_date',
          'unit',
          'amount',
          'surah_from',
          'ayah_from',
          'surah_to',
          'ayah_to',
          'note',
          'created_at',
        ])
      ),
      'memorization_submissions.csv': strToU8(
        rowsToCsv(memo, [
          'id',
          'student_id',
          'season_id',
          'report_date',
          'surah_no',
          'ayah_from',
          'ayah_to',
          'duration_sec',
          'review_status',
          'grade',
          'reviewer_note',
          'reviewed_by',
          'reviewed_at',
          'created_at',
        ])
      ),
      'fasting_reports.csv': strToU8(
        rowsToCsv(fasting, ['id', 'student_id', 'report_date', 'status', 'reason'])
      ),
      'student_notes.csv': strToU8(
        rowsToCsv(notes, ['id', 'student_id', 'wali_id', 'note', 'created_at'])
      ),
    };

    const zipped = zipSync(files);
    const blob = new Blob([new Uint8Array(zipped)], { type: 'application/zip' });
    const rowCount =
      prayers.length +
      sunnah.length +
      quran.length +
      memo.length +
      fasting.length +
      notes.length +
      studentRows.length;

    const { data: logRow, error } = await supabase
      .from('export_logs')
      .insert({
        exported_by: exportedBy,
        range_from: rangeFrom,
        range_to: rangeTo,
        tables: Object.keys(files),
        row_count: rowCount,
      })
      .select(EXPORT_LOG_COLUMNS)
      .single();

    if (error || !logRow) {
      throw new Error(translateSupabaseError(error, 'Gagal mencatat log ekspor.'));
    }

    onProgress?.({
      step: 'Ekspor ZIP selesai!',
      current: totalSteps,
      total: totalSteps,
      percent: 100,
    });

    return {
      blob,
      filename: `jurnal-ramadhan_${rangeFrom}_sd_${rangeTo}.zip`,
      log: logRow as ExportLog,
    };
  },
};
