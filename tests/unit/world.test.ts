import { describe, expect, it } from 'vitest';
import {
  WORLD_MAP,
  WORLD_WIDTH,
  PLACES,
  SPAWN,
  walkable,
  worldMove,
  directionForKey,
  placeAt,
  readPostcards,
  type Direction,
} from '../../src/lib/game/world.ts';

describe('호봉월드 강변 탐험', () => {
  it('모든 지도 행의 크기가 같고 물·나무·경계는 통과하지 못한다', () => {
    expect(WORLD_MAP.every((row) => row.length === WORLD_WIDTH)).toBe(true);
    expect(WORLD_MAP.length * WORLD_WIDTH).toBe(2560);
    expect(PLACES.length).toBe(7);
    expect(walkable({ x: -1, y: 1 })).toBe(false);
    expect(walkable({ x: 7, y: 2 })).toBe(false);
    expect(walkable({ x: 7, y: 3 })).toBe(true);
    expect(worldMove(SPAWN, 'up')).toBe(SPAWN);
    expect(worldMove(SPAWN, 'left')).toBe(SPAWN);
    expect(worldMove(SPAWN, 'right')).toEqual({ x: 2, y: 1 });
  });

  it('모든 장소는 시작점에서 이동만으로 도달할 수 있다', () => {
    const directions: Direction[] = ['up', 'down', 'left', 'right'];
    const queue = [SPAWN];
    const seen = new Set([JSON.stringify(SPAWN)]);
    for (let i = 0; i < queue.length; i += 1) {
      for (const dir of directions) {
        const next = worldMove(queue[i]!, dir);
        const key = JSON.stringify(next);
        if (!seen.has(key)) {
          seen.add(key);
          queue.push(next);
        }
      }
    }
    expect(seen.has(JSON.stringify({ x: 36, y: 19 }))).toBe(true);
    expect(seen.has(JSON.stringify({ x: 4, y: 20 }))).toBe(true);
    expect(seen.has(JSON.stringify({ x: 61, y: 36 }))).toBe(true);
    expect(seen.has(JSON.stringify({ x: 4, y: 36 }))).toBe(true);
    expect(walkable({ x: 63, y: 36 })).toBe(false);
    for (const place of PLACES) {
      expect(seen.has(JSON.stringify({ x: place.x, y: place.y }))).toBe(true);
      expect(placeAt(place)?.id).toBe(place.id);
    }
  });

  it('키보드 조작과 엽서 허용 목록은 임의 값과 손상된 파일을 거절한다', () => {
    expect(directionForKey('ArrowLeft')).toBe('left');
    expect(directionForKey('ㅈ')).toBe('up');
    expect(directionForKey('toString')).toBeUndefined();
    expect(readPostcards(null)).toEqual([]);
    expect(readPostcards('["garden","home","garden"]')).toEqual(['home', 'garden']);
    expect(readPostcards('["home","garden","bridge","shore"]')).toEqual([
      'home',
      'garden',
      'bridge',
      'shore',
    ]);
    expect(readPostcards('["forest","lake"]')).toEqual(['forest', 'lake']);
    expect(readPostcards('["unknown"]')).toBeNull();
    expect(readPostcards('{"profile":"private"}')).toBeNull();
    expect(readPostcards('{')).toBeNull();
  });
});
