import { WORLD_MAP, WORLD_WIDTH, WORLD_HEIGHT, type Point } from './world.ts';

export function landscapeHeight(x: number, y: number): number {
  const edge = Math.max(0, -x, -y, x - WORLD_WIDTH, y - WORLD_HEIGHT);
  const fade = Math.min(1, edge / 13);
  const near =
    -0.03 + fade * (0.5 + 0.25 * Math.sin(x * 0.24 + y * 0.13) + 0.25 * Math.cos(y * 0.23)) * 2.4;
  // Keep the original scenery seam and build a continuous ridge beyond the local hills.
  const t = Math.max(0, Math.min(1, (edge - 16) / 19));
  const blend = t * t * (3 - 2 * t);
  const ridge =
    0.45 +
    0.23 * Math.sin(x * 0.12 + y * 0.08) +
    0.18 * Math.cos(y * 0.17 - x * 0.09) +
    0.14 * Math.sin(x * 0.32 + y * 0.25);
  return near + blend * (4 + 13 * ridge);
}

export interface LandingSite extends Point {
  id: string;
  kind: 'branch' | 'mountain';
  name: string;
  top: number;
  tree?: Point;
}

export const TREE_SCALE = 2.65;
/** Selected mature trees are taller, with a wide bough outside their crown. */
export const BRANCH_SITES: readonly LandingSite[] = [
  {
    id: 'bough-river',
    kind: 'branch',
    name: '강변 큰나무',
    x: 9.75,
    y: 4,
    top: 2.4,
    tree: { x: 11, y: 4 },
  },
  {
    id: 'bough-grove',
    kind: 'branch',
    name: '숲길 큰나무',
    x: 14.75,
    y: 8,
    top: 2.4,
    tree: { x: 16, y: 8 },
  },
];
function mountainSite(id: string, name: string, x: number, y: number): LandingSite {
  // Far mesh uses 4-unit grid. The rock covers the surrounding sloping triangles.
  const top =
    Math.max(
      ...[-8, -4, 0, 4, 8].flatMap((dx) => [-4, 0, 4].map((dy) => landscapeHeight(x + dx, y + dy))),
    ) + 0.25;
  return { id, name, kind: 'mountain', x: x - 0.5, y: y - 0.5, top };
}
export const MOUNTAIN_SITES = [
  mountainSite('east-ridge', '동쪽 산마루', WORLD_WIDTH + 28, 12),
  mountainSite('west-ridge', '서쪽 산마루', -28, 12),
] as const;
export const LANDING_SITES = [...BRANCH_SITES, ...MOUNTAIN_SITES];
export function matureTree(x: number, y: number) {
  return BRANCH_SITES.some((site) => site.tree?.x === x && site.tree.y === y);
}
export function outsideVillage(p: Point) {
  return p.x < 0.5 || p.y < 0.5 || p.x >= WORLD_WIDTH - 1.5 || p.y >= WORLD_HEIGHT - 1.5;
}
/** Outside the village, check surrounding coarse mesh vertices and a tree margin. */
const elevationCache = new Map<number, number>();
export function expeditionFloor(p: Point): number {
  const x = p.x + 0.5,
    y = p.y + 0.5;
  const ix = Math.floor(x / 8) * 8,
    iy = Math.floor(y / 8) * 8;
  const key = (ix + 48) * 256 + iy + 48;
  let peak = elevationCache.get(key);
  if (peak === undefined) {
    peak = Math.max(
      ...[ix, ix + 2, ix + 4, ix + 6, ix + 8].flatMap((a) =>
        [iy, iy + 2, iy + 4, iy + 6, iy + 8].map((b) => landscapeHeight(a, b)),
      ),
    );
    if (elevationCache.size < 2048) elevationCache.set(key, peak);
  }
  const edge = Math.max(0, -x, -y, x - WORLD_WIDTH, y - WORLD_HEIGHT);
  const rock = MOUNTAIN_SITES.find((site) => Math.hypot(site.x - p.x, site.y - p.y) < 1.2);
  return Math.max(peak + (edge < 17 ? 3.1 : 0.4), rock ? rock.top + 0.35 : -Infinity, 3.2);
}
export function villageFlightFloor(p: Point) {
  const x = Math.round(p.x),
    y = Math.round(p.y);
  if (matureTree(x, y)) return 6.0;
  if (WORLD_MAP[y]?.[x] === '#') return 2.8;
  const branch = BRANCH_SITES.find(
    (s) => p.x >= s.x - 0.45 && p.x <= s.tree!.x && Math.abs(s.y - p.y) < 0.52,
  );
  return branch ? branch.top + 0.3 : 1.2;
}
export function siteNear(p: Point, altitude: number, expedition: boolean) {
  return LANDING_SITES.filter(
    (s) =>
      (s.kind === 'branch' || expedition) &&
      altitude > s.top + 0.18 &&
      Math.hypot(p.x - s.x, p.y - s.y) <= (s.kind === 'branch' ? 0.24 : 0.55),
  ).sort((a, b) => Math.hypot(p.x - a.x, p.y - a.y) - Math.hypot(p.x - b.x, p.y - b.y))[0];
}

/** World-space planted foot center on the same support surface as the visible mesh.
 * Keep a conservative edge margin so claws do not balance on an invisible extension.
 */
export function supportFootTarget(
  site: LandingSite,
  wx: number,
  wy: number,
): [number, number, number] {
  const x = site.x + 0.5;
  const y = site.y + 0.5;
  if (site.kind === 'branch') {
    const end = (site.tree?.x ?? site.x) + 0.5;
    return [
      Math.max(x - 0.36, Math.min(end + 0.06, wx)),
      Math.max(y - 0.19, Math.min(y + 0.19, wy)),
      site.top + 0.055,
    ];
  }
  // A radius of 0.76 lies inside the 0.9-radius octagonal mountain mesh.
  const dx = wx - x;
  const dy = wy - y;
  const weight = Math.min(1, 0.76 / (Math.hypot(dx, dy) || 1));
  return [x + dx * weight, y + dy * weight, site.top + 0.055];
}
