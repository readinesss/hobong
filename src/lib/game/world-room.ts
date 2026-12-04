import type { Decoration } from './world-life.ts';
import type { Block } from './world-voxel.ts';

export const ROOM_POINT = { x: 1.5, y: 1.5 };
/** A cutaway room; geometry stays independent from outdoor navigation and records. */
export function roomBlocks(decor: Decoration): Block[] {
  const blocks: Block[] = [];
  const box = (x: number, y: number, z: number, w: number, d: number, h: number, color: string) =>
    blocks.push({ x, y, z, w, d, h, color });
  box(0, 0, -0.15, 4, 4, 0.15, '#b48a68');
  for (let i = 0; i < 12; i += 1) {
    box(i / 3, 0, -0.009, 0.326, 4, 0.01, i % 2 ? '#d8b692' : '#d3ac86');
  }
  // Back and side walls only: open front keeps the little companion visible.
  box(0, 0, 0, 4, 0.12, 2, '#eee1c4');
  box(0, 0, 0, 0.12, 4, 2, '#d6c7ac');
  box(0, 0.12, 0, 4, 0.045, 0.14, '#997459');
  box(0.12, 0, 0, 0.045, 4, 0.14, '#997459');
  box(1.35, 0.13, 1.02, 1.3, 0.04, 0.72, '#9b795a');
  box(1.41, 0.18, 1.08, 1.18, 0.03, 0.60, '#a6cbd4');
  box(1.98, 0.22, 1.08, 0.04, 0.03, 0.60, '#f5e2c6');
  box(1.41, 0.22, 1.36, 1.18, 0.03, 0.04, '#f5e2c6');
  // Nest bed, pillow, rug and table.
  box(0.35, 0.45, 0, 1.1, 1.45, 0.23, '#9d7156');
  box(0.39, 0.49, 0.23, 1.02, 1.37, 0.15, '#e8ddc4');
  box(0.47, 0.57, 0.38, 0.86, 0.41, 0.09, '#fff2d9');
  box(0.4, 1.04, 0.38, 1, 0.78, 0.06, '#91b5a2');
  box(1.36, 1.2, 0.008, 1.75, 1.54, 0.022, '#b6cbb1');
  box(1.49, 1.33, 0.03, 1.49, 1.28, 0.01, '#d2dfc5');
  for (const x of [2.8, 3.48]) for (const y of [0.5, 1.05])
    box(x, y, 0, 0.09, 0.09, 0.56, '#966f4d');
  box(2.72, 0.42, 0.56, 0.94, 0.81, 0.09, '#c69c70');
  box(3.1, 0.65, 0.65, 0.18, 0.18, 0.15, '#f6e0b2');
  if (decor === 'books') {
    box(0.18, 2.32, 0, 0.45, 1.1, 1.14, '#9e7858');
    for (let i = 0; i < 6; i += 1)
      box(0.64, 2.36 + i * 0.16, 0.5, 0.12, 0.13, 0.46, ['#85adba', '#d39682', '#aec493'][i % 3]!);
  } else if (decor === 'flowers') {
    box(3.17, 0.75, 0.65, 0.22, 0.22, 0.20, '#b98562');
    for (let i = 0; i < 3; i += 1) {
      box(3.19 + i * 0.06, 0.83, 0.85, 0.035, 0.035, 0.19, '#71965e');
      box(3.15 + i * 0.06, 0.79, 1.04, 0.12, 0.12, 0.075, '#ebadc6');
    }
  } else if (decor === 'lantern') {
    box(3.03, 0.62, 0.65, 0.31, 0.31, 0.28, '#ffe1a0');
    box(3, 0.59, 0.93, 0.37, 0.37, 0.07, '#a87850');
  }
  return blocks;
}
