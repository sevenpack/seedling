import { bestPurchase } from '../../core/autobuy';
import { daylight } from '../../core/daynight';
import { MILESTONES, PRODUCERS, PRODUCER_BY_ID, type ProducerId } from '../../core/content/era1';
import {
  activeEffects,
  nextMilestone,
  producerGain,
  producerRate,
  producerVisible,
  quote,
  rotLimit,
  waterEfficiency,
  waterNeed,
  waterStatus,
  waterSupply,
} from '../../core/economy';
import { formatNumber } from '../../core/format';
import { canPrestige, seedsForRun } from '../../core/prestige';
import type { BuyMode, GameState } from '../../core/state';
import { h, setClass, setText } from '../dom';
import { PRODUCER_ICONS, SEED, SUN, WATER } from '../icons';
import type { Actions, Tab } from '../types';

interface Row {
  id: ProducerId;
  el: HTMLElement;
  count: HTMLElement;
  gain: HTMLElement;
  info: HTMLElement;
  bar: HTMLElement;
  btn: HTMLButtonElement;
  btnCount: HTMLElement;
  btnCost: HTMLElement;
}

const MODES: BuyMode[] = [1, 10, 'max'];

const STATUS_TEXT = {
  dry: 'Parched',
  thirsty: 'Thirsty',
  healthy: 'Healthy',
  soaked: 'Soaked',
} as const;

/** Water card: supply vs. need, with the healthy band between need and the rot limit. */
function waterCard() {
  const status = h('span', { class: 'water-status' });
  const detail = h('div', { class: 'sub' });
  const thirsty = h('div', { class: 'wz wz-thirsty' });
  const healthy = h('div', { class: 'wz wz-healthy' });
  const soaked = h('div', { class: 'wz wz-soaked' });
  const marker = h('div', { class: 'wz-marker' });
  // Pinned to the top of the Grow list, so it stays visible while scrolling.
  const el = h(
    'div',
    { class: 'card water' },
    h('div', { class: 'whead' }, h('span', { class: 'title' }, `${WATER} `, status), detail),
    h('div', { class: 'wbar' }, thirsty, healthy, soaked, marker),
  );
  const update = (s: GameState) => {
    const fx = activeEffects(s);
    const supply = waterSupply(s, fx);
    const need = waterNeed(s, fx);
    const limit = rotLimit(s, fx);
    const st = waterStatus(s, fx);
    setText(status, STATUS_TEXT[st]);
    el.dataset.status = st;
    const max = Math.max(limit * 1.3, supply * 1.1, 1);
    thirsty.style.width = `${(need / max) * 100}%`;
    healthy.style.width = `${((limit - need) / max) * 100}%`;
    soaked.style.width = `${Math.max(0, (1 - limit / max) * 100)}%`;
    marker.style.left = `${Math.min(100, (supply / max) * 100)}%`;
    let text = `gets ${formatNumber(supply)} · needs ${formatNumber(need)}/s`;
    if (st === 'soaked') text = `gets ${formatNumber(supply)} · rots above ${formatNumber(limit)}/s`;
    else if (st === 'healthy') text += ` · max ${formatNumber(limit)}`;
    else text += ` · ${SUN}×${waterEfficiency(s, fx).toFixed(2)}`;
    setText(detail, text);
    el.title = `Roots give ${formatNumber(supply)}/s, the tree needs ${formatNumber(need)}/s. Above ${formatNumber(limit)}/s roots rot.`;
  };
  return { el, update };
}

export function growTab(actions: Actions): Tab {
  let rows: Row[] = [];
  let banner: HTMLElement | null = null;
  let water: ReturnType<typeof waterCard> | null = null;

  return {
    id: 'grow',
    label: 'Grow',
    visible: () => true,
    badge: () => false,
    signature: (s) =>
      PRODUCERS.filter((p) => producerVisible(s, p)).map((p) => p.id).join() + `|${s.settings.buyMode}|${canPrestige(s)}|${s.producers.root > 0}`,
    build(s) {
      rows = [];
      const modes = h(
        'div',
        { class: 'seg', role: 'group', 'aria-label': 'Buy amount' },
        ...MODES.map((m) =>
          h('button', { class: `seg-btn ${s.settings.buyMode === m ? 'on' : ''}`, onclick: () => actions.setBuyMode(m) }, m === 'max' ? 'Max' : `×${m}`),
        ),
      );
      banner = canPrestige(s) ? h('div', { class: 'banner' }, '') : null;
      // The water card appears once water starts to matter.
      water = s.producers.root > 0 || waterNeed(s) > 0 ? waterCard() : null;

      const list = h('div', { class: 'list' });
      for (const p of PRODUCERS) {
        if (!producerVisible(s, p)) continue;
        const count = h('span', { class: 'owned' });
        const gain = h('div', { class: 'gain' });
        const info = h('div', { class: 'sub' });
        const bar = h('div', { class: 'bar-fill' });
        const btnCount = h('span', { class: 'btn-top' });
        const btnCost = h('span', { class: 'btn-cost' });
        const btn = h('button', { class: 'buy', onclick: () => actions.buyProducer(p.id) }, btnCount, btnCost);
        // Compact row: name, count and gain on one line, details below, milestone as a strip along the bottom.
        const el = h(
          'div',
          { class: 'row prow' },
          h('div', { class: 'icon', html: PRODUCER_ICONS[p.id] }),
          h('div', { class: 'main' }, h('div', { class: 'phead' }, h('span', { class: 'title' }, p.name, ' ', count), gain), info),
          btn,
          h('div', { class: 'pbar', title: 'Next ×2 milestone' }, bar),
        );
        list.append(el);
        rows.push({ id: p.id, el, count, gain, info, bar, btn, btnCount, btnCost });
      }
      const hint = h('p', { class: 'hint' }, 'Tap the sky or the tree to gather sunlight.');
      return h(
        'div',
        {},
        banner,
        water?.el,
        h('div', { class: 'toolbar' }, h('span', { class: 'muted' }, 'Buy'), modes),
        list,
        s.lifetimeTotal < 200 ? hint : null,
      );
    },
    update(s) {
      const effects = activeEffects(s);
      if (banner) setText(banner, `🍎 Fruit is ripe: ${seedsForRun(s)} ${SEED} ready · see Genome`);
      water?.update(s);

      // Same choice the developer auto-buyer makes.
      const best = s.settings.bestValue ? bestPurchase(s) : null;
      for (const r of rows) {
        const def = PRODUCER_BY_ID[r.id];
        const owned = s.producers[r.id];
        setText(r.count, owned > 0 ? `×${owned}` : '');

        const q = quote(s, r.id, s.settings.buyMode);
        const g = producerGain(s, r.id, q.count);
        const isNight = daylight(s.playTime) < 0.5;
        let gainText = g.sun > 0 ? `▲ +${formatNumber(g.sun)} ${SUN}/s${isNight ? ' by day' : ''}` : '';
        if (g.water > 0) gainText += `${gainText ? ' · ' : ''}+${formatNumber(g.water)} ${WATER}/s`;
        if (g.soaks) gainText = '⚠ roots would rot';
        else if (g.sun < -1e-9) gainText = `▼ ${formatNumber(g.sun)} ${SUN}/s · too thirsty`;
        else if (!gainText) gainText = waterEfficiency(s, effects) < 1 ? '✕ too thirsty' : 'no gain now';
        setText(r.gain, gainText);
        setClass(r.gain, 'none', !g.soaks && g.sun <= 0);
        setClass(r.gain, 'warn', g.soaks || g.sun < -1e-9);

        let info: string;
        if (def.waterSupply > 0) info = owned > 0 ? `Gives ${formatNumber(waterSupply(s, effects) - waterSupply({ ...s, producers: { ...s.producers, root: 0 } }, effects))} ${WATER}/s in total` : def.description;
        else {
          const solo = { ...s, producers: Object.fromEntries(PRODUCERS.map((p) => [p.id, p.id === r.id ? owned : 0])) as Record<ProducerId, number> };
          info = owned > 0 ? `Total ${SUN} ${formatNumber(producerRate(s, r.id, effects))}/s · drinks ${WATER} ${formatNumber(waterNeed(solo, effects))}/s` : def.description;
        }
        setText(r.info, info);

        const next = nextMilestone(owned);
        const prev = [0, ...MILESTONES].filter((m) => m <= owned).pop() ?? 0;
        r.bar.style.width = next ? `${(((owned - prev) / (next - prev)) * 100).toFixed(1)}%` : '100%';

        setText(r.btnCount, `+${q.count}`);
        setText(r.btnCost, `${SUN} ${formatNumber(q.cost)}`);
        setClass(r.btn, 'can', q.affordable);

        setClass(r.el, 'best', best?.kind === 'producer' && best.id === r.id);
      }
    },
  };
}
