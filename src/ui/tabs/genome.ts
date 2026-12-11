import { SEED_BONUS, TRAITS, TRAIT_BY_ID, UPGRADE_BY_ID } from '../../core/content/era1';
import { ANIMAL_BY_ID, pieceCount } from '../../core/content/animals';
import { SPECIES, SPECIES_BY_ID, withArticle } from '../../core/content/species';
import { animalComplete, progressOf } from '../../core/animals';
import { speciesUnlocked } from '../../core/species';
import type { GameState } from '../../core/state';
import { formatNumber } from '../../core/format';
import { canPrestige, genomeUnlocked, nextSeedAt, seedsForRun } from '../../core/prestige';
import { h, setClass, setText } from '../dom';
import { SEED, SUN } from '../icons';
import type { Actions, Tab } from '../types';

export function genomeTab(actions: Actions): Tab {
  let seedsEl: HTMLElement;
  let bonusEl: HTMLElement;
  let gainEl: HTMLElement;
  let nextEl: HTMLElement;
  let barEl: HTMLElement;
  let prestigeBtn: HTMLButtonElement;

  return {
    id: 'genome',
    label: 'Genome',
    visible: genomeUnlocked,
    badge: (s) => canPrestige(s) && seedsForRun(s) >= Math.max(1, s.seedsLifetime),
    signature: (s) => `${s.traits.join()}|${s.species}`,
    build(s) {
      seedsEl = h('span', { class: 'big' });
      bonusEl = h('div', { class: 'sub' });
      gainEl = h('span', { class: 'btn-top' });
      nextEl = h('div', { class: 'sub' });
      barEl = h('div', { class: 'bar-fill' });
      prestigeBtn = h('button', { class: 'buy wide', onclick: () => actions.requestPrestige() }, gainEl, h('span', { class: 'btn-cost' }, 'Let the fruit fall'));

      const head = h('div', { class: 'card' }, h('div', { class: 'title' }, `${SEED} Seeds `, seedsEl), bonusEl);
      const prestigeCard = h(
        'div',
        { class: 'card' },
        h('div', { class: 'title' }, 'Let the fruit fall'),
        h('div', { class: 'sub' }, 'This tree steps back into the meadow. You spend your seeds and choose the species of the next tree, then plant it. Seeds and traits are kept forever, and every seed ever earned makes all sunlight stronger.'),
        nextEl,
        h('div', { class: 'bar' }, barEl),
        prestigeBtn,
      );

      return h('div', {}, head, speciesCard(s), prestigeCard, ownedTraits(s));
    },
    update(s) {
      setText(seedsEl, formatNumber(s.seeds));
      setText(bonusEl, `${formatNumber(s.seedsLifetime)} earned in total: +${formatNumber(s.seedsLifetime * SEED_BONUS * 100)}% sunlight`);
      const gain = seedsForRun(s);
      setText(gainEl, `+${formatNumber(gain)} ${SEED}`);
      setClass(prestigeBtn, 'can', gain >= 1);
      const next = nextSeedAt(s);
      const prev = gain > 0 ? nextSeedAtFor(gain, next) : 0;
      setText(nextEl, `Next seed at ${SUN} ${formatNumber(next)} gathered this growth (now ${formatNumber(s.runTotal)})`);
      barEl.style.width = `${Math.min(100, ((s.runTotal - prev) / (next - prev)) * 100).toFixed(1)}%`;
    },
  };
}

/** Run total at which the current seed count was reached (seeds scale with the cube root). */
function nextSeedAtFor(gain: number, next: number): number {
  return next * (gain / (gain + 1)) ** 3;
}

/** The species of this tree, and the others (chosen when a new seed is planted). */
function speciesCard(s: GameState): HTMLElement {
  const cur = SPECIES_BY_ID[s.species];
  const friend = ANIMAL_BY_ID[cur.friend];
  const fp = progressOf(s, friend.id);
  const friendLine = animalComplete(s, friend.id)
    ? `${friend.name} lives in your ${cur.name}.`
    : `Its friend: ${fp.found.length ? friend.name : 'a secret'} (${fp.found.length}/${pieceCount(friend)} pieces). A third comes with each gift while ${withArticle(cur.name)} grows; its second and third signature upgrades need it.`;
  const chips = h('div', { class: 'species-row' });
  for (const sp of SPECIES) {
    const open = speciesUnlocked(s, sp.id);
    const chip = h('span', { class: `species-chip${sp.id === s.species ? ' active' : ''}${open ? '' : ' locked'}` }, h('span', { class: 'species-icon' }, open ? sp.icon : '🔒'), h('span', {}, sp.name));
    if (!open && sp.unlock) chip.title = `Needs ${TRAIT_BY_ID[sp.unlock].name}`;
    chips.append(chip);
  }
  const locked = SPECIES.filter((sp) => !speciesUnlocked(s, sp.id) && sp.unlock).map((sp) => `${sp.name}: ${TRAIT_BY_ID[sp.unlock!].name}`);
  return h(
    'div',
    { class: 'card' },
    h('div', { class: 'title' }, `${cur.icon} ${cur.name} tree`),
    h('div', { class: 'sub' }, cur.description),
    h('div', { class: 'sub' }, friendLine),
    chips,
    h('div', { class: 'sub' }, 'When the fruit falls, you choose the species of the next tree.'),
    locked.length ? h('div', { class: 'req' }, `Unlock with a trait: ${locked.join(' · ')}`) : null,
  );
}

/** The traits grown so far (new ones are grown on the planting screen, after the fruit falls). */
function ownedTraits(s: GameState): HTMLElement {
  const owned = TRAITS.filter((t) => s.traits.includes(t.id));
  const list = h('div', { class: 'list' });
  for (const t of owned) {
    const from = t.inherits ? SPECIES_BY_ID[UPGRADE_BY_ID[t.inherits].species!] : null;
    list.append(h('div', { class: 'row owned-row' }, h('div', { class: 'main' }, h('div', { class: 'title' }, from ? `🧬 ${from.icon} ${t.name}` : t.name), h('div', { class: 'sub' }, t.description))));
  }
  const hint = h('p', { class: 'hint' }, owned.length ? 'New traits are grown when the fruit falls, before the next seed is planted.' : 'When the fruit falls, you spend your seeds on traits before planting the next seed.');
  return h('div', {}, h('h3', { class: 'section' }, `Your traits (${owned.length})`), hint, list);
}
