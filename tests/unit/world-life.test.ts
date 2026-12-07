import { describe, expect, it } from 'vitest';
import { PLACES, SPAWN, walkable } from '../../src/lib/game/world.ts';
import {
  nearestUnvisitedPlace,
  RESIDENT_STOPS,
  residentGreeting,
  residentStep,
} from '../../src/world/core/world-resident.ts';
import {
  cameraOffset,
  emptyWorldLife,
  fishAt,
  flyStep,
  land,
  readWorldLife,
  stroll,
  takeOff,
  worldActivity,
  walkToward,
} from '../../src/lib/game/world-life.ts';

describe('호봉월드 생활과 활공', () => {
  it('강 위 활공 후에는 마지막 안전한 땅으로 돌아오고 경계는 넘지 않는다', () => {
    const start = takeOff({ x: 6, y: 2 })!;
    const water = flyStep(start, 'right');
    expect(water.point).toEqual({ x: 7, y: 2 });
    expect(walkable(water.point)).toBe(false);
    expect(land(water)).toEqual(start.point);
    expect(land(flyStep(water, 'right'))).toEqual({ x: 8, y: 2 });
    expect(flyStep(takeOff(SPAWN)!, 'up').point).toEqual(SPAWN);
    expect(takeOff(water.point)).toBeNull();
    let flight = takeOff(SPAWN)!;
    for (let i = 0; i < 5; i += 1) flight = flyStep(flight, 'right');
    expect(flight.remaining).toBe(0);
    expect(flyStep(flight, 'right')).toBe(flight);
  });

  it('자동 산책과 카메라가 지도 경계를 벗어나지 않는다', () => {
    let point = SPAWN;
    for (let i = 0; i < 200; i += 1) {
      point = stroll(point, i);
      expect(walkable(point)).toBe(true);
    }
    expect(cameraOffset(0, 12, 1.5)).toBe(0);
    expect(cameraOffset(11, 12, 1.5)).toBe(-50);
    expect(cameraOffset(5, 12, 1)).toBe(0);
  });

  it('자유 비행은 횟수 제한이 없고 목적지 산책은 강을 안전하게 건넌다', () => {
    let flight = takeOff({ x: 6, y: 2 }, true)!;
    for (let i = 0; i < 20; i += 1) {
      flight = flyStep(flight, i % 2 === 0 ? 'right' : 'left');
    }
    expect(flight.remaining).toBe(Infinity);
    expect(land(flight)).toEqual({ x: 6, y: 2 });
    let point = SPAWN;
    const target = { x: 10, y: 6 };
    for (let i = 0; i < 30; i += 1) {
      point = walkToward(point, target);
      expect(walkable(point)).toBe(true);
    }
    expect(point).toEqual(target);
  });

  it('주민은 플레이어가 길을 막으면 다른 길을 찾고 목적지가 막히면 기다린다', () => {
    const player = { x: 2, y: 1 };
    let point = SPAWN;
    const target = { x: 3, y: 4 };
    expect(residentStep(point, 0, player).point).toEqual({ x: 1, y: 2 });
    for (let i = 0; i < 12; i += 1) {
      if (point.x === target.x && point.y === target.y) break;
      point = residentStep(point, 0, player).point;
      expect(walkable(point)).toBe(true);
      expect(point).not.toEqual(player);
    }
    expect(point).toEqual(target);
    expect(residentStep(SPAWN, 0, target)).toMatchObject({
      point: SPAWN,
      index: 0,
      activity: '잠깐 쉬는 중',
    });
  });

  it('주민은 강가에서 두 번 더 머물고 안전한 다음 목적지로 출발한다', () => {
    const player = SPAWN;
    const shore = RESIDENT_STOPS[2];
    let next = residentStep(shore, 2, player);
    expect(next).toMatchObject({ point: shore, index: 3, pauseTicks: 2 });
    for (const remaining of [1, 0]) {
      next = residentStep(next.point, next.index, player, next.pauseTicks);
      expect(next).toMatchObject({
        point: shore,
        activity: '강가에서 휴식',
        pauseTicks: remaining,
      });
    }
    next = residentStep(next.point, next.index, player, next.pauseTicks);
    expect(next.point).not.toEqual(shore);
    expect(walkable(next.point)).toBe(true);
    expect(next.activity).toBe('산책 중');
  });

  it('주민이 실제 미발견 물고기의 다음 서식지를 안내한다', () => {
    expect(residentGreeting(false, '봄', [])).toContain('반가워요');
    expect(residentGreeting(true, '봄', [])).toContain('물결 다리');
    expect(residentGreeting(true, '봄', ['silver'])).toContain('별빛 강변');
    expect(residentGreeting(true, '봄', ['silver', 'gold'])).toContain('달빛 호수');
    expect(residentGreeting(true, '봄', ['silver', 'gold', 'blue'])).toContain('봄 풍경');
    expect(residentGreeting(true, '봄')).toContain('봄 풍경');
  });

  it('낚시를 마친 주민은 실제 남은 엽서 중 가까운 곳을 안내한다', () => {
    const target = PLACES[1]!;
    const collected = PLACES.filter((p) => p.id !== target.id).map((p) => p.id);
    const fish = ['silver', 'gold', 'blue'] as const;
    expect(residentGreeting(true, '봄', fish, collected, SPAWN)).toContain(target.name);
    const allPostcards = PLACES.map((p) => p.id);
    expect(residentGreeting(true, '봄', fish, allPostcards, SPAWN)).toContain('봄 풍경');
    expect(residentGreeting(true, '봄', [], collected, SPAWN)).toContain('물고기');
  });

  it('routes postcard hints around the river', () => {
    const remaining = ['home', 'hill'];
    const collected = PLACES.filter((p) => !remaining.includes(p.id)).map((p) => p.id);
    const player = { x: 9, y: 1 };
    const fish = ['silver', 'gold', 'blue'] as const;
    const all = PLACES.map((p) => p.id);
    const greeting = residentGreeting(true, '봄', fish, collected, player);
    expect(nearestUnvisitedPlace(player, collected)?.id).toBe('hill');
    expect(greeting).toContain('햇살 언덕');
    expect(nearestUnvisitedPlace({ x: 0, y: 0 }, collected)).toBeUndefined();
    expect(nearestUnvisitedPlace(player, all)).toBeUndefined();
  });

  it('서식지를 탐험하면서 물고기를 수집하고 이전 관찰은 보존한다', () => {
    const initial = emptyWorldLife();
    expect(fishAt('bridge', [])).toEqual(['silver']);
    expect(fishAt('shore', [])).toEqual(['silver', 'gold']);
    expect(fishAt('lake', [])).toEqual(['blue']);
    expect(fishAt('home', [])).toEqual([]);
    const lake = worldActivity(initial, { type: 'fish', place: 'lake' });
    const bridge = worldActivity(lake, { type: 'fish', place: 'bridge' });
    expect(worldActivity(bridge, { type: 'fish', place: 'bridge' })).toBe(bridge);
    const complete = worldActivity(bridge, { type: 'fish', place: 'shore' });
    expect(complete.fish).toEqual(['silver', 'gold', 'blue']);
    expect(readWorldLife(JSON.stringify(lake))).toEqual(lake);
    expect(readWorldLife(JSON.stringify(complete))).toEqual(complete);
    expect(initial.fish).toEqual([]);
  });

  it('정원, 낚시, 장식은 제한된 생활 기록에만 반영된다', () => {
    const initial = emptyWorldLife();
    let data = initial;
    for (let i = 0; i < 10; i += 1) {
      data = worldActivity(data, { type: 'garden' });
      data = worldActivity(data, { type: 'fish' });
    }
    data = worldActivity(data, { type: 'decorate', value: 'lantern' });
    data = worldActivity(data, { type: 'greet' });
    expect(data).toEqual({
      garden: 'bloom',
      decoration: 'lantern',
      fish: ['silver', 'gold', 'blue'],
      greeted: true,
    });
    expect(readWorldLife(JSON.stringify(data))).toEqual(data);
    expect(readWorldLife(JSON.stringify({ ...data, profile: {} }))).toBeNull();
    expect(initial).toEqual(emptyWorldLife());
    expect(readWorldLife('{')).toBeNull();
  });
});
