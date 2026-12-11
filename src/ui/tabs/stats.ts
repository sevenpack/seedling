import { SEASONS, seasonAt } from '../../core/seasons';
import { daylightRate, globalMultiplier, seasonFactor, nightFactor, seedBonus, tapValue, totalRate, waterEfficiency, waterNeed, waterSupply } from '../../core/economy';
import { formatDuration, formatNumber } from '../../core/format';
import type { GameState } from '../../core/state';
import { h, setText } from '../dom';
import type { Tab } from '../types';

type Stat = [label: string, value: (s: GameState) => string];

const STATS: Stat[] = [
  ['Sunlight per second', (s) => formatNumber(totalRate(s))],
  ['· in full daylight', (s) => formatNumber(daylightRate(s))],
  ['Season', (s) => `${SEASONS[seasonAt(s.playTime).season].name} ×${seasonFactor(s).toFixed(2)}`],
  ['Production at night', (s) => `${Math.round(nightFactor(s) * 100)}%`],
  ['Sunlight per tap', (s) => formatNumber(tapValue(s))],
  ['Gathered this growth', (s) => formatNumber(s.runTotal)],
  ['Gathered in total', (s) => formatNumber(s.lifetimeTotal)],
  ['Total multiplier', (s) => `×${formatNumber(globalMultiplier(s))}`],
  ['· from seeds', (s) => `+${formatNumber(seedBonus(s) * 100)}%`],
  ['Water from roots', (s) => `${formatNumber(waterSupply(s))}/s`],
  ['Water the tree needs', (s) => `${formatNumber(waterNeed(s))}/s`],
  ['Water efficiency', (s) => `${Math.round(waterEfficiency(s) * 100)}%`],
  ['This growth', (s) => formatDuration((Date.now() - s.runStart) / 1000)],
  ['Fastest growth', (s) => (s.bestRunSeconds === null ? '-' : formatDuration(s.bestRunSeconds))],
  ['Times fruit fell', (s) => `${s.prestiges}`],
  ['Seeds earned', (s) => formatNumber(s.seedsLifetime)],
  ['Taps', (s) => `${s.taps}`],
  ['Roots lost to rot', (s) => `${s.rootsRotted}`],
  ['Bees caught', (s) => `${s.beesCaught}`],
  ['Ants caught', (s) => `${s.antsCaught}`],
  ['Time played', (s) => formatDuration(s.playTime)],
];

export function statsTab(): Tab {
  let cells: HTMLElement[] = [];
  return {
    id: 'stats',
    label: 'Stats',
    visible: (s) => s.lifetimeTotal >= 60,
    badge: () => false,
    signature: () => '',
    build() {
      cells = STATS.map(() => h('span', { class: 'stat-v' }));
      return h('div', { class: 'stats' }, ...STATS.map(([label], i) => h('div', { class: 'stat' }, h('span', {}, label), cells[i])));
    },
    update(s) {
      STATS.forEach(([, fn], i) => setText(cells[i], fn(s)));
    },
  };
}
