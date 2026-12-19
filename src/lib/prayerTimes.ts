import { PrayerName, PrayerSchedule } from '../types';
import { getCurrentTimeInTimezone, getTodayReportDate } from './dates';
import { env } from './env';

const CACHE_PREFIX = 'jr_prayer_schedule_';

const FALLBACK_SCHEDULE: Omit<PrayerSchedule, 'date' | 'source'> = {
  imsak: '04:41',
  subuh: '04:51',
  dzuhur: '12:12',
  ashar: '15:24',
  maghrib: '18:16',
  isya: '19:25',
};

function sanitizeTime(raw: string | undefined, fallback: string): string {
  if (!raw) return fallback;
  const match = raw.match(/\d{2}:\d{2}/);
  return match ? match[0] : fallback;
}

export async function getPrayerScheduleForDate(
  reportDate: string = getTodayReportDate(),
  lat: number = env.prayerLat,
  lng: number = env.prayerLng,
  method: number = env.prayerMethod
): Promise<PrayerSchedule> {
  const cacheKey = `${CACHE_PREFIX}${reportDate}_${lat.toFixed(2)}_${lng.toFixed(2)}_${method}`;

  try {
    const cachedRaw = localStorage.getItem(cacheKey);
    if (cachedRaw) {
      const parsed = JSON.parse(cachedRaw) as PrayerSchedule;
      return { ...parsed, source: 'cache' };
    }
  } catch {
    // Abaikan error cache localStorage
  }

  const [y, m, d] = reportDate.split('-');
  const aladhanDate = `${d}-${m}-${y}`;
  const url = `https://api.aladhan.com/v1/timings/${aladhanDate}?latitude=${lat}&longitude=${lng}&method=${method}`;

  try {
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error('Gagal memuat jadwal sholat');
    }
    const payload = (await response.json()) as {
      data?: {
        timings?: Record<string, string>;
      };
    };
    const timings = payload.data?.timings;
    if (!timings) {
      throw new Error('Format jadwal sholat tidak valid');
    }

    const schedule: PrayerSchedule = {
      date: reportDate,
      imsak: sanitizeTime(timings.Imsak, FALLBACK_SCHEDULE.imsak),
      subuh: sanitizeTime(timings.Fajr, FALLBACK_SCHEDULE.subuh),
      dzuhur: sanitizeTime(timings.Dhuhr, FALLBACK_SCHEDULE.dzuhur),
      ashar: sanitizeTime(timings.Asr, FALLBACK_SCHEDULE.ashar),
      maghrib: sanitizeTime(timings.Maghrib, FALLBACK_SCHEDULE.maghrib),
      isya: sanitizeTime(timings.Isha, FALLBACK_SCHEDULE.isya),
      source: 'aladhan',
    };

    try {
      localStorage.setItem(cacheKey, JSON.stringify(schedule));
    } catch {
      // Abaikan jika kuota penyimpanan penuh
    }

    return schedule;
  } catch {
    return {
      date: reportDate,
      ...FALLBACK_SCHEDULE,
      source: 'fallback',
    };
  }
}

export interface NextPrayerInfo {
  prayer: PrayerName;
  label: string;
  time: string;
  remainingMinutes: number;
  remainingSeconds: number;
  clockCountdown: string;
  countdownText: string;
  isTomorrow: boolean;
}

const PRAYER_LABELS: Record<PrayerName, string> = {
  subuh: 'Subuh',
  dzuhur: 'Dzuhur',
  ashar: 'Ashar',
  maghrib: 'Maghrib',
  isya: 'Isya',
};

function toTotalSeconds(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return ((h || 0) * 60 + (m || 0)) * 60;
}

function formatClockCountdown(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function getNextPrayerInfo(
  schedule: PrayerSchedule,
  timezone: string = env.timezone
): NextPrayerInfo {
  const now = getCurrentTimeInTimezone(timezone);
  const nowSeconds = now.hours * 3600 + now.minutes * 60 + now.seconds;
  const order: PrayerName[] = ['subuh', 'dzuhur', 'ashar', 'maghrib', 'isya'];

  for (const prayer of order) {
    const targetSeconds = toTotalSeconds(schedule[prayer]);
    if (targetSeconds > nowSeconds) {
      const diffSec = targetSeconds - nowSeconds;
      const diffMin = Math.ceil(diffSec / 60);
      const hrs = Math.floor(diffSec / 3600);
      const mins = Math.floor((diffSec % 3600) / 60);
      return {
        prayer,
        label: PRAYER_LABELS[prayer],
        time: schedule[prayer],
        remainingMinutes: diffMin,
        remainingSeconds: diffSec,
        clockCountdown: formatClockCountdown(diffSec),
        countdownText: hrs > 0 ? `${hrs} jam ${mins} menit lagi` : `${mins} menit lagi`,
        isTomorrow: false,
      };
    }
  }

  // Setelah Isya -> Subuh besok
  const subuhSeconds = toTotalSeconds(schedule.subuh);
  const diffSec = 24 * 3600 - nowSeconds + subuhSeconds;
  const diffMin = Math.ceil(diffSec / 60);
  const hrs = Math.floor(diffSec / 3600);
  const mins = Math.floor((diffSec % 3600) / 60);
  return {
    prayer: 'subuh',
    label: PRAYER_LABELS.subuh,
    time: schedule.subuh,
    remainingMinutes: diffMin,
    remainingSeconds: diffSec,
    clockCountdown: formatClockCountdown(diffSec),
    countdownText: `${hrs} jam ${mins} menit lagi`,
    isTomorrow: true,
  };
}
