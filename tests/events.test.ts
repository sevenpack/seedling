import { describe, expect, it } from 'vitest';
import { ROT_INTERVAL } from '../src/core/content/era1';
import { EVENTS } from '../src/core/content/events';
import { totalRate, waterSupply } from '../src/core/economy';
import { catchAnt, catchBee, digDrainage, drainCost, pickEvent, startEvent, tickEvents } from '../src/core/events';
import { ANT_HELP_SECONDS } from '../src/core/content/events';
import { catchUp } from '../src/core/offline';
import { SEASON_LENGTH, seasonAt } from '../src/core/seasons';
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

describe('the ant', () => {
  it('tapping it gives 5 minutes of auto-buying, counted only while the game is open', () => {
    const s = createInitialState(0);
    expect(catchAnt(s)).toBe(false);
    startEvent(s, 'ant');
    expect(catchAnt(s)).toBe(true);
    expect(s.helperLeft).toBe(ANT_HELP_SECONDS);
    expect(s.antsCaught).toBe(1);
    expect(catchAnt(s)).toBe(false); // gone once caught
    tickEvents(s, 60, fixed(0.5));
    expect(s.helperLeft).toBe(ANT_HELP_SECONDS - 60);
    // Time away does not use it up.
    s.lastTick = 0;
    catchUp(s, 8 * 3600 * 1000);
    expect(s.helperLeft).toBe(ANT_HELP_SECONDS - 60);
    tickEvents(s, 1000, fixed(0.5));
    expect(s.helperLeft).toBe(0);
  });

  it('only comes once there is something to buy, and not while the colony is at work', () => {
    const s = createInitialState(0);
    const can = () => [0, 0.2, 0.4, 0.6, 0.8, 0.99].some((r) => pickEvent(s, fixed(r)) === 'ant');
    s.producers.leaf = 3;
    expect(can()).toBe(false);
    s.producers.leaf = 10;
    s.producers.twig = 3;
    expect(can()).toBe(true);
    s.helperLeft = 10;
    expect(can()).toBe(false);
  });
});

describe('heatwaves', () => {
  it('only come in summer', () => {
    const s = createInitialState(0);
    s.producers.leaf = 20;
    s.producers.root = 5;
    const heat = () => [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 0.99].some((r) => pickEvent(s, fixed(r)) === 'heat');
    const seen: Record<string, boolean> = {};
    for (let i = 0; i < 4; i++) {
      s.playTime = i * SEASON_LENGTH + 10;
      seen[seasonAt(s.playTime).season] = heat();
    }
    expect(seen).toEqual({ spring: false, summer: true, autumn: false, winter: false });
  });
});
