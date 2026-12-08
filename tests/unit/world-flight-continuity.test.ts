import { describe, expect, it } from 'vitest';
import { flightAnimationClip } from '../../src/world/render/motion.ts';

describe('continuous flight animation', () => {
  it('transitions from launch to cruise without replaying launch on altitude changes', () => {
    expect(flightAnimationClip('idle', 0.02, 2)).toBe('takeoff');
    expect(flightAnimationClip('takeoff', 1.9, 2)).toBe('fly');
    for (const target of [10, 80, 1, 30]) {
      expect(flightAnimationClip('fly', 2, target)).toBe('fly');
    }
  });

  it('allows another takeoff after a landing, including an elevated perch', () => {
    expect(flightAnimationClip('rest', 20, 24)).toBe('takeoff');
    expect(flightAnimationClip('land', 20, 20.5)).toBe('takeoff');
    expect(flightAnimationClip('idle', 24, 24)).toBe('fly');
  });
});
