import { describe, expect, it } from 'vitest';
import { UPGRADES, UPGRADE_BY_ID, geneId } from '../src/core/content/era1';
import { SPECIES } from '../src/core/content/species';
import { activeEffects, availableUpgrades, buyUpgrade, nightFactor, producerMultiplier, upgradeOwned } from '../src/core/economy';
import { buyTrait, inheritedSpecies, prestige, signaturesLeft, traitAvailable, visibleTraits } from '../src/core/prestige';
import { migrate } from '../src/core/save';
import { plant, setSpecies, speciesFromTrait, speciesUnlocked } from '../src/core/species';
import { createInitialState, SAVE_VERSION, type GameState } from '../src/core/state';
import { layoutTree, nodeStatus } from '../src/core/upgradeTree';

/** A tree far enough along to buy anything that costs only sunlight. */
function rich(): GameState {
  const s = createInitialState(0);
  Object.assign(s.producers, { leaf: 100, twig: 100, root: 100, branch: 100, bough: 100, blossom: 100 });
  s.sunlight = s.runTotal = s.lifetimeTotal = 1e15;
  return s;
}

describe('species', () => {
  it('every tree starts as an apple; the others need their trait', () => {
    const s = createInitialState(0);
    expect(s.species).toBe('apple');
    expect(setSpecies(s, 'oak')).toBe(false);
    s.seeds = 100;
    expect(buyTrait(s, 'spreading')).toBe(true);
    expect(speciesFromTrait('spreading')?.id).toBe('oak');
    expect(speciesUnlocked(s, 'oak')).toBe(true);
    expect(setSpecies(s, 'oak')).toBe(true);
    expect(setSpecies(s, 'oak')).toBe(false); // already one
  });

  it('every species but the apple is unlocked by a trait, and each has its own friend', () => {
    const friends = new Set(SPECIES.map((sp) => sp.friend));
    expect(friends.size).toBe(SPECIES.length);
    for (const sp of SPECIES.filter((x) => x.id !== 'apple')) expect(speciesFromTrait(sp.unlock!)).toBe(sp);
  });

  it("a species' passive changes production right away", () => {
    const s = rich();
    s.traits = ['spreading'];
    const before = producerMultiplier(s, 'bough');
    setSpecies(s, 'oak');
    expect(producerMultiplier(s, 'bough') / before).toBeCloseTo(2.5);
    // ...and goes again when the tree grows as an apple (the all-rounder) once more.
    setSpecies(s, 'apple');
    expect(producerMultiplier(s, 'bough')).toBeCloseTo(before);
  });

  it('the new tree keeps the species after the fruit falls, and the old one in the grove too', () => {
    const s = rich();
    s.traits = ['cherry'];
    setSpecies(s, 'cherry');
    prestige(s, 1000, 5);
    expect(s.species).toBe('cherry');
    expect(s.grove[0].species).toBe('cherry');
  });
});

describe('signature upgrades', () => {
  it('only the growing species offers its own, and each needs the one below it', () => {
    const s = rich();
    const sig = availableUpgrades(s).filter((u) => u.species);
    expect(sig.map((u) => u.id)).toEqual(['graft']);
    expect(buyUpgrade(s, 'bumpercrop')).toBe(false);
    expect(buyUpgrade(s, 'graft')).toBe(true);
    // The second needs a third of the species' friend, the third all of it.
    expect(buyUpgrade(s, 'bumpercrop')).toBe(false);
    s.animals.mouse = { found: [0, 4, 8], placed: [] };
    expect(buyUpgrade(s, 'bumpercrop')).toBe(true);
    expect(buyUpgrade(s, 'oldorchard')).toBe(false);
    s.animals.mouse.found = [...Array(9).keys()];
    expect(buyUpgrade(s, 'oldorchard')).toBe(true);
    expect(s.discovered).toEqual(['graft', 'bumpercrop', 'oldorchard']);
  });

  it("the friend gate counts the growing species' own friend", () => {
    const s = rich();
    s.traits = ['spreading'];
    s.animals.mouse = { found: [...Array(9).keys()], placed: [] };
    setSpecies(s, 'oak');
    expect(buyUpgrade(s, 'mightybough')).toBe(true);
    expect(buyUpgrade(s, 'acornmast')).toBe(false);
    s.animals.stagbeetle = { found: [0, 1, 2, 3, 4, 5], placed: [] }; // 6 of 16: a third, rounded up
    expect(buyUpgrade(s, 'acornmast')).toBe(true);
  });

  it("another species' signature upgrades rest until it grows again", () => {
    const s = rich();
    s.traits = ['spreading'];
    buyUpgrade(s, 'graft');
    const withGraft = producerMultiplier(s, 'twig');
    setSpecies(s, 'oak');
    expect(producerMultiplier(s, 'twig')).toBeCloseTo(withGraft / 3);
    expect(availableUpgrades(s).some((u) => u.species === 'apple')).toBe(false);
    setSpecies(s, 'apple');
    expect(producerMultiplier(s, 'twig')).toBeCloseTo(withGraft);
  });

  it('once bought, its genome can be grown and then counts for every tree, never twice', () => {
    const s = rich();
    s.traits = ['spreading'];
    const gene = geneId('graft');
    expect(visibleTraits(s).some((t) => t.id === gene)).toBe(false);
    const base = producerMultiplier(s, 'twig');
    buyUpgrade(s, 'graft');
    expect(visibleTraits(s).some((t) => t.id === gene)).toBe(true);
    s.seeds = 100;
    expect(buyTrait(s, gene)).toBe(true);
    // Upgrade and genome together still count once.
    expect(producerMultiplier(s, 'twig') / base).toBeCloseTo(3);
    // The genome works for an oak too...
    setSpecies(s, 'oak');
    expect(producerMultiplier(s, 'twig') / base).toBeCloseTo(3);
    // ...and after the fruit falls, the upgrade counts as owned: the next one can be bought.
    setSpecies(s, 'apple');
    s.runTotal = 1e15;
    prestige(s, 1000, 3);
    expect(upgradeOwned(s, 'graft')).toBe(true);
    expect(availableUpgrades(s).some((u) => u.id === 'graft')).toBe(false);
    s.sunlight = 1e15;
    s.animals.mouse = { found: [0, 1, 2], placed: [] };
    expect(buyUpgrade(s, 'bumpercrop')).toBe(true);
  });

  it("an undiscovered species upgrade's genome can't be grown", () => {
    const s = createInitialState(0);
    s.seeds = 100;
    expect(traitAvailable(s, { ...UPGRADES[0], id: geneId('graft'), inherits: 'graft', cost: 5, requires: [], effects: [] } as never)).toBe(false);
    expect(buyTrait(s, geneId('graft'))).toBe(false);
  });

  it('every species has three, growing in price', () => {
    for (const sp of SPECIES) {
      const own = UPGRADES.filter((u) => u.species === sp.id);
      expect(own).toHaveLength(3);
      expect(own[1].parent).toBe(own[0].id);
      expect(own[2].parent).toBe(own[1].id);
      expect(own[0].cost).toBeLessThan(own[1].cost);
      expect(own[1].cost).toBeLessThan(own[2].cost);
    }
  });
});

describe('the upgrade tree', () => {
  it('each node sits above the one it grows from, and no two share a spot', () => {
    for (const sp of SPECIES) {
      const nodes = layoutTree(sp.id);
      const byId = new Map(nodes.map((n) => [n.u.id, n]));
      const spots = new Set<string>();
      for (const n of nodes) {
        if (n.u.parent) expect(n.row).toBeGreaterThan(byId.get(n.u.parent)!.row);
        const key = `${n.col}:${n.row}`;
        expect(spots.has(key)).toBe(false);
        spots.add(key);
      }
      // Only this species' signature upgrades are shown.
      expect(nodes.filter((n) => n.u.species).every((n) => n.u.species === sp.id)).toBe(true);
    }
  });

  it('every parent exists and the chains reach down to a root', () => {
    for (const u of UPGRADES) {
      let cur = u;
      for (let i = 0; cur.parent && i < 50; i++) {
        const p = UPGRADE_BY_ID[cur.parent];
        expect(p, `${cur.id} → ${cur.parent}`).toBeDefined();
        expect(p.species === undefined || p.species === u.species).toBe(true);
        cur = p;
      }
      expect(cur.parent).toBeUndefined();
      // Each branch has one root, growing from the trunk.
      expect(UPGRADES.filter((x) => !x.parent && x.branch === cur.branch && x.species === cur.species)).toHaveLength(1);
    }
  });

  it('nodes show what is done, in reach, waiting, or still unknown', () => {
    const s = rich();
    s.upgrades = ['chlorophyll'];
    expect(nodeStatus(s, UPGRADE_BY_ID.chlorophyll)).toBe('owned');
    expect(nodeStatus(s, UPGRADE_BY_ID.broadleaf)).toBe('available');
    expect(nodeStatus(s, UPGRADE_BY_ID.waxy)).toBe('hidden');
    s.upgrades.push('broadleaf', 'waxy');
    expect(nodeStatus(s, UPGRADE_BY_ID.elderleaf)).toBe('locked'); // needs seeds from earlier growths
    s.traits = [geneId('graft')];
    s.discovered = ['graft'];
    expect(nodeStatus(s, UPGRADE_BY_ID.graft)).toBe('inherited');
  });
});

describe('saves from before species', () => {
  it('grow as apples and keep the old default look as the natural one', () => {
    const old = { ...createInitialState(0), version: 4, look: { leaves: 'round', leafColor: 'green', winter: 'bare', form: 'upright', blossom: 'white', fruitColor: 'red', fruit: 'season' }, grove: [{ slot: 0, seed: 5, producers: { leaf: 3 }, look: { leaves: 'round', leafColor: 'green', winter: 'bare', form: 'upright', blossom: 'pink', fruitColor: 'red', fruit: 'season' }, upgrades: [] }] } as Record<string, unknown>;
    delete old.species;
    delete old.discovered;
    const s = migrate(old, 0);
    expect(s.version).toBe(SAVE_VERSION);
    expect(s.species).toBe('apple');
    expect(s.discovered).toEqual([]);
    expect(s.look).toMatchObject({ leafColor: 'natural', winter: 'natural', form: 'natural', blossom: 'natural', fruitColor: 'natural' });
    expect(s.grove[0].species).toBe('apple');
    expect(s.grove[0].look.blossom).toBe('pink');
  });

  it('drops unknown species and discoveries', () => {
    const raw = { ...createInitialState(0), species: 'banana', discovered: ['graft', 'chlorophyll', 'nope'] };
    const s = migrate(raw, 0);
    expect(s.species).toBe('apple');
    expect(s.discovered).toEqual(['graft']);
  });
});

describe('activeEffects', () => {
  it('starts from the species passive', () => {
    const s = createInitialState(0);
    expect(activeEffects(s)).toEqual([]);
    s.traits = ['cherry'];
    setSpecies(s, 'cherry');
    expect(activeEffects(s)).toContainEqual({ kind: 'producerMult', target: 'blossom', factor: 1.25 });
  });
});

describe('the end of the era', () => {
  it('Scatter Seeds needs every signature upgrade and a genome inherited from every kind of tree', () => {
    const s = createInitialState(0);
    s.traits = ['evergreen', 'fruitful', 'taproot'];
    s.seeds = 1000;
    const tier1 = ['graft', 'hanami', 'mightybough', 'riverbank', 'resin', 'silverleaf', 'touchmenot'];
    const all = UPGRADES.filter((u) => u.species).map((u) => u.id);
    s.discovered = [...tier1];
    for (const id of tier1) expect(buyTrait(s, geneId(id))).toBe(true);
    // A genome from every tree is not enough: the signature upgrades of each must be found too.
    expect(inheritedSpecies(s)).toHaveLength(7);
    expect(buyTrait(s, 'scatter')).toBe(false);
    expect(signaturesLeft(s)).toHaveLength(14);
    s.discovered = all.filter((id) => id !== 'silktree');
    expect(buyTrait(s, 'scatter')).toBe(false);
    s.discovered = [...all];
    expect(signaturesLeft(s)).toEqual([]);
    expect(buyTrait(s, 'scatter')).toBe(true);
    expect(s.era).toBe(2);
  });

  it('all signatures without a genome from every tree is not enough either', () => {
    const s = createInitialState(0);
    s.traits = ['evergreen', 'fruitful', 'taproot', 'gene_graft', 'gene_hanami', 'gene_mightybough', 'gene_riverbank'];
    s.seeds = 1000;
    s.discovered = UPGRADES.filter((u) => u.species).map((u) => u.id);
    expect(buyTrait(s, 'scatter')).toBe(false);
  });
});

describe('planting a new seed', () => {
  it('the species is chosen only when the fruit has fallen', () => {
    const s = rich();
    s.traits = ['cherry'];
    expect(s.planting).toBe(false);
    expect(plant(s, 'cherry')).toBe(false); // a grown tree can't change
    prestige(s, 1000, 5);
    expect(s.planting).toBe(true);
    expect(plant(s, 'oak')).toBe(false); // not unlocked
    expect(s.planting).toBe(true);
    expect(plant(s, 'cherry')).toBe(true);
    expect(s.species).toBe('cherry');
    expect(s.planting).toBe(false);
    expect(plant(s, 'apple')).toBe(false);
  });

  it('seeds can be spent while planting, and a species unlocked then can be planted', () => {
    const s = rich();
    prestige(s, 1000, 5);
    expect(s.seeds).toBeGreaterThanOrEqual(3);
    expect(buyTrait(s, 'spreading')).toBe(true);
    expect(plant(s, 'oak')).toBe(true);
    expect(s.species).toBe('oak');
  });

  it('a waiting seed survives saving and loading', () => {
    const s = rich();
    prestige(s, 1000, 5);
    expect(migrate(JSON.parse(JSON.stringify(s)), 0).planting).toBe(true);
    const old = { ...createInitialState(0) } as Record<string, unknown>;
    delete old.planting;
    expect(migrate(old, 0).planting).toBe(false);
  });
});

describe('olive and mimosa', () => {
  it('are unlocked by Olive Branch and Sensitive Leaves', () => {
    const s = createInitialState(0);
    s.seeds = 100;
    expect(speciesUnlocked(s, 'olive')).toBe(false);
    expect(buyTrait(s, 'olivebranch')).toBe(false); // needs Deep Taproot
    expect(buyTrait(s, 'taproot')).toBe(true);
    expect(buyTrait(s, 'olivebranch')).toBe(true);
    expect(speciesUnlocked(s, 'olive')).toBe(true);
    expect(buyTrait(s, 'moonflower')).toBe(true);
    expect(buyTrait(s, 'sensitive')).toBe(true);
    expect(speciesUnlocked(s, 'mimosa')).toBe(true);
  });

  it('a mimosa grows nothing at night unless it has night bonuses', () => {
    const s = createInitialState(0);
    s.traits = ['sensitive'];
    expect(nightFactor(s)).toBeCloseTo(0.15);
    setSpecies(s, 'mimosa');
    expect(nightFactor(s)).toBe(0);
    s.traits.push('moonflower');
    expect(nightFactor(s)).toBeCloseTo(0.15);
  });

  it('the olive needs less water and loves summer', () => {
    const s = createInitialState(0);
    s.traits = ['olivebranch'];
    setSpecies(s, 'olive');
    const fx = activeEffects(s);
    expect(fx).toContainEqual({ kind: 'seasonMult', season: 'summer', factor: 1.4 });
    expect(fx).toContainEqual({ kind: 'waterNeedMult', target: 'blossom', factor: 0.7 });
  });
});
