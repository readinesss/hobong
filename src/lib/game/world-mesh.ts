import type { Block } from './world-voxel.ts';

export type Mesh = Float32Array;
type V = [number, number, number];
const QUADS: { indices: number[]; light: number }[] = [
  { indices: [0, 1, 5, 4], light: 0.78 },
  { indices: [1, 2, 6, 5], light: 0.66 },
  { indices: [2, 3, 7, 6], light: 0.86 },
  { indices: [3, 0, 4, 7], light: 0.92 },
  { indices: [4, 5, 6, 7], light: 1 },
  { indices: [0, 3, 2, 1], light: 0.55 },
];
export function colorOf(hex: string): V {
  const n = Number.parseInt(hex.replace(/^#/, ''), 16);
  if (!Number.isFinite(n)) return [0.8, 0.8, 0.8];
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}
/** Interleaved world position, lit RGB, one vertex per triangle corner. */
export function meshBlocks(blocks: readonly Block[]): Mesh {
  const data = new Float32Array(blocks.length * 36 * 6);
  let offset = 0;
  for (const b of blocks) {
    const { x, y, z, w, d, h } = b;
    const corners: V[] = [
      [x, y, z],
      [x + w, y, z],
      [x + w, y + d, z],
      [x, y + d, z],
      [x, y, z + h],
      [x + w, y, z + h],
      [x + w, y + d, z + h],
      [x, y + d, z + h],
    ];
    const rgb = colorOf(b.color);
    for (const face of QUADS) {
      for (const index of [0, 1, 2, 0, 2, 3]) {
        const v = corners[face.indices[index]!]!;
        data.set(v, offset);
        data.set(
          rgb.map((c) => c * face.light),
          offset + 3,
        );
        offset += 6;
      }
    }
  }
  return data;
}

/** Give the actual companion's composed pixel silhouette depth, preserving its colors. */
export function companionBlocks(
  pose: { w: number; h: number; pixels: Uint8Array },
  palette: readonly string[],
): Block[] {
  let minX = pose.w;
  let maxX = 0;
  let minY = pose.h;
  let maxY = 0;
  for (let y = 0; y < pose.h; y += 1) {
    for (let x = 0; x < pose.w; x += 1) {
      if (pose.pixels[y * pose.w + x] === 255) continue;
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y);
    }
  }
  if (minX > maxX || minY > maxY) return [];
  const unit = 1.05 / Math.max(1, maxY - minY + 1);
  const cx = (minX + maxX + 1) / 2;
  const blocks: Block[] = [];
  const bodyHeight = maxY - minY + 1;
  for (let y = minY; y <= maxY; y += 1) {
    let x = minX;
    while (x <= maxX) {
      const index = pose.pixels[y * pose.w + x]!;
      let end = x + 1;
      while (end <= maxX && pose.pixels[y * pose.w + end] === index) end += 1;
      const color = palette[index];
      if (index !== 255 && color) {
        const middle = (x + end) / 2;
        const normalizedX = Math.abs(middle - cx) / Math.max(1, (maxX - minX + 1) / 2);
        const normalizedY = Math.abs((y - minY + 0.5) / bodyHeight - 0.54) * 2;
        const roundness = Math.sqrt(Math.max(0, 1 - normalizedX ** 2 - normalizedY ** 2));
        const depth = 0.12 + roundness * 0.54;
        blocks.push({
          x: (x - cx) * unit,
          y: -depth * 0.66,
          z: (maxY - y) * unit,
          w: (end - x) * unit,
          d: depth,
          h: unit,
          color,
        });
      }
      x = end;
    }
  }
  return blocks;
}
