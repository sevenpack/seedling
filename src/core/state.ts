import { PRODUCERS, type ProducerId } from './content/era1';
import { FIRST_GIFT_MS, type AnimalId } from './content/animals';
import type { EventId } from './content/events';
import { DEFAULT_LOOK, type LookPrefs } from './look';
import type { SpeciesId } from './content/species';

export type BuyMode = 1 | 10 | 'max';

export interface Settings {
  haptics: boolean;
  /** How long a purchase vibrates (ms); bigger moments vibrate longer. */
  vibration: number;
  sound: boolean;
  buyMode: BuyMode;
  /** Developer option: highlight the purchase that pays back fastest. */
  bestValue: boolean;
  /** Developer option: buy the best-value item whenever it is affordable. */
  autoBuy: boolean;
  /** Developer option: the gift basket refills itself. */
  infiniteGifts: boolean;
}

export interface ActiveEvent {
  id: EventId;
  remaining: number;
  /** Rain only: drainage was dug, so roots can't rot during this rain. */
  drained: boolean;
}

/** An earlier tree, left standing in the meadow when its fruit fell. */
export interface PastTree {
  /** Place in the background grove. */
  slot: number;
  seed: number;
  producers: Record<ProducerId, number>;
  /** The look it had when it was left behind (it keeps it; only the seasons change it). */
  look: LookPrefs;
  /** The upgrades that shaped its look then. */
  upgrades: string[];
  species: SpeciesId;
}

/** How many past trees the meadow holds (a new one replaces the oldest in its place). */
export const GROVE_SLOTS = 8;

export interface GameState {
  version: number;
  sunlight: number;
  /** Sunlight earned in the current growth (resets on prestige). */
  runTotal: number;
  lifetimeTotal: number;
  producers: Record<ProducerId, number>;
  upgrades: string[];
  /** Spendable seeds. */
  seeds: number;
  /** All seeds ever earned — drives the permanent bonus. */
  seedsLifetime: number;
  traits: string[];
  prestiges: number;
  era: number;
  taps: number;
  /** Seed of the tree's look; re-rolled on every new growth. */
  treeSeed: number;
  gameStart: number;
  runStart: number;
  /** Wall-clock time the simulation was last advanced to (ms). */
  lastTick: number;
  playTime: number;
  bestRunSeconds: number | null;
  event: ActiveEvent | null;
  /** Seconds of open play until the next random event. */
  nextEventIn: number;
  /** Progress (0..1) toward the next root rotting while waterlogged. */
  rotProgress: number;
  rootsRotted: number;
  beesCaught: number;
  antsCaught: number;
  /** Seconds of open play the ant colony keeps buying the best-value growth for you. */
  helperLeft: number;
  /** Forest gifts waiting to be opened. */
  gifts: number;
  /** Wall-clock time (ms) the next gift arrives. */
  nextGiftAt: number;
  animals: Partial<Record<AnimalId, { found: number[]; placed: number[] }>>;
  settings: Settings;
  /** Chosen appearance (kept forever, like traits). */
  look: LookPrefs;
  /** Earlier trees standing in the background. */
  grove: PastTree[];
  /** Species of the growing tree. It is chosen only when a seed is planted, after the fruit falls. */
  species: SpeciesId;
  /** Signature upgrades ever bought: each can then be inherited as a genome. */
  discovered: string[];
  /** The fruit has fallen and the new seed waits to be planted (its species still to choose). */
  planting: boolean;
}

export const SAVE_VERSION = 5;

export function emptyProducers(): Record<ProducerId, number> {
  return Object.fromEntries(PRODUCERS.map((p) => [p.id, 0])) as Record<ProducerId, number>;
}

export function newTreeSeed(): number {
  return (Math.random() * 0xffffffff) >>> 0;
}

export function createInitialState(now = Date.now()): GameState {
  return {
    version: SAVE_VERSION,
    sunlight: 0,
    runTotal: 0,
    lifetimeTotal: 0,
    producers: emptyProducers(),
    upgrades: [],
    seeds: 0,
    seedsLifetime: 0,
    traits: [],
    prestiges: 0,
    era: 1,
    taps: 0,
    treeSeed: newTreeSeed(),
    gameStart: now,
    runStart: now,
    lastTick: now,
    playTime: 0,
    bestRunSeconds: null,
    event: null,
    nextEventIn: 150,
    rotProgress: 0,
    rootsRotted: 0,
    beesCaught: 0,
    antsCaught: 0,
    helperLeft: 0,
    gifts: 0,
    nextGiftAt: now + FIRST_GIFT_MS,
    animals: {},
    settings: { haptics: true, vibration: 120, sound: true, buyMode: 1, bestValue: false, autoBuy: false, infiniteGifts: false },
    look: { ...DEFAULT_LOOK },
    grove: [],
    species: 'apple',
    discovered: [],
    planting: false,
  };
}
