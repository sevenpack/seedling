import { describe, expect, it } from 'vitest';
import { animalComplete, completedAnimals, friendGiftSize, giftBlockedBy, nextGiftSize, openGift, pickPiece, placePiece, unplacedPieces, updateGifts } from '../src/core/animals';
import { ANIMALS, ANIMAL_BY_ID, FIRST_GIFT_MS, FRIEND_GIFTS, GIFT_INTERVAL_MS, MAX_GIFTS, friendPiecesPerGift, pieceCount, piecesPerGift, type AnimalId } from '../src/core/content/animals';
import { SPECIES } from '../src/core/content/species';

const MEADOW = ANIMALS.filter((a) => !a.species);
import { activeEffects, dayRate, daylightRate, nightFactor } from '../src/core/economy';
import { createInitialState } from '../src/core/state';

const fixed = (v: number) => () => v;

describe('forest gifts', () => {
  it('first gift arrives early, then one every 8 hours', () => {
    const s = createInitialState(0);
    expect(updateGifts(s, FIRST_GIFT_MS - 1)).toBe(0);
    expect(updateGifts(s, FIRST_GIFT_MS)).toBe(1);
    expect(updateGifts(s, FIRST_GIFT_MS + GIFT_INTERVAL_MS - 1)).toBe(0);
    expect(updateGifts(s, FIRST_GIFT_MS + GIFT_INTERVAL_MS)).toBe(1);
    expect(s.gifts).toBe(2);
  });

  it('holds at most 3 and the clock waits while the basket is full', () => {
    const s = createInitialState(0);
    const later = FIRST_GIFT_MS + 10 * GIFT_INTERVAL_MS;
    updateGifts(s, later);
    expect(s.gifts).toBe(MAX_GIFTS);
    expect(s.nextGiftAt).toBe(later + GIFT_INTERVAL_MS);
    openGift(s, fixed(0));
    expect(updateGifts(s, later + GIFT_INTERVAL_MS)).toBe(1);
  });

  it('survives the clock jumping backwards', () => {
    const s = createInitialState(1e12);
    updateGifts(s, 1e9);
    expect(s.nextGiftAt).toBeLessThanOrEqual(1e9 + GIFT_INTERVAL_MS);
  });

  it("opening gives a meadow piece, a third of the growing species' friend and sunlight", () => {
    const s = createInitialState(0);
    s.producers.leaf = 10;
    s.gifts = 1;
    const g = openGift(s, fixed(0))!;
    const mouse = friendPiecesPerGift(ANIMAL_BY_ID.mouse);
    expect(mouse).toBe(3);
    expect(g.pieces).toEqual([{ animal: 'ladybug', index: 0 }, ...[0, 1, 2].map((index) => ({ animal: 'mouse', index }))]);
    expect(g.sunlight).toBeCloseTo(Math.max(50, daylightRate(s) * 1800));
    expect(s.sunlight).toBeCloseTo(g.sunlight);
    expect(s.gifts).toBe(0);
    expect(openGift(s, fixed(0))).toBeNull();
  });

  it('never repeats a piece, and every piece of every animal can be found', () => {
    const s = createInitialState(0);
    const total = ANIMALS.reduce((n, a) => n + pieceCount(a), 0);
    const done = (id: AnimalId) => (s.animals[id]?.found.length ?? 0) === pieceCount(ANIMAL_BY_ID[id]);
    let found = 0;
    let gifts = 0;
    const friendGifts: Record<string, number> = {};
    while (found < total) {
      s.gifts = 1;
      // Plant the next species once the growing one's friend is complete, as a player would.
      const sp = SPECIES.find((x) => x.id === s.species)!;
      if (done(sp.friend)) s.species = SPECIES.find((x) => !done(x.friend))?.id ?? s.species;
      const friend = SPECIES.find((x) => x.id === s.species)!.friend;
      if (!done(friend)) friendGifts[friend] = (friendGifts[friend] ?? 0) + 1;
      const n = openGift(s, Math.random)!.pieces.length;
      expect(n).toBeGreaterThan(0);
      found += n;
      gifts++;
    }
    expect(found).toBe(total);
    for (const a of ANIMALS) {
      expect(s.animals[a.id]!.found.length).toBe(pieceCount(a));
      expect(new Set(s.animals[a.id]!.found).size).toBe(pieceCount(a));
    }
    // Bigger gifts keep the meadow to about 5 gifts per animal; each friend comes alongside, in 3.
    expect(gifts).toBeGreaterThanOrEqual(MEADOW.length * 4);
    expect(gifts).toBeLessThanOrEqual(MEADOW.length * 6);
    for (const sp of SPECIES) expect(friendGifts[sp.friend]).toBe(FRIEND_GIFTS);
    expect(pickPiece(s, Math.random)).toBeNull();
    expect(nextGiftSize(s)).toBe(0);
    s.gifts = 1;
    expect(openGift(s, Math.random)!.pieces).toEqual([]);
  });

  it('meadow pieces are random, but the first unfinished animal is favoured', () => {
    const s = createInitialState(0);
    const counts: Record<string, number> = {};
    let seed = 1;
    const rng = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 7000; i++) {
      const id = pickPiece(s, rng)!.animal;
      counts[id] = (counts[id] ?? 0) + 1;
    }
    // Every meadow animal can come up from the first gift on; species' friends come apart from these.
    for (const a of ANIMALS) expect(counts[a.id] ?? 0).toSatisfy((n: number) => (a.species ? n === 0 : n > 0));
    // The ladybug is 4 times as likely as each of the other six: 4 / 10.
    expect(counts.ladybug / 7000).toBeGreaterThan(0.36);
    expect(counts.ladybug / 7000).toBeLessThan(0.44);
    // Once the ladybug is fully found, the robin is the favoured one.
    s.animals.ladybug = { found: [0, 1, 2, 3], placed: [] };
    expect(pickPiece(s, fixed(0))!.animal).toBe('robin');
  });

  it('gift size follows how many pieces have been found in total', () => {
    const s = createInitialState(0);
    expect(nextGiftSize(s)).toBe(1);
    // Four pieces found (any animals): gifts move on to the robin's size.
    s.animals.owl = { found: [0, 1, 2, 3], placed: [] };
    expect(nextGiftSize(s)).toBe(piecesPerGift(ANIMALS[1]));
  });

  it('later animals have more pieces and come in bigger gifts', () => {
    const counts = ANIMALS.filter((a) => !a.species).map(pieceCount);
    for (let i = 1; i < counts.length; i++) expect(counts[i]).toBeGreaterThan(counts[i - 1]);
    const s = createInitialState(0);
    expect(nextGiftSize(s)).toBe(1);
    for (const a of ANIMALS.slice(0, 5)) s.animals[a.id] = { found: [...Array(pieceCount(a)).keys()], placed: [] };
    expect(nextGiftSize(s)).toBe(piecesPerGift(ANIMALS[5]));
    expect(nextGiftSize(s)).toBeGreaterThan(3);
  });
});

describe('animal puzzles', () => {
  it('placing every piece completes the animal and grants its bonus', () => {
    const s = createInitialState(0);
    s.producers.leaf = 10;
    const before = dayRate(s);
    s.animals.ladybug = { found: [0, 1, 2, 3], placed: [] };
    expect(unplacedPieces(s)).toBe(4);
    expect(placePiece(s, 'ladybug', 5).ok).toBe(false);
    for (const i of [0, 1, 2]) expect(placePiece(s, 'ladybug', i)).toEqual({ ok: true, completed: false });
    expect(placePiece(s, 'ladybug', 0).ok).toBe(false);
    expect(animalComplete(s, 'ladybug')).toBe(false);
    expect(placePiece(s, 'ladybug', 3)).toEqual({ ok: true, completed: true });
    expect(completedAnimals(s)).toEqual(['ladybug']);
    expect(dayRate(s)).toBeCloseTo(before * 1.1);
  });

  it('cannot place a piece that was not found', () => {
    const s = createInitialState(0);
    s.animals.robin = { found: [1], placed: [] };
    expect(placePiece(s, 'robin', 0).ok).toBe(false);
    expect(placePiece(s, 'owl', 0).ok).toBe(false);
  });

  it('the owl and bat raise night production', () => {
    const s = createInitialState(0);
    const base = nightFactor(s);
    s.animals.owl = { found: [...Array(25).keys()], placed: [...Array(25).keys()] };
    expect(activeEffects(s).some((e) => e.kind === 'nightBonus')).toBe(true);
    expect(nightFactor(s)).toBeCloseTo(base + 0.05);
  });
});

describe("species' friends", () => {
  it('pieces only come while their species grows; gifts wait when nothing else is left', () => {
    const s = createInitialState(0);
    // Everything but the species' friends is found, and the apple's mouse too.
    for (const a of ANIMALS) if (!a.species || a.species === 'apple') s.animals[a.id] = { found: [...Array(pieceCount(a)).keys()], placed: [] };
    s.gifts = 1;
    expect(giftBlockedBy(s)).toEqual(['cherry', 'oak', 'willow', 'pine', 'olive', 'mimosa']);
    expect(openGift(s, Math.random)).toBeNull();
    expect(s.gifts).toBe(1);
    s.species = 'oak';
    expect(giftBlockedBy(s)).toEqual([]);
    const g = openGift(s, Math.random)!;
    expect(g.pieces.length).toBeGreaterThan(0);
    expect(g.pieces.every((p) => p.animal === 'stagbeetle')).toBe(true);
  });

  it("a third of the growing species' friend comes with each gift, so it is complete in three", () => {
    const s = createInitialState(0);
    s.species = 'willow';
    expect(friendGiftSize(s)).toBe(Math.ceil(16 / 3));
    for (let i = 0; i < FRIEND_GIFTS; i++) {
      s.gifts = 1;
      const g = openGift(s, Math.random)!;
      expect(g.pieces.some((p) => p.animal === 'frog')).toBe(true);
      expect(g.pieces.some((p) => p.animal !== 'frog' && ANIMAL_BY_ID[p.animal].species)).toBe(false);
    }
    expect(animalComplete(s, 'frog')).toBe(false); // found, not yet placed
    expect(s.animals.frog!.found.length).toBe(16);
    expect(new Set(s.animals.frog!.found).size).toBe(16);
    expect(friendGiftSize(s)).toBe(0);
    // The meadow goes on without it.
    s.gifts = 1;
    expect(openGift(s, Math.random)!.pieces.every((p) => !ANIMAL_BY_ID[p.animal].species)).toBe(true);
  });
});
