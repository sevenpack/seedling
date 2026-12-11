// Era 1 — "The Sapling": a lone sapling in a wild meadow. All game content is data; logic lives in economy.ts / prestige.ts.
import type { Season } from '../seasons';
import type { SpeciesId } from './species';

export type ProducerId = 'leaf' | 'twig' | 'branch' | 'bough' | 'blossom' | 'root';

export interface ProducerDef {
  id: ProducerId;
  name: string;
  description: string;
  baseCost: number;
  costGrowth: number;
  /** Sunlight per second per unit. */
  baseRate: number;
  /** Water each unit needs per second to work at full strength. */
  waterNeed: number;
  /** Water each unit draws from the soil per second (roots). */
  waterSupply: number;
}

export const PRODUCERS: ProducerDef[] = [
  { id: 'leaf', name: 'Leaf', description: 'Catches sunlight.', baseCost: 10, costGrowth: 1.15, baseRate: 0.6, waterNeed: 0.25, waterSupply: 0 },
  { id: 'twig', name: 'Twig', description: 'Holds more leaves out into the light.', baseCost: 120, costGrowth: 1.15, baseRate: 4, waterNeed: 0.7, waterSupply: 0 },
  { id: 'root', name: 'Root', description: 'Draws water from the soil.', baseCost: 60, costGrowth: 1.15, baseRate: 0, waterNeed: 0, waterSupply: 3 },
  { id: 'branch', name: 'Branch', description: 'The tree reaches higher and splits further.', baseCost: 2_000, costGrowth: 1.16, baseRate: 26, waterNeed: 1.8, waterSupply: 0 },
  { id: 'bough', name: 'Bough', description: 'A heavy limb that carries a whole crown.', baseCost: 40_000, costGrowth: 1.17, baseRate: 180, waterNeed: 5, waterSupply: 0 },
  { id: 'blossom', name: 'Blossom', description: 'Flowers turn light into life. Fruit follows.', baseCost: 900_000, costGrowth: 1.18, baseRate: 1_200, waterNeed: 14, waterSupply: 0 },
];

/** Water the meadow soil gives even without roots. */
export const BASE_WATER = 2;
/** Roots start to rot when water supply exceeds need × ROT_RATIO + ROT_SLACK. */
export const ROT_RATIO = 2;
export const ROT_SLACK = 6;
/** While waterlogged, one root rots every this many seconds. */
export const ROT_INTERVAL = 4;

export const PRODUCER_BY_ID: Record<ProducerId, ProducerDef> = Object.fromEntries(
  PRODUCERS.map((p) => [p.id, p]),
) as Record<ProducerId, ProducerDef>;

/** Owning this many of a producer doubles its output (each step). */
export const MILESTONES = [25, 50, 100, 150, 200, 250, 300, 400, 500];

export type Effect =
  | { kind: 'producerMult'; target: ProducerId; factor: number }
  | { kind: 'globalMult'; factor: number }
  | { kind: 'waterMult'; factor: number }
  | { kind: 'waterNeedMult'; target: ProducerId; factor: number }
  | { kind: 'rotTolerance'; factor: number }
  | { kind: 'nightBonus'; value: number }
  | { kind: 'seasonMult'; season: Season; factor: number }
  /** `target` gets +pct (e.g. 0.01 = 1%) for every `per` owned. */
  | { kind: 'synergy'; target: ProducerId; per: ProducerId; pct: number }
  | { kind: 'tapPct'; value: number }
  | { kind: 'seedMult'; factor: number }
  | { kind: 'startWith'; target: ProducerId; count: number }
  | { kind: 'keepUpgrades'; ids: string[] }
  | { kind: 'nextEra' };

export type Requirement =
  | { kind: 'owned'; target: ProducerId; count: number }
  | { kind: 'runTotal'; amount: number }
  | { kind: 'upgrade'; id: string }
  /** Seeds earned in total, over every growth: only reachable by letting the fruit fall. */
  | { kind: 'seeds'; count: number }
  /** This share of the growing species' own forest friend found (its pieces come with gifts). */
  | { kind: 'friend'; share: number }
  /** Signature upgrades found, over all species (each species has three). */
  | { kind: 'signatures'; count: number };

/** Branches of the upgrade tree. The sun & seasons line is its trunk. */
export type BranchId = 'water' | 'night' | 'leaf' | 'sun' | 'wood' | 'blossom' | 'species';

export interface UpgradeDef {
  id: string;
  /** Shown on its node in the upgrade tree. */
  icon: string;
  branch: BranchId;
  /** The node below it on its branch: it has to be bought first. */
  parent?: string;
  /** Only for trees of this species (its signature upgrades). */
  species?: SpeciesId;
  /** Signature upgrades: once bought, a genome with the same effect costs this many seeds. */
  geneCost?: number;
  name: string;
  description: string;
  /** What changes on screen — every upgrade should be visible. */
  visual: string;
  cost: number;
  requires: Requirement[];
  effects: Effect[];
}

export const UPGRADES: UpgradeDef[] = [
  { id: 'chlorophyll', icon: '🍃', branch: 'leaf', name: 'Chlorophyll', description: 'Leaves ×2', visual: 'Leaves turn a deep, rich green.', cost: 150, requires: [{ kind: 'owned', target: 'leaf', count: 5 }], effects: [{ kind: 'producerMult', target: 'leaf', factor: 2 }] },
  { id: 'sunseeker', icon: '👆', branch: 'sun', name: 'Sun-seeker', description: 'Taps gain +10% of your sunlight per second', visual: 'The tree leans toward your touch.', cost: 400, requires: [{ kind: 'runTotal', amount: 250 }], effects: [{ kind: 'tapPct', value: 0.1 }] },
  { id: 'starch', icon: '🌙', branch: 'night', name: 'Starch Reserves', description: 'Night production +10%', visual: 'The trunk glows a soft gold at night.', cost: 300, requires: [{ kind: 'runTotal', amount: 150 }], effects: [{ kind: 'nightBonus', value: 0.1 }] },
  { id: 'springflush', icon: '🌱', branch: 'sun', parent: 'sunseeker', name: 'Spring Flush', description: 'Spring production ×1.5', visual: 'A burst of fresh green every spring.', cost: 6_000, requires: [{ kind: 'owned', target: 'leaf', count: 30 }], effects: [{ kind: 'seasonMult', season: 'spring', factor: 1.5 }] },
  { id: 'sapflow', icon: '🍯', branch: 'wood', name: 'Sap Flow', description: 'Twigs ×2', visual: 'Twigs fork more often.', cost: 1_500, requires: [{ kind: 'owned', target: 'twig', count: 5 }], effects: [{ kind: 'producerMult', target: 'twig', factor: 2 }] },
  { id: 'broadleaf', icon: '🌿', branch: 'leaf', parent: 'chlorophyll', name: 'Broad Leaves', description: 'Leaves ×2', visual: 'Leaves grow wider.', cost: 4_000, requires: [{ kind: 'owned', target: 'leaf', count: 25 }], effects: [{ kind: 'producerMult', target: 'leaf', factor: 2 }] },
  { id: 'worms', icon: '🐛', branch: 'water', name: 'Earthworms', description: 'Soil holds 50% more water before roots rot', visual: 'Earthworms loosen the soil.', cost: 2_500, requires: [{ kind: 'owned', target: 'root', count: 10 }], effects: [{ kind: 'rotTolerance', factor: 1.5 }] },
  { id: 'rootfungi', icon: '🍄', branch: 'water', parent: 'worms', name: 'Mycorrhiza', description: 'Roots draw twice as much water and cope with twice as much', visual: 'Pale fungal threads weave through the soil.', cost: 12_000, requires: [{ kind: 'owned', target: 'root', count: 20 }], effects: [{ kind: 'waterMult', factor: 2 }] },
  { id: 'lignin', icon: '🥢', branch: 'wood', parent: 'sapflow', name: 'Lignin', description: 'Branches ×2', visual: 'Branches thicken and darken.', cost: 20_000, requires: [{ kind: 'owned', target: 'branch', count: 5 }], effects: [{ kind: 'producerMult', target: 'branch', factor: 2 }] },
  { id: 'dew', icon: '💧', branch: 'sun', parent: 'springflush', name: 'Morning Dew', description: 'All sunlight +25%', visual: 'Dew drops sparkle on the leaves.', cost: 60_000, requires: [{ kind: 'runTotal', amount: 30_000 }], effects: [{ kind: 'globalMult', factor: 1.25 }] },
  { id: 'fireflies', icon: '💫', branch: 'night', parent: 'starch', name: 'Fireflies', description: 'Night production +10%', visual: 'Fireflies drift through the crown at night.', cost: 150_000, requires: [{ kind: 'owned', target: 'leaf', count: 50 }], effects: [{ kind: 'nightBonus', value: 0.1 }] },
  { id: 'leaflitter', icon: '🍂', branch: 'sun', parent: 'dew', name: 'Leaf Litter', description: 'Autumn production ×1.5', visual: 'Fallen leaves feed the soil each autumn.', cost: 90_000, requires: [], effects: [{ kind: 'seasonMult', season: 'autumn', factor: 1.5 }] },
  { id: 'bark', icon: '🛡️', branch: 'wood', parent: 'lignin', name: 'Thick Bark', description: 'Boughs ×2', visual: 'The trunk widens.', cost: 300_000, requires: [{ kind: 'owned', target: 'bough', count: 5 }], effects: [{ kind: 'producerMult', target: 'bough', factor: 2 }] },
  { id: 'waxy', icon: '💎', branch: 'leaf', parent: 'broadleaf', name: 'Waxy Cuticle', description: 'Leaves ×3, Twigs ×2, Leaves need 30% less water', visual: 'Leaves gain a glossy shine.', cost: 900_000, requires: [{ kind: 'owned', target: 'leaf', count: 75 }], effects: [{ kind: 'producerMult', target: 'leaf', factor: 3 }, { kind: 'producerMult', target: 'twig', factor: 2 }, { kind: 'waterNeedMult', target: 'leaf', factor: 0.7 }] },
  { id: 'budscales', icon: '❄️', branch: 'sun', parent: 'leaflitter', name: 'Bud Scales', description: 'Winter production ×1.6', visual: 'Buds wrapped in scales wait out the frost.', cost: 700_000, requires: [{ kind: 'runTotal', amount: 300_000 }], effects: [{ kind: 'seasonMult', season: 'winter', factor: 1.6 }] },
  { id: 'nectar', icon: '🐝', branch: 'blossom', name: 'Nectar', description: 'Blossoms ×2', visual: 'Blossoms open wider.', cost: 5_000_000, requires: [{ kind: 'owned', target: 'blossom', count: 5 }], effects: [{ kind: 'producerMult', target: 'blossom', factor: 2 }] },
  { id: 'heartwood', icon: '❤️', branch: 'wood', parent: 'bark', name: 'Heartwood', description: 'Branches ×3, Boughs ×2', visual: 'The trunk grows a dark, solid core.', cost: 20_000_000, requires: [{ kind: 'owned', target: 'branch', count: 50 }], effects: [{ kind: 'producerMult', target: 'branch', factor: 3 }, { kind: 'producerMult', target: 'bough', factor: 2 }] },
  { id: 'glowfungi', icon: '💡', branch: 'water', parent: 'rootfungi', name: 'Glowing Fungi', description: 'Night production +10%', visual: 'Fungal threads glow blue in the dark.', cost: 8_000_000, requires: [{ kind: 'owned', target: 'root', count: 40 }], effects: [{ kind: 'nightBonus', value: 0.1 }] },
  { id: 'photo2', icon: '☀️', branch: 'sun', parent: 'budscales', name: 'Photosynthesis II', description: 'All sunlight ×2', visual: 'The sun shines brighter.', cost: 100_000_000, requires: [{ kind: 'runTotal', amount: 40_000_000 }], effects: [{ kind: 'globalMult', factor: 2 }] },
  { id: 'pollen', icon: '🌼', branch: 'blossom', parent: 'nectar', name: 'Pollen Clouds', description: 'Blossoms ×3', visual: 'Golden pollen drifts from the flowers.', cost: 600_000_000, requires: [{ kind: 'owned', target: 'blossom', count: 25 }], effects: [{ kind: 'producerMult', target: 'blossom', factor: 3 }] },
  { id: 'antifreeze', icon: '🌨️', branch: 'sun', parent: 'photo2', name: 'Antifreeze Sap', description: 'Winter production ×1.5', visual: 'Frost glitters on the bark but never bites.', cost: 3e8, requires: [{ kind: 'runTotal', amount: 1e8 }], effects: [{ kind: 'seasonMult', season: 'winter', factor: 1.5 }] },
  { id: 'moonleaf', icon: '🌕', branch: 'night', parent: 'fireflies', name: 'Moonlit Leaves', description: 'Night production +10%', visual: 'Leaves shimmer silver in the moonlight.', cost: 1.5e9, requires: [{ kind: 'owned', target: 'leaf', count: 100 }], effects: [{ kind: 'nightBonus', value: 0.1 }] },
  { id: 'canopy', icon: '🌳', branch: 'sun', parent: 'antifreeze', name: 'Closed Canopy', description: 'All sunlight ×3', visual: 'The crown fills in completely.', cost: 5e9, requires: [{ kind: 'runTotal', amount: 2e9 }], effects: [{ kind: 'globalMult', factor: 3 }] },

  // ---- Elder upgrades: they need seeds earned over earlier growths, so only a tree grown from
  // fallen fruit can reach them. Each makes the next growths go further.
  { id: 'elderleaf', icon: '🍁', branch: 'leaf', parent: 'waxy', name: 'Elder Leaves', description: 'Blossoms +0.5% for every Leaf', visual: 'Leaves grow larger and darker.', cost: 1.5e9, requires: [{ kind: 'seeds', count: 4 }, { kind: 'signatures', count: 1 }, { kind: 'owned', target: 'leaf', count: 60 }], effects: [{ kind: 'synergy', target: 'blossom', per: 'leaf', pct: 0.005 }] },
  { id: 'sapwood', icon: '🥤', branch: 'wood', parent: 'heartwood', name: 'Sapwood', description: 'Blossoms +1% for every Twig', visual: 'Twigs and trunk thicken with rising sap.', cost: 5e9, requires: [{ kind: 'seeds', count: 7 }, { kind: 'signatures', count: 2 }, { kind: 'owned', target: 'twig', count: 60 }], effects: [{ kind: 'synergy', target: 'blossom', per: 'twig', pct: 0.01 }] },
  { id: 'crownshy', icon: '🙈', branch: 'wood', parent: 'sapwood', name: 'Crown Shyness', description: 'Blossoms +1% for every Branch', visual: 'Branches reach out wider.', cost: 1.2e10, requires: [{ kind: 'seeds', count: 10 }, { kind: 'signatures', count: 3 }, { kind: 'owned', target: 'branch', count: 60 }], effects: [{ kind: 'synergy', target: 'blossom', per: 'branch', pct: 0.01 }] },
  { id: 'buttress', icon: '🏛️', branch: 'wood', parent: 'crownshy', name: 'Buttress Roots', description: 'Blossoms +1.5% for every Bough, roots draw and cope with +50% water', visual: 'The trunk flares wide where it meets the ground.', cost: 4e10, requires: [{ kind: 'seeds', count: 14 }, { kind: 'signatures', count: 4 }, { kind: 'owned', target: 'bough', count: 50 }], effects: [{ kind: 'synergy', target: 'blossom', per: 'bough', pct: 0.015 }, { kind: 'waterMult', factor: 1.5 }] },
  { id: 'solstice', icon: '🌗', branch: 'sun', parent: 'canopy', name: 'Solstice', description: 'Summer and winter production ×1.5', visual: 'The sun shines bigger in summer and winter.', cost: 6e10, requires: [{ kind: 'seeds', count: 16 }, { kind: 'signatures', count: 5 }], effects: [{ kind: 'seasonMult', season: 'summer', factor: 1.5 }, { kind: 'seasonMult', season: 'winter', factor: 1.5 }] },
  { id: 'orchard', icon: '🌸', branch: 'blossom', parent: 'pollen', name: 'Orchard Memory', description: 'Blossoms ×4', visual: 'Blossoms open wide.', cost: 1e11, requires: [{ kind: 'seeds', count: 20 }, { kind: 'signatures', count: 6 }, { kind: 'owned', target: 'blossom', count: 40 }], effects: [{ kind: 'producerMult', target: 'blossom', factor: 4 }] },
  { id: 'mastyear', icon: '🍎', branch: 'blossom', parent: 'orchard', name: 'Mast Year', description: 'Seeds from fallen fruit ×1.5', visual: 'The tree can hang heavy with even more fruit.', cost: 1.5e11, requires: [{ kind: 'seeds', count: 24 }, { kind: 'signatures', count: 7 }], effects: [{ kind: 'seedMult', factor: 1.5 }] },
  { id: 'photo3', icon: '🌞', branch: 'sun', parent: 'solstice', name: 'Photosynthesis III', description: 'All sunlight ×3', visual: 'The sun blazes bigger over the meadow.', cost: 2.5e11, requires: [{ kind: 'seeds', count: 28 }, { kind: 'signatures', count: 8 }], effects: [{ kind: 'globalMult', factor: 3 }] },
  { id: 'aurora', icon: '🌌', branch: 'night', parent: 'moonleaf', name: 'Northern Lights', description: 'Night production +10%', visual: 'Ribbons of green light ripple across the night sky.', cost: 4e11, requires: [{ kind: 'seeds', count: 34 }, { kind: 'signatures', count: 12 }], effects: [{ kind: 'nightBonus', value: 0.1 }] },
  { id: 'emergent', icon: '🔆', branch: 'sun', parent: 'photo3', name: 'Emergent Crown', description: 'All sunlight ×2.5', visual: 'The crown grows denser than ever.', cost: 2e12, requires: [{ kind: 'seeds', count: 40 }, { kind: 'signatures', count: 14 }], effects: [{ kind: 'globalMult', factor: 2.5 }] },
  { id: 'oldgrowth', icon: '🗿', branch: 'sun', parent: 'emergent', name: 'Old Growth', description: 'All sunlight ×4', visual: 'Moss settles on the ancient bark.', cost: 1e13, requires: [{ kind: 'seeds', count: 50 }, { kind: 'signatures', count: 17 }], effects: [{ kind: 'globalMult', factor: 4 }] },
  { id: 'heartwild', icon: '💛', branch: 'sun', parent: 'oldgrowth', name: 'Heart of the Wild', description: 'All sunlight ×5', visual: 'Golden motes rise from the blossoms.', cost: 1e14, requires: [{ kind: 'seeds', count: 65 }, { kind: 'signatures', count: 21 }], effects: [{ kind: 'globalMult', factor: 5 }] },

  // ---- Signature upgrades: each species has three, only while a tree of that species grows. Once
  // bought, the Genome offers the same effect for every tree, whatever its species.
  { id: 'graft', icon: '✂️', branch: 'species', species: 'apple', geneCost: 20, name: 'Grafting', description: 'Blossoms ×2, Twigs ×3', visual: 'Blossoms open fuller.', cost: 1e9, requires: [], effects: [{ kind: 'producerMult', target: 'blossom', factor: 2 }, { kind: 'producerMult', target: 'twig', factor: 3 }] },
  { id: 'bumpercrop', icon: '🍏', branch: 'species', species: 'apple', parent: 'graft', geneCost: 60, name: 'Bumper Crop', description: 'Seeds from fallen fruit ×1.5', visual: 'Apples grow big and plentiful.', cost: 1e11, requires: [{ kind: 'friend', share: 1 / 3 }], effects: [{ kind: 'seedMult', factor: 1.5 }] },
  { id: 'oldorchard', icon: '🏡', branch: 'species', species: 'apple', parent: 'bumpercrop', geneCost: 180, name: 'Old Orchard', description: 'All sunlight ×2, seeds from fallen fruit ×1.2', visual: 'The trunk grows thick and gnarled.', cost: 1e13, requires: [{ kind: 'friend', share: 1 }], effects: [{ kind: 'globalMult', factor: 2 }, { kind: 'seedMult', factor: 1.2 }] },

  { id: 'hanami', icon: '🏮', branch: 'species', species: 'cherry', geneCost: 20, name: 'Hanami', description: 'Spring production ×3', visual: 'Spring blossoms cover the whole crown.', cost: 1e9, requires: [], effects: [{ kind: 'seasonMult', season: 'spring', factor: 3 }] },
  { id: 'doublebloom', icon: '💮', branch: 'species', species: 'cherry', parent: 'hanami', geneCost: 60, name: 'Double Blossoms', description: 'Blossoms ×3', visual: 'Every blossom has twice the petals.', cost: 1e11, requires: [{ kind: 'friend', share: 1 / 3 }], effects: [{ kind: 'producerMult', target: 'blossom', factor: 3 }] },
  { id: 'petalstorm', icon: '🌬️', branch: 'species', species: 'cherry', parent: 'doublebloom', geneCost: 180, name: 'Petal Storm', description: 'All sunlight ×2, taps +10% of your sunlight per second', visual: 'Petals swirl in the wind.', cost: 1e13, requires: [{ kind: 'friend', share: 1 }], effects: [{ kind: 'globalMult', factor: 2 }, { kind: 'tapPct', value: 0.1 }] },

  { id: 'mightybough', icon: '💪', branch: 'species', species: 'oak', geneCost: 20, name: 'Mighty Boughs', description: 'Boughs ×5, Branches ×3', visual: 'Boughs grow massive.', cost: 1e9, requires: [], effects: [{ kind: 'producerMult', target: 'bough', factor: 5 }, { kind: 'producerMult', target: 'branch', factor: 3 }] },
  { id: 'acornmast', icon: '🌰', branch: 'species', species: 'oak', parent: 'mightybough', geneCost: 60, name: 'Acorn Mast', description: 'Blossoms +2% for every Bough', visual: 'Acorns crowd every twig.', cost: 1e11, requires: [{ kind: 'friend', share: 1 / 3 }], effects: [{ kind: 'synergy', target: 'blossom', per: 'bough', pct: 0.02 }] },
  { id: 'kingoak', icon: '👑', branch: 'species', species: 'oak', parent: 'acornmast', geneCost: 180, name: 'Thousand-Year Oak', description: 'All sunlight ×2, roots draw and cope with +50% water', visual: 'The crown spreads wider than ever.', cost: 1e13, requires: [{ kind: 'friend', share: 1 }], effects: [{ kind: 'globalMult', factor: 2 }, { kind: 'waterMult', factor: 1.5 }] },

  { id: 'riverbank', icon: '🏞️', branch: 'species', species: 'willow', geneCost: 20, name: 'Riverbank', description: 'Leaves ×3, roots draw and cope with ×2 water', visual: 'Leaves grow long and silvery underneath.', cost: 1e9, requires: [], effects: [{ kind: 'producerMult', target: 'leaf', factor: 3 }, { kind: 'waterMult', factor: 2 }] },
  { id: 'catkins', icon: '🌾', branch: 'species', species: 'willow', parent: 'riverbank', geneCost: 60, name: 'Catkins', description: 'Blossoms ×3 and need half as much water', visual: 'Fluffy catkins hang from every twig.', cost: 1e11, requires: [{ kind: 'friend', share: 1 / 3 }], effects: [{ kind: 'producerMult', target: 'blossom', factor: 3 }, { kind: 'waterNeedMult', target: 'blossom', factor: 0.5 }] },
  { id: 'weepingmoon', icon: '🌘', branch: 'species', species: 'willow', parent: 'catkins', geneCost: 180, name: 'Weeping Moon', description: 'All sunlight ×2, night production +20%', visual: 'Long branches sweep the grass.', cost: 1e13, requires: [{ kind: 'friend', share: 1 }], effects: [{ kind: 'globalMult', factor: 2 }, { kind: 'nightBonus', value: 0.2 }] },

  { id: 'resin', icon: '🕯️', branch: 'species', species: 'pine', geneCost: 20, name: 'Resin', description: 'Leaves ×4, Twigs ×3', visual: 'Needles grow dense and dark.', cost: 1e9, requires: [], effects: [{ kind: 'producerMult', target: 'leaf', factor: 4 }, { kind: 'producerMult', target: 'twig', factor: 3 }] },
  { id: 'snowbound', icon: '☃️', branch: 'species', species: 'pine', parent: 'resin', geneCost: 60, name: 'Snowbound', description: 'Winter production ×3', visual: 'Cones ripen even in snow.', cost: 1e11, requires: [{ kind: 'friend', share: 1 / 3 }], effects: [{ kind: 'seasonMult', season: 'winter', factor: 3 }] },
  { id: 'ancientpine', icon: '🏔️', branch: 'species', species: 'pine', parent: 'snowbound', geneCost: 180, name: 'Ancient Pine', description: 'All sunlight ×2, winter production ×1.5', visual: 'The pine grows tall and stately.', cost: 1e13, requires: [{ kind: 'friend', share: 1 }], effects: [{ kind: 'globalMult', factor: 2 }, { kind: 'seasonMult', season: 'winter', factor: 1.5 }] },

  { id: 'silverleaf', icon: '🥈', branch: 'species', species: 'olive', geneCost: 20, name: 'Silver Leaves', description: 'Leaves ×3 and need half as much water, Boughs ×2', visual: 'Leaves flash silver underneath.', cost: 1e9, requires: [], effects: [{ kind: 'producerMult', target: 'leaf', factor: 3 }, { kind: 'waterNeedMult', target: 'leaf', factor: 0.5 }, { kind: 'producerMult', target: 'bough', factor: 2 }] },
  { id: 'olivepress', icon: '🫒', branch: 'species', species: 'olive', parent: 'silverleaf', geneCost: 60, name: 'Olive Press', description: 'Summer production ×3', visual: 'Olives hang thick and glossy.', cost: 1e11, requires: [{ kind: 'friend', share: 1 / 3 }], effects: [{ kind: 'seasonMult', season: 'summer', factor: 3 }] },
  { id: 'ancientgrove', icon: '🏺', branch: 'species', species: 'olive', parent: 'olivepress', geneCost: 180, name: 'Ancient Grove', description: 'All sunlight ×2, Twigs ×3', visual: 'The trunk twists into ancient knots.', cost: 1e13, requires: [{ kind: 'friend', share: 1 }], effects: [{ kind: 'globalMult', factor: 2 }, { kind: 'producerMult', target: 'twig', factor: 3 }] },

  { id: 'touchmenot', icon: '🤲', branch: 'species', species: 'mimosa', geneCost: 20, name: 'Touch-Me-Not', description: 'Leaves ×3, taps +5% of your sunlight per second', visual: 'Leaves flinch shut when you tap the tree.', cost: 1e9, requires: [], effects: [{ kind: 'producerMult', target: 'leaf', factor: 3 }, { kind: 'tapPct', value: 0.05 }] },
  { id: 'powderpuff', icon: '🎀', branch: 'species', species: 'mimosa', parent: 'touchmenot', geneCost: 60, name: 'Powder Puffs', description: 'Blossoms ×3', visual: 'The pink powder puffs fluff up bigger.', cost: 1e11, requires: [{ kind: 'friend', share: 1 / 3 }], effects: [{ kind: 'producerMult', target: 'blossom', factor: 3 }] },
  { id: 'silktree', icon: '🧣', branch: 'species', species: 'mimosa', parent: 'powderpuff', geneCost: 180, name: 'Silk Tree', description: 'All sunlight ×2, Blossoms ×2', visual: 'The crown spreads like a silk parasol.', cost: 1e13, requires: [{ kind: 'friend', share: 1 }], effects: [{ kind: 'globalMult', factor: 2 }, { kind: 'producerMult', target: 'blossom', factor: 2 }] },
];

export const UPGRADE_BY_ID: Record<string, UpgradeDef> = Object.fromEntries(UPGRADES.map((u) => [u.id, u]));

export interface TraitDef {
  id: string;
  /** A genome inherited from a species' signature upgrade (shown once that upgrade was bought). */
  inherits?: string;
  name: string;
  description: string;
  visual: string;
  cost: number;
  requires: string[];
  /** Also needs genomes inherited from this many different species. */
  geneSpecies?: number;
  /** Also needs every species' signature upgrades found (each takes about a day, with its friend). */
  allSignatures?: boolean;
  effects: Effect[];
}

export const TRAITS: TraitDef[] = [
  { id: 'hardy', name: 'Hardy Seed', description: 'Start every growth with 5 Leaves and 2 Twigs, this one included', visual: 'Sprouts start greener.', cost: 1, requires: [], effects: [{ kind: 'startWith', target: 'leaf', count: 5 }, { kind: 'startWith', target: 'twig', count: 2 }] },
  { id: 'cherry', name: 'Cherry Blossom', description: 'Blossoms ×3. Unlocks the Cherry tree', visual: 'Pink blossoms to choose in Look.', cost: 2, requires: [], effects: [{ kind: 'producerMult', target: 'blossom', factor: 3 }] },
  { id: 'weeping', name: 'Weeping Willow', description: 'Twigs ×3. Unlocks the Willow tree', visual: 'Weeping branches to choose in Look.', cost: 3, requires: [], effects: [{ kind: 'producerMult', target: 'twig', factor: 3 }] },
  { id: 'spreading', name: 'Spreading Oak', description: 'Branches ×3. Unlocks the Oak tree', visual: 'A wide crown to choose in Look.', cost: 3, requires: [], effects: [{ kind: 'producerMult', target: 'branch', factor: 3 }] },
  { id: 'memory', name: 'Seed Memory', description: 'Chlorophyll, Sun-seeker and Sap Flow right away, and kept after the fruit falls', visual: 'The new sprout already knows the sun.', cost: 4, requires: ['hardy'], effects: [{ kind: 'keepUpgrades', ids: ['chlorophyll', 'sunseeker', 'sapflow'] }] },
  { id: 'moonflower', name: 'Moonflower', description: 'Night production +15%', visual: 'Blossoms glow white at night.', cost: 4, requires: [], effects: [{ kind: 'nightBonus', value: 0.15 }] },
  { id: 'taproot', name: 'Deep Taproot', description: 'Roots draw twice as much water and cope with twice as much', visual: 'A long taproot plunges down to the groundwater.', cost: 5, requires: [], effects: [{ kind: 'waterMult', factor: 2 }] },
  { id: 'needles', name: 'Pine Needles', description: 'Leaves ×5 and need half as much water. Unlocks the Pine tree', visual: 'Needles to choose in Look.', cost: 6, requires: ['weeping'], effects: [{ kind: 'producerMult', target: 'leaf', factor: 5 }, { kind: 'waterNeedMult', target: 'leaf', factor: 0.5 }] },
  { id: 'fruitful', name: 'Fruitful', description: 'Seeds from fallen fruit ×1.5', visual: 'Fruit ripens to gold.', cost: 8, requires: ['cherry'], effects: [{ kind: 'seedMult', factor: 1.5 }] },
  { id: 'olivebranch', name: 'Olive Branch', description: 'Everything needs 20% less water. Unlocks the Olive tree', visual: 'Slender leaves to choose in Look.', cost: 7, requires: ['taproot'], effects: (['leaf', 'twig', 'branch', 'bough', 'blossom'] as const).map((target) => ({ kind: 'waterNeedMult' as const, target, factor: 0.8 })) },
  { id: 'sensitive', name: 'Sensitive Leaves', description: 'Leaves ×3. Unlocks the Mimosa tree, which folds its leaves at night', visual: 'Feathery leaves to choose in Look.', cost: 7, requires: ['moonflower'], effects: [{ kind: 'producerMult', target: 'leaf', factor: 3 }] },
  { id: 'evergreen', name: 'Evergreen', description: 'All sunlight ×2, winter production ×2', visual: 'Leaves keep a silver-green sheen and stay on through winter.', cost: 12, requires: ['needles', 'spreading'], effects: [{ kind: 'globalMult', factor: 2 }, { kind: 'seasonMult', season: 'winter', factor: 2 }] },
  { id: 'scatter', name: 'Scatter Seeds', description: 'Your seeds take root in the meadow. Needs all three signature upgrades of every kind of tree, and a genome inherited from each. Begins the next era.', visual: 'Young seedlings sprout around your tree.', cost: 30, requires: ['evergreen', 'fruitful', 'taproot'], geneSpecies: 7, allSignatures: true, effects: [{ kind: 'nextEra' }] },
];

/** Genomes inherited from signature upgrades: the same effect, for every tree of any species. */
for (const u of UPGRADES) {
  if (!u.species || !u.geneCost) continue;
  TRAITS.push({ id: geneId(u.id), inherits: u.id, name: u.name, description: `${u.description}, for every tree`, visual: u.visual, cost: u.geneCost, requires: [], effects: u.effects });
}

export function geneId(upgradeId: string): string {
  return `gene_${upgradeId}`;
}

export const TRAIT_BY_ID: Record<string, TraitDef> = Object.fromEntries(TRAITS.map((t) => [t.id, t]));

/**
 * Seeds from a growth: floor(cbrt(runTotal / SEED_BASE)). The cube root means one tree left to grow
 * for a long time yields ever fewer extra seeds; letting the fruit fall and growing stronger trees is
 * the way to many seeds.
 */
export const SEED_BASE = 1.5e7;
/** Each seed ever earned adds this much to global production. */
export const SEED_BONUS = 0.02;
