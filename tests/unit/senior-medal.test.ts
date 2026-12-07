import { describe, expect, it } from 'vitest';
import {
  seniorMedalRank,
  seniorMedalSprite,
  withSeniorMedal,
} from '../../src/lib/character/senior-medal.ts';
import { characterRules } from '../../src/lib/character/rules.ts';
import { resolveLook } from '../../src/lib/character/look.ts';
import { poseOf } from '../../src/lib/character/draw.ts';
import { rigProps } from '../../src/lib/game/world-rig-props.ts';
import { createBirdRig, skinBird } from '../../src/lib/game/world-bird-rig.ts';
import { appearanceOf } from '../../src/world/appearance/contract.ts';

describe('senior neck medal', () => {
  it('has nine distinct rank engravings and rejects invalid ranks', () => {
    const sprites = Array.from({ length: 9 }, (_, i) => seniorMedalSprite(i + 1)!);
    expect(new Set(sprites.map((s) => s.frames[0]!.join(','))).size).toBe(9);
    expect(seniorMedalRank('8')).toBe(8);
    expect(seniorMedalRank('invalid')).toBeUndefined();
    expect(seniorMedalSprite(0)).toBeNull();
  });
  it('composes into departure pixels and fitted neck geometry without leaking to appearance export', () => {
    for (const form of characterRules.forms) {
      const base = resolveLook(characterRules, form.id, 6, 'work');
      const decorated = withSeniorMedal(base, 8);
      expect(poseOf(decorated, { plain: true })?.pixels).not.toEqual(
        poseOf(base, { plain: true })?.pixels,
      );
      expect(
        rigProps(decorated, characterRules.palette).find((p) => p.sprite === 'senior-medal-8')
          ?.anchor,
      ).toBe('neck');
      const rig = createBirdRig(decorated, characterRules.palette);
      expect(rig.accessoryCount).toBe(
        createBirdRig(base, characterRules.palette).accessoryCount + 1,
      );
      expect(skinBird(rig, { clip: 'fly', time: 1 }).every(Number.isFinite)).toBe(true);
      expect(appearanceOf(decorated)).toEqual(appearanceOf(base));
    }
  });
});
