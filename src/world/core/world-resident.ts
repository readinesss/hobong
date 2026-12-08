import { PLACES, placeAt, walkable, worldMove, type Direction, type Point } from './world.ts';
import { fishAt, walkToward, type Fish } from './world-life.ts';

export const RESIDENT_STOPS = [
  { x: 3, y: 4, activity: '산책 중' },
  { x: 5, y: 3, activity: '정원 둘러보기' },
  { x: 10, y: 6, activity: '강가에서 휴식' },
  { x: 4, y: 13, activity: '숲 구경' },
] as const;
const STOP_PAUSES = [0, 1, 2, 1] as const;

/** Pause at actual destinations; no wall-clock catch-up or persisted simulation state. */
export function residentStep(
  point: Point,
  index: number,
  player: Point | undefined,
  pauseTicks = 0,
) {
  const at = ((index % RESIDENT_STOPS.length) + RESIDENT_STOPS.length) % RESIDENT_STOPS.length;
  const goal = RESIDENT_STOPS[at]!;
  const previous = RESIDENT_STOPS[(at + RESIDENT_STOPS.length - 1) % RESIDENT_STOPS.length]!;
  if (pauseTicks > 0 && point.x === previous.x && point.y === previous.y)
    return { point, index: at, activity: previous.activity, pauseTicks: pauseTicks - 1 };
  if (point.x === goal.x && point.y === goal.y)
    return {
      point,
      index: (at + 1) % RESIDENT_STOPS.length,
      activity: goal.activity,
      pauseTicks: STOP_PAUSES[at]!,
    };
  const next = walkToward(point, goal, player);
  if (!walkable(next) || (next.x === point.x && next.y === point.y))
    return { point, index: at, activity: '잠깐 쉬는 중', pauseTicks: 0 };
  return { point: next, index: at, activity: '산책 중', pauseTicks: 0 };
}

/** One breadth-first search, only when talking: rank undiscovered postcards by safe walking distance. */
export function nearestUnvisitedPlace(player: Point, postcards: readonly string[]) {
  if (!walkable(player)) return undefined;
  const directions: Direction[] = ['right', 'down', 'left', 'up'];
  const key = (p: Point) => p.x + ':' + p.y;
  const distances = new Map([[key(player), 0]]);
  const queue = [player];
  for (let i = 0; i < queue.length; i += 1) {
    const point = queue[i]!;
    const distance = distances.get(key(point))!;
    for (const direction of directions) {
      const next = worldMove(point, direction);
      const id = key(next);
      if (distances.has(id)) continue;
      distances.set(id, distance + 1);
      queue.push(next);
    }
  }
  return PLACES.filter((p) => !postcards.includes(p.id) && distances.has(key(p))).sort(
    (a, b) => distances.get(key(a))! - distances.get(key(b))!,
  )[0];
}

/** Guide exploration from actual discoveries, not a new quest or invented progress. */
export function residentGreeting(
  greeted: boolean,
  season: string,
  fish?: readonly Fish[],
  postcards?: readonly string[],
  player?: Point,
): string {
  if (!greeted) return '솔잎: 반가워요! 다리 건너 달빛 호수에도 꼭 가 보세요.';
  const destination = fish && PLACES.find((p) => p.water && fishAt(p.id, fish).length > 0);
  if (destination) return '솔잎: ' + destination.name + '에 아직 만나지 못한 물고기가 있어요!';
  if (postcards && player) {
    const next = nearestUnvisitedPlace(player, postcards);
    if (next) return '솔잎: ' + next.name + '의 여행 엽서는 아직 없네요. 함께 찾아봐요!';
  }
  return '솔잎: 또 만났네요! 오늘은 ' + season + ' 풍경을 같이 구경해요.';
}

/** The last safe ground tile is not a physical player while flying or perched. */
export function residentGroundPlayer(
  point: Point,
  airborne: boolean,
  elevated: boolean,
  indoors: boolean,
) {
  return airborne || elevated || indoors ? undefined : point;
}

export function residentCanGreet(player: Point | undefined, neighbor: Point) {
  return (
    !!player &&
    Math.abs(player.x - neighbor.x) + Math.abs(player.y - neighbor.y) <= 1 &&
    !placeAt(player)
  );
}
