import { describe, expect, it } from 'vitest';
import { residentPoseDue, residentPoseInterval } from '../../src/world/render/animation-budget.ts';

describe('resident visual animation budget', () => {
  it('keeps nearby and engaged residents at full pose cadence', () => {
    expect(residentPoseInterval(5, false, 'low')).toBe(0);
    expect(residentPoseInterval(60, true, 'low')).toBe(0);
    expect(residentPoseInterval(NaN, false, 'balanced')).toBe(0);
  });

  it('limits distant pose updates without accumulating skipped ticks', () => {
    expect(residentPoseInterval(15, false, 'balanced')).toBe(100);
    expect(residentPoseInterval(40, false, 'balanced')).toBe(160);
    expect(residentPoseDue(1000, -Infinity, 160, false)).toBe(true);
    expect(residentPoseDue(1100, 1000, 160, false)).toBe(false);
    expect(residentPoseDue(1160, 1000, 160, false)).toBe(true);
    expect(residentPoseDue(1001, 1000, 160, true)).toBe(true);
    expect(residentPoseDue(999, 1000, 160, false)).toBe(true);
  });

  it('reuses a static reduced-motion pose until its inputs or renderer change', () => {
    expect(residentPoseDue(1000, -Infinity, 0, false, true)).toBe(true);
    expect(residentPoseDue(1001, 1000, 0, false, true)).toBe(false);
    expect(residentPoseDue(10000, 1000, 0, false, true)).toBe(false);
    expect(residentPoseDue(1001, 1000, 0, true, true)).toBe(true);
    expect(residentPoseDue(1001, 1000, 0, false, false)).toBe(true);
    expect(residentPoseDue(999, 1000, 0, false, true)).toBe(true);
  });
});
