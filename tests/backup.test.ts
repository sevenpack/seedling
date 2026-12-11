import { describe, expect, it } from 'vitest';
import { BACKUP_INTERVAL_MS, backupAge, backupDue, backupFileName } from '../src/core/backup';
import { loadFrom, newerSaveStored, SAVE_KEY, saveTo } from '../src/core/save';
import { createInitialState, SAVE_VERSION } from '../src/core/state';

function memoryStorage() {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), m };
}

describe('newer saves', () => {
  it('an older version never writes over a newer save', () => {
    const st = memoryStorage();
    const newer = JSON.stringify({ ...createInitialState(0), version: SAVE_VERSION + 1, futureThing: 42 });
    st.setItem(SAVE_KEY, newer);
    expect(newerSaveStored(st)).toBe(true);
    // Loading fails, but nothing is moved or overwritten.
    expect(loadFrom(st, 0)).toBeNull();
    expect([...st.m.keys()]).toEqual([SAVE_KEY]);
    expect(saveTo(st, createInitialState(0))).toBe(false);
    expect(st.getItem(SAVE_KEY)).toBe(newer);
  });

  it('saves normally over the same or an older version, or nothing', () => {
    const st = memoryStorage();
    expect(saveTo(st, createInitialState(0))).toBe(true);
    expect(saveTo(st, createInitialState(0))).toBe(true);
    st.setItem(SAVE_KEY, JSON.stringify({ ...createInitialState(0), version: 1 }));
    expect(newerSaveStored(st)).toBe(false);
    expect(saveTo(st, createInitialState(0))).toBe(true);
    st.setItem(SAVE_KEY, 'garbage');
    expect(saveTo(st, createInitialState(0))).toBe(true);
  });
});

describe('backup reminder', () => {
  const week = BACKUP_INTERVAL_MS;
  it('waits for the first fallen fruit', () => {
    expect(backupDue(0, 10 * week, null, null)).toBe(false);
    expect(backupDue(1, 10 * week, null, null)).toBe(true);
  });
  it('at most once a week, and not soon after a backup', () => {
    const now = 10 * week;
    expect(backupDue(3, now, now - week / 2, null)).toBe(false);
    expect(backupDue(3, now, null, now - week / 2)).toBe(false);
    expect(backupDue(3, now, now - 2 * week, now - week)).toBe(true);
  });
  it('names files by date and says how old a backup is', () => {
    expect(backupFileName(new Date(2026, 11, 9))).toBe('seedling-backup-2026-12-09.txt');
    expect(backupAge(1e12, null)).toBe('never');
    expect(backupAge(1e12, 1e12 - 1000)).toBe('today');
    expect(backupAge(1e12, 1e12 - 86_400_000)).toBe('yesterday');
    expect(backupAge(1e12, 1e12 - 5 * 86_400_000)).toBe('5 days ago');
  });
});
