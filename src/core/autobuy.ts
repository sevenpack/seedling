// "Best value" = the purchase that has paid for itself soonest, counting from now: the time to save
// up for it plus the time its extra sunlight takes to earn its cost back. Gains are averaged over a
// year of seasons, days and nights (so night and season upgrades count too). A cheap item you can
// buy now beats a slightly better one you would have to wait a long time for.
// Used by the developer auto-buyer and the best-value highlight.
import { PRODUCERS, type ProducerId } from './content/era1';
import { availableUpgrades, averageRate, buyProducer, buyUpgrade, producerGain, producerVisible, quote, upgradeGain, type Gain } from './economy';
import type { GameState } from './state';

interface Scored {
  cost: number;
  /** Seconds for the extra sunlight to earn back the cost. */
  payback: number;
  /** Seconds of saving before it can be bought (0 if affordable now). */
  wait: number;
}
export type Purchase = ({ kind: 'producer'; id: ProducerId } | { kind: 'upgrade'; id: string }) & Scored;

/** Seconds until a purchase has paid for itself, counted from now. */
export const purchaseScore = (p: Scored) => p.wait + p.payback;

/** Extra sunlight per second averaged over a whole year (seasons, day and night). */
export const averageGain = (g: Gain) => g.avg;

/** The purchase that pays for itself soonest, or null if nothing adds sunlight. Never one that rots roots. */
export function bestPurchase(state: GameState, countWait = true, affordableOnly = false): Purchase | null {
  const rate = averageRate(state);
  // Before there is any income, waiting can't be estimated: compare paybacks alone.
  const waitFor = (cost: number) => (countWait && rate > 0 ? Math.max(0, cost - state.sunlight) / rate : 0);
  let best: Purchase | null = null;
  const consider = (p: Purchase) => {
    if (affordableOnly && p.cost > state.sunlight) return;
    if (!best || purchaseScore(p) < purchaseScore(best)) best = p;
  };
  for (const def of PRODUCERS) {
    if (!producerVisible(state, def)) continue;
    const g = producerGain(state, def.id, 1);
    const gain = averageGain(g);
    if (g.soaks || gain <= 0) continue;
    const cost = quote(state, def.id, 1).cost;
    consider({ kind: 'producer', id: def.id, cost, payback: cost / gain, wait: waitFor(cost) });
  }
  for (const u of availableUpgrades(state)) {
    const g = upgradeGain(state, u.id);
    const gain = averageGain(g);
    if (g.soaks || gain <= 0) continue;
    consider({ kind: 'upgrade', id: u.id, cost: u.cost, payback: u.cost / gain, wait: waitFor(u.cost) });
  }
  return best;
}

/**
 * Buy the best-value item whenever it is affordable, repeatedly. Saves up only when waiting for an
 * expensive item still pays off sooner than anything affordable now. Returns the number bought.
 */
export function autoBuy(state: GameState, limit = 50, countWait = true): number {
  let bought = 0;
  while (bought < limit) {
    const p = bestPurchase(state, countWait);
    if (!p || state.sunlight < p.cost) break;
    const ok = p.kind === 'producer' ? buyProducer(state, p.id, 1) : buyUpgrade(state, p.id);
    if (!ok) break;
    bought++;
  }
  return bought;
}

/**
 * The ant colony: buys the best value among what is affordable right now, repeatedly, and never
 * saves up for anything (so with a big income it keeps buying instead of waiting for one large
 * upgrade). Returns the number bought.
 */
export function antBuy(state: GameState, limit = 50): number {
  let bought = 0;
  while (bought < limit) {
    const p = bestPurchase(state, false, true);
    if (!p) break;
    const ok = p.kind === 'producer' ? buyProducer(state, p.id, 1) : buyUpgrade(state, p.id);
    if (!ok) break;
    bought++;
  }
  return bought;
}
