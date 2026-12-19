import { PhotoRuleSetting, PrayerName } from '../types';
import { addDaysToReportDate, formatTanggalId } from './dates';

export const ALL_PRAYER_NAMES: Array<{ key: PrayerName; label: string }> = [
  { key: 'subuh', label: 'Subuh' },
  { key: 'dzuhur', label: 'Dzuhur' },
  { key: 'ashar', label: 'Ashar' },
  { key: 'maghrib', label: 'Maghrib' },
  { key: 'isya', label: 'Isya' },
];

export function deterministicPhotoHash(input: string): number {
  let hash = 0;
  for (let i = 0; i < input.length; i++) {
    hash = (hash * 31 + input.charCodeAt(i)) | 0;
  }
  return Math.abs(hash);
}

export function previewPhotoScheduleForStudent(
  studentId: string,
  startDate: string,
  rule: PhotoRuleSetting,
  days = 7
): Array<{ date: string; dateLabel: string; prayers: PrayerName[] }> {
  const result: Array<{ date: string; dateLabel: string; prayers: PrayerName[] }> = [];

  for (let i = 0; i < days; i++) {
    const date = addDaysToReportDate(startDate, i);
    let selected: PrayerName[] = ['maghrib', 'isya'];

    if (rule.mode === 'all') {
      selected = ['subuh', 'dzuhur', 'ashar', 'maghrib', 'isya'];
    } else if (rule.mode === 'fixed') {
      selected = rule.fixed_prayers.length > 0 ? [...rule.fixed_prayers] : ['maghrib', 'isya'];
    } else {
      const pairs = rule.pairs;
      if (pairs.length > 0) {
        const idx = deterministicPhotoHash(`${studentId}:${date}`) % pairs.length;
        selected = [...pairs[idx]];
      }
    }

    result.push({
      date,
      dateLabel: formatTanggalId(date, true),
      prayers: selected,
    });
  }

  return result;
}
