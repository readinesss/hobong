import { describe, expect, it } from 'vitest';
import { rayEntry, safeCameraDistance } from '../../src/lib/game/world-camera.ts';
import { roomBlocks } from '../../src/lib/game/world-room.ts';
import { residentStep, RESIDENT_STOPS } from '../../src/lib/game/world-resident.ts';
import { walkable } from '../../src/lib/game/world.ts';

describe('카메라, 실내, 주민', () => {
  it('광선의 방향과 실제 장애물 위치를 고려한다', () => {
    const box = { min: [1, -1, -1] as [number, number, number], max: [2, 1, 1] as [number, number, number] };
    expect(rayEntry([0, 0, 0], [1, 0, 0], box)).toBe(1);
    expect(rayEntry([0, 0, 0], [-1, 0, 0], box)).toBe(Infinity);
    expect(rayEntry([0, 2, 0], [1, 0, 0], box)).toBe(Infinity);
    const camera = { x: 4.5, y: 5.5, z: 0.5, yaw: Math.PI / 2, pitch: 0, distance: 5 };
    expect(safeCameraDistance(camera)).toBeLessThan(5);
    expect(safeCameraDistance({ ...camera, z: 4 })).toBe(5);
  });
  it('실내는 기존 장식 선택에 따라 실제 가구가 달라진다', () => {
    expect(roomBlocks('plain').length).toBeGreaterThan(20);
    for (const decor of ['books', 'flowers', 'lantern'] as const) {
      expect(roomBlocks(decor).length).toBeGreaterThan(roomBlocks('plain').length);
    }
  });
  it('주민은 벽이나 플레이어 칸을 밟지 않고 모든 목적지에 도달한다', () => {
    let point = { x: 3, y: 4 };
    let index = 0;
    const visited = new Set<number>();
    for (let i = 0; i < 400; i += 1) {
      const next = residentStep(point, index, { x: 1, y: 1 });
      expect(walkable(next.point)).toBe(true);
      expect(next.point).not.toEqual({ x: 1, y: 1 });
      if (next.index !== index) visited.add(index);
      point = next.point;
      index = next.index;
    }
    expect(visited.size).toBe(RESIDENT_STOPS.length);
  });
});
