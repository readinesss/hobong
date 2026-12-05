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
export const WORLD_WIDTH = 40;
export const WORLD_HEIGHT = 24;

/** Preserve all original landmark coordinates. Two east gates and a south trail
 * connect the original village to a meadow, winding stream and a pine grove. */
export const WORLD_MAP: readonly string[] = Array.from({ length: WORLD_HEIGHT }, (_, y) =>
  Array.from({ length: WORLD_WIDTH }, (_, x) => {
    if (x === 0 || y === 0 || x === WORLD_WIDTH - 1 || y === WORLD_HEIGHT - 1) return '#';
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
export type Point = { x: number; y: number };
export type Direction = 'up' | 'down' | 'left' | 'right';
export const SPAWN: Point = { x: 1, y: 1 };
export const PLACES = [
  {
    id: 'home',
    x: 1,
    y: 1,
    name: '바람의 둥지',
    mark: '⌂',
    line: '우리의 작은 여행이 시작되는 곳.',
  },
  {
    id: 'garden',
    x: 5,
    y: 2,
    name: '새싹 정원',
    mark: '✿',
    line: '꽃 사이에서 잠시 쉬어 가요.',
  },
  {
    id: 'bridge',
    x: 7,
    y: 3,
    name: '물결 다리',
    mark: '◇',
    line: '강을 건너며 바람 소리를 들어요.',
  },
  {
    id: 'shore',
    x: 10,
    y: 6,
    name: '별빛 강변',
    mark: '★',
    line: '물에 비친 하늘을 기억해요.',
  },
  {
    id: 'forest',
    x: 4,
    y: 13,
    name: '바람숲',
    mark: '♣',
    line: '숲의 향기를 느끼며 쉬어 가요.',
  },
  {
    id: 'hill',
    x: 13,
    y: 8,
    name: '햇살 언덕',
    mark: '☀',
    line: '언덕 너머 새로운 길이 보여요.',
  },
  {
    id: 'lake',
    x: 20,
    y: 12,
    name: '달빛 호수',
    mark: '☾',
    line: '고요한 물가에 도착했어요.',
  },
] as const;
export type PlaceId = (typeof PLACES)[number]['id'];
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
export const WORLD_KEY = 'hobong.world-postcards.v1';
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
export function loadPostcards(): PlaceId[] | null {
  try {
    return readPostcards(localStorage.getItem(WORLD_KEY));
  } catch {
    return null;
  }
}
/** Read again immediately before writing; never replace an invalid or unreadable record. */
export function savePostcard(id: PlaceId): PlaceId[] | null {
  try {
    const existing = loadPostcards();
    if (!existing || !PLACES.some((place) => place.id === id)) return null;
    const next = PLACES.filter((place) => existing.includes(place.id) || place.id === id).map(
      (place) => place.id,
    );
    if (next.length !== existing.length) localStorage.setItem(WORLD_KEY, JSON.stringify(next));
    return next;
  } catch {
    return null;
  }
}
