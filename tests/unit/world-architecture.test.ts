import { describe, expect, it } from 'vitest';
import { cabinMesh, combineMeshes } from '../../src/lib/game/world-architecture.ts';

describe('입체 건축물', () => {
  it('경사 지붕과 박공은 실제 삼각형이며 겨울 색상이 달라진다', () => {
    const summer = cabinMesh('summer');
    const winter = cabinMesh('winter');
    expect(summer.length % 18).toBe(0);
    expect(summer.every(Number.isFinite)).toBe(true);
    expect(summer.some((v, i) => i % 6 >= 3 && v !== winter[i])).toBe(true);
    expect(combineMeshes(summer, winter).length).toBe(summer.length + winter.length);
  });
});
