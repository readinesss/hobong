import { describe, expect, it } from 'vitest';
import { cabinMesh, combineMeshes, landmarkMesh } from '../../src/lib/game/world-architecture.ts';

describe('입체 건축물', () => {
  it('계절별 쉼터는 원래 장소에서 1.4m 이상의 지붕 여유와 유한한 메시를 갖는다', () => {
    const mesh = landmarkMesh('summer');
    expect(mesh.length / 18).toBeLessThan(500);
    expect(mesh.every(Number.isFinite)).toBe(true);
    expect(landmarkMesh('winter')).not.toEqual(mesh);
    const places = [
      { x: 13, y: 8 },
      { x: 20, y: 12 },
    ];
    for (const { x, y } of places) {
      const vertices: number[] = [];
      for (let i = 0; i < mesh.length; i += 6) {
        const dx = Math.abs(mesh[i]! - x - 0.5);
        const dy = Math.abs(mesh[i + 1]! - y - 0.5);
        if (dx < 0.1 && dy < 0.1) vertices.push(mesh[i + 2]!);
      }
      expect(vertices.some((z) => z > 1.4)).toBe(true);
      expect(vertices.every((z) => z < 0.05 || z > 1.4)).toBe(true);
    }
  });

  it('keeps hill and lake landmarks distinct by silhouette in every season', () => {
    for (const season of ['spring', 'summer', 'autumn', 'winter'] as const) {
      const mesh = landmarkMesh(season);
      const peak = (x: number, y: number) => {
        let height = 0;
        for (let i = 0; i < mesh.length; i += 6) {
          if (Math.abs(mesh[i]! - x - 0.5) > 0.1) continue;
          if (Math.abs(mesh[i + 1]! - y - 0.5) > 0.1) continue;
          height = Math.max(height, mesh[i + 2]!);
        }
        return height;
      };
      expect(peak(13, 8) - peak(20, 12)).toBeGreaterThan(0.5);
    }
  });

  it('경사 지붕과 박공은 실제 삼각형이며 겨울 색상이 달라진다', () => {
    const summer = cabinMesh('summer');
    const winter = cabinMesh('winter');
    expect(summer.length % 18).toBe(0);
    expect(summer.every(Number.isFinite)).toBe(true);
    expect(summer.some((v, i) => i % 6 >= 3 && v !== winter[i])).toBe(true);
    expect(combineMeshes(summer, winter).length).toBe(summer.length + winter.length);
  });
});
