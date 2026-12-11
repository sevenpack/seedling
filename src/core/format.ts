const SUFFIXES = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc', 'No', 'Dc'];

/** 950 → "950", 1234 → "1.23K", 12.5 → "12.5", 1e40 → "1.00e40". */
export function formatNumber(n: number): string {
  if (!Number.isFinite(n)) return '∞';
  if (n < 0) return '-' + formatNumber(-n);
  if (n < 10) return trim(n.toFixed(n < 1 && n > 0 ? 2 : 1));
  if (n < 1000) return Math.floor(n).toString();
  const tier = Math.floor(Math.log10(n) / 3);
  if (tier >= SUFFIXES.length) {
    const exp = Math.floor(Math.log10(n));
    return `${(n / 10 ** exp).toFixed(2)}e${exp}`;
  }
  const scaled = n / 1000 ** tier;
  // Guard rounding up to 1000.00K
  if (scaled >= 999.995) return formatNumber(1000 ** (tier + 1));
  const digits = scaled < 10 ? 2 : scaled < 100 ? 1 : 0;
  return scaled.toFixed(digits) + SUFFIXES[tier];
}

function trim(s: string): string {
  return s.includes('.') ? s.replace(/\.?0+$/, '') : s;
}

/** 3725 → "1h 2m", 59 → "59s", 90000 → "1d 1h". */
export function formatDuration(seconds: number): string {
  const s = Math.floor(seconds);
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${sec}s`;
  return `${sec}s`;
}
