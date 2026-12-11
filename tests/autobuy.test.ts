import { describe, expect, it } from 'vitest';
import { antBuy, autoBuy, averageGain, bestPurchase, purchaseScore } from '../src/core/autobuy';
import { advance } from '../src/core/economy';
import { producerGain, quote, waterlogged } from '../src/core/economy';
import type { GameState } from '../src/core/state';
import { createInitialState } from '../src/core/state';

describe('best value', () => {
  it('picks the purchase with the shortest payback', () => {
    const s = createInitialState(0);
    s.producers.leaf = 14;
    s.producers.twig = 3;
    s.lifetimeTotal = s.runTotal = 400;
    // Parched tree: a root is by far the best buy.
    const b = bestPurchase(s)!;
    expect(b).toMatchObject({ kind: 'producer', id: 'root' });
    // A leaf would make the thirst worse: no gain, so it is never chosen.
    expect(averageGain(producerGain(s, 'leaf', 1))).toBeLessThanOrEqual(0);
    expect(b.payback).toBeCloseTo(quote(s, 'root', 1).cost / averageGain(producerGain(s, 'root', 1)));
  });

  it('returns null before anything can be bought', () => {
    const s = createInitialState(0);
    expect(bestPurchase(s)).toBeNull();
    s.runTotal = s.lifetimeTotal = 10;
    expect(bestPurchase(s)).toMatchObject({ kind: 'producer', id: 'leaf' });
  });
});

describe('auto-buy', () => {
  it('buys only when the best item is affordable', () => {
    const s = createInitialState(0);
    s.runTotal = s.lifetimeTotal = 10;
    s.sunlight = 5;
    expect(autoBuy(s)).toBe(0);
    s.sunlight = 10;
    expect(autoBuy(s)).toBe(1);
    expect(s.producers.leaf).toBe(1);
  });

  it('spends a large balance on many items and never soaks the soil', () => {
    const s = createInitialState(0);
    s.sunlight = 1e6;
    s.lifetimeTotal = s.runTotal = 1e6;
    const n = autoBuy(s, 500);
    expect(n).toBeGreaterThan(20);
    expect(waterlogged(s)).toBe(false);
    expect(s.producers.root).toBeGreaterThan(0);
    expect(s.sunlight).toBeLessThan(bestPurchase(s)!.cost);
  });
});

describe('waiting counts', () => {
  const play = (countWait: boolean, seconds: number): GameState => {
    const s = createInitialState(0);
    s.sunlight = s.runTotal = s.lifetimeTotal = 10;
    for (let t = 0; t < seconds; t++) {
      advance(s, 1);
      autoBuy(s, 50, countWait);
    }
    return s;
  };

  it('with plenty of sunlight, best value is plain payback', () => {
    const s = play(true, 600);
    s.sunlight = 1e12;
    const b = bestPurchase(s)!;
    expect(b.wait).toBe(0);
    expect(purchaseScore(b)).toBeCloseTo(bestPurchase(s, false)!.payback);
  });

  it('buying cheaper things now beats saving up for the best payback', () => {
    const minutes = 20 * 60;
    // The upgrade tree already makes you buy in steps (each node needs the one below), so the gap
    // is smaller than it would be with everything on offer at once.
    expect(play(true, minutes).runTotal).toBeGreaterThan(play(false, minutes).runTotal * 1.03);
  });
});

describe('the ant colony', () => {
  it('keeps buying what is affordable while best value would save up', () => {
    const s = createInitialState(0);
    s.sunlight = s.runTotal = s.lifetimeTotal = 10;
    let found = false;
    for (let t = 0; t < 4000 && !found; t++) {
      advance(s, 1);
      autoBuy(s);
      const best = bestPurchase(s)!;
      // Best value is saving up for something, yet something else is affordable now.
      if (best && best.cost > s.sunlight && bestPurchase(s, false, true)) found = true;
    }
    expect(found).toBe(true);
    const before = s.sunlight;
    const n = antBuy(s);
    expect(n).toBeGreaterThan(0);
    expect(s.sunlight).toBeLessThan(before);
    expect(s.sunlight).toBeGreaterThanOrEqual(0);
    // Nothing worth buying is left affordable, and the soil is never soaked.
    expect(bestPurchase(s, false, true)).toBeNull();
    expect(waterlogged(s)).toBe(false);
  });
});
