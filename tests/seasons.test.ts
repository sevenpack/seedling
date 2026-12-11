import { describe, expect, it } from 'vitest';
import { CYCLE } from '../src/core/daynight';
import { advance, averageRate, dayRate, rotLimit, seasonFactor, totalRate, upgradeGain, waterlogged, waterNeed, waterSupply } from '../src/core/economy';
import { SEASONS, SEASON_LENGTH, YEAR, nextSeasonStart, seasonAt, timeIn } from '../src/core/seasons';
import { createInitialState } from '../src/core/state';
import { seasonVisuals } from '../src/render/visuals';

describe('season clock', () => {
  it('runs spring, summer, autumn, winter, then spring again', () => {
    expect(seasonAt(0).season).toBe('spring');
    expect(seasonAt(SEASON_LENGTH).season).toBe('summer');
    expect(seasonAt(2 * SEASON_LENGTH + 5).season).toBe('autumn');
    expect(seasonAt(YEAR - 1).season).toBe('winter');
    expect(seasonAt(YEAR).season).toBe('spring');
    expect(SEASON_LENGTH % CYCLE).toBe(0);
  });

  it('finds the next season start, even exactly on a boundary', () => {
    expect(nextSeasonStart(0)).toBe(SEASON_LENGTH);
    expect(nextSeasonStart(SEASON_LENGTH)).toBe(2 * SEASON_LENGTH);
    expect(nextSeasonStart(3 * SEASON_LENGTH - 1)).toBe(3 * SEASON_LENGTH);
  });
});

describe('seasonal production', () => {
  const tree = () => {
    const s = createInitialState(0);
    s.producers.leaf = 10;
    s.producers.root = 3;
    return s;
  };

  it('multiplies sunlight by the season', () => {
    const s = tree();
    const base = dayRate(s);
    for (const season of ['spring', 'autumn', 'winter'] as const) {
      s.playTime = timeIn(season);
      expect(totalRate(s)).toBeCloseTo(base * SEASONS[season].sun);
    }
  });

  it('summer makes the tree thirstier, but never makes roots rot', () => {
    const s = tree();
    s.playTime = timeIn('spring');
    const need = waterNeed(s);
    const limit = rotLimit(s);
    s.playTime = timeIn('summer');
    expect(waterNeed(s)).toBeCloseTo(need * SEASONS.summer.need);
    expect(rotLimit(s)).toBeCloseTo(limit);
  });

  it('advance across season boundaries matches a fine step-by-step sum', () => {
    const a = tree();
    const b = tree();
    a.playTime = b.playTime = SEASON_LENGTH - 100;
    const exact = advance(a, 2 * SEASON_LENGTH + 300);
    let summed = 0;
    for (let i = 0; i < (2 * SEASON_LENGTH + 300) / 0.5; i++) summed += advance(b, 0.5);
    expect(exact / summed).toBeCloseTo(1, 4);
    expect(a.playTime).toBeCloseTo(b.playTime);
  });

  it('a whole year averages over every season', () => {
    const s = tree();
    const avg = averageRate(s);
    expect(advance(s, YEAR) / YEAR).toBeCloseTo(avg, 6);
  });

  it('seasonal upgrades boost their own season and show their gain in it', () => {
    const s = tree();
    s.runTotal = s.lifetimeTotal = 1e6;
    s.playTime = timeIn('summer');
    const g = upgradeGain(s, 'budscales', 'winter');
    expect(upgradeGain(s, 'budscales').sun).toBeCloseTo(0);
    expect(g.sun).toBeGreaterThan(0);
    expect(g.avg).toBeGreaterThan(0);
    s.upgrades.push('budscales');
    expect(seasonFactor(s, undefined, 'winter')).toBeCloseTo(SEASONS.winter.sun * 1.6);
    expect(seasonFactor(s, undefined, 'summer')).toBeCloseTo(SEASONS.summer.sun);
  });
});

describe('water upgrades and rot', () => {
  it('Mycorrhiza raises the rot limit as much as it raises supply', () => {
    const s = createInitialState(0);
    s.producers.leaf = 20;
    s.producers.root = 1;
    s.upgrades.push('worms');
    const limit = rotLimit(s);
    expect(waterlogged(s)).toBe(false);
    // Push supply right up to the limit, then buy Mycorrhiza: still healthy.
    while (waterSupply({ ...s, producers: { ...s.producers, root: s.producers.root + 1 } }) <= limit) s.producers.root++;
    s.upgrades.push('rootfungi');
    expect(rotLimit(s)).toBeCloseTo(limit * 2);
    expect(waterlogged(s)).toBe(false);
  });
});

describe('season visuals', () => {
  it('blossoms only in spring, bare in winter, snow in winter', () => {
    expect(seasonVisuals(0.6, false).bloom).toBe(1);
    expect(seasonVisuals(1.6, false).bloom).toBe(0);
    expect(seasonVisuals(3.5, false).leaves).toBeLessThan(0.2);
    expect(seasonVisuals(3.5, true).leaves).toBeGreaterThan(0.8);
    expect(seasonVisuals(3.5, false).snow).toBe(1);
    expect(seasonVisuals(1.5, false).snow).toBe(0);
    expect(seasonVisuals(2.7, false).leafFall).toBeGreaterThan(0.5);
    expect(seasonVisuals(2.7, true).leafFall).toBe(0);
  });
});
