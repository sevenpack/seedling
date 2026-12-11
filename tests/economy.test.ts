import { describe, expect, it } from 'vitest';
import { BASE_WATER, PRODUCER_BY_ID } from '../src/core/content/era1';
import {
  advance,
  availableUpgrades,
  buyProducer,
  buyUpgrade,
  costFor,
  globalMultiplier,
  maxAffordable,
  milestonesReached,
  producerGain,
  producerRate,
  quote,
  rotLimit,
  upgradeGain,
  waterEfficiency,
  waterlogged,
  waterNeed,
  waterSupply,
  tap,
  tapValue,
  totalRate,
} from '../src/core/economy';
import { createInitialState } from '../src/core/state';

describe('costs', () => {
  const leaf = PRODUCER_BY_ID.leaf;

  it('first unit costs the base cost', () => {
    expect(costFor(leaf, 0, 1)).toBeCloseTo(leaf.baseCost);
  });

  it('bulk cost equals the sum of single purchases', () => {
    let sum = 0;
    for (let i = 0; i < 10; i++) sum += costFor(leaf, 5 + i, 1);
    expect(costFor(leaf, 5, 10)).toBeCloseTo(sum, 6);
  });

  it('maxAffordable never exceeds the budget and is maximal', () => {
    for (const money of [0, 9, 10, 100, 12345, 1e9]) {
      const n = maxAffordable(leaf, 3, money);
      expect(costFor(leaf, 3, n)).toBeLessThanOrEqual(money + 1e-9);
      expect(costFor(leaf, 3, n + 1)).toBeGreaterThan(money);
    }
  });
});

describe('buying', () => {
  it('cannot buy without sunlight', () => {
    const s = createInitialState(0);
    expect(buyProducer(s, 'leaf', 1)).toBe(false);
    expect(s.producers.leaf).toBe(0);
  });

  it('buying deducts the exact cost', () => {
    const s = createInitialState(0);
    s.sunlight = 1000;
    const q = quote(s, 'leaf', 10);
    expect(buyProducer(s, 'leaf', 10)).toBe(true);
    expect(s.producers.leaf).toBe(10);
    expect(s.sunlight).toBeCloseTo(1000 - q.cost);
  });

  it('max mode buys as many as affordable', () => {
    const s = createInitialState(0);
    s.sunlight = 500;
    buyProducer(s, 'leaf', 'max');
    expect(s.producers.leaf).toBe(maxAffordable(PRODUCER_BY_ID.leaf, 0, 500));
    expect(quote(s, 'leaf', 1).cost).toBeGreaterThan(s.sunlight);
  });

  it('upgrades unlock by requirement and apply their multiplier', () => {
    const s = createInitialState(0);
    s.producers.leaf = 5;
    expect(availableUpgrades(s).map((u) => u.id)).toContain('chlorophyll');
    const before = producerRate(s, 'leaf');
    s.sunlight = 1e6;
    expect(buyUpgrade(s, 'chlorophyll')).toBe(true);
    expect(producerRate(s, 'leaf')).toBeCloseTo(before * 2);
    expect(buyUpgrade(s, 'chlorophyll')).toBe(false);
  });
});

describe('production', () => {
  it('milestones double output', () => {
    expect(milestonesReached(24)).toBe(0);
    expect(milestonesReached(25)).toBe(1);
    const s = createInitialState(0);
    s.producers.root = 3; // enough water, so thirst doesn't skew the comparison
    s.producers.leaf = 24;
    const r24 = producerRate(s, 'leaf');
    s.producers.leaf = 25;
    expect(producerRate(s, 'leaf')).toBeCloseTo((r24 / 24) * 25 * 2);
  });

  it('seeds raise the global multiplier', () => {
    const s = createInitialState(0);
    expect(globalMultiplier(s)).toBe(1);
    s.seedsLifetime = 10;
    expect(globalMultiplier(s)).toBeCloseTo(1.2);
  });

  it('advance adds rate × time to every total', () => {
    const s = createInitialState(0);
    s.producers.leaf = 10;
    const rate = totalRate(s);
    advance(s, 100);
    expect(s.sunlight).toBeCloseTo(rate * 100);
    expect(s.runTotal).toBeCloseTo(rate * 100);
    expect(s.lifetimeTotal).toBeCloseTo(rate * 100);
  });

  it('a thirsty tree only works at the share of water it gets', () => {
    const s = createInitialState(0);
    s.producers.leaf = 100; // needs 25 water/s, soil gives 2
    expect(waterNeed(s)).toBeCloseTo(25);
    expect(waterSupply(s)).toBeCloseTo(BASE_WATER);
    expect(waterEfficiency(s)).toBeCloseTo(BASE_WATER / 25);
    const thirsty = totalRate(s);
    s.producers.root = 8; // 2 + 24 = 26 water/s
    expect(waterEfficiency(s)).toBe(1);
    expect(totalRate(s)).toBeCloseTo(thirsty * (25 / BASE_WATER));
  });

  it('too much water soaks the soil', () => {
    const s = createInitialState(0);
    s.producers.leaf = 10; // needs 2.5
    s.producers.root = 1;
    expect(waterlogged(s)).toBe(false);
    s.producers.root = 10;
    expect(waterlogged(s)).toBe(true);
    s.upgrades.push('worms');
    expect(rotLimit(s)).toBeCloseTo((2.5 * 2 + 6) * 1.5);
  });

  it('purchase previews show the sunlight gained and warn about soaking', () => {
    const s = createInitialState(0);
    s.producers.leaf = 100;
    const root = producerGain(s, 'root', 1);
    expect(root.water).toBeCloseTo(3);
    expect(root.sun).toBeGreaterThan(producerGain(s, 'leaf', 1).sun);
    s.producers.root = 13;
    expect(producerGain(s, 'root', 10).soaks).toBe(true);
    expect(upgradeGain(createInitialState(0), 'chlorophyll').sun).toBe(0);
  });

  it('a tap always gives at least 1 sunlight', () => {
    const s = createInitialState(0);
    expect(tapValue(s)).toBe(1);
    tap(s);
    expect(s.sunlight).toBe(1);
    expect(s.taps).toBe(1);
  });
});
