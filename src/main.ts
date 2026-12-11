import './style.css';
import { registerSW } from 'virtual:pwa-register';
import type { ProducerId } from './core/content/era1';
import { EVENTS } from './core/content/events';
import { dayPhase } from './core/daynight';
import { SEASONS, nextSeasonStart, seasonAt } from './core/seasons';
import { buyProducer, buyUpgrade, hydration, nightFactor, seasonFactor, tap, tapValue, totalRate, waterlogged, waterNeed, waterStatus } from './core/economy';
import { catchAnt, catchBee, digDrainage, drainCost, startEvent } from './core/events';
import { formatDuration, formatNumber } from './core/format';
import { catchUp, type CatchUp } from './core/offline';
import { buyTrait, canPrestige, prestige, seedsForRun, groveSlotFor } from './core/prestige';
import { exportSave, importSave, loadFrom, newerSaveStored, saveTo, SAVE_KEY } from './core/save';
import { BACKUP_ASKED_KEY, BACKUP_AT_KEY, backupDue, backupFileName, readTime } from './core/backup';
import { createInitialState, type GameState } from './core/state';
import { openGift, placePiece, progressOf, updateGifts } from './core/animals';
import { ANIMALS, MAX_GIFTS, pieceCount } from './core/content/animals';
import { antBuy, autoBuy } from './core/autobuy';
import { AnimalsScreen, giftButtonLabel } from './ui/animals';
import { Scene } from './render/scene';
import { computeVisuals } from './render/visuals';
import { h, setText } from './ui/dom';
import { SEED, SUN, WATER } from './ui/icons';
import { initModal, showModal } from './ui/modal';
import { Panel } from './ui/panel';
import { genomeTab } from './ui/tabs/genome';
import { growTab } from './ui/tabs/grow';
import { settingsTab } from './ui/tabs/settings';
import { statsTab } from './ui/tabs/stats';
import { lookTab } from './ui/tabs/look';
import { setLook } from './core/look';
import { plant } from './core/species';
import { PlantingScreen } from './ui/planting';
import { makeSheetDraggable } from './ui/sheetDrag';
import { initSound, play, setSoundEnabled } from './ui/sound';
import { DEV, storeDevMode } from './ui/devMode';
import { pulseMs } from './ui/haptics';
import { SPECIES_BY_ID } from './core/content/species';
import { upgradesTab } from './ui/tabs/upgrades';
import type { Actions } from './ui/types';

// Updates: a new version downloads in the background and waits until the player taps
// "Reload" (never a reload in the middle of play). Phones resume more than they start, so check
// for one whenever the game comes back to the front, and hourly while it stays open.
registerSW({
  immediate: true,
  onNeedRefresh() {
    showNotice('✨ New version · Reload', true);
  },
  onOfflineReady() {
    showNotice('✓ Works offline now', false);
  },
  onRegisteredSW(_url, reg) {
    if (!reg) return;
    setInterval(() => void reg.update(), 3_600_000);
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) void reg.update();
    });
  },
});

/**
 * Save, then load the newest version. A waiting version takes over first; if there is none (on a
 * first visit the new version is already active), a plain reload picks it up.
 */
async function reloadToUpdate() {
  save();
  const reg = await navigator.serviceWorker?.getRegistration();
  if (reg?.waiting && navigator.serviceWorker.controller) {
    navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), { once: true });
    reg.waiting.postMessage({ type: 'SKIP_WAITING' });
  } else location.reload();
}

let noticeTimer = 0;
function showNotice(text: string, sticky: boolean) {
  const el = document.getElementById('notice-chip') as HTMLButtonElement | null;
  if (!el) return;
  el.textContent = text;
  el.hidden = false;
  el.classList.toggle('action', sticky);
  el.onclick = sticky ? () => void reloadToUpdate() : () => (el.hidden = true);
  clearTimeout(noticeTimer);
  if (!sticky) noticeTimer = window.setTimeout(() => (el.hidden = true), 5000);
}

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const storage = window.localStorage;

const loaded = loadFrom(storage);
let state: GameState = loaded ?? createInitialState();
if (!DEV) {
  // Developer switches left on from an earlier developer session do nothing outside it.
  state.settings.bestValue = false;
  state.settings.autoBuy = false;
  state.settings.infiniteGifts = false;
}
// A newer version of the game saved here (this is an old cached copy, or an old tab).
const newerAtStart = newerSaveStored(storage);
const firstVisit = !loaded && !newerAtStart;

const sunEl = $('sun-amount');
const rateEl = $('sun-rate');
const seedsEl = $('seeds-chip');
const seedsHaveEl = $('seeds-have');
const seedsGainEl = $('seeds-gain');
const waterEl = $('water-chip');
const timeEl = $('time-chip');
const giftBtn = $<HTMLButtonElement>('gift-btn');
const giftCount = $('gift-count');
const eventEl = $('event-banner');
const tapEl = $('tap-value');
const canvas = $<HTMLCanvasElement>('scene');
initModal($('modal'));

let newerShown = false;
function save() {
  // Once a newer version's save has been seen, this page never saves again (as the message says).
  if (newerShown) return;
  try {
    if (!saveTo(storage, state)) showNewerSave();
  } catch (err) {
    console.warn('Save failed', err);
  }
}

/** The saved game belongs to a newer version: say so, and never write over it. */
function showNewerSave() {
  if (newerShown) return;
  newerShown = true;
  showModal({
    title: 'A newer Seedling is here',
    body: 'Your tree was saved by a newer version of the game, maybe in another tab. Reload to continue it. Nothing you do here will be saved.',
    actions: [{ label: 'Reload', primary: true, onClick: () => { void reloadToUpdate(); return false; } }],
  });
}

/**
 * Ask the browser not to clear the save when space runs low. Chrome decides silently (it agrees for
 * installed and often-used sites); Firefox may ask. Only asked once there is progress worth keeping.
 */
async function keepData(): Promise<void> {
  try {
    if (navigator.storage?.persist && !(await navigator.storage.persisted())) await navigator.storage.persist();
  } catch {
    /* not supported: backups are the safety net */
  }
}

async function storageStatus(): Promise<'kept' | 'installed' | 'browser'> {
  try {
    if (await navigator.storage?.persisted?.()) return 'kept';
  } catch {
    /* unknown */
  }
  return matchMedia('(display-mode: standalone)').matches ? 'installed' : 'browser';
}

/** Hand the save to the phone's share sheet (Files, Drive, mail…) or download it on a computer. */
async function saveBackup(): Promise<boolean> {
  const text = exportSave(state);
  const name = backupFileName(new Date());
  const file = new File([text], name, { type: 'text/plain' });
  const touch = matchMedia('(pointer: coarse)').matches;
  if (touch && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: 'Seedling backup' });
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return false;
      download(file);
    }
  } else download(file);
  storage.setItem(BACKUP_AT_KEY, String(Date.now()));
  return true;
}

function download(file: File) {
  const url = URL.createObjectURL(file);
  const a = h('a', { href: url, download: file.name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** After the fruit falls: once a week at most, suggest a backup. */
function remindBackup() {
  const now = Date.now();
  if (!backupDue(state.prestiges, now, readTime(storage, BACKUP_AT_KEY), readTime(storage, BACKUP_ASKED_KEY))) return;
  storage.setItem(BACKUP_ASKED_KEY, String(now));
  showModal({
    title: 'Keep your tree safe',
    body: 'Your progress lives only on this device, and browsers sometimes clear saved data. A backup file brings it back, here or on a new phone.',
    actions: [{ label: 'Save backup', primary: true, onClick: () => void saveBackup() }, { label: 'Not now' }],
  });
}

function vibrate(ms: number) {
  // Browsers block vibration until the player has touched the page.
  const touched = (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation?.hasBeenActive ?? true;
  if (state.settings.haptics && touched && 'vibrate' in navigator) navigator.vibrate(pulseMs(ms, state.settings.vibration));
}

setSoundEnabled(state.settings.sound);
initSound();

const scene = new Scene(canvas, {
  onTap(x, y) {
    const v = tap(state);
    scene.spawnTap(x, y, v, state.upgrades.includes('sunseeker'));
    updateTopBar();
  },
  onBee(x, y) {
    const v = catchBee(state);
    if (v <= 0) return;
    vibrate(25);
    play('catch');
    scene.spawnTap(x, y, v, false);
    refresh();
  },
  onAnt() {
    if (!catchAnt(state)) return;
    vibrate(25);
    play('catch');
    antsBought = antBuy(state);
    if (antsBought > 0) play('buy');
    refresh();
  },
  counterTarget() {
    const a = sunEl.getBoundingClientRect();
    const c = canvas.getBoundingClientRect();
    return { x: a.left - c.left + a.width / 2, y: a.top - c.top + a.height / 2 };
  },
});

let prestigePending = false;

const actions: Actions = {
  buyProducer(id: ProducerId) {
    if (buyProducer(state, id, state.settings.buyMode)) {
      vibrate(8);
      play('buy');
      refresh();
    }
  },
  buyUpgrade(id) {
    if (buyUpgrade(state, id)) {
      vibrate(15);
      play('upgrade');
      refresh();
    }
  },
  setBuyMode(mode) {
    state.settings.buyMode = mode;
    refresh();
  },
  requestPrestige() {
    if (!canPrestige(state) || prestigePending) return;
    const gain = seedsForRun(state);
    showModal({
      title: 'Let the fruit fall?',
      body: `You gain ${formatNumber(gain)} ${SEED} seeds, and this ${SPECIES_BY_ID[state.species].name.toLowerCase()} tree steps back into the meadow. Then you spend your seeds, choose the species of the next tree and plant it. Seeds and traits are kept.`,
      actions: [
        {
          label: `Gather ${formatNumber(gain)} ${SEED}`,
          primary: true,
          onClick: () => {
            prestigePending = true;
            vibrate(30);
            play('fall');
            scene.dropFruit(groveSlotFor(state), () => {
              play('plop');
              const gained = prestige(state);
              prestigePending = false;
              save();
              refresh();
              void keepData();
              plantingScreen.open(state, gained);
            });
          },
        },
        { label: 'Keep growing' },
      ],
    });
  },
  buyTrait(id) {
    // Traits are only grown on the planting screen, after the fruit falls.
    if (!state.planting || !buyTrait(state, id)) return;
    vibrate(20);
    play('trait');
    if (id === 'scatter') {
      showModal({
        title: 'Seedlings sprout!',
        body: 'Your seeds have taken root in the meadow. Young trees are growing around yours: the beginning of a grove. Era 2, the Grove, arrives in a future update. Until then your tree keeps growing and you can keep gathering seeds.',
        actions: [{ label: 'Wonderful', primary: true }],
      });
    }
    save();
    refresh();
  },
  setLook(key, value) {
    if (setLook(state, key, value)) {
      save();
      refresh();
    }
  },
  setHaptics(on) {
    state.settings.haptics = on;
    save();
  },
  setDevMode(on) {
    storeDevMode(on);
    save();
    location.reload();
  },
  setVibration(ms) {
    state.settings.vibration = ms;
    save();
  },
  setSound(on) {
    state.settings.sound = on;
    setSoundEnabled(on);
    save();
    if (on) play('upgrade');
  },
  exportSave: () => exportSave(state),
  saveBackup,
  storageStatus,
  lastBackup: () => readTime(storage, BACKUP_AT_KEY),
  markBackup: () => storage.setItem(BACKUP_AT_KEY, String(Date.now())),
  importSave(text) {
    try {
      const next = importSave(text);
      next.lastTick = Date.now();
      state = next;
      save();
      refresh();
      syncPlanting();
      showModal({ title: 'Save loaded', body: 'Welcome back to your tree.' });
    } catch (err) {
      showModal({ title: 'Could not load save', body: err instanceof Error ? err.message : 'That text is not a valid save.' });
    }
  },
  hardReset() {
    storage.removeItem(SAVE_KEY);
    state = createInitialState();
    save();
    refresh();
    syncPlanting();
  },
};

if (DEV) {
  actions.debugSkip = (seconds) => {
    state.lastTick -= seconds * 1000;
    logicTick();
  };
  actions.setDevSetting = (key, on) => {
    state.settings[key] = on;
    save();
    refresh();
  };
  actions.debugSeason = () => {
    // Jump to the start of the next season (no sunlight is credited for the skipped time).
    state.playTime = nextSeasonStart(state.playTime);
    refresh();
  };
  actions.debugGift = () => {
    state.gifts = Math.min(3, state.gifts + 1);
    refresh();
  };
  actions.debugFriends = () => {
    // Every forest friend found and assembled: their bonuses apply and they move into the tree.
    for (const a of ANIMALS) {
      const all = [...Array(pieceCount(a)).keys()];
      state.animals[a.id] = { found: all, placed: [...all] };
    }
    save();
    refresh();
  };
  actions.debugEvent = (id) => {
    startEvent(state, id);
    refresh();
  };
  (window as unknown as { game: unknown }).game = { get state() { return state; }, save, refresh: () => refresh(), scene };
}

const animalsScreen = new AnimalsScreen($('animals'), {
  openGift() {
    const g = openGift(state, Math.random);
    if (DEV && state.settings.infiniteGifts) state.gifts = MAX_GIFTS;
    save();
    refresh();
    return g;
  },
  placePiece(id, index) {
    const r = placePiece(state, id, index);
    if (r.ok) {
      save();
      refresh();
    }
    return r;
  },
  vibrate,
});
giftBtn.addEventListener('click', () => animalsScreen.open(state));

const plantingScreen = new PlantingScreen($('planting'), {
  buyTrait(id) {
    actions.buyTrait(id);
    plantingScreen.refresh(state);
  },
  plant(id) {
    if (!plant(state, id)) return;
    vibrate(30);
    play('plant');
    plantingScreen.close();
    save();
    refresh();
    remindBackup();
  },
});
/** Show the planting screen exactly when a seed waits to be planted (e.g. the game closed meanwhile). */
function syncPlanting() {
  if (state.planting && !plantingScreen.isOpen) plantingScreen.open(state, null);
  else if (!state.planting && plantingScreen.isOpen) plantingScreen.close();
}
syncPlanting();

const panel = new Panel($('sheet'), [growTab(actions), upgradesTab(actions), genomeTab(actions), lookTab(actions), statsTab(), settingsTab(actions)]);
makeSheetDraggable($('app'), $('world'), $('sheet'), (on) => scene.freeze(on));

function updateTopBar() {
  setText(sunEl, `${SUN} ${formatNumber(state.sunlight)}`);
  setText(rateEl, `+${formatNumber(totalRate(state))}/s`);
  setText(tapEl, `👆 +${formatNumber(tapValue(state))} per tap`);
  // Seeds you have, plus (in green) how many letting the fruit fall now would add.
  const gain = seedsForRun(state);
  seedsEl.hidden = state.seedsLifetime === 0 && gain === 0;
  setText(seedsHaveEl, `${SEED} ${formatNumber(state.seeds)}`);
  setText(seedsGainEl, gain > 0 ? ` +${formatNumber(gain)}` : '');
  seedsEl.title = gain > 0 ? `${formatNumber(state.seeds)} seeds now; letting the fruit fall would add ${formatNumber(gain)}` : `${formatNumber(state.seeds)} seeds`;

  waterEl.hidden = waterNeed(state) === 0 && state.producers.root === 0;
  const st = waterStatus(state);
  const pct = Math.round(Math.min(1, hydration(state)) * 100);
  setText(waterEl, st === 'soaked' ? `${WATER} Soaked! Roots rot` : st === 'healthy' ? `${WATER} Healthy` : `${WATER} Thirsty ${pct}%`);
  waterEl.className = st;

  const { phase, remaining } = dayPhase(state.playTime);
  const clock = formatClock(remaining);
  const nightPct = Math.round(nightFactor(state) * 100);
  const sea = seasonAt(state.playTime);
  const def = SEASONS[sea.season];
  const time =
    phase === 'day' ? `☀️ ${clock}` : phase === 'dusk' ? `🌇 ${clock}` : phase === 'night' ? `🌙 ${nightPct}% ${clock}` : `🌄 ${clock}`;
  setText(timeEl, `${def.icon} ${def.name} · ${time}`);
  timeEl.title = `${def.name} (sunlight ×${seasonFactor(state).toFixed(2)}), ${formatDuration(sea.remaining)} left. ${def.description}`;
  timeEl.className = `pill small${phase === 'night' || phase === 'dusk' ? ' night' : ''}`;
}

function formatClock(seconds: number) {
  const s = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

let eventKey = '';
let eventTime: HTMLElement | null = null;
function updateEventBanner() {
  const ev = state.event;
  const def = ev ? EVENTS[ev.id] : null;
  const showDrain = !!ev && ev.id === 'rain' && !ev.drained && waterlogged(state);
  const key = ev ? `${ev.id}|${ev.drained}|${showDrain}` : '';
  if (key !== eventKey) {
    eventKey = key;
    eventEl.hidden = !def;
    if (def && ev) {
      eventTime = h('span', {});
      // The bee needs no explanation beyond its name; keep its chip as small as possible.
      let note: string | null = ev.id === 'bee' ? null : def.description;
      if (ev.id === 'rain' && ev.drained) note = 'Drainage dug: roots are safe.';
      const drain = showDrain
        ? h('button', { class: 'btn primary', onclick: () => {
            if (digDrainage(state)) {
              vibrate(20);
              play('buy');
              refresh();
            }
          } }, `Drain ${SUN} ${formatNumber(drainCost(state))}`)
        : null;
      eventEl.replaceChildren(
        h('span', { class: 'ev-icon' }, def.icon),
        h('div', { class: 'ev-text' }, h('b', {}, def.name, ' · ', eventTime), note),
        ...(drain ? [drain] : []),
      );
    } else {
      eventEl.replaceChildren();
      eventTime = null;
    }
  }
  if (ev && eventTime) setText(eventTime, `${Math.ceil(Math.max(0, ev.remaining))}s`);
}

const helperEl = $('helper-chip');
/** Purchases the ant colony has made since it was last caught (shown on its chip). */
let antsBought = 0;
function updateHelperChip() {
  const on = state.helperLeft > 0;
  if (helperEl.hidden === on) helperEl.hidden = !on;
  if (on) {
    const s = Math.ceil(state.helperLeft);
    const clock = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    setText(helperEl, antsBought > 0 ? `🐜 Ants bought ${formatNumber(antsBought)} · ${clock}` : `🐜 Ants buy for you · ${clock}`);
  }
}

function updateGiftButton() {
  const started = state.gifts > 0 || ANIMALS.some((a) => progressOf(state, a.id).found.length > 0);
  giftBtn.hidden = !started;
  if (!started) return;
  const l = giftButtonLabel(state);
  setText(giftCount, l.text);
  giftBtn.classList.toggle('ready', l.ready);
}

function refresh() {
  updateTopBar();
  updateGiftButton();
  animalsScreen.update(state);
  plantingScreen.update(state);
  updateEventBanner();
  updateHelperChip();
  panel.update(state);
  scene.setTargets(computeVisuals(state), state.treeSeed);
}

function showAway(c: CatchUp) {
  if (c.gained <= 0) return;
  showModal({
    title: 'While you were away',
    body: `For ${formatDuration(c.seconds)} your tree quietly gathered ${SUN} ${formatNumber(c.gained)} sunlight.${c.rotted > 0 ? ` The soil was too wet: ${c.rotted} root${c.rotted > 1 ? 's' : ''} rotted.` : ''}`,
    actions: [{ label: 'Lovely', primary: true }],
  });
}

// The phone's status bar (and on Android the navigation bar) takes the colour of the sky,
// so the game seems to run edge to edge instead of between two coloured bars.
const themeMeta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
let themeShown = '';
function updateThemeColor() {
  if (!themeMeta || themeShown === scene.skyTop) return;
  themeShown = scene.skyTop;
  themeMeta.content = scene.skyTop;
}

let lastSave = Date.now();
let lastTheme = 0;
function logicTick() {
  const now = Date.now();
  const c = catchUp(state, now);
  if (updateGifts(state, now) > 0 && !c.wasAway) {
    vibrate(30);
    play('giftArrive');
  }
  if (DEV && state.settings.infiniteGifts) state.gifts = MAX_GIFTS;
  // The ant colony (or the developer switch) buys the best-value growth whenever it's affordable.
  // The ant colony buys whatever is affordable; the developer switch buys the best value (saving up if worth it).
  if (state.helperLeft > 0) {
    const n = antBuy(state);
    if (n > 0) {
      antsBought += n;
      play('buy');
    }
  } else if (DEV && state.settings.autoBuy) autoBuy(state);
  if (c.wasAway) showAway(c);
  if (c.started) {
    vibrate(20);
    play('event');
  }
  if (c.rotted > 0 && !c.wasAway) {
    scene.spawnRot(c.rotted);
    vibrate(40);
  }
  refresh();
  if (now - lastTheme > 2000) {
    lastTheme = now;
    updateThemeColor();
  }
  if (now - lastSave > 10_000) {
    lastSave = now;
    save();
  }
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden) save();
  else logicTick();
});
window.addEventListener('pagehide', save);

// Initial catch-up for time spent with the app closed.
const initial = catchUp(state, Date.now());
updateGifts(state, Date.now());
refresh();
if (newerAtStart) {
  showNewerSave();
} else if (firstVisit) {
  showModal({
    title: 'Seedling',
    body: 'A single seed has sprouted in a wild meadow. Tap the sky to gather sunlight, grow leaves to catch more, and roots to drink. Every leaf, branch and root you add shows on the tree.',
    actions: [{ label: 'Begin', primary: true }],
  });
} else if (initial.wasAway) {
  showAway(initial);
}
if (!firstVisit && !newerAtStart) void keepData();

let lastFrame = performance.now();
let lastLogic = 0;
function frame(t: number) {
  const dt = (t - lastFrame) / 1000;
  lastFrame = t;
  if (t - lastLogic >= 100) {
    lastLogic = t;
    logicTick();
  }
  scene.frame(dt, t / 1000);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
