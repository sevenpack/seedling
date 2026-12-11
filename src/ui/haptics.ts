/**
 * Vibration length for a nominal strength (8 = a tap, 15 = an upgrade, 60 = a finished animal).
 * Many Android phones don't play, or don't make felt, pulses much shorter than ~50 ms.
 */
export function pulseMs(ms: number): number {
  return Math.max(60, ms * 3);
}
