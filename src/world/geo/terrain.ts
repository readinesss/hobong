/** The sample dataset is public terrain, never a player's device position. */
export interface TerrainPatch {
  id: string;
  lat: number;
  lon: number;
  heights: number[];
}
export function heightAt(patch: TerrainPatch, size: number, x: number, y: number): number | null {
  if (
    !Number.isSafeInteger(size) ||
    size < 2 ||
    size > 256 ||
    patch.heights.length !== size * size ||
    !Number.isFinite(x) ||
    !Number.isFinite(y) ||
    x < 0 ||
    y < 0 ||
    x > size - 1 ||
    y > size - 1
  )
    return null;
  const ix = Math.min(size - 2, Math.floor(x));
  const iy = Math.min(size - 2, Math.floor(y));
  const tx = x - ix;
  const ty = y - iy;
  const a = patch.heights[iy * size + ix]!;
  const b = patch.heights[iy * size + ix + 1]!;
  const c = patch.heights[(iy + 1) * size + ix]!;
  const d = patch.heights[(iy + 1) * size + ix + 1]!;
  if (![a, b, c, d].every(Number.isFinite)) return null;
  return (a * (1 - tx) + b * tx) * (1 - ty) + (c * (1 - tx) + d * tx) * ty;
}
