import { ExportLog, ExportScheduleSetting, WeeklyExportStatus } from '../types';
import { addDaysToReportDate, getCurrentTimeInTimezone } from './dates';
import { env } from './env';

const DAY_NAMES_ID: Record<number, string> = {
  1: 'Senin',
  2: 'Selasa',
  3: 'Rabu',
  4: 'Kamis',
  5: 'Jumat',
  6: 'Sabtu',
  7: 'Minggu',
};

export function getDayNameId(dayOfWeek: number): string {
  return DAY_NAMES_ID[dayOfWeek] ?? 'Senin';
}

function getIsoDayOfWeek(reportDate: string): number {
  const [y, m, d] = reportDate.split('-').map(Number);
  const utcDay = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return utcDay === 0 ? 7 : utcDay;
}

function toLocalDateAndTime(isoTimestamp: string, timezone: string): { date: string; time: string } {
  const dt = new Date(isoTimestamp);
  if (Number.isNaN(dt.getTime())) {
    return { date: '1970-01-01', time: '00:00' };
  }
  const date = new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(dt);

  const timeParts = new Intl.DateTimeFormat('en-GB', {
    timeZone: timezone,
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
  }).formatToParts(dt);
  const hr = String(Number(timeParts.find((p) => p.type === 'hour')?.value ?? '0') % 24).padStart(
    2,
    '0'
  );
  const min = String(Number(timeParts.find((p) => p.type === 'minute')?.value ?? '0')).padStart(
    2,
    '0'
  );

  return { date, time: `${hr}:${min}` };
}

export function evaluateWeeklyExportStatus(
  todayDate: string,
  schedule: ExportScheduleSetting,
  logs: ExportLog[],
  timezone: string = env.timezone
): WeeklyExportStatus {
  const normalizedDay = Math.min(7, Math.max(1, Number(schedule.day_of_week) || 1));
  const normalizedTime = /^\d{2}:\d{2}$/.test(schedule.time) ? schedule.time : '08:00';

  const todayIsoDay = getIsoDayOfWeek(todayDate);
  const scheduledDateThisWeek = addDaysToReportDate(todayDate, normalizedDay - todayIsoDay);
  const weekStart = addDaysToReportDate(todayDate, 1 - todayIsoDay);

  const now = getCurrentTimeInTimezone(timezone);
  const nowTime = `${String(now.hours).padStart(2, '0')}:${String(now.minutes).padStart(2, '0')}`;

  const scheduleHasPassedThisWeek =
    todayDate > scheduledDateThisWeek ||
    (todayDate === scheduledDateThisWeek && nowTime >= normalizedTime);

  const hasCurrentWeekExport = logs.some((log) => {
    const local = toLocalDateAndTime(log.created_at, timezone);
    return local.date >= weekStart && local.date <= addDaysToReportDate(weekStart, 6);
  });

  const sortedLogs = [...logs].sort((a, b) => b.created_at.localeCompare(a.created_at));
  const lastExportAt = sortedLogs[0]?.created_at ?? null;

  return {
    overdue: scheduleHasPassedThisWeek && !hasCurrentWeekExport,
    schedule: { day_of_week: normalizedDay, time: normalizedTime },
    scheduledLabel: `${getDayNameId(normalizedDay)} pukul ${normalizedTime}`,
    lastExportAt,
  };
}
