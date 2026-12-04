import { describe, expect, it } from 'vitest';
import type { Look } from '../../src/lib/character/look.ts';
import { characterRules } from '../../src/lib/character/rules.ts';
import {
  boneTransforms,
  createBirdRig,
  JOINTS,
  skinBird,
  type Clip,
} from '../../src/lib/game/world-bird-rig.ts';

const forms = characterRules.forms;
function look(form: (typeof forms)[number]): Look {
  return {
    form,
    paint: { body: {}, crest: {}, plume: {}, beak: null, cheek: null, chest: null },
    custom: { pin: null, chest: null },
  } as Look;
}

describe('호봉월드 3D 리깅', () => {
  it('다섯 성장 단계가 별도 체형을 가지며 모든 관절은 유효한 부모에 연결된다', () => {
    let previousHeight = 0;
    for (const form of forms) {
      const rig = createBirdRig(look(form), characterRules.palette);
      expect(rig.bones.length).toBe(20);
      expect(rig.bones[0]?.parent).toBe(-1);
      expect(rig.bones.slice(1).every((b, i) => b.parent >= 0 && b.parent <= i)).toBe(true);
      expect(rig.vertices.every((v) => v.weight >= 0 && v.weight <= 1)).toBe(true);
      expect(rig.vertices.some((v) => v.a !== v.b && v.weight > 0 && v.weight < 1)).toBe(true);
      const bind = skinBird(rig, { clip: 'idle', time: 0, bind: true });
      const matchesBind = rig.vertices.every((v, i) => {
        return v.p.every((p, k) => Math.abs(p - bind[i * 6 + k]!) < 0.000001);
      });
      expect(matchesBind).toBe(true);
      const height = rig.vertices.reduce((max, v) => Math.max(max, v.p[2]), 0);
      expect(height).toBeGreaterThan(previousHeight);
      previousHeight = height;
      for (const clip of ['idle', 'walk', 'takeoff', 'fly', 'land', 'rest'] as Clip[]) {
        const mesh = skinBird(rig, { clip, time: 1.25, blink: true });
        expect(mesh.length).toBe(rig.vertices.length * 6);
        expect(mesh.every(Number.isFinite)).toBe(true);
        const transforms = boneTransforms(rig, { clip, time: 1.25 });
        for (const [i, b] of rig.bones.entries()) {
          if (b.parent < 0) continue;
          const parent = rig.bones[b.parent]!;
          const len = Math.hypot(...b.bind.map((v, k) => v - parent.bind[k]!));
          const pos = transforms[i]!.p;
          const pp = transforms[b.parent]!.p;
          const animated = Math.hypot(...pos.map((v, k) => v - pp[k]!));
          expect(animated).toBeCloseTo(len, 6);
        }
      }
    }
  });

  it('관절 회전이 자식 관절로 전달되고 클립 혼합의 양 끝이 일치한다', () => {
    const rig = createBirdRig(look(forms[3]!), characterRules.palette);
    const at = (name: (typeof JOINTS)[number]) => JOINTS.indexOf(name);
    const a = boneTransforms(rig, { clip: 'idle', time: 0.2 });
    const b = boneTransforms(rig, { clip: 'fly', time: 0.2 });
    expect(a[at('wristL')]?.p).not.toEqual(b[at('wristL')]?.p);
    expect(a[at('footR')]?.p).not.toEqual(b[at('footR')]?.p);
    const mesh = Array.from(skinBird(rig, { clip: 'fly', time: 0.2 }));
    expect(
      Array.from(skinBird(rig, { clip: 'fly', time: 0.2, previous: 'idle', blend: 1 })),
    ).toEqual(mesh);
  });

  it('꾸미기 몸 색이 원본 3D 모델에 반영되고 실제 정점이 변형된다', () => {
    const base = look(forms[1]!);
    const sunny = createBirdRig(base, characterRules.palette);
    const blue = createBirdRig(
      { ...base, paint: { ...base.paint, body: { 4: 11, 3: 10 } } },
      characterRules.palette,
    );
    expect(sunny.vertices[0]?.c).not.toEqual(blue.vertices[0]?.c);
    const idle = Array.from(skinBird(sunny, { clip: 'idle', time: 0.3 }));
    const fly = Array.from(skinBird(sunny, { clip: 'fly', time: 0.3 }));
    expect(idle).not.toEqual(fly);
  });
});
