import { getSurahByNumber } from '../../lib/quranData';
import { getSupabaseClient } from '../../lib/supabaseClient';
import { translateSupabaseError } from '../../lib/supabaseErrors';
import { MemorizationSubmission, PrayerReport, ReviewQueueItem } from '../../types';
import { ReviewService } from '../contracts';
import { supabaseStorageService } from './prayerSupabase';

const PRAYER_REPORT_COLUMNS =
  'id, student_id, season_id, report_date, prayer, status, absence_reason, imam_name, photo_path, signature_data, photo_required, proof_deleted_at, captured_at, review_status, reviewed_by, reviewed_at, reviewer_note, created_at, updated_at';

const MEMORIZATION_COLUMNS =
  'id, student_id, season_id, report_date, surah_no, ayah_from, ayah_to, audio_path, audio_deleted_at, duration_sec, review_status, grade, reviewer_note, reviewed_by, reviewed_at, created_at';

const PRAYER_QUEUE_SELECT = `${PRAYER_REPORT_COLUMNS}, profiles!prayer_reports_student_id_fkey!inner(full_name, nis, wali_id, class_id, classes(name))`;

const MEMO_QUEUE_SELECT = `${MEMORIZATION_COLUMNS}, profiles!memorization_submissions_student_id_fkey!inner(full_name, wali_id, class_id, classes(name))`;

const PRAYER_TITLE: Record<string, string> = {
  subuh: 'Sholat Subuh',
  dzuhur: 'Sholat Dzuhur',
  ashar: 'Sholat Ashar',
  maghrib: 'Sholat Maghrib',
  isya: 'Sholat Isya',
};

interface JoinedStudentProfile {
  full_name?: string;
  nis?: string | null;
  wali_id?: string | null;
  class_id?: string | null;
  classes?: { name?: string } | null;
}

function mapPrayerRowToQueueItem(row: Record<string, unknown>): ReviewQueueItem {
  const profile = row.profiles as JoinedStudentProfile | null;
  const typedReport: PrayerReport = {
    id: row.id as string,
    student_id: row.student_id as string,
    season_id: row.season_id as string,
    report_date: row.report_date as string,
    prayer: row.prayer as PrayerReport['prayer'],
    status: row.status as PrayerReport['status'],
    absence_reason: (row.absence_reason as PrayerReport['absence_reason']) ?? null,
    imam_name: (row.imam_name as string | null) ?? null,
    photo_path: (row.photo_path as string | null) ?? null,
    signature_data: (row.signature_data as string | null) ?? null,
    photo_required: Boolean(row.photo_required),
    proof_deleted_at: (row.proof_deleted_at as string | null) ?? null,
    captured_at: (row.captured_at as string | null) ?? null,
    review_status: row.review_status as PrayerReport['review_status'],
    reviewed_by: (row.reviewed_by as string | null) ?? null,
    reviewed_at: (row.reviewed_at as string | null) ?? null,
    reviewer_note: (row.reviewer_note as string | null) ?? null,
    created_at: row.created_at as string,
    updated_at: row.updated_at as string,
  };
  const studentName = profile?.full_name ?? 'Siswa';
  const className = profile?.classes?.name ?? '-';

  return {
    id: typedReport.id,
    kind: 'prayer',
    student_id: typedReport.student_id,
    student_name: studentName,
    class_id: profile?.class_id ?? null,
    class_name: className,
    report_date: typedReport.report_date,
    label: PRAYER_TITLE[typedReport.prayer] ?? typedReport.prayer,
    has_photo: Boolean(typedReport.photo_path),
    has_signature: Boolean(typedReport.signature_data),
    has_audio: false,
    submitted_at: typedReport.created_at,
    review_status: typedReport.review_status,
    prayer_report: {
      ...typedReport,
      student_name: studentName,
      student_nis: profile?.nis ?? null,
      class_name: className,
    },
  };
}

function mapMemoRowToQueueItem(row: Record<string, unknown>): ReviewQueueItem {
  const profile = row.profiles as JoinedStudentProfile | null;
  const typedMemo: MemorizationSubmission = {
    id: row.id as string,
    student_id: row.student_id as string,
    season_id: row.season_id as string,
    report_date: row.report_date as string,
    surah_no: Number(row.surah_no),
    ayah_from: Number(row.ayah_from),
    ayah_to: Number(row.ayah_to),
    audio_path: (row.audio_path as string | null) ?? null,
    audio_deleted_at: (row.audio_deleted_at as string | null) ?? null,
    duration_sec: Number(row.duration_sec),
    review_status: row.review_status as MemorizationSubmission['review_status'],
    grade: (row.grade as MemorizationSubmission['grade']) ?? null,
    reviewer_note: (row.reviewer_note as string | null) ?? null,
    reviewed_by: (row.reviewed_by as string | null) ?? null,
    reviewed_at: (row.reviewed_at as string | null) ?? null,
    created_at: row.created_at as string,
  };
  const surah = getSurahByNumber(typedMemo.surah_no);
  const studentName = profile?.full_name ?? 'Siswa';
  const className = profile?.classes?.name ?? '-';

  return {
    id: typedMemo.id,
    kind: 'memorization',
    student_id: typedMemo.student_id,
    student_name: studentName,
    class_id: profile?.class_id ?? null,
    class_name: className,
    report_date: typedMemo.report_date,
    label: `Hafalan ${surah?.name ?? `Surah ${typedMemo.surah_no}`} (${typedMemo.ayah_from}-${typedMemo.ayah_to})`,
    has_photo: false,
    has_signature: false,
    has_audio: Boolean(typedMemo.audio_path),
    submitted_at: typedMemo.created_at,
    review_status: typedMemo.review_status,
    memorization_submission: {
      ...typedMemo,
      student_name: studentName,
      class_name: className,
    },
  };
}

export const supabaseReviewService: ReviewService = {
  async getReviewQueue(params) {
    const supabase = getSupabaseClient();
    const wantStatus = params.status ?? 'menunggu';
    const wantDate = params.reportDate?.trim() || '';
    const wantClassId = params.classId && params.classId !== 'all' ? params.classId : null;
    const q = params.search?.trim().toLowerCase() ?? '';
    const page = params.page ?? 1;
    const pageSize = params.pageSize ?? 20;
    const start = (page - 1) * pageSize;
    const end = start + pageSize - 1;

    const queryPrayer =
      params.kind !== 'memorization' && wantStatus !== 'dinilai';
    const queryMemo =
      params.kind !== 'prayer' &&
      wantStatus !== 'disetujui' &&
      wantStatus !== 'ditolak';

    // Gunakan paginasi langsung di server bila hanya 1 jenis tanpa pencarian teks lintas-kolom
    if (queryPrayer && !queryMemo && !q) {
      let query = supabase
        .from('prayer_reports')
        .select(PRAYER_QUEUE_SELECT, { count: 'exact' })
        .order('created_at', { ascending: false })
        .range(start, end);

      if (!params.includeAllClasses) {
        query = query.eq('profiles.wali_id', params.waliId);
      }
      if (wantClassId) {
        query = query.eq('profiles.class_id', wantClassId);
      }
      if (wantStatus !== 'semua') {
        query = query.eq('review_status', wantStatus);
      }
      if (wantDate) {
        query = query.eq('report_date', wantDate);
      }

      const { data, count, error } = await query;
      if (error) {
        throw new Error(translateSupabaseError(error, 'Gagal memuat antrean laporan sholat.'));
      }
      return {
        items: ((data as Array<Record<string, unknown>>) ?? []).map(mapPrayerRowToQueueItem),
        total: count ?? 0,
      };
    }

    if (queryMemo && !queryPrayer && !q) {
      let query = supabase
        .from('memorization_submissions')
        .select(MEMO_QUEUE_SELECT, { count: 'exact' })
        .order('created_at', { ascending: false })
        .range(start, end);

      if (!params.includeAllClasses) {
        query = query.eq('profiles.wali_id', params.waliId);
      }
      if (wantClassId) {
        query = query.eq('profiles.class_id', wantClassId);
      }
      if (wantStatus !== 'semua') {
        query = query.eq('review_status', wantStatus);
      }
      if (wantDate) {
        query = query.eq('report_date', wantDate);
      }

      const { data, count, error } = await query;
      if (error) {
        throw new Error(translateSupabaseError(error, 'Gagal memuat antrean setoran hafalan.'));
      }
      return {
        items: ((data as Array<Record<string, unknown>>) ?? []).map(mapMemoRowToQueueItem),
        total: count ?? 0,
      };
    }

    const items: ReviewQueueItem[] = [];
    let totalCount = 0;

    if (queryPrayer) {
      let query = supabase
        .from('prayer_reports')
        .select(PRAYER_QUEUE_SELECT, { count: 'exact' })
        .order('created_at', { ascending: false });

      if (!params.includeAllClasses) {
        query = query.eq('profiles.wali_id', params.waliId);
      }
      if (wantClassId) {
        query = query.eq('profiles.class_id', wantClassId);
      }
      if (wantStatus !== 'semua') {
        query = query.eq('review_status', wantStatus);
      }
      if (wantDate) {
        query = query.eq('report_date', wantDate);
      }
      query = q ? query.limit(500) : query.range(0, end);

      const { data, count, error } = await query;
      if (error) {
        throw new Error(translateSupabaseError(error, 'Gagal memuat antrean laporan sholat.'));
      }
      totalCount += count ?? 0;
      ((data as Array<Record<string, unknown>>) ?? []).forEach((row) => {
        items.push(mapPrayerRowToQueueItem(row));
      });
    }

    if (queryMemo) {
      let query = supabase
        .from('memorization_submissions')
        .select(MEMO_QUEUE_SELECT, { count: 'exact' })
        .order('created_at', { ascending: false });

      if (!params.includeAllClasses) {
        query = query.eq('profiles.wali_id', params.waliId);
      }
      if (wantClassId) {
        query = query.eq('profiles.class_id', wantClassId);
      }
      if (wantStatus !== 'semua') {
        query = query.eq('review_status', wantStatus);
      }
      if (wantDate) {
        query = query.eq('report_date', wantDate);
      }
      query = q ? query.limit(500) : query.range(0, end);

      const { data, count, error } = await query;
      if (error) {
        throw new Error(translateSupabaseError(error, 'Gagal memuat antrean setoran hafalan.'));
      }
      totalCount += count ?? 0;
      ((data as Array<Record<string, unknown>>) ?? []).forEach((row) => {
        items.push(mapMemoRowToQueueItem(row));
      });
    }

    const sorted = items.sort((a, b) => b.submitted_at.localeCompare(a.submitted_at));

    if (q) {
      const filtered = sorted.filter(
        (item) =>
          item.student_name.toLowerCase().includes(q) ||
          item.class_name.toLowerCase().includes(q) ||
          item.label.toLowerCase().includes(q)
      );
      return { items: filtered.slice(start, start + pageSize), total: filtered.length };
    }

    return { items: sorted.slice(start, start + pageSize), total: totalCount };
  },

  async approvePrayerReport(reportId, reviewerId, note) {
    const supabase = getSupabaseClient();
    const { data: existing, error: fetchErr } = await supabase
      .from('prayer_reports')
      .select('photo_path')
      .eq('id', reportId)
      .single();
    if (fetchErr || !existing) {
      throw new Error(translateSupabaseError(fetchErr, 'Laporan tidak ditemukan.'));
    }

    // (1) Simpan keputusan persetujuan terlebih dahulu
    const nowIso = new Date().toISOString();
    const { data: approvedRow, error: saveErr } = await supabase
      .from('prayer_reports')
      .update({
        review_status: 'disetujui',
        reviewed_by: reviewerId,
        reviewed_at: nowIso,
        reviewer_note: note?.trim() || null,
      })
      .eq('id', reportId)
      .select(PRAYER_REPORT_COLUMNS)
      .single();

    if (saveErr || !approvedRow) {
      throw new Error(translateSupabaseError(saveErr, 'Gagal menyimpan persetujuan laporan.'));
    }

    let finalReport = approvedRow as PrayerReport;
    let cleanupWarning = false;
    const photoPath = existing.photo_path as string | null;

    if (photoPath) {
      try {
        // (2) Hapus berkas lewat storageService
        await supabaseStorageService.deleteProof('proof-photos', photoPath);
        // (3) Isi photo_path = null dan proof_deleted_at = now()
        const { data: cleanedRow, error: cleanErr } = await supabase
          .from('prayer_reports')
          .update({
            photo_path: null,
            proof_deleted_at: nowIso,
          })
          .eq('id', reportId)
          .select(PRAYER_REPORT_COLUMNS)
          .single();

        if (cleanErr || !cleanedRow) {
          cleanupWarning = true;
        } else {
          finalReport = cleanedRow as PrayerReport;
        }
      } catch {
        // Keputusan tetap tersimpan; Edge Function cleanup-proofs akan menuntaskan
        cleanupWarning = true;
      }
    }

    return { ...finalReport, cleanup_warning: cleanupWarning };
  },

  async rejectPrayerReport(reportId, reviewerId, note) {
    if (!note.trim()) throw new Error('Catatan penolakan wajib diisi.');
    const supabase = getSupabaseClient();
    const nowIso = new Date().toISOString();

    // Bukti TIDAK dihapus saat Tolak / Minta ulang
    const { data, error } = await supabase
      .from('prayer_reports')
      .update({
        review_status: 'ditolak',
        reviewed_by: reviewerId,
        reviewed_at: nowIso,
        reviewer_note: note.trim(),
      })
      .eq('id', reportId)
      .select(PRAYER_REPORT_COLUMNS)
      .single();

    if (error || !data) {
      throw new Error(translateSupabaseError(error, 'Gagal menolak laporan.'));
    }
    return data as PrayerReport;
  },

  async bulkApprovePrayerReports(reportIds, reviewerId) {
    let approvedCount = 0;
    let cleanupFailedCount = 0;
    for (const id of reportIds) {
      try {
        const res = await this.approvePrayerReport(id, reviewerId);
        approvedCount += 1;
        if (res.cleanup_warning) cleanupFailedCount += 1;
      } catch {
        // Lanjutkan ke laporan berikutnya; laporan yang gagal tetap berstatus menunggu.
      }
    }
    return { approvedCount, cleanupFailedCount };
  },

  async gradeMemorization(submissionId, reviewerId, grade, note) {
    const supabase = getSupabaseClient();
    const { data: existing, error: fetchErr } = await supabase
      .from('memorization_submissions')
      .select('audio_path')
      .eq('id', submissionId)
      .single();
    if (fetchErr || !existing) {
      throw new Error(translateSupabaseError(fetchErr, 'Setoran hafalan tidak ditemukan.'));
    }

    // (1) Simpan penilaian terlebih dahulu
    const nowIso = new Date().toISOString();
    const { data: gradedRow, error: saveErr } = await supabase
      .from('memorization_submissions')
      .update({
        review_status: 'dinilai',
        grade,
        reviewer_note: note.trim() || null,
        reviewed_by: reviewerId,
        reviewed_at: nowIso,
      })
      .eq('id', submissionId)
      .select(MEMORIZATION_COLUMNS)
      .single();

    if (saveErr || !gradedRow) {
      throw new Error(translateSupabaseError(saveErr, 'Gagal menyimpan penilaian hafalan.'));
    }

    let finalMemo = gradedRow as MemorizationSubmission;
    let cleanupWarning = false;
    const audioPath = existing.audio_path as string | null;

    if (audioPath) {
      try {
        // (2) Hapus berkas lewat storageService
        await supabaseStorageService.deleteProof('voice-notes', audioPath);
        // (3) Isi audio_path = null dan audio_deleted_at = now()
        const { data: cleanedRow, error: cleanErr } = await supabase
          .from('memorization_submissions')
          .update({
            audio_path: null,
            audio_deleted_at: nowIso,
          })
          .eq('id', submissionId)
          .select(MEMORIZATION_COLUMNS)
          .single();

        if (cleanErr || !cleanedRow) {
          cleanupWarning = true;
        } else {
          finalMemo = cleanedRow as MemorizationSubmission;
        }
      } catch {
        // Keputusan tetap tersimpan; Edge Function cleanup-proofs akan menuntaskan
        cleanupWarning = true;
      }
    }

    return { ...finalMemo, cleanup_warning: cleanupWarning };
  },
};
