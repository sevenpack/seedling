import { SEED_BASE, TRAITS, TRAIT_BY_ID, UPGRADES, UPGRADE_BY_ID, type TraitDef, type UpgradeDef } from './content/era1';
import type { SpeciesId } from './content/species';
import { activeEffects } from './economy';
import { applyTraitLook, effectiveLook, LOOK_UPGRADES } from './look';
import { speciesFromTrait } from './species';
import { emptyProducers, GROVE_SLOTS, newTreeSeed, type GameState } from './state';

export function seedMultiplier(state: GameState): number {
  let m = 1;
  for (const e of activeEffects(state)) if (e.kind === 'seedMult') m *= e.factor;
  return m;
}

/** Seeds the current growth would yield if the fruit fell now. */
export function seedsForRun(state: GameState): number {
  return Math.floor(Math.cbrt(state.runTotal / SEED_BASE) * seedMultiplier(state) + 1e-9);
}

/** Run total needed for one more seed than `seedsForRun`. */
export function nextSeedAt(state: GameState): number {
  const n = seedsForRun(state) + 1;
  return (n / seedMultiplier(state)) ** 3 * SEED_BASE;
}

export function canPrestige(state: GameState): boolean {
  return seedsForRun(state) >= 1;
}

export function genomeUnlocked(state: GameState): boolean {
  return state.seedsLifetime > 0 || canPrestige(state);
}

/** "Let the fruit fall": convert this growth into seeds and start a fresh sprout. */
export function prestige(state: GameState, now = Date.now(), treeSeed = newTreeSeed()): number {
  const gained = seedsForRun(state);
  if (gained < 1) return 0;

  const runSeconds = (now - state.runStart) / 1000;
  state.bestRunSeconds = state.bestRunSeconds === null ? runSeconds : Math.min(state.bestRunSeconds, runSeconds);

  // The old tree stays standing in the meadow behind the new sprout.
  const slot = groveSlotFor(state);
  state.grove = [...state.grove.filter((t) => t.slot !== slot), { slot, seed: state.treeSeed, producers: { ...state.producers }, look: effectiveLook(state), upgrades: state.upgrades.filter((u) => LOOK_UPGRADES.includes(u)), species: state.species }];

  state.seeds += gained;
  state.seedsLifetime += gained;
  state.prestiges++;

  const kept = new Set<string>();
  const producers = emptyProducers();
  for (const e of activeEffects({ ...state, upgrades: [] })) {
    if (e.kind === 'keepUpgrades') e.ids.forEach((id) => kept.add(id));
    if (e.kind === 'startWith') producers[e.target] = Math.max(producers[e.target], e.count);
  }
  state.upgrades = state.upgrades.filter((id) => kept.has(id));
  state.producers = producers;
  state.sunlight = 0;
  state.runTotal = 0;
  state.runStart = now;
  state.treeSeed = treeSeed;
  state.rotProgress = 0;
  // Next: spend seeds and choose the species, then plant (see plant()).
  state.planting = true;
  return gained;
}

/** Where in the background grove the current tree goes when its fruit falls. */
export function groveSlotFor(state: GameState): number {
  return state.prestiges % GROVE_SLOTS;
}

/**
 * Traits that shape how a new tree starts also apply to the current tree right away, so growing
 * one just after the fruit falls doesn't mean waiting a whole growth for it.
 */
function applyStartEffects(state: GameState, effects: TraitDef['effects']): void {
  for (const e of effects) {
    if (e.kind === 'startWith') state.producers[e.target] = Math.max(state.producers[e.target], e.count);
    if (e.kind === 'keepUpgrades') for (const u of e.ids) if (!state.upgrades.includes(u)) state.upgrades.push(u);
  }
}

/** Species the tree carries a grown genome from (an inherited signature upgrade). */
/** Signature upgrades (of any species) not found yet. */
export function signaturesLeft(state: GameState): UpgradeDef[] {
  return UPGRADES.filter((u) => u.species && !state.discovered.includes(u.id));
}

export function inheritedSpecies(state: GameState): SpeciesId[] {
  const out = new Set<SpeciesId>();
  for (const id of state.traits) {
    const from = TRAIT_BY_ID[id]?.inherits;
    const sp = from ? UPGRADE_BY_ID[from]?.species : undefined;
    if (sp) out.add(sp);
  }
  return [...out];
}

export function traitAvailable(state: GameState, t: TraitDef): boolean {
  if (t.inherits && !state.discovered.includes(t.inherits)) return false;
  if (t.geneSpecies && inheritedSpecies(state).length < t.geneSpecies) return false;
  if (t.allSignatures && signaturesLeft(state).length > 0) return false;
  return !state.traits.includes(t.id) && t.requires.every((r) => state.traits.includes(r));
}

/** Traits to show: owned, buyable, or one step away (so players can plan). */
export function visibleTraits(state: GameState): TraitDef[] {
  return TRAITS.filter((t) => {
    if (state.traits.includes(t.id)) return true;
    // Inherited genomes show up once their signature upgrade has been bought.
    if (t.inherits) return state.discovered.includes(t.inherits);
    return t.requires.every((r) => state.traits.includes(r) || TRAIT_BY_ID[r].requires.length === 0);
  });
}

export function buyTrait(state: GameState, id: string): boolean {
  const t = TRAIT_BY_ID[id];
  if (!t || !traitAvailable(state, t) || state.seeds < t.cost) return false;
  state.seeds -= t.cost;
  state.traits.push(id);
  // A species genome offers the species instead (switching is the player's choice).
  if (!speciesFromTrait(id)) applyTraitLook(state.look, id);
  applyStartEffects(state, t.effects);
  if (t.effects.some((e) => e.kind === 'nextEra')) state.era = Math.max(state.era, 2);
  return true;
}
