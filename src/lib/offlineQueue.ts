import { PrayerReportSubmitInput } from '../types';

const DB_NAME = 'jurnal_ramadhan_offline_db';
const PRAYER_STORE = 'pending_prayer_reports';
const MEMORIZATION_STORE = 'pending_memorization_submissions';
const CONFLICTS_STORE = 'sync_conflicts';
const DB_VERSION = 2;

export const OFFLINE_QUEUE_CHANGED_EVENT = 'jr-offline-queue-changed';

export interface PendingPrayerQueueItem {
  id: string;
  payload: Omit<PrayerReportSubmitInput, 'photo_blob'>;
  photo_blob: Blob | null;
  queued_at: string;
  last_error?: string;
}

export interface PendingMemorizationQueueItem {
  id: string;
  student_id: string;
  season_id: string;
  report_date: string;
  surah_no: number;
  ayah_from: number;
  ayah_to: number;
  duration_sec: number;
  audio_blob: Blob;
  queued_at: string;
  last_error?: string;
}

export interface OfflineSyncConflict {
  id: string;
  kind: 'prayer' | 'memorization';
  label: string;
  report_date: string;
  reason: string;
  detected_at: string;
}

function notifyQueueChanged(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(OFFLINE_QUEUE_CHANGED_EVENT));
  }
}

function openQueueDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB tidak tersedia.'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(PRAYER_STORE)) {
        db.createObjectStore(PRAYER_STORE, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(MEMORIZATION_STORE)) {
        db.createObjectStore(MEMORIZATION_STORE, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(CONFLICTS_STORE)) {
        db.createObjectStore(CONFLICTS_STORE, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

// --- Prayer Queue ---
export async function enqueueOfflinePrayerReport(item: PendingPrayerQueueItem): Promise<void> {
  const db = await openQueueDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(PRAYER_STORE, 'readwrite');
    tx.objectStore(PRAYER_STORE).put(item);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  notifyQueueChanged();
}

export async function listOfflinePrayerReports(): Promise<PendingPrayerQueueItem[]> {
  try {
    const db = await openQueueDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(PRAYER_STORE, 'readonly');
      const req = tx.objectStore(PRAYER_STORE).getAll();
      req.onsuccess = () => resolve((req.result as PendingPrayerQueueItem[]) ?? []);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function removeOfflinePrayerReport(id: string): Promise<void> {
  const db = await openQueueDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(PRAYER_STORE, 'readwrite');
    tx.objectStore(PRAYER_STORE).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  notifyQueueChanged();
}

// --- Memorization Queue ---
export async function enqueueOfflineMemorization(
  item: PendingMemorizationQueueItem
): Promise<void> {
  const db = await openQueueDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(MEMORIZATION_STORE, 'readwrite');
    tx.objectStore(MEMORIZATION_STORE).put(item);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  notifyQueueChanged();
}

export async function listOfflineMemorizations(): Promise<PendingMemorizationQueueItem[]> {
  try {
    const db = await openQueueDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(MEMORIZATION_STORE, 'readonly');
      const req = tx.objectStore(MEMORIZATION_STORE).getAll();
      req.onsuccess = () => resolve((req.result as PendingMemorizationQueueItem[]) ?? []);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function removeOfflineMemorization(id: string): Promise<void> {
  const db = await openQueueDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(MEMORIZATION_STORE, 'readwrite');
    tx.objectStore(MEMORIZATION_STORE).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  notifyQueueChanged();
}

// --- Conflicts Store ---
export async function addOfflineConflict(conflict: OfflineSyncConflict): Promise<void> {
  const db = await openQueueDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(CONFLICTS_STORE, 'readwrite');
    tx.objectStore(CONFLICTS_STORE).put(conflict);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  notifyQueueChanged();
}

export async function listOfflineConflicts(): Promise<OfflineSyncConflict[]> {
  try {
    const db = await openQueueDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(CONFLICTS_STORE, 'readonly');
      const req = tx.objectStore(CONFLICTS_STORE).getAll();
      req.onsuccess = () => resolve((req.result as OfflineSyncConflict[]) ?? []);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function clearOfflineConflicts(): Promise<void> {
  const db = await openQueueDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(CONFLICTS_STORE, 'readwrite');
    tx.objectStore(CONFLICTS_STORE).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  notifyQueueChanged();
}
