import { useEffect, useState } from 'react';
import { getTodayReportDate } from '../lib/dates';
import { getNextPrayerInfo, getPrayerScheduleForDate, NextPrayerInfo } from '../lib/prayerTimes';
import { PrayerSchedule } from '../types';

export function usePrayerSchedule(reportDate: string = getTodayReportDate()) {
  const [schedule, setSchedule] = useState<PrayerSchedule | null>(null);
  const [nextPrayer, setNextPrayer] = useState<NextPrayerInfo | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    setLoading(true);
    void getPrayerScheduleForDate(reportDate)
      .then((data) => {
        if (!mounted) return;
        setSchedule(data);
        setNextPrayer(getNextPrayerInfo(data));
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [reportDate]);

  useEffect(() => {
    if (!schedule) return;
    const timer = window.setInterval(() => {
      setNextPrayer(getNextPrayerInfo(schedule));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [schedule]);

  return { schedule, nextPrayer, loading };
}
