import { WORLD_PLACES, type WorldPlace } from '../content/index.ts';
/** Hobong World: local, deterministic tile exploration; no HR records or network. */
const ORIGINAL_MAP = [
  '########################',
  '#..=...~...#....#......#',
  '#..===.~...#..==#..#...#',
  '#======+========+======#',
  '#..=...~...#..==#......#',
  '#..=.#.~...#....#..#...#',
  '#..====~...#....#......#',
  '####=#######====#..#...#',
  '#...=..~....=...#......#',
  '#..==..~....=...#..#...#',
  '#======+====+===+======#',
  '#...=..~....=...#....~~#',
  '#...=..~....=...#..#.~~#',
  '#...=..~....=...#...~~~#',
  '#......~........#......#',
  '########################',
] as const;
const OLD_WIDTH = 40;
const OLD_HEIGHT = 24;
export const WORLD_WIDTH = 64;
export const WORLD_HEIGHT = 40;

/** Preserve all original landmark coordinates. Two east gates and a south trail
 * connect the original village to a meadow, winding stream and a pine grove. */
const previousMap = Array.from({ length: OLD_HEIGHT }, (_, y) =>
  Array.from({ length: OLD_WIDTH }, (_, x) => {
    if (x === 0 || y === 0 || x === OLD_WIDTH - 1 || y === OLD_HEIGHT - 1) return '#';
    if (x < 24 && y < 16) {
      if (x === 23 && (y === 3 || y === 10)) return '=';
      if (y === 15 && x === 4) return '=';
      return ORIGINAL_MAP[y]![x]!;
    }
    if (y === 3 || y === 10 || y === 19 || x === 4 || x === 28 || x === 36) {
      if (x === 32 || (y === 19 && x >= 15 && x <= 19)) return '+';
      return '=';
    }
    if (x === 32 && y > 1 && y < 22) return '~';
    if (y >= 17 && y <= 21 && x >= 15 && x <= 19) return '~';
    return (x * 13 + y * 17 + x * y * 3) % 19 < 3 ? '#' : '.';
  }).join(''),
);
/** New eastern river country and southern lakeside preserve all old tiles except six gates. */
export const WORLD_MAP: readonly string[] = Array.from({ length: WORLD_HEIGHT }, (_, y) =>
  Array.from({ length: WORLD_WIDTH }, (_, x) => {
    if (x === 0 || y === 0 || x === WORLD_WIDTH - 1 || y === WORLD_HEIGHT - 1) return '#';
    if (x < OLD_WIDTH && y < OLD_HEIGHT) {
      if (x === 39 && (y === 3 || y === 10 || y === 19)) return '=';
      if (y === 23 && (x === 4 || x === 28 || x === 36)) return '=';
      return previousMap[y]![x]!;
    }
    const river = 48 + Math.round(2 * Math.sin(y * 0.2));
    const lake = ((x - 22) / 7) ** 2 + ((y - 31) / 4.5) ** 2 < 1;
    const water = (x > 39 && Math.abs(x - river) <= 1) || lake;
    const road =
      y === 3 ||
      y === 10 ||
      y === 19 ||
      y === 28 ||
      y === 36 ||
      x === 4 ||
      x === 28 ||
      x === 36 ||
      x === 42 ||
      x === 56 ||
      x === 61;
    if (road) return water ? '+' : '=';
    if (water) return '~';
    const grove = Math.sin(x * 0.31) + Math.cos(y * 0.4) > 0.5;
    return grove && (x * 13 + y * 17 + x * y * 3) % 29 === 1 ? '#' : '.';
  }).join(''),
);
export type Point = { x: number; y: number };
export type Direction = 'up' | 'down' | 'left' | 'right';
export const SPAWN: Point = { x: 1, y: 1 };
/** 장소 7곳. 이름·문구·좌표는 `data/world/places.json` 에 있다(W0-09) */
export const PLACES: readonly WorldPlace[] = WORLD_PLACES;
/** 장소의 짧은 ID(저장 형식). 목록은 데이터에서 온다 */
export type PlaceId = string;
const DELTA: Record<Direction, Point> = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
};
export function walkable(point: Point): boolean {
  if (!Number.isInteger(point.x) || !Number.isInteger(point.y)) return false;
  const tile = WORLD_MAP[point.y]?.[point.x];
  return tile === '.' || tile === '=' || tile === '+';
}
export function worldMove(point: Point, direction: Direction): Point {
  const delta = DELTA[direction];
  if (!delta || !walkable(point)) return point;
  const next = { x: point.x + delta.x, y: point.y + delta.y };
  return walkable(next) ? next : point;
}
export function placeAt(point: Point) {
  return PLACES.find((place) => place.x === point.x && place.y === point.y);
}
export function directionForKey(key: string): Direction | undefined {
  const keys: Record<string, Direction> = {
    ArrowUp: 'up',
    ArrowDown: 'down',
    ArrowLeft: 'left',
    ArrowRight: 'right',
    w: 'up',
    a: 'left',
    s: 'down',
    d: 'right',
    ㅈ: 'up',
    ㅁ: 'left',
    ㄴ: 'down',
    ㅇ: 'right',
  };
  return Object.prototype.hasOwnProperty.call(keys, key) ? keys[key] : undefined;
}
export function readPostcards(raw: string | null): PlaceId[] | null {
  if (raw === null) return [];
  if (raw.length > 512) return null;
  try {
    const value: unknown = JSON.parse(raw);
    if (!Array.isArray(value)) return null;
    if (!value.every((id) => PLACES.some((place) => place.id === id))) return null;
    return PLACES.filter((place) => value.includes(place.id)).map((place) => place.id);
  } catch {
    return null;
  }
}
