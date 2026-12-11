// The world view: a lone sapling in a wild meadow, with the soil cut open below it.
import { formatNumber } from '../core/format';
import { ANIMAL_BY_ID, type AnimalId } from '../core/content/animals';
import { animalCanvas } from './animalArt';
import { mulberry32 } from './rng';
import { flightPoint, nearestSpot, nodeMap, pickBranch, pointOn, walkToward, type BranchSpot, type NodeMap } from './critters';
import { drawRoots, drawTree, generate, type DrawnNode, type DrawResult, type Look, type Point, type Structure } from './tree';
import type { Visuals } from './visuals';

/** Places for past trees in the background: a near row and a far row, filled from the middle out. */
const GROVE_SPOTS = [
  { x: 0.2, far: false },
  { x: 0.8, far: false },
  { x: 0.34, far: true },
  { x: 0.66, far: true },
  { x: 0.06, far: false },
  { x: 0.94, far: false },
  { x: 0.13, far: true },
  { x: 0.87, far: true },
];
/** Prestige animation timing (seconds): fruit falls first, then the tree moves back. */
const FALL_MOVE_START = 0.7;
const FALL_MOVE = 1.6;

interface Bird {
  perch: BranchSpot;
  pos: Point;
  flight: { from: Point; t: number; dur: number } | null;
  /** Time of the next move to another branch. */
  next: number;
  salt: number;
  /** Which way the perch branch points (sign), so the bird faces outward. */
  facing: number;
}

interface Particle {
  kind: 'tap' | 'text' | 'ambient' | 'fruit' | 'pollen' | 'rot' | 'leaf';
  x: number;
  y: number;
  sx: number;
  sy: number;
  cx: number;
  cy: number;
  tx: number;
  ty: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  text?: string;
  color?: string;
}

interface Cloud {
  x: number;
  y: number;
  s: number;
  v: number;
}

export interface SceneOptions {
  onTap(x: number, y: number): void;
  onBee(x: number, y: number): void;
  onAnt(x: number, y: number): void;
  /** Where tap motes fly to (the sunlight counter), in canvas CSS pixels. */
  counterTarget(): Point;
}

const lerpK = (dt: number, speed: number) => 1 - Math.exp(-dt * speed);
const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

export class Scene {
  private ctx: CanvasRenderingContext2D;
  private W = 0;
  private H = 0;
  private dpr = 1;
  private treeLayer = document.createElement('canvas');
  /** The tree layer, shaded for night. */
  private treeNight = document.createElement('canvas');
  private stars: { x: number; y: number; r: number; p: number }[] = [];
  /** Where each animal (or anchor) currently is, so it moves instead of jumping when the tree changes. */
  private glidePos = new Map<string, Point>();
  /** True once the tree has grown in after loading (animals walk from then on). */
  private settled = false;
  private sprites = new Map<AnimalId, { day: HTMLCanvasElement; night: HTMLCanvasElement; w: number; h: number }>();
  private groundLayer = document.createElement('canvas');
  /** Past trees in the background (cached), and the same tinted for night. */
  private groveLayer = document.createElement('canvas');
  private groveNight = document.createElement('canvas');
  private groveKey = '';
  private groveSt = new Map<string, Structure>();
  private treeKey = '';
  /** A tap makes Touch-Me-Not leaves flinch shut: 1 right after, back to 0 as they reopen. */
  private touch = 0;
  private groundKey = '';
  private treeSt: Structure | null = null;
  private treeStKey = '';
  private rootSt: Structure | null = null;
  private rootStKey = '';
  private fungi: { x: number; y: number; a: number; l: number }[] = [];
  private lastDraw: DrawResult = { leafPoints: [], blossomPoints: [], fruitPoints: [], nodes: [] };
  /** The drawn branches by id, for animals moving about the tree. */
  private nodes: NodeMap = new Map();
  private maxLevel = 0;
  /** Crawling animals (ladybug, stag beetle), by name. */
  private crawlers = new Map<string, { cur: BranchSpot; target: BranchSpot | null; pause: number; salt: number; pos: Point; angle: number }>();
  private birds = new Map<string, Bird>();

  private target: Visuals | null = null;
  private seed = 1;
  // Displayed (animated) values chase the targets for smooth change.
  private disp = { growth: 0, depth: 0, leaves: 0, blossoms: 0, fruit: 0, width: 1, root: 0, water: 0.3, waterAlert: 1, rain: 0, heat: 0, seedlings: 0, night: 0 };

  private particles: Particle[] = [];
  private clouds: Cloud[] = [];
  private drops: { x: number; y: number; v: number }[] = [];
  private ambientAcc = 0;
  private pollenAcc = 0;
  private motesAcc = 0;
  private petalAcc = 0;
  private mouseDir = 1;
  private hummDir = 1;
  private leafAcc = 0;
  private flakes: { x: number; y: number; v: number; p: number }[] = [];
  private lean = 0;
  private leanTarget = 0;
  private treeAlpha = 1;
  private falling: { t: number; done: () => void; fired: boolean; slot: number } | null = null;
  private lastDt = 0;
  private bee: Point | null = null;
  private ant: Point | null = null;
  /** While the bottom panel moves, the canvas keeps its size (see freeze). */
  private frozen = false;
  private lastTime = 0;
  /** Colour at the top of the sky, for the phone's status bar. */
  skyTop = 'rgb(138, 198, 234)';

  constructor(
    private canvas: HTMLCanvasElement,
    private opts: SceneOptions,
  ) {
    this.ctx = canvas.getContext('2d')!;
    const rng = mulberry32(7);
    for (let i = 0; i < 4; i++) this.clouds.push({ x: rng(), y: 0.1 + rng() * 0.3, s: 0.6 + rng() * 0.6, v: 0.004 + rng() * 0.006 });
    for (let i = 0; i < 90; i++) this.drops.push({ x: rng(), y: rng(), v: 0.9 + rng() * 0.5 });

    new ResizeObserver(() => {
      if (!this.frozen) this.resize(true);
    }).observe(canvas.parentElement!);
    this.resize(false);
    canvas.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      const r = canvas.getBoundingClientRect();
      const x = e.clientX - r.left;
      const y = e.clientY - r.top;
      if (this.bee && Math.hypot(x - this.bee.x, y - this.bee.y) < 34) this.opts.onBee(x, y);
      else if (this.ant && Math.hypot(x - this.ant.x, y - this.ant.y) < 34) this.opts.onAnt(x, y);
      else {
        this.touch = 1;
        this.opts.onTap(x, y);
      }
    });
  }

  /**
   * Hold the canvas at its size while the bottom panel is dragged or snaps: resizing wipes it and
   * rebuilds every cached layer, which flickers. The panel slides over the still picture instead,
   * and any strip it uncovers below shows the colour of the bottom of the picture. Unfreezing
   * resizes once and redraws at once.
   */
  freeze(on: boolean) {
    if (on === this.frozen) return;
    this.frozen = on;
    const parent = this.canvas.parentElement!;
    if (on) {
      try {
        const px = this.ctx.getImageData(Math.floor(this.canvas.width / 2), this.canvas.height - 1, 1, 1).data;
        parent.style.backgroundColor = `rgb(${px[0]}, ${px[1]}, ${px[2]})`;
      } catch {
        parent.style.backgroundColor = '#4a3424';
      }
      return;
    }
    parent.style.backgroundColor = '';
    this.resize(true);
  }

  private resize(redraw: boolean) {
    const r = this.canvas.parentElement!.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    if (Math.max(1, r.width) === this.W && Math.max(1, r.height) === this.H && dpr === this.dpr) return;
    this.W = Math.max(1, r.width);
    this.H = Math.max(1, r.height);
    this.dpr = dpr;
    for (const c of [this.canvas, this.treeLayer, this.treeNight, this.groundLayer, this.groveLayer, this.groveNight]) {
      c.width = Math.round(this.W * this.dpr);
      c.height = Math.round(this.H * this.dpr);
    }
    this.canvas.style.width = `${this.W}px`;
    this.canvas.style.height = `${this.H}px`;
    this.treeKey = '';
    this.groundKey = '';
    this.groveKey = '';
    // Setting the size cleared the canvas: draw now, before the browser shows it blank.
    if (redraw) this.frame(0, this.lastTime);
  }

  private get layout() {
    const W = this.W;
    const H = this.H;
    // groundY: the meadow surface. Everything below is the soil cross-section.
    return { W, H, cx: W / 2, groundY: H * 0.66 };
  }

  // ------------------------------------------------------------ public API
  setTargets(v: Visuals, seed: number) {
    this.target = v;
    if (seed !== this.seed && !this.falling) this.seed = seed;
  }

  spawnTap(x: number, y: number, value: number, leanToward: boolean) {
    const t = this.opts.counterTarget();
    for (let i = 0; i < 4; i++) {
      const sx = x + (Math.random() - 0.5) * 18;
      const sy = y + (Math.random() - 0.5) * 18;
      this.particles.push({
        kind: 'tap', x: sx, y: sy, sx, sy,
        cx: sx + (Math.random() - 0.5) * 140, cy: Math.min(sy, t.y) - 40 - Math.random() * 60,
        tx: t.x, ty: t.y, vx: 0, vy: 0, age: -i * 0.05, life: 0.75,
      });
    }
    this.particles.push({ kind: 'text', x, y, sx: x, sy: y, cx: 0, cy: 0, tx: 0, ty: 0, vx: 0, vy: -38, age: 0, life: 0.9, text: '+' + formatNumber(value) });
    if (leanToward) this.leanTarget = Math.max(-1, Math.min(1, (x - this.W / 2) / (this.W / 2))) * 0.06;
  }

  /** Roots rotted: dark bubbles rise from the soil with a warning label. */
  spawnRot(count: number) {
    const L = this.layout;
    const x = L.cx + (Math.random() - 0.5) * L.W * 0.3;
    const y = L.groundY + (L.H - L.groundY) * 0.45;
    this.particles.push({ kind: 'text', x, y, sx: x, sy: y, cx: 0, cy: 0, tx: 0, ty: 0, vx: 0, vy: -24, age: 0, life: 1.6, text: `-${count} root${count > 1 ? 's' : ''} rotted`, color: '#ffd9c7' });
    for (let i = 0; i < 8; i++) {
      this.particles.push({ kind: 'rot', x: x + (Math.random() - 0.5) * 60, y: y + Math.random() * 30, sx: 0, sy: 0, cx: 0, cy: 0, tx: 0, ty: 0, vx: (Math.random() - 0.5) * 6, vy: -10 - Math.random() * 14, age: -Math.random() * 0.4, life: 1.4 });
    }
  }

  /**
   * Prestige animation: the fruit falls, then the tree steps back into the meadow to its place in
   * the grove (`slot`), then `done` runs and a new sprout grows in front.
   */
  dropFruit(slot: number, done: () => void) {
    // Out of season the fruit isn't drawn, so some falls from among the leaves instead.
    let from = this.lastDraw.fruitPoints;
    if (from.length === 0) {
      const pts = this.lastDraw.leafPoints.length ? this.lastDraw.leafPoints : this.lastDraw.blossomPoints;
      from = pts.filter((_, i) => i % Math.max(1, Math.floor(pts.length / 10)) === 0);
    }
    for (const p of from) {
      this.particles.push({ kind: 'fruit', x: p.x, y: p.y, sx: 0, sy: 0, cx: 0, cy: 0, tx: 0, ty: 0, vx: (Math.random() - 0.5) * 40, vy: -20 - Math.random() * 40, age: -Math.random() * 0.3, life: 2.2 });
    }
    this.falling = { t: 0, done, fired: false, slot };
  }

  // ------------------------------------------------------------ frame
  frame(dt: number, time: number) {
    this.lastTime = time;
    const v = this.target;
    if (!v) return;
    // Growth uses real elapsed time (so throttled frames don't stall it); particles use a clamped step.
    this.animate(Math.min(dt, 1), v);
    dt = Math.min(dt, 0.1);
    this.lastDt = dt;

    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.drawSky(time, v);
    this.drawGrove(v);
    this.drawGround(v);
    ctx.drawImage(this.groundLayer, 0, 0, this.W, this.H);
    if (v.worms) this.drawWorms(time);
    this.drawSeedlings();
    this.drawSnowCover(v);
    this.shadeGround(time, v);

    this.renderTreeLayer(v);
    const L = this.layout;
    const sway = Math.sin(time * 0.9) * 0.008 * (0.4 + this.disp.growth) + Math.sin(time * 2.3) * 0.002 + this.lean + this.disp.rain * Math.sin(time * 3.1) * 0.006;
    ctx.save();
    const move = this.fallMove();
    if (move) {
      // The old tree shrinks back to its place in the grove.
      ctx.translate(move.x, move.y);
      ctx.scale(move.k, move.k);
      ctx.translate(-L.cx, -L.groundY);
    } else {
      ctx.translate(L.cx, L.groundY);
      ctx.rotate(sway);
      ctx.translate(-L.cx, -L.groundY);
    }
    ctx.drawImage(this.nightTree(), 0, 0, this.W, this.H);
    if (v.dew && this.disp.night < 0.6) this.drawDew(time);
    this.drawTreeGlows(time, v);
    if (this.treeAlpha > 0.5) this.drawTreeAnimals(time, v);
    ctx.restore();
    this.drawFireflies(time, v);
    this.drawFreeAnimals(time, v);

    this.drawWeather(time);
    this.drawSnowfall(v);
    this.updateBee(v, time);
    this.updateAnt(v, time);
    this.updateParticles(dt, v);
    this.drawParticles();
  }

  private animate(dt: number, v: Visuals) {
    const d = this.disp;
    const k = lerpK(dt, 2.2);
    const chase = (cur: number, tgt: number, eps: number) => (Math.abs(tgt - cur) < eps ? tgt : cur + (tgt - cur) * k);

    d.water = chase(d.water, v.waterLevel + (v.weather === 'rain' ? 0.12 : 0), 0.002);
    d.waterAlert = chase(d.waterAlert, v.waterAlert, 0.005);
    d.rain = chase(d.rain, v.weather === 'rain' ? 1 : 0, 0.002);
    d.heat = chase(d.heat, v.weather === 'heat' ? 1 : 0, 0.002);
    d.seedlings = chase(d.seedlings, v.seedlings ? 1 : 0, 0.002);
    // Time of day moves slowly on its own, so follow it closely (and jump after a reload).
    d.night = Math.abs(1 - v.daylight - d.night) > 0.3 ? 1 - v.daylight : d.night + (1 - v.daylight - d.night) * lerpK(dt, 6);
    this.leanTarget *= Math.exp(-dt * 1.2);
    this.lean += (this.leanTarget - this.lean) * lerpK(dt, 5);

    if (this.falling) {
      const f = this.falling;
      f.t += dt;
      // Animals and glows hide while the tree moves back.
      this.treeAlpha = f.t < FALL_MOVE_START ? 1 : 0;
      if (f.t > FALL_MOVE_START + FALL_MOVE && !f.fired) {
        f.fired = true;
        this.falling = null;
        f.done();
        Object.assign(d, { growth: 0, depth: 0, leaves: 0, blossoms: 0, fruit: 0, width: 1, root: 0 });
        // Animals were hidden while the old tree moved back; they settle straight onto the new sprout.
        this.glidePos.clear();
        this.crawlers.clear();
        this.birds.clear();
        this.settled = false;
        this.treeAlpha = 1;
      }
      return;
    }
    d.growth = chase(d.growth, v.growth, 0.0005);
    if (!this.settled && Math.abs(d.growth - v.growth) < 0.01 && Math.abs(d.depth - v.display.depth) < 0.05) this.settled = true;
    d.depth = chase(d.depth, v.display.depth, 0.001);
    d.leaves = chase(d.leaves, v.display.leaves, 0.4);
    d.blossoms = chase(d.blossoms, v.display.blossoms, 0.4);
    d.fruit = chase(d.fruit, v.display.fruit, 0.4);
    d.width = chase(d.width, v.display.widthMul, 0.001);
    d.root = chase(d.root, v.rootDepth, 0.001);
  }

  // ------------------------------------------------------------ sky & background
  private drawSky(time: number, v: Visuals) {
    const { ctx, W, H } = this;
    const L = this.layout;
    const rain = this.disp.rain;
    const heat = this.disp.heat;
    const night = this.disp.night;
    // Dusk and dawn glow warm; night is deep blue.
    const warm = 4 * night * (1 - night);
    let top = mix([126, 192, 232], [150, 205, 236], 0.5);
    let bottom = mix([247, 224, 190], [214, 238, 246], 0.5);
    top = mix(top, [120, 110, 160], warm * 0.5);
    bottom = mix(bottom, [250, 160, 110], warm * 0.75);
    // Winter skies are pale and grey-blue.
    const snow = this.target?.seasons.snow ?? 0;
    top = mix(top, [172, 194, 214], snow * 0.55);
    bottom = mix(bottom, [226, 230, 236], snow * 0.55);
    top = mix(top, [16, 24, 56], night);
    bottom = mix(bottom, [52, 60, 104], night);
    top = mix(top, [120, 132, 148], rain * 0.75 * (1 - night * 0.7));
    bottom = mix(bottom, [170, 178, 186], rain * 0.7);
    top = mix(top, [150, 190, 225], heat * 0.4);
    bottom = mix(bottom, [255, 214, 160], heat * 0.7);
    const g = ctx.createLinearGradient(0, 0, 0, L.groundY);
    this.skyTop = rgb(top);
    g.addColorStop(0, this.skyTop);
    g.addColorStop(1, rgb(bottom));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, L.groundY + 2);
    this.drawStarsAndMoon(time, night, rain);
    if (v.night.aurora) this.drawAurora(time, night, rain);

    // Sun: grows with your sunlight income, hides behind rain clouds, sets behind the hills.
    const sx = W * 0.8;
    const sy = H * 0.17 + Math.min(1, night * 1.15) * (L.groundY - H * 0.1);
    const r = Math.min(46, 16 + v.rateLog * 2.4) + v.sunBoost * 5 + heat * 8;
    ctx.globalAlpha = 1 - rain * 0.8;
    const glow = ctx.createRadialGradient(sx, sy, r * 0.4, sx, sy, r * 3.2);
    glow.addColorStop(0, `rgba(255,236,170,${0.55 + v.sunBoost * 0.2 + heat * 0.25})`);
    glow.addColorStop(1, 'rgba(255,236,170,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(sx - r * 3.2, sy - r * 3.2, r * 6.4, r * 6.4);
    if (v.sunBoost > 0 || heat > 0.05) {
      ctx.strokeStyle = 'rgba(255,230,150,0.5)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = 0; i < 12; i++) {
        const a = time * 0.15 + (i * Math.PI) / 6;
        ctx.moveTo(sx + Math.cos(a) * r * 1.3, sy + Math.sin(a) * r * 1.3);
        ctx.lineTo(sx + Math.cos(a) * r * 1.9, sy + Math.sin(a) * r * 1.9);
      }
      ctx.stroke();
    }
    ctx.fillStyle = heat > 0.5 ? '#fff0b0' : '#fff3c4';
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    // Clouds turn grey and gather when it rains, and darken at night.
    const cloud = mix(mix([255, 255, 255], [160, 160, 166], rain), [62, 70, 104], night * 0.85);
    ctx.fillStyle = `rgba(${cloud[0] | 0},${cloud[1] | 0},${cloud[2] | 0},${0.85 + rain * 0.1 - night * 0.2})`;
    for (const c of this.clouds) {
      c.x += c.v * this.lastDt * (1 + rain * 2);
      if (c.x > 1.3) c.x = -0.3;
      const x = c.x * W;
      const y = c.y * H;
      const s = c.s * Math.min(W, 420) * 0.09 * (1 + rain * 0.6);
      ctx.beginPath();
      ctx.arc(x, y, s, 0, Math.PI * 2);
      ctx.arc(x + s * 0.9, y + s * 0.2, s * 0.8, 0, Math.PI * 2);
      ctx.arc(x - s * 0.9, y + s * 0.25, s * 0.7, 0, Math.PI * 2);
      ctx.arc(x + s * 0.2, y - s * 0.5, s * 0.7, 0, Math.PI * 2);
      ctx.fill();
    }

    // Distant hills and the forest edge behind the meadow.
    ctx.fillStyle = rgb(mix(mix(mix([169, 205, 179], [140, 155, 150], rain * 0.5), [238, 242, 246], snow * 0.8), [44, 58, 82], night * 0.85));
    ctx.beginPath();
    ctx.moveTo(0, L.groundY);
    for (let x = 0; x <= W; x += 8) ctx.lineTo(x, L.groundY - H * 0.13 - Math.sin(x * 0.012 + 1) * H * 0.03 - Math.sin(x * 0.031) * H * 0.012);
    ctx.lineTo(W, L.groundY);
    ctx.fill();
    ctx.fillStyle = rgb(mix(mix(mix([120, 168, 132], [100, 125, 115], rain * 0.5), [150, 170, 168], snow * 0.5), [30, 42, 62], night * 0.85));
    const fr = mulberry32(31);
    ctx.beginPath();
    for (let x = -10; x < W + 20; x += 9 + fr() * 8) {
      const th = H * (0.035 + fr() * 0.035);
      const base = L.groundY - H * 0.015;
      ctx.moveTo(x - th * 0.38, base);
      ctx.lineTo(x, base - th);
      ctx.lineTo(x + th * 0.38, base);
    }
    ctx.rect(0, L.groundY - H * 0.016, W, H * 0.02);
    ctx.fill();
  }

  // ------------------------------------------------------------ meadow, soil, roots, groundwater (cached)
  private drawGround(v: Visuals) {
    const L = this.layout;
    const d = this.disp;
    const key = [this.W, this.H, this.seed, d.root.toFixed(3), d.water.toFixed(3), d.waterAlert.toFixed(2), v.fungi, v.taproot, v.soaked].join('|');
    if (key === this.groundKey) return;
    this.groundKey = key;

    const c = this.groundLayer.getContext('2d')!;
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    c.clearRect(0, 0, this.W, this.H);
    const top = L.groundY;
    const bot = L.H;
    const sh = bot - top;

    // Soil strata
    const soil = c.createLinearGradient(0, top, 0, bot);
    soil.addColorStop(0, v.soaked ? '#3d2a1e' : '#5b3f2c');
    soil.addColorStop(0.45, v.soaked ? '#35261c' : '#4a3424');
    soil.addColorStop(0.46, v.soaked ? '#3f3226' : '#6b5038');
    soil.addColorStop(1, v.soaked ? '#3a2e24' : '#5e4732');
    c.fillStyle = soil;
    c.fillRect(0, top, L.W, sh);

    const rng = mulberry32(this.seed ^ 0x51);
    // Pebbles
    for (let i = 0; i < 26; i++) {
      c.fillStyle = `rgba(${150 + rng() * 40},${135 + rng() * 30},${115 + rng() * 25},0.55)`;
      c.beginPath();
      c.ellipse(rng() * L.W, top + sh * (0.15 + rng() * 0.8), 2 + rng() * 5, 1.5 + rng() * 3, rng() * 3, 0, Math.PI * 2);
      c.fill();
    }
    c.fillStyle = 'rgba(255,240,220,0.07)';
    for (let i = 0; i < 90; i++) {
      c.beginPath();
      c.arc(rng() * L.W, top + rng() * sh, 0.6 + rng() * 1.3, 0, Math.PI * 2);
      c.fill();
    }

    // Groundwater: rises with your water surplus; dry soil when thirsty.
    // Barely there while the water is comfortably healthy; clear and blue when it nears or leaves
    // the healthy zone (too little or too much), so it catches the eye only when it matters.
    const wy = bot - sh * d.water;
    const wa = 0.1 + 0.9 * clamp01(d.waterAlert);
    const wg = c.createLinearGradient(0, wy, 0, bot);
    wg.addColorStop(0, `rgba(110,170,225,${(0.55 * wa).toFixed(3)})`);
    wg.addColorStop(1, `rgba(60,120,190,${(0.75 * wa).toFixed(3)})`);
    c.fillStyle = wg;
    c.beginPath();
    c.moveTo(0, bot);
    for (let x = 0; x <= L.W; x += 6) c.lineTo(x, wy + Math.sin(x * 0.05) * 2.5);
    c.lineTo(L.W, bot);
    c.fill();
    c.strokeStyle = `rgba(200,230,255,${(0.6 * wa).toFixed(3)})`;
    c.lineWidth = 1.5;
    c.beginPath();
    for (let x = 0; x <= L.W; x += 6) (x === 0 ? c.moveTo.bind(c) : c.lineTo.bind(c))(x, wy + Math.sin(x * 0.05) * 2.5);
    c.stroke();

    // Roots
    if (this.rootStKey !== `${this.seed}`) {
      this.rootStKey = `${this.seed}`;
      this.rootSt = generate({ seed: this.seed ^ 0xa11ce, maxLevel: 6, spread: 0.6, droop: 0, lengthDecay: 0.74, baseAngle: Math.PI, triChance: 0.4, spotsPerNode: 0, trunkWidth: 0.07 });
      const fr = mulberry32(this.seed ^ 0xf00);
      this.fungi = Array.from({ length: 44 }, () => ({ x: fr() - 0.5, y: fr(), a: fr() * Math.PI * 2, l: 6 + fr() * 16 }));
    }
    if (v.fungi) {
      c.strokeStyle = 'rgba(245,240,225,0.35)';
      c.lineWidth = 0.8;
      c.beginPath();
      for (const f of this.fungi) {
        const x = L.cx + f.x * L.W * 0.7;
        const y = top + 8 + f.y * sh * 0.7;
        c.moveTo(x, y);
        c.quadraticCurveTo(x + Math.cos(f.a) * f.l, y + Math.sin(f.a) * f.l * 0.4, x + Math.cos(f.a + 0.6) * f.l * 1.6, y + Math.sin(f.a + 0.6) * f.l);
      }
      c.stroke();
    }
    if (v.taproot) {
      c.strokeStyle = '#e2cfa8';
      c.lineWidth = 4;
      c.beginPath();
      c.moveTo(L.cx, top);
      c.bezierCurveTo(L.cx + 6, top + sh * 0.4, L.cx - 6, top + sh * 0.7, L.cx + 2, bot - 4);
      c.stroke();
    }
    const st = this.rootSt!;
    const rs = Math.min((sh * 0.9) / Math.max(0.1, st.maxY), (L.W * 0.45) / Math.max(-st.minX, st.maxX, 0.1));
    drawRoots(c, st, d.root, L.cx, top - 1, rs, v.soaked ? '#8f7a5a' : '#dcc59d');

    // Meadow surface: grass band, blades and a few wildflowers.
    c.fillStyle = v.soaked ? '#5f8d4e' : '#79ad5a';
    c.fillRect(0, top - 3, L.W, 7);
    const gr = mulberry32(77);
    c.strokeStyle = v.soaked ? '#4f7c40' : '#5f9a45';
    c.lineWidth = 1.4;
    c.lineCap = 'round';
    c.beginPath();
    for (let x = 0; x < L.W; x += 3 + gr() * 4) {
      const hgt = 4 + gr() * 9;
      c.moveTo(x, top + 1);
      c.quadraticCurveTo(x + (gr() - 0.5) * 3, top - hgt * 0.6, x + (gr() - 0.5) * 6, top - hgt);
    }
    c.stroke();
    const colors = ['#f7f3e8', '#f4d35e', '#e7a1c4', '#b9a7f0'];
    for (let i = 0; i < 16; i++) {
      const x = gr() * L.W;
      if (Math.abs(x - L.cx) < 18) continue;
      c.fillStyle = colors[i % colors.length];
      c.beginPath();
      c.arc(x, top - 6 - gr() * 6, 1.8, 0, Math.PI * 2);
      c.fill();
    }
    // Puddles when the soil is soaked.
    if (v.soaked) {
      c.fillStyle = 'rgba(140,190,230,0.75)';
      for (const px of [0.18, 0.36, 0.7, 0.86]) {
        c.beginPath();
        c.ellipse(L.W * px, top + 1, 16, 3, 0, 0, Math.PI * 2);
        c.fill();
      }
    }
    // Shade under the canopy edge for depth.
    c.fillStyle = 'rgba(0,0,0,0.12)';
    c.fillRect(0, top + 4, L.W, 3);
  }

  private drawWorms(time: number) {
    const L = this.layout;
    const c = this.ctx;
    const sh = L.H - L.groundY;
    c.strokeStyle = '#d98c8c';
    c.lineWidth = 3;
    c.lineCap = 'round';
    for (let i = 0; i < 3; i++) {
      const bx = ((i * 0.31 + time * 0.004 * (i % 2 ? 1 : -1) + 1.7) % 1) * L.W;
      const by = L.groundY + sh * (0.18 + i * 0.12);
      c.beginPath();
      for (let k = 0; k <= 10; k++) {
        const x = bx + k * 1.8;
        const y = by + Math.sin(k * 0.8 + time * 2 + i) * 2;
        k === 0 ? c.moveTo(x, y) : c.lineTo(x, y);
      }
      c.stroke();
    }
  }

  private drawSeedlings() {
    const s = this.disp.seedlings;
    if (s <= 0.001) return;
    const L = this.layout;
    const c = this.ctx;
    const spots = [0.1, 0.25, 0.75, 0.9, 0.38, 0.62];
    spots.forEach((px, i) => {
      const grow = clamp01(s * 1.4 - i * 0.08);
      if (grow <= 0) return;
      const x = L.W * px;
      const hgt = (14 + (i % 3) * 7) * grow;
      c.strokeStyle = '#7a5a3c';
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(x, L.groundY);
      c.lineTo(x, L.groundY - hgt);
      c.stroke();
      c.fillStyle = '#6aaf5c';
      c.beginPath();
      c.ellipse(x - 4 * grow, L.groundY - hgt, 5 * grow, 2.6 * grow, -0.5, 0, Math.PI * 2);
      c.ellipse(x + 4 * grow, L.groundY - hgt - 2, 5 * grow, 2.6 * grow, 0.5, 0, Math.PI * 2);
      c.fill();
    });
  }

  private drawWeather(time: number) {
    const c = this.ctx;
    const L = this.layout;
    const rain = this.disp.rain;
    if (rain > 0.02) {
      c.strokeStyle = `rgba(200,220,240,${0.55 * rain})`;
      c.lineWidth = 1.2;
      c.beginPath();
      const n = Math.floor(this.drops.length * rain);
      for (let i = 0; i < n; i++) {
        const d = this.drops[i];
        d.y += d.v * this.lastDt * 1.6;
        if (d.y > 1) {
          d.y -= 1;
          d.x = Math.random();
        }
        const x = d.x * L.W;
        const y = d.y * L.groundY;
        c.moveTo(x, y);
        c.lineTo(x - 2, y + 9);
      }
      c.stroke();
    }
    const heat = this.disp.heat;
    if (heat > 0.02) {
      // Heat shimmer above the meadow.
      c.strokeStyle = `rgba(255,240,210,${0.35 * heat})`;
      c.lineWidth = 1;
      c.beginPath();
      for (let row = 0; row < 4; row++) {
        const y = L.groundY - 14 - row * 12;
        for (let x = 0; x <= L.W; x += 4) {
          const yy = y + Math.sin(x * 0.06 + time * 3 + row) * 2;
          x === 0 ? c.moveTo(x, yy) : c.lineTo(x, yy);
        }
      }
      c.stroke();
    }
  }

  /** The ant event: a big ant marches back and forth along the meadow, waiting to be tapped. */
  private updateAnt(v: Visuals, time: number) {
    if (!v.ant) {
      this.ant = null;
      return;
    }
    const L = this.layout;
    const x = L.W * (0.5 + 0.4 * Math.sin(time * 0.35));
    const y = L.groundY - 4;
    this.ant = { x, y: y - 4 };
    const dir = Math.cos(time * 0.35) >= 0 ? 1 : -1;
    const c = this.ctx;
    const step = Math.sin(time * 18);
    c.save();
    c.translate(x, y);
    c.scale(dir, 1);
    // Legs, three a side, scuttling.
    c.strokeStyle = '#3a1a10';
    c.lineWidth = 1.4;
    c.lineCap = 'round';
    c.beginPath();
    for (const [lx, k] of [[-2, 1], [1, -1], [4, 1]] as const) {
      const sw = step * 2.5 * k;
      c.moveTo(lx, -4);
      c.lineTo(lx - 3 + sw, 3);
      c.moveTo(lx, -4);
      c.lineTo(lx + 3 - sw, 3);
    }
    // Antennae.
    c.moveTo(10, -7);
    c.lineTo(14, -12 + step * 0.6);
    c.moveTo(10, -7);
    c.lineTo(15, -9 - step * 0.6);
    c.stroke();
    // Abdomen, waist, head.
    c.fillStyle = '#6b2a17';
    c.beginPath();
    c.ellipse(-8, -5, 6.5, 4.6, -0.15, 0, Math.PI * 2);
    c.ellipse(1.5, -5, 3.8, 2.6, 0, 0, Math.PI * 2);
    c.ellipse(9, -6.5, 3.6, 3.2, 0, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = 'rgba(255,220,200,0.45)';
    c.beginPath();
    c.ellipse(-9.5, -7, 2.4, 1.3, -0.3, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#ffffff';
    c.beginPath();
    c.arc(10.4, -7.4, 1, 0, Math.PI * 2);
    c.fill();
    c.restore();
    // Soft halo so it reads as tappable.
    c.strokeStyle = `rgba(255,230,120,${0.45 + 0.3 * Math.sin(time * 6)})`;
    c.lineWidth = 2;
    c.beginPath();
    c.arc(x, y - 4, 18, 0, Math.PI * 2);
    c.stroke();
  }

  private updateBee(v: Visuals, time: number) {
    if (!v.bee) {
      this.bee = null;
      return;
    }
    const L = this.layout;
    const x = L.W * (0.5 + 0.38 * Math.sin(time * 0.7));
    const y = L.groundY * (0.45 + 0.22 * Math.sin(time * 1.3 + 1));
    this.bee = { x, y };
    const c = this.ctx;
    const dir = Math.cos(time * 0.7) >= 0 ? 1 : -1;
    // Wings
    c.fillStyle = 'rgba(255,255,255,0.8)';
    const flap = Math.abs(Math.sin(time * 30)) * 5 + 3;
    c.beginPath();
    c.ellipse(x - 2 * dir, y - 6, 5, flap, -0.3 * dir, 0, Math.PI * 2);
    c.ellipse(x + 3 * dir, y - 6, 4, flap * 0.8, 0.3 * dir, 0, Math.PI * 2);
    c.fill();
    // Body
    c.fillStyle = '#f2c230';
    c.beginPath();
    c.ellipse(x, y, 9, 6, 0, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = '#3a2a10';
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(x - 2, y - 5.5);
    c.lineTo(x - 2, y + 5.5);
    c.moveTo(x + 3, y - 5);
    c.lineTo(x + 3, y + 5);
    c.stroke();
    c.fillStyle = '#3a2a10';
    c.beginPath();
    c.arc(x + 8 * dir, y - 1, 2.5, 0, Math.PI * 2);
    c.fill();
    // Soft halo so it reads as tappable.
    c.strokeStyle = `rgba(255,230,120,${0.4 + 0.3 * Math.sin(time * 6)})`;
    c.lineWidth = 2;
    c.beginPath();
    c.arc(x, y, 18, 0, Math.PI * 2);
    c.stroke();
  }

  // ------------------------------------------------------------ tree (cached)
  private renderTreeLayer(v: Visuals) {
    const d = this.disp;
    const stKey = `${this.seed}|${v.spread}|${v.droop}`;
    if (stKey !== this.treeStKey) {
      this.treeStKey = stKey;
      this.treeSt = generate({ seed: this.seed, maxLevel: 8, spread: v.spread, droop: v.droop, lengthDecay: 0.77, baseAngle: 0, triChance: triChanceFor(v.droop), spotsPerNode: 6, trunkWidth: 0.11 });
      this.treeKey = '';
    }
    // Feathery (mimosa) leaves fold up at night, and flinch shut when tapped with Touch-Me-Not.
    this.touch = Math.max(0, this.touch - this.lastDt / 3);
    const look: Look = v.look.leafShape === 'feather' ? { ...v.look, fold: this.foldFor(v.touchFold) } : v.look;
    const key = [this.W, this.H, stKey, d.growth.toFixed(4), d.depth.toFixed(3), Math.floor(d.leaves), Math.floor(d.blossoms), Math.floor(d.fruit), d.width.toFixed(3), JSON.stringify(look)].join('|');
    if (key === this.treeKey) return;
    this.treeKey = key;

    const L = this.layout;
    const st = this.treeSt!;
    const scale = this.fitScale(st) * (0.12 + 0.88 * d.growth);
    const sized: Look = { ...look, leafSize: look.leafSize * (0.5 + 0.5 * d.growth) * Math.min(1.25, Math.max(0.8, L.W / 390)) };

    const c = this.treeLayer.getContext('2d')!;
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    c.clearRect(0, 0, this.W, this.H);
    this.lastDraw = drawTree(c, st, { depth: d.depth, leaves: d.leaves, blossoms: d.blossoms, fruit: d.fruit, widthMul: d.width }, sized, L.cx, L.groundY, scale);
    this.nodes = nodeMap(this.lastDraw.nodes);
    this.maxLevel = this.lastDraw.nodes.reduce((m, n) => Math.max(m, n.f > 0.5 ? n.level : 0), 0);
  }

  // ------------------------------------------------------------ the grove of past trees
  /** Where a past tree stands, and how small it is drawn relative to the main tree. */
  private groveSpot(slot: number) {
    const L = this.layout;
    const s = GROVE_SPOTS[slot % GROVE_SPOTS.length];
    return { x: L.W * s.x, y: L.groundY - (s.far ? L.H * 0.014 : L.H * 0.004), k: s.far ? 0.27 : 0.36, far: s.far };
  }

  /** How far feathery leaves are folded: by night, or by a recent tap. In steps, so the cached tree redraws rarely. */
  private foldFor(touchable: boolean): number {
    const night = clamp01((this.disp.night - 0.15) / 0.7);
    const touch = touchable ? clamp01(this.touch * 1.6) : 0;
    return Math.round(Math.max(night, touch) * 10) / 10;
  }

  /** Scale that makes a structure fill the space the main tree grows into. */
  private fitScale(st: Structure) {
    const L = this.layout;
    const availH = L.groundY - Math.max(70, L.H * 0.13);
    const availW = L.W * 0.47;
    return Math.min(availH / (-st.minY + 0.2), availW / Math.max(-st.minX, st.maxX, 0.3)) * 0.92;
  }

  /** While the fruit falls: the transform that carries the old tree back to its grove spot. */
  private fallMove(): { x: number; y: number; k: number } | null {
    const f = this.falling;
    if (!f || f.t < FALL_MOVE_START) return null;
    const L = this.layout;
    const t = clamp01((f.t - FALL_MOVE_START) / FALL_MOVE);
    const e = t * t * (3 - 2 * t);
    const s = this.groveSpot(f.slot);
    return { x: L.cx + (s.x - L.cx) * e, y: L.groundY + (s.y - L.groundY) * e, k: 1 + (s.k - 1) * e };
  }

  private drawGrove(v: Visuals) {
    if (v.grove.length === 0) return;
    const fold = v.grove.some((t) => t.look.leafShape === 'feather') ? this.foldFor(false) : 0;
    const key = [this.W, this.H, fold, ...v.grove.map((t) => `${t.slot}:${t.seed}:${t.spread}:${t.droop}:${JSON.stringify(t.look)}:${t.growth.toFixed(3)}:${t.display.depth.toFixed(2)}:${Math.floor(t.display.leaves)}:${Math.floor(t.display.blossoms)}:${Math.floor(t.display.fruit)}`)].join('|');
    if (key !== this.groveKey) {
      this.groveKey = key;
      const c = this.groveLayer.getContext('2d')!;
      c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      c.clearRect(0, 0, this.W, this.H);
      const L = this.layout;
      const wScale = Math.min(1.25, Math.max(0.8, L.W / 390));
      // Far trees first, then a light haze over them; near trees on top, with a lighter haze.
      for (const far of [true, false]) {
        for (const t of v.grove) {
          const spot = this.groveSpot(t.slot);
          if (spot.far !== far) continue;
          const stKey = `${t.seed}|${t.spread}|${t.droop}`;
          let st = this.groveSt.get(stKey);
          if (!st) {
            st = generate({ seed: t.seed, maxLevel: 8, spread: t.spread, droop: t.droop, lengthDecay: 0.77, baseAngle: 0, triChance: triChanceFor(t.droop), spotsPerNode: 6, trunkWidth: 0.11 });
            this.groveSt.set(stKey, st);
          }
          const scale = this.fitScale(st) * (0.12 + 0.88 * t.growth) * spot.k;
          const look = { ...t.look, leafSize: Math.max(2, t.look.leafSize * (0.5 + 0.5 * t.growth) * wScale * spot.k * 1.5), blossomSize: Math.max(1.6, t.look.blossomSize * spot.k * 1.5), fold: t.look.leafShape === 'feather' ? fold : 0 };
          drawTree(c, st, t.display, look, spot.x, spot.y, scale);
        }
        c.globalCompositeOperation = 'source-atop';
        c.fillStyle = far ? 'rgba(214,232,236,0.38)' : 'rgba(214,232,236,0.16)';
        c.fillRect(0, 0, this.W, this.H);
        c.globalCompositeOperation = 'source-over';
      }
    }
    this.ctx.drawImage(this.tinted(this.groveLayer, this.groveNight, 0.62), 0, 0, this.W, this.H);
  }

  // ------------------------------------------------------------ seasons
  /** A blanket of snow over the meadow in winter. */
  private drawSnowCover(v: Visuals) {
    const snow = v.seasons.snow;
    if (snow < 0.02) return;
    const c = this.ctx;
    const L = this.layout;
    c.save();
    c.globalAlpha = Math.min(1, snow * 1.2);
    c.fillStyle = '#f4f7fb';
    c.beginPath();
    c.moveTo(0, L.groundY + 4);
    for (let x = 0; x <= L.W; x += 10) c.lineTo(x, L.groundY - 5 - Math.sin(x * 0.09) * 2 - Math.sin(x * 0.023 + 1) * 3);
    c.lineTo(L.W, L.groundY + 4);
    c.closePath();
    c.fill();
    c.fillStyle = 'rgba(200,214,232,0.7)';
    c.fillRect(0, L.groundY + 2, L.W, 3);
    c.restore();
  }

  /** Gentle snowfall early in winter. */
  private drawSnowfall(v: Visuals) {
    const u = v.seasons.year;
    const amount = v.seasons.snow * (u < 3.7 ? 1 : 1 - (u - 3.7) / 0.15);
    if (amount < 0.03) return;
    const c = this.ctx;
    const L = this.layout;
    if (this.flakes.length === 0) {
      const r = mulberry32(5);
      this.flakes = Array.from({ length: 70 }, () => ({ x: r(), y: r(), v: 0.04 + r() * 0.05, p: r() * 6.3 }));
    }
    c.fillStyle = '#ffffff';
    const n = Math.floor(this.flakes.length * amount);
    for (let i = 0; i < n; i++) {
      const f = this.flakes[i];
      f.y += f.v * this.lastDt;
      f.p += this.lastDt;
      if (f.y > 1) {
        f.y -= 1;
        f.x = Math.random();
      }
      c.globalAlpha = 0.85 * amount;
      c.beginPath();
      c.arc(f.x * L.W + Math.sin(f.p * 1.3) * 6, f.y * L.groundY, 1.2 + (i % 3) * 0.5, 0, Math.PI * 2);
      c.fill();
    }
    c.globalAlpha = 1;
  }

  // ------------------------------------------------------------ night
  private drawStarsAndMoon(time: number, night: number, rain: number) {
    if (night < 0.02) return;
    const { ctx, W, H } = this;
    const L = this.layout;
    if (this.stars.length === 0) {
      const r = mulberry32(99);
      this.stars = Array.from({ length: 70 }, () => ({ x: r(), y: r() * r(), r: 0.5 + r() * 1.1, p: r() * 6.3 }));
    }
    const vis = night * night * (1 - rain * 0.85);
    ctx.fillStyle = '#ffffff';
    for (const s of this.stars) {
      ctx.globalAlpha = vis * (0.55 + 0.45 * Math.sin(time * 0.8 + s.p));
      ctx.beginPath();
      ctx.arc(s.x * W, s.y * (L.groundY - H * 0.12), s.r, 0, Math.PI * 2);
      ctx.fill();
    }
    // The moon rises as the sun sets.
    const mx = W * 0.64;
    const my = L.groundY + 20 - Math.min(1, night * 1.2) * (L.groundY + 20 - H * 0.13);
    const mr = 13;
    ctx.globalAlpha = night * (1 - rain * 0.7);
    const glow = ctx.createRadialGradient(mx, my, mr, mx, my, mr * 4);
    glow.addColorStop(0, 'rgba(220,230,255,0.25)');
    glow.addColorStop(1, 'rgba(220,230,255,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(mx - mr * 4, my - mr * 4, mr * 8, mr * 8);
    ctx.fillStyle = '#f1f0e2';
    ctx.beginPath();
    ctx.arc(mx, my, mr, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(200,198,180,0.6)';
    ctx.beginPath();
    ctx.arc(mx - 4, my - 3, 3, 0, Math.PI * 2);
    ctx.arc(mx + 4, my + 4, 2.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  /** Northern lights: soft green ribbons rippling high in the night sky. */
  private drawAurora(time: number, night: number, rain: number) {
    const vis = night * night * (1 - rain * 0.9);
    if (vis < 0.02) return;
    const { ctx, W } = this;
    const L = this.layout;
    const top = L.groundY * 0.16;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let band = 0; band < 3; band++) {
      const base = top + band * L.groundY * 0.07;
      const g = ctx.createLinearGradient(0, base - 30, 0, base + 30);
      const hue = band === 1 ? 'rgba(120,220,200,' : 'rgba(110,240,150,';
      g.addColorStop(0, hue + '0)');
      g.addColorStop(0.5, hue + (0.34 * vis).toFixed(3) + ')');
      g.addColorStop(1, hue + '0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      const wave = (x: number) => Math.sin(x / W * 5 + time * 0.25 + band * 1.7) * 12 + Math.sin(x / W * 11 - time * 0.4 + band) * 5;
      ctx.moveTo(0, base - 30 + wave(0));
      for (let x = 0; x <= W; x += 12) ctx.lineTo(x, base - 18 + wave(x));
      for (let x = W; x >= 0; x -= 12) ctx.lineTo(x, base + 18 + wave(x) * 0.6);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  /** Darken the meadow and soil at night; glowing fungi shine through. */
  private shadeGround(time: number, v: Visuals) {
    const night = this.disp.night;
    if (night < 0.01) return;
    const { ctx, W, H } = this;
    const L = this.layout;
    ctx.fillStyle = `rgba(14,20,48,${0.6 * night})`;
    ctx.fillRect(0, L.groundY - 16, W, H - L.groundY + 16);
    if (v.fungi && v.night.glowfungi) {
      const sh = H - L.groundY;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineWidth = 1.6;
      ctx.lineCap = 'round';
      ctx.strokeStyle = `rgba(90,190,255,${night * (0.45 + 0.15 * Math.sin(time * 0.9))})`;
      ctx.beginPath();
      for (const f of this.fungi) {
        const x = L.cx + f.x * L.W * 0.7;
        const y = L.groundY + 8 + f.y * sh * 0.7;
        ctx.moveTo(x, y);
        ctx.quadraticCurveTo(x + Math.cos(f.a) * f.l, y + Math.sin(f.a) * f.l * 0.4, x + Math.cos(f.a + 0.6) * f.l * 1.6, y + Math.sin(f.a + 0.6) * f.l);
      }
      ctx.stroke();
      ctx.restore();
    }
  }

  /** The cached tree, tinted blue-dark at night (only the tree's own pixels). */
  private nightTree(): HTMLCanvasElement {
    return this.tinted(this.treeLayer, this.treeNight, 0.58);
  }

  /** `src` darkened toward night blue into `dst` (only its own pixels). */
  private tinted(src: HTMLCanvasElement, dst: HTMLCanvasElement, strength: number): HTMLCanvasElement {
    const night = this.disp.night;
    if (night < 0.01) return src;
    const c = dst.getContext('2d')!;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalCompositeOperation = 'source-over';
    c.clearRect(0, 0, dst.width, dst.height);
    c.drawImage(src, 0, 0);
    c.globalCompositeOperation = 'source-atop';
    c.fillStyle = `rgba(16,24,58,${strength * night})`;
    c.fillRect(0, 0, dst.width, dst.height);
    c.globalCompositeOperation = 'source-over';
    return dst;
  }

  /** Night upgrades that glow on the tree itself (drawn inside the tree's sway). */
  private drawTreeGlows(time: number, v: Visuals) {
    const night = this.disp.night;
    if (night < 0.02) return;
    const c = this.ctx;
    const L = this.layout;
    c.save();
    c.globalCompositeOperation = 'lighter';
    if (v.night.starch) {
      const hgt = (L.groundY - L.H * 0.12) * (0.15 + 0.3 * this.disp.growth);
      const g = c.createRadialGradient(L.cx, L.groundY - hgt * 0.5, 2, L.cx, L.groundY - hgt * 0.5, hgt * 0.7);
      g.addColorStop(0, `rgba(255,190,90,${0.32 * night})`);
      g.addColorStop(1, 'rgba(255,190,90,0)');
      c.fillStyle = g;
      c.fillRect(L.cx - hgt, L.groundY - hgt * 1.2, hgt * 2, hgt * 1.2);
    }
    if (v.night.moonflower) {
      c.fillStyle = `rgba(230,235,255,${0.3 * night})`;
      const pts = this.lastDraw.blossomPoints;
      for (let i = 0; i < Math.min(60, pts.length); i++) {
        const p = pts[(i * 7) % pts.length];
        c.beginPath();
        c.arc(p.x, p.y, 4.5, 0, Math.PI * 2);
        c.fill();
      }
    }
    if (v.night.moonleaf) {
      // Slow silver shimmer, a few leaves at a time.
      const pts = this.lastDraw.leafPoints;
      c.fillStyle = '#c8d4ff';
      for (let i = 0; i < Math.min(18, pts.length); i++) {
        const p = pts[(i * 13) % pts.length];
        const a = Math.max(0, Math.sin(time * 0.5 + i * 1.9)) ** 3;
        c.globalAlpha = a * 0.4 * night;
        c.beginPath();
        c.arc(p.x, p.y, 2.6, 0, Math.PI * 2);
        c.fill();
      }
      c.globalAlpha = 1;
    }
    c.restore();
  }

  private drawFireflies(time: number, v: Visuals) {
    const night = this.disp.night;
    if (!v.night.fireflies || night < 0.05) return;
    const c = this.ctx;
    const L = this.layout;
    const pts = this.lastDraw.leafPoints;
    c.save();
    c.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 12; i++) {
      const base = pts.length ? pts[(i * 17) % pts.length] : { x: L.cx, y: L.groundY - 40 };
      const x = base.x + Math.sin(time * 0.37 + i * 2.1) * 22 + Math.sin(time * 0.9 + i) * 6;
      const y = base.y + Math.cos(time * 0.29 + i * 1.3) * 16;
      const blink = Math.max(0, Math.sin(time * 1.1 + i * 2.4)) ** 2 * night;
      if (blink < 0.03) continue;
      const g = c.createRadialGradient(x, y, 0, x, y, 7);
      g.addColorStop(0, `rgba(230,255,140,${0.9 * blink})`);
      g.addColorStop(1, 'rgba(230,255,140,0)');
      c.fillStyle = g;
      c.fillRect(x - 7, y - 7, 14, 14);
    }
    c.restore();
  }

  // ------------------------------------------------------------ animals that moved in
  private sprite(id: AnimalId, width: number) {
    let s = this.sprites.get(id);
    if (!s || s.w !== width) {
      const day = animalCanvas(id, width, false, this.dpr);
      const night = document.createElement('canvas');
      night.width = day.width;
      night.height = day.height;
      const c = night.getContext('2d')!;
      c.drawImage(day, 0, 0);
      c.globalCompositeOperation = 'source-atop';
      c.fillStyle = 'rgba(16,24,58,0.58)';
      c.fillRect(0, 0, night.width, night.height);
      const a = ANIMAL_BY_ID[id];
      s = { day, night, w: width, h: (width * a.art[1]) / a.art[0] };
      this.sprites.set(id, s);
    }
    return s;
  }

  /** Draw a sprite centred on (x, y), its feet at y when `anchorBottom`. */
  private drawSprite(id: AnimalId, width: number, x: number, y: number, o: { flip?: boolean; sx?: number; sy?: number; alpha?: number; anchorBottom?: boolean; rotate?: number } = {}) {
    const s = this.sprite(id, width);
    const c = this.ctx;
    const night = this.disp.night;
    c.save();
    c.translate(x, y);
    if (o.rotate) c.rotate(o.rotate);
    c.scale((o.flip ? -1 : 1) * (o.sx ?? 1), o.sy ?? 1);
    const top = o.anchorBottom ? -s.h : -s.h / 2;
    const base = c.globalAlpha * (o.alpha ?? 1);
    c.globalAlpha = base;
    c.drawImage(s.day, -s.w / 2, top, s.w, s.h);
    if (night > 0.01) {
      c.globalAlpha = base * night;
      c.drawImage(s.night, -s.w / 2, top, s.w, s.h);
    }
    c.restore();
  }

  /**
   * Walk a remembered position toward its target at a calm pace (`maxSpeed` px/s), slowing down
   * on arrival. Until the tree has first grown in after loading, animals simply sit in place.
   */
  private glide(key: string, x: number, y: number, maxSpeed = 12): Point {
    let p = this.glidePos.get(key);
    if (!p || !this.settled) {
      p = { x, y };
      this.glidePos.set(key, p);
      return p;
    }
    const dx = x - p.x;
    const dy = y - p.y;
    const dist = Math.hypot(dx, dy);
    if (dist > 0.01) {
      const step = Math.min(dist, Math.min(maxSpeed, 1.5 + dist * 0.6) * this.lastDt);
      p.x += (dx / dist) * step;
      p.y += (dy / dist) * step;
    }
    return p;
  }


  /** Animals that sit on the tree (drawn inside the tree's sway). */
  private drawTreeAnimals(time: number, v: Visuals) {
    const has = (id: AnimalId) => v.animals.includes(id);
    const L = this.layout;
    const night = this.disp.night;
    const dt = this.lastDt;
    if (this.nodes.size === 0) return;
    const top = this.maxLevel;
    if (has('ladybug')) {
      const b = this.updateCrawler('ladybug', dt, (n) => n.f > 0.6 && n.level >= Math.max(0, this.maxLevel - 2), 9, 7);
      if (b) this.drawSprite('ladybug', 10, b.pos.x, b.pos.y - 2, { rotate: b.angle });
    }
    // A species' own friend only lives in trees of that species.
    const mine = (id: AnimalId) => has(id) && ANIMAL_BY_ID[id].species === v.species;
    if (mine('stagbeetle')) {
      // Slowly clambers along the trunk and the thick lower limbs.
      const b = this.updateCrawler('stagbeetle', dt, (n) => n.f > 0.8 && n.level <= 2, 5, 3);
      if (b) this.drawSprite('stagbeetle', 16, b.pos.x, b.pos.y, { rotate: b.angle });
    }
    if (mine('woodpecker')) {
      // Clings to the side of the trunk, moves up now and then, and drums in short bursts.
      const trunk = this.nodes.get(1);
      if (trunk) {
        const k = Math.floor(time / 23);
        const f = 0.35 + (0.45 * (((k * 2654435761) >>> 0) % 1000)) / 1000;
        const at = this.glide('woodpecker', trunk.sx + (trunk.ex - trunk.sx) * f, trunk.sy + (trunk.ey - trunk.sy) * f, 10);
        const len = Math.hypot(trunk.ex - trunk.sx, trunk.ey - trunk.sy) / Math.max(0.05, trunk.f);
        const half = Math.max(2, 0.055 * len * this.disp.width);
        const drum = Math.sin(time * 0.9) > 0.6 ? Math.max(0, Math.sin(time * 40)) * 1.6 : 0;
        this.drawSprite('woodpecker', 20, at.x + half + 5 - drum, at.y + 8, { flip: true, anchorBottom: true });
      }
    }
    if (mine('bullfinch')) {
      // Middle branches, among the buds.
      const r = this.updateBird('bullfinch', time, dt, (n) => n.f > 0.95 && n.level >= Math.max(1, top - 3) && n.level <= Math.max(1, top - 2), 0.6);
      if (r) {
        if (r.flying) this.drawFlyingBird('bullfinch', 20, r.pos, r.dir, time, '#2a2a2e');
        else this.drawSprite('bullfinch', 20, r.pos.x, r.pos.y - 2, { flip: r.facing > 0, anchorBottom: true });
      }
    }
    if (mine('ringdove')) {
      // Sits on a sturdy lower bough, bobbing its head as it coos; flies off now and then.
      const r = this.updateBird('ringdove', time, dt, (n) => n.f > 0.95 && n.level >= 1 && n.level <= Math.max(1, Math.min(2, top - 2)), 0.8);
      if (r) {
        if (r.flying) this.drawFlyingBird('ringdove', 24, r.pos, r.dir, time, '#a59d94');
        else {
          const coo = Math.sin(time * 0.5) > 0.6 ? Math.max(0, Math.sin(time * 7)) * 1.5 : 0;
          this.drawSprite('ringdove', 24, r.pos.x, r.pos.y - 1, { flip: r.facing > 0, anchorBottom: true, sy: 1 - coo * 0.03 });
        }
      }
    }
    if (mine('hummingbird')) {
      // By day it darts from blossom to blossom (or leaf to leaf) and hovers there; at night it
      // sleeps on a twig in the crown.
      const pts = this.lastDraw?.blossomPoints.length ? this.lastDraw.blossomPoints : this.lastDraw?.leafPoints ?? [];
      const perch = [...this.nodes.values()].find((n) => n.f > 0.95 && n.level === Math.max(1, top - 1));
      if (pts.length || perch) {
        let to: Point;
        let speed = 70;
        // Which side of the flower it hovers on (+1: right of it, beak pointing left).
        let side = 0;
        if (night > 0.5 || !pts.length) {
          to = perch ? { x: perch.ex, y: perch.ey } : pts[0];
          speed = 40;
        } else {
          const k = Math.floor(time / 2.6);
          const pt = pts[((k * 2654435761) >>> 0) % pts.length];
          side = k % 2 ? 1 : -1;
          to = { x: pt.x + side * 9, y: pt.y - 2 };
        }
        const prev = this.glidePos.get('hummingbird');
        const px = prev?.x ?? to.x;
        const p = this.glide('hummingbird', to.x, to.y, speed);
        const asleep = night > 0.5 && Math.hypot(p.x - to.x, p.y - to.y) < 2;
        const hover = asleep ? 0 : Math.sin(time * 9) * 1.2;
        // Faces where it flies; once there, it turns its beak to the flower.
        if (Math.abs(p.x - px) > 0.05) this.hummDir = Math.sign(p.x - px);
        else if (side !== 0) this.hummDir = -side;
        const facing = this.hummDir;
        this.drawSprite('hummingbird', 16, p.x, p.y + (asleep ? 0 : -3) + hover, { flip: facing > 0, anchorBottom: true });
        if (!asleep) {
          // A blur of wings.
          const c = this.ctx;
          c.save();
          c.fillStyle = `rgba(235,245,250,${0.35 + 0.25 * Math.abs(Math.sin(time * 60))})`;
          c.beginPath();
          c.ellipse(p.x, p.y - 13 + hover, 6, 2.6, 0, 0, Math.PI * 2);
          c.fill();
          c.restore();
        }
      }
    }
    if (has('squirrel')) {
      // Climbs up and down the trunk, which grows smoothly with the tree.
      const trunk = this.nodes.get(1);
      const height = trunk ? Math.max(10, (trunk.sy - trunk.ey) * 0.9) : 10;
      const climb = 0.5 + 0.5 * Math.sin(time * 0.23);
      this.drawSprite('squirrel', 26, L.cx + 10, L.groundY - 6 - climb * height, { flip: Math.cos(time * 0.23) > 0, anchorBottom: true });
    }
    if (has('robin')) {
      // Outer branches; now and then flies to another one.
      const r = this.updateBird('robin', time, dt, (n) => n.f > 0.95 && n.level >= Math.max(1, top - 2) && n.level <= Math.max(1, top - 1), 0.75);
      if (r) {
        if (r.flying) this.drawFlyingBird('robin', 22, r.pos, r.dir, time, '#7a4e33');
        else {
          const hop = Math.max(0, Math.sin(time * 9)) * (Math.sin(time * 0.6) > 0.7 ? 4 : 0);
          this.drawSprite('robin', 22, r.pos.x, r.pos.y - 3 - hop, { flip: r.facing > 0, anchorBottom: true });
        }
      }
    }
    if (has('owl')) {
      // Sturdy inner branches, close to a fork.
      const o = this.updateBird('owl', time, dt, (n) => n.f > 0.95 && n.level >= 1 && n.level <= Math.max(1, Math.min(3, top - 2)), 0.85);
      if (o) {
        if (o.flying) this.drawFlyingBird('owl', 24, o.pos, o.dir, time, '#8a6a48');
        else {
          const p = o.pos;
          this.drawSprite('owl', 24, p.x, p.y + 2, { anchorBottom: true });
          if (night > 0.3) {
            // Eyes glow at night.
            const c = this.ctx;
            c.save();
            c.globalCompositeOperation = 'lighter';
            c.fillStyle = `rgba(255,220,90,${0.8 * night})`;
            const blink = Math.sin(time * 0.7) > 0.97 ? 0.2 : 1;
            for (const dx of [-2.8, 2.8]) {
              c.beginPath();
              c.ellipse(p.x + dx, p.y + 2 - 24 * 0.59, 2, 2 * blink, 0, 0, Math.PI * 2);
              c.fill();
            }
            c.restore();
          }
        }
      }
    }
  }

  /**
   * A crawler (the ladybug, the stag beetle) walks along the branches from one spot picked by `ok`
   * to another at `speed` px/s, resting in between.
   */
  private updateCrawler(key: string, dt: number, ok: (n: DrawnNode) => boolean, speed: number, seed: number) {
    const choose = (salt: number): BranchSpot | null => {
      const n = pickBranch(this.nodes.values(), ok, salt);
      return n ? { id: n.id, t: 0.4 + ((salt * 0.37) % 0.5) } : null;
    };
    let b = this.crawlers.get(key);
    if (!b) {
      const start = choose(seed);
      if (!start) return null;
      const n = this.nodes.get(start.id)!;
      b = { cur: start, target: null, pause: 2, salt: seed, pos: pointOn(n, start.t), angle: Math.atan2(n.ex - n.sx, n.sy - n.ey) };
      this.crawlers.set(key, b);
    }
    // Its branch is gone (the tree changed shape): step onto the nearest one.
    if (!this.nodes.has(b.cur.id)) b.cur = nearestSpot(b.pos, this.nodes.values()) ?? b.cur;
    if (!b.target || !this.nodes.has(b.target.id)) b.target = choose(++b.salt);
    let walking = false;
    if (b.target) {
      const arrived = b.cur.id === b.target.id && Math.abs(b.cur.t - b.target.t) < 0.01;
      if (arrived) {
        b.pause -= dt;
        if (b.pause <= 0) {
          b.target = choose(++b.salt);
          b.pause = 3 + Math.random() * 4;
        }
      } else {
        b.cur = walkToward(b.cur, b.target, this.nodes, speed * dt);
        walking = true;
      }
    }
    const n = this.nodes.get(b.cur.id);
    if (n) {
      const next = pointOn(n, b.cur.t);
      const dx = next.x - b.pos.x;
      const dy = next.y - b.pos.y;
      // Turn to face where it is crawling (the drawing faces up), smoothly and the shorter way round.
      // Only while walking, so the tree growing under a resting ladybug doesn't turn it.
      if (walking && Math.hypot(dx, dy) > 0.05 && Math.hypot(dx, dy) < 6) {
        const want = Math.atan2(dx, -dy);
        let diff = want - b.angle;
        diff = Math.atan2(Math.sin(diff), Math.cos(diff));
        b.angle += diff * lerpK(dt, 6);
      }
      b.pos = next;
    }
    return b;
  }

  /**
   * A bird sits on a branch picked by `ok`. When that branch no longer suits (the tree grew) or
   * every minute or so, it picks another and flies straight there.
   */
  private updateBird(key: string, time: number, dt: number, ok: (n: DrawnNode) => boolean, t: number): { pos: Point; flying: boolean; dir: number; facing: number } | null {
    const others = new Set([...this.birds.entries()].filter(([k]) => k !== key).map(([, b]) => b.perch.id));
    const suits = (n: DrawnNode) => ok(n) && !others.has(n.id);
    let b = this.birds.get(key);
    if (!b) {
      const salt = key.length * 11;
      const n = pickBranch(this.nodes.values(), suits, salt) ?? pickBranch(this.nodes.values(), (x) => x.f > 0.5 && !others.has(x.id), salt);
      if (!n) return null;
      b = { perch: { id: n.id, t }, pos: pointOn(n, t), flight: null, next: time + 40 + Math.random() * 40, salt, facing: n.ex - n.sx };
      this.birds.set(key, b);
    }
    const current = this.nodes.get(b.perch.id);
    let move: DrawnNode | null = null;
    if (!current || !suits(current)) move = pickBranch(this.nodes.values(), suits, b.salt);
    else if (!b.flight && time > b.next) {
      b.salt++;
      b.next = time + 45 + Math.random() * 45;
      move = pickBranch(this.nodes.values(), suits, b.salt);
    }
    if (move && move.id !== b.perch.id) {
      b.perch = { id: move.id, t };
      b.facing = move.ex - move.sx;
      if (this.settled) {
        const to = pointOn(move, t);
        b.flight = { from: { ...b.pos }, t: 0, dur: Math.min(3, Math.max(0.9, Math.hypot(to.x - b.pos.x, to.y - b.pos.y) / 70)) };
      }
    }
    const n = this.nodes.get(b.perch.id);
    if (!n) return { pos: b.pos, flying: false, dir: 0, facing: b.facing };
    const target = pointOn(n, t);
    if (b.flight) {
      b.flight.t += dt / b.flight.dur;
      if (b.flight.t >= 1) b.flight = null;
    }
    const dir = b.flight ? target.x - b.flight.from.x : 0;
    b.pos = b.flight ? flightPoint(b.flight.from, target, b.flight.t) : target;
    return { pos: b.pos, flying: !!b.flight, dir, facing: b.facing };
  }

  /** A bird in flight: tilted body and a flapping wing. */
  private drawFlyingBird(id: AnimalId, width: number, p: Point, dir: number, time: number, wing: string) {
    const c = this.ctx;
    const flap = Math.sin(time * 16);
    const s = this.sprite(id, width);
    this.drawSprite(id, width, p.x, p.y, { flip: dir > 0, anchorBottom: true, sy: 0.92 + 0.08 * flap });
    // Wing: an ellipse hinged at the shoulder, beating up and down. Darker at night.
    const night = this.disp.night;
    const rgb = [parseInt(wing.slice(1, 3), 16), parseInt(wing.slice(3, 5), 16), parseInt(wing.slice(5, 7), 16)].map((v) => Math.round(v * (1 - 0.6 * night)));
    c.save();
    c.translate(p.x, p.y - s.h * 0.55);
    c.scale(dir > 0 ? -1 : 1, 1);
    c.rotate(-0.4 + flap * 0.9);
    c.fillStyle = `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`;
    c.beginPath();
    c.ellipse(width * 0.22, 0, width * 0.32, width * 0.12, 0, 0, Math.PI * 2);
    c.fill();
    c.restore();
  }

  /** Animals that move around the scene on their own. */
  private drawFreeAnimals(time: number, v: Visuals) {
    const has = (id: AnimalId) => v.animals.includes(id);
    const L = this.layout;
    const night = this.disp.night;
    // The hedgehog hibernates through winter; butterflies are gone from late autumn until spring.
    if (has('hedgehog') && v.seasons.snow < 0.3) {
      const x = L.cx + Math.sin(time * 0.045) * L.W * 0.36;
      const movingRight = Math.cos(time * 0.045) > 0;
      const bob = Math.abs(Math.sin(time * 5)) * 0.8;
      this.drawSprite('hedgehog', 30, x, L.groundY + 3 - bob, { flip: movingRight, anchorBottom: true });
    }
    const mine = (id: AnimalId) => has(id) && ANIMAL_BY_ID[id].species === v.species;
    if (mine('mouse') && v.seasons.snow < 0.5) {
      // Scurries between spots near the trunk, nibbling a while at each.
      const k = Math.floor(time / 9);
      const off = ((((k * 2654435761) >>> 0) % 1000) / 1000 - 0.5) * L.W * 0.36;
      const p = this.glide('mouse', L.cx + off + (off > 0 ? 14 : -14), L.groundY + 2, 28);
      const moving = Math.abs(p.x - (L.cx + off + (off > 0 ? 14 : -14))) > 0.5;
      const bob = moving ? Math.abs(Math.sin(time * 14)) * 1.2 : 0;
      this.drawSprite('mouse', 17, p.x, p.y - bob, { flip: (this.mouseDir = moving ? Math.sign(L.cx + off - p.x) || this.mouseDir : this.mouseDir) > 0, anchorBottom: true });
    }
    if (mine('frog') && v.seasons.snow < 0.3) {
      // Sits in the wet grass, and every so often hops to another spot.
      const spot = (k: number) => {
        const r = (((k * 2246822519) >>> 0) % 1000) / 1000;
        return L.cx + (r < 0.5 ? -1 : 1) * L.W * (0.16 + 0.26 * ((r * 2) % 1));
      };
      const k = Math.floor(time / 12);
      const t = (time % 12) / 0.7;
      const from = spot(k - 1);
      const to = spot(k);
      const x = t < 1 ? from + (to - from) * t : to;
      const hop = t < 1 ? Math.sin(t * Math.PI) * 16 : 0;
      // A soft shadow on the grass that shrinks while it is in the air.
      const c = this.ctx;
      c.fillStyle = `rgba(20,40,10,${0.28 - hop * 0.01})`;
      c.beginPath();
      c.ellipse(x, L.groundY + 3, 11 - hop * 0.25, 3, 0, 0, Math.PI * 2);
      c.fill();
      this.drawSprite('frog', 22, x, L.groundY + 3 - hop, { flip: to > from, anchorBottom: true });
    }
    // The crown's middle: the outer branches' tips, weighted by how grown they are. It moves smoothly as
    // the tree grows, and the butterfly and bat fly straight to it when it shifts.
    let wx = 0;
    let wy = 0;
    let w = 0;
    for (const n of this.nodes.values()) {
      if (n.level < this.maxLevel - 2) continue;
      wx += n.ex * n.f;
      wy += n.ey * n.f;
      w += n.f;
    }
    const c0 = w > 0 ? { x: wx / w, y: wy / w } : { x: L.cx, y: L.groundY - 30 };
    const crown = this.glide('crown', c0.x, c0.y, 30);
    if (has('butterfly') && night < 0.9 && v.seasons.year < 2.6) {
      const x = crown.x + Math.sin(time * 0.31) * L.W * 0.22 + Math.sin(time * 1.3) * 10;
      const y = crown.y - 10 + Math.sin(time * 0.47) * 30 + Math.sin(time * 2.1) * 6;
      const flap = 0.35 + 0.65 * Math.abs(Math.sin(time * 9));
      this.drawSprite('butterfly', 20, x, y, { sx: flap, alpha: 1 - night });
    }
    if (has('bat') && night > 0.1) {
      const x = L.cx + Math.sin(time * 0.6) * L.W * 0.32;
      const y = crown.y - 30 + Math.sin(time * 1.2) * 26;
      const flap = 0.5 + 0.5 * Math.abs(Math.sin(time * 11));
      this.drawSprite('bat', 26, x, y, { sy: flap, alpha: Math.min(1, night * 1.5) });
    }
  }

  private drawDew(time: number) {
    const c = this.ctx;
    const pts = this.lastDraw.leafPoints;
    c.fillStyle = '#ffffff';
    // A few soft glints, not a glitter storm.
    for (let i = 0; i < Math.min(6, pts.length); i++) {
      const p = pts[(i * 11) % pts.length];
      const a = Math.max(0, Math.sin(time * 0.6 + i * 2.7)) ** 12;
      if (a < 0.05) continue;
      c.globalAlpha = a * 0.55 * this.treeAlpha;
      const s = 0.8 + a * 0.9;
      c.beginPath();
      c.moveTo(p.x, p.y - s * 2);
      c.lineTo(p.x + s * 0.5, p.y);
      c.lineTo(p.x, p.y + s * 2);
      c.lineTo(p.x - s * 0.5, p.y);
      c.closePath();
      c.moveTo(p.x - s * 2, p.y);
      c.lineTo(p.x, p.y + s * 0.5);
      c.lineTo(p.x + s * 2, p.y);
      c.lineTo(p.x, p.y - s * 0.5);
      c.closePath();
      c.fill();
    }
    c.globalAlpha = this.treeAlpha;
  }

  // ------------------------------------------------------------ particles
  private updateParticles(dt: number, v: Visuals) {
    // Ambient light motes: the sun feeding the leaves; more income, more motes.
    const pts = this.lastDraw.leafPoints;
    if (pts.length > 0 && !this.falling) {
      this.ambientAcc += dt * Math.min(9, v.rateLog * 1.3) * (1 - this.disp.rain * 0.8);
      while (this.ambientAcc >= 1) {
        this.ambientAcc -= 1;
        const p = pts[Math.floor(Math.random() * pts.length)];
        const sx = this.W * 0.8 + (Math.random() - 0.5) * 30;
        const sy = this.H * 0.17 + (Math.random() - 0.5) * 30;
        this.particles.push({ kind: 'ambient', x: sx, y: sy, sx, sy, cx: (sx + p.x) / 2 + (Math.random() - 0.5) * 60, cy: (sy + p.y) / 2 - 20, tx: p.x, ty: p.y, vx: 0, vy: 0, age: 0, life: 1.6 + Math.random() * 0.8 });
      }
    }
    const bl = this.lastDraw.blossomPoints;
    if (v.motes && bl.length > 0 && !this.falling) {
      this.motesAcc += dt * 2.5;
      while (this.motesAcc >= 1) {
        this.motesAcc -= 1;
        const p = bl[Math.floor(Math.random() * bl.length)];
        this.particles.push({ kind: 'pollen', x: p.x, y: p.y, sx: 0, sy: 0, cx: 0, cy: 0, tx: 0, ty: 0, vx: (Math.random() - 0.5) * 6, vy: -10 - Math.random() * 8, age: 0, life: 3.5, color: '#ffe9a0' });
      }
    }
    if (v.pollen && bl.length > 0 && !this.falling) {
      this.pollenAcc += dt * 4;
      while (this.pollenAcc >= 1) {
        this.pollenAcc -= 1;
        const p = bl[Math.floor(Math.random() * bl.length)];
        this.particles.push({ kind: 'pollen', x: p.x, y: p.y, sx: 0, sy: 0, cx: 0, cy: 0, tx: 0, ty: 0, vx: 8 + Math.random() * 14, vy: -4 - Math.random() * 6, age: 0, life: 3 });
      }
    }

    // Petal Storm: petals drift from the blossoms while they're open.
    if (v.petals && bl.length > 0 && !this.falling) {
      this.petalAcc += dt * 3 * Math.min(1, bl.length / 20);
      while (this.petalAcc >= 1) {
        this.petalAcc -= 1;
        const p = bl[Math.floor(Math.random() * bl.length)];
        this.particles.push({ kind: 'leaf', x: p.x, y: p.y, sx: 0, sy: 0, cx: 0, cy: 0, tx: 0, ty: 0, vx: 10 + Math.random() * 16, vy: 8 + Math.random() * 8, age: 0, life: 7, color: '#f6b6d0' });
      }
    }

    // Autumn: leaves drift down and settle in the grass.
    if (v.seasons.leafFall > 0.02 && pts.length > 0 && !this.falling) {
      this.leafAcc += dt * 5 * v.seasons.leafFall * Math.min(1, pts.length / 60);
      while (this.leafAcc >= 1) {
        this.leafAcc -= 1;
        const p = pts[Math.floor(Math.random() * pts.length)];
        const color = ['#d9822b', '#c4512a', '#e0a83a', '#a8432a'][Math.floor(Math.random() * 4)];
        this.particles.push({ kind: 'leaf', x: p.x, y: p.y, sx: 0, sy: 0, cx: 0, cy: 0, tx: 0, ty: 0, vx: (Math.random() - 0.3) * 12, vy: 14 + Math.random() * 10, age: 0, life: 9, color });
      }
    }

    const ground = this.layout.groundY - 3;
    for (const p of this.particles) {
      p.age += dt;
      if (p.age < 0) continue;
      const t = Math.min(1, p.age / p.life);
      switch (p.kind) {
        case 'tap':
        case 'ambient': {
          const e = p.kind === 'tap' ? t * t : t;
          const u = 1 - e;
          p.x = u * u * p.sx + 2 * u * e * p.cx + e * e * p.tx;
          p.y = u * u * p.sy + 2 * u * e * p.cy + e * e * p.ty;
          break;
        }
        case 'text':
          p.y += p.vy * dt;
          break;
        case 'fruit':
          p.vy += 520 * dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          if (p.y > ground) {
            p.y = ground;
            p.vy *= -0.35;
            p.vx *= 0.7;
          }
          break;
        case 'pollen':
        case 'rot':
          p.x += p.vx * dt + Math.sin(p.age * 3) * 0.3;
          p.y += p.vy * dt;
          break;
        case 'leaf':
          if (p.y < ground) {
            p.x += p.vx * dt + Math.sin(p.age * 2.2) * 0.6;
            p.y = Math.min(ground, p.y + p.vy * dt);
          }
          break;
      }
    }
    this.particles = this.particles.filter((p) => p.age < p.life);
  }

  private drawParticles() {
    const c = this.ctx;
    for (const p of this.particles) {
      if (p.age < 0) continue;
      const t = p.age / p.life;
      switch (p.kind) {
        case 'tap':
          c.globalAlpha = 1;
          c.fillStyle = 'rgba(255,214,90,0.35)';
          c.beginPath();
          c.arc(p.x, p.y, 7, 0, Math.PI * 2);
          c.fill();
          c.fillStyle = '#ffe9a0';
          c.beginPath();
          c.arc(p.x, p.y, 3, 0, Math.PI * 2);
          c.fill();
          break;
        case 'ambient':
          c.globalAlpha = Math.sin(t * Math.PI) * 0.8;
          c.fillStyle = '#fff6c8';
          c.beginPath();
          c.arc(p.x, p.y, 1.6, 0, Math.PI * 2);
          c.fill();
          break;
        case 'text':
          c.globalAlpha = 1 - t * t;
          c.font = '600 15px system-ui, sans-serif';
          c.textAlign = 'center';
          c.lineWidth = 3;
          c.strokeStyle = 'rgba(60,35,10,0.55)';
          c.strokeText(p.text!, p.x, p.y);
          c.fillStyle = p.color ?? '#fff4c2';
          c.fillText(p.text!, p.x, p.y);
          break;
        case 'fruit':
          c.globalAlpha = t > 0.75 ? (1 - t) / 0.25 : 1;
          c.fillStyle = this.target?.look.fruit ?? '#d9452b';
          c.beginPath();
          c.arc(p.x, p.y, 4, 0, Math.PI * 2);
          c.fill();
          break;
        case 'pollen':
          c.globalAlpha = Math.sin(t * Math.PI) * 0.7;
          if (p.color) {
            // A golden mote: a small soft glow.
            c.fillStyle = p.color;
            c.beginPath();
            c.arc(p.x, p.y, 1.8, 0, Math.PI * 2);
            c.fill();
          } else {
            c.fillStyle = '#f4d35e';
            c.fillRect(p.x, p.y, 1.6, 1.6);
          }
          break;
        case 'leaf':
          c.globalAlpha = Math.min(1, (1 - t) * 4);
          c.fillStyle = p.color ?? '#d9822b';
          c.save();
          c.translate(p.x, p.y);
          c.rotate(Math.sin(p.age * 2.2) * 0.9);
          c.beginPath();
          c.ellipse(0, 0, 3.2, 1.8, 0, 0, Math.PI * 2);
          c.fill();
          c.restore();
          break;
        case 'rot':
          c.globalAlpha = Math.sin(t * Math.PI) * 0.8;
          c.fillStyle = '#2a1c12';
          c.beginPath();
          c.arc(p.x, p.y, 2.2, 0, Math.PI * 2);
          c.fill();
          break;
      }
    }
    c.globalAlpha = 1;
  }
}

// ------------------------------------------------------------ helpers
function mix(a: number[], b: number[], t: number): number[] {
  return a.map((v, i) => v + (b[i] - v) * t);
}

function rgb(c: number[]): string {
  return `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})`;
}

/** Weeping trees split three ways more often, so curtains hang all around, the middle included. */
function triChanceFor(droop: number): number {
  return droop > 0 ? 0.65 : 0.3;
}
