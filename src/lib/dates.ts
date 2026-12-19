import { addDays, differenceInCalendarDays } from 'date-fns';
import { env } from './env';

export function getTodayReportDate(timezone: string = env.timezone, date: Date = new Date()): string {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return formatter.format(date);
}

export function getCurrentTimeInTimezone(
  timezone: string = env.timezone,
  date: Date = new Date()
): { hours: number; minutes: number; seconds: number } {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: timezone,
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(date);

  const getNum = (type: string): number => {
    const found = parts.find((p) => p.type === type);
    return found ? Number(found.value) : 0;
  };

  return {
    hours: getNum('hour') % 24,
    minutes: getNum('minute'),
    seconds: getNum('second'),
  };
}

export function addDaysToReportDate(reportDate: string, days: number): string {
  const [y, m, d] = reportDate.split('-').map(Number);
  const baseDate = new Date(Date.UTC(y, m - 1, d));
  const nextDate = addDays(baseDate, days);
  const year = nextDate.getUTCFullYear();
  const month = String(nextDate.getUTCMonth() + 1).padStart(2, '0');
  const day = String(nextDate.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function diffDaysReportDate(fromDate: string, toDate: string): number {
  const [y1, m1, d1] = fromDate.split('-').map(Number);
  const [y2, m2, d2] = toDate.split('-').map(Number);
  const dFrom = new Date(Date.UTC(y1, m1 - 1, d1));
  const dTo = new Date(Date.UTC(y2, m2 - 1, d2));
  return differenceInCalendarDays(dTo, dFrom);
}

export function getRamadhanDayNumber(seasonStartDate: string, reportDate: string): number {
  const diff = diffDaysReportDate(seasonStartDate, reportDate) + 1;
  return Math.max(1, Math.min(30, diff));
}

const BULAN_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

const HARI_ID = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

export function formatTanggalId(reportDate: string, withDay = true): string {
  const [y, m, d] = reportDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const dayName = HARI_ID[dt.getUTCDay()];
  const monthName = BULAN_ID[m - 1] ?? '';
  if (withDay) {
    return `${dayName}, ${d} ${monthName} ${y}`;
  }
  return `${d} ${monthName} ${y}`;
}

export function formatWaktuSingkat(isoTimestamp: string, timezone: string = env.timezone): string {
  const dt = new Date(isoTimestamp);
  if (Number.isNaN(dt.getTime())) return '-';
  return new Intl.DateTimeFormat('id-ID', {
    timeZone: timezone,
    hour: '2-digit',
    minute: '2-digit',
  }).format(dt);
}

export function formatTanggalWaktuId(
  isoTimestamp: string,
  timezone: string = env.timezone
): string {
  const dt = new Date(isoTimestamp);
  if (Number.isNaN(dt.getTime())) return '-';
  return new Intl.DateTimeFormat('id-ID', {
    timeZone: timezone,
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(dt);
}
