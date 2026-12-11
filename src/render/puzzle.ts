// Cuts an animal picture into jigsaw pieces with knobs, so each piece only fits its own slot.
// Cells may be rectangular (cw × ch); knobs are sized from the shorter side.
import { ANIMAL_BY_ID, type AnimalId } from '../core/content/animals';
import { hash2 } from './rng';

/** How far a knob reaches past its cell, as a share of the shorter cell side. */
export const PAD = 0.26;

export interface Grid {
  cw: number;
  ch: number;
}

const knob = (g: Grid) => Math.min(g.cw, g.ch);
/** Knob padding around each piece, in px. */
export const padPx = (g: Grid) => PAD * knob(g);

const animalSeed = (id: AnimalId) => [...id].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) | 0, 7);

/** +1 = knob points out of the first cell, −1 = into it. Same for both neighbours of an edge. */
function edgeSign(id: AnimalId, kind: number, r: number, c: number) {
  return hash2(animalSeed(id) + kind * 1013, r * 97 + c) & 1 ? 1 : -1;
}

/** Draw one edge from (x0,y0) to (x1,y1). `bump`: +1 knob out, −1 knob in, 0 flat. */
function edge(ctx: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, bump: number, k: number) {
  if (bump === 0) {
    ctx.lineTo(x1, y1);
    return;
  }
  const dx = x1 - x0;
  const dy = y1 - y0;
  const len = Math.hypot(dx, dy);
  // Normal (dy, -dx): on a clockwise path in screen coordinates (y down) it points out of the piece.
  const ux = (dy / len) * k * bump;
  const uy = (-dx / len) * k * bump;
  // The knob keeps its shape on long edges: positions along the edge are in units of k around the middle.
  const span = k / len;
  const p = (t: number, s: number): [number, number] => {
    const tt = 0.5 + (t - 0.5) * span;
    return [x0 + dx * tt + ux * s, y0 + dy * tt + uy * s];
  };
  ctx.lineTo(...p(0.37, 0));
  ctx.bezierCurveTo(...p(0.43, 0.06), ...p(0.29, 0.23), ...p(0.5, 0.24));
  ctx.bezierCurveTo(...p(0.71, 0.23), ...p(0.57, 0.06), ...p(0.63, 0));
  ctx.lineTo(x1, y1);
}

/** Trace piece `index` of the animal in board coordinates. */
export function tracePiece(ctx: CanvasRenderingContext2D, id: AnimalId, index: number, g: Grid) {
  const a = ANIMAL_BY_ID[id];
  const col = index % a.cols;
  const row = Math.floor(index / a.cols);
  const { cw, ch } = g;
  const k = knob(g);
  const x = col * cw;
  const y = row * ch;
  // Knob signs: positive means the knob sticks out of this piece.
  const top = row === 0 ? 0 : -edgeSign(id, 0, row - 1, col);
  const bottom = row === a.rows - 1 ? 0 : edgeSign(id, 0, row, col);
  const left = col === 0 ? 0 : -edgeSign(id, 1, row, col - 1);
  const right = col === a.cols - 1 ? 0 : edgeSign(id, 1, row, col);
  // Traced clockwise, so a positive bump points outward.
  ctx.moveTo(x, y);
  edge(ctx, x, y, x + cw, y, top, k);
  edge(ctx, x + cw, y, x + cw, y + ch, right, k);
  edge(ctx, x + cw, y + ch, x, y + ch, bottom, k);
  edge(ctx, x, y + ch, x, y, left, k);
  ctx.closePath();
}

/** Where piece `index` sits on the board (top-left of its padded canvas), in px. */
export function pieceOrigin(id: AnimalId, index: number, g: Grid) {
  const a = ANIMAL_BY_ID[id];
  const pad = padPx(g);
  return { x: (index % a.cols) * g.cw - pad, y: Math.floor(index / a.cols) * g.ch - pad };
}

/** Size of a piece's canvas (cell plus knob padding on each side), in px. */
export function pieceSize(g: Grid) {
  const pad = padPx(g);
  return { w: g.cw + 2 * pad, h: g.ch + 2 * pad };
}

/** Render one piece onto its own canvas. */
export function pieceCanvas(id: AnimalId, index: number, art: HTMLCanvasElement, g: Grid, dpr: number): HTMLCanvasElement {
  const a = ANIMAL_BY_ID[id];
  const { w, h } = pieceSize(g);
  const cv = document.createElement('canvas');
  cv.width = Math.round(w * dpr);
  cv.height = Math.round(h * dpr);
  cv.style.width = `${w}px`;
  cv.style.height = `${h}px`;
  const c = cv.getContext('2d')!;
  const o = pieceOrigin(id, index, g);
  c.scale(dpr, dpr);
  c.translate(-o.x, -o.y);
  c.save();
  c.beginPath();
  tracePiece(c, id, index, g);
  c.clip();
  c.drawImage(art, 0, 0, a.cols * g.cw, a.rows * g.ch);
  c.restore();
  c.beginPath();
  tracePiece(c, id, index, g);
  c.strokeStyle = 'rgba(255,255,255,0.7)';
  c.lineWidth = 1.2;
  c.stroke();
  return cv;
}
