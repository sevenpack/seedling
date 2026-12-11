// Animals collected from forest gifts. Each is a picture puzzle; finishing one gives a permanent
// bonus and the animal moves into your tree.
import type { Effect } from './era1';
import type { SpeciesId } from './species';

export type AnimalId =
  | 'ladybug' | 'robin' | 'butterfly' | 'hedgehog' | 'squirrel' | 'owl' | 'bat'
  | 'mouse' | 'bullfinch' | 'stagbeetle' | 'frog' | 'woodpecker' | 'ringdove' | 'hummingbird';

export interface AnimalDef {
  id: AnimalId;
  name: string;
  /** Puzzle grid. Later animals are cut into more (and smaller) pieces. */
  cols: number;
  rows: number;
  /** Size of the drawing's coordinate box; sets the picture's proportions. */
  art: [w: number, h: number];
  bonus: string;
  /** Where it lives once it moves in. */
  home: string;
  effects: Effect[];
  /** Puzzle background colour. */
  bg: string;
  /**
   * A species' own friend: its pieces only turn up in gifts opened while that species grows, and
   * it only lives in trees of that species (its bonus counts for every tree).
   */
  species?: SpeciesId;
}

export const ANIMALS: AnimalDef[] = [
  { id: 'ladybug', name: 'Ladybug', cols: 2, rows: 2, art: [200, 200], bonus: 'All sunlight +10%', home: 'Crawls over your leaves.', effects: [{ kind: 'globalMult', factor: 1.1 }], bg: '#e6f2d9' },
  { id: 'robin', name: 'Robin', cols: 3, rows: 3, art: [200, 200], bonus: 'Leaves ×1.5', home: 'Sings from a branch.', effects: [{ kind: 'producerMult', target: 'leaf', factor: 1.5 }], bg: '#dfeef7' },
  { id: 'butterfly', name: 'Butterfly', cols: 4, rows: 3, art: [300, 200], bonus: 'Blossoms ×2', home: 'Flutters around the crown by day.', effects: [{ kind: 'producerMult', target: 'blossom', factor: 2 }], bg: '#f7e9f0' },
  { id: 'hedgehog', name: 'Hedgehog', cols: 5, rows: 3, art: [300, 200], bonus: 'Roots draw and cope with +25% water', home: 'Snuffles through the meadow.', effects: [{ kind: 'waterMult', factor: 1.25 }], bg: '#efe6d6' },
  { id: 'squirrel', name: 'Squirrel', cols: 5, rows: 4, art: [300, 200], bonus: 'Seeds from fruit +20%', home: 'Scurries up and down the trunk.', effects: [{ kind: 'seedMult', factor: 1.2 }], bg: '#f6e6d4' },
  { id: 'owl', name: 'Owl', cols: 5, rows: 5, art: [300, 300], bonus: 'Night production +5%', home: 'Dozes in the crown, wakes at night.', effects: [{ kind: 'nightBonus', value: 0.05 }], bg: '#e3e0ef' },
  { id: 'bat', name: 'Bat', cols: 6, rows: 5, art: [300, 300], bonus: 'Night production +5%, all sunlight +10%', home: 'Swoops around the tree at night.', effects: [{ kind: 'nightBonus', value: 0.05 }, { kind: 'globalMult', factor: 1.1 }], bg: '#dcdbe8' },
  { id: 'mouse', name: 'Mouse', species: 'apple', cols: 3, rows: 3, art: [200, 200], bonus: 'Seeds from fruit +10%', home: 'Nibbles fallen apples under the tree.', effects: [{ kind: 'seedMult', factor: 1.1 }], bg: '#f3eadb' },
  { id: 'bullfinch', name: 'Bullfinch', species: 'cherry', cols: 4, rows: 3, art: [300, 200], bonus: 'Blossoms ×1.5', home: 'Pecks at cherry buds on the branches.', effects: [{ kind: 'producerMult', target: 'blossom', factor: 1.5 }], bg: '#f8e4ec' },
  { id: 'stagbeetle', name: 'Stag Beetle', species: 'oak', cols: 4, rows: 4, art: [200, 200], bonus: 'Branches and Boughs ×2', home: 'Clambers along the thick oak limbs.', effects: [{ kind: 'producerMult', target: 'branch', factor: 2 }, { kind: 'producerMult', target: 'bough', factor: 2 }], bg: '#e8e2d2' },
  { id: 'frog', name: 'Frog', species: 'willow', cols: 4, rows: 4, art: [200, 200], bonus: 'Roots draw and cope with +25% water, all sunlight +10%', home: 'Hops about in the wet grass.', effects: [{ kind: 'waterMult', factor: 1.25 }, { kind: 'globalMult', factor: 1.1 }], bg: '#dcefe3' },
  { id: 'woodpecker', name: 'Woodpecker', species: 'pine', cols: 5, rows: 4, art: [300, 200], bonus: 'Winter production ×1.5', home: 'Drums on the pine trunk.', effects: [{ kind: 'seasonMult', season: 'winter', factor: 1.5 }], bg: '#e4ebe0' },
  { id: 'ringdove', name: 'Ring Dove', species: 'olive', cols: 5, rows: 4, art: [300, 200], bonus: 'Summer production ×1.5', home: 'Coos softly from a sturdy olive bough.', effects: [{ kind: 'seasonMult', season: 'summer', factor: 1.5 }], bg: '#eef0e6' },
  { id: 'hummingbird', name: 'Hummingbird', species: 'mimosa', cols: 4, rows: 4, art: [200, 200], bonus: 'Blossoms ×1.5, taps +5% of your sunlight per second', home: 'Hovers at the pink powder puffs by day.', effects: [{ kind: 'producerMult', target: 'blossom', factor: 1.5 }, { kind: 'tapPct', value: 0.05 }], bg: '#fbe8f0' },
];

export const ANIMAL_BY_ID: Record<AnimalId, AnimalDef> = Object.fromEntries(ANIMALS.map((a) => [a.id, a])) as Record<AnimalId, AnimalDef>;

export const pieceCount = (a: AnimalDef) => a.cols * a.rows;

/** Bigger puzzles come in bigger gifts: about 5 gifts per animal. */
export const piecesPerGift = (a: AnimalDef) => Math.max(1, Math.round(pieceCount(a) / 5));

/** A species' friend comes in this many gifts (about a day) while its species grows. */
export const FRIEND_GIFTS = 3;
export const friendPiecesPerGift = (a: AnimalDef) => Math.ceil(pieceCount(a) / FRIEND_GIFTS);

/** A forest gift arrives every 8 hours. */
export const GIFT_INTERVAL_MS = 8 * 3600 * 1000;
/** Up to 3 gifts wait for you, so checking in once a day loses nothing. */
export const MAX_GIFTS = 3;
/** The very first gift comes early, to introduce the collection. */
export const FIRST_GIFT_MS = 10 * 60 * 1000;
/** Each gift also holds this many seconds of daytime sunlight. */
export const GIFT_SUNLIGHT_SECONDS = 1800;
