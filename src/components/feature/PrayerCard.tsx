import { Camera, CheckCircle2, Clock, Lock, PenLine, WifiOff, XCircle } from 'lucide-react';
import { PrayerName, PrayerReport, PrayerStatus } from '../../types';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { Chip } from '../ui/Chip';

const PRAYER_NAMES: Record<PrayerName, string> = {
  subuh: 'Subuh',
  dzuhur: 'Dzuhur',
  ashar: 'Ashar',
  maghrib: 'Maghrib',
  isya: 'Isya',
};

const STATUS_LABELS: Record<PrayerStatus, string> = {
  jamaah_masjid: 'Berjamaah di Masjid',
  jamaah_rumah: 'Berjamaah di Rumah',
  munfarid: 'Sendirian (Munfarid)',
  tidak: 'Tidak Sholat',
};

interface PrayerCardProps {
  prayer: PrayerName;
  scheduledTime: string;
  photoRequired: boolean;
  report?: PrayerReport;
  isNext?: boolean;
  onAction: (prayer: PrayerName) => void;
}

export function PrayerCard({
  prayer,
  scheduledTime,
  photoRequired,
  report,
  isNext = false,
  onAction,
}: PrayerCardProps) {
  const isApproved = report?.review_status === 'disetujui';
  const isRejected = report?.review_status === 'ditolak';

  return (
    <Card
      tone={isNext && !report ? 'softYellow' : 'surface'}
      padding="sm"
      className="flex flex-col gap-3"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="font-display text-lg font-bold text-[#0A3D4D]">
              {PRAYER_NAMES[prayer]}
            </h3>
            <span className="text-xs font-extrabold text-[#3F6B78] tabular-nums">
              {scheduledTime}
            </span>
          </div>
          <p className="text-xs font-semibold text-[#3F6B78] mt-0.5">
            {report ? STATUS_LABELS[report.status] : 'Belum dilaporkan'}
          </p>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap justify-end">
          {photoRequired && (
            <Chip tone="yellow" icon={<Camera className="w-3.5 h-3.5" aria-hidden="true" />}>
              Wajib foto
            </Chip>
          )}

          {report?.review_status === 'disetujui' && (
            <Chip tone="success" icon={<CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />}>
              Disetujui
            </Chip>
          )}
          {report?.review_status === 'menunggu' && report?.queued_offline && (
            <Chip tone="yellow" icon={<WifiOff className="w-3.5 h-3.5" aria-hidden="true" />}>
              Antrean Luring
            </Chip>
          )}
          {report?.review_status === 'menunggu' && !report?.queued_offline && (
            <Chip tone="cyan" icon={<Clock className="w-3.5 h-3.5" aria-hidden="true" />}>
              Menunggu
            </Chip>
          )}
          {report?.review_status === 'ditolak' && (
            <Chip tone="danger" icon={<XCircle className="w-3.5 h-3.5" aria-hidden="true" />}>
              Ditolak
            </Chip>
          )}
        </div>
      </div>

      {isRejected && report?.reviewer_note && (
        <div className="rounded-[18px] bg-[#FDE8EA] text-[#9F1D2E] px-3.5 py-2.5 text-xs font-bold">
          Catatan wali: {report.reviewer_note}
        </div>
      )}

      {report?.imam_name && (
        <p className="text-xs text-[#3F6B78] font-semibold">
          Imam: <span className="text-[#0A3D4D] font-bold">{report.imam_name}</span>
        </p>
      )}

      <div className="flex justify-end">
        {isApproved ? (
          <Button
            variant="ghost"
            size="sm"
            disabled
            leftIcon={<Lock className="w-4 h-4" aria-hidden="true" />}
          >
            Terkunci
          </Button>
        ) : (
          <Button
            variant={report ? 'surface' : photoRequired ? 'yellow' : 'cyan'}
            size="sm"
            onClick={() => onAction(prayer)}
            leftIcon={<PenLine className="w-4 h-4" aria-hidden="true" />}
          >
            {isRejected ? 'Kirim Ulang' : report ? 'Ubah Laporan' : 'Lapor Sekarang'}
          </Button>
        )}
      </div>
    </Card>
  );
}
