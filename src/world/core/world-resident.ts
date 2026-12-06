import { PLACES, walkable, type Point } from './world.ts';
import { fishAt, walkToward, type Fish } from './world-life.ts';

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

/** Guide exploration from actual discoveries, not a new quest or invented progress. */
export function residentGreeting(greeted: boolean, season: string, fish?: readonly Fish[]): string {
  if (!greeted) return '솔잎: 반가워요! 다리 건너 달빛 호수에도 꼭 가 보세요.';
  const destination = fish && PLACES.find((p) => p.water && fishAt(p.id, fish).length > 0);
  return destination
    ? '솔잎: ' + destination.name + '에 아직 만나지 못한 물고기가 있어요!'
    : '솔잎: 또 만났네요! 오늘은 ' + season + ' 풍경을 같이 구경해요.';
}
