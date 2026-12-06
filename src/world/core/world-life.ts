import { SPAWN, WORLD_MAP, walkable, worldMove, type Direction, type Point } from './world.ts';
import { WORLD_ITEMS } from '../content/index.ts';

export const SEASONS = ['spring', 'summer', 'autumn', 'winter'] as const;
export type Season = (typeof SEASONS)[number];
export const DECORATIONS = ['plain', 'lantern', 'flowers', 'books'] as const;
export type Decoration = (typeof DECORATIONS)[number];
export const FISH = ['silver', 'gold', 'blue'] as const;
export type Fish = (typeof FISH)[number];
export type Garden = 'empty' | 'seed' | 'sprout' | 'bloom';
export interface WorldLife {
  garden: Garden;
  decoration: Decoration;
  fish: Fish[];
  greeted: boolean;
}
export function emptyWorldLife(): WorldLife {
  return { garden: 'empty', decoration: 'plain', fish: [], greeted: false };
}
export function readWorldLife(raw: string | null): WorldLife | null {
  if (raw === null) return emptyWorldLife();
  if (raw.length > 1024) return null;
  try {
    const value = JSON.parse(raw) as WorldLife;
    if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
    if (Object.keys(value).sort().join(',') !== 'decoration,fish,garden,greeted') return null;
    if (!['empty', 'seed', 'sprout', 'bloom'].includes(value.garden)) return null;
    if (!DECORATIONS.includes(value.decoration) || typeof value.greeted !== 'boolean') return null;
    if (!Array.isArray(value.fish) || !value.fish.every((fish) => FISH.includes(fish))) return null;
    return { ...value, fish: FISH.filter((fish) => value.fish.includes(fish)) };
  } catch {
    return null;
  }
}
export type WorldActivity =
  | { type: 'garden' }
  | { type: 'fish'; place?: string }
  | { type: 'greet' }
  | { type: 'decorate'; value: Decoration };

/** Discover only species present in this location, retaining all prior discoveries. */
export function fishAt(place: string, collected: readonly Fish[]): Fish[] {
  return FISH.filter(
    (fish) =>
      !collected.includes(fish) &&
      WORLD_ITEMS.some(
        (item) => item.kind === 'fish' && item.key === fish && item.habitat.includes(place),
      ),
  );
}

export function worldActivity(value: WorldLife, action: WorldActivity): WorldLife {
  if (action.type === 'garden') {
    const stages: Garden[] = ['empty', 'seed', 'sprout', 'bloom'];
    const next = stages[Math.min(3, stages.indexOf(value.garden) + 1)] ?? 'empty';
    return { ...value, garden: next };
  }
  if (action.type === 'fish') {
    const next =
      action.place === undefined
        ? FISH.find((fish) => !value.fish.includes(fish))
        : fishAt(action.place, value.fish)[0];
    return next
      ? { ...value, fish: FISH.filter((fish) => fish === next || value.fish.includes(fish)) }
      : value;
  }
  if (action.type === 'greet') return { ...value, greeted: true };
  return DECORATIONS.includes(action.value) ? { ...value, decoration: action.value } : value;
}
export interface Flight {
  point: Point;
  lastLand: Point;
  remaining: number;
}
export function takeOff(point: Point, free = false): Flight | null {
  return walkable(point) ? { point, lastLand: point, remaining: free ? Infinity : 5 } : null;
}
export function land(flight: Flight): Point {
  return walkable(flight.point) ? flight.point : flight.lastLand;
}
export function flyStep(flight: Flight, direction: Direction): Flight {
  if (flight.remaining <= 0) return flight;
  const delta: Record<Direction, Point> = {
    up: { x: 0, y: -1 },
    down: { x: 0, y: 1 },
    left: { x: -1, y: 0 },
    right: { x: 1, y: 0 },
  };
  const step = delta[direction];
  const point = { x: flight.point.x + step.x, y: flight.point.y + step.y };
  return flyTo(flight, point);
}
/** Consume one glide step after validating a camera-relative target. */
export function flyTo(flight: Flight, point: Point): Flight {
  if (flight.remaining <= 0 || point === flight.point) return flight;
  const dx = Math.abs(point.x - flight.point.x);
  const dy = Math.abs(point.y - flight.point.y);
  if (!Number.isInteger(point.x) || !Number.isInteger(point.y) || dx > 1 || dy > 1 || dx + dy === 0)
    return flight;
  const passable = (p: Point) => {
    const tile = WORLD_MAP[p.y]?.[p.x];
    return !!tile && tile !== '#';
  };
  if (
    !passable(point) ||
    (dx &&
      dy &&
      (!passable({ x: point.x, y: flight.point.y }) ||
        !passable({ x: flight.point.x, y: point.y })))
  )
    return flight;
  return {
    point,
    lastLand: walkable(point) ? point : flight.lastLand,
    remaining: flight.remaining - 1,
  };
}
export function cameraOffset(coordinate: number, size: number, zoom: number): number {
  return Math.max(100 - 100 * zoom, Math.min(0, 50 - ((coordinate + 0.5) / size) * 100 * zoom));
}
/** Choose a safe next step toward a destination, without changing any records. */
export function walkToward(point: Point, target: Point, avoid?: Point): Point {
  const blocked = (p: Point) => avoid?.x === p.x && avoid?.y === p.y;
  if (!walkable(point) || !walkable(target) || blocked(target)) return point;
  const directions: Direction[] = ['right', 'down', 'left', 'up'];
  const key = (p: Point) => p.x + ':' + p.y;
  const queue: { point: Point; first: Point }[] = [{ point, first: point }];
  const seen = new Set([key(point)]);
  for (let i = 0; i < queue.length; i += 1) {
    const current = queue[i]!;
    if (key(current.point) === key(target)) return current.first;
    for (const direction of directions) {
      const next = worldMove(current.point, direction);
      if (seen.has(key(next)) || blocked(next)) continue;
      seen.add(key(next));
      queue.push({ point: next, first: i === 0 ? next : current.first });
    }
  }
  return point;
}
export function stroll(point: Point, turn: number): Point {
  const directions: Direction[] = ['right', 'down', 'left', 'up'];
  for (let i = 0; i < directions.length; i += 1) {
    const direction = directions[(turn + i) % directions.length]!;
    const next = worldMove(point, direction);
    if (next !== point) return next;
  }
  return walkable(point) ? point : SPAWN;
}
