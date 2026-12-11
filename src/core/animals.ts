import { ANIMALS, ANIMAL_BY_ID, GIFT_INTERVAL_MS, GIFT_SUNLIGHT_SECONDS, MAX_GIFTS, friendPiecesPerGift, pieceCount, piecesPerGift, type AnimalDef, type AnimalId } from './content/animals';
import { SPECIES_BY_ID } from './content/species';
import type { SpeciesId } from './content/species';
import { daylightRate, earn } from './economy';
import type { Rng } from './events';
import type { GameState } from './state';

export interface AnimalProgress {
  /** Pieces received from gifts. */
  found: number[];
  /** Pieces put into place on the puzzle. */
  placed: number[];
}

export function progressOf(state: GameState, id: AnimalId): AnimalProgress {
  return state.animals[id] ?? { found: [], placed: [] };
}

export function animalComplete(state: GameState, id: AnimalId): boolean {
  return progressOf(state, id).placed.length >= pieceCount(ANIMAL_BY_ID[id]);
}

export function completedAnimals(state: GameState): AnimalId[] {
  return ANIMALS.filter((a) => animalComplete(state, a.id)).map((a) => a.id);
}

/** Pieces found but not yet placed, over all animals. */
export function unplacedPieces(state: GameState): number {
  let n = 0;
  for (const a of ANIMALS) {
    const p = progressOf(state, a.id);
    n += p.found.length - p.placed.length;
  }
  return n;
}

/** Move the gift clock forward to `now`. Returns how many new gifts arrived. */
export function updateGifts(state: GameState, now: number): number {
  let arrived = 0;
  // Guard against the device clock jumping backwards.
  if (state.nextGiftAt > now + GIFT_INTERVAL_MS) state.nextGiftAt = now + GIFT_INTERVAL_MS;
  while (state.gifts < MAX_GIFTS && now >= state.nextGiftAt) {
    state.gifts++;
    arrived++;
    state.nextGiftAt += GIFT_INTERVAL_MS;
  }
  // While the gift basket is full the clock waits, so nothing is wasted by not opening.
  if (state.gifts >= MAX_GIFTS) state.nextGiftAt = Math.max(state.nextGiftAt, now + GIFT_INTERVAL_MS);
  return arrived;
}

/** The first meadow animal (in collection order) that still has pieces to find is this many times as likely. */
export const LOWEST_ANIMAL_WEIGHT = 4;

/** The meadow animals come with every gift; each species' friend only while that species grows. */
const MEADOW = ANIMALS.filter((a) => !a.species);

/** A species' friend only shows up while that species grows; the others at any time. */
export function canFind(state: GameState, a: AnimalDef): boolean {
  return !a.species || a.species === state.species;
}

function openAnimals(state: GameState, from: AnimalDef[] = ANIMALS): AnimalDef[] {
  return from.filter((x) => progressOf(state, x.id).found.length < pieceCount(x));
}

/**
 * Species whose friends still miss pieces, when none of the missing pieces can turn up for the
 * growing tree. Gifts then wait (unopened) until one of those species grows.
 */
export function giftBlockedBy(state: GameState): SpeciesId[] {
  const open = openAnimals(state);
  if (open.length === 0 || open.some((a) => canFind(state, a))) return [];
  return [...new Set(open.map((a) => a.species!))];
}

function missingPieces(state: GameState, a: AnimalDef): number[] {
  const found = progressOf(state, a.id).found;
  const missing: number[] = [];
  for (let i = 0; i < pieceCount(a); i++) if (!found.includes(i)) missing.push(i);
  return missing;
}

/**
 * Choose a missing meadow piece at random. Each meadow animal with pieces still to find is equally
 * likely, except the first one in order, which is more likely (so the smallest finish first).
 */
export function pickPiece(state: GameState, rng: Rng): { animal: AnimalId; index: number } | null {
  const open = openAnimals(state, MEADOW);
  if (open.length === 0) return null;
  const weights = open.map((_, i) => (i === 0 ? LOWEST_ANIMAL_WEIGHT : 1));
  let r = rng() * weights.reduce((a, b) => a + b, 0);
  let k = 0;
  while (k < open.length - 1 && r >= weights[k]) r -= weights[k++];
  const a = open[k];
  const missing = missingPieces(state, a);
  return { animal: a.id, index: missing[Math.floor(rng() * missing.length)] };
}

export interface GiftContents {
  pieces: { animal: AnimalId; index: number }[];
  sunlight: number;
}

/**
 * How many meadow pieces the next gift holds. Gifts grow with the meadow collection: the size is that
 * of the animal you would be on if pieces came in order, so the meadow takes about 35 gifts.
 */
export function nextGiftSize(state: GameState): number {
  let found = 0;
  let missing = 0;
  for (const a of MEADOW) {
    found += progressOf(state, a.id).found.length;
    missing += pieceCount(a) - progressOf(state, a.id).found.length;
  }
  if (missing === 0) return 0;
  let total = 0;
  for (const a of MEADOW) {
    total += pieceCount(a);
    if (found < total) return piecesPerGift(a);
  }
  return piecesPerGift(MEADOW[MEADOW.length - 1]);
}

/** The growing species' friend: a third of it comes with each gift, so it takes about a day. */
export function friendGiftSize(state: GameState): number {
  const a = ANIMAL_BY_ID[SPECIES_BY_ID[state.species].friend];
  return Math.min(missingPieces(state, a).length, friendPiecesPerGift(a));
}

export function openGift(state: GameState, rng: Rng): GiftContents | null {
  if (state.gifts <= 0 || giftBlockedBy(state).length > 0) return null;
  state.gifts--;
  const pieces: GiftContents['pieces'] = [];
  const add = (animal: AnimalId, index: number) => {
    (state.animals[animal] ??= { found: [], placed: [] }).found.push(index);
    pieces.push({ animal, index });
  };
  for (let n = nextGiftSize(state); n > 0; n--) {
    const piece = pickPiece(state, rng);
    if (!piece) break;
    add(piece.animal, piece.index);
  }
  const friend = ANIMAL_BY_ID[SPECIES_BY_ID[state.species].friend];
  for (let n = friendGiftSize(state); n > 0; n--) {
    const missing = missingPieces(state, friend);
    add(friend.id, missing[Math.floor(rng() * missing.length)]);
  }
  // Once every animal is collected, gifts are bigger bundles of sunlight.
  const sunlight = Math.max(50, daylightRate(state) * GIFT_SUNLIGHT_SECONDS * (pieces.length ? 1 : 2));
  earn(state, sunlight);
  return { pieces, sunlight };
}

/** Put a found piece into its slot. Returns true if that finished the animal. */
export function placePiece(state: GameState, id: AnimalId, index: number): { ok: boolean; completed: boolean } {
  const p = state.animals[id];
  if (!p || !p.found.includes(index) || p.placed.includes(index)) return { ok: false, completed: false };
  p.placed.push(index);
  return { ok: true, completed: animalComplete(state, id) };
}
