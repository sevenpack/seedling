import { advance } from './economy';
import { settleAfterAway, tickEvents, type Rng, type TickReport } from './events';
import type { GameState } from './state';

/** Gaps shorter than this are normal play (frame hitches); longer ones count as time away. */
export const AWAY_THRESHOLD_S = 60;

export interface CatchUp extends TickReport {
  seconds: number;
  gained: number;
  /** True when the gap is long enough to greet the player with a summary. */
  wasAway: boolean;
}

/**
 * Bring the state up to `now`.
 * - Open play: events and root rot tick along with production.
 * - Time away: no events happen. Any soaked roots rot first, then the full time is credited, uncapped:
 *   there is nothing to sell, so there is no reason to punish being away.
 */
export function catchUp(state: GameState, now: number, rng: Rng = Math.random): CatchUp {
  const seconds = Math.max(0, (now - state.lastTick) / 1000);
  state.lastTick = now;
  const wasAway = seconds >= AWAY_THRESHOLD_S;
  if (wasAway) {
    const rotted = settleAfterAway(state);
    const gained = advance(state, seconds);
    return { seconds, gained, wasAway, started: null, ended: null, rotted };
  }
  const report = tickEvents(state, seconds, rng);
  const gained = advance(state, seconds);
  return { seconds, gained, wasAway, ...report };
}
