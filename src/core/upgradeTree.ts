// The upgrade tree: every upgrade is a node on a branch. Height follows cost, so the tree grows
// upward as the player gets further; the sun & seasons line is the trunk in the middle.
import { UPGRADES, UPGRADE_BY_ID, geneId, type BranchId, type Requirement, type UpgradeDef } from './content/era1';
import { PRODUCER_BY_ID } from './content/era1';
import { friendFound, friendNeeded, upgradeAvailable, upgradeOwned } from './economy';
import { ANIMAL_BY_ID, pieceCount } from './content/animals';
import { formatNumber } from './format';
import type { GameState } from './state';
import { SPECIES_BY_ID, withArticle, type SpeciesId } from './content/species';

/** Left to right. The trunk (sun & seasons) is in the middle. */
export const BRANCH_ORDER: BranchId[] = ['water', 'night', 'leaf', 'sun', 'wood', 'blossom', 'species'];
export const TRUNK: BranchId = 'sun';

export const BRANCHES: Record<BranchId, { name: string; color: string }> = {
  water: { name: 'Water', color: '#4f9bd1' },
  night: { name: 'Night', color: '#6f62b5' },
  leaf: { name: 'Leaves', color: '#5aa64a' },
  sun: { name: 'Sun', color: '#d99a1e' },
  wood: { name: 'Wood', color: '#8a5a3a' },
  blossom: { name: 'Bloom', color: '#de6f9f' },
  species: { name: 'Species', color: '#b9822a' },
};

export interface TreeNode {
  u: UpgradeDef;
  col: number;
  /** Higher rows are further up (more expensive). */
  row: number;
}

/** Nodes of the tree for a species (only its own signature upgrades are shown). */
export function layoutTree(species: SpeciesId): TreeNode[] {
  const rows = new Map<string, number>();
  const rowOf = (u: UpgradeDef): number => {
    const known = rows.get(u.id);
    if (known !== undefined) return known;
    const parent = u.parent ? UPGRADE_BY_ID[u.parent] : null;
    // Roughly one row per tenfold cost, always above the node below it.
    const r = Math.max(Math.round(Math.log10(u.cost)), parent ? rowOf(parent) + 1 : 0);
    rows.set(u.id, r);
    return r;
  };
  return UPGRADES.filter((u) => !u.species || u.species === species).map((u) => ({ u, col: BRANCH_ORDER.indexOf(u.branch), row: rowOf(u) }));
}

export type NodeStatus = 'owned' | 'inherited' | 'available' | 'locked' | 'hidden';

/**
 * owned/inherited: done. available: only the cost stands in the way. locked: the node below is
 * done but something else is missing. hidden: the node below isn't done yet (shown as "?").
 */
export function nodeStatus(state: GameState, u: UpgradeDef): NodeStatus {
  if (state.traits.includes(geneId(u.id))) return 'inherited';
  if (state.upgrades.includes(u.id)) return 'owned';
  if (u.parent && !upgradeOwned(state, u.parent)) return 'hidden';
  return upgradeAvailable(state, u) ? 'available' : 'locked';
}

/** What a requirement asks for, with how far along the player is. */
export function requirementText(state: GameState, r: Requirement): string {
  switch (r.kind) {
    case 'owned':
      return `${r.count} ${PRODUCER_BY_ID[r.target].name}${r.count === 1 ? '' : 's'} (you have ${state.producers[r.target]})`;
    case 'runTotal':
      return `☀ ${formatNumber(r.amount)} gathered this growth (now ${formatNumber(state.runTotal)})`;
    case 'upgrade':
      return UPGRADE_BY_ID[r.id]?.name ?? r.id;
    case 'seeds':
      return `🌰 ${r.count} seeds earned over all growths (you have ${state.seedsLifetime}): let the fruit fall to get there`;
    case 'signatures':
      return `✦ ${r.count} signature upgrade${r.count === 1 ? '' : 's'} found, over all species (you have ${state.discovered.length}): each species has three`;
    case 'friend': {
      const sp = SPECIES_BY_ID[state.species];
      const found = friendFound(state);
      const who = found > 0 ? `the ${ANIMAL_BY_ID[sp.friend].name}` : `the ${sp.name.toLowerCase()}'s forest friend`;
      const what = r.share >= 1 ? `all of ${who}` : `${friendNeeded(state, r.share)} pieces of ${who}`;
      return `🎁 ${what} (found ${found}/${pieceCount(ANIMAL_BY_ID[sp.friend])}): a third comes with each gift while ${withArticle(sp.name)} grows`;
    }
  }
}
