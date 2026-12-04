import { describe, expect, it } from 'vitest';
import { companionBlocks, meshBlocks } from '../../src/lib/game/world-mesh.ts';
import { worldBlocks } from '../../src/lib/game/world-voxel.ts';

describe('WebGL 지형과 캐릭터 메시', () => {
  it('모든 지형 블록이 유한한 삼각형과 색상으로 변환된다', () => {
    const blocks = worldBlocks('spring', null);
    const mesh = meshBlocks(blocks);
    expect(mesh.length).toBe(blocks.length * 36 * 6);
    expect(mesh.every(Number.isFinite)).toBe(true);
    for (let i = 0; i < mesh.length; i += 6) {
      for (let j = 3; j < 6; j += 1) {
        expect(mesh[i + j]).toBeGreaterThanOrEqual(0);
        expect(mesh[i + j]).toBeLessThanOrEqual(1);
      }
    }
  });
  it('캐릭터 픽셀 색과 빈 영역을 보존하고 실제 깊이를 가진다', () => {
    const pose = { w: 3, h: 2, pixels: Uint8Array.from([0, 0, 255, 255, 1, 255]) };
    const blocks = companionBlocks(pose, ['#ffcc88', '#446688']);
    expect(blocks.length).toBe(2);
    expect(blocks.map((b) => b.color)).toEqual(['#ffcc88', '#446688']);
    expect(blocks.every((b) => b.d > 0 && b.h > 0)).toBe(true);
    expect(companionBlocks({ w: 1, h: 1, pixels: Uint8Array.of(255) }, [])).toEqual([]);
  });
});
