// Seasons run on game time like the day/night cycle. Each season is a whole number of days, so
// day/night averages are exact within a season.
import { CYCLE } from './daynight';

export type Season = 'spring' | 'summer' | 'autumn' | 'winter';

export const SEASON_ORDER: Season[] = ['spring', 'summer', 'autumn', 'winter'];
/** Days (day/night cycles) per season. */
export const SEASON_DAYS = 3;
export const SEASON_LENGTH = CYCLE * SEASON_DAYS; // 36 minutes
export const YEAR = SEASON_LENGTH * 4;

export interface SeasonDef {
  name: string;
  icon: string;
  /** Sunlight multiplier before upgrades. */
  sun: number;
  /** Water-need multiplier. */
  need: number;
  description: string;
}

export const SEASONS: Record<Season, SeasonDef> = {
  spring: { name: 'Spring', icon: '🌸', sun: 1.1, need: 1, description: 'Blossoms open. Sunlight ×1.1.' },
  summer: { name: 'Summer', icon: '🌻', sun: 1.3, need: 1.25, description: 'Sunlight ×1.3, but the tree needs 25% more water.' },
  autumn: { name: 'Autumn', icon: '🍂', sun: 0.85, need: 1, description: 'Leaves turn and fall. Sunlight ×0.85.' },
  winter: { name: 'Winter', icon: '❄️', sun: 0.5, need: 1, description: 'Bare branches and snow. Sunlight ×0.5.' },
};

// A tiny epsilon keeps times computed as k × SEASON_LENGTH from landing in the previous season.
const indexAt = (t: number) => Math.floor(t / SEASON_LENGTH + 1e-9);

export function seasonAt(t: number): { season: Season; progress: number; remaining: number } {
  const i = indexAt(t);
  const into = Math.max(0, t - i * SEASON_LENGTH);
  return { season: SEASON_ORDER[((i % 4) + 4) % 4], progress: into / SEASON_LENGTH, remaining: SEASON_LENGTH - into };
}

/** Game time at which the season after the one at `t` begins. */
export function nextSeasonStart(t: number): number {
  return (indexAt(t) + 1) * SEASON_LENGTH;
}

/** A game time inside the given season (used to evaluate rates "as if" it were that season). */
export function timeIn(season: Season): number {
  return SEASON_ORDER.indexOf(season) * SEASON_LENGTH + 1;
}

/** Position in the year in seasons, 0..4 (spring starts at 0). */
export function yearPosition(t: number): number {
  return (((t / SEASON_LENGTH) % 4) + 4) % 4;
}
