import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { PrayerName } from '../types';

let nativePermission: NotificationPermission = 'default';

function toPermission(display: string): NotificationPermission {
  return display === 'granted' || display === 'denied' ? display : 'default';
}

if (Capacitor.isNativePlatform()) {
  void LocalNotifications.checkPermissions().then(({ display }) => {
    nativePermission = toPermission(display);
  });
}

export async function requestNotificationPermission(): Promise<NotificationPermission> {
  if (!Capacitor.isNativePlatform()) return Notification.requestPermission();
  const { display } = await LocalNotifications.requestPermissions();
  nativePermission = toPermission(display);
  return nativePermission;
}

export interface StudentReminderSettings {
  enabled: boolean;
  prayerEnabled: boolean;
  prayerMinutesBefore: number;
  tilawahEnabled: boolean;
  tilawahTime: string; // HH:mm
  memorizationEnabled: boolean;
  memorizationTime: string; // HH:mm
  missingReportEnabled: boolean;
  missingReportTime: string; // HH:mm
  webPushOptIn: boolean;
}

export interface WebPushSubscriptionState {
  supported: boolean;
  permission: NotificationPermission | 'unsupported';
  subscribed: boolean;
  endpointPreview: string | null;
  note: string;
}

export const DEFAULT_STUDENT_REMINDER_SETTINGS: StudentReminderSettings = {
  enabled: false,
  prayerEnabled: true,
  prayerMinutesBefore: 10,
  tilawahEnabled: true,
  tilawahTime: '05:30',
  memorizationEnabled: true,
  memorizationTime: '16:30',
  missingReportEnabled: true,
  missingReportTime: '20:30',
  webPushOptIn: false,
};

export const REMINDERS_UPDATED_EVENT = 'jr-reminders-updated';

const SETTINGS_KEY_PREFIX = 'jr_student_reminders_';
const FIRED_KEY_PREFIX = 'jr_reminder_fired_';

export const PRAYER_DISPLAY_NAMES: Record<PrayerName, string> = {
  subuh: 'Subuh',
  dzuhur: 'Dzuhur',
  ashar: 'Ashar',
  maghrib: 'Maghrib',
  isya: 'Isya',
};

export function getNotificationSupport(): {
  supported: boolean;
  permission: NotificationPermission | 'unsupported';
} {
  if (Capacitor.isNativePlatform()) {
    return { supported: true, permission: nativePermission };
  }
  if (typeof window === 'undefined' || typeof Notification === 'undefined') {
    return { supported: false, permission: 'unsupported' };
  }
  return { supported: true, permission: Notification.permission };
}

export function loadReminderSettings(studentId: string): StudentReminderSettings {
  try {
    const raw = localStorage.getItem(`${SETTINGS_KEY_PREFIX}${studentId}`);
    if (!raw) return { ...DEFAULT_STUDENT_REMINDER_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<StudentReminderSettings>;
    return {
      enabled: Boolean(parsed.enabled),
      prayerEnabled:
        typeof parsed.prayerEnabled === 'boolean'
          ? parsed.prayerEnabled
          : DEFAULT_STUDENT_REMINDER_SETTINGS.prayerEnabled,
      prayerMinutesBefore: Math.min(
        45,
        Math.max(
          5,
          Number(parsed.prayerMinutesBefore) || DEFAULT_STUDENT_REMINDER_SETTINGS.prayerMinutesBefore
        )
      ),
      tilawahEnabled:
        typeof parsed.tilawahEnabled === 'boolean'
          ? parsed.tilawahEnabled
          : DEFAULT_STUDENT_REMINDER_SETTINGS.tilawahEnabled,
      tilawahTime:
        typeof parsed.tilawahTime === 'string' && /^\d{2}:\d{2}$/.test(parsed.tilawahTime)
          ? parsed.tilawahTime
          : DEFAULT_STUDENT_REMINDER_SETTINGS.tilawahTime,
      memorizationEnabled:
        typeof parsed.memorizationEnabled === 'boolean'
          ? parsed.memorizationEnabled
          : DEFAULT_STUDENT_REMINDER_SETTINGS.memorizationEnabled,
      memorizationTime:
        typeof parsed.memorizationTime === 'string' && /^\d{2}:\d{2}$/.test(parsed.memorizationTime)
          ? parsed.memorizationTime
          : DEFAULT_STUDENT_REMINDER_SETTINGS.memorizationTime,
      missingReportEnabled:
        typeof parsed.missingReportEnabled === 'boolean'
          ? parsed.missingReportEnabled
          : DEFAULT_STUDENT_REMINDER_SETTINGS.missingReportEnabled,
      missingReportTime:
        typeof parsed.missingReportTime === 'string' &&
        /^\d{2}:\d{2}$/.test(parsed.missingReportTime)
          ? parsed.missingReportTime
          : DEFAULT_STUDENT_REMINDER_SETTINGS.missingReportTime,
      webPushOptIn: Boolean(parsed.webPushOptIn),
    };
  } catch {
    return { ...DEFAULT_STUDENT_REMINDER_SETTINGS };
  }
}

export function saveReminderSettings(
  studentId: string,
  settings: StudentReminderSettings
): void {
  try {
    localStorage.setItem(`${SETTINGS_KEY_PREFIX}${studentId}`, JSON.stringify(settings));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(REMINDERS_UPDATED_EVENT, { detail: { studentId } }));
    }
  } catch {
    // Abaikan jika penyimpanan penuh
  }
}

export function wasReminderFiredToday(
  studentId: string,
  reminderKey: string,
  todayDate: string
): boolean {
  try {
    const raw = localStorage.getItem(`${FIRED_KEY_PREFIX}${studentId}_${todayDate}`);
    if (!raw) return false;
    const map = JSON.parse(raw) as Record<string, string>;
    return Boolean(map[reminderKey]);
  } catch {
    return false;
  }
}

export function markReminderFiredToday(
  studentId: string,
  reminderKey: string,
  todayDate: string
): void {
  try {
    const key = `${FIRED_KEY_PREFIX}${studentId}_${todayDate}`;
    const raw = localStorage.getItem(key);
    const map: Record<string, string> = raw ? (JSON.parse(raw) as Record<string, string>) : {};
    map[reminderKey] = new Date().toISOString();
    localStorage.setItem(key, JSON.stringify(map));
  } catch {
    // Abaikan jika penyimpanan penuh
  }
}

export async function sendBrowserNotification(
  title: string,
  body: string,
  tag?: string
): Promise<boolean> {
  if (Capacitor.isNativePlatform()) {
    if (nativePermission !== 'granted') return false;
    // ID besar agar tidak bentrok dengan pengingat terjadwal
    await LocalNotifications.schedule({ notifications: [{ id: 100000, title, body }] });
    return true;
  }
  if (typeof window === 'undefined' || typeof Notification === 'undefined') return false;
  if (Notification.permission !== 'granted') return false;

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(title, {
          body,
          icon: '/pwa-192x192.png',
          badge: '/pwa-192x192.png',
          tag,
        });
        return true;
      }
    }
  } catch {
    // Fallback ke Notification constructor standar
  }

  try {
    new Notification(title, {
      body,
      icon: '/pwa-192x192.png',
      tag,
    });
    return true;
  } catch {
    return false;
  }
}

/**
 * Antarmuka & stub Web Push (tanpa server push aktif).
 *
 * TODO (Tahap Lanjutan — Web Push Server):
 * 1. Generate pasangan kunci VAPID (`npx web-push generate-vapid-keys`) dan simpan
 *    VITE_VAPID_PUBLIC_KEY di environment frontend serta VAPID_PRIVATE_KEY di Edge Function.
 * 2. Daftarkan subscription nyata lewat:
 *    `const reg = await navigator.serviceWorker.ready;`
 *    `const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey });`
 * 3. Kirim objek `sub.toJSON()` ke tabel `push_subscriptions` di Supabase (per user_id).
 * 4. Buat Edge Function terjadwal untuk mengirim payload push saat jadwal adzan / pengingat tiba.
 */
export async function getWebPushStubState(
  settings: StudentReminderSettings
): Promise<WebPushSubscriptionState> {
  const { supported, permission } = getNotificationSupport();
  const pushSupported =
    supported && typeof navigator !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window;

  if (!pushSupported) {
    return {
      supported: false,
      permission,
      subscribed: false,
      endpointPreview: null,
      note: 'Perangkat ini belum mendukung PushManager Web Push. Gunakan pengingat lokal saat aplikasi terbuka.',
    };
  }

  // TODO: Periksa `await (await navigator.serviceWorker.ready).pushManager.getSubscription()`
  return {
    supported: true,
    permission,
    subscribed: settings.webPushOptIn && permission === 'granted',
    endpointPreview:
      settings.webPushOptIn && permission === 'granted'
        ? 'stub://push-menunggu-konfigurasi-vapid-server'
        : null,
    note: 'Struktur antarmuka Web Push siap. Pengiriman latar belakang saat aplikasi tertutup membutuhkan server VAPID (TODO).',
  };
}

export async function toggleWebPushStub(
  studentId: string,
  enable: boolean
): Promise<WebPushSubscriptionState> {
  const current = loadReminderSettings(studentId);
  if (enable) {
    const { supported, permission } = getNotificationSupport();
    if (!supported) {
      throw new Error('Browser tidak mendukung Notification API.');
    }
    if (permission !== 'granted') {
      const nextPerm = await requestNotificationPermission();
      if (nextPerm !== 'granted') {
        throw new Error('Izin notifikasi belum diberikan.');
      }
    }
    // TODO: Panggil `reg.pushManager.subscribe(...)` dan simpan endpoint ke backend.
  } else {
    // TODO: Panggil `subscription.unsubscribe()` dan hapus dari backend.
  }

  const updated: StudentReminderSettings = {
    ...current,
    webPushOptIn: enable,
  };
  saveReminderSettings(studentId, updated);
  return getWebPushStubState(updated);
}
