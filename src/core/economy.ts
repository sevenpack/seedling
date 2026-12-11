import {
  BASE_WATER,
  MILESTONES,
  PRODUCERS,
  PRODUCER_BY_ID,
  ROT_RATIO,
  ROT_SLACK,
  SEED_BONUS,
  TRAIT_BY_ID,
  UPGRADES,
  UPGRADE_BY_ID,
  geneId,
  type Effect,
  type ProducerDef,
  type ProducerId,
  type Requirement,
  type UpgradeDef,
} from './content/era1';
import { ANIMALS, ANIMAL_BY_ID, pieceCount } from './content/animals';
import { SPECIES_BY_ID } from './content/species';
import { EVENTS } from './content/events';
import { AVERAGE_DAYLIGHT, NIGHT_BASE, daylight, daylightIntegral } from './daynight';
import { SEASONS, SEASON_ORDER, nextSeasonStart, seasonAt, timeIn, type Season } from './seasons';
import type { BuyMode, GameState } from './state';

export const BASE_TAP_PCT = 0.02;

export function activeEffects(state: GameState): Effect[] {
  const out: Effect[] = [...(SPECIES_BY_ID[state.species]?.effects ?? [])];
  for (const id of state.upgrades) {
    const u = UPGRADE_BY_ID[id];
    // Another species' signature upgrade rests until that species grows again; an inherited one
    // already counts through its genome.
    if (u && (!u.species || (u.species === state.species && !state.traits.includes(geneId(u.id))))) out.push(...u.effects);
  }
  for (const id of state.traits) {
    const t = TRAIT_BY_ID[id];
    if (t) out.push(...t.effects);
  }
  for (const a of ANIMALS) {
    const p = state.animals[a.id];
    if (p && p.placed.length >= pieceCount(a)) out.push(...a.effects);
  }
  return out;
}

export function milestonesReached(count: number): number {
  let n = 0;
  for (const m of MILESTONES) if (count >= m) n++;
  return n;
}

export function nextMilestone(count: number): number | null {
  for (const m of MILESTONES) if (count < m) return m;
  return null;
}

export function producerMultiplier(state: GameState, id: ProducerId, effects = activeEffects(state)): number {
  let mult = 2 ** milestonesReached(state.producers[id]);
  // Synergies add up with each other (then multiply with everything else), so several together
  // stay strong without running away.
  let synergy = 0;
  for (const e of effects) {
    if (e.kind === 'producerMult' && e.target === id) mult *= e.factor;
    if (e.kind === 'synergy' && e.target === id) synergy += e.pct * state.producers[e.per];
  }
  return mult * (1 + synergy);
}

// ---------- water ----------

export function eventDef(state: GameState) {
  return state.event ? EVENTS[state.event.id] : null;
}

/** Multiplier from water-gathering upgrades (Mycorrhiza, Taproot, Hedgehog…). */
export function waterUpgradeMult(effects: Effect[]): number {
  let m = 1;
  for (const e of effects) if (e.kind === 'waterMult') m *= e.factor;
  return m;
}

/** Water drawn from the soil per second (base soil moisture + roots), including weather. */
export function waterSupply(state: GameState, effects = activeEffects(state)): number {
  const root = PRODUCER_BY_ID.root;
  const mult = 2 ** milestonesReached(state.producers.root) * waterUpgradeMult(effects);
  const ev = eventDef(state);
  return (BASE_WATER + state.producers.root * root.waterSupply * mult) * (ev?.supplyMult ?? 1);
}

/** Water the tree needs per second to work at full strength (summer makes it thirstier). */
export function waterNeed(state: GameState, effects = activeEffects(state)): number {
  return baseWaterNeed(state, effects) * SEASONS[seasonAt(state.playTime).season].need;
}

/** Water need without the season. */
function baseWaterNeed(state: GameState, effects: Effect[]): number {
  let need = 0;
  for (const p of PRODUCERS) {
    if (p.waterNeed === 0 || state.producers[p.id] === 0) continue;
    let m = 1;
    for (const e of effects) if (e.kind === 'waterNeedMult' && e.target === p.id) m *= e.factor;
    need += state.producers[p.id] * p.waterNeed * m;
  }
  return need * (eventDef(state)?.needMult ?? 1);
}

/** supply / need; Infinity while nothing needs water yet. */
export function hydration(state: GameState, effects = activeEffects(state)): number {
  const need = waterNeed(state, effects);
  return need === 0 ? Infinity : waterSupply(state, effects) / need;
}

/** Sunlight multiplier from water: a thirsty tree works at the ratio of water it gets. */
export function waterEfficiency(state: GameState, effects = activeEffects(state)): number {
  return Math.min(1, hydration(state, effects));
}

/**
 * Supply above which soaked roots start to rot. Water-gathering upgrades raise it by the same
 * factor as they raise supply: roots that drink more also cope with more water.
 */
export function rotLimit(state: GameState, effects = activeEffects(state)): number {
  let tol = waterUpgradeMult(effects);
  for (const e of effects) if (e.kind === 'rotTolerance') tol *= e.factor;
  // Based on the need without the season, so a change of season never makes roots rot.
  return (baseWaterNeed(state, effects) * ROT_RATIO + ROT_SLACK) * tol;
}

export function waterlogged(state: GameState, effects = activeEffects(state)): boolean {
  return state.producers.root > 0 && waterSupply(state, effects) > rotLimit(state, effects);
}

export type WaterStatus = 'dry' | 'thirsty' | 'healthy' | 'soaked';

export function waterStatus(state: GameState, effects = activeEffects(state)): WaterStatus {
  if (waterlogged(state, effects)) return 'soaked';
  const h = hydration(state, effects);
  if (h >= 1) return 'healthy';
  return h < 0.5 ? 'dry' : 'thirsty';
}

// ---------- multipliers ----------

export function seedBonus(state: GameState): number {
  return state.seedsLifetime * SEED_BONUS;
}

export function globalMultiplier(state: GameState, effects = activeEffects(state)): number {
  let mult = 1 + seedBonus(state);
  for (const e of effects) if (e.kind === 'globalMult') mult *= e.factor;
  return mult * (eventDef(state)?.sunMult ?? 1);
}

export function producerRate(state: GameState, id: ProducerId, effects = activeEffects(state)): number {
  const def = PRODUCER_BY_ID[id];
  if (def.baseRate === 0) return 0;
  return (
    state.producers[id] * def.baseRate * producerMultiplier(state, id, effects) * globalMultiplier(state, effects) * waterEfficiency(state, effects)
  );
}

/** Sunlight per second in full daylight, before the season's multiplier. */
export function dayRate(state: GameState, effects = activeEffects(state)): number {
  let sum = 0;
  for (const p of PRODUCERS) sum += producerRate(state, p.id, effects);
  return sum;
}

// ---------- seasons ----------

/** The season's sunlight multiplier, including seasonal upgrades. */
export function seasonFactor(state: GameState, effects = activeEffects(state), season: Season = seasonAt(state.playTime).season): number {
  let m = SEASONS[season].sun;
  for (const e of effects) if (e.kind === 'seasonMult' && e.season === season) m *= e.factor;
  return m;
}

// ---------- day & night ----------

/** Share of normal production that continues at night (raised by night upgrades). */
export function nightFactor(state: GameState, effects = activeEffects(state)): number {
  let n = NIGHT_BASE;
  for (const e of effects) if (e.kind === 'nightBonus') n += e.value;
  return Math.max(0, Math.min(1, n));
}

/** Production multiplier right now: 1 by day, nightFactor at night. */
export function dayFactor(state: GameState, effects = activeEffects(state)): number {
  const n = nightFactor(state, effects);
  return n + (1 - n) * daylight(state.playTime);
}

/** Sunlight per second right now (includes the season and the time of day). */
export function totalRate(state: GameState): number {
  const effects = activeEffects(state);
  return dayRate(state, effects) * seasonFactor(state, effects) * dayFactor(state, effects);
}

/** Sunlight per second in full daylight in the current season. */
export function daylightRate(state: GameState, effects = activeEffects(state)): number {
  return dayRate(state, effects) * seasonFactor(state, effects);
}

/** Average sunlight per second over a whole year (all seasons, day and night). */
export function averageRate(state: GameState): number {
  const effects = activeEffects(state);
  const n = nightFactor(state, effects);
  let sum = 0;
  for (const season of SEASON_ORDER) {
    const at = { ...state, playTime: timeIn(season) };
    sum += dayRate(at, effects) * seasonFactor(at, effects, season);
  }
  return (sum / 4) * (n + (1 - n) * AVERAGE_DAYLIGHT);
}

export function tapValue(state: GameState): number {
  let pct = BASE_TAP_PCT;
  for (const e of activeEffects(state)) if (e.kind === 'tapPct') pct += e.value;
  return 1 + totalRate(state) * pct;
}

// ---------- purchase previews ----------

export interface Gain {
  /** Change in sunlight per second (in daylight, this season). */
  sun: number;
  /** Change in sunlight per second at night (this season). */
  night: number;
  /** Change in sunlight per second averaged over a whole year. */
  avg: number;
  /** Change in water supply per second. */
  water: number;
  /** True if this purchase would soak the soil and make roots rot. */
  soaks: boolean;
}

function previewChange(state: GameState, mutate: (s: GameState) => void, at?: number): Gain {
  if (at !== undefined) state = { ...state, playTime: at };
  const after: GameState = { ...state, producers: { ...state.producers }, upgrades: [...state.upgrades] };
  mutate(after);
  const fxB = activeEffects(state);
  const fxA = activeEffects(after);
  const dayB = daylightRate(state, fxB);
  const dayA = daylightRate(after, fxA);
  return {
    sun: dayA - dayB,
    night: dayA * nightFactor(after, fxA) - dayB * nightFactor(state, fxB),
    avg: averageRate(after) - averageRate(state),
    water: waterSupply(after) - waterSupply(state),
    soaks: waterlogged(after) && !waterlogged(state),
  };
}

export function producerGain(state: GameState, id: ProducerId, count: number): Gain {
  return previewChange(state, (s) => (s.producers[id] += count));
}

/** Gain from an upgrade; pass a season to see it as if it were that season. */
export function upgradeGain(state: GameState, id: string, season?: Season): Gain {
  return previewChange(state, (s) => s.upgrades.push(id), season ? timeIn(season) : undefined);
}

// ---------- costs ----------

/** Cost of buying `n` units when `owned` are already owned (geometric series). */
export function costFor(def: ProducerDef, owned: number, n: number): number {
  const r = def.costGrowth;
  return (def.baseCost * r ** owned * (r ** n - 1)) / (r - 1);
}

export function maxAffordable(def: ProducerDef, owned: number, money: number): number {
  const r = def.costGrowth;
  const first = def.baseCost * r ** owned;
  if (money < first) return 0;
  let n = Math.floor(Math.log((money * (r - 1)) / first + 1) / Math.log(r));
  // Guard against floating point edge cases.
  while (n > 0 && costFor(def, owned, n) > money) n--;
  return n;
}

export interface BuyQuote {
  count: number;
  cost: number;
  affordable: boolean;
}

export function quote(state: GameState, id: ProducerId, mode: BuyMode): BuyQuote {
  const def = PRODUCER_BY_ID[id];
  const owned = state.producers[id];
  if (mode === 'max') {
    const n = maxAffordable(def, owned, state.sunlight);
    if (n === 0) return { count: 1, cost: costFor(def, owned, 1), affordable: false };
    return { count: n, cost: costFor(def, owned, n), affordable: true };
  }
  const cost = costFor(def, owned, mode);
  return { count: mode, cost, affordable: state.sunlight >= cost };
}

export function buyProducer(state: GameState, id: ProducerId, mode: BuyMode): boolean {
  const q = quote(state, id, mode);
  if (!q.affordable) return false;
  state.sunlight -= q.cost;
  state.producers[id] += q.count;
  return true;
}

/** Producers are revealed once the player has come close to affording them. */
export function producerVisible(state: GameState, def: ProducerDef): boolean {
  return state.producers[def.id] > 0 || state.runTotal >= def.baseCost * 0.4 || state.lifetimeTotal >= def.baseCost * 4;
}

// ---------- upgrades ----------

export function requirementMet(state: GameState, req: Requirement): boolean {
  switch (req.kind) {
    case 'owned':
      return state.producers[req.target] >= req.count;
    case 'runTotal':
      return state.runTotal >= req.amount;
    case 'upgrade':
      return state.upgrades.includes(req.id);
    case 'seeds':
      return state.seedsLifetime >= req.count;
    case 'friend':
      return friendFound(state) >= friendNeeded(state, req.share);
    case 'signatures':
      return state.discovered.length >= req.count;
  }
}

/** Pieces of the growing species' own friend found so far. */
export function friendFound(state: GameState): number {
  return state.animals[SPECIES_BY_ID[state.species].friend]?.found.length ?? 0;
}

/** Pieces of the growing species' friend that make up this share of it. */
export function friendNeeded(state: GameState, share: number): number {
  return Math.ceil(share * pieceCount(ANIMAL_BY_ID[SPECIES_BY_ID[state.species].friend]) - 1e-9);
}

/** Bought this growth, or (signature upgrades) inherited for good through the genome. */
export function upgradeOwned(state: GameState, id: string): boolean {
  return state.upgrades.includes(id) || state.traits.includes(geneId(id));
}

/** Everything but the cost stands in the way: species, the node below it, the requirements. */
export function upgradeAvailable(state: GameState, u: UpgradeDef): boolean {
  if (upgradeOwned(state, u.id)) return false;
  if (u.species && u.species !== state.species) return false;
  if (u.parent && !upgradeOwned(state, u.parent)) return false;
  return u.requires.every((r) => requirementMet(state, r));
}

export function availableUpgrades(state: GameState): UpgradeDef[] {
  return UPGRADES.filter((u) => upgradeAvailable(state, u));
}

export function buyUpgrade(state: GameState, id: string): boolean {
  const u = UPGRADE_BY_ID[id];
  if (!u || !upgradeAvailable(state, u) || state.sunlight < u.cost) return false;
  state.sunlight -= u.cost;
  state.upgrades.push(id);
  if (u.species && !state.discovered.includes(id)) state.discovered.push(id);
  return true;
}

// ---------- time ----------

export function earn(state: GameState, amount: number): void {
  state.sunlight += amount;
  state.runTotal += amount;
  state.lifetimeTotal += amount;
}

/**
 * Advance the simulation by `dt` seconds. Production is constant between purchases apart from
 * the season (constant within each season) and the time of day (integrated exactly), so this is
 * exact for any dt, minutes or days.
 */
export function advance(state: GameState, dt: number): number {
  if (dt <= 0) return 0;
  const effects = activeEffects(state);
  const n = nightFactor(state, effects);
  const end = state.playTime + dt;
  let t = state.playTime;
  let gain = 0;
  while (t < end) {
    const segEnd = Math.min(end, nextSeasonStart(t));
    state.playTime = t; // the season decides the water need, so evaluate the rate inside it
    const rate = dayRate(state, effects) * seasonFactor(state, effects);
    gain += rate * (n * (segEnd - t) + (1 - n) * daylightIntegral(t, segEnd));
    t = segEnd;
  }
  state.playTime = end;
  earn(state, gain);
  return gain;
}

export function tap(state: GameState): number {
  const v = tapValue(state);
  earn(state, v);
  state.taps++;
  return v;
}
