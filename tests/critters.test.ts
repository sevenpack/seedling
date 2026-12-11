import { describe, expect, it } from 'vitest';
import { flightPoint, nearestSpot, nodeMap, parentOf, pointOn, walkToward, type BranchSpot } from '../src/render/critters';
import type { DrawnNode } from '../src/render/tree';

// A small tree: trunk 1 (0,0)→(0,-100); left branch 5 → (-50,-150); right branch 6 → (50,-150);
// twig 21 (child of 5) → (-80,-180).
const N = (id: number, level: number, sx: number, sy: number, ex: number, ey: number): DrawnNode => ({ id, level, f: 1, sx, sy, ex, ey });
const nodes = nodeMap([N(1, 0, 0, 0, 0, -100), N(5, 1, 0, -100, -50, -150), N(6, 1, 0, -100, 50, -150), N(21, 2, -50, -150, -80, -180)]);

const walkAll = (from: BranchSpot, to: BranchSpot, step = 1) => {
  const path = [];
  let cur = from;
  for (let i = 0; i < 2000 && !(cur.id === to.id && Math.abs(cur.t - to.t) < 1e-9); i++) {
    cur = walkToward(cur, to, nodes, step);
    path.push(pointOn(nodes.get(cur.id)!, cur.t));
  }
  return { cur, path };
};

describe('walking along branches', () => {
  it('ids follow the tree: the parent of 4p + i + 1 is p', () => {
    expect(parentOf(5)).toBe(1);
    expect(parentOf(6)).toBe(1);
    expect(parentOf(21)).toBe(5);
  });

  it('goes from one side to the other through the fork, never across the gap', () => {
    const { cur, path } = walkAll({ id: 21, t: 1 }, { id: 6, t: 1 });
    expect(cur).toEqual({ id: 6, t: 1 });
    // Every step stays on a branch, and the walk passes through the fork at (0,-100).
    for (const p of path) expect(nearestDistance(p)).toBeLessThan(1e-6);
    expect(path.some((p) => Math.hypot(p.x, p.y + 100) < 1)).toBe(true);
    // Length walked equals the branch path: twig (~42) + left branch (~71) + right branch (~71).
    expect(path.length).toBeGreaterThan(180);
    expect(path.length).toBeLessThan(190);
  });

  it('a new target replaces the old one at once', () => {
    let cur: BranchSpot = { id: 5, t: 0.5 };
    cur = walkToward(cur, { id: 21, t: 1 }, nodes, 5); // heading out
    const before = cur;
    cur = walkToward(cur, { id: 6, t: 1 }, nodes, 5); // new target: turn back toward the fork
    expect(cur.id).toBe(5);
    expect(cur.t).toBeLessThan(before.t);
  });

  it('lands on the nearest branch when its own is gone', () => {
    expect(nearestSpot({ x: 48, y: -149 }, nodes.values())!.id).toBe(6);
  });

  it('birds fly in a gentle arc that starts and ends on the perches', () => {
    const a = { x: 0, y: 0 };
    const b = { x: 100, y: 0 };
    expect(flightPoint(a, b, 0)).toEqual(a);
    expect(flightPoint(a, b, 1).x).toBeCloseTo(100);
    expect(flightPoint(a, b, 0.5).y).toBeLessThan(-20);
  });
});

function nearestDistance(p: { x: number; y: number }) {
  const s = nearestSpot(p, nodes.values())!;
  const q = pointOn(nodes.get(s.id)!, s.t);
  return Math.hypot(q.x - p.x, q.y - p.y);
}
