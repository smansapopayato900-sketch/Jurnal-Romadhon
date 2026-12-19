import { deleteMockBlob, getMockBlob, putMockBlob } from '../../lib/mockBlobStore';
import {
  addOfflineConflict,
  enqueueOfflinePrayerReport,
  listOfflinePrayerReports,
  removeOfflinePrayerReport,
} from '../../lib/offlineQueue';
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
import { getMockDb, saveMockDb } from './mockDb';

class ApprovedReportConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ApprovedReportConflictError';
  }
}

function deterministicHash(input: string): number {
  let hash = 0;
  for (let i = 0; i < input.length; i++) {
    hash = (hash * 31 + input.charCodeAt(i)) | 0;
  }
  return Math.abs(hash);
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Gagal konversi file'));
    };
    reader.onerror = () => reject(new Error('Gagal membaca file'));
    reader.readAsDataURL(blob);
  });
}

export const mockPhotoRuleService: PhotoRuleService = {
  async getPhotoRequirement(studentId: string, reportDate: string): Promise<PrayerName[]> {
    const db = getMockDb();
    const existing = db.photo_requirements.find(
      (r) => r.student_id === studentId && r.report_date === reportDate
    );
    if (existing) {
      return existing.prayers;
    }

    const rule = db.app_settings.photo_rule;
    let selected: PrayerName[] = ['maghrib', 'isya'];

    if (rule.mode === 'all') {
      selected = ['subuh', 'dzuhur', 'ashar', 'maghrib', 'isya'];
    } else if (rule.mode === 'fixed') {
      selected = rule.fixed_prayers.length > 0 ? rule.fixed_prayers : ['maghrib', 'isya'];
    } else {
      const pairs = rule.pairs;
      if (pairs.length > 0) {
        const idx = deterministicHash(`${studentId}:${reportDate}`) % pairs.length;
        selected = [...pairs[idx]];
      }
    }

    db.photo_requirements.push({
      student_id: studentId,
      report_date: reportDate,
      prayers: selected,
    });
    saveMockDb(db);
    return selected;
  },

  async getPhotoRuleSetting(): Promise<PhotoRuleSetting> {
    return getMockDb().app_settings.photo_rule;
  },

  async updatePhotoRuleSetting(rule: PhotoRuleSetting): Promise<void> {
    const db = getMockDb();
    db.app_settings.photo_rule = rule;
    // Reset requirement cache hari mendatang agar memakai aturan baru
    saveMockDb(db);
  },
};

export const mockStorageService: StorageService = {
  async uploadProof(bucket, path, file): Promise<string> {
    const storedInIdb = await putMockBlob(`${bucket}/${path}`, file);
    if (!storedInIdb) {
      const db = getMockDb();
      const dataUrl = await blobToDataUrl(file);
      db.mock_blobs[path] = dataUrl;
      saveMockDb(db);
    }
    return path;
  },

  async getSignedUrl(bucket, path): Promise<string | null> {
    const idbBlob = await getMockBlob(`${bucket}/${path}`);
    if (idbBlob) {
      return URL.createObjectURL(idbBlob);
    }
    const db = getMockDb();
    return db.mock_blobs[path] ?? null;
  },

  async deleteProof(bucket, path): Promise<void> {
    await deleteMockBlob(`${bucket}/${path}`);
    const db = getMockDb();
    if (path in db.mock_blobs) {
      delete db.mock_blobs[path];
      saveMockDb(db);
    }
  },
};

async function persistPrayerReportToMock(input: PrayerReportSubmitInput): Promise<PrayerReport> {
  const db = getMockDb();
  const reqPrayers = await mockPhotoRuleService.getPhotoRequirement(
    input.student_id,
    input.report_date
  );
  const photoRequired = reqPrayers.includes(input.prayer);

  const existingIdx = db.prayer_reports.findIndex(
    (r) =>
      r.student_id === input.student_id &&
      r.report_date === input.report_date &&
      r.prayer === input.prayer
  );

  if (existingIdx >= 0 && db.prayer_reports[existingIdx].review_status === 'disetujui') {
    throw new ApprovedReportConflictError(
      'Laporan yang sudah disetujui wali tidak dapat ditimpa.'
    );
  }

  let photoPath = input.photo_path ?? null;
  if (photoRequired && input.status === 'jamaah_masjid') {
    if (input.photo_blob) {
      const generatedPath = `${input.student_id}/${input.report_date}/${input.prayer}-${Date.now()}.jpg`;
      photoPath = await mockStorageService.uploadProof('proof-photos', generatedPath, input.photo_blob);
    } else if (existingIdx >= 0 && db.prayer_reports[existingIdx].photo_path) {
      photoPath = db.prayer_reports[existingIdx].photo_path;
    }

    if (!photoPath) {
      throw new Error('Foto bersama imam wajib diambil langsung dari kamera.');
    }
    if (!input.signature_data) {
      throw new Error('Tanda tangan imam wajib diisi untuk waktu sholat wajib foto.');
    }
  }

  const nowIso = new Date().toISOString();
  const student = db.profiles.find((p) => p.id === input.student_id);

  const record: PrayerReport = {
    id:
      existingIdx >= 0
        ? db.prayer_reports[existingIdx].id
        : `pr-${input.student_id}-${input.report_date}-${input.prayer}`,
    student_id: input.student_id,
    season_id: input.season_id,
    report_date: input.report_date,
    prayer: input.prayer,
    status: input.status,
    absence_reason: input.status === 'tidak' ? input.absence_reason : null,
    imam_name: input.imam_name?.trim() || null,
    photo_path: input.status === 'jamaah_masjid' ? photoPath : null,
    signature_data: input.signature_data,
    photo_required: photoRequired,
    proof_deleted_at: null,
    captured_at: input.captured_at ?? nowIso,
    review_status: 'menunggu',
    reviewed_by: null,
    reviewed_at: null,
    reviewer_note: null,
    created_at: existingIdx >= 0 ? db.prayer_reports[existingIdx].created_at : nowIso,
    updated_at: nowIso,
    student_name: student?.full_name,
    student_nis: student?.nis ?? null,
    class_name: student?.class_name,
  };

  if (existingIdx >= 0) {
    db.prayer_reports[existingIdx] = record;
  } else {
    db.prayer_reports.push(record);
  }
  saveMockDb(db);
  return record;
}

export const mockPrayerReportService: PrayerReportService = {
  async getActiveSeason(): Promise<Season> {
    const db = getMockDb();
    return db.seasons.find((s) => s.is_active) ?? db.seasons[0];
  },

  async getStudentReportsForDate(studentId: string, reportDate: string): Promise<PrayerReport[]> {
    const db = getMockDb();
    const base = db.prayer_reports.filter(
      (r) => r.student_id === studentId && r.report_date === reportDate
    );
    const queued = await listOfflinePrayerReports();
    const matchingQueued = queued.filter(
      (q) => q.payload.student_id === studentId && q.payload.report_date === reportDate
    );
    const merged = [...base];
    for (const q of matchingQueued) {
      const idx = merged.findIndex((r) => r.prayer === q.payload.prayer);
      if (idx >= 0 && merged[idx].review_status === 'disetujui') {
        continue;
      }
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

  async getStudentReportsRange(
    studentId: string,
    fromDate: string,
    toDate: string
  ): Promise<PrayerReport[]> {
    const db = getMockDb();
    const base = db.prayer_reports.filter(
      (r) =>
        r.student_id === studentId && r.report_date >= fromDate && r.report_date <= toDate
    );
    const queued = await listOfflinePrayerReports();
    const merged = [...base];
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
      if (idx >= 0 && merged[idx].review_status === 'disetujui') {
        continue;
      }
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
    const db = getMockDb();
    const names = new Set<string>();
    db.prayer_reports
      .filter((r) => r.student_id === studentId && r.imam_name)
      .forEach((r) => {
        if (r.imam_name) names.add(r.imam_name);
      });
    return Array.from(names).slice(0, 8);
  },

  async submitPrayerReport(input: PrayerReportSubmitInput) {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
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
          student_id: input.student_id,
          season_id: input.season_id,
          report_date: input.report_date,
          prayer: input.prayer,
          status: input.status,
          absence_reason: input.absence_reason,
          imam_name: input.imam_name,
          photo_path: null,
          signature_data: input.signature_data,
          photo_required: input.photo_required,
          proof_deleted_at: null,
          captured_at: input.captured_at,
          review_status: 'menunggu',
          reviewed_by: null,
          reviewed_at: null,
          reviewer_note: null,
          created_at: nowIso,
          updated_at: nowIso,
          queued_offline: true,
        },
      };
    }

    const report = await persistPrayerReportToMock(input);
    return { report, queuedOffline: false };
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
        await persistPrayerReportToMock({
          ...item.payload,
          photo_blob: item.photo_blob,
        });
        await removeOfflinePrayerReport(item.id);
        syncedCount += 1;
      } catch (err) {
        if (err instanceof ApprovedReportConflictError) {
          await addOfflineConflict({
            id: item.id,
            kind: 'prayer',
            label: `Sholat ${item.payload.prayer}`,
            report_date: item.payload.report_date,
            reason: 'Data di server sudah disetujui wali sehingga versi luring dilewati.',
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
    const db = getMockDb();
    return db.sunnah_reports.filter(
      (s) => s.student_id === studentId && s.report_date === reportDate
    );
  },

  async toggleSunnah(
    studentId: string,
    reportDate: string,
    type: SunnahType,
    done: boolean
  ): Promise<SunnahReport> {
    const db = getMockDb();
    const existing = db.sunnah_reports.find(
      (s) => s.student_id === studentId && s.report_date === reportDate && s.type === type
    );
    if (existing) {
      existing.done = done;
      saveMockDb(db);
      return existing;
    }
    const created: SunnahReport = {
      id: `sun-${studentId}-${reportDate}-${type}`,
      student_id: studentId,
      report_date: reportDate,
      type,
      done,
    };
    db.sunnah_reports.push(created);
    saveMockDb(db);
    return created;
  },
};
