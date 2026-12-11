// Backups: the game lives only on this device, and browsers can clear saved data (Safari after
// 7 days without a visit unless installed, any browser when space runs low). A backup file brings it back.

/** When the player last saved a backup (ms since epoch), kept outside the save itself. */
export const BACKUP_AT_KEY = 'seedling-backup-at';
/** When the player was last reminded. */
export const BACKUP_ASKED_KEY = 'seedling-backup-asked';
/** Remind at most this often, and only if no backup is newer than this. */
export const BACKUP_INTERVAL_MS = 7 * 86_400_000;

interface KeyStore {
  getItem(key: string): string | null;
}

export function readTime(storage: KeyStore, key: string): number | null {
  const n = Number(storage.getItem(key));
  return Number.isFinite(n) && n > 0 ? n : null;
}

/**
 * A gentle reminder after the fruit falls: once there is progress worth keeping, and only if there
 * has been neither a backup nor a reminder for a week.
 */
export function backupDue(prestiges: number, now: number, lastBackup: number | null, lastAsked: number | null): boolean {
  if (prestiges < 1) return false;
  return now - Math.max(lastBackup ?? 0, lastAsked ?? 0) >= BACKUP_INTERVAL_MS;
}

export function backupFileName(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `seedling-backup-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}.txt`;
}

/** "today", "yesterday", "5 days ago". */
export function backupAge(now: number, at: number | null): string {
  if (at === null) return 'never';
  const days = Math.floor((now - at) / 86_400_000);
  return days <= 0 ? 'today' : days === 1 ? 'yesterday' : `${days} days ago`;
}
