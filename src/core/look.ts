// How the tree looks. Traits unlock looks, but their bonuses always apply: the look is only a choice.
import type { GameState } from './state';

/** 'natural' is the species' own look; the other choices override it. */
export interface LookPrefs {
  /** Round leaves turn broad with Broad Leaves. */
  leaves: 'natural' | 'round' | 'needle' | 'lance' | 'feather';
  leafColor: 'natural' | 'green' | 'silver';
  winter: 'natural' | 'bare' | 'evergreen';
  form: 'natural' | 'upright' | 'willow' | 'wide' | 'widewillow';
  blossom: 'natural' | 'white' | 'pink';
  fruitColor: 'natural' | 'red' | 'gold';
  fruit: 'season' | 'always';
}

export type LookKey = keyof LookPrefs;

/** Upgrades that change how a tree looks (kept with a tree when it is left behind). */
export const LOOK_UPGRADES = [
  'chlorophyll', 'broadleaf', 'canopy', 'nectar', 'lignin', 'heartwood', 'bark', 'waxy', 'elderleaf', 'sapwood', 'crownshy', 'buttress', 'orchard', 'mastyear', 'emergent', 'oldgrowth',
  'graft', 'bumpercrop', 'oldorchard', 'hanami', 'doublebloom', 'petalstorm', 'mightybough', 'acornmast', 'kingoak', 'riverbank', 'catkins', 'weepingmoon', 'resin', 'snowbound', 'ancientpine',
  'silverleaf', 'olivepress', 'ancientgrove', 'touchmenot', 'powderpuff', 'silktree',
];

export interface LookChoice {
  value: string;
  label: string;
  /** Traits needed (all of them); empty = always available. */
  needs: string[];
  /** Or any one of these traits. */
  needsAny?: string[];
}

export interface LookOption {
  key: LookKey;
  label: string;
  choices: LookChoice[];
}

export const LOOK_OPTIONS: LookOption[] = [
  { key: 'form', label: 'Tree form', choices: [
    { value: 'natural', label: 'Natural', needs: [] },
    { value: 'upright', label: 'Upright', needs: [] },
    { value: 'willow', label: 'Weeping', needs: ['weeping'] },
    { value: 'wide', label: 'Wide', needs: ['spreading'] },
    { value: 'widewillow', label: 'Wide weeping', needs: ['weeping', 'spreading'] },
  ] },
  { key: 'leaves', label: 'Leaves', choices: [
    { value: 'natural', label: 'Natural', needs: [] },
    { value: 'round', label: 'Round', needs: [] },
    { value: 'needle', label: 'Needles', needs: ['needles'] },
    { value: 'lance', label: 'Slender', needs: ['olivebranch'] },
    { value: 'feather', label: 'Feathery', needs: ['sensitive'] },
  ] },
  { key: 'leafColor', label: 'Leaf colour', choices: [
    { value: 'natural', label: 'Natural', needs: [] },
    { value: 'green', label: 'Fresh green', needs: [] },
    { value: 'silver', label: 'Silver-green', needs: ['evergreen'] },
  ] },
  { key: 'winter', label: 'In winter', choices: [
    { value: 'natural', label: 'Natural', needs: [] },
    { value: 'bare', label: 'Bare branches', needs: [] },
    { value: 'evergreen', label: 'Keep leaves', needs: [], needsAny: ['needles', 'evergreen'] },
  ] },
  { key: 'blossom', label: 'Blossoms', choices: [
    { value: 'natural', label: 'Natural', needs: [] },
    { value: 'white', label: 'White', needs: [] },
    { value: 'pink', label: 'Pink', needs: ['cherry'] },
  ] },
  { key: 'fruitColor', label: 'Fruit colour', choices: [
    { value: 'natural', label: 'Natural', needs: [] },
    { value: 'red', label: 'Red', needs: [] },
    { value: 'gold', label: 'Gold', needs: ['fruitful'] },
  ] },
  { key: 'fruit', label: 'Fruit shows', choices: [
    { value: 'season', label: 'Summer & autumn', needs: [] },
    { value: 'always', label: 'All year', needs: [] },
  ] },
];

export const DEFAULT_LOOK: LookPrefs = { leaves: 'natural', leafColor: 'natural', winter: 'natural', form: 'natural', blossom: 'natural', fruitColor: 'natural', fruit: 'season' };

/**
 * v4 → v5: before species, the defaults were the apple's own look. They become 'natural', so a
 * tree switched to another species shows that species' look.
 */
export function naturalFromV4(look: LookPrefs): LookPrefs {
  const out = { ...look };
  const was: Partial<Record<LookKey, string>> = { leafColor: 'green', winter: 'bare', form: 'upright', blossom: 'white', fruitColor: 'red' };
  for (const [k, v] of Object.entries(was) as [LookKey, string][]) if (out[k] === v) (out as Record<LookKey, string>)[k] = 'natural';
  return out;
}

export function choiceUnlocked(traits: string[], c: LookChoice): boolean {
  return c.needs.every((t) => traits.includes(t)) && (!c.needsAny || c.needsAny.some((t) => traits.includes(t)));
}

/** The look to draw: any choice whose trait is missing falls back to the default. */
export function effectiveLook(state: GameState): LookPrefs {
  const out = { ...DEFAULT_LOOK };
  for (const o of LOOK_OPTIONS) {
    const want = state.look?.[o.key];
    const c = o.choices.find((ch) => ch.value === want);
    if (c && choiceUnlocked(state.traits, c)) (out as Record<LookKey, string>)[o.key] = c.value;
  }
  return out;
}

export function setLook(state: GameState, key: LookKey, value: string): boolean {
  const o = LOOK_OPTIONS.find((x) => x.key === key);
  const c = o?.choices.find((ch) => ch.value === value);
  if (!c || !choiceUnlocked(state.traits, c)) return false;
  (state.look as unknown as Record<LookKey, string>)[key] = value;
  return true;
}

/** A newly grown trait shows its look right away (it can be changed back in the Look tab). */
export function applyTraitLook(look: LookPrefs, traitId: string): void {
  const weeping = look.form === 'willow' || look.form === 'widewillow';
  const wide = look.form === 'wide' || look.form === 'widewillow';
  switch (traitId) {
    case 'weeping':
      look.form = wide ? 'widewillow' : 'willow';
      break;
    case 'spreading':
      look.form = weeping ? 'widewillow' : 'wide';
      break;
    case 'needles':
      look.leaves = 'needle';
      look.winter = 'evergreen';
      break;
    case 'evergreen':
      look.leafColor = 'silver';
      look.winter = 'evergreen';
      break;
    case 'cherry':
      look.blossom = 'pink';
      break;
    case 'fruitful':
      look.fruitColor = 'gold';
      break;
  }
}

/** The look an older save had before looks were a choice: every owned trait shown. */
export function lookFromTraits(traits: string[]): LookPrefs {
  const look = { ...DEFAULT_LOOK, fruit: 'always' as const };
  for (const t of traits) applyTraitLook(look, t);
  return look;
}

/** Look options that have more than one unlocked choice (the rest are not worth showing yet). */
export function lookUnlocked(state: GameState): boolean {
  return state.traits.length > 0 || state.prestiges > 0;
}
