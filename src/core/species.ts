// Which species the tree grows as, and switching it.
import { SPECIES, SPECIES_BY_ID, type SpeciesDef, type SpeciesId } from './content/species';
import type { GameState } from './state';

export function speciesUnlocked(state: GameState, id: SpeciesId): boolean {
  const d = SPECIES_BY_ID[id];
  return !!d && (!d.unlock || state.traits.includes(d.unlock));
}

export function unlockedSpecies(state: GameState): SpeciesDef[] {
  return SPECIES.filter((s) => speciesUnlocked(state, s.id));
}

/** The species a genome unlocks, if it unlocks one. */
export function speciesFromTrait(traitId: string): SpeciesDef | undefined {
  return SPECIES.find((s) => s.unlock === traitId);
}

/**
 * Make the tree another species. Players only do this through plant(), right after the fruit falls;
 * the simulator and tests use it directly. Signature upgrades of the old species that are kept
 * (none are, so far) would rest until it grows again.
 */
export function setSpecies(state: GameState, id: SpeciesId): boolean {
  if (state.species === id || !speciesUnlocked(state, id)) return false;
  state.species = id;
  return true;
}

/** Plant the new seed as this species: the next tree grows from it. */
export function plant(state: GameState, id: SpeciesId): boolean {
  if (!state.planting || !speciesUnlocked(state, id)) return false;
  state.species = id;
  state.planting = false;
  return true;
}
