// Balance simulator: a greedy bot plays Era 1 and reports pacing.
// Run with: npm run sim  (optional args: prestige threshold factor, check-in interval seconds)
import { PRODUCERS, TRAITS, UPGRADES, UPGRADE_BY_ID, type ProducerId } from '../src/core/content/era1';
import { plant, unlockedSpecies } from '../src/core/species';
import {
  advance,
  availableUpgrades,
  buyProducer,
  buyUpgrade,
  producerVisible,
  quote,
  tap,
  averageRate,
} from '../src/core/economy';
import { formatDuration, formatNumber } from '../src/core/format';
import { buyTrait, prestige, seedsForRun, traitAvailable } from '../src/core/prestige';
import { openGift, placePiece, updateGifts } from '../src/core/animals';
import { createInitialState, type GameState } from '../src/core/state';

const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const PRESTIGE_FACTOR = Number(args[0] ?? 1); // prestige when gain >= factor * lifetime seeds
const CHECK_IN = Number(args[1] ?? 15); // seconds between bot decisions (bigger = lazier player)
const TAP_SECONDS = 60; // bot taps 4×/s for the first minute of every growth
const MAX_TIME = 60 * 86400;
/** --nights: a player who starts at 9 am and sleeps, with no check-ins from midnight to 8 am. */
const NIGHTS = process.argv.includes('--nights');
const awake = (t: number) => !NIGHTS || (t + 9 * 3600) % 86400 >= 8 * 3600;

type Option = { kind: 'producer'; id: ProducerId } | { kind: 'upgrade'; id: string };

function rateAfter(state: GameState, opt: Option): number {
  const clone: GameState = structuredClone(state);
  clone.sunlight = Infinity;
  if (opt.kind === 'producer') clone.producers[opt.id]++;
  else clone.upgrades.push(opt.id);
  return averageRate(clone);
}

function bestOption(state: GameState): { opt: Option; cost: number } | null {
  const rate = averageRate(state);
  let best: { opt: Option; cost: number; score: number } | null = null;
  const consider = (opt: Option, cost: number) => {
    const gain = rateAfter(state, opt) - rate;
    if (gain <= 0) return;
    const wait = Math.max(0, cost - state.sunlight) / Math.max(rate, 1e-9);
    const score = cost / gain + wait;
    if (!best || score < best.score) best = { opt, cost, score };
  };
  for (const p of PRODUCERS) if (producerVisible(state, p)) consider({ kind: 'producer', id: p.id }, quote(state, p.id, 1).cost);
  for (const u of availableUpgrades(state)) consider({ kind: 'upgrade', id: u.id }, u.cost);
  return best;
}

function spend(state: GameState, log: (msg: string) => void, t: number) {
  // Cheap utility upgrade the greedy scorer can't value (tap power).
  if (state.upgrades.indexOf('sunseeker') < 0 && availableUpgrades(state).some((u) => u.id === 'sunseeker') && state.sunlight >= 400) {
    buyUpgrade(state, 'sunseeker');
  }
  // More seeds per growth: the scorer only values sunlight, so buy it as soon as it's affordable.
  const mast = availableUpgrades(state).find((u) => u.effects.some((e) => e.kind === 'seedMult'));
  if (mast && state.sunlight >= mast.cost) {
    buyUpgrade(state, mast.id);
    log(`  ${formatDuration(t).padStart(8)}  upgrade ${mast.id}`);
  }
  for (let guard = 0; guard < 10_000; guard++) {
    const b = bestOption(state);
    if (!b || b.cost > state.sunlight) return;
    if (b.opt.kind === 'producer') {
      const before = state.producers[b.opt.id];
      buyProducer(state, b.opt.id, 1);
      if (before === 0) log(`  ${formatDuration(t).padStart(8)}  first ${b.opt.id}`);
    } else {
      buyUpgrade(state, b.opt.id);
      log(`  ${formatDuration(t).padStart(8)}  upgrade ${b.opt.id}`);
    }
  }
}

function buyTraits(state: GameState): string[] {
  const bought: string[] = [];
  for (;;) {
    const options = TRAITS.filter((t) => traitAvailable(state, t) && t.cost <= state.seeds).sort((a, b) => a.cost - b.cost);
    if (options.length === 0) return bought;
    buyTrait(state, options[0].id);
    bought.push(options[0].id);
  }
}

/**
 * Stay with a species until its three signature upgrades are found (that takes its friend, so about a
 * day), then plant the next unlocked species that still has some to find.
 */
function chooseSpecies(state: GameState): string | null {
  const left = (id: string) => UPGRADES.filter((u) => u.species === id && !state.discovered.includes(u.id)).length;
  const open = unlockedSpecies(state);
  const stay = left(state.species) > 0 && open.some((sp) => sp.id === state.species);
  const next = stay ? null : open.find((sp) => left(sp.id) > 0) ?? null;
  plant(state, next ? next.id : state.species);
  return next ? next.id : null;
}

/** Open every gift that can be opened and put all pieces in place right away. */
let giftSeed = 7;
const giftRng = () => ((giftSeed = (giftSeed * 16807) % 2147483647) / 2147483647);
function handleGifts(state: GameState, t: number) {
  updateGifts(state, t * 1000);
  while (state.gifts > 0) {
    const g = openGift(state, giftRng);
    if (!g) return;
    for (const p of g.pieces) placePiece(state, p.animal, p.index);
  }
}

const state = createInitialState(0);
let t = 0;
let runStartT = 0;
let run = 1;
const verboseRun = (msg: string) => run === 1 && console.log(msg);
/** When each species was first planted and when its last signature upgrade was found. */
const speciesLog = new Map<string, { from: number; done?: number }>([[state.species, { from: 0 }]]);
const noteSpecies = () => {
  for (const [id, e] of speciesLog) if (e.done === undefined && UPGRADES.filter((u) => u.species === id).every((u) => state.discovered.includes(u.id))) e.done = t;
};

console.log(`Prestige factor ${PRESTIGE_FACTOR}, check-in every ${CHECK_IN}s${NIGHTS ? ', no check-ins 8 hours a night' : ''}\n`);
console.log('First growth timeline:');

while (t < MAX_TIME && state.era < 2) {
  const runT = t - runStartT;
  const isAwake = awake(t);
  if (isAwake && runT < TAP_SECONDS) {
    for (let i = 0; i < 4 * CHECK_IN && i < 4 * (TAP_SECONDS - runT); i++) tap(state);
  }
  advance(state, CHECK_IN);
  t += CHECK_IN;
  if (!isAwake) continue;
  handleGifts(state, t);
  spend(state, verboseRun, t - runStartT);
  noteSpecies();

  const gain = seedsForRun(state);
  // Don't reset while the run is still accelerating fast; prestige at a sensible gain.
  if (gain >= Math.max(3, Math.ceil(state.seedsLifetime * PRESTIGE_FACTOR))) {
    const dur = t - runStartT;
    const owned = PRODUCERS.map((p) => `${p.id[0]}${state.producers[p.id]}`).join(' ');
    const elder = state.upgrades.filter((id) => UPGRADE_BY_ID[id]?.requires.some((r) => r.kind === 'seeds'));
    const grew = state.species;
    prestige(state, t * 1000, 1);
    const traits = buyTraits(state);
    const sp = chooseSpecies(state);
    if (sp) {
      traits.push(`→ ${sp}`);
      if (!speciesLog.has(sp)) speciesLog.set(sp, { from: t });
    }
    console.log(
      `${run === 1 ? '\nRuns:\n' : ''}run ${String(run).padStart(2)} ${grew.padEnd(6)} ${formatDuration(dur).padStart(8)}  +${String(gain).padStart(4)} seeds (lifetime ${String(state.seedsLifetime).padStart(4)})  total ${formatDuration(t).padStart(8)}  [${owned}]  traits: ${traits.join(', ') || '-'}  elder ${elder.length}  found ${state.discovered.length}/${UPGRADES.filter((u) => u.species).length}`,
    );
    run++;
    runStartT = t;
  }
}

console.log(`\nEra 1 ${state.era >= 2 ? 'completed' : 'NOT completed'} after ${formatDuration(t)} of simulated play, ${state.prestiges} prestiges.`);
console.log(`Lifetime sunlight ${formatNumber(state.lifetimeTotal)}, seeds earned ${state.seedsLifetime}.`);
console.log('\nSpecies (planted → all three signature upgrades found):');
for (const [id, e] of speciesLog) console.log(`  ${id.padEnd(7)} ${formatDuration(e.from).padStart(8)} → ${e.done === undefined ? 'not yet' : `${formatDuration(e.done)}  (${formatDuration(e.done - e.from)})`}`);
