import { useCallback, useEffect, useRef, useState } from 'react';
import {
  clearOfflineConflicts,
  listOfflineConflicts,
  listOfflineMemorizations,
  listOfflinePrayerReports,
  OFFLINE_QUEUE_CHANGED_EVENT,
  OfflineSyncConflict,
} from '../lib/offlineQueue';
import { memorizationService, prayerReportService } from '../services';

export type SyncState = 'idle' | 'syncing' | 'synced' | 'conflict' | 'error';

export function useOnlineStatus() {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [pendingPrayerCount, setPendingPrayerCount] = useState(0);
  const [pendingMemorizationCount, setPendingMemorizationCount] = useState(0);
  const [conflicts, setConflicts] = useState<OfflineSyncConflict[]>([]);
  const [syncState, setSyncState] = useState<SyncState>('idle');
  const syncingRef = useRef(false);

  const refreshCounts = useCallback(async () => {
    const [prayers, memos, conflictList] = await Promise.all([
      listOfflinePrayerReports(),
      listOfflineMemorizations(),
      listOfflineConflicts(),
    ]);
    setPendingPrayerCount(prayers.length);
    setPendingMemorizationCount(memos.length);
    setConflicts(conflictList);
    return {
      prayerLen: prayers.length,
      memoLen: memos.length,
      conflictLen: conflictList.length,
    };
  }, []);

  const syncNow = useCallback(async () => {
    if (syncingRef.current) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;

    const current = await refreshCounts();
    if (current.prayerLen === 0 && current.memoLen === 0) return;

    syncingRef.current = true;
    setSyncState('syncing');

    try {
      const [prayerRes, memoRes] = await Promise.all([
        prayerReportService.syncOfflineReports(),
        memorizationService.syncOfflineSubmissions(),
      ]);

      const after = await refreshCounts();
      const totalConflict = prayerRes.conflictCount + memoRes.conflictCount + after.conflictLen;
      const totalFailed = prayerRes.failedCount + memoRes.failedCount;
      const totalSynced = prayerRes.syncedCount + memoRes.syncedCount;

      if (totalSynced > 0 || totalConflict > 0) {
        window.dispatchEvent(new CustomEvent('jr-offline-synced'));
      }

      if (totalConflict > 0) {
        setSyncState('conflict');
      } else if (totalFailed > 0) {
        setSyncState('error');
      } else if (totalSynced > 0) {
        setSyncState('synced');
        window.setTimeout(() => {
          setSyncState((prev) => (prev === 'synced' ? 'idle' : prev));
        }, 4000);
      } else {
        setSyncState('idle');
      }
    } catch {
      setSyncState('error');
    } finally {
      syncingRef.current = false;
    }
  }, [refreshCounts]);

  const dismissConflicts = useCallback(async () => {
    await clearOfflineConflicts();
    await refreshCounts();
    setSyncState((prev) => (prev === 'conflict' ? 'idle' : prev));
  }, [refreshCounts]);

  useEffect(() => {
    const init = async () => {
      const counts = await refreshCounts();
      if (
        (counts.prayerLen > 0 || counts.memoLen > 0) &&
        (typeof navigator === 'undefined' || navigator.onLine)
      ) {
        await syncNow();
      }
    };

    const handleOnline = () => {
      setIsOnline(true);
      void syncNow();
    };

    const handleOffline = () => {
      setIsOnline(false);
    };

    const handleQueueChanged = () => {
      void refreshCounts();
    };

    void init();
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener(OFFLINE_QUEUE_CHANGED_EVENT, handleQueueChanged);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener(OFFLINE_QUEUE_CHANGED_EVENT, handleQueueChanged);
    };
  }, [refreshCounts, syncNow]);

  const pendingSyncCount = pendingPrayerCount + pendingMemorizationCount;

  return {
    isOnline,
    syncState,
    pendingPrayerCount,
    pendingMemorizationCount,
    pendingSyncCount,
    conflicts,
    syncNow,
    dismissConflicts,
  };
}
