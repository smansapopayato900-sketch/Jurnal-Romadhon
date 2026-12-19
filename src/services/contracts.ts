import {
  AdminBulkImportResult,
  AdminCreateUserInput,
  AdminUpdateUserInput,
  Announcement,
  AppSettingKey,
  AppSettingsMap,
  ExportLog,
  ExportProgress,
  FastingReport,
  FastingStatus,
  MemorizationGrade,
  MemorizationSubmission,
  OfflineSyncResult,
  PhotoRuleSetting,
  PrayerName,
  PrayerReport,
  PrayerReportSubmitInput,
  Profile,
  QuranReport,
  QuranUnit,
  ReminderLog,
  ReviewQueueItem,
  SchoolClass,
  Season,
  StudentAttentionItem,
  StudentNote,
  StudentProgressAnalytics,
  StudentProgressSummary,
  SunnahReport,
  SunnahType,
  Target,
  UserRole,
  WaliDashboardStats,
  WaliRecapResult,
  WeeklyExportStatus,
} from '../types';

export interface LoginInput {
  identifier: string;
  password: string;
  role: UserRole;
  remember?: boolean;
}

export interface DemoAccountInfo {
  role: UserRole;
  label: string;
  identifier: string;
  password: string;
  name: string;
}

export interface AuthService {
  toEmail(identifier: string, role: UserRole): string;
  login(input: LoginInput): Promise<Profile>;
  logout(): Promise<void>;
  getCurrentUser(): Promise<Profile | null>;
  getDemoAccounts(): DemoAccountInfo[];
}

export interface PhotoRuleService {
  getPhotoRequirement(studentId: string, reportDate: string): Promise<PrayerName[]>;
  getPhotoRuleSetting(): Promise<PhotoRuleSetting>;
  updatePhotoRuleSetting(rule: PhotoRuleSetting): Promise<void>;
}

export interface StorageService {
  uploadProof(
    bucket: 'proof-photos' | 'voice-notes',
    path: string,
    file: Blob
  ): Promise<string>;
  getSignedUrl(bucket: 'proof-photos' | 'voice-notes', path: string): Promise<string | null>;
  deleteProof(bucket: 'proof-photos' | 'voice-notes', path: string): Promise<void>;
}

export interface PrayerReportService {
  getActiveSeason(): Promise<Season>;
  getStudentReportsForDate(studentId: string, reportDate: string): Promise<PrayerReport[]>;
  getStudentReportsRange(
    studentId: string,
    fromDate: string,
    toDate: string
  ): Promise<PrayerReport[]>;
  getRecentImamNames(studentId: string): Promise<string[]>;
  submitPrayerReport(input: PrayerReportSubmitInput): Promise<{
    report: PrayerReport;
    queuedOffline: boolean;
  }>;
  syncOfflineReports(): Promise<OfflineSyncResult>;
  getSunnahForDate(studentId: string, reportDate: string): Promise<SunnahReport[]>;
  toggleSunnah(
    studentId: string,
    reportDate: string,
    type: SunnahType,
    done: boolean
  ): Promise<SunnahReport>;
}

export interface QuranReportService {
  getStudentTarget(studentId: string): Promise<Target>;
  getStudentQuranReports(studentId: string, seasonId: string): Promise<QuranReport[]>;
  addQuranReport(input: {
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
  }): Promise<QuranReport>;
}

export interface MemorizationService {
  getStudentSubmissions(studentId: string, seasonId: string): Promise<MemorizationSubmission[]>;
  submitMemorization(input: {
    student_id: string;
    season_id: string;
    report_date: string;
    surah_no: number;
    ayah_from: number;
    ayah_to: number;
    audio_blob: Blob;
    duration_sec: number;
  }): Promise<MemorizationSubmission>;
  syncOfflineSubmissions(): Promise<OfflineSyncResult>;
}

export interface FastingService {
  getStudentFastingRange(
    studentId: string,
    fromDate: string,
    toDate: string
  ): Promise<FastingReport[]>;
  upsertFasting(input: {
    student_id: string;
    report_date: string;
    status: FastingStatus;
    reason: string | null;
  }): Promise<FastingReport>;
}

export interface ReviewService {
  getReviewQueue(params: {
    waliId: string;
    includeAllClasses?: boolean;
    kind?: 'all' | 'prayer' | 'memorization';
    classId?: string;
    reportDate?: string;
    status?: 'menunggu' | 'disetujui' | 'ditolak' | 'dinilai' | 'semua';
    search?: string;
    page?: number;
    pageSize?: number;
  }): Promise<{ items: ReviewQueueItem[]; total: number }>;
  approvePrayerReport(reportId: string, reviewerId: string, note?: string): Promise<PrayerReport>;
  rejectPrayerReport(reportId: string, reviewerId: string, note: string): Promise<PrayerReport>;
  bulkApprovePrayerReports(
    reportIds: string[],
    reviewerId: string
  ): Promise<{ approvedCount: number; cleanupFailedCount: number }>;
  gradeMemorization(
    submissionId: string,
    reviewerId: string,
    grade: MemorizationGrade,
    note: string
  ): Promise<MemorizationSubmission>;
}

export interface StatsService {
  getWaliDashboardStats(
    waliId: string,
    reportDate: string,
    includeAllClasses?: boolean
  ): Promise<WaliDashboardStats>;
  getStudentsAttention(
    waliId: string,
    reportDate: string,
    includeAllClasses?: boolean
  ): Promise<StudentAttentionItem[]>;
  getRamadhanDayStrip(
    seasonStartDate: string,
    todayDate: string,
    studentId?: string
  ): Promise<Array<{ day: number; date: string; state: 'done' | 'today' | 'upcoming' }>>;
  getStudentHomeSummary(
    studentId: string,
    reportDate: string
  ): Promise<{
    prayers_done: number;
    tilawah_juz_total: number;
    fasting_today: FastingStatus | null;
    streak_days: number;
  }>;
  getStudentsProgress(params: {
    waliId?: string;
    includeAllClasses?: boolean;
    classId?: string;
    reportDate: string;
    seasonStartDate?: string;
    search?: string;
    page?: number;
    pageSize?: number;
  }): Promise<{ items: StudentProgressSummary[]; total: number }>;
  getWaliRecap(params: {
    waliId: string;
    includeAllClasses?: boolean;
    classId?: string;
    fromDate: string;
    toDate: string;
  }): Promise<WaliRecapResult>;
  getStudentDetail(studentId: string): Promise<{
    profile: Profile;
    prayers: PrayerReport[];
    quran: QuranReport[];
    memorizations: MemorizationSubmission[];
    fasting: FastingReport[];
    notes: StudentNote[];
  }>;
  getStudentProgressAnalytics(params: {
    studentId: string;
    classId: string | null;
    seasonId: string;
    seasonStartDate: string;
    todayDate: string;
  }): Promise<StudentProgressAnalytics>;
  addStudentNote(studentId: string, waliId: string, note: string): Promise<StudentNote>;
  sendReminder(studentId: string, sentBy: string, kind?: string): Promise<ReminderLog>;
}

export interface AnnouncementService {
  listAnnouncements(classId?: string | null): Promise<Announcement[]>;
  createAnnouncement(input: {
    title: string;
    body: string;
    target_class_id: string | null;
    created_by: string;
  }): Promise<Announcement>;
  deleteAnnouncement(id: string): Promise<void>;
}

export interface AdminService {
  listUsers(params?: {
    role?: UserRole | 'all';
    classId?: string;
    search?: string;
    page?: number;
    pageSize?: number;
  }): Promise<{ items: Profile[]; total: number }>;
  listWaliProfiles(): Promise<Profile[]>;
  createUser(input: AdminCreateUserInput): Promise<Profile>;
  createUsersBulk(users: AdminCreateUserInput[]): Promise<AdminBulkImportResult>;
  updateUser(input: AdminUpdateUserInput): Promise<Profile>;
  resetUserPassword(userId: string, newPassword: string): Promise<void>;
  listClasses(): Promise<SchoolClass[]>;
  createClass(input: { name: string; grade: string }): Promise<SchoolClass>;
  updateClass(id: string, input: { name: string; grade: string }): Promise<SchoolClass>;
  deleteClass(id: string): Promise<void>;
  listSeasons(): Promise<Season[]>;
  createSeason(input: Omit<Season, 'id'>): Promise<Season>;
  updateSeason(id: string, input: Omit<Season, 'id'>): Promise<Season>;
  setActiveSeason(seasonId: string): Promise<void>;
  getSetting<K extends AppSettingKey>(key: K): Promise<AppSettingsMap[K]>;
  updateSetting<K extends AppSettingKey>(key: K, value: AppSettingsMap[K]): Promise<void>;
  getDefaultTarget(): Promise<Target>;
  updateDefaultTarget(input: {
    daily_tilawah_juz: number;
    hafalan_target_ayat: number;
  }): Promise<Target>;
  toggleUserActive(userId: string, isActive: boolean): Promise<void>;
  assignStudentWali(studentId: string, waliId: string | null): Promise<void>;
  bulkAssignStudentsWali(studentIds: string[], waliId: string | null): Promise<number>;
  assignClassWali(classId: string, waliId: string | null): Promise<number>;
}

export interface ExportService {
  getExportLogs(): Promise<ExportLog[]>;
  isWeeklyExportOverdue(todayDate: string): Promise<boolean>;
  getWeeklyExportStatus(todayDate: string): Promise<WeeklyExportStatus>;
  generateZipExport(params: {
    exportedBy: string;
    rangeFrom: string;
    rangeTo: string;
    onProgress?: (progress: ExportProgress) => void;
  }): Promise<{ blob: Blob; filename: string; log: ExportLog }>;
}
