// The list of genome traits, with Grow buttons: in the Genome tab and on the planting screen.
import { TRAIT_BY_ID, UPGRADE_BY_ID, type TraitDef } from '../core/content/era1';
import { SPECIES, SPECIES_BY_ID } from '../core/content/species';
import { inheritedSpecies, signaturesLeft, traitAvailable, visibleTraits } from '../core/prestige';
import type { GameState } from '../core/state';
import { UPGRADES } from '../core/content/era1';
import { h, setClass } from './dom';
import { SEED } from './icons';

export interface TraitList {
  el: HTMLElement;
  /** Light up the Grow buttons that can be afforded. */
  update(s: GameState): void;
}

/** What still stands in the way of a trait, besides its cost. */
export function traitMissing(s: GameState, t: TraitDef): string[] {
  const missing = t.requires.filter((r) => !s.traits.includes(r)).map((r) => TRAIT_BY_ID[r].name);
  const carried = inheritedSpecies(s);
  if (t.geneSpecies && carried.length < t.geneSpecies) {
    const lacking = SPECIES.filter((sp) => !carried.includes(sp.id)).map((sp) => sp.icon).join('');
    missing.push(`🧬 a genome from every kind of tree (${carried.length}/${t.geneSpecies}, still ${lacking})`);
  }
  const left = t.allSignatures ? signaturesLeft(s) : [];
  if (left.length > 0) {
    const all = UPGRADES.filter((u) => u.species).length;
    const lacking = SPECIES.filter((sp) => left.some((u) => u.species === sp.id)).map((sp) => sp.icon).join('');
    missing.push(`✦ all three signature upgrades of every kind of tree (${all - left.length}/${all}, still ${lacking})`);
  }
  return missing;
}

export function traitList(s: GameState, buy: (id: string) => void): TraitList {
  const btns: { t: TraitDef; btn: HTMLButtonElement }[] = [];
  const list = h('div', { class: 'list' });
  const genes = h('div', { class: 'list' });
  for (const t of visibleTraits(s)) {
    const owned = s.traits.includes(t.id);
    const missing = traitMissing(s, t);
    const btn = h(
      'button',
      { class: 'buy', onclick: () => buy(t.id), disabled: owned || missing.length > 0 },
      h('span', { class: 'btn-top' }, owned ? '✓' : 'Grow'),
      h('span', { class: 'btn-cost' }, owned ? 'Owned' : `${SEED} ${t.cost}`),
    );
    if (!owned && missing.length === 0) btns.push({ t, btn });
    const from = t.inherits ? SPECIES_BY_ID[UPGRADE_BY_ID[t.inherits].species!] : null;
    (t.inherits ? genes : list).append(
      h(
        'div',
        { class: `row ${owned ? 'owned-row' : ''} ${t.id === 'scatter' ? 'special' : ''}` },
        h(
          'div',
          { class: 'main' },
          h('div', { class: 'title' }, from ? `${from.icon} ${t.name}` : t.name),
          h('div', { class: 'sub' }, t.description),
          h('div', { class: 'visual' }, '👁 ', t.visual),
          missing.length ? h('div', { class: 'req' }, `Needs: ${missing.join(', ')}`) : null,
        ),
        btn,
      ),
    );
  }
  const signature = UPGRADES.filter((u) => u.species);
  const found = signature.filter((u) => s.discovered.includes(u.id)).length;
  const hint = h('p', { class: 'hint' }, `Buy a species' signature upgrades (✦ in the upgrade tree) and their genomes appear here, for every tree of any species. ${found} of ${signature.length} found.`);
  const el = h('div', {}, h('h3', { class: 'section' }, 'Traits'), list, h('h3', { class: 'section' }, 'Inherited from species'), hint, genes);
  return {
    el,
    update(st) {
      for (const b of btns) setClass(b.btn, 'can', st.seeds >= b.t.cost && traitAvailable(st, b.t));
    },
  };
}
