import { seniorMedalSprite } from '../character/senior-medal.ts';
import type { Look } from '../character/look.ts';
import { getSprite } from '../character/sprites.ts';
import { skinSprite } from '../character/regions.ts';
import { fittedSpriteName, TRANSPARENT } from '../character/sprite-format.ts';
import type { Block } from './world-voxel.ts';

export interface PropGeometry {
  sprite: string;
  anchor: string;
  blocks: Block[];
}

/** Every equipped static sprite receives a depth-bearing, palette-preserving local mesh.
 * Animated effects and ground shadows are deliberately excluded from wearable geometry.
 */
export function rigProps(look: Look, palette: readonly string[]): PropGeometry[] {
  const result: PropGeometry[] = [];
  const medal = seniorMedalSprite(look.seniorMedal);
  const parts: Look['parts'] = [...(look.parts ?? []), ...(medal ? [{ sprite: medal.name }] : [])];
  for (const part of parts) {
    if (part.animated || part.sprite.startsWith('shadow-') || part.sprite === look.form.shadow)
      continue;
    const original =
      part.sprite === medal?.name ? medal : getSprite(fittedSpriteName(look.form.id, part.sprite));
    if (!original || original.attach === 'ground') continue;
    const sprite = skinSprite(original, look.paint.body);
    const pixels = sprite.frames[0]!;
    const unit = sprite.attach?.startsWith('hand') ? 0.021 : 0.024;
    const depth = sprite.attach?.startsWith('hand') ? 0.095 : 0.045;
    const blocks: Block[] = [];
    for (let y = 0; y < sprite.h; y += 1) {
      let x = 0;
      while (x < sprite.w) {
        const ink = pixels[y * sprite.w + x]!;
        let end = x + 1;
        while (end < sprite.w && pixels[y * sprite.w + end] === ink) end += 1;
        if (ink !== TRANSPARENT) {
          const color = palette[part.remap?.[ink] ?? ink];
          if (color) {
            blocks.push({
              x: (x - sprite.origin[0]) * unit,
              y: -depth / 2,
              z: (sprite.origin[1] - y - 1) * unit,
              w: (end - x) * unit,
              d: depth,
              h: unit,
              color,
            });
          }
        }
        x = end;
      }
    }
    if (blocks.length)
      result.push({ sprite: part.sprite, anchor: sprite.attach ?? 'chest', blocks });
  }
  return result;
}
