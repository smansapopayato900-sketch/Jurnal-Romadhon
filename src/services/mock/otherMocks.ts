import { zipSync, strToU8 } from 'fflate';
import { addDaysToReportDate, diffDaysReportDate } from '../../lib/dates';
import { evaluateWeeklyExportStatus } from '../../lib/exportSchedule';
import {
  addOfflineConflict,
  enqueueOfflineMemorization,
  listOfflineMemorizations,
  removeOfflineMemorization,
} from '../../lib/offlineQueue';
import {
  AdminBulkImportResult,
  MemorizationSubmission,
  OfflineSyncResult,
  PrayerName,
  PrayerStatus,
  Profile,
  StudentAttentionItem,
  StudentCalendarDay,
  StudentProgressSummary,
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
import { getMockDb, saveMockDb } from './mockDb';
import { mockStorageService } from './prayerMock';

export const mockQuranReportService: QuranReportService = {
  async getStudentTarget(studentId) {
    const db = getMockDb();
    const specific = db.targets.find((t) => t.student_id === studentId);
    if (specific) return specific;
    const globalTarget = db.targets.find((t) => t.student_id === null);
    return (
      globalTarget ?? {
        id: 'target-default',
        student_id: null,
        daily_tilawah_juz: 1,
        hafalan_target_ayat: 30,
      }
    );
  },

  async getStudentQuranReports(studentId, seasonId) {
    return getMockDb()
      .quran_reports.filter((q) => q.student_id === studentId && q.season_id === seasonId)
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
  },

  async addQuranReport(input) {
    const db = getMockDb();
    const item = {
      id: `qr-${Date.now()}`,
      ...input,
      created_at: new Date().toISOString(),
    };
    db.quran_reports.unshift(item);
    saveMockDb(db);
    return item;
  },
};

export const mockMemorizationService: MemorizationService = {
  async getStudentSubmissions(studentId, seasonId) {
    const db = getMockDb();
    const serverRows = db.memorization_submissions.filter(
      (m) => m.student_id === studentId && m.season_id === seasonId
    );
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
    const db = getMockDb();
    const id =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `mem-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      const queuedAt = new Date().toISOString();
      await enqueueOfflineMemorization({
        id,
        student_id: input.student_id,
        season_id: input.season_id,
        report_date: input.report_date,
        surah_no: input.surah_no,
        ayah_from: input.ayah_from,
        ayah_to: input.ayah_to,
        duration_sec: input.duration_sec,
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
        duration_sec: input.duration_sec,
        review_status: 'menunggu' as const,
        grade: null,
        reviewer_note: null,
        reviewed_by: null,
        reviewed_at: null,
        created_at: queuedAt,
        queued_offline: true,
      };
    }

    const path = `${input.student_id}/${input.report_date}/${id}.webm`;
    await mockStorageService.uploadProof('voice-notes', path, input.audio_blob);
    const stu = db.profiles.find((p) => p.id === input.student_id);
    const item: MemorizationSubmission = {
      id,
      student_id: input.student_id,
      season_id: input.season_id,
      report_date: input.report_date,
      surah_no: input.surah_no,
      ayah_from: input.ayah_from,
      ayah_to: input.ayah_to,
      audio_path: path,
      audio_deleted_at: null,
      duration_sec: input.duration_sec,
      review_status: 'menunggu',
      grade: null,
      reviewer_note: null,
      reviewed_by: null,
      reviewed_at: null,
      created_at: new Date().toISOString(),
      student_name: stu?.full_name,
      class_name: stu?.class_name,
    };
    db.memorization_submissions.unshift(item);
    saveMockDb(db);
    return item;
  },

  async syncOfflineSubmissions(): Promise<OfflineSyncResult> {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      return { syncedCount: 0, conflictCount: 0, failedCount: 0 };
    }
    const items = await listOfflineMemorizations();
    let syncedCount = 0;
    let conflictCount = 0;
    let failedCount = 0;

    for (const item of items) {
      try {
        const db = getMockDb();
        const existing = db.memorization_submissions.find((m) => m.id === item.id);
        if (existing && existing.review_status === 'dinilai') {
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

        const path = `${item.student_id}/${item.report_date}/${item.id}.webm`;
        await mockStorageService.uploadProof('voice-notes', path, item.audio_blob);
        const stu = db.profiles.find((p) => p.id === item.student_id);
        const saved: MemorizationSubmission = {
          id: item.id,
          student_id: item.student_id,
          season_id: item.season_id,
          report_date: item.report_date,
          surah_no: item.surah_no,
          ayah_from: item.ayah_from,
          ayah_to: item.ayah_to,
          audio_path: path,
          audio_deleted_at: null,
          duration_sec: item.duration_sec,
          review_status: 'menunggu',
          grade: null,
          reviewer_note: null,
          reviewed_by: null,
          reviewed_at: null,
          created_at: item.queued_at,
          student_name: stu?.full_name,
          class_name: stu?.class_name,
        };
        if (!existing) {
          db.memorization_submissions.unshift(saved);
          saveMockDb(db);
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

export const mockFastingService: FastingService = {
  async getStudentFastingRange(studentId, fromDate, toDate) {
    return getMockDb().fasting_reports.filter(
      (f) => f.student_id === studentId && f.report_date >= fromDate && f.report_date <= toDate
    );
  },

  async upsertFasting(input) {
    const db = getMockDb();
    const existing = db.fasting_reports.find(
      (f) => f.student_id === input.student_id && f.report_date === input.report_date
    );
    if (existing) {
      existing.status = input.status;
      existing.reason = input.reason;
      saveMockDb(db);
      return existing;
    }
    const created = {
      id: `fast-${Date.now()}`,
      ...input,
    };
    db.fasting_reports.push(created);
    saveMockDb(db);
    return created;
  },
};

export const mockStatsService: StatsService = {
  async getWaliDashboardStats(waliId, reportDate, includeAllClasses = false) {
    const db = getMockDb();
    const students = db.profiles.filter(
      (p) => p.role === 'siswa' && p.is_active && (includeAllClasses || p.wali_id === waliId)
    );
    const stuIds = new Set(students.map((s) => s.id));
    const todayReports = db.prayer_reports.filter(
      (r) => stuIds.has(r.student_id) && r.report_date === reportDate
    );
    const reportedSet = new Set(todayReports.map((r) => r.student_id));
    const pendingReviews = db.prayer_reports.filter(
      (r) => stuIds.has(r.student_id) && r.review_status === 'menunggu'
    ).length;
    const pendingMemorizations = db.memorization_submissions.filter(
      (m) => stuIds.has(m.student_id) && m.review_status === 'menunggu'
    ).length;
    const fullFastingToday = db.fasting_reports.filter(
      (f) => stuIds.has(f.student_id) && f.report_date === reportDate && f.status === 'penuh'
    ).length;

    const jamaahByPrayer: Record<PrayerName, number> = {
      subuh: 0,
      dzuhur: 0,
      ashar: 0,
      maghrib: 0,
      isya: 0,
    };
    todayReports.forEach((r) => {
      if (r.status === 'jamaah_masjid' || r.status === 'jamaah_rumah') {
        jamaahByPrayer[r.prayer] += 1;
      }
    });

    const totalStu = Math.max(1, students.length);
    const completionPct = Math.round((reportedSet.size / totalStu) * 100);

    return {
      total_students: students.length,
      reported_today: reportedSet.size,
      pending_reviews: pendingReviews,
      pending_memorizations: pendingMemorizations,
      full_fasting_today: fullFastingToday,
      report_completion_pct: completionPct,
      jamaah_by_prayer: jamaahByPrayer,
      ramadhan_targets: {
        sholat_pct: Math.min(100, Math.round((todayReports.length / (totalStu * 3)) * 100)),
        tilawah_pct: 74,
        hafalan_pct: 62,
        puasa_pct: Math.round((fullFastingToday / totalStu) * 100),
      },
    };
  },

  async getStudentsAttention(waliId, reportDate, includeAllClasses = false) {
    const db = getMockDb();
    const students = db.profiles.filter(
      (p) => p.role === 'siswa' && p.is_active && (includeAllClasses || p.wali_id === waliId)
    );
    const list: StudentAttentionItem[] = [];
    for (const stu of students) {
      const stuReports = db.prayer_reports
        .filter((r) => r.student_id === stu.id)
        .sort((a, b) => b.report_date.localeCompare(a.report_date));
      const todayCount = stuReports.filter((r) => r.report_date === reportDate).length;
      if (todayCount === 0) {
        const lastDate = stuReports[0]?.report_date ?? null;
        const missingDays = lastDate ? Math.max(1, diffDaysReportDate(lastDate, reportDate)) : 3;
        list.push({
          student_id: stu.id,
          student_name: stu.full_name,
          class_name: stu.class_name ?? '-',
          nis: stu.nis,
          missing_days: missingDays,
          last_report_date: lastDate,
          reason:
            missingDays > 1
              ? `Belum melapor selama ${missingDays} hari terakhir`
              : 'Belum ada laporan hari ini',
        });
      }
    }
    return list;
  },

  async getRamadhanDayStrip(seasonStartDate, todayDate, studentId) {
    const db = getMockDb();
    const result: Array<{ day: number; date: string; state: 'done' | 'today' | 'upcoming' }> = [];
    for (let i = 0; i < 30; i++) {
      const date = addDaysToReportDate(seasonStartDate, i);
      if (date === todayDate) {
        result.push({ day: i + 1, date, state: 'today' });
      } else if (date > todayDate) {
        result.push({ day: i + 1, date, state: 'upcoming' });
      } else {
        const hasAny = studentId
          ? db.prayer_reports.some((r) => r.student_id === studentId && r.report_date === date)
          : true;
        result.push({ day: i + 1, date, state: hasAny ? 'done' : 'upcoming' });
      }
    }
    return result;
  },

  async getStudentHomeSummary(studentId, reportDate) {
    const db = getMockDb();
    const todayPrayers = db.prayer_reports.filter(
      (r) => r.student_id === studentId && r.report_date === reportDate && r.status !== 'tidak'
    );
    const tilawahTotal = db.quran_reports
      .filter((q) => q.student_id === studentId)
      .reduce((acc, q) => acc + (q.unit === 'juz' ? q.amount : q.unit === 'halaman' ? q.amount / 20 : q.amount / 200), 0);
    const fasting = db.fasting_reports.find(
      (f) => f.student_id === studentId && f.report_date === reportDate
    );

    let streak = 0;
    for (let i = 0; i < 30; i++) {
      const d = addDaysToReportDate(reportDate, -i);
      const count = db.prayer_reports.filter(
        (r) => r.student_id === studentId && r.report_date === d
      ).length;
      if (count > 0) streak += 1;
      else if (i > 0) break;
    }

    return {
      prayers_done: todayPrayers.length,
      tilawah_juz_total: Math.round(tilawahTotal * 10) / 10,
      fasting_today: fasting?.status ?? null,
      streak_days: streak,
    };
  },

  async getStudentsProgress(params) {
    const db = getMockDb();
    const activeSeason = db.seasons.find((s) => s.is_active) ?? db.seasons[0];
    const seasonStart = params.seasonStartDate ?? activeSeason?.start_date ?? params.reportDate;
    const elapsedDays = Math.max(1, Math.min(30, diffDaysReportDate(seasonStart, params.reportDate) + 1));

    const q = params.search?.trim().toLowerCase() ?? '';
    const students = db.profiles.filter((p) => {
      if (p.role !== 'siswa' || !p.is_active) return false;
      if (!params.includeAllClasses && params.waliId && p.wali_id !== params.waliId) return false;
      if (params.classId && params.classId !== 'all' && p.class_id !== params.classId) return false;
      if (!q) return true;
      return (
        p.full_name.toLowerCase().includes(q) ||
        (p.nis ?? '').toLowerCase().includes(q) ||
        (p.class_name ?? '').toLowerCase().includes(q)
      );
    });

    const toJuz = (unit: string, amount: number) =>
      unit === 'juz' ? amount : unit === 'halaman' ? amount / 20 : amount / 200;

    const summaries: StudentProgressSummary[] = students
      .map((s) => {
        const reports = db.prayer_reports.filter(
          (r) =>
            r.student_id === s.id &&
            r.report_date >= seasonStart &&
            r.report_date <= params.reportDate &&
            r.status !== 'tidak'
        );
        const todayCount = reports.filter((r) => r.report_date === params.reportDate).length;
        const todayFast =
          db.fasting_reports.find(
            (f) => f.student_id === s.id && f.report_date === params.reportDate
          )?.status ?? null;
        const tilawahJuz = db.quran_reports
          .filter(
            (qr) =>
              qr.student_id === s.id &&
              qr.report_date >= seasonStart &&
              qr.report_date <= params.reportDate
          )
          .reduce((acc, qr) => acc + toJuz(qr.unit, qr.amount), 0);
        const memoAyat = db.memorization_submissions
          .filter(
            (m) =>
              m.student_id === s.id && m.review_status === 'dinilai' && m.grade === 'lancar'
          )
          .reduce((acc, m) => acc + (m.ayah_to - m.ayah_from + 1), 0);
        const fastDays = db.fasting_reports.filter(
          (f) =>
            f.student_id === s.id &&
            f.report_date >= seasonStart &&
            f.report_date <= params.reportDate &&
            f.status === 'penuh'
        ).length;

        let streak = 0;
        for (let i = 0; i < 30; i++) {
          const d = addDaysToReportDate(params.reportDate, -i);
          const hasDay = reports.some((r) => r.report_date === d);
          if (hasDay) streak += 1;
          else if (i > 0) break;
        }

        return {
          student_id: s.id,
          student_name: s.full_name,
          nis: s.nis,
          class_id: s.class_id,
          class_name: s.class_name ?? '-',
          today_prayers_count: todayCount,
          today_fasting: todayFast,
          prayer_attendance_pct: Math.min(
            100,
            Math.round((reports.length / (elapsedDays * 5)) * 100)
          ),
          tilawah_total_juz: Math.round(tilawahJuz * 10) / 10,
          memorization_approved_ayat: memoAyat,
          fasting_full_days: fastDays,
          streak_days: streak,
        };
      })
      .sort((a, b) => a.student_name.localeCompare(b.student_name));

    const page = params.page ?? 1;
    const pageSize = params.pageSize ?? 20;
    const start = (page - 1) * pageSize;
    return { items: summaries.slice(start, start + pageSize), total: summaries.length };
  },

  async getWaliRecap({ waliId, includeAllClasses = false, classId, fromDate, toDate }) {
    const db = getMockDb();
    const daysCount = Math.max(1, diffDaysReportDate(fromDate, toDate) + 1);
    const toJuz = (unit: string, amount: number) =>
      unit === 'juz' ? amount : unit === 'halaman' ? amount / 20 : amount / 200;

    const students = db.profiles
      .filter((p) => {
        if (p.role !== 'siswa' || !p.is_active) return false;
        if (!includeAllClasses && p.wali_id !== waliId) return false;
        if (classId && classId !== 'all' && p.class_id !== classId) return false;
        return true;
      })
      .sort((a, b) => (a.class_name ?? '').localeCompare(b.class_name ?? '') || a.full_name.localeCompare(b.full_name));

    const studentRows: WaliRecapStudentRow[] = students.map((stu) => {
      const prayers = db.prayer_reports.filter(
        (r) => r.student_id === stu.id && r.report_date >= fromDate && r.report_date <= toDate
      );
      const masjid = prayers.filter((r) => r.status === 'jamaah_masjid').length;
      const rumah = prayers.filter((r) => r.status === 'jamaah_rumah').length;
      const munfarid = prayers.filter((r) => r.status === 'munfarid').length;
      const tidak = prayers.filter((r) => r.status === 'tidak').length;
      const completed = masjid + rumah + munfarid;
      const expected = daysCount * 5;

      const tilawahJuz =
        Math.round(
          db.quran_reports
            .filter(
              (q) => q.student_id === stu.id && q.report_date >= fromDate && q.report_date <= toDate
            )
            .reduce((acc, q) => acc + toJuz(q.unit, q.amount), 0) * 10
        ) / 10;

      const memoAyat = db.memorization_submissions
        .filter(
          (m) =>
            m.student_id === stu.id &&
            m.report_date >= fromDate &&
            m.report_date <= toDate &&
            m.review_status === 'dinilai' &&
            m.grade === 'lancar'
        )
        .reduce((acc, m) => acc + (m.ayah_to - m.ayah_from + 1), 0);

      const fastRange = db.fasting_reports.filter(
        (f) => f.student_id === stu.id && f.report_date >= fromDate && f.report_date <= toDate
      );

      return {
        student_id: stu.id,
        student_name: stu.full_name,
        nis: stu.nis,
        class_id: stu.class_id,
        class_name: stu.class_name ?? '-',
        days_count: daysCount,
        prayers_completed: completed,
        prayers_expected: expected,
        prayers_jamaah_masjid: masjid,
        prayers_jamaah_rumah: rumah,
        prayers_munfarid: munfarid,
        prayers_tidak: tidak,
        prayer_attendance_pct: Math.min(100, Math.round((completed / expected) * 100)),
        tilawah_juz: tilawahJuz,
        memorization_ayat_lancar: memoAyat,
        fasting_full_days: fastRange.filter((f) => f.status === 'penuh').length,
        fasting_uzur_days: fastRange.filter((f) => f.status === 'uzur').length,
      };
    });

    const classGroups = new Map<string, WaliRecapStudentRow[]>();
    studentRows.forEach((row) => {
      const key = row.class_id ?? row.class_name;
      const list = classGroups.get(key) ?? [];
      list.push(row);
      classGroups.set(key, list);
    });

    const classRows: WaliRecapClassRow[] = Array.from(classGroups.entries()).map(([cid, rows]) => {
      const count = rows.length;
      return {
        class_id: cid,
        class_name: rows[0]?.class_name ?? '-',
        student_count: count,
        avg_prayer_attendance_pct: Math.round(
          rows.reduce((acc, r) => acc + r.prayer_attendance_pct, 0) / Math.max(1, count)
        ),
        total_prayers_completed: rows.reduce((acc, r) => acc + r.prayers_completed, 0),
        total_tilawah_juz:
          Math.round(rows.reduce((acc, r) => acc + r.tilawah_juz, 0) * 10) / 10,
        total_memorization_ayat_lancar: rows.reduce(
          (acc, r) => acc + r.memorization_ayat_lancar,
          0
        ),
        avg_fasting_full_days:
          Math.round(
            (rows.reduce((acc, r) => acc + r.fasting_full_days, 0) / Math.max(1, count)) * 10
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
    const db = getMockDb();
    const profile = db.profiles.find((p) => p.id === studentId);
    if (!profile) throw new Error('Siswa tidak ditemukan.');
    return {
      profile,
      prayers: db.prayer_reports
        .filter((r) => r.student_id === studentId)
        .sort((a, b) => b.report_date.localeCompare(a.report_date)),
      quran: db.quran_reports
        .filter((q) => q.student_id === studentId)
        .sort((a, b) => b.report_date.localeCompare(a.report_date)),
      memorizations: db.memorization_submissions
        .filter((m) => m.student_id === studentId)
        .sort((a, b) => b.report_date.localeCompare(a.report_date)),
      fasting: db.fasting_reports
        .filter((f) => f.student_id === studentId)
        .sort((a, b) => b.report_date.localeCompare(a.report_date)),
      notes: db.student_notes
        .filter((n) => n.student_id === studentId)
        .sort((a, b) => b.created_at.localeCompare(a.created_at)),
    };
  },

  async getStudentProgressAnalytics({
    studentId,
    classId,
    seasonId,
    seasonStartDate,
    todayDate,
  }) {
    const db = getMockDb();
    const prayers = db.prayer_reports.filter(
      (r) => r.student_id === studentId && r.season_id === seasonId
    );
    const quran = db.quran_reports.filter(
      (q) => q.student_id === studentId && q.season_id === seasonId
    );
    const fasting = db.fasting_reports.filter((f) => f.student_id === studentId);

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
      if (r.status !== 'tidak') {
        prayersByTime[r.prayer] += 1;
      }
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
      unit === 'juz' ? amount : unit === 'halaman' ? amount / 20 : amount / 200;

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

    const leaderboardEnabled = db.app_settings.leaderboard_enabled.enabled;
    const classLeaderboard = leaderboardEnabled
      ? db.profiles
          .filter((p) => p.role === 'siswa' && (!classId || p.class_id === classId))
          .map((stu) => {
            const pCount = db.prayer_reports.filter(
              (r) => r.student_id === stu.id && r.season_id === seasonId && r.status !== 'tidak'
            ).length;
            const tJuz =
              Math.round(
                db.quran_reports
                  .filter((q) => q.student_id === stu.id && q.season_id === seasonId)
                  .reduce((acc, q) => acc + toJuz(q.unit, q.amount), 0) * 10
              ) / 10;
            return {
              student_id: stu.id,
              student_name: stu.full_name,
              prayers_count: pCount,
              tilawah_juz: tJuz,
              score: Math.round(pCount * 10 + tJuz * 20),
            };
          })
          .sort((a, b) => b.score - a.score)
          .slice(0, 10)
      : [];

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
    const db = getMockDb();
    const item = {
      id: `note-${Date.now()}`,
      student_id: studentId,
      wali_id: waliId,
      note: note.trim(),
      created_at: new Date().toISOString(),
    };
    db.student_notes.unshift(item);
    saveMockDb(db);
    return item;
  },

  async sendReminder(studentId, sentBy, kind = 'daily_report') {
    const db = getMockDb();
    const item = {
      id: `rem-${Date.now()}`,
      student_id: studentId,
      sent_by: sentBy,
      kind,
      sent_at: new Date().toISOString(),
    };
    db.reminders_log.unshift(item);
    saveMockDb(db);
    return item;
  },
};

export const mockAnnouncementService: AnnouncementService = {
  async listAnnouncements(classId) {
    const db = getMockDb();
    return db.announcements
      .filter((a) => !classId || !a.target_class_id || a.target_class_id === classId)
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
  },

  async createAnnouncement(input) {
    const db = getMockDb();
    const item = {
      id: `ann-${Date.now()}`,
      ...input,
      created_at: new Date().toISOString(),
    };
    db.announcements.unshift(item);
    saveMockDb(db);
    return item;
  },

  async deleteAnnouncement(id) {
    const db = getMockDb();
    db.announcements = db.announcements.filter((a) => a.id !== id);
    saveMockDb(db);
  },
};

export const mockAdminService: AdminService = {
  async listUsers(params = {}) {
    const db = getMockDb();
    const q = params.search?.trim().toLowerCase() ?? '';
    const filtered = db.profiles.filter((p) => {
      if (params.role && params.role !== 'all' && p.role !== params.role) return false;
      if (params.classId && params.classId !== 'all' && p.class_id !== params.classId) return false;
      if (!q) return true;
      return (
        p.full_name.toLowerCase().includes(q) ||
        (p.nis ?? '').toLowerCase().includes(q) ||
        (p.username ?? '').toLowerCase().includes(q) ||
        (p.class_name ?? '').toLowerCase().includes(q)
      );
    });
    const page = params.page ?? 1;
    const pageSize = params.pageSize ?? 25;
    const start = (page - 1) * pageSize;
    return { items: filtered.slice(start, start + pageSize), total: filtered.length };
  },

  async listWaliProfiles() {
    return getMockDb()
      .profiles.filter((p) => p.role === 'wali' && p.is_active)
      .sort((a, b) => a.full_name.localeCompare(b.full_name));
  },

  async createUser(input) {
    const db = getMockDb();
    const cleanName = input.full_name.trim();
    if (!cleanName) throw new Error('Nama lengkap wajib diisi.');
    if (input.password.trim().length < 4) {
      throw new Error('Kata sandi minimal 4 karakter.');
    }

    const cleanNis = input.role === 'siswa' ? input.nis?.trim() || null : null;
    const cleanUsername = input.role !== 'siswa' ? input.username?.trim().toLowerCase() || null : null;

    if (input.role === 'siswa') {
      if (!cleanNis) throw new Error('NIS wajib diisi untuk siswa.');
      if (db.profiles.some((p) => (p.nis ?? '').toLowerCase() === cleanNis.toLowerCase())) {
        throw new Error(`NIS ${cleanNis} sudah terdaftar.`);
      }
    } else {
      if (!cleanUsername) throw new Error('Username wajib diisi untuk wali/admin.');
      if (db.profiles.some((p) => (p.username ?? '').toLowerCase() === cleanUsername)) {
        throw new Error(`Username ${cleanUsername} sudah digunakan.`);
      }
    }

    const classObj = input.class_id
      ? db.classes.find((c) => c.id === input.class_id)
      : undefined;

    const profile: Profile = {
      id: `usr-${input.role}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      role: input.role,
      full_name: cleanName,
      nis: cleanNis,
      username: cleanUsername,
      class_id: input.class_id ?? null,
      wali_id: input.role === 'siswa' ? input.wali_id ?? null : null,
      is_active: true,
      created_at: new Date().toISOString(),
      class_name: classObj?.name,
    };

    db.profiles.unshift(profile);
    db.mock_passwords = db.mock_passwords ?? {};
    db.mock_passwords[profile.id] = input.password;
    saveMockDb(db);
    return profile;
  },

  async createUsersBulk(users) {
    const results: AdminBulkImportResult['results'] = [];
    let successCount = 0;
    let failedCount = 0;

    for (const item of users) {
      const identifier =
        item.role === 'siswa'
          ? item.nis?.trim() || item.full_name
          : item.username?.trim() || item.full_name;
      try {
        await this.createUser(item);
        successCount += 1;
        results.push({ identifier, full_name: item.full_name, ok: true });
      } catch (err) {
        failedCount += 1;
        results.push({
          identifier,
          full_name: item.full_name,
          ok: false,
          error: err instanceof Error ? err.message : 'Gagal membuat akun',
        });
      }
    }

    return { successCount, failedCount, results };
  },

  async updateUser(input) {
    const db = getMockDb();
    const target = db.profiles.find((p) => p.id === input.id);
    if (!target) throw new Error('Pengguna tidak ditemukan.');

    const cleanName = input.full_name.trim();
    if (!cleanName) throw new Error('Nama lengkap wajib diisi.');

    const cleanNis = input.role === 'siswa' ? input.nis?.trim() || null : null;
    const cleanUsername = input.role !== 'siswa' ? input.username?.trim().toLowerCase() || null : null;

    if (input.role === 'siswa') {
      if (!cleanNis) throw new Error('NIS wajib diisi untuk siswa.');
      const dup = db.profiles.find(
        (p) => p.id !== input.id && (p.nis ?? '').toLowerCase() === cleanNis.toLowerCase()
      );
      if (dup) throw new Error(`NIS ${cleanNis} sudah digunakan oleh ${dup.full_name}.`);
    } else {
      if (!cleanUsername) throw new Error('Username wajib diisi untuk wali/admin.');
      const dup = db.profiles.find(
        (p) => p.id !== input.id && (p.username ?? '').toLowerCase() === cleanUsername
      );
      if (dup) throw new Error(`Username ${cleanUsername} sudah digunakan oleh ${dup.full_name}.`);
    }

    const classObj = input.class_id
      ? db.classes.find((c) => c.id === input.class_id)
      : undefined;

    target.role = input.role;
    target.full_name = cleanName;
    target.nis = cleanNis;
    target.username = cleanUsername;
    target.class_id = input.class_id ?? null;
    target.wali_id = input.role === 'siswa' ? input.wali_id ?? null : null;
    target.is_active = input.is_active;
    target.class_name = classObj?.name;

    saveMockDb(db);
    return { ...target };
  },

  async resetUserPassword(userId, newPassword) {
    if (newPassword.trim().length < 4) {
      throw new Error('Kata sandi baru minimal 4 karakter.');
    }
    const db = getMockDb();
    const target = db.profiles.find((p) => p.id === userId);
    if (!target) throw new Error('Pengguna tidak ditemukan.');
    db.mock_passwords = db.mock_passwords ?? {};
    db.mock_passwords[userId] = newPassword;
    saveMockDb(db);
  },

  async listClasses() {
    return [...getMockDb().classes].sort((a, b) => a.name.localeCompare(b.name));
  },

  async createClass(input) {
    const db = getMockDb();
    const cleanName = input.name.trim();
    const cleanGrade = input.grade.trim();
    if (!cleanName || !cleanGrade) throw new Error('Nama kelas dan tingkat wajib diisi.');
    if (db.classes.some((c) => c.name.toLowerCase() === cleanName.toLowerCase())) {
      throw new Error(`Kelas ${cleanName} sudah terdaftar.`);
    }
    const created = {
      id: `cls-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      name: cleanName,
      grade: cleanGrade,
    };
    db.classes.push(created);
    saveMockDb(db);
    return created;
  },

  async updateClass(id, input) {
    const db = getMockDb();
    const cls = db.classes.find((c) => c.id === id);
    if (!cls) throw new Error('Kelas tidak ditemukan.');
    const cleanName = input.name.trim();
    const cleanGrade = input.grade.trim();
    if (!cleanName || !cleanGrade) throw new Error('Nama kelas dan tingkat wajib diisi.');
    if (db.classes.some((c) => c.id !== id && c.name.toLowerCase() === cleanName.toLowerCase())) {
      throw new Error(`Kelas ${cleanName} sudah terdaftar.`);
    }
    cls.name = cleanName;
    cls.grade = cleanGrade;
    db.profiles.forEach((p) => {
      if (p.class_id === id) p.class_name = cleanName;
    });
    saveMockDb(db);
    return { ...cls };
  },

  async deleteClass(id) {
    const db = getMockDb();
    db.classes = db.classes.filter((c) => c.id !== id);
    db.profiles.forEach((p) => {
      if (p.class_id === id) {
        p.class_id = null;
        p.class_name = undefined;
      }
    });
    saveMockDb(db);
  },

  async listSeasons() {
    return [...getMockDb().seasons].sort((a, b) => b.start_date.localeCompare(a.start_date));
  },

  async getSetting(key) {
    return getMockDb().app_settings[key];
  },

  async updateSetting(key, value) {
    const db = getMockDb();
    db.app_settings[key] = value;
    saveMockDb(db);
  },

  async getDefaultTarget() {
    const db = getMockDb();
    const found = db.targets.find((t) => t.student_id === null);
    return (
      found ?? {
        id: 'target-default',
        student_id: null,
        daily_tilawah_juz: 1,
        hafalan_target_ayat: 30,
      }
    );
  },

  async updateDefaultTarget(input) {
    const db = getMockDb();
    let found = db.targets.find((t) => t.student_id === null);
    if (found) {
      found.daily_tilawah_juz = input.daily_tilawah_juz;
      found.hafalan_target_ayat = input.hafalan_target_ayat;
    } else {
      found = {
        id: 'target-default',
        student_id: null,
        daily_tilawah_juz: input.daily_tilawah_juz,
        hafalan_target_ayat: input.hafalan_target_ayat,
      };
      db.targets.push(found);
    }
    saveMockDb(db);
    return { ...found };
  },

  async toggleUserActive(userId, isActive) {
    const db = getMockDb();
    const user = db.profiles.find((p) => p.id === userId);
    if (user) {
      user.is_active = isActive;
      saveMockDb(db);
    }
  },

  async assignStudentWali(studentId, waliId) {
    const db = getMockDb();
    const user = db.profiles.find((p) => p.id === studentId);
    if (user) {
      user.wali_id = waliId;
      saveMockDb(db);
    }
  },

  async bulkAssignStudentsWali(studentIds, waliId) {
    const db = getMockDb();
    const idSet = new Set(studentIds);
    let updated = 0;
    db.profiles.forEach((p) => {
      if (p.role === 'siswa' && idSet.has(p.id)) {
        p.wali_id = waliId;
        updated += 1;
      }
    });
    saveMockDb(db);
    return updated;
  },

  async assignClassWali(classId, waliId) {
    const db = getMockDb();
    let updated = 0;
    db.profiles.forEach((p) => {
      if (p.role === 'siswa' && p.class_id === classId) {
        p.wali_id = waliId;
        updated += 1;
      }
    });
    saveMockDb(db);
    return updated;
  },

  async createSeason(input) {
    const db = getMockDb();
    const item = { id: `season-${Date.now()}`, ...input };
    if (item.is_active) {
      db.seasons.forEach((s) => (s.is_active = false));
    }
    db.seasons.push(item);
    saveMockDb(db);
    return item;
  },

  async updateSeason(id, input) {
    const db = getMockDb();
    const season = db.seasons.find((s) => s.id === id);
    if (!season) throw new Error('Musim Ramadhan tidak ditemukan.');
    if (input.is_active) {
      db.seasons.forEach((s) => {
        s.is_active = s.id === id;
      });
    }
    season.hijri_year = input.hijri_year;
    season.start_date = input.start_date;
    season.end_date = input.end_date;
    season.is_active = input.is_active;
    saveMockDb(db);
    return { ...season };
  },

  async setActiveSeason(seasonId) {
    const db = getMockDb();
    db.seasons.forEach((s) => {
      s.is_active = s.id === seasonId;
    });
    saveMockDb(db);
  },
};

function toCsv<T extends object>(rows: T[], headers: (keyof T)[]): string {
  const escape = (val: unknown): string => {
    const str = val === null || val === undefined ? '' : String(val);
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const headerLine = headers.map((h) => String(h)).join(',');
  const bodyLines = rows.map((row) => headers.map((h) => escape(row[h])).join(','));
  return '\uFEFF' + [headerLine, ...bodyLines].join('\r\n');
}

export const mockExportService: ExportService = {
  async getExportLogs() {
    return [...getMockDb().export_logs].sort((a, b) => b.created_at.localeCompare(a.created_at));
  },

  async getWeeklyExportStatus(todayDate) {
    const db = getMockDb();
    return evaluateWeeklyExportStatus(todayDate, db.app_settings.export_schedule, db.export_logs);
  },

  async isWeeklyExportOverdue(todayDate) {
    const status = await this.getWeeklyExportStatus(todayDate);
    return status.overdue;
  },

  async generateZipExport({ exportedBy, rangeFrom, rangeTo, onProgress }) {
    const db = getMockDb();
    const steps = 7;
    const emit = (idx: number, label: string) => {
      onProgress?.({
        step: label,
        current: idx,
        total: steps,
        percent: Math.round((idx / steps) * 100),
      });
    };

    emit(0, 'Menyiapkan data laporan...');
    const prayers = db.prayer_reports.filter(
      (r) => r.report_date >= rangeFrom && r.report_date <= rangeTo
    );
    emit(1, 'Mengekspor prayer_reports...');

    const sunnah = db.sunnah_reports.filter(
      (r) => r.report_date >= rangeFrom && r.report_date <= rangeTo
    );
    emit(2, 'Mengekspor sunnah_reports...');

    const quran = db.quran_reports.filter(
      (r) => r.report_date >= rangeFrom && r.report_date <= rangeTo
    );
    emit(3, 'Mengekspor quran_reports...');

    const memo = db.memorization_submissions.filter(
      (r) => r.report_date >= rangeFrom && r.report_date <= rangeTo
    );
    emit(4, 'Mengekspor memorization_submissions...');

    const fasting = db.fasting_reports.filter(
      (r) => r.report_date >= rangeFrom && r.report_date <= rangeTo
    );
    emit(5, 'Mengekspor fasting_reports...');

    const notes = db.student_notes;
    emit(6, 'Mengekspor student_notes...');

    const students = db.profiles
      .filter((p) => p.role === 'siswa')
      .map((s) => ({
        id: s.id,
        full_name: s.full_name,
        nis: s.nis ?? '',
        class_name: s.class_name ?? '',
        wali_name: db.profiles.find((w) => w.id === s.wali_id)?.full_name ?? '',
        is_active: s.is_active ? 'aktif' : 'nonaktif',
      }));

    // Tanpa kolom file foto/audio maupun blob biner
    const files: Record<string, Uint8Array> = {
      'students_summary.csv': strToU8(
        toCsv(students, ['id', 'full_name', 'nis', 'class_name', 'wali_name', 'is_active'])
      ),
      'prayer_reports.csv': strToU8(
        toCsv(prayers, [
          'id',
          'student_id',
          'report_date',
          'prayer',
          'status',
          'absence_reason',
          'imam_name',
          'photo_required',
          'review_status',
          'reviewer_note',
          'reviewed_at',
        ])
      ),
      'sunnah_reports.csv': strToU8(
        toCsv(sunnah, ['id', 'student_id', 'report_date', 'type', 'done'])
      ),
      'quran_reports.csv': strToU8(
        toCsv(quran, [
          'id',
          'student_id',
          'report_date',
          'unit',
          'amount',
          'surah_from',
          'ayah_from',
          'surah_to',
          'ayah_to',
          'note',
        ])
      ),
      'memorization_submissions.csv': strToU8(
        toCsv(memo, [
          'id',
          'student_id',
          'report_date',
          'surah_no',
          'ayah_from',
          'ayah_to',
          'duration_sec',
          'review_status',
          'grade',
          'reviewer_note',
          'reviewed_at',
        ])
      ),
      'fasting_reports.csv': strToU8(
        toCsv(fasting, ['id', 'student_id', 'report_date', 'status', 'reason'])
      ),
      'student_notes.csv': strToU8(
        toCsv(notes, ['id', 'student_id', 'wali_id', 'note', 'created_at'])
      ),
    };

    emit(7, 'Mengemas berkas ZIP...');
    const zipped = zipSync(files);
    const blob = new Blob([new Uint8Array(zipped)], { type: 'application/zip' });
    const rowCount =
      students.length +
      prayers.length +
      sunnah.length +
      quran.length +
      memo.length +
      fasting.length +
      notes.length;

    const log = {
      id: `exp-${Date.now()}`,
      exported_by: exportedBy,
      range_from: rangeFrom,
      range_to: rangeTo,
      tables: Object.keys(files),
      row_count: rowCount,
      created_at: new Date().toISOString(),
    };
    db.export_logs.unshift(log);
    saveMockDb(db);

    return {
      blob,
      filename: `jurnal-ramadhan_${rangeFrom}_sd_${rangeTo}.zip`,
      log,
    };
  },
};
