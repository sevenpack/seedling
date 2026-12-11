// Maps game state to what the player sees. Every important number gets a visual counterpart here.
import { completedAnimals } from '../core/animals';
import type { AnimalId } from '../core/content/animals';
import { daylight } from '../core/daynight';
import { seasonAt, yearPosition } from '../core/seasons';
import { activeEffects, dayRate, hydration, rotLimit, waterlogged, waterNeed, waterSupply } from '../core/economy';
import { seedsForRun } from '../core/prestige';
import { TRAIT_BY_ID, UPGRADE_BY_ID, type ProducerId } from '../core/content/era1';
import { SPECIES_BY_ID, type LeafShape, type SpeciesDef, type SpeciesId } from '../core/content/species';
import { effectiveLook, type LookPrefs } from '../core/look';
import type { GameState } from '../core/state';
import type { Display, Look } from './tree';

export interface Visuals {
  /** 0..1 overall size of the tree. */
  growth: number;
  display: Display;
  look: Look;
  rootDepth: number;
  spread: number;
  droop: number;
  fungi: boolean;
  taproot: boolean;
  worms: boolean;
  dew: boolean;
  pollen: boolean;
  sunBoost: number;
  /** log10 of sunlight per second — drives sun size and ambient light motes. */
  rateLog: number;
  /** 0 = well watered, 1 = parched. Leaves wilt and yellow. */
  thirst: number;
  /** Too much water: roots rot, puddles form. */
  soaked: boolean;
  /** 0..1 height of the groundwater in the soil cross-section. */
  waterLevel: number;
  /**
   * 0..1 how close the water is to leaving the healthy zone (1 = thirsty or soaked). The groundwater
   * is barely visible while all is well and shows clearly near or past either edge.
   */
  waterAlert: number;
  weather: 'rain' | 'heat' | null;
  bee: boolean;
  /** An ant to tap: its colony auto-buys for 5 minutes. */
  ant: boolean;
  /** Era 1 ending: young seedlings around the tree. */
  seedlings: boolean;
  /** 1 = full day, 0 = night. */
  daylight: number;
  /** Night upgrades, each with its own glow. */
  night: { starch: boolean; fireflies: boolean; glowfungi: boolean; moonleaf: boolean; moonflower: boolean; aurora: boolean };
  /** Golden motes rising from the blossoms. */
  motes: boolean;
  /** Petal Storm: pink petals drift from the blossoms. */
  petals: boolean;
  /** Touch-Me-Not: feathery leaves flinch shut when the tree is tapped. */
  touchFold: boolean;
  species: SpeciesId;
  /** Finished animals that live in the tree. */
  animals: AnimalId[];
  /** Earlier trees standing in the background, each with the look it had when left behind. */
  grove: { slot: number; seed: number; growth: number; display: Display; look: Look; spread: number; droop: number }[];
  /** Seasons, as smooth 0..1 amounts. */
  seasons: {
    /** Blossoms open in spring and fade early in summer. */
    bloom: number;
    /** Share of leaves on the tree (bare in winter unless evergreen). */
    leaves: number;
    /** How far leaves have turned autumn-coloured. */
    autumn: number;
    /** Snow cover in winter. */
    snow: number;
    /** Leaves are falling right now (autumn). */
    leafFall: number;
    /** Fruit on the tree (summer and autumn). */
    fruit: number;
    /** 0..4 position in the year. */
    year: number;
  };
}

const clamp01 = (t: number) => Math.max(0, Math.min(1, t));
const smooth = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
/** Starts changing quickly, then settles: the first signs of a season show right away. */
const easeOut = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a));
  return 1 - (1 - t) * (1 - t);
};

/**
 * Season visuals from the position in the year (0 = start of spring … 4 = end of winter).
 * Every season shows its first change right as it begins: the first blossoms open on day one of
 * spring, leaves start to turn on day one of autumn, snow begins to fall on day one of winter.
 */
export function seasonVisuals(u: number, evergreen: boolean) {
  const bloom = u < 1 ? easeOut(0, 0.3, u) : u < 1.3 ? 1 - smooth(1, 1.3, u) : 0;
  const bare = evergreen ? 0.85 : 0.12;
  let leaves = 1;
  if (u < 0.4) leaves = bare + (1 - bare) * easeOut(0, 0.4, u);
  else if (u >= 2.1 && u < 3) leaves = 1 - (1 - bare) * smooth(2.1, 2.95, u);
  else if (u >= 3) leaves = bare;
  const autumn = evergreen ? 0 : u >= 2 && u < 3 ? easeOut(2, 2.4, u) : u >= 3 ? 1 : 0;
  const snow = u >= 3 ? Math.min(easeOut(3, 3.12, u), 1 - smooth(3.9, 4, u)) : 0;
  const leafFall = evergreen ? 0 : u >= 2 && u < 3.05 ? Math.min(easeOut(2, 2.1, u) * (0.4 + 0.6 * smooth(2.1, 2.5, u)), 1 - smooth(2.9, 3.05, u)) : 0;
  // Fruit sets as the blossoms fade at the start of summer and drops as winter begins.
  const fruit = u >= 1 && u < 3 ? easeOut(1, 1.3, u) : u >= 3 ? 1 - smooth(3, 3.1, u) : 0;
  return { bloom, leaves, autumn, snow, leafFall, fruit, year: u };
}

/**
 * How close the water supply is to the edges of the healthy zone: 0 well inside it, rising to 1 as
 * supply falls to within 15% of the need or climbs into the top quarter toward the rot limit.
 */
export function waterAlertFor(need: number, supply: number, limit: number, soaked: boolean): number {
  if (soaked) return 1;
  if (need <= 0) return 0;
  const low = 1 - smooth(0, 0.15, (supply - need) / need);
  const high = limit > need ? smooth(0.75, 0.97, (supply - need) / (limit - need)) : 0;
  return Math.max(low, high);
}

const MAX_SCORE = 30_000;

/** Size and fullness of a tree with these producers (before seasons). */
function treeSize(p: Record<ProducerId, number>, leafMult: number, nectar: boolean) {
  const score = p.leaf + p.twig * 4 + p.branch * 15 + p.bough * 60 + p.blossom * 250 + p.root * 3;
  return {
    growth: Math.min(1, 0.06 + (0.94 * Math.log10(1 + score)) / Math.log10(1 + MAX_SCORE)),
    depth: Math.min(8, 1 + Math.log2(1 + p.twig * 0.5 + p.branch * 1.5 + p.bough * 4 + p.blossom * 6)),
    leaves: (p.leaf * 3 + p.twig * 3 + 2) * leafMult,
    blossoms: p.blossom * 2 * (nectar ? 1.3 : 1),
    widthMul: 1 + Math.min(1.2, p.bough * 0.012),
  };
}
const WILT_HSL: [number, number, number] = [48, 42, 50];

/**
 * How a tree looks: from its producers, the upgrades that shape it, the chosen look, the time of year
 * and how thirsty it is. Used for the growing tree and, with what they had when left behind, for
 * the trees in the background.
 */
/** Darken (f < 1) or lighten (f > 1) a #rrggbb colour. */
function shade(hex: string, f: number): string {
  const n = parseInt(hex.slice(1), 16);
  const ch = (v: number) => Math.max(0, Math.min(255, Math.round(v * f)));
  return `#${[(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => ch(v).toString(16).padStart(2, '0')).join('')}`;
}

/**
 * How a tree looks: from its species, its producers, the upgrades that shape it, the chosen look
 * (which can override the species' own), the time of year and how thirsty it is. Used for the growing
 * tree and, with what they had when left behind, for the trees in the background.
 */
function appearance(p: Record<ProducerId, number>, upgrades: string[], prefs: LookPrefs, sp: SpeciesDef, u: number, thirst: number, fruit: number) {
  const has = (id: string) => upgrades.includes(id);
  const leafMult = (has('canopy') ? 1.6 : 1) * (has('emergent') ? 1.3 : 1) * (has('resin') ? 1.2 : 1);
  const size = treeSize(p, leafMult, has('nectar'));
  const evergreen = prefs.winter === 'natural' ? sp.evergreen : prefs.winter === 'evergreen';
  const season = seasonVisuals(u, evergreen);

  let leafHsl: [number, number, number] = prefs.leafColor === 'silver' ? [150, 28, 40] : prefs.leafColor === 'green' ? [100, 42, 46] : [...sp.leafHsl];
  if (has('chlorophyll') && prefs.leafColor !== 'silver') leafHsl = [leafHsl[0] + 12, leafHsl[1] + 10, leafHsl[2] - 9];
  if (has('elderleaf')) leafHsl = [leafHsl[0] + 4, leafHsl[1], leafHsl[2] - 6];
  if (has('resin')) leafHsl = [leafHsl[0], leafHsl[1], leafHsl[2] - 5];
  if (has('silverleaf')) leafHsl = [leafHsl[0] + 8, leafHsl[1] - 4, leafHsl[2] + 6];
  // Autumn turns leaves orange and red (trees that keep their leaves stay green).
  leafHsl = leafHsl.map((v, i) => v + ([24, 72, 46][i] - v) * season.autumn) as [number, number, number];
  // Thirsty leaves fade toward a dry yellow-green.
  const w = Math.min(1, thirst * 1.3);
  leafHsl = leafHsl.map((v, i) => v + (WILT_HSL[i] - v) * w) as [number, number, number];

  // Pines ripen cones in winter with Snowbound.
  const fruitShown = prefs.fruit === 'always' ? 1 : Math.max(season.fruit, has('snowbound') ? season.snow : 0);
  const fruitCap = 48 + (has('mastyear') ? 12 : 0) + (has('bumpercrop') ? 12 : 0) + (has('acornmast') ? 12 : 0) + (has('olivepress') ? 12 : 0);
  const display: Display = {
    depth: size.depth,
    leaves: size.leaves * season.leaves,
    blossoms: size.blossoms * season.bloom * (has('hanami') ? 1 + 0.6 * (1 - season.fruit) : 1),
    fruit: Math.min(fruitCap, fruit) * fruitShown,
    widthMul:
      size.widthMul +
      (has('bark') ? 0.35 : 0) + (has('heartwood') ? 0.25 : 0) + (has('sapwood') ? 0.15 : 0) + (has('buttress') ? 0.3 : 0) +
      (has('oldorchard') ? 0.3 : 0) + (has('mightybough') ? 0.35 : 0) + (has('ancientpine') ? 0.25 : 0) + (has('ancientgrove') ? 0.35 : 0),
  };

  const natural: LeafShape = sp.leaf === 'round' && has('broadleaf') ? 'broad' : sp.leaf;
  const leafShape: LeafShape =
    prefs.leaves === 'needle' || prefs.leaves === 'lance' || prefs.leaves === 'feather' ? prefs.leaves : prefs.leaves === 'round' ? (has('broadleaf') ? 'broad' : 'round') : natural;
  const woody = has('heartwood') ? 0.68 : has('lignin') ? 0.82 : 1;
  const look: Look = {
    bark: has('oldgrowth') ? '#4d4a30' : shade(sp.bark, woody),
    barkTip: has('oldgrowth') ? '#6f7a3e' : shade(sp.barkTip, has('lignin') ? 0.9 : 1),
    leafHsl: leafHsl.map((v) => Math.round(v)) as [number, number, number],
    leafShape,
    leafSize: (has('broadleaf') ? 6.5 : 5) + (has('elderleaf') ? 1.2 : 0) + (has('riverbank') ? 1 : 0),
    gloss: has('waxy') || has('riverbank'),
    puffs: sp.puffs,
    blossom: prefs.blossom === 'pink' ? '#f6a5c6' : prefs.blossom === 'white' ? '#fbf3ea' : sp.blossom,
    blossomSize: (sp.blossomScale ?? 1) * ((has('nectar') ? 4.6 : 3.6) + (has('orchard') ? 1 : 0) + (has('graft') ? 0.6 : 0) + (has('doublebloom') || has('catkins') ? 1 : 0) + (has('powderpuff') ? 1.2 : 0)),
    doubleBloom: has('doublebloom'),
    fruit: prefs.fruitColor === 'gold' ? '#f2c230' : prefs.fruitColor === 'red' ? '#d9452b' : sp.fruit,
    fruitShape: sp.fruitShape,
    fruitScale: has('bumpercrop') || has('olivepress') ? 1.2 : 1,
  };
  const form = prefs.form;
  const spread = form === 'natural' ? sp.spread : form === 'wide' || form === 'widewillow' ? 0.62 : 0.42;
  const droop = form === 'natural' ? sp.droop : form === 'willow' || form === 'widewillow' ? 0.75 : 0;
  return {
    growth: size.growth,
    display,
    look,
    season,
    spread: spread + (has('crownshy') ? 0.07 : 0) + (has('kingoak') ? 0.08 : 0) + (has('silktree') ? 0.08 : 0),
    droop: droop > 0 ? droop + (has('weepingmoon') ? 0.15 : 0) : 0,
  };
}

export function computeVisuals(state: GameState): Visuals {
  const p = state.producers;
  const has = (id: string) => state.upgrades.includes(id);
  const trait = (id: string) => state.traits.includes(id);
  const fx = activeEffects(state);

  // Water
  const need = waterNeed(state, fx);
  const supply = waterSupply(state, fx);
  const limit = rotLimit(state, fx);
  const h = need === 0 ? 1 : hydration(state, fx);
  const thirst = Math.max(0, 1 - h);
  const soaked = waterlogged(state, fx);
  const surplus = need === 0 ? 0.3 : Math.max(0, Math.min(1, (supply - need) / Math.max(1e-9, limit - need)));
  let waterLevel = 0.08 + 0.32 * Math.min(1, h) + 0.4 * surplus;
  if (soaked) waterLevel = 0.92;
  waterLevel = Math.min(0.95, waterLevel);
  const waterAlert = waterAlertFor(need, supply, limit, soaked);

  const u = yearPosition(state.playTime);
  // Upgrades that show: another species' signature upgrades rest (and don't show); inherited ones do.
  const shown = [...state.upgrades.filter((id) => !UPGRADE_BY_ID[id]?.species || UPGRADE_BY_ID[id].species === state.species), ...state.traits.filter((t) => TRAIT_BY_ID[t]?.inherits).map((t) => TRAIT_BY_ID[t].inherits!)];
  const tree = appearance(p, shown, effectiveLook(state), SPECIES_BY_ID[state.species], u, thirst, seedsForRun(state));
  const season = seasonAt(state.playTime).season;
  // Trees left behind keep the look they had; only the seasons change them.
  const grove = state.grove.map((t) => {
    const a = appearance(t.producers, t.upgrades, t.look, SPECIES_BY_ID[t.species], u, 0, 6);
    return { slot: t.slot, seed: t.seed, growth: a.growth, display: a.display, look: a.look, spread: a.spread, droop: a.droop };
  });

  const ev = state.event?.id;
  return {
    growth: tree.growth,
    display: tree.display,
    look: tree.look,
    rootDepth: Math.min(6.5, 0.6 + Math.log2(1 + p.root) * 1.1),
    spread: tree.spread,
    droop: tree.droop,
    fungi: has('rootfungi'),
    taproot: trait('taproot'),
    worms: has('worms'),
    dew: has('dew'),
    pollen: has('pollen'),
    motes: has('heartwild'),
    petals: shown.includes('petalstorm'),
    touchFold: shown.includes('touchmenot'),
    species: state.species,
    sunBoost: (has('photo2') ? 1 : 0) + (has('photo3') ? 1 : 0) + (has('solstice') && (season === 'summer' || season === 'winter') ? 1 : 0),
    rateLog: Math.log10(1 + dayRate(state, fx)),
    thirst,
    soaked,
    waterLevel,
    waterAlert,
    weather: ev === 'rain' || ev === 'heat' ? ev : null,
    bee: ev === 'bee',
    ant: ev === 'ant',
    seedlings: state.era >= 2,
    daylight: daylight(state.playTime),
    night: { starch: has('starch'), fireflies: has('fireflies'), glowfungi: has('glowfungi'), moonleaf: has('moonleaf'), moonflower: trait('moonflower'), aurora: has('aurora') },
    animals: completedAnimals(state),
    grove,
    seasons: tree.season,
  };
}
