import { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  RefreshCw,
  Smartphone,
  WifiOff,
  X,
} from 'lucide-react';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import { usePWAInstall } from '../../hooks/usePWAInstall';
import { Button } from './Button';
import { Modal } from './Modal';

const BANNER_DISMISS_KEY = 'jr_pwa_banner_dismissed_v1';

function IOSInstallGuideModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  return (
    <Modal open={open} onClose={onClose} title="Pasang Jurnal Ramadhan di iPhone / iPad">
      <ol className="space-y-3 text-sm text-[#0A3D4D] list-decimal pl-5">
        <li>
          Ketuk tombol <strong>Bagikan (Share)</strong> pada bilah Safari di bagian bawah layar.
        </li>
        <li>
          Gulir ke bawah lalu pilih{' '}
          <strong>Tambahkan ke Layar Utama (Add to Home Screen)</strong>.
        </li>
        <li>
          Ketuk <strong>Tambah</strong> untuk membuka aplikasi langsung dari layar utama seperti
          aplikasi terpasang.
        </li>
      </ol>
      <div className="mt-5 flex justify-end">
        <Button variant="cyan" onClick={onClose}>
          Mengerti
        </Button>
      </div>
    </Modal>
  );
}

export function PWAInstallButton({ compact = false }: { compact?: boolean }) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <Button
        variant="yellow"
        size="sm"
        onClick={() => void install()}
        leftIcon={<Download className="w-4 h-4" aria-hidden="true" />}
      >
        {compact ? 'Pasang' : 'Pasang Aplikasi'}
      </Button>
    );
  }

  if (isIOS) {
    return (
      <>
        <Button
          variant="surface"
          size="sm"
          onClick={() => setShowIOSGuide(true)}
          leftIcon={<Download className="w-4 h-4" aria-hidden="true" />}
        >
          {compact ? 'Pasang iOS' : 'Pasang di iPhone'}
        </Button>
        <IOSInstallGuideModal open={showIOSGuide} onClose={() => setShowIOSGuide(false)} />
      </>
    );
  }

  return null;
}

export function PWAInstallBanner() {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const [dismissed, setDismissed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(BANNER_DISMISS_KEY) === '1';
    } catch {
      return false;
    }
  });

  if (isInstalled || dismissed || (!isInstallable && !isIOS)) {
    return null;
  }

  const handleDismiss = () => {
    setDismissed(true);
    try {
      localStorage.setItem(BANNER_DISMISS_KEY, '1');
    } catch {
      // Abaikan error localStorage
    }
  };

  return (
    <div className="no-print mb-4">
      <div className="clay bg-[#FFE9A8] rounded-[24px] px-4 py-3 flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-[14px] clay-yellow flex items-center justify-center shrink-0">
            <Smartphone className="w-5 h-5 text-[#06323F]" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="font-display text-sm sm:text-base font-bold text-[#06323F]">
              Pasang ke Layar Utama
            </p>
            <p className="text-xs font-semibold text-[#06323F]">
              Buka Jurnal Ramadhan lebih cepat dan tetap bisa melapor saat koneksi luring.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {isInstallable ? (
            <Button
              variant="cyan"
              size="sm"
              onClick={() => void install()}
              leftIcon={<Download className="w-4 h-4" aria-hidden="true" />}
            >
              Pasang Sekarang
            </Button>
          ) : (
            <Button
              variant="cyan"
              size="sm"
              onClick={() => setShowIOSGuide(true)}
              leftIcon={<Download className="w-4 h-4" aria-hidden="true" />}
            >
              Cara Pasang (iOS)
            </Button>
          )}
          <button
            type="button"
            onClick={handleDismiss}
            aria-label="Tutup banner pasang aplikasi"
            className="min-h-[44px] min-w-[44px] rounded-[14px] bg-[#F4FDFE] hover:bg-white text-[#06323F] flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      <IOSInstallGuideModal open={showIOSGuide} onClose={() => setShowIOSGuide(false)} />
    </div>
  );
}

export function OfflineIndicator() {
  const {
    isOnline,
    syncState,
    pendingPrayerCount,
    pendingMemorizationCount,
    pendingSyncCount,
    conflicts,
    syncNow,
    dismissConflicts,
  } = useOnlineStatus();
  const [conflictModalOpen, setConflictModalOpen] = useState(false);

  const shouldShow =
    !isOnline ||
    pendingSyncCount > 0 ||
    conflicts.length > 0 ||
    syncState === 'syncing' ||
    syncState === 'synced' ||
    syncState === 'error';

  if (!shouldShow) return null;

  return (
    <>
      <div
        className="no-print fixed bottom-20 lg:bottom-4 left-4 right-4 sm:right-auto z-40 flex items-center justify-between sm:justify-start gap-2.5 rounded-[20px] px-4 py-2 text-xs font-bold clay-yellow max-w-md"
        role="status"
        aria-live="polite"
      >
        {!isOnline ? (
          <div className="flex items-center gap-2 text-[#06323F]">
            <WifiOff className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>
              Mode luring
              {pendingSyncCount > 0
                ? ` · ${pendingSyncCount} laporan (${pendingPrayerCount} sholat, ${pendingMemorizationCount} hafalan) di perangkat`
                : ' · Laporan baru disimpan sementara di perangkat'}
            </span>
          </div>
        ) : syncState === 'syncing' ? (
          <div className="flex items-center gap-2 text-[#06323F]">
            <RefreshCw className="w-4 h-4 shrink-0 animate-spin" aria-hidden="true" />
            <span>Menyinkronkan {pendingSyncCount} laporan ke server...</span>
          </div>
        ) : conflicts.length > 0 ? (
          <div className="flex items-center gap-2 flex-wrap text-[#06323F]">
            <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>
              {conflicts.length} konflik dilewati (data sudah disetujui wali)
            </span>
            <button
              type="button"
              onClick={() => setConflictModalOpen(true)}
              className="min-h-[44px] px-2.5 underline font-extrabold cursor-pointer inline-flex items-center"
            >
              Detail
            </button>
          </div>
        ) : syncState === 'synced' && pendingSyncCount === 0 ? (
          <div className="flex items-center gap-2 text-[#0B5D47]">
            <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Semua laporan luring berhasil disinkronkan</span>
          </div>
        ) : (
          <div className="flex items-center gap-2 flex-wrap text-[#06323F]">
            <RefreshCw className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>
              {pendingSyncCount} laporan menunggu sinkron
              {syncState === 'error' ? ' (coba lagi)' : ''}
            </span>
            <button
              type="button"
              onClick={() => void syncNow()}
              className="min-h-[44px] px-3.5 py-2 rounded-[14px] bg-[#F4FDFE] text-[#0A3D4D] font-extrabold cursor-pointer hover:brightness-95"
            >
              Sinkronkan
            </button>
          </div>
        )}
      </div>

      <Modal
        open={conflictModalOpen}
        onClose={() => setConflictModalOpen(false)}
        title="Laporan Luring Dilewati (Penanganan Konflik)"
      >
        <div className="flex flex-col gap-3">
          <p className="text-xs font-semibold text-[#3F6B78] leading-relaxed">
            Laporan berikut tidak dikirim ulang karena versi di server sudah disetujui atau
            dinilai oleh wali kelas, sehingga keputusan wali tetap terjaga dan tidak tertimpa.
          </p>
          <div className="space-y-2 max-h-60 overflow-y-auto">
            {conflicts.map((c) => (
              <div key={c.id} className="rounded-[18px] bg-[#FFE9A8] p-3 text-xs">
                <p className="font-extrabold text-[#06323F]">
                  {c.label} · {c.report_date}
                </p>
                <p className="font-semibold text-[#06323F] mt-0.5">{c.reason}</p>
              </div>
            ))}
          </div>
          <div className="flex items-center justify-end gap-2 pt-2">
            <Button variant="ghost" size="sm" onClick={() => setConflictModalOpen(false)}>
              Tutup
            </Button>
            <Button
              variant="cyan"
              size="sm"
              onClick={() => {
                void dismissConflicts();
                setConflictModalOpen(false);
              }}
            >
              Tandai Sudah Dibaca
            </Button>
          </div>
        </div>
      </Modal>
    </>
  );
}
