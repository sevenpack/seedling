// Random events. They only happen while the game is open — never while you are away.

export type EventId = 'rain' | 'heat' | 'bee' | 'ant';

export interface EventDef {
  id: EventId;
  icon: string;
  name: string;
  description: string;
  duration: number;
  supplyMult: number;
  needMult: number;
  sunMult: number;
  weight: number;
}

export const EVENTS: Record<EventId, EventDef> = {
  rain: {
    id: 'rain',
    icon: '🌧',
    name: 'Heavy rain',
    description: 'Roots get 2.5× water. Soaked roots rot!',
    duration: 45,
    supplyMult: 2.5,
    needMult: 1,
    sunMult: 1,
    weight: 4,
  },
  heat: {
    id: 'heat',
    icon: '🔥',
    name: 'Heatwave',
    description: 'Sunlight ×1.6, water need ×1.5.',
    duration: 40,
    supplyMult: 1,
    needMult: 1.5,
    sunMult: 1.6,
    weight: 3,
  },
  bee: {
    id: 'bee',
    icon: '🐝',
    name: 'Tap the bee!',
    description: 'Tap the bee for a gift of sunlight!',
    duration: 10,
    supplyMult: 1,
    needMult: 1,
    sunMult: 1,
    weight: 3,
  },
  ant: {
    id: 'ant',
    icon: '🐜',
    name: 'Tap the ant!',
    description: 'Its colony tends your tree: everything worth buying is bought for you for 5 minutes.',
    duration: 15,
    supplyMult: 1,
    needMult: 1,
    sunMult: 1,
    weight: 2,
  },
};

/** Seconds of open play between events. */
export const EVENT_GAP_MIN = 100;
export const EVENT_GAP_RANGE = 140;
/** Catching the ant brings this many seconds (of open play) of auto-buying. */
export const ANT_HELP_SECONDS = 300;
/** Catching the bee pays this many seconds of current production. */
export const BEE_REWARD_SECONDS = 90;
/** Digging drainage costs this many seconds of current production. */
export const DRAIN_COST_SECONDS = 20;
