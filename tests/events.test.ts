import { describe, expect, it } from 'vitest';
import { ROT_INTERVAL } from '../src/core/content/era1';
import { EVENTS } from '../src/core/content/events';
import { totalRate, waterSupply } from '../src/core/economy';
import { catchBee, digDrainage, drainCost, pickEvent, startEvent, tickEvents } from '../src/core/events';
import { createInitialState } from '../src/core/state';

const fixed = (v: number) => () => v;

describe('events', () => {
  it('an event starts when the countdown runs out, and ends after its duration', () => {
    const s = createInitialState(0);
    s.producers.leaf = 20;
    s.producers.root = 5;
    s.nextEventIn = 1;
    const r = tickEvents(s, 2, fixed(0));
    expect(r.started).not.toBeNull();
    const id = s.event!.id;
    const end = tickEvents(s, EVENTS[id].duration + 1, fixed(0.5));
    expect(end.ended).toBe(id);
    expect(s.event).toBeNull();
    expect(s.nextEventIn).toBeGreaterThan(0);
  });

  it('only picks events that make sense for the tree', () => {
    const s = createInitialState(0);
    expect(pickEvent(s, fixed(0.5))).toBeNull();
    s.producers.leaf = 3;
    expect(pickEvent(s, fixed(0.99))).toBe('bee');
  });

  it('rain multiplies water supply', () => {
    const s = createInitialState(0);
    s.producers.root = 4;
    const dry = waterSupply(s);
    startEvent(s, 'rain');
    expect(waterSupply(s)).toBeCloseTo(dry * EVENTS.rain.supplyMult);
  });

  it('heavy rain on a well-watered tree rots roots, unless drainage is dug', () => {
    const make = () => {
      const s = createInitialState(0);
      s.producers.leaf = 40; // needs 10/s, rot above 26/s
      s.producers.root = 4; // 14/s, rain → 35/s
      s.sunlight = 1e9;
      startEvent(s, 'rain');
      return s;
    };
    const wet = make();
    const r = tickEvents(wet, ROT_INTERVAL * 1.5, fixed(0.5));
    expect(r.rotted).toBe(1);
    expect(wet.producers.root).toBe(3);

    const drained = make();
    const cost = drainCost(drained);
    expect(digDrainage(drained)).toBe(true);
    expect(drained.sunlight).toBeCloseTo(1e9 - cost);
    expect(tickEvents(drained, 20, fixed(0.5)).rotted).toBe(0);
    expect(digDrainage(drained)).toBe(false);
  });

  it('catching the bee pays out once', () => {
    const s = createInitialState(0);
    s.producers.leaf = 10;
    s.producers.root = 2;
    startEvent(s, 'bee');
    const expected = Math.max(25, totalRate(s) * 90);
    expect(catchBee(s)).toBeCloseTo(expected);
    expect(s.beesCaught).toBe(1);
    tickEvents(s, 0.1, fixed(0.5));
    expect(s.event).toBeNull();
    expect(catchBee(s)).toBe(0);
  });
});
