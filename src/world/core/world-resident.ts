import { walkable, type Point } from './world.ts';
import { walkToward } from './world-life.ts';

export const RESIDENT_STOPS = [
  { x: 3, y: 4, activity: '산책 중' },
  { x: 5, y: 3, activity: '정원 둘러보기' },
  { x: 10, y: 6, activity: '강가에서 휴식' },
  { x: 4, y: 13, activity: '숲 구경' },
] as const;
export function residentStep(point: Point, index: number, player: Point) {
  const goal = RESIDENT_STOPS[index % RESIDENT_STOPS.length]!;
  if (point.x === goal.x && point.y === goal.y)
    return { point, index: (index + 1) % RESIDENT_STOPS.length, activity: goal.activity };
  const next = walkToward(point, goal, player);
  if (!walkable(next) || (next.x === point.x && next.y === point.y))
    return { point, index, activity: '잠깐 쉬는 중' };
  return { point: next, index, activity: '산책 중' };
}
