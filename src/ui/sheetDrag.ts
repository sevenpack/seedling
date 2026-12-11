// The bottom sheet can be dragged up (more room for upgrades) or down (more room for the tree).
// It snaps to three heights: just the tabs, the usual split, or tall. The choice is remembered.

const KEY = 'seedling-sheet';
type Snap = 'low' | 'mid' | 'high';
const ORDER: Snap[] = ['low', 'mid', 'high'];

/** World height as a share of the screen, for the usual split and the tall sheet. */
const MID = 0.58;
const HIGH = 0.3;
/** The world never gets smaller than this, so the tree always shows. */
const MIN_WORLD_PX = 150;
/** The sheet overlaps the world by this much (its rounded top). */
const OVERLAP = 14;
/** Finger movement before a press on the tabs counts as a drag. */
const DRAG_START_PX = 8;

/** How long the snap animation (#world's flex-basis transition) may take before the picture catches up. */
const SNAP_MS = 320;

/**
 * `hold(true)` is called when the panel starts moving and `hold(false)` once it has settled,
 * so the world view can keep still meanwhile instead of redrawing at every step.
 */
export function makeSheetDraggable(app: HTMLElement, world: HTMLElement, sheet: HTMLElement, hold: (on: boolean) => void): void {
  const handle = document.createElement('button');
  handle.className = 'sheet-handle';
  handle.setAttribute('aria-label', 'Drag to resize the panel; tap to fold it away or bring it back');
  sheet.prepend(handle);
  const nav = sheet.querySelector<HTMLElement>('.tabs');

  let snap: Snap = (localStorage.getItem(KEY) as Snap) || 'mid';
  if (!ORDER.includes(snap)) snap = 'mid';

  /** World height (px) for each snap at the current screen size. */
  const heights = () => {
    const H = app.clientHeight;
    const tabsBottom = nav ? nav.offsetTop + nav.offsetHeight + 6 : 64;
    const low = H - tabsBottom + OVERLAP;
    const clampW = (h: number) => Math.max(MIN_WORLD_PX, Math.min(low, h));
    return { low, mid: clampW(H * MID), high: clampW(H * HIGH) };
  };

  const setWorld = (px: number) => {
    world.style.flexBasis = `${Math.round(px)}px`;
  };

  let settleTimer = 0;
  const settle = () => {
    clearTimeout(settleTimer);
    settleTimer = 0;
    world.removeEventListener('transitionend', onSettled);
    hold(false);
  };
  const onSettled = (e: TransitionEvent) => {
    if (e.target === world && e.propertyName === 'flex-basis') settle();
  };

  /** Snap to a height; `animate` slides there (and holds the picture still until it arrives). */
  const apply = (s: Snap, animate = false) => {
    snap = s;
    localStorage.setItem(KEY, s);
    sheet.dataset.snap = s;
    world.classList.remove('dragging');
    const target = `${Math.round(heights()[s])}px`;
    if (!animate || world.style.flexBasis === target) {
      world.style.flexBasis = target;
      if (pointer === -1) settle();
      return;
    }
    hold(true);
    world.addEventListener('transitionend', onSettled);
    clearTimeout(settleTimer);
    settleTimer = window.setTimeout(settle, SNAP_MS);
    world.style.flexBasis = target;
  };

  // Dragging: from the handle at once, from the tab bar once the finger has clearly moved.
  let startY = 0;
  let startH = 0;
  let pointer = -1;
  let dragging = false;
  let fromHandle = false;
  let swallowClick = false;
  let pending = 0;
  let wantH = 0;

  const begin = (e: PointerEvent, handleDown: boolean) => {
    if (pointer !== -1) return;
    pointer = e.pointerId;
    startY = e.clientY;
    startH = world.getBoundingClientRect().height;
    fromHandle = handleDown;
    dragging = false;
  };

  const move = (e: PointerEvent) => {
    if (e.pointerId !== pointer) return;
    const dy = e.clientY - startY;
    if (!dragging) {
      if (Math.abs(dy) < (fromHandle ? 3 : DRAG_START_PX)) return;
      dragging = true;
      clearTimeout(settleTimer);
      world.removeEventListener('transitionend', onSettled);
      hold(true);
      world.classList.add('dragging');
    }
    e.preventDefault();
    const h = heights();
    wantH = Math.max(h.high - 40, Math.min(h.low, startH + dy));
    if (!pending) {
      pending = requestAnimationFrame(() => {
        pending = 0;
        setWorld(wantH);
      });
    }
  };

  const end = (e: PointerEvent) => {
    if (e.pointerId !== pointer) return;
    pointer = -1;
    if (!dragging) {
      // A tap on the handle folds the panel away, or brings it back.
      if (fromHandle) apply(snap === 'low' ? 'mid' : 'low', true);
      return;
    }
    dragging = false;
    swallowClick = true;
    setTimeout(() => (swallowClick = false), 0);
    // Snap to the nearest height, leaning towards the direction of the drag.
    const h = heights();
    const now = world.getBoundingClientRect().height;
    const lean = Math.sign(now - startH) * 30;
    const best = ORDER.reduce((a, b) => (Math.abs(h[b] - (now + lean)) < Math.abs(h[a] - (now + lean)) ? b : a));
    apply(best, true);
  };

  handle.addEventListener('pointerdown', (e) => begin(e, true));
  nav?.addEventListener('pointerdown', (e) => begin(e, false));
  // Follow the finger wherever it goes once a press has started.
  window.addEventListener('pointermove', move, { passive: false });
  window.addEventListener('pointerup', end);
  window.addEventListener('pointercancel', end);
  // A drag that started on a tab must not also switch tabs.
  nav?.addEventListener('click', (e) => {
    if (swallowClick) {
      e.stopPropagation();
      e.preventDefault();
    }
  }, true);
  // Choosing a tab while the panel is folded away opens it again.
  nav?.addEventListener('click', () => {
    if (snap === 'low' && !swallowClick) apply('mid', true);
  });

  window.addEventListener('resize', () => apply(snap));
  apply(snap);
}
