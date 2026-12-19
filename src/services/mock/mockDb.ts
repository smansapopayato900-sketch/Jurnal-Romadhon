import { getTodayReportDate, addDaysToReportDate } from '../../lib/dates';
import {
  Announcement,
  AppSettingsMap,
  ExportLog,
  FastingReport,
  MemorizationSubmission,
  PhotoRequirement,
  PrayerName,
  PrayerReport,
  Profile,
  QuranReport,
  ReminderLog,
  SchoolClass,
  Season,
  StudentNote,
  SunnahReport,
  Target,
} from '../../types';

export interface MockDatabaseState {
  classes: SchoolClass[];
  profiles: Profile[];
  seasons: Season[];
  app_settings: AppSettingsMap;
  photo_requirements: PhotoRequirement[];
  prayer_reports: PrayerReport[];
  sunnah_reports: SunnahReport[];
  quran_reports: QuranReport[];
  memorization_submissions: MemorizationSubmission[];
  fasting_reports: FastingReport[];
  targets: Target[];
  student_notes: StudentNote[];
  announcements: Announcement[];
  reminders_log: ReminderLog[];
  export_logs: ExportLog[];
  mock_blobs: Record<string, string>;
  mock_passwords?: Record<string, string>;
}

const STORAGE_KEY = 'jurnal_ramadhan_mock_db_v1';

// Gambar SVG kecil (data URL) untuk bukti foto contoh di antrean verifikasi mock
const SAMPLE_SVG_PHOTO =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="480" height="360" viewBox="0 0 480 360">
      <defs>
        <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#4BE0EE"/>
          <stop offset="100%" stop-color="#1FBBD0"/>
        </linearGradient>
      </defs>
      <rect width="480" height="360" fill="url(#g)"/>
      <rect x="40" y="210" width="400" height="110" rx="24" fill="#F4FDFE" opacity="0.92"/>
      <circle cx="170" cy="135" r="46" fill="#FFE9A8"/>
      <circle cx="310" cy="145" r="40" fill="#FFE9A8"/>
      <text x="240" y="258" text-anchor="middle" font-family="sans-serif" font-size="20" font-weight="bold" fill="#0A3D4D">Bukti Foto Sholat Berjamaah</text>
      <text x="240" y="288" text-anchor="middle" font-family="sans-serif" font-size="14" fill="#3F6B78">Masjid Nurul Hikmah · Bersama Imam</text>
    </svg>`
  );

const SAMPLE_SIGNATURE_PATH =
  'M24 72 L46 42 L68 78 L96 36 L124 66 L158 58 L194 46 L232 62';

function createSeedState(): MockDatabaseState {
  const today = getTodayReportDate();
  const seasonStart = addDaysToReportDate(today, -11); // Hari ke-12 Ramadhan
  const seasonEnd = addDaysToReportDate(seasonStart, 29);
  const yesterday = addDaysToReportDate(today, -1);
  const twoDaysAgo = addDaysToReportDate(today, -2);

  const classes: SchoolClass[] = [
    { id: 'cls-11-ipa-1', name: 'XI IPA 1', grade: '11' },
    { id: 'cls-11-ipa-2', name: 'XI IPA 2', grade: '11' },
    { id: 'cls-10-a', name: 'X Merdeka A', grade: '10' },
  ];

  const waliId = 'usr-wali-1';
  const wali2Id = 'usr-wali-2';
  const adminId = 'usr-admin-1';

  const students: Array<{ id: string; name: string; nis: string; classId: string; wali: string }> = [
    { id: 'usr-siswa-1', name: 'Ahmad Fauzan', nis: '2026001', classId: 'cls-11-ipa-1', wali: waliId },
    { id: 'usr-siswa-2', name: 'Aisyah Azzahra', nis: '2026002', classId: 'cls-11-ipa-1', wali: waliId },
    { id: 'usr-siswa-3', name: 'Muhammad Rizky', nis: '2026003', classId: 'cls-11-ipa-1', wali: waliId },
    { id: 'usr-siswa-4', name: 'Siti Fatimah', nis: '2026004', classId: 'cls-11-ipa-1', wali: waliId },
    { id: 'usr-siswa-5', name: 'Zaid Al-Harits', nis: '2026005', classId: 'cls-11-ipa-1', wali: waliId },
    { id: 'usr-siswa-6', name: 'Nabila Khairunnisa', nis: '2026006', classId: 'cls-11-ipa-2', wali: waliId },
    { id: 'usr-siswa-7', name: 'Farhan Ramadhan', nis: '2026007', classId: 'cls-11-ipa-2', wali: waliId },
    { id: 'usr-siswa-8', name: 'Hafizah Salsabila', nis: '2026008', classId: 'cls-11-ipa-2', wali: waliId },
    { id: 'usr-siswa-9', name: 'Ibrahim Hakim', nis: '2026009', classId: 'cls-11-ipa-2', wali: waliId },
    { id: 'usr-siswa-10', name: 'Maryam Lathifah', nis: '2026010', classId: 'cls-10-a', wali: wali2Id },
  ];

  const profiles: Profile[] = [
    {
      id: adminId,
      role: 'admin',
      full_name: 'Hendra Wijaya, M.Pd',
      nis: null,
      username: 'admin.sekolah',
      class_id: null,
      wali_id: null,
      is_active: true,
      created_at: `${seasonStart}T06:00:00Z`,
    },
    {
      id: waliId,
      role: 'wali',
      full_name: 'Ridwan Kamil, S.Pd.I',
      nis: null,
      username: 'ust.ridwan',
      class_id: 'cls-11-ipa-1',
      wali_id: null,
      is_active: true,
      created_at: `${seasonStart}T06:00:00Z`,
      class_name: 'XI IPA 1',
    },
    {
      id: wali2Id,
      role: 'wali',
      full_name: 'Aminah Rahmawati, Lc',
      nis: null,
      username: 'ustz.aminah',
      class_id: 'cls-10-a',
      wali_id: null,
      is_active: true,
      created_at: `${seasonStart}T06:00:00Z`,
      class_name: 'X Merdeka A',
    },
    ...students.map((s) => ({
      id: s.id,
      role: 'siswa' as const,
      full_name: s.name,
      nis: s.nis,
      username: null,
      class_id: s.classId,
      wali_id: s.wali,
      is_active: true,
      created_at: `${seasonStart}T06:00:00Z`,
      class_name: classes.find((c) => c.id === s.classId)?.name,
    })),
  ];

  const seasons: Season[] = [
    {
      id: 'season-1448h',
      hijri_year: '1448 H',
      start_date: seasonStart,
      end_date: seasonEnd,
      is_active: true,
    },
  ];

  const prayerReports: PrayerReport[] = [];
  const mockBlobs: Record<string, string> = {};

  // Data historis 5 hari terakhir untuk siswa 1..8 agar grafik & streak nyata
  const allPrayers: PrayerName[] = ['subuh', 'dzuhur', 'ashar', 'maghrib', 'isya'];
  for (let dOffset = -5; dOffset <= -1; dOffset++) {
    const rDate = addDaysToReportDate(today, dOffset);
    students.slice(0, 7).forEach((stu, idx) => {
      allPrayers.forEach((p, pIdx) => {
        const status =
          (idx + pIdx) % 4 === 0
            ? 'jamaah_rumah'
            : (idx + pIdx) % 7 === 0
              ? 'munfarid'
              : 'jamaah_masjid';
        prayerReports.push({
          id: `pr-${stu.id}-${rDate}-${p}`,
          student_id: stu.id,
          season_id: 'season-1448h',
          report_date: rDate,
          prayer: p,
          status,
          absence_reason: null,
          imam_name: status === 'jamaah_masjid' ? 'Ust. Abdullah' : null,
          photo_path: null,
          signature_data: status === 'jamaah_masjid' && pIdx % 2 === 0 ? SAMPLE_SIGNATURE_PATH : null,
          photo_required: pIdx % 2 === 0,
          proof_deleted_at: `${rDate}T20:15:00Z`,
          captured_at: `${rDate}T12:15:00Z`,
          review_status: 'disetujui',
          reviewed_by: waliId,
          reviewed_at: `${rDate}T20:15:00Z`,
          reviewer_note: null,
          created_at: `${rDate}T12:15:00Z`,
          updated_at: `${rDate}T20:15:00Z`,
          student_name: stu.name,
          student_nis: stu.nis,
          class_name: classes.find((c) => c.id === stu.classId)?.name,
        });
      });
    });
  }

  // Laporan hari ini untuk siswa 2..7 (siswa 1 baru Subuh & Dzuhur agar siswa bisa demo lapor sholat lainnya!)
  const todaySeed: Array<{
    stuIdx: number;
    prayers: PrayerName[];
    pendingPhoto?: PrayerName;
  }> = [
    { stuIdx: 0, prayers: ['subuh', 'dzuhur'] },
    { stuIdx: 1, prayers: ['subuh', 'dzuhur', 'ashar'], pendingPhoto: 'subuh' },
    { stuIdx: 2, prayers: ['subuh', 'dzuhur', 'ashar', 'maghrib'], pendingPhoto: 'dzuhur' },
    { stuIdx: 3, prayers: ['subuh', 'dzuhur'], pendingPhoto: 'subuh' },
    { stuIdx: 4, prayers: ['subuh', 'dzuhur', 'ashar'], pendingPhoto: 'ashar' },
    { stuIdx: 5, prayers: ['subuh', 'dzuhur', 'ashar', 'maghrib', 'isya'], pendingPhoto: 'maghrib' },
    { stuIdx: 6, prayers: ['subuh', 'dzuhur', 'ashar'] },
  ];

  todaySeed.forEach(({ stuIdx, prayers, pendingPhoto }) => {
    const stu = students[stuIdx];
    prayers.forEach((p, idx) => {
      const isPendingPhoto = pendingPhoto === p;
      const photoPath = isPendingPhoto ? `${stu.id}/${today}/${p}.jpg` : null;
      if (photoPath) {
        mockBlobs[photoPath] = SAMPLE_SVG_PHOTO;
      }
      const reviewStatus = isPendingPhoto || stuIdx === 2 ? 'menunggu' : 'disetujui';
      prayerReports.push({
        id: `pr-${stu.id}-${today}-${p}`,
        student_id: stu.id,
        season_id: 'season-1448h',
        report_date: today,
        prayer: p,
        status: idx % 3 === 2 && !isPendingPhoto ? 'jamaah_rumah' : 'jamaah_masjid',
        absence_reason: null,
        imam_name: isPendingPhoto ? 'Ust. Ahmad Syarif' : 'Ust. Hasan Basri',
        photo_path: photoPath,
        signature_data: isPendingPhoto ? SAMPLE_SIGNATURE_PATH : null,
        photo_required: isPendingPhoto,
        proof_deleted_at: reviewStatus === 'disetujui' ? `${today}T13:10:00Z` : null,
        captured_at: `${today}T05:10:00Z`,
        review_status: reviewStatus,
        reviewed_by: reviewStatus === 'disetujui' ? waliId : null,
        reviewed_at: reviewStatus === 'disetujui' ? `${today}T13:10:00Z` : null,
        reviewer_note: null,
        created_at: `${today}T05:12:00Z`,
        updated_at: `${today}T05:12:00Z`,
        student_name: stu.name,
        student_nis: stu.nis,
        class_name: classes.find((c) => c.id === stu.classId)?.name,
      });
    });
  });

  // Siswa 8 & 9 sengaja belum lapor hari ini & kemarin agar muncul di daftar 'Perlu perhatian'
  const quranReports: QuranReport[] = [
    {
      id: 'qr-1',
      student_id: 'usr-siswa-1',
      season_id: 'season-1448h',
      report_date: today,
      unit: 'juz',
      amount: 1,
      surah_from: 2,
      ayah_from: 1,
      surah_to: 2,
      ayah_to: 141,
      note: 'Tilawah ba’da Subuh',
      created_at: `${today}T05:45:00Z`,
    },
    {
      id: 'qr-2',
      student_id: 'usr-siswa-2',
      season_id: 'season-1448h',
      report_date: today,
      unit: 'juz',
      amount: 1.5,
      surah_from: 3,
      ayah_from: 1,
      surah_to: 3,
      ayah_to: 120,
      note: null,
      created_at: `${today}T06:15:00Z`,
    },
    {
      id: 'qr-3',
      student_id: 'usr-siswa-3',
      season_id: 'season-1448h',
      report_date: yesterday,
      unit: 'halaman',
      amount: 14,
      surah_from: 4,
      ayah_from: 1,
      surah_to: 4,
      ayah_to: 85,
      note: null,
      created_at: `${yesterday}T16:15:00Z`,
    },
  ];

  const memorizations: MemorizationSubmission[] = [
    {
      id: 'mem-1',
      student_id: 'usr-siswa-2',
      season_id: 'season-1448h',
      report_date: today,
      surah_no: 78,
      ayah_from: 1,
      ayah_to: 20,
      audio_path: `usr-siswa-2/${today}/an-naba-1-20.webm`,
      audio_deleted_at: null,
      duration_sec: 46,
      review_status: 'menunggu',
      grade: null,
      reviewer_note: null,
      reviewed_by: null,
      reviewed_at: null,
      created_at: `${today}T07:15:00Z`,
      student_name: 'Aisyah Azzahra',
      class_name: 'XI IPA 1',
    },
    {
      id: 'mem-2',
      student_id: 'usr-siswa-5',
      season_id: 'season-1448h',
      report_date: today,
      surah_no: 67,
      ayah_from: 1,
      ayah_to: 15,
      audio_path: `usr-siswa-5/${today}/al-mulk-1-15.webm`,
      audio_deleted_at: null,
      duration_sec: 58,
      review_status: 'menunggu',
      grade: null,
      reviewer_note: null,
      reviewed_by: null,
      reviewed_at: null,
      created_at: `${today}T08:05:00Z`,
      student_name: 'Zaid Al-Harits',
      class_name: 'XI IPA 1',
    },
    {
      id: 'mem-3',
      student_id: 'usr-siswa-1',
      season_id: 'season-1448h',
      report_date: twoDaysAgo,
      surah_no: 78,
      ayah_from: 1,
      ayah_to: 15,
      audio_path: null,
      audio_deleted_at: `${yesterday}T09:00:00Z`,
      duration_sec: 42,
      review_status: 'dinilai',
      grade: 'lancar',
      reviewer_note: 'Makhraj baik, pertahankan tartil.',
      reviewed_by: waliId,
      reviewed_at: `${yesterday}T09:00:00Z`,
      created_at: `${twoDaysAgo}T17:10:00Z`,
      student_name: 'Ahmad Fauzan',
      class_name: 'XI IPA 1',
    },
  ];

  const fastingReports: FastingReport[] = students.slice(0, 7).map((s, idx) => ({
    id: `fast-${s.id}-${today}`,
    student_id: s.id,
    report_date: today,
    status: idx === 3 ? 'uzur' : 'penuh',
    reason: idx === 3 ? 'Haid' : null,
  }));

  const announcements: Announcement[] = [
    {
      id: 'ann-1',
      title: 'Jadwal Setoran Hafalan Pekan ke-2',
      body: 'Siswa kelas XI diharapkan menyetorkan minimal Surah An-Naba ayat 1-30 sebelum hari Jumat pukul 16.00 WITA.',
      target_class_id: null,
      created_by: waliId,
      created_at: `${yesterday}T09:30:00Z`,
    },
    {
      id: 'ann-2',
      title: 'Pengingat Foto Sholat Berjamaah',
      body: 'Pastikan foto bersama imam diambil langsung melalui kamera dan tanda tangan imam diisi dengan jelas.',
      target_class_id: 'cls-11-ipa-1',
      created_by: adminId,
      created_at: `${twoDaysAgo}T08:00:00Z`,
    },
  ];

  return {
    classes,
    profiles,
    seasons,
    app_settings: {
      photo_rule: {
        mode: 'random_pairs',
        pairs: [
          ['subuh', 'dzuhur'],
          ['dzuhur', 'ashar'],
          ['ashar', 'maghrib'],
          ['maghrib', 'isya'],
          ['subuh', 'isya'],
        ],
        fixed_prayers: ['maghrib', 'isya'],
      },
      export_schedule: {
        day_of_week: 1,
        time: '08:00',
      },
      leaderboard_enabled: { enabled: false },
      prayer_location: {
        lat: -5.147665,
        lng: 119.432732,
        method: 20,
        timezone: 'Asia/Makassar',
        city_label: 'Makassar',
      },
    },
    photo_requirements: [],
    prayer_reports: prayerReports,
    sunnah_reports: [
      { id: 'sun-1', student_id: 'usr-siswa-1', report_date: today, type: 'dhuha', done: true },
      { id: 'sun-2', student_id: 'usr-siswa-1', report_date: today, type: 'rawatib', done: true },
    ],
    quran_reports: quranReports,
    memorization_submissions: memorizations,
    fasting_reports: fastingReports,
    targets: [{ id: 'target-default', student_id: null, daily_tilawah_juz: 1, hafalan_target_ayat: 30 }],
    student_notes: [
      {
        id: 'note-1',
        student_id: 'usr-siswa-8',
        wali_id: waliId,
        note: 'Sudah 2 hari belum mengisi laporan sholat, perlu diingatkan saat jam perwalian.',
        created_at: `${yesterday}T19:00:00Z`,
      },
    ],
    announcements,
    reminders_log: [],
    export_logs: [],
    mock_blobs: mockBlobs,
    mock_passwords: {},
  };
}

let cachedState: MockDatabaseState | null = null;

export function getMockDb(): MockDatabaseState {
  if (cachedState) return cachedState;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      cachedState = JSON.parse(raw) as MockDatabaseState;
      return cachedState;
    }
  } catch {
    // Gunakan seed baru jika gagal baca localStorage
  }
  cachedState = createSeedState();
  saveMockDb(cachedState);
  return cachedState;
}

export function saveMockDb(state: MockDatabaseState): void {
  cachedState = state;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Abaikan jika localStorage penuh
  }
}

export function resetMockDb(): void {
  cachedState = createSeedState();
  saveMockDb(cachedState);
}
