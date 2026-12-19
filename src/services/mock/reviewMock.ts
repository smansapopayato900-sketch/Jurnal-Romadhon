import { getSurahByNumber } from '../../lib/quranData';
import {
  MemorizationGrade,
  MemorizationSubmission,
  PrayerReport,
  ReviewQueueItem,
} from '../../types';
import { ReviewService } from '../contracts';
import { getMockDb, saveMockDb } from './mockDb';
import { mockStorageService } from './prayerMock';

const PRAYER_TITLE: Record<string, string> = {
  subuh: 'Sholat Subuh',
  dzuhur: 'Sholat Dzuhur',
  ashar: 'Sholat Ashar',
  maghrib: 'Sholat Maghrib',
  isya: 'Sholat Isya',
};

export const mockReviewService: ReviewService = {
  async getReviewQueue(params) {
    const db = getMockDb();
    const allowedStudentIds = new Set(
      db.profiles
        .filter((p) => {
          if (p.role !== 'siswa') return false;
          if (!params.includeAllClasses && p.wali_id !== params.waliId) return false;
          if (params.classId && params.classId !== 'all' && p.class_id !== params.classId) {
            return false;
          }
          return true;
        })
        .map((p) => p.id)
    );

    const items: ReviewQueueItem[] = [];
    const wantStatus = params.status ?? 'menunggu';
    const wantDate = params.reportDate?.trim() || '';

    if (params.kind !== 'memorization') {
      db.prayer_reports
        .filter((r) => {
          if (!allowedStudentIds.has(r.student_id)) return false;
          if (wantDate && r.report_date !== wantDate) return false;
          if (wantStatus !== 'semua' && r.review_status !== wantStatus) return false;
          return true;
        })
        .forEach((r) => {
          const stu = db.profiles.find((p) => p.id === r.student_id);
          items.push({
            id: r.id,
            kind: 'prayer',
            student_id: r.student_id,
            student_name: stu?.full_name ?? r.student_name ?? 'Siswa',
            class_id: stu?.class_id ?? null,
            class_name: stu?.class_name ?? r.class_name ?? '-',
            report_date: r.report_date,
            label: PRAYER_TITLE[r.prayer] ?? r.prayer,
            has_photo: Boolean(r.photo_path),
            has_signature: Boolean(r.signature_data),
            has_audio: false,
            submitted_at: r.created_at,
            review_status: r.review_status,
            prayer_report: {
              ...r,
              student_name: stu?.full_name ?? r.student_name,
              student_nis: stu?.nis ?? r.student_nis ?? null,
              class_name: stu?.class_name ?? r.class_name,
            },
          });
        });
    }

    if (params.kind !== 'prayer') {
      db.memorization_submissions
        .filter((m) => {
          if (!allowedStudentIds.has(m.student_id)) return false;
          if (wantDate && m.report_date !== wantDate) return false;
          if (wantStatus !== 'semua' && m.review_status !== wantStatus) return false;
          return true;
        })
        .forEach((m) => {
          const stu = db.profiles.find((p) => p.id === m.student_id);
          const surah = getSurahByNumber(m.surah_no);
          items.push({
            id: m.id,
            kind: 'memorization',
            student_id: m.student_id,
            student_name: stu?.full_name ?? m.student_name ?? 'Siswa',
            class_id: stu?.class_id ?? null,
            class_name: stu?.class_name ?? m.class_name ?? '-',
            report_date: m.report_date,
            label: `Hafalan ${surah?.name ?? `Surah ${m.surah_no}`} (${m.ayah_from}-${m.ayah_to})`,
            has_photo: false,
            has_signature: false,
            has_audio: Boolean(m.audio_path),
            submitted_at: m.created_at,
            review_status: m.review_status,
            memorization_submission: {
              ...m,
              student_name: stu?.full_name ?? m.student_name,
              class_name: stu?.class_name ?? m.class_name,
            },
          });
        });
    }

    const q = params.search?.trim().toLowerCase() ?? '';
    const filtered = items
      .filter((item) => {
        if (!q) return true;
        return (
          item.student_name.toLowerCase().includes(q) ||
          item.class_name.toLowerCase().includes(q) ||
          item.label.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.submitted_at.localeCompare(a.submitted_at));

    const page = params.page ?? 1;
    const pageSize = params.pageSize ?? 20;
    const start = (page - 1) * pageSize;
    return {
      items: filtered.slice(start, start + pageSize),
      total: filtered.length,
    };
  },

  async approvePrayerReport(reportId: string, reviewerId: string, note?: string): Promise<PrayerReport> {
    const db = getMockDb();
    const report = db.prayer_reports.find((r) => r.id === reportId);
    if (!report) throw new Error('Laporan tidak ditemukan.');

    // (1) Simpan keputusan terlebih dahulu
    const nowIso = new Date().toISOString();
    report.review_status = 'disetujui';
    report.reviewed_by = reviewerId;
    report.reviewed_at = nowIso;
    report.reviewer_note = note?.trim() || null;
    report.updated_at = nowIso;
    saveMockDb(db);

    let cleanupWarning = false;
    if (report.photo_path) {
      try {
        // (2) Panggil storageService.deleteProof
        await mockStorageService.deleteProof('proof-photos', report.photo_path);
        // (3) Kosongkan photo_path & catat proof_deleted_at
        report.photo_path = null;
        report.proof_deleted_at = nowIso;
        saveMockDb(db);
      } catch {
        // Keputusan tetap tersimpan; tandai peringatan agar Edge Function cleanup-proofs menuntaskan
        cleanupWarning = true;
      }
    }

    return { ...report, cleanup_warning: cleanupWarning };
  },

  async rejectPrayerReport(reportId: string, reviewerId: string, note: string): Promise<PrayerReport> {
    if (!note.trim()) {
      throw new Error('Catatan alasan penolakan wajib diisi.');
    }
    const db = getMockDb();
    const report = db.prayer_reports.find((r) => r.id === reportId);
    if (!report) throw new Error('Laporan tidak ditemukan.');

    const nowIso = new Date().toISOString();
    // Bukti TIDAK dihapus saat ditolak atau minta ulang
    report.review_status = 'ditolak';
    report.reviewed_by = reviewerId;
    report.reviewed_at = nowIso;
    report.reviewer_note = note.trim();
    report.updated_at = nowIso;

    saveMockDb(db);
    return report;
  },

  async bulkApprovePrayerReports(reportIds: string[], reviewerId: string) {
    let approvedCount = 0;
    let cleanupFailedCount = 0;
    for (const id of reportIds) {
      const res = await this.approvePrayerReport(id, reviewerId);
      approvedCount += 1;
      if (res.cleanup_warning) cleanupFailedCount += 1;
    }
    return { approvedCount, cleanupFailedCount };
  },

  async gradeMemorization(
    submissionId: string,
    reviewerId: string,
    grade: MemorizationGrade,
    note: string
  ): Promise<MemorizationSubmission> {
    const db = getMockDb();
    const sub = db.memorization_submissions.find((m) => m.id === submissionId);
    if (!sub) throw new Error('Setoran hafalan tidak ditemukan.');

    // (1) Simpan keputusan nilai terlebih dahulu
    const nowIso = new Date().toISOString();
    sub.review_status = 'dinilai';
    sub.grade = grade;
    sub.reviewer_note = note.trim() || null;
    sub.reviewed_by = reviewerId;
    sub.reviewed_at = nowIso;
    saveMockDb(db);

    let cleanupWarning = false;
    if (sub.audio_path) {
      try {
        // (2) Panggil storageService.deleteProof
        await mockStorageService.deleteProof('voice-notes', sub.audio_path);
        // (3) Kosongkan audio_path & catat audio_deleted_at
        sub.audio_path = null;
        sub.audio_deleted_at = nowIso;
        saveMockDb(db);
      } catch {
        cleanupWarning = true;
      }
    }

    return { ...sub, cleanup_warning: cleanupWarning };
  },
};
