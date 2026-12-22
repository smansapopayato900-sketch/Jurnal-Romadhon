import { ReviewQueueItem } from '../types';

/**
 * Laporan sholat yang ditandai server (photo_required) dan masih punya foto
 * wajib dibuka dan diperiksa wali satu per satu, jadi tidak boleh ikut
 * persetujuan massal. Siswa tidak pernah diberi tahu tanda ini.
 */
export function mustCheckPhoto(item: ReviewQueueItem): boolean {
  return (
    item.kind === 'prayer' &&
    Boolean(item.prayer_report?.photo_required) &&
    Boolean(item.has_photo) &&
    !item.prayer_report?.proof_deleted_at
  );
}
