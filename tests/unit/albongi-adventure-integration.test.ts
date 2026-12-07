import { describe, expect, it } from 'vitest';
import { poseOf } from '../../src/lib/character/draw.ts';
import { resolveLook } from '../../src/lib/character/look.ts';
import { characterRules as C } from '../../src/lib/character/rules.ts';
import { voxelInput } from '../../src/lib/character/voxel/from-look.ts';
import { generate } from '../../src/lib/character/voxel/generate.ts';
import { createBirdRig, skinBird, type Clip } from '../../src/lib/game/world-bird-rig.ts';
import { rigProps } from '../../src/lib/game/world-rig-props.ts';
import { DEFAULT_LOOK } from '../../src/lib/store/defaults.ts';
import { withAdventureEquipment } from '../../src/world/appearance/adventure-look.ts';
import { discover, emptyInventory, equip } from '../../src/world/core/inventory.ts';

describe('birth cap and adventure equipment across all growth stages', () => {
  it.each(C.forms.map((f) => f.id))('%s: both slots, cap priority, poses and undo', (form) => {
    let bag = discover(emptyInventory(), 'nest-ribbon', 'home');
    bag = discover(bag, 'lake-heart', 'lake', [4, 2, 6]);
    bag = equip(equip(bag, 'pin', 'nest-ribbon'), 'chest', 'lake-heart');
    const base = resolveLook(C, form, 1, 'work', {
      ...DEFAULT_LOOK,
      deco: { pin: 'leaf', chest: null, cheek: false },
    });
    const original = poseOf(base, { plain: true })!.pixels;
    const dressed = withAdventureEquipment(base, bag, C);
    const names = dressed.parts.map((part) => part.sprite);
    expect(names.includes('egg-shell-cap')).toBe(form === 'egg');
    expect(names).toContain('deco-pin-ribbon');
    expect(names).toContain('deco-badge-heart');
    expect(names).not.toContain('deco-pin-leaf');
    expect(poseOf(dressed, { plain: true })!.pixels).not.toEqual(original);
    const input = voxelInput(dressed)!;
    expect(input.items.some((item) => item.name === 'deco-pin-ribbon')).toBe(true);
    expect(generate(input).surface).toBeGreaterThan(500);
    expect(rigProps(dressed, C.palette).map((part) => part.sprite)).toContain('deco-badge-heart');
    const rig = createBirdRig(dressed, C.palette);
    for (const clip of ['idle', 'walk', 'takeoff', 'fly', 'land', 'rest'] as Clip[]) {
      const mesh = skinBird(rig, { clip, time: 1.25, blinkWeight: 0.7 });
      expect(mesh.every(Number.isFinite)).toBe(true);
    }
    const vacation = withAdventureEquipment(resolveLook(C, form, 1, 'vacation'), bag, C);
    const holiday = vacation.parts.map((part) => part.sprite);
    expect(holiday).toContain('item-strawhat');
    expect(holiday).not.toContain('egg-shell-cap');
    expect(holiday).not.toContain('deco-pin-ribbon');
    expect(holiday).not.toContain('deco-badge-heart');
    const removed = equip(equip(bag, 'pin', null), 'chest', null);
    const restored = withAdventureEquipment(base, removed, C);
    expect(restored).toBe(base);
    expect(poseOf(restored, { plain: true })!.pixels).toEqual(original);
  });
});
