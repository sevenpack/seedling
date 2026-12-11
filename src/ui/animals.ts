// The Animals screen: open forest gifts, then put the pieces together to bring animals to your tree.
import { animalComplete, giftBlockedBy, progressOf, unplacedPieces, type GiftContents } from '../core/animals';
import { SPECIES_BY_ID, withArticle } from '../core/content/species';
import { speciesUnlocked } from '../core/species';
import { ANIMALS, ANIMAL_BY_ID, MAX_GIFTS, pieceCount, type AnimalDef, type AnimalId } from '../core/content/animals';
import { formatDuration, formatNumber } from '../core/format';
import type { GameState } from '../core/state';
import { animalCanvas } from '../render/animalArt';
import { pieceCanvas, pieceOrigin, pieceSize, type Grid } from '../render/puzzle';
import { hash2 } from '../render/rng';
import { h, setText } from './dom';
import { SUN } from './icons';
import { play } from './sound';

export interface AnimalActions {
  openGift(): GiftContents | null;
  /** Returns whether the piece was placed and whether that finished the animal. */
  placePiece(id: AnimalId, index: number): { ok: boolean; completed: boolean };
  vibrate(ms: number): void;
}

const dpr = () => Math.min(window.devicePixelRatio || 1, 2.5);

export class AnimalsScreen {
  private view: { kind: 'list' } | { kind: 'puzzle'; id: AnimalId } = { kind: 'list' };
  private body: HTMLElement;
  private giftLine: HTMLElement | null = null;
  private reveal: HTMLElement | null = null;
  private state: GameState | null = null;

  constructor(
    private root: HTMLElement,
    private actions: AnimalActions,
  ) {
    this.body = h('div', { class: 'an-body' });
    const close = h('button', { class: 'an-close', 'aria-label': 'Close', onclick: () => this.close() }, '✕');
    root.append(h('header', { class: 'an-head' }, h('h2', {}, 'Forest friends'), close), this.body);
  }

  get isOpen() {
    return !this.root.hidden;
  }

  open(state: GameState, id?: AnimalId) {
    this.state = state;
    this.view = id ? { kind: 'puzzle', id } : { kind: 'list' };
    this.reveal = null;
    this.root.hidden = false;
    this.render();
  }

  close() {
    this.root.hidden = true;
    this.body.replaceChildren();
  }

  /** Called every logic tick while open: keeps the countdown fresh. */
  update(state: GameState) {
    this.state = state;
    if (!this.isOpen) return;
    if (this.giftLine) setText(this.giftLine, giftStatus(state));
  }

  private render() {
    const s = this.state!;
    if (this.view.kind === 'list') this.body.replaceChildren(this.giftCard(s), ...this.reveals(), this.list(s));
    else this.body.replaceChildren(this.puzzle(s, this.view.id));
    this.body.scrollTop = 0;
  }

  private reveals() {
    return this.reveal ? [this.reveal] : [];
  }

  // ---------------------------------------------------------------- gifts
  private giftCard(s: GameState) {
    this.giftLine = h('div', { class: 'sub' }, giftStatus(s));
    const btn = h('button', { class: 'btn primary', onclick: () => this.openGift() }, s.gifts > 1 ? `Open gift (${s.gifts})` : 'Open gift');
    btn.disabled = s.gifts <= 0 || giftBlockedBy(s).length > 0;
    return h(
      'div',
      { class: `card an-gift${s.gifts > 0 ? ' ready' : ''}` },
      h('div', { class: 'an-gift-icon' }, '🎁'),
      h('div', { class: 'main' }, h('div', { class: 'title' }, 'Forest gift'), this.giftLine),
      btn,
    );
  }

  private openGift() {
    const g = this.actions.openGift();
    if (!g) return;
    this.actions.vibrate(25);
    play('giftOpen');
    const s = this.state!;
    const parts: (HTMLElement | string)[] = [];
    if (g.pieces.length) {
      const pieces = h('div', { class: 'an-reveal-pieces' });
      g.pieces.forEach((pc, n) => {
        const a = ANIMAL_BY_ID[pc.animal];
        const art = animalCanvas(a.id, 240, true);
        const grid = { cw: 240 / a.cols, ch: (240 * a.art[1]) / a.art[0] / a.rows };
        const cv = pieceCanvas(a.id, pc.index, art, grid, dpr());
        cv.className = 'an-reveal-piece';
        cv.style.animationDelay = `${n * 0.12}s`;
        pieces.append(cv);
      });
      const names = [...new Set(g.pieces.map((pc) => pc.animal))];
      const first = ANIMAL_BY_ID[names[0]];
      const n = g.pieces.length;
      const listed = names.map((id) => ANIMAL_BY_ID[id].name);
      const joined = listed.length > 1 ? `${listed.slice(0, -1).join(', ')} and ${listed[listed.length - 1]}` : listed[0];
      const title = names.length === 1 ? `${n === 1 ? 'A piece' : `${n} pieces`} of the ${first.name}!` : `${n} pieces: ${joined}!`;
      const found = names.map((id) => `${ANIMAL_BY_ID[id].name} ${progressOf(s, id).found.length}/${pieceCount(ANIMAL_BY_ID[id])}`).join(' · ');
      parts.push(
        h('div', { class: 'main' },
          h('div', { class: 'title' }, title),
          h('div', { class: 'sub' }, `${found} · also ${SUN} ${formatNumber(g.sunlight)}`),
          pieces,
        ),
        h('button', { class: 'btn primary', onclick: () => this.showPuzzle(first.id) }, n === 1 ? 'Place it' : 'Place them'),
      );
    } else {
      parts.push(h('div', { class: 'main' }, h('div', { class: 'title' }, 'Every friend has moved in!'), h('div', { class: 'sub' }, `The forest sends ${SUN} ${formatNumber(g.sunlight)} instead.`)));
    }
    this.reveal = h('div', { class: 'card an-reveal' }, ...parts);
    this.render();
  }

  // ---------------------------------------------------------------- collection
  private list(s: GameState) {
    const wrap = h('div', { class: 'an-list' });
    for (const a of ANIMALS) wrap.append(this.animalCard(s, a));
    return h('div', {}, h('p', { class: 'hint an-intro' }, "Every 8 hours the forest leaves a gift with puzzle pieces, and a third of your tree's own friend. Finish an animal and it moves into your tree, bringing a lasting bonus. Up to 3 gifts wait for you."), wrap);
  }

  private animalCard(s: GameState, a: AnimalDef) {
    const p = progressOf(s, a.id);
    const done = animalComplete(s, a.id);
    const total = pieceCount(a);
    // The picture is only revealed by finishing the puzzle; until then, a silhouette.
    const thumb = animalCanvas(a.id, 64, done);
    thumb.className = 'an-thumb';
    if (!done) thumb.classList.add('unknown');
    const loose = p.found.length - p.placed.length;
    const status = done ? `🏡 ${a.home}` : p.found.length ? `${p.placed.length}/${total} placed${loose ? ` · ${loose} to place` : ''}` : `${total} pieces`;
    // A species' own friend: say where its pieces come from.
    const sp = a.species ? SPECIES_BY_ID[a.species] : null;
    const where = !sp
      ? null
      : done
        ? `${sp.icon} Lives in ${sp.name} trees`
        : s.species === sp.id
          ? `${sp.icon} A third comes with each gift while your ${sp.name} grows`
          : speciesUnlocked(s, sp.id)
            ? `${sp.icon} Pieces only while ${withArticle(sp.name)} grows`
            : `${sp.icon} Lives in ${sp.name} trees (grow its trait when the fruit falls)`;
    const card = h(
      'button',
      { class: `an-card${done ? ' done' : ''}${loose ? ' loose' : ''}`, onclick: () => p.found.length && this.showPuzzle(a.id) },
      thumb,
      h('div', { class: 'main' },
        h('div', { class: 'title' }, p.found.length ? a.name : '???'),
        h('div', { class: 'an-bonus' }, a.bonus),
        h('div', { class: 'sub' }, status),
        where ? h('div', { class: 'an-species' }, where) : null,
      ),
    );
    card.disabled = p.found.length === 0;
    return card;
  }

  private showPuzzle(id: AnimalId) {
    this.view = { kind: 'puzzle', id };
    this.reveal = null;
    this.render();
  }

  // ---------------------------------------------------------------- puzzle
  private puzzle(s: GameState, id: AnimalId) {
    const a = ANIMAL_BY_ID[id];
    const p = progressOf(s, id);
    const maxW = Math.min(320, window.innerWidth - 48);
    const maxH = Math.min(320, window.innerHeight * 0.42);
    const boardW = Math.floor(Math.min(maxW, (maxH * a.art[0]) / a.art[1]));
    const boardH = (boardW * a.art[1]) / a.art[0];
    const grid: Grid = { cw: boardW / a.cols, ch: boardH / a.rows };
    const art = animalCanvas(id, boardW, true);
    const r = dpr();

    // An empty board: no outlines and no picture to copy from.
    const board = h('div', { class: 'an-board' });
    board.style.width = `${boardW}px`;
    board.style.height = `${boardH}px`;
    const placePiece = (i: number) => {
      const pc = pieceCanvas(id, i, art, grid, r);
      const o = pieceOrigin(id, i, grid);
      pc.className = 'an-piece placed';
      pc.style.left = `${o.x}px`;
      pc.style.top = `${o.y}px`;
      board.append(pc);
      return pc;
    };
    for (const i of p.placed) placePiece(i);

    const done = animalComplete(s, id);
    const count = h('span', { class: 'sub' }, ` · ${p.placed.length}/${pieceCount(a)} · ${a.bonus}`);
    const message = h('div', { class: 'an-msg' });
    const tray = h('div', { class: 'an-tray' });
    let selected: { index: number; el: HTMLElement } | null = null;

    const select = (sel: typeof selected) => {
      selected?.el.classList.remove('selected');
      selected = sel;
      selected?.el.classList.add('selected');
      if (selected) setText(message, 'Now tap where it belongs.');
    };

    const tryPlace = (index: number, el: HTMLElement, clientX: number, clientY: number) => {
      const b = board.getBoundingClientRect();
      const col = Math.floor((clientX - b.left) / grid.cw);
      const row = Math.floor((clientY - b.top) / grid.ch);
      if (col < 0 || row < 0 || col >= a.cols || row >= a.rows) return false;
      if (row * a.cols + col !== index) {
        el.classList.remove('shake');
        void el.offsetWidth;
        el.classList.add('shake');
        play('wrong');
        setText(message, 'Not quite. Look at the shape of the edges.');
        return false;
      }
      const res = this.actions.placePiece(id, index);
      if (!res.ok) return false;
      this.actions.vibrate(12);
      if (!res.completed) play('piece');
      el.remove();
      if (selected?.index === index) selected = null;
      placePiece(index).classList.add('snap');
      setText(count, ` · ${progressOf(this.state!, id).placed.length}/${pieceCount(a)} · ${a.bonus}`);
      if (res.completed) {
        this.actions.vibrate(60);
        play('complete');
        board.classList.add('complete');
        message.replaceChildren(h('b', {}, `🎉 The ${a.name} moves into your tree!`), h('br'), `${a.bonus}. ${a.home}`);
        hint.remove();
      } else setText(message, '');
      return true;
    };

    board.addEventListener('click', (e) => {
      if (selected) tryPlace(selected.index, selected.el, e.clientX, e.clientY);
    });

    // Loose pieces in a jumbled (but stable) order.
    const loose = p.found.filter((i) => !p.placed.includes(i)).sort((x, y) => hash2(x, 7) - hash2(y, 7));
    const size = pieceSize(grid);
    const scale = Math.min(1, 84 / Math.max(size.w, size.h));
    for (const i of loose) {
      const pc = pieceCanvas(id, i, art, grid, r);
      pc.style.width = `${size.w * scale}px`;
      pc.style.height = `${size.h * scale}px`;
      pc.className = 'an-piece loose';
      pc.style.setProperty('--tilt', `${(hash2(i, 3) % 17) - 8}deg`);
      tray.append(pc);
      this.makeDraggable(pc, size, (x, y) => tryPlace(i, pc, x, y), () => select(selected?.el === pc ? null : { index: i, el: pc }));
    }

    const missing = pieceCount(a) - p.found.length;
    const hint = h('p', { class: 'hint' }, done ? '' : loose.length ? 'Drag a piece onto the board, or tap it and then tap its place.' : missing ? `${missing} more piece${missing > 1 ? 's' : ''} will come in future gifts.` : '');
    if (done) message.replaceChildren(h('b', {}, `🏡 The ${a.name} lives in your tree.`), h('br'), `${a.bonus}. ${a.home}`);
    if (done) board.classList.add('complete');

    const back = h('button', { class: 'btn an-back', onclick: () => { this.view = { kind: 'list' }; this.render(); } }, '‹ All animals');
    return h(
      'div',
      { class: 'an-puzzle' },
      back,
      h('div', { class: 'an-ptitle' }, h('b', {}, a.name), count),
      board,
      message,
      tray,
      hint,
    );
  }

  /** Drag with a floating copy; a press without movement counts as a tap. */
  private makeDraggable(el: HTMLCanvasElement, size: { w: number; h: number }, drop: (x: number, y: number) => boolean, tap: () => void) {
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      try {
        el.setPointerCapture(e.pointerId);
      } catch {
        /* synthetic pointers can't be captured */
      }
      const sx = e.clientX;
      const sy = e.clientY;
      let ghost: HTMLCanvasElement | null = null;
      const move = (ev: PointerEvent) => {
        if (!ghost && Math.hypot(ev.clientX - sx, ev.clientY - sy) > 6) {
          ghost = document.createElement('canvas');
          ghost.width = el.width;
          ghost.height = el.height;
          ghost.getContext('2d')!.drawImage(el, 0, 0);
          ghost.className = 'an-ghost';
          ghost.style.width = `${size.w}px`;
          ghost.style.height = `${size.h}px`;
          document.body.append(ghost);
          el.style.opacity = '0.3';
        }
        if (ghost) {
          // Keep the piece above the finger so it stays visible.
          ghost.style.left = `${ev.clientX - size.w / 2}px`;
          ghost.style.top = `${ev.clientY - size.h / 2 - 30}px`;
        }
      };
      const up = (ev: PointerEvent) => {
        el.removeEventListener('pointermove', move);
        el.removeEventListener('pointerup', up);
        el.removeEventListener('pointercancel', up);
        if (ghost) {
          ghost.remove();
          el.style.opacity = '';
          if (ev.type === 'pointerup') drop(ev.clientX, ev.clientY - 30);
        } else if (ev.type === 'pointerup') tap();
      };
      el.addEventListener('pointermove', move);
      el.addEventListener('pointerup', up);
      el.addEventListener('pointercancel', up);
    });
  }
}

export function giftStatus(s: GameState): string {
  const wait = formatDuration(Math.max(0, (s.nextGiftAt - Date.now()) / 1000));
  const blocked = giftBlockedBy(s);
  if (s.gifts > 0 && blocked.length) {
    const names = blocked.map((id) => `${SPECIES_BY_ID[id].icon} ${SPECIES_BY_ID[id].name}`);
    const list = names.length > 1 ? `${names.slice(0, -1).join(', ')} or ${names[names.length - 1]}` : names[0];
    return `The pieces still missing belong to friends of other trees. Plant a ${list} seed when the fruit falls next to open your gift${s.gifts > 1 ? 's' : ''}.`;
  }
  if (s.gifts >= MAX_GIFTS) return `${s.gifts} gifts are waiting. The basket is full, so open one!`;
  if (s.gifts > 0) return `${s.gifts} gift${s.gifts > 1 ? 's' : ''} ready · next in ${wait}`;
  return `Next gift in ${wait}`;
}

/** Short label for the gift button on the main screen. */
export function giftButtonLabel(s: GameState): { text: string; ready: boolean } {
  if (s.gifts > 0) return { text: `×${s.gifts}`, ready: true };
  const loose = unplacedPieces(s);
  if (loose > 0) return { text: `🧩 ${loose}`, ready: false };
  const sec = Math.max(0, (s.nextGiftAt - Date.now()) / 1000);
  const hrs = Math.floor(sec / 3600);
  const min = Math.ceil((sec % 3600) / 60);
  return { text: hrs > 0 ? `${hrs}h ${min}m` : `${min}m`, ready: false };
}
