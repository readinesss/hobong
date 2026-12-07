import { describe, expect, it } from 'vitest';
import {
  benchAltitude,
  benchPreset,
  cpuStats,
  frameStats,
  meshCounts,
  riverCamera,
} from '../../src/world/bench/stats.ts';

describe('월드 성능 하네스 통계', () => {
  it('긴 프레임을 숨기지 않고 p95/p99와 느린 비율을 구한다', () => {
    const samples = [...Array<number>(95).fill(16), ...Array<number>(4).fill(40), 100];
    expect(frameStats(samples)).toMatchObject({
      frames: 100,
      p50: 16,
      p95: 16,
      p99: 40,
      slowRatio: 0.05,
    });
    expect(frameStats([])).toBeNull();
    expect(frameStats([16, Number.NaN])).toBeNull();
  });
  it('비어 있는 메시를 제외하고 정점 stride로 삼각형을 계산한다', () => {
    expect(meshCounts([18, 0, 36, 54])).toEqual({ drawCalls: 3, triangles: 6 });
    expect(() => meshCounts([1])).toThrow();
  });
  it('카메라 경로가 동일하고 한 바퀴를 돈다', () => {
    expect(riverCamera(0.5)).toEqual(riverCamera(0.5));
    expect(riverCamera(1).yaw).toBe(Math.PI * 2);
    expect(riverCamera(-1)).toEqual(riverCamera(0));
  });
});

describe('controlled benchmark variants', () => {
  it('keeps the original scene and accepts only the fixed 15m flight variant', () => {
    expect(benchAltitude('')).toBe(0);
    expect(benchAltitude('?altitude=15')).toBe(0);
    expect(benchAltitude('?scene=flight')).toBe(40);
    expect(benchAltitude('?scene=flight&altitude=15')).toBe(15);
    expect(benchAltitude('?scene=flight&altitude=NaN')).toBe(40);
  });
  it('defaults to full dynamic and recognizes only known modes', () => {
    expect(benchPreset('?resolution=bad&pose=bad')).toEqual({
      width: 960,
      height: 540,
      staticPose: false,
      name: 'full-dynamic',
    });
    expect(benchPreset('?resolution=half&pose=static')).toEqual({
      width: 480,
      height: 270,
      staticPose: true,
      name: 'half-static',
    });
  });
  it('keeps zero CPU samples and rejects nonfinite or negative times', () => {
    expect(cpuStats([0, 1, 2])).toEqual({ count: 3, mean: 1, p95: 2 });
    expect(cpuStats([0, -1])).toBeNull();
    expect(cpuStats([Number.NaN])).toBeNull();
    expect(cpuStats([])).toBeNull();
  });
});
