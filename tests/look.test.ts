import { describe, expect, it } from 'vitest';
import { DEFAULT_LOOK, effectiveLook, setLook } from '../src/core/look';
import { buyTrait, prestige } from '../src/core/prestige';
import { setSpecies } from '../src/core/species';
import { migrate } from '../src/core/save';
import { createInitialState, GROVE_SLOTS } from '../src/core/state';
import { computeVisuals, seasonVisuals } from '../src/render/visuals';

describe('tree looks', () => {
  it("a species shows its own look; other looks can still be chosen", () => {
    const s = createInitialState(0);
    s.seeds = 100;
    s.traits = ['weeping'];
    expect(buyTrait(s, 'needles')).toBe(true);
    // Unlocking a species doesn't change the tree by itself...
    expect(effectiveLook(s).leaves).toBe('natural');
    expect(computeVisuals(s).look.leafShape).not.toBe('needle');
    // ...growing as one does.
    expect(setSpecies(s, 'pine')).toBe(true);
    expect(computeVisuals(s).look.leafShape).toBe('needle');
    expect(setLook(s, 'leaves', 'round')).toBe(true);
    expect(computeVisuals(s).look.leafShape).not.toBe('needle');
    // And an apple tree can wear needles once the trait is grown.
    setSpecies(s, 'apple');
    setLook(s, 'leaves', 'needle');
    expect(computeVisuals(s).look.leafShape).toBe('needle');
  });

  it('locked looks cannot be chosen, and fall back if the trait is missing', () => {
    const s = createInitialState(0);
    expect(setLook(s, 'blossom', 'pink')).toBe(false);
    s.look.blossom = 'pink'; // e.g. from an edited save
    expect(effectiveLook(s).blossom).toBe('natural');
  });

  it('the bonus stays when the look is changed back', () => {
    const s = createInitialState(0);
    s.seeds = 100;
    buyTrait(s, 'cherry');
    setLook(s, 'blossom', 'white');
    expect(s.traits).toContain('cherry');
    expect(computeVisuals(s).look.blossom).toBe('#fbf3ea');
  });

  it('tree form combines weeping and spreading', () => {
    const s = createInitialState(0);
    s.seeds = 100;
    buyTrait(s, 'weeping');
    buyTrait(s, 'spreading');
    expect(setLook(s, 'form', 'widewillow')).toBe(true);
    const v = computeVisuals(s);
    expect(v.droop).toBeGreaterThan(0);
    expect(v.spread).toBeGreaterThan(0.5);
    setLook(s, 'form', 'upright');
    expect(computeVisuals(s).droop).toBe(0);
  });

  it('older saves keep showing every owned trait', () => {
    const old = { ...createInitialState(0), version: 3, traits: ['weeping', 'needles', 'cherry'] } as Record<string, unknown>;
    delete old.look;
    delete old.grove;
    const s = migrate(old, 0);
    expect(s.look.leaves).toBe('needle');
    expect(s.look.blossom).toBe('pink');
    expect(s.look.form).toBe('willow');
    expect(s.grove).toEqual([]);
    expect(s.species).toBe('apple');
  });

  it('migration drops invalid looks and grove entries', () => {
    const raw = { ...createInitialState(0), look: { ...DEFAULT_LOOK, leaves: 'banana' }, grove: [{ slot: 0, seed: 5, producers: { leaf: 3 } }, { slot: 0, seed: 6, producers: {} }, { slot: 99, seed: 1 }, 'x'] };
    const s = migrate(raw, 0);
    expect(s.look.leaves).toBe('natural');
    expect(s.grove).toHaveLength(1);
    expect(s.grove[0]).toMatchObject({ slot: 0, seed: 5, producers: { leaf: 3, twig: 0 } });
  });
});

describe('the grove of past trees', () => {
  it('the old tree stays in the meadow when the fruit falls', () => {
    const s = createInitialState(0);
    s.producers.leaf = 40;
    s.producers.branch = 12;
    s.runTotal = 1e9;
    const seed = s.treeSeed;
    expect(prestige(s, 1000, 42)).toBeGreaterThan(0);
    expect(s.grove).toHaveLength(1);
    expect(s.grove[0]).toMatchObject({ slot: 0, seed, producers: expect.objectContaining({ leaf: 40, branch: 12 }) });
    expect(s.treeSeed).toBe(42);
    expect(computeVisuals(s).grove).toHaveLength(1);
  });

  it('a tree left behind keeps its look; only the seasons change it', () => {
    const s = createInitialState(0);
    s.seeds = 100;
    buyTrait(s, 'cherry');
    setSpecies(s, 'cherry'); // pink blossoms
    s.upgrades = ['broadleaf', 'sapflow'];
    s.producers.leaf = 40;
    s.producers.blossom = 10;
    s.runTotal = 1e9;
    prestige(s, 1000, 9);
    expect(s.grove[0].upgrades).toEqual(['broadleaf']);
    s.playTime = 2160 * 1.5; // summer
    const before = computeVisuals(s).grove[0];
    // Later the look changes and the new tree has other upgrades: the old tree stays as it was.
    setLook(s, 'blossom', 'white');
    setSpecies(s, 'oak');
    s.upgrades = ['heartwood', 'chlorophyll'];
    const after = computeVisuals(s).grove[0];
    expect(after.look).toEqual(before.look);
    expect(after.look.blossom).toBe('#f6a5c6');
    expect(after.look.leafShape).toBe('broad');
    // A new season does change it.
    s.playTime = 2160 * 3.5; // winter
    expect(computeVisuals(s).grove[0].display.leaves).toBeLessThan(before.display.leaves);
  });

    it('fills every place, then a new tree replaces the oldest', () => {
    const s = createInitialState(0);
    for (let i = 0; i < GROVE_SLOTS + 2; i++) {
      s.runTotal = 1e9;
      prestige(s, 1000, 100 + i);
    }
    expect(s.grove).toHaveLength(GROVE_SLOTS);
    expect(new Set(s.grove.map((t) => t.slot)).size).toBe(GROVE_SLOTS);
    expect(s.grove.find((t) => t.slot === 0)?.seed).toBe(100 + GROVE_SLOTS - 1);
  });
});

describe('season visuals start right away', () => {
  it('shows each season early on its first day', () => {
    expect(seasonVisuals(0.02, false).bloom).toBeGreaterThan(0.1);
    expect(seasonVisuals(2.02, false).autumn).toBeGreaterThan(0.08);
    expect(seasonVisuals(2.03, false).leafFall).toBeGreaterThan(0.1);
    expect(seasonVisuals(3.02, false).snow).toBeGreaterThan(0.25);
    expect(seasonVisuals(1.05, false).fruit).toBeGreaterThan(0.25);
  });

  it('fruit shows in summer and autumn, or all year if chosen', () => {
    const s = createInitialState(0);
    s.producers.leaf = 40;
    s.runTotal = 1e10;
    s.playTime = 100; // spring
    expect(computeVisuals(s).display.fruit).toBe(0);
    setLook(s, 'fruit', 'always');
    expect(computeVisuals(s).display.fruit).toBeGreaterThan(0);
  });
});
