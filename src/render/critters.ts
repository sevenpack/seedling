// How the forest friends move about the tree. Pure geometry on the drawn branches, so it can be tested.
import type { DrawnNode, Point } from './tree';

/** A place on a branch: node id and how far along it (0 = where it forks off, 1 = its tip). */
export interface BranchSpot {
  id: number;
  t: number;
}

export type NodeMap = Map<number, DrawnNode>;

export const parentOf = (id: number) => (id - 1) >> 2;

export function nodeMap(nodes: DrawnNode[]): NodeMap {
  return new Map(nodes.map((n) => [n.id, n]));
}

export function pointOn(n: DrawnNode, t: number): Point {
  return { x: n.sx + (n.ex - n.sx) * t, y: n.sy + (n.ey - n.sy) * t };
}

const segLen = (n: DrawnNode) => Math.max(0.5, Math.hypot(n.ex - n.sx, n.ey - n.sy));

/** The child of `ancestor` on the way down to `id`, or null if `ancestor` isn't above `id`. */
function childToward(ancestor: number, id: number): number | null {
  let n = id;
  while (n > ancestor) {
    const p = parentOf(n);
    if (p === ancestor) return n;
    n = p;
  }
  return null;
}

/**
 * Walk `dist` pixels from `cur` toward `target` along the branches: back down toward the fork the
 * two share, then out along the branch that leads to the target. A new target simply replaces the
 * old one; the walk is worked out afresh from wherever the animal is.
 */
export function walkToward(cur: BranchSpot, target: BranchSpot, nodes: NodeMap, dist: number): BranchSpot {
  let { id, t } = cur;
  for (let guard = 0; guard < 64 && dist > 1e-6; guard++) {
    const n = nodes.get(id);
    if (!n) break;
    const len = segLen(n);
    if (id === target.id) {
      const d = target.t - t;
      const step = Math.min(Math.abs(d), dist / len);
      t += Math.sign(d) * step;
      break;
    }
    const down = childToward(id, target.id);
    if (down !== null && nodes.has(down)) {
      // The target lies further out along this branch: go to its tip, then onto the next branch.
      const left = (1 - t) * len;
      if (dist < left) {
        t += dist / len;
        break;
      }
      dist -= left;
      id = down;
      t = 0;
    } else {
      // Head back toward where this branch forks off, then onto its parent.
      const left = t * len;
      const p = parentOf(id);
      if (dist < left || !nodes.has(p)) {
        t = Math.max(0, t - dist / len);
        break;
      }
      dist -= left;
      id = p;
      t = 1;
    }
  }
  return { id, t };
}

/** The spot on any drawn branch nearest to a point (where an animal lands when its branch is gone). */
export function nearestSpot(p: Point, nodes: Iterable<DrawnNode>): BranchSpot | null {
  let best: BranchSpot | null = null;
  let bestD = Infinity;
  for (const n of nodes) {
    const vx = n.ex - n.sx;
    const vy = n.ey - n.sy;
    const l2 = vx * vx + vy * vy;
    const t = l2 > 0 ? Math.max(0, Math.min(1, ((p.x - n.sx) * vx + (p.y - n.sy) * vy) / l2)) : 0;
    const q = pointOn(n, t);
    const d = (q.x - p.x) ** 2 + (q.y - p.y) ** 2;
    if (d < bestD) {
      bestD = d;
      best = { id: n.id, t };
    }
  }
  return best;
}

/** A small deterministic hash for picking spots. */
export function hashPick(id: number, salt: number): number {
  let h = Math.imul(id ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(salt + 1, 0xc2b2ae35);
  h ^= h >>> 13;
  h = Math.imul(h, 0x27d4eb2f);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Pick one of the branches that pass `ok`, by hash (stable for the same salt). */
export function pickBranch(nodes: Iterable<DrawnNode>, ok: (n: DrawnNode) => boolean, salt: number): DrawnNode | null {
  let best: DrawnNode | null = null;
  let bestH = Infinity;
  for (const n of nodes) {
    if (!ok(n)) continue;
    const h = hashPick(n.id, salt);
    if (h < bestH) {
      bestH = h;
      best = n;
    }
  }
  return best;
}

/** Where a flying bird is: a gentle arc from `from` to `to`, `t` 0..1. */
export function flightPoint(from: Point, to: Point, t: number): Point {
  const e = t * t * (3 - 2 * t);
  const lift = Math.min(40, Math.hypot(to.x - from.x, to.y - from.y) * 0.35);
  return { x: from.x + (to.x - from.x) * e, y: from.y + (to.y - from.y) * e - Math.sin(Math.PI * t) * lift };
}
