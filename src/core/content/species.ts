// Tree species. The first tree is an apple; genomes unlock the others. A species has its own look,
// a gentle strength and weakness, three signature upgrades (in era1.ts) and its own forest friend,
// whose puzzle pieces only turn up in gifts opened while that species grows.
import type { AnimalId } from './animals';
import type { Effect } from './era1';

export type SpeciesId = 'apple' | 'cherry' | 'oak' | 'willow' | 'pine' | 'olive' | 'mimosa';

export type LeafShape = 'round' | 'broad' | 'needle' | 'narrow' | 'lobed' | 'lance' | 'feather';
export type FruitShape = 'apple' | 'cherry' | 'acorn' | 'fluff' | 'cone' | 'olive' | 'pod';

export interface SpeciesDef {
  id: SpeciesId;
  name: string;
  icon: string;
  /** Genome that unlocks it (none for the apple you start with). */
  unlock: string | null;
  /** Its strength and weakness, in words. */
  description: string;
  /** Apply while a tree of this species grows. */
  effects: Effect[];
  friend: AnimalId;
  // How it looks.
  leaf: LeafShape;
  leafHsl: [number, number, number];
  bark: string;
  barkTip: string;
  blossom: string;
  fruit: string;
  fruitShape: FruitShape;
  spread: number;
  droop: number;
  /** Keeps its leaves through winter. */
  evergreen: boolean;
  /** Blossom size compared with an apple's (olive flowers are tiny). */
  blossomScale?: number;
  /** Blossoms are fluffy powder puffs instead of five petals. */
  puffs?: boolean;
  /** Folds up its leaves at night. */
  folds?: boolean;
}

const allWater = (factor: number): Effect[] =>
  (['leaf', 'twig', 'branch', 'bough', 'blossom'] as const).map((target) => ({ kind: 'waterNeedMult', target, factor }));

export const SPECIES: SpeciesDef[] = [
  {
    id: 'apple', name: 'Apple', icon: '🍎', unlock: null, friend: 'mouse',
    description: 'The all-rounder: no strengths, no weaknesses.',
    effects: [],
    leaf: 'round', leafHsl: [100, 42, 46], bark: '#74513a', barkTip: '#8a6247', blossom: '#fbf3ea', fruit: '#d9452b', fruitShape: 'apple', spread: 0.42, droop: 0, evergreen: false,
  },
  {
    id: 'cherry', name: 'Cherry', icon: '🌸', unlock: 'cherry', friend: 'bullfinch',
    description: 'Blooms early: Blossoms ×1.25 and spring ×1.3, but winter ×0.7.',
    effects: [{ kind: 'producerMult', target: 'blossom', factor: 1.25 }, { kind: 'seasonMult', season: 'spring', factor: 1.3 }, { kind: 'seasonMult', season: 'winter', factor: 0.7 }],
    leaf: 'round', leafHsl: [108, 40, 40], bark: '#6b3a33', barkTip: '#85503f', blossom: '#f6a5c6', fruit: '#a3192e', fruitShape: 'cherry', spread: 0.5, droop: 0, evergreen: false,
  },
  {
    id: 'oak', name: 'Oak', icon: '🌳', unlock: 'spreading', friend: 'stagbeetle',
    description: 'Slow to start, mighty later: Branches and Boughs ×2.5, Leaves ×0.6.',
    effects: [{ kind: 'producerMult', target: 'branch', factor: 2.5 }, { kind: 'producerMult', target: 'bough', factor: 2.5 }, { kind: 'producerMult', target: 'leaf', factor: 0.6 }],
    leaf: 'lobed', leafHsl: [92, 38, 36], bark: '#5e5244', barkTip: '#76695a', blossom: '#d6d48c', fruit: '#8a5a2b', fruitShape: 'acorn', spread: 0.62, droop: 0, evergreen: false,
  },
  {
    id: 'willow', name: 'Willow', icon: '🌿', unlock: 'weeping', friend: 'frog',
    description: 'Loves water: Leaves ×2, Twigs ×2, but everything needs 40% more water.',
    effects: [{ kind: 'producerMult', target: 'leaf', factor: 2 }, { kind: 'producerMult', target: 'twig', factor: 2 }, ...allWater(1.4)],
    leaf: 'narrow', leafHsl: [78, 42, 50], bark: '#6e6a50', barkTip: '#878261', blossom: '#efe27a', fruit: '#f4f1e4', fruitShape: 'fluff', spread: 0.5, droop: 0.85, evergreen: false,
  },
  {
    id: 'pine', name: 'Pine', icon: '🌲', unlock: 'needles', friend: 'woodpecker',
    description: 'Hardy and frugal: winter ×2, Leaves need half the water, but Blossoms ×0.6.',
    effects: [{ kind: 'seasonMult', season: 'winter', factor: 2 }, { kind: 'waterNeedMult', target: 'leaf', factor: 0.5 }, { kind: 'producerMult', target: 'blossom', factor: 0.6 }],
    leaf: 'needle', leafHsl: [140, 38, 30], bark: '#7a4a34', barkTip: '#93603f', blossom: '#e0bf6e', fruit: '#7a5233', fruitShape: 'cone', spread: 0.3, droop: 0, evergreen: true,
  },
  {
    id: 'olive', name: 'Olive', icon: '🫒', unlock: 'olivebranch', friend: 'ringdove',
    description: 'Loves sun and drought: summer ×1.4, everything needs 30% less water, but Twigs ×0.6.',
    effects: [{ kind: 'seasonMult', season: 'summer', factor: 1.4 }, ...allWater(0.7), { kind: 'producerMult', target: 'twig', factor: 0.6 }],
    leaf: 'lance', leafHsl: [96, 16, 46], bark: '#7d7466', barkTip: '#948a7a', blossom: '#f4f0d8', fruit: '#3f3046', fruitShape: 'olive', spread: 0.56, droop: 0, evergreen: true, blossomScale: 0.6,
  },
  {
    id: 'mimosa', name: 'Mimosa', icon: '🌺', unlock: 'sensitive', friend: 'hummingbird',
    description: 'Folds up at night: Leaves ×2.5, but night production −15% (nothing grows at night without night bonuses).',
    effects: [{ kind: 'producerMult', target: 'leaf', factor: 2.5 }, { kind: 'nightBonus', value: -0.15 }],
    leaf: 'feather', leafHsl: [104, 40, 42], bark: '#6d5a48', barkTip: '#86705a', blossom: '#f28cb8', fruit: '#a88a55', fruitShape: 'pod', spread: 0.6, droop: 0, evergreen: false, puffs: true, folds: true,
  },
];

export const SPECIES_BY_ID: Record<SpeciesId, SpeciesDef> = Object.fromEntries(SPECIES.map((s) => [s.id, s])) as Record<SpeciesId, SpeciesDef>;

export function isSpecies(v: unknown): v is SpeciesId {
  return typeof v === 'string' && v in SPECIES_BY_ID;
}

/** "an Oak", "a Cherry". */
export function withArticle(name: string): string {
  return `${/^[AEIOU]/.test(name) ? 'an' : 'a'} ${name}`;
}
