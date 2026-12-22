import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { PrayerName } from '../types';
import { env } from './env';
import { loadReminderSettings, PRAYER_DISPLAY_NAMES } from './notifications';
import { getPrayerScheduleForDate } from './prayerTimes';

export const isNativeApp = Capacitor.isNativePlatform();

const DAYS_AHEAD = 7;
const OFFSETS: Record<string, string> = {
  'Asia/Jakarta': '+07:00',
  'Asia/Makassar': '+08:00',
  'Asia/Jayapura': '+09:00',
};
const PRAYERS: PrayerName[] = ['subuh', 'dzuhur', 'ashar', 'maghrib', 'isya'];

export async function cancelNativeReminders(): Promise<void> {
  const { notifications } = await LocalNotifications.getPending();
  if (notifications.length > 0) {
    await LocalNotifications.cancel({ notifications: notifications.map(({ id }) => ({ id })) });
  }
}

async function schedule(userId: string): Promise<void> {
  await cancelNativeReminders();

  const settings = loadReminderSettings(userId);
  const permission = await LocalNotifications.checkPermissions();
  if (!settings.enabled || permission.display !== 'granted') return;

  const offset = OFFSETS[env.timezone] ?? '+08:00';
  const offsetMs = Number(offset.slice(0, 3)) * 3_600_000;
  const items: { id: number; title: string; body: string; at: Date }[] = [];
  let id = 1;

  const add = (date: string, time: string, title: string, body: string, minutesBefore = 0) => {
    const at = new Date(new Date(`${date}T${time}:00${offset}`).getTime() - minutesBefore * 60_000);
    if (at.getTime() > Date.now()) items.push({ id: id++, title, body, at });
  };

  for (let i = 0; i < DAYS_AHEAD; i++) {
    const date = new Date(Date.now() + offsetMs + i * 86_400_000).toISOString().slice(0, 10);

    if (settings.prayerEnabled) {
      const times = await getPrayerScheduleForDate(date);
      // Jadwal cadangan tidak akurat, jadi tidak dijadwalkan
      if (times.source !== 'fallback') {
        for (const prayer of PRAYERS) {
          const label = PRAYER_DISPLAY_NAMES[prayer];
          add(
            date,
            times[prayer],
            `Sebentar lagi waktu ${label} (${times[prayer]})`,
            `${settings.prayerMinutesBefore} menit menuju adzan ${label}. Siapkan wudhu.`,
            settings.prayerMinutesBefore
          );
        }
      }
    }
    if (settings.tilawahEnabled) {
      add(date, settings.tilawahTime, 'Waktunya Tilawah Al-Qurâ€™an', 'Baca Al-Qurâ€™an hari ini dan catat progresmu.');
    }
    if (settings.memorizationEnabled) {
      add(date, settings.memorizationTime, 'Jadwal Setor Hafalan', 'Saatnya murajaah dan mengirim setoran hafalan.');
    }
    if (settings.missingReportEnabled) {
      add(date, settings.missingReportTime, 'Laporan Harian Ramadhan', 'Pastikan laporan ibadah hari ini sudah lengkap.');
    }
  }

  if (items.length === 0) return;
  await LocalNotifications.schedule({
    notifications: items.map(({ at, ...item }) => ({ ...item, schedule: { at, allowWhileIdle: true } })),
  });
}

// Dijalankan berurutan agar penjadwalan tidak saling menimpa
let queue: Promise<void> = Promise.resolve();

export function scheduleNativeReminders(userId: string): Promise<void> {
  queue = queue.then(() => schedule(userId)).catch((error) => console.error('Gagal menjadwalkan pengingat', error));
  return queue;
}
