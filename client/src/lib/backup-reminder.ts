import type { Language } from './language';

/** When this browser last downloaded a backup. Kept apart from the invoice book and the backup file. */
export const lastBackupKey = 'seamay_last_backup_v1';
/** Remind once the last backup is this many days old. */
export const reminderDays = 14;

const day = 86_400_000;

export function readLastBackup(storage: Pick<Storage, 'getItem'>): number | null {
  try {
    const value = storage.getItem(lastBackupKey);
    const time = value === null ? Number.NaN : Date.parse(value);
    return Number.isFinite(time) ? time : null;
  } catch {
    return null;
  }
}

/** Returns false when the browser refuses to store it; the backup itself still downloaded. */
export function recordBackup(storage: Pick<Storage, 'setItem'>, now: number) {
  try {
    storage.setItem(lastBackupKey, new Date(now).toISOString());
    return true;
  } catch {
    return false;
  }
}

export function backupDue(lastBackup: number | null, invoiceCount: number, now: number) {
  if (!invoiceCount) return false;
  if (lastBackup === null) return true;
  const age = now - lastBackup;
  // A backup time more than a day in the future means the clock changed: remind rather than stay silent.
  return age >= reminderDays * day || age < -day;
}

export function backupAge(lastBackup: number, now: number, language: Language) {
  const days = Math.max(0, Math.floor((now - lastBackup) / day));
  const format = new Intl.RelativeTimeFormat(language === 'en' ? 'en-GB' : 'zh-Hant', { numeric: 'auto' });
  if (days < 14) return format.format(-days, 'day');
  if (days < 60) return format.format(-Math.floor(days / 7), 'week');
  return format.format(-Math.floor(days / 30), 'month');
}
