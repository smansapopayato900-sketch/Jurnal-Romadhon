import {
  addOfflineConflict,
  enqueueOfflinePrayerReport,
  listOfflinePrayerReports,
  removeOfflinePrayerReport,
} from '../../lib/offlineQueue';
import { cachedRead } from '../../lib/offlineCache';
import { getSupabaseClient } from '../../lib/supabaseClient';
import { isSupabaseNetworkError, translateSupabaseError } from '../../lib/supabaseErrors';
import {
  OfflineSyncResult,
  PhotoRuleSetting,
  PrayerName,
  PrayerReport,
  PrayerReportSubmitInput,
  Season,
  SunnahReport,
  SunnahType,
} from '../../types';
import { PhotoRuleService, PrayerReportService, StorageService } from '../contracts';

const PRAYER_REPORT_COLUMNS =
  'id, student_id, season_id, report_date, prayer, status, absence_reason, imam_name, photo_path, signature_data, photo_required, proof_deleted_at, captured_at, review_status, reviewed_by, reviewed_at, reviewer_note, created_at, updated_at';

const SEASON_COLUMNS = 'id, hijri_year, start_date, end_date, is_active';

const SUNNAH_REPORT_COLUMNS = 'id, student_id, report_date, type, done';

class ApprovedReportConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ApprovedReportConflictError';
  }
}

export const supabasePhotoRuleService: PhotoRuleService = {
  async getPhotoRequirement(_studentId: string, reportDate: string): Promise<PrayerName[]> {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.rpc('get_photo_requirement', {
      p_report_date: reportDate,
    });
    if (error) {
      throw new Error(translateSupabaseError(error, 'Gagal memuat aturan wajib foto harian.'));
    }
    return (data as PrayerName[]) ?? ['maghrib', 'isya'];
  },

  async getPhotoRuleSetting(): Promise<PhotoRuleSetting> {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('app_settings')
      .select('value')
      .eq('key', 'photo_rule')
      .single();
    if (error || !data) {
      throw new Error(translateSupabaseError(error, 'Gagal memuat pengaturan aturan foto.'));
    }
    return data.value as PhotoRuleSetting;
  },

  async updatePhotoRuleSetting(rule: PhotoRuleSetting): Promise<void> {
    const supabase = getSupabaseClient();
    const { error } = await supabase
      .from('app_settings')
      .upsert({ key: 'photo_rule', value: rule });
    if (error) {
      throw new Error(translateSupabaseError(error, 'Gagal menyimpan aturan foto.'));
    }
  },
};

export const supabaseStorageService: StorageService = {
  async uploadProof(bucket, path, file): Promise<string> {
    const supabase = getSupabaseClient();
    const { error } = await supabase.storage.from(bucket).upload(path, file, {
      upsert: false,
      contentType: file.type || (bucket === 'proof-photos' ? 'image/jpeg' : 'audio/webm'),
    });
    if (error) {
      throw new Error(translateSupabaseError(error, 'Gagal mengunggah berkas bukti.'));
    }
    return path;
  },

  async getSignedUrl(bucket, path): Promise<string | null> {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.storage.from(bucket).createSignedUrl(path, 120);
    if (error || !data) return null;
    return data.signedUrl;
  },

  async deleteProof(bucket, path): Promise<void> {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.storage.from(bucket).remove([path]);
    if (error) {
      throw new Error(translateSupabaseError(error, 'Gagal menghapus berkas bukti dari penyimpanan.'));
    }
    // storage.remove() tidak melempar error bila file ditolak RLS atau tidak ditemukan; hasilnya array kosong.
    if (!data || data.length === 0) {
      throw new Error('Berkas bukti tidak terhapus dari penyimpanan.');
    }
  },
};

async function persistToSupabase(input: PrayerReportSubmitInput): Promise<PrayerReport> {
  const supabase = getSupabaseClient();

  const { data: existingRow, error: checkErr } = await supabase
    .from('prayer_reports')
    .select('id, review_status, photo_path')
    .eq('student_id', input.student_id)
    .eq('report_date', input.report_date)
    .eq('prayer', input.prayer)
    .maybeSingle();

  if (checkErr) {
    throw new Error(translateSupabaseError(checkErr, 'Gagal memeriksa status laporan sholat.'));
  }

  if (existingRow?.review_status === 'disetujui') {
    throw new ApprovedReportConflictError(
      'Laporan sholat sudah disetujui wali dan tidak dapat ditimpa.'
    );
  }

  let photoPath = input.photo_path ?? null;

  if (input.status === 'jamaah_masjid' && input.photo_blob) {
    const targetPath = `${input.student_id}/${input.report_date}/${input.prayer}-${Date.now()}.jpg`;
    photoPath = await supabaseStorageService.uploadProof('proof-photos', targetPath, input.photo_blob);
  }

  // Reset kolom review & proof_deleted_at ke null agar pengiriman ulang laporan ditolak lolos trigger trg_validate_prayer_report
  const payload = {
    student_id: input.student_id,
    season_id: input.season_id,
    report_date: input.report_date,
    prayer: input.prayer,
    status: input.status,
    absence_reason: input.status === 'tidak' ? input.absence_reason : null,
    imam_name: input.status === 'jamaah_masjid' ? input.imam_name?.trim() || null : null,
    photo_path: input.status === 'jamaah_masjid' ? photoPath : null,
    signature_data: input.status === 'jamaah_masjid' ? input.signature_data : null,
    photo_required: input.photo_required,
    proof_deleted_at: null,
    captured_at: input.status === 'jamaah_masjid' ? input.captured_at : null,
    review_status: 'menunggu',
    reviewed_by: null,
    reviewed_at: null,
    reviewer_note: null,
  };

  const { data, error } = await supabase
    .from('prayer_reports')
    .upsert(payload, { onConflict: 'student_id,report_date,prayer' })
    .select(PRAYER_REPORT_COLUMNS)
    .single();

  if (error || !data) {
    throw new Error(translateSupabaseError(error, 'Gagal menyimpan laporan sholat.'));
  }

  // Hapus foto lama (mis. dari laporan yang ditolak) agar tidak menumpuk di storage.
  // Kegagalan di sini tidak boleh membatalkan laporan yang sudah tersimpan.
  const oldPhotoPath = (existingRow?.photo_path as string | null | undefined) ?? null;
  if (oldPhotoPath && oldPhotoPath !== (data as PrayerReport).photo_path) {
    try {
      await supabaseStorageService.deleteProof('proof-photos', oldPhotoPath);
    } catch {
      // Dibiarkan; file yatim bisa dibersihkan manual atau lewat fungsi cleanup.
    }
  }

  return data as PrayerReport;
}

export const supabasePrayerReportService: PrayerReportService = {
  async getActiveSeason(): Promise<Season> {
    return cachedRead('season', async () => {
      const supabase = getSupabaseClient();
      const { data, error } = await supabase
        .from('seasons')
        .select(SEASON_COLUMNS)
        .eq('is_active', true)
        .limit(1)
        .single();
      if (error || !data) {
        throw new Error(translateSupabaseError(error, 'Musim Ramadhan aktif belum diatur admin.'));
      }
      return data as Season;
    });
  },

  async getStudentReportsForDate(studentId: string, reportDate: string): Promise<PrayerReport[]> {
    const supabase = getSupabaseClient();
    let serverRows: PrayerReport[] = [];
    try {
      serverRows = await cachedRead(`reports_${studentId}_${reportDate}`, async () => {
      const { data, error } = await supabase
        .from('prayer_reports')
        .select(PRAYER_REPORT_COLUMNS)
        .eq('student_id', studentId)
        .eq('report_date', reportDate)
        .order('prayer', { ascending: true });
      if (error) {
        throw new Error(translateSupabaseError(error, 'Gagal memuat laporan sholat.'));
      }
      return (data as PrayerReport[]) ?? [];
      });
    } catch (err) {
      if (typeof navigator === 'undefined' || navigator.onLine) {
        if (!isSupabaseNetworkError(err)) throw err;
      }
    }

    const queued = await listOfflinePrayerReports();
    const merged = [...serverRows];
    for (const q of queued) {
      if (q.payload.student_id !== studentId || q.payload.report_date !== reportDate) continue;
      const idx = merged.findIndex((r) => r.prayer === q.payload.prayer);
      if (idx >= 0 && merged[idx].review_status === 'disetujui') continue;
      const queuedReport: PrayerReport = {
        id: q.id,
        ...q.payload,
        photo_path: null,
        proof_deleted_at: null,
        review_status: 'menunggu',
        reviewed_by: null,
        reviewed_at: null,
        reviewer_note: null,
        created_at: q.queued_at,
        updated_at: q.queued_at,
        queued_offline: true,
      };
      if (idx >= 0) merged[idx] = queuedReport;
      else merged.push(queuedReport);
    }
    return merged;
  },

  async getStudentReportsRange(studentId: string, fromDate: string, toDate: string) {
    const supabase = getSupabaseClient();
    let serverRows: PrayerReport[] = [];
    try {
      const { data, error } = await supabase
        .from('prayer_reports')
        .select(PRAYER_REPORT_COLUMNS)
        .eq('student_id', studentId)
        .gte('report_date', fromDate)
        .lte('report_date', toDate)
        .order('report_date', { ascending: true })
        .order('prayer', { ascending: true });
      if (error) {
        throw new Error(translateSupabaseError(error, 'Gagal memuat riwayat sholat.'));
      }
      serverRows = (data as PrayerReport[]) ?? [];
    } catch (err) {
      if (typeof navigator === 'undefined' || navigator.onLine) {
        if (!isSupabaseNetworkError(err)) throw err;
      }
    }

    const queued = await listOfflinePrayerReports();
    const merged = [...serverRows];
    for (const q of queued) {
      if (
        q.payload.student_id !== studentId ||
        q.payload.report_date < fromDate ||
        q.payload.report_date > toDate
      ) {
        continue;
      }
      const idx = merged.findIndex(
        (r) => r.report_date === q.payload.report_date && r.prayer === q.payload.prayer
      );
      if (idx >= 0 && merged[idx].review_status === 'disetujui') continue;
      const queuedReport: PrayerReport = {
        id: q.id,
        ...q.payload,
        photo_path: null,
        proof_deleted_at: null,
        review_status: 'menunggu',
        reviewed_by: null,
        reviewed_at: null,
        reviewer_note: null,
        created_at: q.queued_at,
        updated_at: q.queued_at,
        queued_offline: true,
      };
      if (idx >= 0) merged[idx] = queuedReport;
      else merged.push(queuedReport);
    }
    return merged;
  },

  async getRecentImamNames(studentId: string): Promise<string[]> {
    return cachedRead(`imams_${studentId}`, async () => {
      const supabase = getSupabaseClient();
      const { data, error } = await supabase
        .from('prayer_reports')
        .select('imam_name')
        .eq('student_id', studentId)
        .not('imam_name', 'is', null)
        .order('created_at', { ascending: false })
        .limit(20);
      if (error) {
        throw new Error(translateSupabaseError(error, 'Gagal memuat riwayat nama imam.'));
      }
      const set = new Set<string>();
      (data ?? []).forEach((row) => {
        const n = row.imam_name as string | null;
        if (n) set.add(n);
      });
      return Array.from(set).slice(0, 8);
    });
  },

  async submitPrayerReport(input) {
    const queueOffline = async () => {
      const id = `${input.student_id}_${input.report_date}_${input.prayer}`;
      const { photo_blob, ...rest } = input;
      await enqueueOfflinePrayerReport({
        id,
        payload: rest,
        photo_blob: photo_blob ?? null,
        queued_at: new Date().toISOString(),
      });
      const nowIso = new Date().toISOString();
      return {
        queuedOffline: true,
        report: {
          id,
          ...rest,
          photo_path: null,
          proof_deleted_at: null,
          review_status: 'menunggu' as const,
          reviewed_by: null,
          reviewed_at: null,
          reviewer_note: null,
          created_at: nowIso,
          updated_at: nowIso,
          queued_offline: true,
        },
      };
    };

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      return queueOffline();
    }

    try {
      const report = await persistToSupabase(input);
      return { report, queuedOffline: false };
    } catch (err) {
      if (isSupabaseNetworkError(err)) {
        return queueOffline();
      }
      throw err;
    }
  },

  async syncOfflineReports(): Promise<OfflineSyncResult> {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      return { syncedCount: 0, conflictCount: 0, failedCount: 0 };
    }
    const items = await listOfflinePrayerReports();
    let syncedCount = 0;
    let conflictCount = 0;
    let failedCount = 0;

    for (const item of items) {
      try {
        await persistToSupabase({ ...item.payload, photo_blob: item.photo_blob });
        await removeOfflinePrayerReport(item.id);
        syncedCount += 1;
      } catch (err) {
        if (err instanceof ApprovedReportConflictError) {
          await addOfflineConflict({
            id: item.id,
            kind: 'prayer',
            label: `Sholat ${item.payload.prayer}`,
            report_date: item.payload.report_date,
            reason: 'Laporan sudah disetujui wali di server sehingga versi luring dilewati.',
            detected_at: new Date().toISOString(),
          });
          await removeOfflinePrayerReport(item.id);
          conflictCount += 1;
        } else {
          failedCount += 1;
        }
      }
    }
    return { syncedCount, conflictCount, failedCount };
  },

  async getSunnahForDate(studentId: string, reportDate: string): Promise<SunnahReport[]> {
    return cachedRead(`sunnah_${studentId}_${reportDate}`, async () => {
      const supabase = getSupabaseClient();
      const { data, error } = await supabase
        .from('sunnah_reports')
        .select(SUNNAH_REPORT_COLUMNS)
        .eq('student_id', studentId)
        .eq('report_date', reportDate)
        .order('type', { ascending: true });
      if (error) {
        throw new Error(translateSupabaseError(error, 'Gagal memuat amalan sunnah.'));
      }
      return (data as SunnahReport[]) ?? [];
    });
  },

  async toggleSunnah(
    studentId: string,
    reportDate: string,
    type: SunnahType,
    done: boolean
  ): Promise<SunnahReport> {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('sunnah_reports')
      .upsert(
        { student_id: studentId, report_date: reportDate, type, done },
        { onConflict: 'student_id,report_date,type' }
      )
      .select(SUNNAH_REPORT_COLUMNS)
      .single();
    if (error || !data) {
      throw new Error(translateSupabaseError(error, 'Gagal memperbarui amalan sunnah.'));
    }
    return data as SunnahReport;
  },
};
