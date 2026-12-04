import { describe, expect, it } from 'vitest';
import {
  blockFaces,
  project,
  VIEW_H,
  VIEW_W,
  worldBlocks,
} from '../../src/lib/game/world-voxel.ts';
import { emptyWorldLife } from '../../src/lib/game/world-life.ts';

describe('호봉월드 복셀 투영', () => {
  it('카메라는 추적 지점 중심을 유지하고 높이가 화면 위쪽으로 투영된다', () => {
    const focus = { x: 5, y: 2 };
    const base = { x: 5.5, y: 2.5, z: 0 };
    for (let yaw = 0; yaw < 4; yaw += 1) {
      expect(project(base, yaw, 1, focus)).toEqual({ x: VIEW_W / 2, y: VIEW_H / 2, z: 0 });
      expect(project({ ...base, z: 1 }, yaw, 1, focus).y).toBeLessThan(VIEW_H / 2);
      expect(project({ ...base, x: 6.5 }, yaw, 2, focus).x).not.toBe(VIEW_W / 2);
    }
  });

  it('계절과 정원·집 장식이 지형 블록에 반영되며 모든 면이 유한하다', () => {
    const initial = emptyWorldLife();
    const spring = worldBlocks('spring', initial);
    expect(spring.length).toBeGreaterThan(384);
    const winter = worldBlocks('winter', { ...initial, garden: 'bloom', decoration: 'lantern' });
    const winterBare = worldBlocks('winter', initial);
    expect(winter.length).toBeGreaterThan(winterBare.length);
    expect(winterBare.length).toBeLessThan(spring.length);
    expect(spring[0]?.color).not.toBe(winter[0]?.color);
    for (let yaw = 0; yaw < 4; yaw += 1) {
      const faces = winter.flatMap((b) => blockFaces(b, yaw, 1, { x: 11.5, y: 7.5 }));
      expect(faces.length).toBe(winter.length * 3);
      expect(faces.every((face) => face.points.every((p) => Number.isFinite(p.x + p.y)))).toBe(
        true,
      );
    }
  });
});
