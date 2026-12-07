import { describe, expect, it } from 'vitest';
import {
  groundAtScreen,
  groundPointAtScreen,
  pinchZoom,
  touchCameraDistance,
} from '../../src/lib/game/world-touch.ts';

describe('월드 터치 카메라', () => {
  it('inverts the center ray at any yaw and aspect', () => {
    for (const yaw of [0, 0.7, 2.5, Math.PI]) {
      for (const aspect of [0.5, 1.8]) {
        const camera = { x: 3.5, y: 3.5, z: 0, yaw, pitch: 0.64, distance: 5 };
        expect(groundAtScreen(camera, 0.5, 0.5, aspect)).toEqual({ x: 3, y: 3 });
      }
    }
  });

  it('keeps sub-tile ground coordinates when the footprint is clear', () => {
    const camera = { x: 3.7, y: 3.6, z: 0, yaw: 0, pitch: 0.64, distance: 5 };
    const point = groundPointAtScreen(camera, 0.5, 0.5, 1);
    expect(point?.x).toBeCloseTo(3.2);
    expect(point?.y).toBeCloseTo(3.1);
    expect(groundAtScreen(camera, 0.5, 0.5, 1)).toEqual({ x: 3, y: 3 });
  });

  it('rejects blocked water, sky, and coordinates outside the canvas', () => {
    const camera = { x: 7.5, y: 1.5, z: 0, yaw: 0, pitch: 0.2, distance: 5 };
    expect(groundAtScreen(camera, 0.5, 0.5, 1)).toBeNull();
    expect(groundAtScreen(camera, 0.5, 0, 1)).toBeNull();
    expect(groundAtScreen(camera, 1.1, 0.5, 1)).toBeNull();
  });

  it('uses continuous bounded zoom without altering existing default distances', () => {
    expect(pinchZoom(1.5, 100, 120)).toBeCloseTo(1.8);
    expect(pinchZoom(1.5, 100, 1000)).toBe(3.2);
    expect(pinchZoom(1.5, 100, 1)).toBe(1.05);
    expect(pinchZoom(1.5, 0, 100)).toBe(1.5);
    expect(touchCameraDistance(1.5, 6.5)).toBe(6.5);
    expect(touchCameraDistance(2.5, 6.5)).toBeCloseTo(3.3);
    expect(touchCameraDistance(1.9, 6.5)).toBeLessThan(6.5);
    expect(touchCameraDistance(3.2, 6.5)).toBeLessThan(3.3);
  });
});
