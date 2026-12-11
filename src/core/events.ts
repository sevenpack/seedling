import { ROT_INTERVAL } from './content/era1';
import { ANT_HELP_SECONDS, BEE_REWARD_SECONDS, DRAIN_COST_SECONDS, EVENTS, EVENT_GAP_MIN, EVENT_GAP_RANGE, type EventId } from './content/events';
import { daylightRate, earn, waterlogged } from './economy';
import { seasonAt } from './seasons';
import type { GameState } from './state';

export type Rng = () => number;

export interface TickReport {
  started: EventId | null;
  ended: EventId | null;
  rotted: number;
}

function eligible(state: GameState, id: EventId): boolean {
  const p = state.producers;
  switch (id) {
    case 'rain':
      return p.root >= 3;
    case 'heat':
      // Heatwaves only come in summer.
      return p.leaf >= 10 && p.root >= 3 && seasonAt(state.playTime).season === 'summer';
    case 'bee':
      return p.leaf >= 3;
    case 'ant':
      // Once there is a little to buy, and not while the colony is already at work.
      return p.leaf >= 10 && p.twig >= 3 && state.helperLeft <= 0;
  }
}

export function pickEvent(state: GameState, rng: Rng): EventId | null {
  const options = (Object.keys(EVENTS) as EventId[]).filter((id) => eligible(state, id));
  const total = options.reduce((sum, id) => sum + EVENTS[id].weight, 0);
  if (total === 0) return null;
  let r = rng() * total;
  for (const id of options) {
    r -= EVENTS[id].weight;
    if (r < 0) return id;
  }
  return options[options.length - 1];
}

export function startEvent(state: GameState, id: EventId): void {
  state.event = { id, remaining: EVENTS[id].duration, drained: false };
}

function canRot(state: GameState): boolean {
  return !(state.event?.id === 'rain' && state.event.drained) && waterlogged(state);
}

/** Advance events and root rot for `dt` seconds of open play. */
export function tickEvents(state: GameState, dt: number, rng: Rng): TickReport {
  const report: TickReport = { started: null, ended: null, rotted: 0 };
  // The ant colony works only while the game is open.
  if (state.helperLeft > 0) state.helperLeft = Math.max(0, state.helperLeft - dt);

  if (state.event) {
    state.event.remaining -= dt;
    if (state.event.remaining <= 0) {
      report.ended = state.event.id;
      state.event = null;
      state.nextEventIn = EVENT_GAP_MIN + rng() * EVENT_GAP_RANGE;
    }
  } else {
    state.nextEventIn -= dt;
    if (state.nextEventIn <= 0) {
      const id = pickEvent(state, rng);
      if (id) {
        startEvent(state, id);
        report.started = id;
      } else {
        state.nextEventIn = 30;
      }
    }
  }

  if (canRot(state)) {
    state.rotProgress += dt / ROT_INTERVAL;
    while (state.rotProgress >= 1 && state.producers.root > 0 && canRot(state)) {
      state.rotProgress -= 1;
      state.producers.root--;
      state.rootsRotted++;
      report.rotted++;
    }
    if (!canRot(state)) state.rotProgress = 0;
  } else {
    state.rotProgress = 0;
  }
  return report;
}

/** After time away: weather has passed, and any soaked roots have rotted until the soil is healthy. */
export function settleAfterAway(state: GameState): number {
  state.event = null;
  state.rotProgress = 0;
  let rotted = 0;
  while (state.producers.root > 0 && waterlogged(state)) {
    state.producers.root--;
    rotted++;
  }
  state.rootsRotted += rotted;
  return rotted;
}

export function drainCost(state: GameState): number {
  return Math.max(30, daylightRate(state) * DRAIN_COST_SECONDS);
}

/** Pay sunlight to dig drainage channels: no roots rot for the rest of this rain. */
export function digDrainage(state: GameState): boolean {
  const ev = state.event;
  if (!ev || ev.id !== 'rain' || ev.drained) return false;
  const cost = drainCost(state);
  if (state.sunlight < cost) return false;
  state.sunlight -= cost;
  ev.drained = true;
  state.rotProgress = 0;
  return true;
}

export function beeReward(state: GameState): number {
  return Math.max(25, daylightRate(state) * BEE_REWARD_SECONDS);
}

export function catchBee(state: GameState): number {
  if (state.event?.id !== 'bee') return 0;
  const reward = beeReward(state);
  earn(state, reward);
  state.beesCaught++;
  state.event.remaining = 0;
  return reward;
}

/** Tap the ant: its colony buys the best-value growth for you for the next 5 minutes of play. */
export function catchAnt(state: GameState): boolean {
  // Once caught it leaves at the next tick: a second tap meanwhile brings nothing more.
  if (state.event?.id !== 'ant' || state.event.remaining <= 0) return false;
  state.helperLeft += ANT_HELP_SECONDS;
  state.antsCaught++;
  state.event.remaining = 0;
  return true;
}
