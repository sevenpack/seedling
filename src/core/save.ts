import { PRODUCERS, UPGRADE_BY_ID } from './content/era1';
import { ANIMALS, MAX_GIFTS, pieceCount } from './content/animals';
import { EVENTS, type EventId } from './content/events';
import { LOOK_OPTIONS, LOOK_UPGRADES, lookFromTraits, naturalFromV4, type LookPrefs } from './look';
import { isSpecies } from './content/species';
import { createInitialState, GROVE_SLOTS, SAVE_VERSION, type ActiveEvent, type GameState, type PastTree } from './state';

export const SAVE_KEY = 'seedling-save';

const num = (v: unknown, fallback: number): number => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);
const strArr = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);

/**
 * Turn any parsed save (possibly older or partial) into a valid current GameState.
 * Unknown fields are dropped, missing ones get defaults. Throws if it isn't a save at all.
 */
export function migrate(raw: unknown, now = Date.now()): GameState {
  if (!raw || typeof raw !== 'object') throw new Error('Not a save file');
  const r = raw as Record<string, unknown>;
  if (typeof r.version !== 'number') throw new Error('Not a save file');
  if (r.version > SAVE_VERSION) throw new Error('This save is from a newer version of the game');

  const base = createInitialState(now);
  const producersRaw = (r.producers && typeof r.producers === 'object' ? r.producers : {}) as Record<string, unknown>;
  for (const p of PRODUCERS) base.producers[p.id] = Math.max(0, Math.floor(num(producersRaw[p.id], 0)));

  const settingsRaw = (r.settings && typeof r.settings === 'object' ? r.settings : {}) as Record<string, unknown>;
  const buyMode = settingsRaw.buyMode === 10 || settingsRaw.buyMode === 'max' ? settingsRaw.buyMode : 1;

  let event: ActiveEvent | null = null;
  const ev = r.event as Record<string, unknown> | null | undefined;
  if (ev && typeof ev === 'object' && typeof ev.id === 'string' && ev.id in EVENTS) {
    event = { id: ev.id as EventId, remaining: Math.max(0, num(ev.remaining, 0)), drained: ev.drained === true };
  }
  const animals: GameState['animals'] = {};
  const animalsRaw = (r.animals && typeof r.animals === 'object' ? r.animals : {}) as Record<string, unknown>;
  for (const a of ANIMALS) {
    const v = animalsRaw[a.id] as Record<string, unknown> | undefined;
    if (!v || typeof v !== 'object') continue;
    const valid = (x: unknown) => [...new Set((Array.isArray(x) ? x : []).filter((i): i is number => Number.isInteger(i) && i >= 0 && i < pieceCount(a)))];
    const found = valid(v.found);
    animals[a.id] = { found, placed: valid(v.placed).filter((i) => found.includes(i)) };
  }

  // v1 → v2: the era-ending trait was renamed when the pot became a meadow.
  const traits = strArr(r.traits).map((t) => (t === 'outgrow' ? 'scatter' : t));

  // v3 → v4: looks became a choice. Older saves keep showing every owned trait.
  const readLook = (raw: unknown, fallback: LookPrefs): LookPrefs => {
    if (!raw || typeof raw !== 'object') return fallback;
    const out = { ...base.look };
    const lr = raw as Record<string, unknown>;
    for (const o of LOOK_OPTIONS) {
      const v = lr[o.key];
      if (typeof v === 'string' && o.choices.some((c) => c.value === v)) (out as unknown as Record<string, string>)[o.key] = v;
    }
    return (r.version as number) < 5 ? naturalFromV4(out) : out;
  };
  const look = readLook(r.look, lookFromTraits(traits));

  const grove: PastTree[] = [];
  for (const g of Array.isArray(r.grove) ? r.grove : []) {
    if (!g || typeof g !== 'object') continue;
    const gr = g as Record<string, unknown>;
    const slot = Math.floor(num(gr.slot, -1));
    if (slot < 0 || slot >= GROVE_SLOTS || grove.some((t) => t.slot === slot)) continue;
    const pr = (gr.producers && typeof gr.producers === 'object' ? gr.producers : {}) as Record<string, unknown>;
    const producers = { ...base.producers };
    for (const p of PRODUCERS) producers[p.id] = Math.max(0, Math.floor(num(pr[p.id], 0)));
    // Trees saved before they kept their own look get the tree's current one.
    grove.push({ slot, seed: num(gr.seed, 1) >>> 0, producers, look: readLook(gr.look, look), upgrades: strArr(gr.upgrades).filter((u) => LOOK_UPGRADES.includes(u)), species: isSpecies(gr.species) ? gr.species : 'apple' });
  }

  return {
    ...base,
    look,
    grove,
    // v4 → v5: species. Every earlier tree was an apple.
    species: isSpecies(r.species) ? r.species : 'apple',
    discovered: strArr(r.discovered).filter((id) => UPGRADE_BY_ID[id]?.species),
    planting: r.planting === true,
    sunlight: Math.max(0, num(r.sunlight, 0)),
    runTotal: Math.max(0, num(r.runTotal, 0)),
    lifetimeTotal: Math.max(0, num(r.lifetimeTotal, 0)),
    upgrades: strArr(r.upgrades),
    seeds: Math.max(0, Math.floor(num(r.seeds, 0))),
    seedsLifetime: Math.max(0, Math.floor(num(r.seedsLifetime, 0))),
    traits,
    prestiges: Math.max(0, Math.floor(num(r.prestiges, 0))),
    era: Math.max(1, Math.floor(num(r.era, 1))),
    taps: Math.max(0, Math.floor(num(r.taps, 0))),
    treeSeed: num(r.treeSeed, base.treeSeed) >>> 0,
    gameStart: num(r.gameStart, now),
    runStart: num(r.runStart, now),
    lastTick: num(r.lastTick, now),
    playTime: Math.max(0, num(r.playTime, 0)),
    bestRunSeconds: typeof r.bestRunSeconds === 'number' ? r.bestRunSeconds : null,
    event,
    nextEventIn: Math.max(0, num(r.nextEventIn, base.nextEventIn)),
    rotProgress: Math.min(1, Math.max(0, num(r.rotProgress, 0))),
    rootsRotted: Math.max(0, Math.floor(num(r.rootsRotted, 0))),
    beesCaught: Math.max(0, Math.floor(num(r.beesCaught, 0))),
    antsCaught: Math.max(0, Math.floor(num(r.antsCaught, 0))),
    helperLeft: Math.max(0, Math.min(3600, num(r.helperLeft, 0))),
    gifts: Math.min(MAX_GIFTS, Math.max(0, Math.floor(num(r.gifts, 0)))),
    nextGiftAt: num(r.nextGiftAt, base.nextGiftAt),
    animals,
    settings: { haptics: settingsRaw.haptics !== false, vibration: Math.round(Math.min(400, Math.max(40, num(settingsRaw.vibration, 120)))), sound: settingsRaw.sound !== false, buyMode, bestValue: settingsRaw.bestValue === true, autoBuy: settingsRaw.autoBuy === true, infiniteGifts: settingsRaw.infiniteGifts === true },
    version: SAVE_VERSION,
  };
}

export function serialize(state: GameState): string {
  return JSON.stringify(state);
}

export function deserialize(json: string, now = Date.now()): GameState {
  return migrate(JSON.parse(json), now);
}

/** Portable save string for export/import (base64 of UTF-8 JSON). */
export function exportSave(state: GameState): string {
  const bytes = new TextEncoder().encode(serialize(state));
  let bin = '';
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin);
}

export function importSave(text: string, now = Date.now()): GameState {
  const bin = atob(text.trim());
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  return deserialize(new TextDecoder().decode(bytes), now);
}

export interface Storage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/** Version of the save on this device, or null if there is none (or it can't be read). */
export function storedVersion(storage: Storage): number | null {
  const json = storage.getItem(SAVE_KEY);
  if (!json) return null;
  try {
    const v = (JSON.parse(json) as { version?: unknown }).version;
    return typeof v === 'number' ? v : null;
  } catch {
    return null;
  }
}

/** True when a newer version of the game has saved on this device (e.g. in another tab). */
export function newerSaveStored(storage: Storage): boolean {
  const v = storedVersion(storage);
  return v !== null && v > SAVE_VERSION;
}

/**
 * Save the game. Never writes over a save from a newer version of the game: an old tab or an
 * old cached copy would otherwise throw away what the newer version added. Returns false then.
 */
export function saveTo(storage: Storage, state: GameState): boolean {
  if (newerSaveStored(storage)) return false;
  storage.setItem(SAVE_KEY, serialize(state));
  return true;
}

export function loadFrom(storage: Storage, now = Date.now()): GameState | null {
  const json = storage.getItem(SAVE_KEY);
  if (!json) return null;
  try {
    return deserialize(json, now);
  } catch (err) {
    // A newer version's save isn't broken: it stays where it is, untouched.
    if (newerSaveStored(storage)) return null;
    console.warn('Could not load save, starting fresh', err);
    // Keep the broken save around so it isn't lost.
    storage.setItem(`${SAVE_KEY}-broken-${now}`, json);
    return null;
  }
}
