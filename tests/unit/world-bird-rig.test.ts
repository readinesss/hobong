import { describe, expect, it } from 'vitest';
import { resolveLook, type Look } from '../../src/lib/character/look.ts';
import { characterRules } from '../../src/lib/character/rules.ts';
import { idleAttention } from '../../src/world/render/motion.ts';
import { rigProps } from '../../src/lib/game/world-rig-props.ts';
import {
  blinkWeight,
  boneTransforms,
  createBirdRig,
  eyeOpenness,
  flightRhythm,
  JOINTS,
  skinBird,
  skinBirdVertices,
  tailMotion,
  wingStroke,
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
      expect(rig.bones.length).toBe(JOINTS.length);
      expect(JOINTS.length).toBe(31);
      expect(rig.bones[0]?.parent).toBe(-1);
      expect(rig.bones.slice(1).every((b, i) => b.parent >= 0 && b.parent <= i)).toBe(true);
      expect(rig.vertices.every((v) => v.weight >= 0 && v.weight <= 1)).toBe(true);
      expect(rig.vertices.some((v) => v.a !== v.b && v.weight > 0 && v.weight < 1)).toBe(true);
      skinBird(rig, { clip: 'idle', time: 0, bind: true });
      const bind = rig.skinned;
      const matchesBind = rig.vertices.every((v, i) => {
        return v.p.every((p, k) => Math.abs(p - bind[i * 6 + k]!) < 0.000001);
      });
      expect(matchesBind).toBe(true);
      const height = rig.vertices.reduce((max, v) => Math.max(max, v.p[2]), 0);
      expect(height).toBeGreaterThan(previousHeight);
      previousHeight = height;
      for (const clip of ['idle', 'walk', 'takeoff', 'fly', 'land', 'rest'] as Clip[]) {
        const mesh = skinBird(rig, { clip, time: 1.25, blink: true });
        expect(mesh.length).toBe(rig.indices.length * 6);
        expect(rig.indices.every((n) => n < rig.vertices.length)).toBe(true);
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

  it('keeps indexed and expanded poses vertex-identical for every form and clip', () => {
    for (const form of forms) {
      const rig = createBirdRig(look(form), characterRules.palette);
      const indices = rig.indices16!;
      expect(indices).toBeInstanceOf(Uint16Array);
      expect(Array.from(indices)).toEqual(Array.from(rig.indices));
      for (const clip of ['idle', 'walk', 'takeoff', 'fly', 'land', 'rest'] as Clip[]) {
        const pose = { clip, time: 1.25, blinkWeight: 0.4, bank: 0.2 };
        const expanded = skinBird(rig, pose).slice();
        const compact = skinBirdVertices(rig, pose);
        const reconstructed = new Float32Array(expanded.length);
        for (let i = 0; i < indices.length; i += 1) {
          const start = indices[i]! * 6;
          reconstructed.set(compact.subarray(start, start + 6), i * 6);
        }
        expect(reconstructed).toEqual(expanded);
        expect(compact.byteLength).toBeLessThan(expanded.byteLength);
      }
      rig.indices16 = null;
      expect(skinBirdVertices(rig, { clip: 'idle', time: 0 }).length).toBe(rig.indices.length * 6);
    }
  });

  it('gives moods distinct eyes and combines affection, blink and sleep continuously', () => {
    expect(eyeOpenness({ mood: 'off' })).toBe(1);
    expect(eyeOpenness({ mood: 'vacation' })).toBe(0.72);
    expect(eyeOpenness({ mood: 'celebrate' })).toBe(0.36);
    expect(eyeOpenness({ mood: 'tired' })).toBe(0.55);
    expect(eyeOpenness({ mood: 'sleep', delight: 1 })).toBe(0.12);
    expect(eyeOpenness({ mood: 'off', delight: 1 })).toBeCloseTo(0.36);
    expect(eyeOpenness({ mood: 'off', blinkWeight: 1 })).toBeCloseTo(0.12);
    expect(eyeOpenness({ mood: 'sleep', bind: true })).toBe(1);
    expect(eyeOpenness({ blinkWeight: NaN })).toBe(1);
  });

  it('limits autonomous gaze to idle head motion without changing the feet or body', () => {
    expect(idleAttention(0, 0, 1, 1)).toBeLessThan(0);
    expect(idleAttention(0, 0, -1, 1)).toBeGreaterThan(0);
    expect(idleAttention(0, 0, 4, 0)).toBe(0);
    expect(idleAttention(3, 0, 4, 0)).toBeGreaterThan(0);
    expect(idleAttention(NaN, 0, 1, 1)).toBe(0);
    for (const form of forms) {
      const rig = createBirdRig(look(form), characterRules.palette);
      const pose = { clip: 'idle' as const, time: 0.7 };
      const plain = boneTransforms(rig, pose);
      const gaze = boneTransforms(rig, { ...pose, gazeYaw: 0.32 });
      expect(gaze[JOINTS.indexOf('head')]!.r).not.toEqual(plain[JOINTS.indexOf('head')]!.r);
      for (const joint of ['root', 'body', 'footL', 'footR'] as const) {
        expect(gaze[JOINTS.indexOf(joint)]).toEqual(plain[JOINTS.indexOf(joint)]);
      }
      const fly = { ...pose, clip: 'fly' as const };
      expect(boneTransforms(rig, { ...fly, gazeYaw: 0.32 })).toEqual(boneTransforms(rig, fly));
      const sleep = { ...pose, mood: 'sleep' };
      expect(boneTransforms(rig, { ...sleep, gazeYaw: 0.32 })).toEqual(boneTransforms(rig, sleep));
    }
  });

  it('distinguishes growth silhouettes and gives the phoenix a layered tail fan', () => {
    const rigs = forms.map((form) => createBirdRig(look(form), characterRules.palette));
    const bellyRatio = (rig: (typeof rigs)[number]) => {
      const bodyZ = rig.bones[JOINTS.indexOf('body')]!.bind[2];
      const torso = rig.vertices.slice(0, 462);
      return Math.max(...torso.map((v) => Math.abs(v.p[0]))) / bodyZ;
    };
    expect(bellyRatio(rigs[1]!)).toBeGreaterThan(bellyRatio(rigs[2]!));
    expect(bellyRatio(rigs[0]!)).toBeGreaterThan(bellyRatio(rigs[4]!));
    const phoenix = rigs[4]!;
    const reach = (joint: 'tail0' | 'tail2' | 'tail4') =>
      Math.min(...phoenix.vertices.filter((v) => v.a === JOINTS.indexOf(joint)).map((v) => v.p[1]));
    expect(reach('tail2')).toBeLessThan(-1.05);
    expect(reach('tail2')).toBeLessThan(reach('tail0'));
    expect(reach('tail0')).toBeCloseTo(reach('tail4'));
    const outer = phoenix.bones[JOINTS.indexOf('tail4')]!.bind;
    expect(outer[0]).toBeGreaterThan(rigs[3]!.bones[JOINTS.indexOf('tail4')]!.bind[0]);
    for (const rig of rigs) {
      const neutral = boneTransforms(rig, { clip: 'fly', time: 1.2 });
      const banked = boneTransforms(rig, { clip: 'fly', time: 1.2, bank: 0.4 });
      expect(banked[JOINTS.indexOf('head')]!.r).not.toEqual(neutral[JOINTS.indexOf('head')]!.r);
      expect(skinBird(rig, { clip: 'fly', time: 1.2, bank: 0.4 }).every(Number.isFinite)).toBe(
        true,
      );
    }
    expect(idleAttention(0, 0, 0, -1)).toBeCloseTo(0);
    expect(idleAttention(3, 0, 4, 0)).toBeGreaterThan(0);
    expect(idleAttention(11, 0, 4, 0)).toBeLessThan(0);
  });

  it('growth stages change gesture cadence without changing control phase or joint lengths', () => {
    const rigs = forms.map((form) => createBirdRig(look(form), characterRules.palette));
    for (let i = 1; i < rigs.length; i += 1) {
      expect(rigs[i]!.motion.flightRate).toBeLessThan(rigs[i - 1]!.motion.flightRate);
      expect(rigs[i]!.motion.walkBounce).toBeLessThan(rigs[i - 1]!.motion.walkBounce);
      expect(rigs[i]!.motion.idleSway).toBeLessThan(rigs[i - 1]!.motion.idleSway);
    }
    const rootHeights = rigs.map((rig) => {
      const walk = boneTransforms(rig, { clip: 'walk', time: 2, stridePhase: Math.PI / 2 });
      const stopped = boneTransforms(rig, { clip: 'walk', time: 2, stridePhase: Math.PI });
      expect(stopped[0]!.p[2]).toBeCloseTo(0, 8);
      return walk[0]!.p[2];
    });
    expect(rootHeights[0]).toBeGreaterThan(rootHeights[4]!);
    const pose = { time: 1.27, bank: 0.35, delight: 0.5, mood: 'celebrate' };
    for (const rig of rigs) {
      for (const [previous, clip] of [
        ['idle', 'walk'],
        ['walk', 'takeoff'],
        ['takeoff', 'fly'],
        ['fly', 'land'],
        ['land', 'idle'],
      ] as const) {
        const from = boneTransforms(rig, { ...pose, clip: previous });
        const to = boneTransforms(rig, { ...pose, clip });
        expect(boneTransforms(rig, { ...pose, previous, clip, blend: 0 })).toEqual(from);
        const end = boneTransforms(rig, { ...pose, previous, clip, blend: 1 });
        for (const [i, joint] of end.entries()) {
          joint.p.forEach((v, j) => expect(v).toBeCloseTo(to[i]!.p[j]!, 8));
          joint.r.forEach((v, j) => expect(v).toBeCloseTo(to[i]!.r[j]!, 8));
        }
      }
    }
  });

  it('hatchling cap follows the head and both feet use ground IK', () => {
    const base = resolveLook(characterRules, 'egg', 1, 'work');
    const rig = createBirdRig(base, characterRules.palette);
    const noCap = createBirdRig(
      { ...base, parts: base.parts.filter((part) => part.sprite !== 'egg-shell-cap') },
      characterRules.palette,
    );
    expect((rig.indices.length - noCap.indices.length) / 3).toBe(256);
    const head = JOINTS.indexOf('head');
    const cap = rig.vertices.filter((v) => v.a === head && v.p[2] > rig.bones[head]!.bind[2] + 0.2);
    expect(cap.length).toBeGreaterThan(16);
    const left = rig.bones[JOINTS.indexOf('footL')]!.bind;
    const right = rig.bones[JOINTS.indexOf('footR')]!.bind;
    for (const joint of ['footL', 'footR'] as const) {
      expect(rig.vertices.some((v) => v.a === JOINTS.indexOf(joint))).toBe(true);
    }
    const feet: [typeof left, typeof right] = [
      [left[0], left[1], 0.065],
      [right[0], right[1], 0.065],
    ];
    const transforms = boneTransforms(rig, { clip: 'idle', time: 0, feet });
    for (const joint of ['footL', 'footR'] as const) {
      expect(transforms[JOINTS.indexOf(joint)]!.p[2]).toBeCloseTo(0.065, 5);
    }
    for (const clip of ['idle', 'walk', 'takeoff', 'fly', 'land', 'rest'] as Clip[]) {
      expect(skinBird(rig, { clip, time: 1.2, blinkWeight: 1 }).every(Number.isFinite)).toBe(true);
    }
  });

  it('날갯짓과 활공이 부드럽게 이어지며 기존 비행 관절을 유지한다', () => {
    expect(flightRhythm(0).power).toBe(1);
    expect(flightRhythm(3).glide).toBe(1);
    expect(flightRhythm(3).power).toBeCloseTo(0.12);
    expect(flightRhythm(3, 0)).toEqual({ glide: 0, power: 1 });
    expect(flightRhythm(3, 0.5).glide).toBeCloseTo(0.5);
    expect(flightRhythm(3, -1)).toEqual(flightRhythm(3, 0));
    expect(flightRhythm(3, 2)).toEqual(flightRhythm(3, 1));
    expect(flightRhythm(3, NaN)).toEqual(flightRhythm(3));
    expect(flightRhythm(4.8)).toEqual(flightRhythm(0));
    expect(flightRhythm(NaN)).toEqual(flightRhythm(0));
    for (let i = 0; i < 480; i += 1) {
      const a = flightRhythm(i / 100);
      const b = flightRhythm((i + 1) / 100);
      expect(Math.abs(a.glide - b.glide)).toBeLessThan(0.03);
    }
    const rig = createBirdRig(look(forms[3]!), characterRules.palette);
    for (const time of [0, 0.6, 2.1, 3, 4.6]) {
      expect(skinBird(rig, { clip: 'fly', time }).every(Number.isFinite)).toBe(true);
    }
  });

  it('uses a stronger forward lean for cruise than for hovering', () => {
    const rig = createBirdRig(look(forms[4]!), characterRules.palette);
    const body = JOINTS.indexOf('body');
    const pose = { clip: 'fly' as const, time: 3 / rig.motion.flightRate };
    const hover = boneTransforms(rig, { ...pose, forwardFlight: 0 });
    const cruise = boneTransforms(rig, { ...pose, forwardFlight: 1 });
    expect(cruise[body]!.r[5]).toBeGreaterThan(0.65);
    expect(hover[body]!.r[5]).toBeLessThan(0.25);
    expect(skinBird(rig, { ...pose, forwardFlight: 1 }).every(Number.isFinite)).toBe(true);
  });

  it('keeps mature cruise gaze level and flight wing power independent of petting', () => {
    for (const form of forms.slice(3)) {
      const rig = createBirdRig(look(form), characterRules.palette);
      for (const time of [0, 0.6, 2.2, 3, 4.6]) {
        const pose = {
          clip: 'fly' as const,
          time: time / rig.motion.flightRate,
          forwardFlight: 1,
        };
        const plain = boneTransforms(rig, pose);
        const pleased = boneTransforms(rig, { ...pose, delight: 1 });
        expect(Math.abs(plain[JOINTS.indexOf('head')]!.r[7])).toBeLessThan(0.05);
        for (const joint of ['shoulderL', 'shoulderR', 'wristL', 'wristR'] as const) {
          expect(pleased[JOINTS.indexOf(joint)]).toEqual(plain[JOINTS.indexOf(joint)]);
        }
      }
    }
  });

  it('leans mature birds forward during flight while keeping their gaze level', () => {
    const body = JOINTS.indexOf('body');
    const head = JOINTS.indexOf('head');
    for (const form of forms.slice(3)) {
      const rig = createBirdRig(look(form), characterRules.palette);
      const flap = boneTransforms(rig, { clip: 'fly', time: 0.6 / rig.motion.flightRate });
      const glide = boneTransforms(rig, { clip: 'fly', time: 3 / rig.motion.flightRate });
      expect(flap[body]!.r[5]).toBeGreaterThan(0.3);
      expect(glide[body]!.r[5]).toBeGreaterThan(flap[body]!.r[5]);
      expect(glide[head]!.r[5]).toBeLessThan(glide[body]!.r[5]);
      expect(boneTransforms(rig, { clip: 'idle', time: 0 })[body]!.r[5]).toBeCloseTo(0);
    }
    const chick = createBirdRig(look(forms[1]!), characterRules.palette);
    const flap = boneTransforms(chick, { clip: 'fly', time: 0.6 / chick.motion.flightRate });
    expect(flap[body]!.r[5]).toBeLessThan(0.3);
  });

  it('blends phoenix feather roots and tips without extra joints or rigid shafts', () => {
    const rig = createBirdRig(look(forms[4]!), characterRules.palette);
    const tail = JOINTS.indexOf('tail');
    const plume = JOINTS.indexOf('tail2');
    const verts = rig.vertices.filter((v) => v.a === plume);
    expect(verts).toHaveLength(14);
    expect(verts[0]!.b).toBe(tail);
    expect(verts[0]!.weight).toBe(1);
    expect(verts[13]!.weight).toBe(0);
    expect(verts[1]!.weight).toBeGreaterThan(verts[5]!.weight);
    expect(verts[5]!.weight).toBeGreaterThan(verts[9]!.weight);
    const pose = { clip: 'fly' as const, time: 1.2, bank: 0.3 };
    skinBird(rig, pose);
    const flex = Array.from(rig.skinned);
    for (const v of verts) v.weight = 0;
    skinBird(rig, pose);
    const root = rig.vertices.indexOf(verts[0]!) * 6;
    const tip = rig.vertices.indexOf(verts[13]!) * 6;
    expect(flex.slice(root, root + 3)).not.toEqual(Array.from(rig.skinned.slice(root, root + 3)));
    expect(flex.slice(tip, tip + 3)).toEqual(Array.from(rig.skinned.slice(tip, tip + 3)));
    expect(rig.bones).toHaveLength(31);
  });

  it('damps tail flutter in glide and fans feathers during landing', () => {
    const flap = tailMotion(0, 'fly', 1);
    const glide = tailMotion(0, 'fly', 0.12);
    const land = tailMotion(0, 'land', 1);
    expect(flap.pitch).toBeCloseTo(0.15 + Math.sin(-0.65) * 0.12);
    expect(glide.flutter).toBeLessThan(flap.flutter);
    expect(glide.fan).toBeGreaterThan(flap.fan);
    expect(land.fan).toBeGreaterThan(glide.fan);
    expect(tailMotion(NaN, 'fly', NaN)).toEqual(flap);
    const rig = createBirdRig(look(forms[3]!), characterRules.palette);
    const pose = { clip: 'land' as const, previous: 'fly' as const, time: 3 };
    for (const blend of [0, 0.25, 0.5, 0.75, 1]) {
      expect(skinBird(rig, { ...pose, blend }).every(Number.isFinite)).toBe(true);
    }
  });

  it('눈이 머리의 로컬 축을 따라 닫히고 열리며 몸통은 변하지 않는다', () => {
    expect(blinkWeight(0)).toBe(0);
    expect(blinkWeight(4.53)).toBeCloseTo(1);
    expect(blinkWeight(4.7)).toBe(0);
    expect(blinkWeight(NaN)).toBe(0);
    for (let i = 0; i < 470; i += 1) {
      expect(Math.abs(blinkWeight(i / 100) - blinkWeight((i + 1) / 100))).toBeLessThan(0.16);
    }
    const rig = createBirdRig(look(forms[3]!), characterRules.palette);
    const pose = { clip: 'fly' as const, time: 1.2, bank: 0.4 };
    const eye = JOINTS.indexOf('eyeL');
    const transform = boneTransforms(rig, pose)[eye]!;
    skinBird(rig, pose);
    const before = Array.from(rig.skinned);
    skinBird(rig, { ...pose, blinkWeight: 1 });
    const after = rig.skinned;
    const localUp = [transform.r[2], transform.r[5], transform.r[8]];
    const project = (vertices: ArrayLike<number>, at: number) =>
      localUp.reduce((sum, v, k) => sum + v! * (vertices[at + k]! - transform.p[k]!), 0);
    for (const [i, vertex] of rig.vertices.entries()) {
      const at = i * 6;
      if (vertex.a === eye) {
        expect(project(after, at)).toBeCloseTo(project(before, at) * 0.12, 6);
      } else if (vertex.a !== JOINTS.indexOf('eyeR')) {
        expect(Array.from(after.slice(at, at + 3))).toEqual(before.slice(at, at + 3));
      }
    }
    expect(after.every(Number.isFinite)).toBe(true);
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

  it('비행 전환 양 끝에서 기울기와 감정 자세가 끊기지 않는다', () => {
    const rig = createBirdRig(look(forms[3]!), characterRules.palette);
    const pose = { time: 1.3, bank: 0.4, delight: 0.6, mood: 'celebrate' };
    const flying = boneTransforms(rig, { ...pose, clip: 'fly' });
    const landing = boneTransforms(rig, { ...pose, clip: 'land' });
    const transition = { ...pose, clip: 'land' as const, previous: 'fly' as const };
    for (const [blend, expected] of [
      [0, flying],
      [1, landing],
    ] as const) {
      const actual = boneTransforms(rig, { ...transition, blend });
      for (const [i, bone] of actual.entries()) {
        bone.r.forEach((value, j) => expect(value).toBeCloseTo(expected[i]!.r[j]!, 9));
        bone.p.forEach((value, j) => expect(value).toBeCloseTo(expected[i]!.p[j]!, 9));
      }
    }
    expect(skinBird(rig, { ...transition, blend: 0.5 }).every(Number.isFinite)).toBe(true);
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

describe('접지·깃털·메시 토폴로지', () => {
  it('공유 정점으로 연결된 삼각형을 만들고 날개깃은 독립적으로 변형된다', () => {
    const rig = createBirdRig(look(forms[4]!), characterRules.palette);
    expect(rig.indices.length).toBeGreaterThan(rig.vertices.length * 3);
    for (let i = 0; i < rig.indices.length; i += 3) {
      const a = rig.indices[i]!;
      const b = rig.indices[i + 1]!;
      const c = rig.indices[i + 2]!;
      if (a === b || b === c || a === c) throw new Error('degenerate index');
    }
    const edges = new Map<string, number>();
    for (let i = 0; i < rig.torsoIndexCount; i += 3) {
      const tri = [rig.indices[i]!, rig.indices[i + 1]!, rig.indices[i + 2]!];
      for (let k = 0; k < 3; k += 1) {
        const a = tri[k]!;
        const b = tri[(k + 1) % 3]!;
        const key = Math.min(a, b) + ':' + Math.max(a, b);
        edges.set(key, (edges.get(key) ?? 0) + 1);
      }
    }
    expect([...edges.values()].every((count) => count === 2)).toBe(true);
    const a = boneTransforms(rig, { clip: 'fly', time: 0.1 });
    const b = boneTransforms(rig, { clip: 'fly', time: 0.3 });
    expect(a[JOINTS.indexOf('featherL2')]?.r).not.toEqual(b[JOINTS.indexOf('featherL2')]?.r);
  });

  it('adds bounded, articulated contour feather geometry for every form', () => {
    let previous = 0;
    for (const form of forms) {
      const rig = createBirdRig(look(form), characterRules.palette);
      expect(rig.plumageTriangleCount).toBeGreaterThanOrEqual(previous);
      expect(rig.plumageTriangleCount).toBeGreaterThan(0);
      expect(rig.plumageTriangleCount).toBeLessThanOrEqual(1200);
      expect(rig.plumageTriangleCount % 24).toBe(0);
      expect(rig.bones.length).toBe(31);
      previous = rig.plumageTriangleCount;
      for (const clip of ['idle', 'walk', 'fly', 'land'] as const) {
        expect(skinBird(rig, { clip, time: 0.7 }).every(Number.isFinite)).toBe(true);
      }
    }
  });

  it('깃털 끝은 뿌리보다 가늘고 맞춤 색 및 정점 조명은 유한하다', () => {
    const rig = createBirdRig(look(forms[4]!), characterRules.palette);
    for (const side of ['L', 'R'] as const) {
      const sign = side === 'L' ? -1 : 1;
      const joint = JOINTS.indexOf(('feather' + side + '0') as (typeof JOINTS)[number]);
      const vertices = rig.vertices.filter((v) => v.a === joint);
      const xs = vertices.map((v) => v.p[0] * sign);
      const center = (Math.min(...xs) + Math.max(...xs)) / 2;
      const thickness = (tip: boolean) => {
        const zs = vertices
          .filter((v) => (v.p[0] * sign - center) * (tip ? 1 : -1) > 0.08)
          .map((v) => v.p[2]);
        return Math.max(...zs) - Math.min(...zs);
      };
      expect(thickness(true)).toBeLessThan(thickness(false));
      expect(thickness(true)).toBeGreaterThan(0);
    }
    expect(new Set(rig.vertices.slice(0, 462).map((v) => v.c.join(','))).size).toBeGreaterThan(4);
    for (const clip of ['idle', 'takeoff', 'fly', 'land', 'rest'] as Clip[]) {
      const mesh = skinBird(rig, { clip, time: 1.3 });
      expect(mesh.every(Number.isFinite)).toBe(true);
      expect(mesh.every((v, i) => i % 6 < 3 || (v >= 0 && v <= 1))).toBe(true);
    }
  });

  it('blends the landing foot target without abruptly switching to full IK', () => {
    const rig = createBirdRig(look(forms[3]!), characterRules.palette);
    const l = JOINTS.indexOf('footL');
    const r = JOINTS.indexOf('footR');
    const left = rig.bones[l]!.bind;
    const right = rig.bones[r]!.bind;
    const feet: [typeof left, typeof right] = [
      [left[0], 0.025, 0.065],
      [right[0], 0.025, 0.065],
    ];
    const pose = { clip: 'land' as const, time: 0, feet };
    const free = boneTransforms(rig, { ...pose, footContact: 0 });
    const half = boneTransforms(rig, { ...pose, footContact: 0.5 });
    const full = boneTransforms(rig, { ...pose, footContact: 1 });
    for (const i of [l, r]) {
      expect(full[i]!.p[2]).toBeCloseTo(0.065, 5);
      expect(half[i]!.p[2]).toBeCloseTo((free[i]!.p[2] + 0.065) / 2, 3);
    }
    skinBird(rig, { ...pose, footContact: 1 });
    expect(rig.footHeights[0]).toBeCloseTo(0.065, 5);
    expect(rig.footHeights[1]).toBeCloseTo(0.065, 5);
  });

  it('eases foot orientation while keeping the skinned sole rigid and flat at contact', () => {
    const identity = [1, 0, 0, 0, 1, 0, 0, 0, 1];
    for (const form of forms) {
      const rig = createBirdRig(look(form), characterRules.palette);
      const l = JOINTS.indexOf('footL');
      const r = JOINTS.indexOf('footR');
      const left = rig.bones[l]!.bind;
      const right = rig.bones[r]!.bind;
      const feet: [typeof left, typeof right] = [
        [left[0], left[1], 0.065],
        [right[0], right[1], 0.065],
      ];
      const pose = { clip: 'land' as const, previous: 'fly' as const, blend: 0.5, time: 0, feet };
      const free = boneTransforms(rig, { ...pose, footContact: 0 });
      const first = boneTransforms(rig, { ...pose, footContact: 0.0001 });
      const half = boneTransforms(rig, { ...pose, footContact: 0.5 });
      const full = boneTransforms(rig, { ...pose, footContact: 1 });
      const distance = (a: readonly number[], b: readonly number[]) =>
        Math.hypot(...a.map((v, i) => v - b[i]!));
      for (const j of [l, r]) {
        expect(distance(first[j]!.r, free[j]!.r)).toBeLessThan(0.001);
        expect(distance(half[j]!.r, identity)).toBeLessThan(distance(free[j]!.r, identity));
        expect(full[j]!.r).toEqual(identity);
        for (const offset of [0, 3, 6])
          expect(Math.hypot(...half[j]!.r.slice(offset, offset + 3))).toBeCloseTo(1, 6);
      }
      skinBird(rig, { ...pose, footContact: 1 });
      for (const j of [l, r]) {
        const sole = rig.vertices.flatMap((v, i) =>
          v.a === j && v.b === j ? [rig.skinned[i * 6 + 2]!] : [],
        );
        expect(sole.length).toBeGreaterThan(0);
        expect(Math.min(...sole) - rig.footHeights[j === l ? 0 : 1]).toBeCloseTo(-0.054, 3);
      }
    }
  });

  it('도달 가능한 지면 목표에 양 발을 고정한다', () => {
    const rig = createBirdRig(look(forms[3]!), characterRules.palette);
    const l = rig.bones[JOINTS.indexOf('footL')]!.bind;
    const r = rig.bones[JOINTS.indexOf('footR')]!.bind;
    const feet: [typeof l, typeof r] = [
      [l[0], l[1], 0.065],
      [r[0], r[1], 0.065],
    ];
    const transforms = boneTransforms(rig, { clip: 'idle', time: 0, feet });
    expect(transforms[JOINTS.indexOf('footL')]!.p[2]).toBeCloseTo(0.065, 5);
    expect(transforms[JOINTS.indexOf('footR')]!.p[2]).toBeCloseTo(0.065, 5);
  });
});

describe('3D 소품 카탈로그', () => {
  it('rotates held props rigidly around the wrist only in flight and blends at landing', () => {
    const base = look(forms[4]!);
    const rig = createBirdRig(
      { ...base, parts: [{ sprite: 'item-folder' }] },
      characterRules.palette,
    );
    expect(rig.heldHands).toEqual([JOINTS.indexOf('wristL')]);
    const held = rig.vertices.flatMap((v, i) => (v.held ? [i] : []));
    expect(held.length).toBeGreaterThan(10);
    const rigid = createBirdRig(
      { ...base, parts: [{ sprite: 'item-folder' }] },
      characterRules.palette,
    );
    rigid.heldHands = [];
    const snapshot = (target: typeof rig, pose: Parameters<typeof skinBird>[1]) => {
      skinBird(target, pose);
      return Array.from(target.skinned);
    };
    const pose = { clip: 'fly' as const, time: 3 / rig.motion.flightRate, forwardFlight: 1 };
    const active = snapshot(rig, pose);
    const plain = snapshot(rigid, pose);
    expect(held.some((i) => active[i * 6 + 2] !== plain[i * 6 + 2])).toBe(true);
    const point = (mesh: number[], i: number) => mesh.slice(i * 6, i * 6 + 3);
    const distance = (a: number[], b: number[]) => Math.hypot(...a.map((v, k) => v - b[k]!));
    const wrist = boneTransforms(rig, pose)[rig.heldHands[0]!]!.p;
    for (const i of held) {
      expect(distance(point(active, i), wrist)).toBeCloseTo(distance(point(plain, i), wrist), 5);
      expect(distance(point(active, i), point(active, held[0]!))).toBeCloseTo(
        distance(point(plain, i), point(plain, held[0]!)),
        5,
      );
    }
    expect(
      rig.vertices.every(
        (v, i) => v.held || point(active, i).every((n, k) => n === plain[i * 6 + k]),
      ),
    ).toBe(true);
    const idle = { ...pose, clip: 'idle' as const };
    expect(snapshot(rig, idle)).toEqual(snapshot(rigid, idle));
    expect(snapshot(rig, { ...pose, bind: true })).toEqual(
      snapshot(rigid, { ...pose, bind: true }),
    );
    const land = { ...pose, clip: 'land' as const, previous: 'fly' as const };
    expect(snapshot(rig, { ...land, blend: 0 })).toEqual(active);
    expect(snapshot(rig, { ...land, blend: 1 })).toEqual(snapshot(rigid, { ...land, blend: 1 }));
  });

  it('never turns the shared ground shadow into a chest accessory', () => {
    for (const form of forms) {
      const base = resolveLook(characterRules, form.id, 1, 'work');
      const shadow = form.shadow ?? characterRules.shadow;
      expect(base.parts.some((part) => part.sprite === shadow)).toBe(true);
      const props = rigProps(base, characterRules.palette);
      expect(props.some((part) => part.anchor === 'ground')).toBe(false);
      expect(props.some((part) => part.sprite === shadow)).toBe(false);
    }
  });

  it('fits neckwear and badges to each torso without covering feet or changing topology', () => {
    for (const form of forms) {
      const base = look(form);
      const plain = createBirdRig(base, characterRules.palette);
      for (const sprite of ['item-lanyard', 'item-tie', 'deco-badge-heart']) {
        const dressed = createBirdRig({ ...base, parts: [{ sprite }] }, characterRules.palette);
        const gear = dressed.vertices.slice(plain.vertices.length);
        expect(gear.length).toBeGreaterThan(0);
        expect(gear.every((v) => v.a === JOINTS.indexOf('body'))).toBe(true);
        const xs = gear.map((v) => v.p[0]);
        const zs = gear.map((v) => v.p[2]);
        const ys = gear.map((v) => v.p[1]);
        const bodyZ = plain.bones[JOINTS.indexOf('body')]!.bind[2];
        expect(Math.max(...xs) - Math.min(...xs)).toBeLessThanOrEqual(0.26);
        expect(Math.min(...zs)).toBeGreaterThan(bodyZ * 0.65);
        expect(Math.max(...zs)).toBeLessThan(bodyZ * 1.4);
        expect(Math.max(...ys) - Math.min(...ys)).toBeGreaterThan(0.01);
        expect(gear.every((v) => v.n.every(Number.isFinite))).toBe(true);
        expect(dressed.torsoIndexCount).toBe(plain.torsoIndexCount);
        for (const clip of ['idle', 'walk', 'fly', 'land'] as Clip[]) {
          expect(skinBird(dressed, { clip, time: 0.7 }).every(Number.isFinite)).toBe(true);
        }
      }
    }
  });

  it('안경 프레임은 작은 구체를 반복하지 않고 연결된 곡면으로 유지한다', () => {
    const base = look(forms[3]!);
    const plain = createBirdRig(base, characterRules.palette);
    for (const sprite of ['item-glasses', 'item-sunglasses']) {
      const rig = createBirdRig({ ...base, parts: [{ sprite }] }, characterRules.palette);
      expect(rig.accessoryCount).toBe(1);
      const addedTriangles = (rig.indices.length - plain.indices.length) / 3;
      expect(addedTriangles).toBeGreaterThan(576);
      expect(addedTriangles).toBeLessThan(1500);
      expect(rig.vertices.length - plain.vertices.length).toBeLessThan(800);
      expect(skinBird(rig, { clip: 'fly', time: 3 }).every(Number.isFinite)).toBe(true);
    }
  });
  it('기존 모든 정적 착용 아이템과 직렬 소품·장식·기분 소품의 입체 형상이 존재한다', () => {
    const sprites = new Set([
      ...characterRules.items.map((item) => item.sprite),
      ...characterRules.custom.props.map((item) => item.sprite),
      ...characterRules.custom.decos.map((item) => item.sprite),
      ...Object.values(characterRules.moods).flatMap((mood) => mood.items),
    ]);
    const base = look(forms[3]!);
    const result = rigProps(
      { ...base, parts: [...sprites].map((sprite) => ({ sprite })) },
      characterRules.palette,
    );
    expect(result.length).toBe(sprites.size);
    expect(result.every((p) => p.blocks.length > 0 && p.blocks.every((b) => b.d > 0))).toBe(true);
  });
});

it('keeps wings extended during glide and limits recovery folding', () => {
  for (let i = 0; i < 100; i += 1) {
    const stroke = wingStroke(i / 100, 0, 1);
    expect(stroke.shoulder).toBeGreaterThan(-0.9);
    expect(stroke.shoulder + stroke.elbow + stroke.wrist).toBeLessThan(1);
  }
  const glide = wingStroke(3, 1, 0.12);
  expect(Math.abs(glide.shoulder + glide.elbow + glide.wrist)).toBeLessThan(0.4);
  for (const form of forms) {
    const rig = createBirdRig(look(form), characterRules.palette);
    const pose = { clip: 'idle' as const, time: 2.9 };
    const plain = boneTransforms(rig, pose);
    const curious = boneTransforms(rig, { ...pose, gazePitch: 0.1 });
    expect(curious[JOINTS.indexOf('head')]!.r).not.toEqual(plain[JOINTS.indexOf('head')]!.r);
    expect(curious[JOINTS.indexOf('body')]).toEqual(plain[JOINTS.indexOf('body')]);
    expect(curious[JOINTS.indexOf('footL')]).toEqual(plain[JOINTS.indexOf('footL')]);
  }
});
