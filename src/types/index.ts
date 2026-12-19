export type UserRole = 'siswa' | 'wali' | 'admin';

export type PrayerName = 'subuh' | 'dzuhur' | 'ashar' | 'maghrib' | 'isya';

export type PrayerStatus = 'jamaah_masjid' | 'jamaah_rumah' | 'munfarid' | 'tidak';

export type AbsenceReason = 'haid' | 'sakit' | 'safar' | 'lainnya';

export type ReviewStatus = 'menunggu' | 'disetujui' | 'ditolak';

export type SunnahType = 'tarawih' | 'witir' | 'dhuha' | 'tahajud' | 'rawatib';

export type QuranUnit = 'halaman' | 'juz' | 'ayat';

export type MemorizationReviewStatus = 'menunggu' | 'dinilai';

export type MemorizationGrade = 'lancar' | 'perlu_diulang' | 'belum_lancar';

export type FastingStatus = 'penuh' | 'tidak' | 'uzur';

export type PhotoRuleMode = 'random_pairs' | 'fixed' | 'all';

export interface Profile {
  id: string;
  role: UserRole;
  full_name: string;
  nis: string | null;
  username: string | null;
  class_id: string | null;
  wali_id: string | null;
  is_active: boolean;
  created_at: string;
  class_name?: string;
}

export interface SchoolClass {
  id: string;
  name: string;
  grade: string;
}

export interface Season {
  id: string;
  hijri_year: string;
  start_date: string;
  end_date: string;
  is_active: boolean;
}

export interface PrayerReport {
  id: string;
  student_id: string;
  season_id: string;
  report_date: string;
  prayer: PrayerName;
  status: PrayerStatus;
  absence_reason: AbsenceReason | null;
  imam_name: string | null;
  photo_path: string | null;
  signature_data: string | null;
  photo_required: boolean;
  proof_deleted_at: string | null;
  captured_at: string | null;
  review_status: ReviewStatus;
  reviewed_by: string | null;
  reviewed_at: string | null;
  reviewer_note: string | null;
  created_at: string;
  updated_at: string;
  student_name?: string;
  student_nis?: string | null;
  class_name?: string;
  cleanup_warning?: boolean;
  queued_offline?: boolean;
}

export interface PhotoRequirement {
  student_id: string;
  report_date: string;
  prayers: PrayerName[];
}

export interface SunnahReport {
  id: string;
  student_id: string;
  report_date: string;
  type: SunnahType;
  done: boolean;
}

export interface QuranReport {
  id: string;
  student_id: string;
  season_id: string;
  report_date: string;
  unit: QuranUnit;
  amount: number;
  surah_from: number | null;
  ayah_from: number | null;
  surah_to: number | null;
  ayah_to: number | null;
  note: string | null;
  created_at: string;
}

export interface MemorizationSubmission {
  id: string;
  student_id: string;
  season_id: string;
  report_date: string;
  surah_no: number;
  ayah_from: number;
  ayah_to: number;
  audio_path: string | null;
  audio_deleted_at: string | null;
  duration_sec: number;
  review_status: MemorizationReviewStatus;
  grade: MemorizationGrade | null;
  reviewer_note: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_at: string;
  student_name?: string;
  class_name?: string;
  cleanup_warning?: boolean;
  queued_offline?: boolean;
}

export interface FastingReport {
  id: string;
  student_id: string;
  report_date: string;
  status: FastingStatus;
  reason: string | null;
}

export interface Target {
  id: string;
  student_id: string | null;
  daily_tilawah_juz: number;
  hafalan_target_ayat: number;
}

export interface StudentNote {
  id: string;
  student_id: string;
  wali_id: string;
  note: string;
  created_at: string;
}

export interface Announcement {
  id: string;
  title: string;
  body: string;
  target_class_id: string | null;
  created_by: string;
  created_at: string;
}

export interface ReminderLog {
  id: string;
  student_id: string;
  sent_by: string;
  kind: string;
  sent_at: string;
}

export interface ExportLog {
  id: string;
  exported_by: string;
  range_from: string;
  range_to: string;
  tables: string[];
  row_count: number;
  created_at: string;
}

export interface PhotoRuleSetting {
  mode: PhotoRuleMode;
  pairs: [PrayerName, PrayerName][];
  fixed_prayers: PrayerName[];
}

export interface ExportScheduleSetting {
  day_of_week: number; // 1 = Senin ... 7 = Minggu
  time: string; // HH:mm
}

export interface PrayerLocationSetting {
  lat: number;
  lng: number;
  method: number;
  timezone: string;
  city_label: string;
}

export interface AppSettingsMap {
  photo_rule: PhotoRuleSetting;
  export_schedule: ExportScheduleSetting;
  leaderboard_enabled: { enabled: boolean };
  prayer_location: PrayerLocationSetting;
}

export type AppSettingKey = keyof AppSettingsMap;

export interface AppSetting<K extends AppSettingKey = AppSettingKey> {
  key: K;
  value: AppSettingsMap[K];
}

export interface PrayerSchedule {
  date: string;
  imsak: string;
  subuh: string;
  dzuhur: string;
  ashar: string;
  maghrib: string;
  isya: string;
  source: 'aladhan' | 'cache' | 'fallback';
}

export interface PrayerReportSubmitInput {
  student_id: string;
  season_id: string;
  report_date: string;
  prayer: PrayerName;
  status: PrayerStatus;
  absence_reason: AbsenceReason | null;
  imam_name: string | null;
  photo_blob?: Blob | null;
  photo_path?: string | null;
  signature_data: string | null;
  photo_required: boolean;
  captured_at: string | null;
}

export interface WaliDashboardStats {
  total_students: number;
  reported_today: number;
  pending_reviews: number;
  pending_memorizations: number;
  full_fasting_today: number;
  report_completion_pct: number;
  jamaah_by_prayer: Record<PrayerName, number>;
  ramadhan_targets: {
    sholat_pct: number;
    tilawah_pct: number;
    hafalan_pct: number;
    puasa_pct: number;
  };
}

export interface ReviewQueueItem {
  id: string;
  kind: 'prayer' | 'memorization';
  student_id: string;
  student_name: string;
  class_id?: string | null;
  class_name: string;
  report_date: string;
  label: string;
  has_photo: boolean;
  has_signature: boolean;
  has_audio: boolean;
  submitted_at: string;
  review_status: ReviewStatus | MemorizationReviewStatus;
  prayer_report?: PrayerReport;
  memorization_submission?: MemorizationSubmission;
}

export interface StudentAttentionItem {
  student_id: string;
  student_name: string;
  class_name: string;
  nis: string | null;
  missing_days: number;
  last_report_date: string | null;
  reason: string;
}

export interface StudentProgressSummary {
  student_id: string;
  student_name: string;
  nis: string | null;
  class_id?: string | null;
  class_name: string;
  today_prayers_count: number;
  today_fasting?: FastingStatus | null;
  prayer_attendance_pct: number;
  tilawah_total_juz: number;
  memorization_approved_ayat: number;
  fasting_full_days: number;
  streak_days: number;
}

export interface WaliRecapStudentRow {
  student_id: string;
  student_name: string;
  nis: string | null;
  class_id: string | null;
  class_name: string;
  days_count: number;
  prayers_completed: number;
  prayers_expected: number;
  prayers_jamaah_masjid: number;
  prayers_jamaah_rumah: number;
  prayers_munfarid: number;
  prayers_tidak: number;
  prayer_attendance_pct: number;
  tilawah_juz: number;
  memorization_ayat_lancar: number;
  fasting_full_days: number;
  fasting_uzur_days: number;
}

export interface WaliRecapClassRow {
  class_id: string;
  class_name: string;
  student_count: number;
  avg_prayer_attendance_pct: number;
  total_prayers_completed: number;
  total_tilawah_juz: number;
  total_memorization_ayat_lancar: number;
  avg_fasting_full_days: number;
}

export interface WaliRecapResult {
  from_date: string;
  to_date: string;
  days_count: number;
  students: WaliRecapStudentRow[];
  classes: WaliRecapClassRow[];
}

export interface StudentCalendarDay {
  day: number;
  date: string;
  state: 'full' | 'partial' | 'missed' | 'today' | 'upcoming';
  prayers_count: number;
  fasting_status: FastingStatus | null;
  tilawah_juz: number;
}

export interface StudentProgressAnalytics {
  prayers_by_time: Record<PrayerName, number>;
  status_counts: Record<PrayerStatus, number>;
  attendance_pct: number;
  total_reported_prayers: number;
  subuh_jamaah_days: number;
  streak_days: number;
  total_tilawah_juz: number;
  full_fasting_days: number;
  calendar_days: StudentCalendarDay[];
  leaderboard_enabled: boolean;
  class_leaderboard: Array<{
    student_id: string;
    student_name: string;
    score: number;
    prayers_count: number;
    tilawah_juz: number;
  }>;
}

export interface AdminCreateUserInput {
  role: UserRole;
  full_name: string;
  nis?: string | null;
  username?: string | null;
  email?: string | null;
  password: string;
  class_id?: string | null;
  wali_id?: string | null;
}

export interface AdminUpdateUserInput {
  id: string;
  role: UserRole;
  full_name: string;
  nis?: string | null;
  username?: string | null;
  class_id?: string | null;
  wali_id?: string | null;
  is_active: boolean;
}

export interface AdminBulkImportResult {
  successCount: number;
  failedCount: number;
  results: Array<{
    identifier: string;
    full_name: string;
    ok: boolean;
    error?: string;
  }>;
}

export interface ExportProgress {
  step: string;
  current: number;
  total: number;
  percent: number;
}

export interface WeeklyExportStatus {
  overdue: boolean;
  schedule: ExportScheduleSetting;
  scheduledLabel: string;
  lastExportAt: string | null;
}

export interface OfflineSyncResult {
  syncedCount: number;
  conflictCount: number;
  failedCount: number;
}

