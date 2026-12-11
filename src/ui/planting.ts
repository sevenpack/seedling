// After the fruit falls: spend seeds on traits and choose the species of the next tree, then plant it.
import { SEED_BONUS, TRAIT_BY_ID, UPGRADES } from '../core/content/era1';
import { ANIMAL_BY_ID, pieceCount } from '../core/content/animals';
import { SPECIES, SPECIES_BY_ID, withArticle, type SpeciesDef, type SpeciesId } from '../core/content/species';
import { animalComplete, progressOf } from '../core/animals';
import { formatNumber } from '../core/format';
import { speciesUnlocked } from '../core/species';
import type { GameState } from '../core/state';
import { h, setText } from './dom';
import { SEED } from './icons';
import { traitList, traitMissing, type TraitList } from './traits';

export interface PlantingActions {
  buyTrait(id: string): void;
  plant(id: SpeciesId): void;
}

export class PlantingScreen {
  private body: HTMLElement;
  private plantBtn: HTMLButtonElement;
  private plantLabel: HTMLElement;
  private seedsEl: HTMLElement;
  private state: GameState | null = null;
  private chosen: SpeciesId = 'apple';
  /** Seeds this fall brought (unknown after a reload). */
  private gained: number | null = null;
  /** Species open when the screen opened: any unlocked since are marked as new. */
  private known = new Set<SpeciesId>();
  private traits: TraitList | null = null;
  private unlockBtns: { btn: HTMLButtonElement; cost: number; ok: boolean }[] = [];

  constructor(
    private root: HTMLElement,
    private actions: PlantingActions,
  ) {
    this.seedsEl = h('span', { class: 'pl-seeds' });
    this.body = h('div', { class: 'pl-body' });
    this.plantLabel = h('span', {});
    this.plantBtn = h('button', { class: 'pl-plant', onclick: () => this.actions.plant(this.chosen) }, this.plantLabel);
    root.append(
      h('header', { class: 'an-head' }, h('h2', {}, '🌱 A new seed'), this.seedsEl),
      this.body,
      h('footer', { class: 'pl-foot' }, this.plantBtn),
    );
  }

  get isOpen() {
    return !this.root.hidden;
  }

  open(state: GameState, gained: number | null) {
    this.state = state;
    this.gained = gained;
    this.chosen = state.species;
    this.known = new Set(SPECIES.filter((sp) => speciesUnlocked(state, sp.id)).map((sp) => sp.id));
    this.root.hidden = false;
    this.render(true);
  }

  close() {
    this.root.hidden = true;
    this.body.replaceChildren();
    this.traits = null;
  }

  /** After a trait was grown: new traits and species may have opened up. Keeps the scroll position. */
  refresh(state: GameState) {
    this.state = state;
    if (this.isOpen) this.render(false);
  }

  update(state: GameState) {
    this.state = state;
    if (!this.isOpen) return;
    setText(this.seedsEl, `${SEED} ${formatNumber(state.seeds)}`);
    this.traits?.update(state);
    for (const b of this.unlockBtns) b.btn.classList.toggle('can', b.ok && state.seeds >= b.cost);
  }

  private render(top: boolean) {
    const s = this.state!;
    const scroll = this.body.scrollTop;
    const old = s.grove.length ? SPECIES_BY_ID[s.grove[s.grove.length - 1].species] : null;
    const intro = h(
      'div',
      { class: 'card' },
      h('div', { class: 'title' }, this.gained !== null ? `The fruit has fallen: +${formatNumber(this.gained)} ${SEED}` : 'The fruit has fallen'),
      h('div', { class: 'sub' }, `${old ? `Your ${old.name.toLowerCase()} tree steps back into the meadow. ` : ''}You have ${formatNumber(s.seeds)} seeds to spend on traits. Every seed ever earned (${formatNumber(s.seedsLifetime)}) makes all sunlight stronger: +${formatNumber(s.seedsLifetime * SEED_BONUS * 100)}%.`),
    );
    this.unlockBtns = [];
    const grid = h('div', { class: 'pl-species' });
    for (const sp of SPECIES) grid.append(this.speciesCard(s, sp));
    this.traits = traitList(s, (id) => this.actions.buyTrait(id));
    this.body.replaceChildren(intro, h('h3', { class: 'section' }, 'Choose the next tree'), grid, this.traits.el);
    this.update(s);
    this.updatePlant();
    this.body.scrollTop = top ? 0 : scroll;
  }

  private speciesCard(s: GameState, sp: SpeciesDef): HTMLElement {
    const open = speciesUnlocked(s, sp.id);
    if (!open) {
      // Unlock it right here: grow its trait.
      const t = TRAIT_BY_ID[sp.unlock!];
      const missing = traitMissing(s, t);
      const grow = h(
        'button',
        { class: 'buy pl-grow', disabled: missing.length > 0, onclick: () => this.actions.buyTrait(t.id) },
        h('span', { class: 'btn-top' }, 'Grow'),
        h('span', { class: 'btn-cost' }, `${SEED} ${t.cost}`),
      );
      this.unlockBtns.push({ btn: grow, cost: t.cost, ok: missing.length === 0 });
      return h(
        'div',
        { class: 'pl-sp locked' },
        h('div', { class: 'pl-sp-icon' }, '🔒'),
        h('div', { class: 'pl-sp-name' }, sp.name),
        h('div', { class: 'pl-sp-line' }, missing.length ? `Needs ${t.name}, which needs ${missing.join(', ')}` : `Unlocked by the ${t.name} trait`),
        grow,
      );
    }
    const friend = ANIMAL_BY_ID[sp.friend];
    const fp = progressOf(s, friend.id);
    const friendLine = animalComplete(s, friend.id)
      ? `🏡 ${friend.name} lives here`
      : `🎁 ${fp.found.length ? friend.name : 'A secret friend'}: ${fp.found.length}/${pieceCount(friend)} pieces`;
    const sig = UPGRADES.filter((u) => u.species === sp.id);
    const found = sig.filter((u) => s.discovered.includes(u.id)).length;
    const isNew = !this.known.has(sp.id);
    const card = h(
      'button',
      { class: `pl-sp${sp.id === this.chosen ? ' chosen' : ''}`, onclick: () => this.choose(sp.id) },
      isNew ? h('span', { class: 'pl-new' }, 'New') : null,
      h('div', { class: 'pl-sp-icon' }, sp.icon),
      h('div', { class: 'pl-sp-name' }, sp.name),
      h('div', { class: 'pl-sp-line' }, sp.description),
      h('div', { class: 'pl-sp-line' }, friendLine),
      h('div', { class: 'pl-sp-line' }, `✦ ${found}/${sig.length} signature upgrades found`),
    );
    card.dataset.species = sp.id;
    return card;
  }

  private choose(id: SpeciesId) {
    this.chosen = id;
    for (const el of this.body.querySelectorAll<HTMLElement>('.pl-sp')) el.classList.toggle('chosen', el.dataset.species === id);
    this.updatePlant();
  }

  private updatePlant() {
    const sp = SPECIES_BY_ID[this.chosen];
    setText(this.plantLabel, `Plant ${withArticle(sp.name).toLowerCase()} seed ${sp.icon}`);
  }
}
