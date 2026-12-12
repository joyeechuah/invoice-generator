import test from 'node:test';
import assert from 'node:assert/strict';
import { backupAge, backupDue, lastBackupKey, readLastBackup, recordBackup, reminderDays } from '../client/src/lib/backup-reminder.ts';

const day = 86_400_000;
const now = Date.parse('2026-12-12T10:00:00.000Z');

function memoryStorage(initial: Record<string, string> = {}) {
  const values = new Map(Object.entries(initial));
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value); },
    values,
  };
}

test('records the backup time under its own key and reads it back', () => {
  const storage = memoryStorage();
  assert.equal(readLastBackup(storage), null);
  assert.equal(recordBackup(storage, now), true);
  assert.equal(readLastBackup(storage), now);
  // Only the reminder key is written: the invoice book and backup format are untouched.
  assert.deepEqual([...storage.values.keys()], [lastBackupKey]);
});

test('treats unreadable or blocked storage as no recorded backup', () => {
  assert.equal(readLastBackup(memoryStorage({ [lastBackupKey]: 'not a date' })), null);
  const blocked = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } };
  assert.equal(readLastBackup(blocked), null);
  assert.equal(recordBackup(blocked, now), false);
});

test('reminds only when there are invoices and no recent backup', () => {
  assert.equal(backupDue(null, 0, now), false);
  assert.equal(backupDue(null, 1, now), true);
  assert.equal(backupDue(now - (reminderDays * day - 1), 3, now), false);
  assert.equal(backupDue(now - reminderDays * day, 3, now), true);
  // A clock set back after a backup never makes the reminder disappear forever.
  assert.equal(backupDue(now + 400 * day, 3, now), true);
});

test('describes how long ago the last backup was, in English and Traditional Chinese', () => {
  assert.equal(backupAge(now - 2 * 60_000, now, 'en'), 'today');
  assert.equal(backupAge(now - day, now, 'en'), 'yesterday');
  assert.equal(backupAge(now - 5 * day, now, 'en'), '5 days ago');
  assert.equal(backupAge(now - 21 * day, now, 'en'), '3 weeks ago');
  assert.equal(backupAge(now - 95 * day, now, 'en'), '3 months ago');
  assert.equal(backupAge(now - 21 * day, now, 'zh-Hant'), '3 週前');
  assert.equal(backupAge(now + day, now, 'en'), 'today');
});
