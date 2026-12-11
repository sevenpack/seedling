// The Upgrades tab: an upgrade tree. Each branch is a kind of upgrade; the sun & seasons line is the
// trunk. Nodes sit higher the more they cost, so the tree grows upward as you get further. Tap a node
// to see it in the card above the tree, and buy it there.
import { bestPurchase } from '../../core/autobuy';
import { SPECIES_BY_ID } from '../../core/content/species';
import { availableUpgrades, requirementMet, upgradeGain } from '../../core/economy';
import { formatNumber } from '../../core/format';
import { seedsForRun } from '../../core/prestige';
import { SEASONS } from '../../core/seasons';
import type { GameState } from '../../core/state';
import { BRANCHES, BRANCH_ORDER, TRUNK, layoutTree, nodeStatus, requirementText, type NodeStatus, type TreeNode } from '../../core/upgradeTree';
import { UPGRADE_BY_ID, type UpgradeDef } from '../../core/content/era1';
import { h, setClass, setText } from '../dom';
import { SUN, WATER } from '../icons';
import type { Actions, Tab } from '../types';

/** Vertical distance between rows (px) and the room left for the ground at the bottom. */
const ROW = 58;
const BOTTOM = 46;
const TOP = 26;
/** Width of the drawing in SVG units: 100 per column. */
const UNITS = BRANCH_ORDER.length * 100;
const colX = (col: number) => col * 100 + 50;

interface NodeEl {
  n: TreeNode;
  el: HTMLButtonElement;
  face: HTMLElement;
}

export function upgradesTab(actions: Actions): Tab {
  let nodes: NodeEl[] = [];
  let edges: { el: SVGPathElement; child: UpgradeDef }[] = [];
  let selected: string | null = null;
  let detail: {
    root: HTMLElement;
    icon: HTMLElement;
    name: HTMLElement;
    status: HTMLElement;
    desc: HTMLElement;
    gain: HTMLElement;
    visual: HTMLElement;
    btn: HTMLButtonElement;
    cost: HTMLElement;
  };
  let yOf = (_row: number) => 0;

  /** A sensible node to show first: the best buy, else the cheapest one in reach, else the next "?". */
  const defaultSelection = (s: GameState): string | null => {
    const best = bestPurchase(s);
    if (best?.kind === 'upgrade') return best.id;
    const avail = availableUpgrades(s).sort((a, b) => a.cost - b.cost);
    if (avail.length) return avail[0].id;
    const open = nodes.filter((x) => nodeStatus(s, x.n.u) === 'locked').sort((a, b) => a.n.u.cost - b.n.u.cost);
    return open[0]?.n.u.id ?? null;
  };

  const select = (id: string, s: GameState) => {
    selected = id;
    for (const x of nodes) setClass(x.el, 'selected', x.n.u.id === id);
    renderDetail(s);
  };

  const renderDetail = (s: GameState) => {
    const u = selected ? UPGRADE_BY_ID[selected] : null;
    setClass(detail.root, 'empty', !u);
    if (!u) {
      setText(detail.name, 'Upgrade tree');
      setText(detail.desc, 'Tap a node to see what it does.');
      return;
    }
    const st = nodeStatus(s, u);
    const known = st !== 'hidden';
    setText(detail.icon, known ? u.icon : '?');
    setText(detail.name, known ? u.name : '???');
    const sp = u.species ? SPECIES_BY_ID[u.species] : null;
    const tag = sp ? `✦ ${sp.icon} ${sp.name} signature · ` : '';
    let status = '';
    if (st === 'owned') status = sp ? `${tag}bought this growth` : 'Bought';
    else if (st === 'inherited') status = `${tag}🧬 inherited for every tree`;
    else if (st === 'hidden') status = `Comes after ${UPGRADE_BY_ID[u.parent!].name}`;
    else if (st === 'locked') status = `${tag}Needs ${u.requires.filter((r) => !requirementMet(s, r)).map((r) => requirementText(s, r)).join(' · ')}`;
    else status = sp ? `${tag}once bought, it can be inherited in Genome` : '';
    setText(detail.status, status);
    // What it does and how it shows, in one short block.
    setText(detail.desc, known ? `${u.description}. 👁 ${u.visual}` : '');
    detail.status.hidden = !status;
    const buyable = st === 'available' || st === 'locked';
    detail.btn.hidden = !buyable;
    setText(detail.cost, `${SUN} ${formatNumber(u.cost)}`);
    detail.btn.disabled = st !== 'available';
    setClass(detail.btn, 'can', st === 'available' && s.sunlight >= u.cost);
    setText(detail.gain, st === 'available' || st === 'locked' ? gainText(s, u) : '');
    setClass(detail.gain, 'warn', st === 'available' && upgradeGain(s, u.id).soaks);
  };

  return {
    id: 'upgrades',
    label: 'Upgrades',
    visible: (s) => s.lifetimeTotal >= 60,
    badge: (s) => availableUpgrades(s).some((u) => s.sunlight >= u.cost),
    signature: (s) => s.species,
    build(s) {
      const tree = layoutTree(s.species);
      const minRow = Math.min(...tree.map((n) => n.row));
      const maxRow = Math.max(...tree.map((n) => n.row));
      const height = TOP + (maxRow - minRow) * ROW + BOTTOM + 30;
      yOf = (row: number) => TOP + (maxRow - row) * ROW + 20;
      const groundY = yOf(minRow) + 34;

      // ---- branches (SVG behind the nodes)
      const NS = 'http://www.w3.org/2000/svg';
      const svg = document.createElementNS(NS, 'svg');
      svg.setAttribute('class', 'utree-lines');
      svg.setAttribute('viewBox', `0 0 ${UNITS} ${height}`);
      svg.setAttribute('preserveAspectRatio', 'none');
      const path = (d: string, cls: string, color: string) => {
        const p = document.createElementNS(NS, 'path');
        p.setAttribute('d', d);
        p.setAttribute('class', cls);
        p.setAttribute('vector-effect', 'non-scaling-stroke');
        p.style.setProperty('--c', color);
        svg.append(p);
        return p;
      };
      const trunkX = colX(BRANCH_ORDER.indexOf(TRUNK));
      // Ground and the trunk rising from it.
      path(`M0 ${groundY} L${UNITS} ${groundY}`, 'ground', '#9cc57a');
      const byId = new Map(tree.map((n) => [n.u.id, n]));
      edges = [];
      for (const n of tree) {
        const x = colX(n.col);
        const y = yOf(n.row);
        const parent = n.u.parent ? byId.get(n.u.parent) : undefined;
        const color = BRANCHES[n.u.branch].color;
        let d: string;
        if (parent) d = `M${colX(parent.col)} ${yOf(parent.row)} L${x} ${y}`;
        else if (n.u.branch === TRUNK) d = `M${x} ${groundY} L${x} ${y}`;
        else {
          // A branch leaves the trunk a little below its first node and curves out to its column.
          const from = Math.min(groundY, y + ROW * 0.9);
          d = `M${trunkX} ${from} C${trunkX} ${y + ROW * 0.3} ${x} ${y + ROW * 0.6} ${x} ${y}`;
        }
        edges.push({ el: path(d, `edge${n.u.branch === TRUNK ? ' trunk' : ''}`, color), child: n.u });
      }

      // ---- nodes
      const wrap = h('div', { class: 'utree', style: `height:${height}px` });
      wrap.append(svg);
      nodes = [];
      for (const n of tree) {
        const face = h('span', { class: 'unode-face' }, n.u.icon);
        const el = h('button', { class: `unode${n.u.species ? ' sig' : ''}`, onclick: () => select(n.u.id, s) }, face);
        el.style.left = `${(colX(n.col) / UNITS) * 100}%`;
        el.style.top = `${yOf(n.row)}px`;
        el.style.setProperty('--c', BRANCHES[n.u.branch].color);
        el.setAttribute('aria-label', n.u.name);
        nodes.push({ n, el, face });
        wrap.append(el);
      }
      // Branch names along the ground.
      const labels = h('div', { class: 'utree-labels', style: `top:${groundY + 6}px` });
      for (const b of BRANCH_ORDER) {
        const sp = SPECIES_BY_ID[s.species];
        labels.append(h('span', { style: `color:${BRANCHES[b].color}` }, b === 'species' ? `${sp.icon} ${sp.name}` : BRANCHES[b].name));
      }
      wrap.append(labels);

      // ---- the card for the selected node
      const icon = h('div', { class: 'udetail-icon' });
      const name = h('div', { class: 'title' });
      const status = h('div', { class: 'udetail-status' });
      const desc = h('div', { class: 'sub' });
      const gain = h('div', { class: 'gain' });
      const visual = h('div', { class: 'visual', hidden: true });
      const cost = h('span', { class: 'btn-cost' });
      const btn = h('button', { class: 'buy', onclick: () => selected && actions.buyUpgrade(selected) }, h('span', { class: 'btn-top' }, 'Buy'), cost);
      const root = h('div', { class: 'udetail' }, icon, h('div', { class: 'main' }, name, status, desc, gain, visual), btn);
      detail = { root, icon, name, status, desc, gain, visual, btn, cost };

      if (!selected || !byId.has(selected)) selected = defaultSelection(s);
      for (const x of nodes) setClass(x.el, 'selected', x.n.u.id === selected);
      return h('div', { class: 'utree-tab' }, root, wrap);
    },
    onShow(content) {
      // Start with the selected node (or the frontier) in view, just below the card.
      const x = nodes.find((n) => n.n.u.id === selected);
      if (x) content.scrollTop = Math.max(0, yOf(x.n.row) - content.clientHeight * 0.45);
    },
    update(s) {
      const best = s.settings.bestValue ? bestPurchase(s) : null;
      for (const x of nodes) {
        const st = nodeStatus(s, x.n.u);
        applyStatus(s, x, st);
        const can = st === 'available' && s.sunlight >= x.n.u.cost;
        setClass(x.el, 'can', can);
        setClass(x.el, 'best', best?.kind === 'upgrade' && best.id === x.n.u.id);
        // How close you are to affording it, as a ring.
        x.el.style.setProperty('--p', st === 'available' ? Math.min(1, s.sunlight / x.n.u.cost).toFixed(3) : st === 'owned' || st === 'inherited' ? '1' : '0');
      }
      for (const e of edges) {
        const st = nodeStatus(s, e.child);
        e.el.classList.toggle('done', st === 'owned' || st === 'inherited');
        e.el.classList.toggle('faint', st === 'hidden');
      }
      // Nothing chosen yet (or it was just bought): pick something useful.
      if (!selected) selected = defaultSelection(s);
      renderDetail(s);
    },
  };
}

function applyStatus(s: GameState, x: NodeEl, st: NodeStatus) {
  for (const k of ['owned', 'inherited', 'available', 'locked', 'hidden'] as const) setClass(x.el, k, st === k);
  // A locked node shows what it waits for: seeds from earlier growths, signature upgrades or a friend.
  const lock = st === 'locked' ? x.n.u.requires.find((r) => !requirementMet(s, r)) : undefined;
  const face = lock?.kind === 'seeds' ? '🌰' : lock?.kind === 'signatures' ? '✦' : lock?.kind === 'friend' ? '🎁' : x.n.u.icon;
  setText(x.face, st === 'hidden' ? '?' : face);
}

/** What buying it adds, in its own season for seasonal ones, or in seeds for Mast Year and the like. */
function gainText(s: GameState, u: UpgradeDef): string {
  const parts: string[] = [];
  if (u.effects.some((e) => e.kind === 'seedMult')) {
    const after = structuredClone(s);
    after.upgrades.push(u.id);
    parts.push(`🌰 +${formatNumber(seedsForRun(after) - seedsForRun(s))} seeds if the fruit fell now`);
  }
  const seasonal = u.effects.find((e) => e.kind === 'seasonMult');
  let g = upgradeGain(s, u.id);
  if (seasonal && seasonal.kind === 'seasonMult') {
    g = upgradeGain(s, u.id, seasonal.season);
    const def = SEASONS[seasonal.season];
    parts.push(`${def.icon} +${formatNumber(g.sun)} ${SUN}/s in ${def.name.toLowerCase()}`);
  } else if (g.sun > 0) parts.push(`▲ +${formatNumber(g.sun)} ${SUN}/s`);
  else if (g.night > 0) parts.push(`🌙 +${formatNumber(g.night)} ${SUN}/s at night`);
  if (g.water > 0) parts.push(`+${formatNumber(g.water)} ${WATER}/s`);
  if (g.soaks) return '⚠ Too much water: roots would rot';
  return parts.join(' · ');
}
