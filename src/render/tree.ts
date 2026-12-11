import type { FruitShape, LeafShape } from '../core/content/species';
// Procedural branching structures (tree crown and root system) and their drawing.
import { nodeRng } from './rng';

export interface Spot {
  /** Position along the node's segment (0 = start, 1 = tip). */
  t: number;
  /** Sideways offset, in node lengths. */
  p: number;
  angle: number;
  /** Independent draw-order priorities for leaves, blossoms and fruit. */
  r: number;
  r2: number;
  r3: number;
  tone: number;
}

export interface TNode {
  /** Stable id: the root is 1, child i of node p is 4p + i + 1 (so the parent of n is (n - 1) >> 2). */
  id: number;
  dx: number;
  dy: number;
  width: number;
  level: number;
  children: TNode[];
  spots: Spot[];
  /** Part of a weeping curtain (arching over or hanging down): leafy all along. */
  hang?: boolean;
}

export interface Structure {
  root: TNode;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  maxLevel: number;
}

export interface GenOptions {
  seed: number;
  maxLevel: number;
  /** Half-angle between sibling branches (radians). */
  spread: number;
  /** 0 = upright, 1 = strongly weeping. */
  droop: number;
  lengthDecay: number;
  /** 0 = up, Math.PI = down (roots). */
  baseAngle: number;
  triChance: number;
  spotsPerNode: number;
  trunkWidth: number;
}

/** Weeping trees: from this level on, twigs arch over and then hang straight down. */
export function hangLevel(droop: number): number {
  return droop <= 0 ? Infinity : droop >= 0.8 ? 4 : 5;
}

/** Hanging twigs stop this far above the ground (the trunk is 1 long). */
const CURTAIN_END = -0.3;

export function generate(o: GenOptions): Structure {
  const s: Structure = { root: null as unknown as TNode, minX: 0, maxX: 0, minY: 0, maxY: 0, maxLevel: o.maxLevel };
  const hangFrom = hangLevel(o.droop);

  /** `hang`: 0 = normal, 1 = the arch where a twig turns over, 2 = hanging straight down. */
  const grow = (id: number, x: number, y: number, ang: number, len: number, width: number, level: number, hang = 0): TNode => {
    const rng = nodeRng(o.seed, id);
    let a = ang + (rng() - 0.5) * 0.3;
    if (hang === 1) {
      // Arch over: outward and a little down. (Only weeping trees draw extra random numbers, so
      // every other tree keeps its exact shape.)
      const side = Math.sign(x) || Math.sign(Math.sin(ang)) || 1;
      a = side * (Math.PI / 2 + 0.25 + rng() * 0.35);
      len *= 0.75;
    } else if (hang === 2) {
      // Straight down, swinging only slightly, ending above the ground.
      a = Math.PI + (ang - Math.PI) * 0.5 + (rng() - 0.5) * 0.08;
      len = Math.min(len, Math.max(0, CURTAIN_END - y));
    } else if (o.droop > 0 && level > 0) {
      // Gravity bends the limbs outward.
      const sd = Math.sign(a - o.baseAngle) || (rng() < 0.5 ? -1 : 1);
      a += sd * o.droop * (level / o.maxLevel) * 0.5;
    }
    const dx = Math.sin(a) * len;
    const dy = -Math.cos(a) * len;
    const ex = x + dx;
    const ey = y + dy;
    s.minX = Math.min(s.minX, ex);
    s.maxX = Math.max(s.maxX, ex);
    s.minY = Math.min(s.minY, ey);
    s.maxY = Math.max(s.maxY, ey);

    const spots: Spot[] = [];
    for (let k = 0; k < o.spotsPerNode; k++) {
      spots.push({
        // Along a hanging twig the leaves hug it, all the way down.
        t: hang === 2 ? 0.1 + rng() * 0.95 : 0.35 + rng() * 0.75,
        p: (rng() - 0.5) * (hang === 2 ? 0.25 : 0.7),
        angle: a + (rng() - 0.5) * 2.4,
        r: rng(),
        r2: rng(),
        r3: rng(),
        tone: rng(),
      });
    }

    const node: TNode = { id, dx, dy, width, level, children: [], spots, hang: hang > 0 || undefined };
    // A curtain that has reached the bottom ends there.
    const ended = hang === 2 && len < 0.05;
    if (level < o.maxLevel && !ended) {
      const n = rng() < o.triChance ? 3 : 2;
      const next = level + 1 >= hangFrom ? (hang === 0 ? 1 : 2) : 0;
      for (let i = 0; i < n; i++) {
        const offset = n === 2 ? (i === 0 ? -1 : 1) * (0.6 + rng() * 0.6) : (i - 1) * (0.8 + rng() * 0.4);
        const childLen = len * (o.lengthDecay + (rng() - 0.5) * 0.14);
        if (next === 2) {
          // Hanging twigs fan out a little and stay long.
          const hl = (hang === 1 ? len / 0.75 : len) * (0.95 + (rng() - 0.5) * 0.2);
          node.children.push(grow(id * 4 + i + 1, ex, ey, Math.PI + offset * 0.06, hl, width * 0.7, level + 1, 2));
        } else node.children.push(grow(id * 4 + i + 1, ex, ey, a + offset * o.spread, childLen, width * 0.68, level + 1, next));
      }
    }
    return node;
  };

  s.root = grow(1, 0, 0, o.baseAngle, 1, o.trunkWidth, 0);
  return s;
}

// ---------------------------------------------------------------- drawing

export interface Display {
  /** Continuous depth: level L is drawn with length factor clamp(depth - L, 0, 1). */
  depth: number;
  leaves: number;
  blossoms: number;
  fruit: number;
  widthMul: number;
}

export interface Look {
  bark: string;
  barkTip: string;
  leafHsl: [number, number, number];
  leafShape: LeafShape;
  leafSize: number;
  gloss: boolean;
  blossom: string;
  blossomSize: number;
  /** Twice the petals (a second, smaller ring). */
  doubleBloom?: boolean;
  fruit: string;
  fruitShape?: FruitShape;
  fruitScale?: number;
  /** Blossoms are fluffy powder puffs (mimosa). */
  puffs?: boolean;
  /** Feathery leaves fold up: 0 open, 1 folded shut and hanging (mimosa at night, or when touched). */
  fold?: number;
}

export interface Point {
  x: number;
  y: number;
}

/** A branch as drawn: from its start to its (grown) end, in canvas coordinates. */
export interface DrawnNode {
  id: number;
  level: number;
  /** How far this branch has grown (0..1). */
  f: number;
  sx: number;
  sy: number;
  ex: number;
  ey: number;
}

export interface DrawResult {
  leafPoints: Point[];
  blossomPoints: Point[];
  fruitPoints: Point[];
  /** Every drawn branch, parents before children. */
  nodes: DrawnNode[];
}

interface Candidate {
  x: number;
  y: number;
  spot: Spot;
  size: number;
}

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

export function drawTree(
  ctx: CanvasRenderingContext2D,
  st: Structure,
  d: Display,
  look: Look,
  baseX: number,
  baseY: number,
  scale: number,
): DrawResult {
  const dI = Math.floor(d.depth);
  const frac = d.depth - dI;
  const cands: Candidate[] = [];
  const nodes: DrawnNode[] = [];

  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const visit = (node: TNode, sx: number, sy: number) => {
    const f = clamp01(d.depth - node.level);
    if (f <= 0) return;
    const vx = node.dx * scale * f;
    const vy = node.dy * scale * f;
    const ex = sx + vx;
    const ey = sy + vy;
    nodes.push({ id: node.id, level: node.level, f, sx, sy, ex, ey });

    ctx.strokeStyle = node.level <= 1 ? look.bark : look.barkTip;
    ctx.lineWidth = Math.max(0.9, node.width * scale * d.widthMul * (0.35 + 0.65 * f));
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(ex, ey);
    ctx.stroke();

    const leafy = node.level >= dI - 1 || node.level === dI - 2 || (node.hang === true && node.level < dI);
    if (leafy) {
      const fade = node.level === dI - 2 ? 1 - frac : 1;
      // Perpendicular for sideways spot offsets.
      const px = -vy;
      const py = vx;
      const size = Math.max(0.55, Math.min(1, Math.hypot(vx, vy) / (scale * 0.25)));
      for (const sp of node.spots) {
        if (fade < 1 && sp.r > fade) continue;
        cands.push({ x: sx + vx * sp.t + px * sp.p, y: sy + vy * sp.t + py * sp.p, spot: sp, size });
      }
    }
    for (const c of node.children) visit(c, ex, ey);
  };
  visit(st.root, baseX, baseY);

  const result: DrawResult = { leafPoints: [], blossomPoints: [], fruitPoints: [], nodes };

  // ---- leaves (batched into tone buckets for speed)
  const nLeaves = Math.min(Math.floor(d.leaves), cands.length);
  if (nLeaves > 0) {
    const leaves = cands.slice().sort((a, b) => a.spot.r - b.spot.r).slice(0, nLeaves);
    const [h, s, l] = look.leafHsl;
    const buckets = 4;
    const sz = look.leafSize;
    for (let b = 0; b < buckets; b++) {
      const light = l - 7 + (b / (buckets - 1)) * 14;
      ctx.beginPath();
      for (const c of leaves) {
        if (Math.min(buckets - 1, Math.floor(c.spot.tone * buckets)) !== b) continue;
        const k = sz * c.size;
        if (look.leafShape === 'needle') {
          const dx = Math.sin(c.spot.angle) * k * 1.4;
          const dy = -Math.cos(c.spot.angle) * k * 1.4;
          ctx.moveTo(c.x - dx, c.y - dy);
          ctx.lineTo(c.x + dx, c.y + dy);
        } else if (look.leafShape === 'narrow') {
          // Willow: long thin leaves hanging down.
          const ang = Math.PI / 2 + (c.spot.angle % 1) * 0.5;
          ctx.moveTo(c.x + Math.cos(ang) * k * 1.6, c.y + Math.sin(ang) * k * 1.6);
          ctx.ellipse(c.x, c.y, k * 1.6, k * 0.24, ang, 0, Math.PI * 2);
        } else if (look.leafShape === 'lance') {
          // Olive: slender pointed leaves in every direction.
          ctx.moveTo(c.x + Math.cos(c.spot.angle) * k * 1.3, c.y + Math.sin(c.spot.angle) * k * 1.3);
          ctx.ellipse(c.x, c.y, k * 1.3, k * 0.27, c.spot.angle, 0, Math.PI * 2);
        } else if (look.leafShape === 'feather') {
          // Mimosa: a frond of paired leaflets. Folding closes the leaflets along the midrib and
          // lets the frond droop.
          const fold = look.fold ?? 0;
          const down = Math.PI / 2 + ((c.spot.angle % 1) - 0.5) * 0.4;
          let a = c.spot.angle % (Math.PI * 2);
          if (a - down > Math.PI) a -= Math.PI * 2;
          if (down - a > Math.PI) a += Math.PI * 2;
          a += (down - a) * fold * 0.75;
          const ca = Math.cos(a);
          const sa = Math.sin(a);
          const spread = (1 - fold) * (Math.PI / 2 - 0.25) + 0.12;
          const len = k * (0.42 - 0.18 * fold);
          const wid = k * (0.15 - 0.04 * fold);
          for (let i = 0; i < 4; i++) {
            const t = (i - 1.2) * k * 0.55;
            const bx = c.x + ca * t;
            const by = c.y + sa * t;
            for (const side of [-1, 1]) {
              const la = a + side * spread;
              const lx = bx + Math.cos(la) * len * 0.9;
              const ly = by + Math.sin(la) * len * 0.9;
              ctx.moveTo(lx + Math.cos(la) * len, ly + Math.sin(la) * len);
              ctx.ellipse(lx, ly, len, wid, la, 0, Math.PI * 2);
            }
          }
        } else if (look.leafShape === 'lobed') {
          // Oak: a leaf with rounded lobes on both sides.
          const ca = Math.cos(c.spot.angle);
          const sa = Math.sin(c.spot.angle);
          ctx.moveTo(c.x + k, c.y);
          ctx.ellipse(c.x, c.y, k, k * 0.45, c.spot.angle, 0, Math.PI * 2);
          for (const [t, side] of [[-0.45, 1], [-0.45, -1], [0.25, 1], [0.25, -1]]) {
            const lx = c.x + ca * k * t - sa * k * 0.38 * side;
            const ly = c.y + sa * k * t + ca * k * 0.38 * side;
            ctx.moveTo(lx + k * 0.3, ly);
            ctx.arc(lx, ly, k * 0.3, 0, Math.PI * 2);
          }
        } else {
          const w = look.leafShape === 'broad' ? 0.75 : 0.5;
          ctx.moveTo(c.x + k, c.y);
          ctx.ellipse(c.x, c.y, k, k * w, c.spot.angle, 0, Math.PI * 2);
        }
      }
      if (look.leafShape === 'needle') {
        ctx.strokeStyle = `hsl(${h} ${s}% ${light}%)`;
        ctx.lineWidth = Math.max(1, sz * 0.32);
        ctx.stroke();
      } else {
        ctx.fillStyle = `hsl(${h} ${s}% ${light}%)`;
        ctx.fill();
      }
    }
    if (look.leafShape === 'lance') {
      // Olive leaves are silver underneath: some show it as they turn in the wind.
      ctx.fillStyle = 'rgba(232,238,226,0.6)';
      ctx.beginPath();
      for (const c of leaves) {
        if (c.spot.tone < 0.62) continue;
        const k = sz * c.size;
        ctx.moveTo(c.x + Math.cos(c.spot.angle) * k * 1.1, c.y + Math.sin(c.spot.angle) * k * 1.1);
        ctx.ellipse(c.x, c.y, k * 1.1, k * 0.14, c.spot.angle, 0, Math.PI * 2);
      }
      ctx.fill();
    }
    if (look.gloss && look.leafShape !== 'needle') {
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.beginPath();
      for (const c of leaves) {
        if (c.spot.tone < 0.6) continue;
        const k = sz * c.size * 0.35;
        ctx.moveTo(c.x + k, c.y - k);
        ctx.ellipse(c.x, c.y - k, k, k * 0.5, c.spot.angle, 0, Math.PI * 2);
      }
      ctx.fill();
    }
    for (let i = 0; i < leaves.length; i += Math.max(1, Math.floor(leaves.length / 60))) result.leafPoints.push(leaves[i]);
  }

  // ---- blossoms
  const nBlossoms = Math.min(Math.floor(d.blossoms), cands.length);
  if (nBlossoms > 0) {
    const bl = cands.slice().sort((a, b) => a.spot.r2 - b.spot.r2).slice(0, nBlossoms);
    const r = look.blossomSize;
    if (look.puffs) {
      // Powder puffs: a burst of fine pink threads with pale tips.
      ctx.strokeStyle = look.blossom;
      ctx.lineWidth = Math.max(0.7, r * 0.17);
      ctx.beginPath();
      const tips: Point[] = [];
      for (const c of bl) {
        for (let k = 0; k < 13; k++) {
          const a = c.spot.angle + (k * Math.PI * 2) / 13;
          const rr = r * (1.4 + 0.3 * Math.sin(k * 2.3 + c.spot.angle));
          const x = c.x + Math.cos(a) * rr;
          const y = c.y + Math.sin(a) * rr * 0.9;
          ctx.moveTo(c.x, c.y);
          ctx.lineTo(x, y);
          tips.push({ x, y });
        }
      }
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,236,244,0.9)';
      ctx.beginPath();
      const tr = Math.max(0.5, r * 0.15);
      for (const t of tips) {
        ctx.moveTo(t.x + tr, t.y);
        ctx.arc(t.x, t.y, tr, 0, Math.PI * 2);
      }
      ctx.fill();
      for (let i = 0; i < bl.length; i += Math.max(1, Math.floor(bl.length / 30))) result.blossomPoints.push(bl[i]);
    } else {
    ctx.fillStyle = look.blossom;
    ctx.beginPath();
    for (const c of bl) {
      for (let k = 0; k < 5; k++) {
        const a = c.spot.angle + (k * Math.PI * 2) / 5;
        const x = c.x + Math.cos(a) * r * 0.7;
        const y = c.y + Math.sin(a) * r * 0.7;
        ctx.moveTo(x + r * 0.6, y);
        ctx.arc(x, y, r * 0.6, 0, Math.PI * 2);
      }
    }
    ctx.fill();
    if (look.doubleBloom) {
      // A second, inner ring of petals.
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.beginPath();
      for (const c of bl) {
        for (let k = 0; k < 5; k++) {
          const a = c.spot.angle + ((k + 0.5) * Math.PI * 2) / 5;
          const x = c.x + Math.cos(a) * r * 0.42;
          const y = c.y + Math.sin(a) * r * 0.42;
          ctx.moveTo(x + r * 0.38, y);
          ctx.arc(x, y, r * 0.38, 0, Math.PI * 2);
        }
      }
      ctx.fill();
    }
    ctx.fillStyle = '#f5c842';
    ctx.beginPath();
    for (const c of bl) {
      ctx.moveTo(c.x + r * 0.35, c.y);
      ctx.arc(c.x, c.y, r * 0.35, 0, Math.PI * 2);
    }
    ctx.fill();
    for (let i = 0; i < bl.length; i += Math.max(1, Math.floor(bl.length / 30))) result.blossomPoints.push(bl[i]);
    }
  }

  // ---- fruit (hangs below its spot), shaped by species
  const nFruit = Math.min(Math.floor(d.fruit), cands.length);
  if (nFruit > 0) {
    const fr = cands.slice().sort((a, b) => a.spot.r3 - b.spot.r3).slice(0, nFruit);
    const r = Math.max(3, look.leafSize * 0.9) * (look.fruitScale ?? 1);
    const shape = look.fruitShape ?? 'apple';
    const circle = (x: number, y: number, rr: number) => {
      ctx.moveTo(x + rr, y);
      ctx.arc(x, y, rr, 0, Math.PI * 2);
    };
    const oval = (x: number, y: number, rx: number, ry: number) => {
      ctx.moveTo(x + rx, y);
      ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    };
    // Stems.
    ctx.strokeStyle = look.barkTip;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (const c of fr) {
      if (shape === 'cherry') {
        ctx.moveTo(c.x, c.y);
        ctx.lineTo(c.x - r * 0.55, c.y + r * 1.4);
        ctx.moveTo(c.x, c.y);
        ctx.lineTo(c.x + r * 0.55, c.y + r * 1.5);
      } else if (shape !== 'fluff') {
        ctx.moveTo(c.x, c.y);
        ctx.lineTo(c.x, c.y + r);
      }
    }
    ctx.stroke();
    ctx.fillStyle = look.fruit;
    ctx.beginPath();
    for (const c of fr) {
      const y = c.y + r * 1.8;
      if (shape === 'cherry') {
        circle(c.x - r * 0.55, c.y + r * 1.9, r * 0.6);
        circle(c.x + r * 0.55, c.y + r * 2.0, r * 0.6);
      } else if (shape === 'acorn') oval(c.x, y + r * 0.15, r * 0.62, r * 0.85);
      else if (shape === 'olive') oval(c.x, y - r * 0.2, r * 0.48, r * 0.68);
      else if (shape === 'pod') {
        ctx.moveTo(c.x + r * 0.2 + r * 0.36, c.y + r * 2.4);
        ctx.ellipse(c.x + r * 0.2, c.y + r * 2.4, r * 0.36, r * 1.6, 0.22, 0, Math.PI * 2);
      }
      else if (shape === 'cone') oval(c.x, y + r * 0.3, r * 0.55, r * 1.05);
      else if (shape === 'fluff') circle(c.x, c.y + r * 0.6, r * 0.9);
      else circle(c.x, y, r);
    }
    if (shape === 'fluff') ctx.globalAlpha *= 0.85;
    ctx.fill();
    if (shape === 'fluff') ctx.globalAlpha /= 0.85;
    // Details: acorn caps, cone scales, shine.
    if (shape === 'acorn') {
      ctx.fillStyle = '#5e4630';
      ctx.beginPath();
      for (const c of fr) {
        const y = c.y + r * 1.8 - r * 0.35;
        ctx.moveTo(c.x + r * 0.72, y);
        ctx.ellipse(c.x, y, r * 0.72, r * 0.42, 0, Math.PI, Math.PI * 2);
      }
      ctx.fill();
    } else if (shape === 'cone') {
      ctx.strokeStyle = 'rgba(40,25,15,0.55)';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      for (const c of fr) {
        const y = c.y + r * 2.1;
        for (const k of [-0.5, 0, 0.5]) {
          ctx.moveTo(c.x - r * 0.45, y + k * r);
          ctx.lineTo(c.x + r * 0.45, y + k * r + r * 0.2);
        }
      }
      ctx.stroke();
    } else if (shape === 'pod') {
      // Seeds show as bumps along the flat pod.
      ctx.fillStyle = 'rgba(90,65,30,0.45)';
      ctx.beginPath();
      for (const c of fr) {
        for (const k of [-0.8, 0, 0.8]) circle(c.x + r * 0.2 - k * r * 0.22, c.y + r * 2.4 + k * r, r * 0.2);
      }
      ctx.fill();
    } else if (shape !== 'fluff') {
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.beginPath();
      for (const c of fr) {
        const rr = shape === 'cherry' ? r * 0.2 : r * 0.3;
        const x = shape === 'cherry' ? c.x - r * 0.7 : c.x - r * 0.3;
        const y = shape === 'cherry' ? c.y + r * 1.75 : c.y + r * 1.5;
        circle(x, y, rr);
      }
      ctx.fill();
    }
    for (const c of fr) result.fruitPoints.push({ x: c.x, y: c.y + r * 1.8 });
  }

  return result;
}

/** Roots: same generator pointing down, drawn as thin pale lines. */
export function drawRoots(
  ctx: CanvasRenderingContext2D,
  st: Structure,
  depth: number,
  baseX: number,
  baseY: number,
  scale: number,
  color: string,
): void {
  ctx.lineCap = 'round';
  ctx.strokeStyle = color;
  const visit = (node: TNode, sx: number, sy: number) => {
    const f = clamp01(depth - node.level);
    if (f <= 0) return;
    const ex = sx + node.dx * scale * f;
    const ey = sy + node.dy * scale * f;
    ctx.lineWidth = Math.max(0.8, node.width * scale * (0.4 + 0.6 * f));
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    // Slight curve so roots look organic.
    ctx.quadraticCurveTo(sx + node.dx * scale * f * 0.5 + node.dy * scale * 0.08, sy + node.dy * scale * f * 0.5, ex, ey);
    ctx.stroke();
    for (const c of node.children) visit(c, ex, ey);
  };
  visit(st.root, baseX, baseY);
}
