import { describe, expect, it } from 'vitest';
import { AVERAGE_DAYLIGHT, CYCLE, DAY_END, DUSK_END, NIGHT_BASE, NIGHT_END, dayPhase, daylight, daylightIntegral } from '../src/core/daynight';
import { advance, averageRate, daylightRate, nightFactor, totalRate, upgradeGain } from '../src/core/economy';
import { createInitialState } from '../src/core/state';

function numericIntegral(t0: number, t1: number, steps = 200_000) {
  const dt = (t1 - t0) / steps;
  let sum = 0;
  for (let i = 0; i < steps; i++) sum += daylight(t0 + (i + 0.5) * dt) * dt;
  return sum;
}

describe('day/night cycle', () => {
  it('has full day, ramps, and night', () => {
    expect(daylight(0)).toBe(1);
    expect(daylight(DAY_END - 1)).toBe(1);
    expect(daylight((DAY_END + DUSK_END) / 2)).toBeCloseTo(0.5);
    expect(daylight(DUSK_END + 10)).toBe(0);
    expect(daylight((NIGHT_END + CYCLE) / 2)).toBeCloseTo(0.5);
    expect(daylight(CYCLE)).toBe(1);
  });

  it('integrates daylight exactly over any span', () => {
    for (const [a, b] of [[0, 100], [400, 500], [450, 700], [100, 2000], [333, 333 + CYCLE * 3 + 77]]) {
      expect(daylightIntegral(a, b)).toBeCloseTo(numericIntegral(a, b), 2);
    }
    expect(daylightIntegral(0, CYCLE) / CYCLE).toBeCloseTo(AVERAGE_DAYLIGHT);
  });

  it('reports the phase and time left', () => {
    expect(dayPhase(10)).toEqual({ phase: 'day', remaining: DAY_END - 10 });
    expect(dayPhase(DUSK_END + 5).phase).toBe('night');
    expect(dayPhase(CYCLE + NIGHT_END + 1).phase).toBe('dawn');
  });
});

describe('production by time of day', () => {
  it('slows to the night share at night', () => {
    const s = createInitialState(0);
    s.producers.leaf = 10;
    const day = totalRate(s);
    s.playTime = DUSK_END + 30;
    expect(totalRate(s)).toBeCloseTo(day * NIGHT_BASE);
    expect(daylightRate(s)).toBeCloseTo(day);
  });

  it('advance over a whole night matches the night rate', () => {
    const s = createInitialState(0);
    s.producers.leaf = 10;
    const day = daylightRate(s);
    s.playTime = DUSK_END;
    const gained = advance(s, NIGHT_END - DUSK_END);
    expect(gained).toBeCloseTo(day * NIGHT_BASE * (NIGHT_END - DUSK_END));
  });

  it('night upgrades raise night production and preview their gain', () => {
    const s = createInitialState(0);
    s.producers.leaf = 10;
    s.runTotal = 1000;
    const g = upgradeGain(s, 'starch');
    expect(g.sun).toBeCloseTo(0);
    expect(g.night).toBeCloseTo(daylightRate(s) * 0.1);
    const before = averageRate(s);
    s.upgrades.push('starch');
    expect(nightFactor(s)).toBeCloseTo(NIGHT_BASE + 0.1);
    expect(averageRate(s)).toBeGreaterThan(before);
  });
});
