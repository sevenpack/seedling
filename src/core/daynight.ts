// The day/night cycle runs on game time (state.playTime), which also advances while you're away.
// Times are seconds into a 12-minute cycle.

export const CYCLE = 720;
export const DAY_END = 420; // 7 min of full day
export const DUSK_END = 480; // 1 min of dusk
export const NIGHT_END = 660; // 3 min of night, then 1 min of dawn
/** Share of normal sunlight production during the night before any upgrades. */
export const NIGHT_BASE = 0.15;

const RAMP = DUSK_END - DAY_END;
/** Integral of daylight over one full cycle. */
const CYCLE_DAYLIGHT = DAY_END + RAMP / 2 + (CYCLE - NIGHT_END) / 2;
/** Average daylight over a cycle (0..1). */
export const AVERAGE_DAYLIGHT = CYCLE_DAYLIGHT / CYCLE;

const phaseOf = (t: number) => ((t % CYCLE) + CYCLE) % CYCLE;

/** 1 in full day, 0 at night, ramping through dusk and dawn. */
export function daylight(t: number): number {
  const p = phaseOf(t);
  if (p < DAY_END) return 1;
  if (p < DUSK_END) return 1 - (p - DAY_END) / RAMP;
  if (p < NIGHT_END) return 0;
  return (p - NIGHT_END) / (CYCLE - NIGHT_END);
}

/** ∫ daylight from 0 to t (exact, piecewise). */
function cumulative(t: number): number {
  const cycles = Math.floor(t / CYCLE);
  const p = t - cycles * CYCLE;
  let d: number;
  if (p <= DAY_END) d = p;
  else if (p <= DUSK_END) {
    const x = p - DAY_END;
    d = DAY_END + x - (x * x) / (2 * RAMP);
  } else if (p <= NIGHT_END) d = DAY_END + RAMP / 2;
  else {
    const x = p - NIGHT_END;
    d = DAY_END + RAMP / 2 + (x * x) / (2 * (CYCLE - NIGHT_END));
  }
  return cycles * CYCLE_DAYLIGHT + d;
}

/** ∫ daylight dt between two game times. */
export function daylightIntegral(t0: number, t1: number): number {
  return cumulative(t1) - cumulative(t0);
}

export type DayPhase = 'day' | 'dusk' | 'night' | 'dawn';

export function dayPhase(t: number): { phase: DayPhase; remaining: number } {
  const p = phaseOf(t);
  if (p < DAY_END) return { phase: 'day', remaining: DAY_END - p };
  if (p < DUSK_END) return { phase: 'dusk', remaining: DUSK_END - p };
  if (p < NIGHT_END) return { phase: 'night', remaining: NIGHT_END - p };
  return { phase: 'dawn', remaining: CYCLE - p };
}
