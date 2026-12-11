import { describe, expect, it } from 'vitest';
import { SEED_BASE, UPGRADES } from '../src/core/content/era1';
import { buyTrait, canPrestige, nextSeedAt, prestige, seedsForRun } from '../src/core/prestige';
import { createInitialState } from '../src/core/state';
import { availableUpgrades, buyUpgrade, producerMultiplier } from '../src/core/economy';

describe('elder upgrades', () => {
  it('need seeds from earlier growths, however long one tree grows', () => {
    const s = createInitialState(0);
    Object.assign(s.producers, { leaf: 200, twig: 200, root: 200, branch: 200, bough: 200, blossom: 200 });
    s.runTotal = s.lifetimeTotal = 1e18;
    s.sunlight = 1e18;
    s.upgrades = ['chlorophyll', 'broadleaf', 'waxy']; // the nodes below it in the tree
    s.discovered = ['graft'];
    expect(buyUpgrade(s, 'elderleaf')).toBe(false);
    expect(availableUpgrades(s).some((u) => u.requires.some((r) => r.kind === 'seeds'))).toBe(false);
    s.seedsLifetime = 4;
    expect(buyUpgrade(s, 'elderleaf')).toBe(true);
  });

  it('also need signature upgrades found, so new species have to be explored', () => {
    const s = createInitialState(0);
    Object.assign(s.producers, { leaf: 200, twig: 200, root: 200, branch: 200, bough: 200, blossom: 200 });
    s.runTotal = s.lifetimeTotal = s.sunlight = 1e18;
    s.upgrades = ['chlorophyll', 'broadleaf', 'waxy'];
    s.seedsLifetime = 1000;
    expect(buyUpgrade(s, 'elderleaf')).toBe(false);
    s.discovered = ['graft'];
    expect(buyUpgrade(s, 'elderleaf')).toBe(true);
  });

  it('synergies add up with each other', () => {
    const s = createInitialState(0);
    s.producers.leaf = 100;
    s.producers.twig = 50;
    s.producers.blossom = 1;
    const base = producerMultiplier(s, 'blossom');
    s.upgrades = ['elderleaf', 'sapwood']; // +0.5% per leaf, +1% per twig
    expect(producerMultiplier(s, 'blossom') / base).toBeCloseTo(1 + 0.5 + 0.5);
  });
});

describe('prestige', () => {
  it('seeds scale with the cube root of sunlight gathered this growth', () => {
    const s = createInitialState(0);
    s.runTotal = SEED_BASE * 0.99;
    expect(seedsForRun(s)).toBe(0);
    expect(canPrestige(s)).toBe(false);
    s.runTotal = SEED_BASE;
    expect(seedsForRun(s)).toBe(1);
    s.runTotal = SEED_BASE * 64;
    expect(seedsForRun(s)).toBe(4);
  });

  it('nextSeedAt is exactly where one more seed is earned', () => {
    const s = createInitialState(0);
    s.runTotal = SEED_BASE * 5;
    const n = seedsForRun(s);
    s.runTotal = nextSeedAt(s) * 1.0000001;
    expect(seedsForRun(s)).toBe(n + 1);
  });

  it('resets the growth but keeps seeds, traits and lifetime totals', () => {
    const s = createInitialState(0);
    s.runTotal = SEED_BASE * 27;
    s.lifetimeTotal = SEED_BASE * 27;
    s.sunlight = 12345;
    s.producers.leaf = 50;
    s.upgrades = ['chlorophyll', 'sapflow'];
    s.traits = ['cherry'];
    const gained = prestige(s, 60_000, 42);
    expect(gained).toBe(3);
    expect(s.seeds).toBe(3);
    expect(s.seedsLifetime).toBe(3);
    expect(s.prestiges).toBe(1);
    expect(s.sunlight).toBe(0);
    expect(s.runTotal).toBe(0);
    expect(s.lifetimeTotal).toBe(SEED_BASE * 27);
    expect(s.producers.leaf).toBe(0);
    expect(s.upgrades).toEqual([]);
    expect(s.traits).toEqual(['cherry']);
    expect(s.treeSeed).toBe(42);
    expect(s.bestRunSeconds).toBe(60);
  });

  it('does nothing when no seed would be gained', () => {
    const s = createInitialState(0);
    s.producers.leaf = 5;
    expect(prestige(s)).toBe(0);
    expect(s.producers.leaf).toBe(5);
  });

  it('Hardy Seed and Seed Memory carry into the next growth', () => {
    const s = createInitialState(0);
    s.traits = ['hardy', 'memory'];
    s.upgrades = ['chlorophyll', 'broadleaf'];
    s.runTotal = SEED_BASE;
    prestige(s);
    expect(s.producers.leaf).toBe(5);
    expect(s.producers.twig).toBe(2);
    expect(s.upgrades).toEqual(['chlorophyll']);
  });

  it('traits need their prerequisites and enough seeds', () => {
    const s = createInitialState(0);
    s.seeds = 100;
    expect(buyTrait(s, 'memory')).toBe(false);
    expect(buyTrait(s, 'hardy')).toBe(true);
    expect(buyTrait(s, 'memory')).toBe(true);
    expect(s.seeds).toBe(95);
    expect(buyTrait(s, 'hardy')).toBe(false);
  });

  it('Scatter Seeds advances the era', () => {
    const s = createInitialState(0);
    // Plus a genome inherited from every kind of tree, and every signature upgrade found.
    s.traits = ['evergreen', 'fruitful', 'taproot', 'gene_graft', 'gene_hanami', 'gene_mightybough', 'gene_riverbank', 'gene_resin', 'gene_silverleaf', 'gene_touchmenot'];
    s.discovered = UPGRADES.filter((u) => u.species).map((u) => u.id);
    s.seeds = 30;
    expect(buyTrait(s, 'scatter')).toBe(true);
    expect(s.era).toBe(2);
  });
});

describe('start-of-growth traits apply to the current tree', () => {
  it('Hardy Seed gives its leaves and twigs right away, without taking any away', () => {
    const s = createInitialState(0);
    s.seeds = 10;
    s.producers.leaf = 9;
    expect(buyTrait(s, 'hardy')).toBe(true);
    expect(s.producers.leaf).toBe(9);
    expect(s.producers.twig).toBe(2);
  });

  it('just after the fruit falls, Hardy Seed fills the new sprout', () => {
    const s = createInitialState(0);
    s.runTotal = 1e9;
    prestige(s, 1000, 7);
    expect(s.producers.leaf).toBe(0);
    buyTrait(s, 'hardy');
    expect(s.producers).toMatchObject({ leaf: 5, twig: 2 });
  });

  it('Seed Memory gives its upgrades right away, once', () => {
    const s = createInitialState(0);
    s.seeds = 10;
    s.traits = ['hardy'];
    s.upgrades = ['sapflow'];
    expect(buyTrait(s, 'memory')).toBe(true);
    expect([...s.upgrades].sort()).toEqual(['chlorophyll', 'sapflow', 'sunseeker']);
  });
});
