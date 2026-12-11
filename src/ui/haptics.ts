/** Choices for how long a purchase vibrates (ms). Many phones ignore pulses shorter than ~100 ms. */
export const VIBRATION_STRENGTHS: { label: string; ms: number }[] = [
  { label: 'Light', ms: 80 },
  { label: 'Medium', ms: 120 },
  { label: 'Strong', ms: 180 },
  { label: 'Very strong', ms: 260 },
];

/**
 * Vibration length for a moment of the given weight (8 = a purchase, 30 = planting a seed,
 * 60 = a finished animal) at the player's chosen strength (the length of a purchase).
 */
export function pulseMs(weight: number, base: number): number {
  return Math.round(base * Math.min(2.5, Math.max(1, weight / 15)));
}
