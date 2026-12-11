import { describe, expect, it } from 'vitest';
import { averageRate } from '../src/core/economy';
import { YEAR } from '../src/core/seasons';
import { formatDuration, formatNumber } from '../src/core/format';
import { catchUp } from '../src/core/offline';
import { deserialize, exportSave, importSave, loadFrom, migrate, saveTo, serialize, SAVE_KEY } from '../src/core/save';
import { createInitialState } from '../src/core/state';

function memoryStorage() {
  const m = new Map<string, string>();
  return {
    m,
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
  };
}

describe('save', () => {
  it('round-trips through JSON', () => {
    const s = createInitialState(1000);
    s.sunlight = 123.5;
    s.producers.twig = 7;
    s.traits = ['cherry'];
    s.settings.buyMode = 'max';
    expect(deserialize(serialize(s), 1000)).toEqual(s);
  });

  it('round-trips through the export string', () => {
    const s = createInitialState(1000);
    s.seeds = 9;
    expect(importSave(exportSave(s), 1000)).toEqual(s);
  });

  it('fills in missing fields and drops garbage', () => {
    const s = migrate({ version: 1, sunlight: 50, producers: { leaf: 3, bogus: 9 }, seeds: -4, settings: { buyMode: 7 } }, 5);
    expect(s.sunlight).toBe(50);
    expect(s.producers.leaf).toBe(3);
    expect(s.producers.twig).toBe(0);
    expect('bogus' in s.producers).toBe(false);
    expect(s.seeds).toBe(0);
    expect(s.settings.buyMode).toBe(1);
    expect(s.upgrades).toEqual([]);
  });

  it('migrates version 1 saves', () => {
    const s = migrate({ version: 1, traits: ['outgrow', 'cherry'], producers: { root: 4 } }, 0);
    expect(s.traits).toEqual(['scatter', 'cherry']);
    expect(s.event).toBeNull();
    expect(s.rootsRotted).toBe(0);
  });

  it('rejects things that are not saves', () => {
    expect(() => migrate(null)).toThrow();
    expect(() => migrate({ foo: 1 })).toThrow();
    expect(() => migrate({ version: 999 })).toThrow(/newer/);
    expect(() => importSave('not base64 at all!!')).toThrow();
  });

  it('keeps a corrupted save aside instead of losing it', () => {
    const st = memoryStorage();
    st.setItem(SAVE_KEY, '{broken');
    expect(loadFrom(st, 77)).toBeNull();
    expect(st.getItem(`${SAVE_KEY}-broken-77`)).toBe('{broken');
  });

  it('saves and loads via storage', () => {
    const st = memoryStorage();
    const s = createInitialState(0);
    s.producers.leaf = 4;
    saveTo(st, s);
    expect(loadFrom(st, 0)?.producers.leaf).toBe(4);
  });
});

describe('offline catch-up', () => {
  it('credits the full time away: seasons, days and nights (3 whole years)', () => {
    const s = createInitialState(0);
    s.producers.leaf = 10;
    const rate = averageRate(s);
    const ms = 3 * YEAR * 1000;
    const c = catchUp(s, ms);
    expect(c.seconds).toBeCloseTo(3 * YEAR);
    expect(c.gained / (rate * 3 * YEAR)).toBeCloseTo(1, 9);
    expect(c.wasAway).toBe(true);
    expect(s.lastTick).toBe(ms);
  });

  it('migrates a v2 save with no gift or animal fields', () => {
    const old = { version: 2, sunlight: 5, producers: { leaf: 2 }, settings: { haptics: true, buyMode: 1 } };
    const s = migrate(old, 1000);
    expect(s.gifts).toBe(0);
    expect(s.animals).toEqual({});
    expect(s.settings.bestValue).toBe(false);
    expect(s.settings.sound).toBe(true);
    expect(s.settings.vibration).toBe(120);
    expect(s.nextGiftAt).toBeGreaterThan(1000);
  });

  it('drops invalid animal pieces from a save', () => {
    const s = migrate({ version: 3, animals: { ladybug: { found: [0, 1, 1, 9, -1, 'x'], placed: [1, 3] }, dragon: { found: [0] } } }, 0);
    expect(s.animals.ladybug).toEqual({ found: [0, 1], placed: [1] });
    expect((s.animals as Record<string, unknown>).dragon).toBeUndefined();
  });

  it('soaked roots rot while away, and no events happen', () => {
    const s = createInitialState(0);
    s.producers.leaf = 10;
    s.producers.root = 20;
    s.event = { id: 'rain', remaining: 30, drained: false };
    const c = catchUp(s, 3600 * 1000);
    expect(c.rotted).toBeGreaterThan(0);
    expect(s.event).toBeNull();
    expect(s.producers.root).toBe(20 - c.rotted);
  });

  it('treats short gaps as normal ticks and ignores clock going backwards', () => {
    const s = createInitialState(10_000);
    expect(catchUp(s, 10_100).wasAway).toBe(false);
    expect(catchUp(s, 5_000).gained).toBe(0);
  });
});

describe('format', () => {
  it('formats numbers compactly', () => {
    expect(formatNumber(0)).toBe('0');
    expect(formatNumber(1.5)).toBe('1.5');
    expect(formatNumber(999)).toBe('999');
    expect(formatNumber(1234)).toBe('1.23K');
    expect(formatNumber(999_999)).toBe('1.00M');
    expect(formatNumber(4.2e9)).toBe('4.20B');
    expect(formatNumber(1e40)).toBe('1.00e40');
  });

  it('formats durations', () => {
    expect(formatDuration(59)).toBe('59s');
    expect(formatDuration(3725)).toBe('1h 2m');
    expect(formatDuration(90000)).toBe('1d 1h');
  });
});
