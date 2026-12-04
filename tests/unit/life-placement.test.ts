import { describe, expect, it } from 'vitest';
import {
  bond,
  DECORATIONS,
  DECORATION_SIZE,
  emptyLife,
  moveDecoration,
  placementOf,
  readLife,
} from '../../src/lib/character/life.ts';

describe('픽셀 장식 배치', () => {
  it('모든 장식은 장면 경계에 머무르고 저장 후 같은 위치로 돌아온다', () => {
    let data = emptyLife();
    for (let i = 0; i < 60; i += 1) {
      const day = new Date(Date.UTC(2026, 0, i + 1)).toISOString().slice(0, 10);
      data = bond(data, day);
    }
    data = { ...data, decorations: [...DECORATIONS] };
    for (const id of DECORATIONS) {
      const right = moveDecoration(data, id, 10000, 10000);
      expect(placementOf(right, id)).toEqual({
        x: 160 - DECORATION_SIZE[id].x,
        y: 80 - DECORATION_SIZE[id].y,
      });
      const left = moveDecoration(right, id, -10000, -10000);
      expect(placementOf(left, id)).toEqual({ x: 0, y: 0 });
      expect(readLife(JSON.stringify(left))).toEqual(left);
      data = left;
    }
    expect(moveDecoration(emptyLife(), 'plant', 4, 4)).toEqual(emptyLife());
    expect(
      readLife(JSON.stringify({ ...data, placements: { plant: { x: -1, y: 0 } } })),
    ).toBeNull();
  });
});
