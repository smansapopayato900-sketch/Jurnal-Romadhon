import { useEffect } from 'react';
import { PrayerName, UserRole } from '../types';
import { statsService } from '../services';
import { getCurrentTimeInTimezone, getTodayReportDate } from '../lib/dates';
import { env } from '../lib/env';
import {
  getNotificationSupport,
  loadReminderSettings,
  markReminderFiredToday,
  PRAYER_DISPLAY_NAMES,
  REMINDERS_UPDATED_EVENT,
  sendBrowserNotification,
  wasReminderFiredToday,
} from '../lib/notifications';
import { getPrayerScheduleForDate } from '../lib/prayerTimes';
import { cancelNativeReminders, isNativeApp, scheduleNativeReminders } from '../lib/nativeReminders';

function hhmmToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return (Number.isFinite(h) ? h : 0) * 60 + (Number.isFinite(m) ? m : 0);
}

function isWithinTriggerWindow(nowMinutes: number, targetMinutes: number): boolean {
  const diff = nowMinutes - targetMinutes;
  return diff >= 0 && diff <= 2;
}

export function useStudentReminders(userId: string | undefined, role: UserRole | undefined) {
  useEffect(() => {
    if (!userId || role !== 'siswa') {
      if (isNativeApp) void cancelNativeReminders();
      return;
    }

    if (isNativeApp) {
      const reschedule = () => void scheduleNativeReminders(userId);
      reschedule();
      window.addEventListener(REMINDERS_UPDATED_EVENT, reschedule);
      return () => window.removeEventListener(REMINDERS_UPDATED_EVENT, reschedule);
    }

    let cancelled = false;
    let checking = false;

    const runCheck = async () => {
      if (cancelled || checking) return;
      const { supported, permission } = getNotificationSupport();
      if (!supported || permission !== 'granted') return;

      const settings = loadReminderSettings(userId);
      if (!settings.enabled) return;

      checking = true;
      try {
        const todayDate = getTodayReportDate(env.timezone);
        const now = getCurrentTimeInTimezone(env.timezone);
        const nowMinutes = now.hours * 60 + now.minutes;

        // 1. Pengingat X menit sebelum adzan 5 waktu
        if (settings.prayerEnabled) {
          const schedule = await getPrayerScheduleForDate(todayDate);
          const prayers: PrayerName[] = ['subuh', 'dzuhur', 'ashar', 'maghrib', 'isya'];

          for (const prayer of prayers) {
            const prayerTime = schedule[prayer];
            const triggerMin = hhmmToMinutes(prayerTime) - settings.prayerMinutesBefore;
            const normalizedTrigger = triggerMin < 0 ? triggerMin + 24 * 60 : triggerMin;
            const key = `prayer_${prayer}_${settings.prayerMinutesBefore}`;

            if (
              isWithinTriggerWindow(nowMinutes, normalizedTrigger) &&
              !wasReminderFiredToday(userId, key, todayDate)
            ) {
              const label = PRAYER_DISPLAY_NAMES[prayer];
              const sent = await sendBrowserNotification(
                `Sebentar lagi waktu ${label} (${prayerTime})`,
                `${settings.prayerMinutesBefore} menit menuju adzan ${label}. Siapkan wudhu dan catat sholat Anda di Jurnal Ramadhan.`,
                `jr-${key}-${todayDate}`
              );
              if (sent) {
                markReminderFiredToday(userId, key, todayDate);
              }
            }
          }
        }

        // 2. Pengingat jam tilawah
        if (settings.tilawahEnabled) {
          const tilawahMin = hhmmToMinutes(settings.tilawahTime);
          const key = `tilawah_${settings.tilawahTime}`;
          if (
            isWithinTriggerWindow(nowMinutes, tilawahMin) &&
            !wasReminderFiredToday(userId, key, todayDate)
          ) {
            const sent = await sendBrowserNotification(
              'Waktunya Tilawah Al-Qur’an',
              'Luangkan sejenak untuk membaca Al-Qur’an hari ini dan catat progres khatammu.',
              `jr-${key}-${todayDate}`
            );
            if (sent) {
              markReminderFiredToday(userId, key, todayDate);
            }
          }
        }

        // 3. Pengingat jam setor hafalan
        if (settings.memorizationEnabled) {
          const memoMin = hhmmToMinutes(settings.memorizationTime);
          const key = `memorization_${settings.memorizationTime}`;
          if (
            isWithinTriggerWindow(nowMinutes, memoMin) &&
            !wasReminderFiredToday(userId, key, todayDate)
          ) {
            const sent = await sendBrowserNotification(
              'Jadwal Setor Hafalan',
              'Sudah waktunya murajaah dan mengirim rekaman setoran hafalan untuk dinilai wali.',
              `jr-${key}-${todayDate}`
            );
            if (sent) {
              markReminderFiredToday(userId, key, todayDate);
            }
          }
        }

        // 4. Pengingat laporan hari ini belum lengkap
        if (settings.missingReportEnabled) {
          const missingMin = hhmmToMinutes(settings.missingReportTime);
          const key = `missing_${settings.missingReportTime}`;
          if (
            isWithinTriggerWindow(nowMinutes, missingMin) &&
            !wasReminderFiredToday(userId, key, todayDate)
          ) {
            const summary = await statsService.getStudentHomeSummary(userId, todayDate);
            const missingParts: string[] = [];
            if (summary.prayers_done < 5) {
              missingParts.push(`sholat (${summary.prayers_done}/5)`);
            }
            if (!summary.fasting_today) {
              missingParts.push('status puasa');
            }
            if (missingParts.length > 0) {
              const sent = await sendBrowserNotification(
                'Pengingat Laporan Harian Ramadhan',
                `Masih ada laporan hari ini yang belum lengkap: ${missingParts.join(' dan ')}. Yuk lengkapi sebelum beristirahat.`,
                `jr-${key}-${todayDate}`
              );
              if (sent) {
                markReminderFiredToday(userId, key, todayDate);
              }
            } else {
              // Tandai agar tidak cek ulang hari ini
              markReminderFiredToday(userId, key, todayDate);
            }
          }
        }
      } catch {
        // Abaikan error sementara saat cek jadwal lokal
      } finally {
        checking = false;
      }
    };

    const handleUpdated = () => {
      void runCheck();
    };

    void runCheck();
    const timer = window.setInterval(() => void runCheck(), 30_000);
    window.addEventListener(REMINDERS_UPDATED_EVENT, handleUpdated);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
      window.removeEventListener(REMINDERS_UPDATED_EVENT, handleUpdated);
    };
  }, [userId, role]);
}
