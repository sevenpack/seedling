import { describe, expect, it } from 'vitest';
import { waterAlertFor } from '../src/render/visuals';

describe('groundwater visibility', () => {
  // need 100/s, rot limit 300/s
  it('is faint well inside the healthy zone', () => {
    expect(waterAlertFor(100, 160, 300, false)).toBe(0);
    expect(waterAlertFor(100, 220, 300, false)).toBe(0);
  });

  it('shows as supply nears either edge, fully when outside', () => {
    expect(waterAlertFor(100, 108, 300, false)).toBeGreaterThan(0.3);
    expect(waterAlertFor(100, 90, 300, false)).toBe(1);
    expect(waterAlertFor(100, 280, 300, false)).toBeGreaterThan(0.5);
    expect(waterAlertFor(100, 320, 300, true)).toBe(1);
  });
});
