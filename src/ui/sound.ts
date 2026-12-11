/**
 * Small sound effects, synthesized with Web Audio: no audio files to download.
 * Soft bells and plucks that suit a quiet garden game.
 */
export type SoundId =
  | 'buy'
  | 'upgrade'
  | 'trait'
  | 'giftArrive'
  | 'giftOpen'
  | 'piece'
  | 'wrong'
  | 'complete'
  | 'catch'
  | 'event'
  | 'fall'
  | 'plop'
  | 'plant';

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let noise: AudioBuffer | null = null;
let enabled = true;
const lastPlayed = new Map<SoundId, number>();
/** Rapid repeats of one sound (holding down buy) are thinned out to this gap, in seconds. */
const MIN_GAP: Partial<Record<SoundId, number>> = { buy: 0.06, piece: 0.05, upgrade: 0.08 };

export function setSoundEnabled(on: boolean) {
  enabled = on;
  if (on) unlock();
}

/** Browsers only allow audio after the player touches the page: start it on the first touch. */
export function initSound() {
  const once = () => {
    unlock();
    window.removeEventListener('pointerdown', once, true);
    window.removeEventListener('keydown', once, true);
  };
  window.addEventListener('pointerdown', once, true);
  window.addEventListener('keydown', once, true);
}

function unlock() {
  if (!enabled) return;
  if (!ctx) {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    const comp = ctx.createDynamicsCompressor();
    comp.connect(ctx.destination);
    master = ctx.createGain();
    master.gain.value = 0.5;
    master.connect(comp);
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ctx.state === 'suspended') void ctx.resume();
}

export function play(id: SoundId) {
  if (!enabled || !ctx || !master || ctx.state !== 'running' || document.hidden) return;
  const now = ctx.currentTime;
  const gap = MIN_GAP[id];
  if (gap && now - (lastPlayed.get(id) ?? -1) < gap) return;
  lastPlayed.set(id, now);
  RECIPES[id](now + 0.005);
}

// --- building blocks ---

/** A tone with a quick attack and an exponential fade; optional pitch glide. */
function tone(t: number, freq: number, dur: number, vol: number, type: OscillatorType = 'sine', glideTo?: number) {
  const c = ctx!;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (glideTo) o.frequency.exponentialRampToValueAtTime(glideTo, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(master!);
  o.start(t);
  o.stop(t + dur + 0.02);
}

/** A soft bell: a sine with a quieter, quicker inharmonic overtone. */
function bell(t: number, freq: number, dur = 0.6, vol = 0.22) {
  tone(t, freq, dur, vol);
  tone(t, freq * 2.76, dur * 0.35, vol * 0.25);
  tone(t, freq * 5.4, dur * 0.15, vol * 0.08);
}

/** Filtered noise: paper rustle, leaves, a thud in the soil. */
function hiss(t: number, dur: number, vol: number, freq: number, q = 1) {
  const c = ctx!;
  const s = c.createBufferSource();
  s.buffer = noise;
  const f = c.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = freq;
  f.Q.value = q;
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f).connect(g).connect(master!);
  s.start(t, Math.random() * 0.5);
  s.stop(t + dur + 0.02);
}

const jitter = (f: number, pct = 0.04) => f * (1 + (Math.random() * 2 - 1) * pct);

// Note frequencies (Hz).
const C5 = 523.25, E5 = 659.25, G5 = 783.99, A5 = 880, C6 = 1046.5, E6 = 1318.5, G6 = 1568, G4 = 392, C4 = 261.63;

const RECIPES: Record<SoundId, (t: number) => void> = {
  // A light pluck, slightly different each time so repeated buys don't drone.
  buy: (t) => {
    const f = jitter(700);
    tone(t, f, 0.09, 0.16, 'triangle', f * 1.3);
  },
  upgrade: (t) => {
    bell(t, C6, 0.45, 0.18);
    bell(t + 0.08, G6, 0.6, 0.16);
  },
  trait: (t) => {
    bell(t, E5, 0.6, 0.16);
    bell(t + 0.09, G5, 0.6, 0.16);
    bell(t + 0.18, C6, 0.9, 0.18);
  },
  giftArrive: (t) => {
    bell(t, A5, 0.7, 0.12);
    bell(t + 0.14, E6, 0.9, 0.1);
  },
  // Paper rustle, then a sparkle running up.
  giftOpen: (t) => {
    hiss(t, 0.18, 0.18, 3000, 0.7);
    hiss(t + 0.07, 0.14, 0.12, 4500, 0.7);
    [C5, E5, G5, C6, E6].forEach((f, i) => bell(t + 0.16 + i * 0.06, f, 0.5, 0.13));
  },
  // A wooden click as a piece snaps in.
  piece: (t) => {
    tone(t, jitter(1400, 0.06), 0.05, 0.16, 'sine', 500);
    hiss(t, 0.03, 0.08, 2500, 2);
  },
  wrong: (t) => {
    tone(t, 220, 0.14, 0.12, 'triangle', 180);
    tone(t + 0.1, 196, 0.16, 0.1, 'triangle', 160);
  },
  // A little fanfare: arpeggio, then a held chord.
  complete: (t) => {
    [C5, E5, G5].forEach((f, i) => bell(t + i * 0.09, f, 0.5, 0.15));
    [C6, E6, G6].forEach((f) => bell(t + 0.3, f, 1.4, 0.11));
  },
  // A bird-like chirp for catching the bee or the ant.
  catch: (t) => {
    tone(t, 1100, 0.07, 0.14, 'sine', 1900);
    tone(t + 0.09, 1300, 0.09, 0.14, 'sine', 2300);
  },
  // Something appeared (rain, heatwave, a visitor): a soft two-note call.
  event: (t) => {
    bell(t, G5, 0.5, 0.08);
    bell(t + 0.16, C6, 0.7, 0.08);
  },
  // The fruit drops: a falling whistle.
  fall: (t) => tone(t, 1300, 0.55, 0.08, 'sine', 320),
  // ...and lands in the grass.
  plop: (t) => {
    tone(t, 190, 0.22, 0.3, 'sine', 70);
    hiss(t, 0.12, 0.12, 900, 0.8);
  },
  // Pressing the seed into the soil, then a warm chime.
  plant: (t) => {
    hiss(t, 0.15, 0.15, 500, 0.8);
    tone(t, 140, 0.18, 0.2, 'sine', 80);
    bell(t + 0.12, G4, 0.8, 0.14);
    bell(t + 0.22, C5, 1, 0.14);
    tone(t + 0.22, C4, 1, 0.05, 'triangle');
  },
};
