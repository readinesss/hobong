import type { Look } from '../character/look.ts';
import type { Mesh } from './world-mesh.ts';
import { colorOf, meshBlocks } from './world-mesh.ts';
import { rigProps } from './world-rig-props.ts';
import { cross, dot, minus, solveLeg, unit } from './world-leg-ik.ts';

type V = [number, number, number];
type M = [number, number, number, number, number, number, number, number, number];
export const JOINTS = [
  'root',
  'body',
  'head',
  'beak',
  'eyeL',
  'eyeR',
  'crest',
  'tail',
  'shoulderL',
  'elbowL',
  'wristL',
  'shoulderR',
  'elbowR',
  'wristR',
  'hipL',
  'kneeL',
  'footL',
  'hipR',
  'kneeR',
  'footR',
  'featherL0',
  'featherL1',
  'featherL2',
  'featherR0',
  'featherR1',
  'featherR2',
  'tail0',
  'tail1',
  'tail2',
  'tail3',
  'tail4',
] as const;
export type Joint = (typeof JOINTS)[number];
export type Clip = 'idle' | 'walk' | 'takeoff' | 'fly' | 'land' | 'rest';
interface Bone {
  parent: number;
  bind: V;
}
interface Vertex {
  p: V;
  n: V;
  c: V;
  a: number;
  b: number;
  weight: number;
  held?: boolean;
}
interface Transform {
  r: M;
  p: V;
}
export interface StageMotion {
  flightRate: number;
  walkBounce: number;
  idleSway: number;
}

/** Small chicks flutter and bob; mature birds use slower, steadier gestures. */
const STAGE_MOTION: readonly StageMotion[] = [
  { flightRate: 1.28, walkBounce: 1.22, idleSway: 1.28 },
  { flightRate: 1.16, walkBounce: 1.12, idleSway: 1.16 },
  { flightRate: 1.07, walkBounce: 1.05, idleSway: 1.07 },
  { flightRate: 1, walkBounce: 1, idleSway: 1 },
  { flightRate: 0.86, walkBounce: 0.8, idleSway: 0.78 },
];

/** Visual proportions only: keep face, leg and accessory attachment contracts intact. */
const STAGE_SHAPE = [
  { bellyWidth: 1.06, bellyDepth: 1.07, wingDepth: 1.12, featherLength: 1, tailSpread: 1 },
  { bellyWidth: 1.09, bellyDepth: 1.04, wingDepth: 1.08, featherLength: 1, tailSpread: 1 },
  { bellyWidth: 0.98, bellyDepth: 0.98, wingDepth: 0.96, featherLength: 1.04, tailSpread: 1 },
  { bellyWidth: 1, bellyDepth: 1, wingDepth: 1, featherLength: 1, tailSpread: 1 },
  { bellyWidth: 0.94, bellyDepth: 0.96, wingDepth: 0.9, featherLength: 1.18, tailSpread: 1.24 },
] as const;

export interface BirdRig {
  bones: Bone[];
  vertices: Vertex[];
  indices: Uint32Array;
  indices16: Uint16Array | null;
  skinned: Float32Array;
  mesh: Mesh;
  egg: boolean;
  motion: Readonly<StageMotion>;
  accessoryCount: number;
  heldHands: number[];
  glassesMesh: boolean;
  torsoIndexCount: number;
  plumageTriangleCount: number;
  footHeights: [number, number];
}
const I: M = [1, 0, 0, 0, 1, 0, 0, 0, 1];
const add = (a: V, b: V): V => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
function apply(m: M, v: V): V {
  const [x, y, z] = v;
  return [
    m[0] * x + m[1] * y + m[2] * z,
    m[3] * x + m[4] * y + m[5] * z,
    m[6] * x + m[7] * y + m[8] * z,
  ];
}
function mul(a: M, b: M): M {
  const out = [...I] as M;
  for (let i = 0; i < 3; i += 1) {
    for (let j = 0; j < 3; j += 1) {
      out[i * 3 + j] = a[i * 3]! * b[j]! + a[i * 3 + 1]! * b[j + 3]! + a[i * 3 + 2]! * b[j + 6]!;
    }
  }
  return out;
}
function rotation(x: number, y: number, z: number): M {
  const a = Math.cos(x),
    b = Math.sin(x);
  const c = Math.cos(y),
    d = Math.sin(y);
  const e = Math.cos(z),
    f = Math.sin(z);
  return mul(mul([1, 0, 0, 0, a, -b, 0, b, a], [c, 0, d, 0, 1, 0, -d, 0, c]), [
    e,
    -f,
    0,
    f,
    e,
    0,
    0,
    0,
    1,
  ]);
}
const index = (name: Joint) => JOINTS.indexOf(name);
const smooth = (t: number) => t * t * (3 - 2 * t);
const mix = (a: V, b: V, t: number): V => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];

/** Original volumetric low-poly model, with bind-pose joints and per-vertex weights. */
export function createBirdRig(look: Look, palette: readonly string[]): BirdRig {
  const stage = Math.max(0, ['egg', 'chick', 'fledgling', 'bird', 'phoenix'].indexOf(look.form.id));
  const egg = stage === 0;
  const shape = STAGE_SHAPE[stage]!;
  const size = [0.81, 0.9, 1, 1.1, 1.18][stage]!;
  const span = [0.17, 0.21, 0.31, 0.4, 0.47][stage]!;
  const bodyZ = 0.48 * size;
  const headZ = bodyZ + 0.28 * size;
  const bones: Bone[] = [];
  const vertices: Vertex[] = [];
  const indices: number[] = [];
  const color = (i: number) => colorOf(palette[i] ?? '#ffcd75');
  const body = color(look.paint.body[4] ?? 4);
  const shade = color(look.paint.body[3] ?? 3);
  const featherIndex = stage === 2 ? 12 : 10;
  const feather = color(look.paint.plume[featherIndex] ?? featherIndex);
  const crest = color(look.paint.crest[2] ?? 2);
  const beak = color(look.paint.beak ?? 3);
  function joint(name: Joint, parent: Joint | null, bind: V) {
    if (index(name) !== bones.length) throw new Error('bone order');
    bones.push({ parent: parent === null ? -1 : index(parent), bind });
  }
  joint('root', null, [0, 0, 0]);
  joint('body', 'root', [0, 0, bodyZ]);
  joint('head', 'body', [0, 0.025, headZ]);
  joint('beak', 'head', [0, 0.22 * size, headZ - 0.06]);
  joint('eyeL', 'head', [-0.1 * size, 0.23 * size, headZ + 0.035]);
  joint('eyeR', 'head', [0.1 * size, 0.23 * size, headZ + 0.035]);
  joint('crest', 'head', [0, 0, headZ + 0.22 * size]);
  joint('tail', 'body', [0, -0.22 * size, bodyZ]);
  for (const side of [-1, 1]) {
    const suffix = side === -1 ? 'L' : 'R';
    const shoulder: V = [side * 0.22 * size, 0, bodyZ + 0.06];
    joint(('shoulder' + suffix) as Joint, 'body', shoulder);
    joint(
      ('elbow' + suffix) as Joint,
      ('shoulder' + suffix) as Joint,
      add(shoulder, [side * span * 0.55, -0.025, -0.025]),
    );
    joint(
      ('wrist' + suffix) as Joint,
      ('elbow' + suffix) as Joint,
      add(shoulder, [side * span, -0.055, -0.07]),
    );
  }
  for (const side of [-1, 1]) {
    const suffix = side === -1 ? 'L' : 'R';
    joint(('hip' + suffix) as Joint, 'body', [side * 0.11 * size, 0, 0.235 * size]);
    joint(('knee' + suffix) as Joint, ('hip' + suffix) as Joint, [
      side * 0.11 * size,
      -0.105,
      0.15 * size,
    ]);
    joint(('foot' + suffix) as Joint, ('knee' + suffix) as Joint, [
      side * 0.11 * size,
      0.025,
      0.075,
    ]);
  }

  for (const side of [-1, 1]) {
    const s = side < 0 ? 'L' : 'R';
    const wrist = ('wrist' + s) as Joint;
    const base = bones[index(('shoulder' + s) as Joint)]!.bind;
    for (let i = 0; i < 3; i += 1) {
      joint(
        ('feather' + s + i) as Joint,
        wrist,
        add(base, [side * (span * 0.82 + i * 0.035), -0.055 - i * 0.045, -0.045 - i * 0.045]),
      );
    }
  }
  for (let i = 0; i < 5; i += 1) {
    joint(('tail' + i) as Joint, 'tail', [(i - 2) * 0.085 * shape.tailSpread, -0.24, bodyZ + 0.02]);
  }

  function ellipsoid(
    center: V,
    radius: V,
    rgb: V,
    bone: Joint,
    blend?: { joint: Joint; axis: 0 | 1 | 2; sign: number },
    tip?: { axis: 0 | 1; sign: number },
  ) {
    const a = index(bone),
      b = blend ? index(blend.joint) : a;
    const rings = 8,
      slices = 12;
    function vertex(row: number, col: number): Vertex {
      const lat = (row / rings - 0.5) * Math.PI;
      const lon = (col / slices) * Math.PI * 2;
      const n: V =
        row === 0
          ? [0, 0, -1]
          : row === rings
            ? [0, 0, 1]
            : [Math.cos(lat) * Math.cos(lon), Math.cos(lat) * Math.sin(lon), Math.sin(lat)];
      // Taper the distal half of a feather or beak without adding vertices.
      const along = tip ? (n[tip.axis] * tip.sign + 1) / 2 : 0;
      const taper = 1 - 0.55 * smooth(along);
      const p = n.map((v, i) => center[i]! + v * radius[i]! * (i === tip?.axis ? 1 : taper)) as V;
      const weight = blend
        ? smooth(Math.max(0, Math.min(1, (n[blend.axis] * blend.sign + 1) / 2)))
        : 0;
      const normal = n.map((v, i) => v / radius[i]! / (i === tip?.axis ? 1 : taper)) as V;
      if (tip) {
        const axis = tip.axis;
        const derivative = -1.65 * along * (1 - along) * tip.sign;
        normal[axis] -= ((1 - n[axis] ** 2) * derivative) / (taper * radius[axis]);
      }
      const length = Math.hypot(...normal) || 1;
      const isFeather = bone.startsWith('feather') || /^tail[0-4]$/.test(bone);
      const tint =
        isFeather && tip ? 0.82 + 0.13 * (1 - Math.abs(n[1 - tip.axis]!)) + 0.05 * along : 1;
      return {
        p,
        n: [normal[0] / length, normal[1] / length, normal[2] / length],
        c: tint === 1 ? rgb : (rgb.map((v) => v * tint) as V),
        a,
        b,
        weight,
      };
    }
    // Indexed UV topology: share seam and pole vertices, no degenerate pole triangles.
    const first = vertices.length;
    vertices.push(vertex(0, 0));
    for (let row = 1; row < rings; row += 1) {
      for (let col = 0; col < slices; col += 1) vertices.push(vertex(row, col));
    }
    const top = vertices.length;
    vertices.push(vertex(rings, 0));
    function at(row: number, col: number) {
      if (row === 0) return first;
      if (row === rings) return top;
      return first + 1 + (row - 1) * slices + (col % slices);
    }
    for (let row = 0; row < rings; row += 1) {
      for (let col = 0; col < slices; col += 1) {
        const a0 = at(row, col);
        const a1 = at(row, col + 1);
        const b0 = at(row + 1, col);
        const b1 = at(row + 1, col + 1);
        if (row > 0) indices.push(a0, a1, b0);
        if (row < rings - 1) indices.push(a1, b1, b0);
      }
    }
  }
  let plumageTriangleCount = 0;
  /** Closed, tapered feather with a raised central rachis and shaded vanes. */
  function detailFeather(
    root: V,
    tip: V,
    outward: V,
    width: number,
    rgb: V,
    bone: Joint,
    bend?: V,
  ) {
    const chord = sub(tip, root);
    const axis = unit(chord);
    const start = vertices.length;
    const joint = index(bone);
    // Long phoenix plumes blend the tail base into the individual feather joint.
    // Existing two-bone skinning gives a flexible shaft without adding joints or triangles.
    const flexible = stage === 4 && bone.startsWith('tail');
    const parent = flexible ? index('tail') : joint;
    const vertex = (p: V, n: V, tint: number, t: number) => {
      vertices.push({
        p,
        n,
        c: rgb.map((v) => v * tint) as V,
        a: joint,
        b: parent,
        weight: flexible ? 1 - smooth(t) : 0,
      });
    };
    vertex(root, axis.map((v) => -v) as V, 0.85, 0);
    for (const [t, w] of [
      [0.2, 0.75],
      [0.48, 1],
      [0.76, 0.56],
    ] as const) {
      const tangent = bend ? unit(add(chord, bend.map((v) => v * (1 - 2 * t)) as V)) : axis;
      const across = unit(cross(tangent, outward));
      const ridge = unit(cross(across, tangent));
      const center = bend
        ? add(mix(root, tip, t), bend.map((v) => v * t * (1 - t)) as V)
        : mix(root, tip, t);
      for (const [direction, thickness, tint] of [
        [ridge, 0.45, 1],
        [across, 1, 0.76],
        [ridge.map((v) => -v) as V, 0.12, 0.78],
        [across.map((v) => -v) as V, 1, 0.87],
      ] as const) {
        const offset = direction.map((v) => v * width * w * thickness) as V;
        vertex(add(center, offset), direction, tint, t);
      }
    }
    const end = vertices.length;
    vertex(tip, axis, 0.88, 1);
    for (let i = 0; i < 4; i += 1) {
      const next = (i + 1) % 4;
      indices.push(start, start + 1 + next, start + 1 + i);
      for (let row = 0; row < 2; row += 1) {
        const a = start + 1 + row * 4 + i;
        const b = start + 1 + row * 4 + next;
        indices.push(a, b, a + 4, b, b + 4, a + 4);
      }
      indices.push(start + 9 + i, start + 9 + next, end);
    }
    plumageTriangleCount += 24;
  }
  /** Continuous elliptical frame, with shared seam vertices and no intersecting beads. */
  function glassesRing(center: V, rx: number, rz: number, rgb: V) {
    const segments = 24;
    const sides = 6;
    const first = vertices.length;
    const head = index('head');
    for (let i = 0; i < segments; i += 1) {
      const u = (i / segments) * Math.PI * 2;
      const cu = Math.cos(u);
      const su = Math.sin(u);
      for (let j = 0; j < sides; j += 1) {
        const v = (j / sides) * Math.PI * 2;
        const cv = Math.cos(v);
        const sv = Math.sin(v);
        vertices.push({
          p: [
            center[0] + (rx + 0.012 * cv) * cu,
            center[1] + 0.019 * sv,
            center[2] + (rz + 0.012 * cv) * su,
          ],
          n: unit([cu * cv, sv * (0.012 / 0.019), su * cv]),
          c: rgb,
          a: head,
          b: head,
          weight: 0,
        });
      }
    }
    const at = (i: number, j: number) => first + (i % segments) * sides + (j % sides);
    for (let i = 0; i < segments; i += 1) {
      for (let j = 0; j < sides; j += 1) {
        const a = at(i, j);
        const b = at(i + 1, j);
        const c = at(i, j + 1);
        const d = at(i + 1, j + 1);
        indices.push(a, c, b, b, c, d);
      }
    }
  }
  // Single connected body/head surface, rather than two intersecting ellipsoids.
  // The neck uses continuous weights and shared rings, and the head retains its face anchors.
  const rings = 24;
  const slices = 20;
  const bottom = bodyZ - 0.29 * size;
  const top = headZ + 0.24 * size;
  function profile(z: number) {
    const rBody = Math.sqrt(Math.max(0, 1 - ((z - bodyZ) / (0.29 * size)) ** 2));
    const rHead = Math.sqrt(Math.max(0, 1 - ((z - headZ) / (0.24 * size)) ** 2));
    const h = smooth(Math.max(0, Math.min(1, (z - bodyZ - 0.09 * size) / (0.22 * size))));
    const blend = (1 - Math.abs(2 * h - 1)) * 0.012 * size;
    return {
      rx: Math.max(rBody * 0.29 * shape.bellyWidth, rHead * 0.255) * size + blend,
      ry: Math.max(rBody * 0.25 * shape.bellyDepth, rHead * 0.235) * size + blend,
      cy: 0.025 * h,
      h,
    };
  }
  function torsoVertex(row: number, col: number): Vertex {
    const z = bottom + (top - bottom) * (row / rings);
    const p = profile(z);
    const a = (col / slices) * Math.PI * 2;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const pole = row === 0 || row === rings;
    const v: V = pole ? [0, p.cy, z] : [p.rx * ca, p.cy + p.ry * sa, z];
    const before = profile(Math.max(bottom, z - 0.002));
    const after = profile(Math.min(top, z + 0.002));
    const tangent: V = [-p.rx * sa, p.ry * ca, 0];
    const vertical: V = [
      (after.rx - before.rx) * ca,
      after.cy - before.cy + (after.ry - before.ry) * sa,
      Math.min(top, z + 0.002) - Math.max(bottom, z - 0.002),
    ];
    const n: V = pole ? [0, 0, row === 0 ? -1 : 1] : unit(cross(tangent, vertical));
    const underside = 1 - smooth((row / rings) * 0.95);
    const back = smooth((1 - sa) / 2);
    const tone = 0.12 * underside + 0.24 * back * (1 - p.h * 0.5);
    return { p: v, n, c: mix(body, shade, tone), a: index('body'), b: index('head'), weight: p.h };
  }
  const first = vertices.length;
  vertices.push(torsoVertex(0, 0));
  for (let row = 1; row < rings; row += 1) {
    for (let col = 0; col < slices; col += 1) vertices.push(torsoVertex(row, col));
  }
  const topIndex = vertices.length;
  vertices.push(torsoVertex(rings, 0));
  function ringIndex(row: number, col: number) {
    if (row === 0) return first;
    if (row === rings) return topIndex;
    return first + 1 + (row - 1) * slices + (col % slices);
  }
  for (let row = 0; row < rings; row += 1) {
    for (let col = 0; col < slices; col += 1) {
      const a = ringIndex(row, col);
      const b = ringIndex(row, col + 1);
      const c = ringIndex(row + 1, col);
      const d = ringIndex(row + 1, col + 1);
      if (row > 0) indices.push(a, b, c);
      if (row < rings - 1) indices.push(b, d, c);
    }
  }
  const torsoIndexCount = indices.length;
  if (stage >= 3)
    ellipsoid(
      [0, 0.205 * size, bodyZ - 0.045],
      [0.18 * size, 0.075, 0.19 * size],
      color(look.paint.chest ?? 12),
      'body',
    );
  for (const side of [-1, 1]) {
    const eye = side < 0 ? 'eyeL' : 'eyeR';
    const e = bones[index(eye)]!.bind;
    // Younger birds have slightly larger, rounder eyes; keep the mature form unchanged.
    const eyeSize = [1.12, 1.07, 1.03, 1, 0.98][stage]!;
    ellipsoid(e, [0.054 * eyeSize, 0.029, 0.07 * eyeSize], color(0), eye);
    ellipsoid(
      add(e, [-0.012 * eyeSize, 0.026, 0.024 * eyeSize]),
      [0.014 * eyeSize, 0.008, 0.017 * eyeSize],
      color(12),
      eye,
    );
    ellipsoid(
      add(e, [0.018 * eyeSize, 0.025, -0.018 * eyeSize]),
      [0.007 * eyeSize, 0.006, 0.008 * eyeSize],
      color(12),
      eye,
    );
    ellipsoid(
      [side * 0.18 * size, 0.208 * size, headZ - 0.064],
      [0.045, 0.018, 0.029],
      color(look.paint.cheek ?? 3),
      'head',
    );
  }
  ellipsoid([0, 0.25 * size, headZ - 0.06], [0.085, 0.1, 0.052], beak, 'beak', undefined, {
    axis: 1,
    sign: 1,
  });
  for (const x of [-0.065, 0, 0.065]) {
    const face = 0.025 + 0.235 * size * Math.sqrt(1 - (x / 0.255) ** 2 - (0.15 / 0.24) ** 2);
    ellipsoid([x * size, face, headZ + 0.15 * size], [0.023, 0.024, 0.052], shade, 'head');
  }
  if (stage === 4) {
    // A swept crown of separate long feathers, not another round comb.
    for (const side of [-1, 0, 1]) {
      detailFeather(
        [side * 0.045, 0.01, headZ + 0.21 * size],
        [side * 0.13, -0.15 - (1 - Math.abs(side)) * 0.09, headZ + 0.39 * size],
        [0, 1, 0],
        0.048,
        side === 0 ? crest : mix(crest, feather, 0.36),
        'crest',
        [side * 0.045, 0.18, 0.18],
      );
    }
  } else if (stage > 0) {
    const count = stage === 1 ? 1 : stage === 2 ? 2 : 3;
    for (let i = 0; i < count; i += 1) {
      ellipsoid(
        [(i - (count - 1) / 2) * 0.07, -0.015, headZ + 0.245 * size],
        [0.055, 0.054, 0.09 + i * 0.008],
        stage === 1 ? body : crest,
        'crest',
        undefined,
        stage >= 2 ? { axis: 1, sign: -1 } : undefined,
      );
    }
  }
  for (const side of [-1, 1]) {
    const s = side < 0 ? 'L' : 'R';
    const shoulder = ('shoulder' + s) as Joint;
    const elbow = ('elbow' + s) as Joint;
    const wrist = ('wrist' + s) as Joint;
    const base = bones[index(shoulder)]!.bind;
    ellipsoid(
      add(base, [side * span * 0.27, 0, -0.025]),
      [span * 0.52, 0.105 * shape.wingDepth, 0.12],
      stage < 2 ? body : feather,
      shoulder,
      { joint: elbow, axis: 0, sign: side },
    );
    ellipsoid(
      add(base, [side * span * 0.72, -0.035, -0.05]),
      [span * 0.43, 0.087 * shape.wingDepth, 0.09],
      stage < 2 ? shade : feather,
      elbow,
      { joint: wrist, axis: 0, sign: side },
    );
    if (stage >= 2) {
      for (let i = 0; i < 3; i += 1) {
        const ink = stage === 2 ? 12 : stage === 3 ? 9 : [9, 10, 6][i]!;
        ellipsoid(
          add(base, [side * (span * 0.91 + i * 0.035), -0.065 - i * 0.045, -0.045 - i * 0.045]),
          [span * (0.43 - i * 0.055) * shape.featherLength, 0.073, 0.038],
          color(look.paint.plume[ink] ?? ink),
          ('feather' + s + i) as Joint,
          undefined,
          { axis: 0, sign: side },
        );
      }
    }
    // Layer compact contour feathers over the articulated wing instead of a smooth lump.
    // Keep the chick's down small; mature forms have longer, staggered coverts.
    const count = [2, 3, 4, 5, 6][stage]!;
    for (let i = 0; i < count; i += 1) {
      const t = (i + 0.5) / count;
      const joint = t < 0.52 ? shoulder : elbow;
      const start = add(base, [side * span * (0.08 + t * 0.85), 0.044, 0.06 - t * 0.07]);
      const tip = add(start, [side * span * 0.24, 0.052, -0.076 - stage * 0.009]);
      detailFeather(
        start,
        tip,
        [0, 1, 0],
        span * (0.085 - t * 0.025),
        stage < 2 ? body : feather,
        joint,
      );
      if (stage >= 2) {
        const rear = add(base, [side * span * (0.12 + t * 0.78), -0.042, 0.064 - t * 0.055]);
        const tip = add(rear, [side * span * 0.22, -0.096, -0.038]);
        detailFeather(rear, tip, [0, -0.4, 1], span * 0.073, feather, joint);
      }
    }
    const hip = ('hip' + s) as Joint;
    const knee = ('knee' + s) as Joint;
    const foot = ('foot' + s) as Joint;
    // Hatchlings use the same articulated legs with slightly smaller feet.
    const footScale = egg ? 0.84 : 1;
    ellipsoid(bones[index(knee)]!.bind, [0.043, 0.047, 0.105 * size], beak, hip, {
      joint: knee,
      axis: 2,
      sign: -1,
    });
    ellipsoid(bones[index(foot)]!.bind, [0.078 * footScale, 0.115 * footScale, 0.054], beak, foot);
    for (const toe of [-1, 0, 1])
      ellipsoid(
        add(bones[index(foot)]!.bind, [toe * 0.038 * footScale, 0.077 * footScale, -0.008]),
        [0.026 * footScale, 0.061 * footScale, 0.033],
        beak,
        foot,
      );
  }
  if (egg && (!look.parts || look.parts.some((p) => p.sprite === 'egg-shell-cap'))) {
    // A thin curved eggshell: shared seam, jagged rim, inner surface and thickness.
    // All shell vertices follow the head joint, rather than the world/root.
    const head = index('head');
    const slices = 16;
    const rings = 4;
    const outer = color(12);
    const inner = color(13);
    const first = vertices.length;
    const capZ = top + 0.05;
    for (const inside of [false, true]) {
      const sign = inside ? -1 : 1;
      const start = vertices.length;
      vertices.push({
        p: [0.016, 0.015, capZ - (inside ? 0.008 : 0)],
        n: [0, 0, sign],
        c: inside ? inner : outer,
        a: head,
        b: head,
        weight: 0,
      });
      for (let row = 1; row <= rings; row += 1) {
        const t = row / rings;
        const theta = (t * Math.PI) / 2;
        for (let i = 0; i < slices; i += 1) {
          const angle = (i * Math.PI * 2) / slices;
          const x = Math.cos(angle);
          const y = Math.sin(angle);
          const rim = (i % 2 === 0 ? 0.012 : -0.016) * t ** 4;
          const radius = inside ? 0.12 : 0.128;
          vertices.push({
            p: [
              0.016 + radius * Math.sin(theta) * x,
              0.015 + radius * 0.88 * Math.sin(theta) * y,
              capZ - 0.072 * (1 - Math.cos(theta)) + rim - (inside ? 0.008 : 0),
            ],
            n: unit([
              sign * Math.sin(theta) * x,
              sign * Math.sin(theta) * y,
              sign * Math.cos(theta),
            ]),
            c: inside ? inner : outer,
            a: head,
            b: head,
            weight: 0,
          });
        }
      }
      const at = (row: number, i: number) => start + 1 + (row - 1) * slices + (i % slices);
      function face(a: number, b: number, c: number) {
        if (inside) indices.push(a, c, b);
        else indices.push(a, b, c);
      }
      for (let i = 0; i < slices; i += 1) {
        face(start, at(1, i), at(1, i + 1));
        for (let row = 1; row < rings; row += 1) {
          face(at(row, i), at(row + 1, i), at(row, i + 1));
          face(at(row, i + 1), at(row + 1, i), at(row + 1, i + 1));
        }
      }
    }
    const rim = first + 1 + (rings - 1) * slices;
    const offset = 1 + rings * slices;
    for (let i = 0; i < slices; i += 1) {
      const a = rim + i;
      const b = rim + ((i + 1) % slices);
      indices.push(a, a + offset, b, b, a + offset, b + offset);
    }
  }
  if (stage >= 3) {
    const count = stage === 4 ? 5 : 3;
    for (let i = 0; i < count; i += 1) {
      const offset = i - (count - 1) / 2;
      const ink = stage === 4 ? [2, 4, 7, 10, 9][i]! : 9;
      const phoenix = stage === 4;
      const joint = ('tail' + (phoenix ? i : i + 1)) as Joint;
      const rgb = color(look.paint.plume[ink] ?? ink);
      if (phoenix) {
        // Long fan: central plume sweeps back, outer plumes lift and flare.
        detailFeather(
          [offset * 0.07, -0.19, bodyZ + 0.03],
          [offset * 0.17, -1.12 + Math.abs(offset) * 0.14, bodyZ + 0.08 + Math.abs(offset) * 0.08],
          [0, 0, 1],
          0.108,
          rgb,
          joint,
          [-offset * 0.075, 0, -0.38 + Math.abs(offset) * 0.07],
        );
      } else {
        ellipsoid(
          [offset * 0.085 * shape.tailSpread, -0.3, bodyZ + 0.02],
          [0.105, 0.23, 0.04],
          rgb,
          joint,
          undefined,
          { axis: 1, sign: -1 },
        );
      }
    }
  }
  // Staggered back feathers conform to the torso; never cover the face or neckwear.
  for (let row = 0; row < (stage < 2 ? 1 : 2); row += 1) {
    const z = bodyZ + (0.02 - row * 0.115) * size;
    const count = stage < 2 ? 3 : stage === 4 ? 7 : 5;
    for (let i = 0; i < count; i += 1) {
      const angle = Math.PI * (1.12 + (0.76 * (i + 0.5)) / count + row * 0.018);
      const ca = Math.cos(angle);
      const sa = Math.sin(angle);
      const p = profile(z);
      const q = profile(z - 0.11 * size);
      const root: V = [p.rx * ca, p.cy + p.ry * sa, z];
      const tip: V = [(q.rx + 0.012) * ca, q.cy + (q.ry + 0.012) * sa, z - 0.11 * size];
      detailFeather(root, tip, [ca, sa, 0], 0.035 * size, mix(body, shade, 0.22), 'body');
    }
  }
  /** Front envelope of the torso, including the older forms' chest plumage. */
  function chestSurface(x: number, z: number) {
    const p = profile(z);
    const shell = p.cy + p.ry * Math.sqrt(Math.max(0, 1 - (x / (p.rx || 1)) ** 2));
    if (stage < 3) return shell;
    const chest = 1 - (x / (0.18 * size)) ** 2 - ((z - bodyZ + 0.045) / (0.19 * size)) ** 2;
    const plume = 0.205 * size + 0.075 * Math.sqrt(Math.max(0, chest));
    return chest > 0 ? Math.max(shell, plume) : shell;
  }
  // Project thin neck/chest accessories onto the actual body envelope. The front
  // and back follow the same curve, and neck vertices use the torso's skin weights.
  function fittedWearable(prop: ReturnType<typeof rigProps>[number]) {
    const neck = prop.anchor === 'neck';
    const scale = [0.58, 0.66, 0.78, 0.87, 0.92][stage]!;
    const zTop = Math.max(...prop.blocks.map((b) => b.z + b.h));
    const zBottom = Math.min(...prop.blocks.map((b) => b.z));
    const xMin = Math.min(...prop.blocks.map((b) => b.x));
    const xMax = Math.max(...prop.blocks.map((b) => b.x + b.w));
    const xMid = (xMin + xMax) / 2;
    const width = (xMax - xMin) * scale;
    const height = (zTop - zBottom) * scale;
    const centerX = neck ? 0 : 0.17 * size;
    const centerZ = bodyZ + (neck ? 0.015 : 0.035) * size;
    const fit = Math.min(1, ((neck ? 0.22 : 0.1) * size) / (width || 1));
    const fitZ = Math.min(1, (0.28 * size) / (height || 1));
    const mesh = meshBlocks(prop.blocks);
    for (let i = 0; i < mesh.length; i += 6) {
      const x = centerX + (mesh[i]! - xMid) * scale * fit;
      const z = centerZ + (mesh[i + 2]! - (zTop + zBottom) / 2) * scale * fitZ;
      const y = chestSurface(x, z) + 0.012 + mesh[i + 1]! * 0.28;
      const nx = chestSurface(x - 0.002, z) - chestSurface(x + 0.002, z);
      const nz = chestSurface(x, z - 0.002) - chestSurface(x, z + 0.002);
      const rgb: V = [mesh[i + 3]!, mesh[i + 4]!, mesh[i + 5]!];
      indices.push(vertices.length);
      vertices.push({
        p: [x, y, z],
        n: unit([nx, 0.004, nz]),
        c: rgb,
        a: index('body'),
        b: index('head'),
        weight: profile(z).h,
      });
    }
  }
  // The cap already has a native curved mesh; never extrude its pixel sprite too.
  const props = rigProps(look, palette).filter((p) => p.sprite !== 'egg-shell-cap');
  let glassesMesh = false;
  const heldHands = new Set<number>();
  for (const prop of props) {
    const anchor = prop.anchor;
    if (anchor === 'neck' || anchor === 'chest') {
      fittedWearable(prop);
      continue;
    }
    const bone: Joint =
      anchor === 'handL'
        ? 'wristL'
        : anchor === 'handR'
          ? 'wristR'
          : anchor === 'head' || anchor === 'crown' || anchor === 'eyes'
            ? 'head'
            : 'body';
    const base = bones[index(bone)]!.bind;
    let offset: V = add(base, [0, 0.08, 0]);
    if (anchor === 'crown' || anchor === 'head') offset = [base[0], base[1], headZ + 0.24 * size];
    else if (anchor === 'eyes') offset = [0, 0.27 * size, headZ + 0.035];
    else if (bone === 'body') offset = [0, 0.26 * size, bodyZ + 0.11];
    // Native rounded glasses frames; catalog relief meshes remain the fallback for other items.
    if (prop.sprite === 'item-glasses' || prop.sprite === 'item-sunglasses') {
      glassesMesh = true;
      const frame = color(0);
      const lens = color(8);
      for (const side of [-1, 1]) {
        const x = side * 0.108 * size;
        const y = 0.265 * size;
        const z = headZ + 0.035;
        glassesRing([x, y, z], 0.09 * size, 0.069 * size, frame);
        if (prop.sprite === 'item-sunglasses')
          ellipsoid([x, y - 0.005, z], [0.085 * size, 0.019, 0.064 * size], lens, 'head');
        ellipsoid([side * 0.22 * size, y - 0.09, z], [0.019, 0.12, 0.018], frame, 'head');
      }
      ellipsoid([0, 0.285 * size, headZ + 0.053], [0.034, 0.019, 0.012], frame, 'head');
      continue;
    }
    const mesh = meshBlocks(prop.blocks);
    const held = anchor === 'handL' || anchor === 'handR';
    const joint = index(bone);
    if (held) heldHands.add(joint);
    for (let i = 0; i < mesh.length; i += 6) {
      const p: V = add(offset, [mesh[i]!, mesh[i + 1]!, mesh[i + 2]!]);
      const rgb: V = [mesh[i + 3]!, mesh[i + 4]!, mesh[i + 5]!];
      indices.push(vertices.length);
      vertices.push({ p, n: [0, 1, 0], c: rgb, a: joint, b: joint, weight: 0, held });
    }
  }
  return {
    bones,
    vertices,
    indices: Uint32Array.from(indices),
    indices16: vertices.length <= 65536 ? Uint16Array.from(indices) : null,
    skinned: new Float32Array(vertices.length * 6),
    mesh: new Float32Array(indices.length * 6),
    egg,
    motion: STAGE_MOTION[stage]!,
    accessoryCount: props.length,
    heldHands: [...heldHands],
    glassesMesh,
    torsoIndexCount,
    plumageTriangleCount,
    footHeights: [0, 0],
  };
}

export interface RigPose {
  clip: Clip;
  time: number;
  /** 0..1 transition weight toward the new clip. */
  blend?: number;
  previous?: Clip;
  blink?: boolean;
  /** Continuous eyelid closure, 0 (open) to 1 (closed). */
  blinkWeight?: number;
  bind?: boolean;
  feet?: [V, V];
  /** Gradual ground IK during the final approach; defaults to full contact. */
  footContact?: number;
  bank?: number;
  /** Actual horizontal travel relative to climb/descent; 0 hover, 1 cruise. */
  forwardFlight?: number;
  mood?: string;
  delight?: number;
  /** Travel-distance-driven cycle; omitted for idle and existing callers. */
  stridePhase?: number;
  /** Local head yaw, visual only; body and feet retain the player heading. */
  gazeYaw?: number;
  /** Local idle inspection pitch, independent of navigation. */
  gazePitch?: number;
}
/** Brief asymmetric close/open pulse; no discontinuity at the cycle boundary. */
export function blinkWeight(time: number): number {
  if (!Number.isFinite(time)) return 0;
  const phase = ((time % 4.7) + 4.7) % 4.7;
  if (phase < 4.43) return 0;
  const amount = phase < 4.53 ? (phase - 4.43) / 0.1 : (4.7 - phase) / 0.17;
  return smooth(Math.max(0, Math.min(1, amount)));
}

/** A smooth flap/glide rhythm; takeoff keeps full wing power and landing spreads wings. */
export function flightRhythm(time: number, forwardFlight = 1) {
  const t = Number.isFinite(time) ? time : 0;
  const cycle = ((t % 4.8) + 4.8) % 4.8;
  const forward = Number.isFinite(forwardFlight) ? Math.max(0, Math.min(1, forwardFlight)) : 1;
  const glide =
    smooth(forward) *
    smooth(Math.max(0, Math.min(1, (cycle - 1.8) / 0.65))) *
    smooth(Math.max(0, Math.min(1, (4.55 - cycle) / 0.65)));
  return { glide, power: 1 - glide * 0.88 };
}

/** Broad downstroke and delayed distal recovery: do not fold the wing like an idle pose. */
export function wingStroke(time: number, glide: number, power: number) {
  const phase = (Number.isFinite(time) ? time : 0) * 8;
  const g = Number.isFinite(glide) ? Math.max(0, Math.min(1, glide)) : 0;
  const p = Number.isFinite(power) ? Math.max(0, Math.min(1, power)) : 1;
  const wave = Math.sin(phase);
  return {
    shoulder: (0.65 * wave - 0.1 * Math.cos(2 * phase)) * p - 0.13 - g * 0.06,
    elbow: 0.05 + Math.sin(phase - 0.48) * 0.22 * p - g * 0.09,
    wrist: Math.sin(phase - 0.9) * 0.16 * p - g * 0.025,
  };
}

/** Delayed secondary motion follows the wing beat without delaying player input. */
export function tailMotion(time: number, clip: Clip, power: number) {
  const t = Number.isFinite(time) ? time : 0;
  const amplitude = Number.isFinite(power) ? Math.max(0, Math.min(1, power)) : 1;
  if (clip === 'fly' || clip === 'takeoff') {
    return {
      pitch: 0.15 + Math.sin(t * 8 - 0.65) * 0.12 * amplitude,
      fan: 0.16 + (1 - amplitude) * 0.045,
      flutter: amplitude,
    };
  }
  if (clip === 'land') return { pitch: 0.22, fan: 0.21, flutter: 0.35 };
  return { pitch: 0.08 * Math.sin(t * 3), fan: 0.09, flutter: 1 };
}

function angles(
  name: Joint,
  clip: Clip,
  t: number,
  rhythm: ReturnType<typeof flightRhythm>,
  stridePhase?: number,
): V {
  const side = name.endsWith('L') ? -1 : 1;
  const wave = Math.sin(stridePhase ?? t * 9);
  const glide = clip === 'fly' ? rhythm.glide : 0;
  const power = clip === 'fly' ? rhythm.power : 1;
  const stroke = wingStroke(t, glide, power);
  if (name === 'body') {
    const pitch = { idle: 0, walk: 0, takeoff: -0.12, fly: -0.2, land: 0.17, rest: 0.12 };
    return [pitch[clip] + glide * 0.11, clip === 'walk' ? wave * 0.035 : 0, 0];
  }
  if (name === 'head')
    return [
      clip === 'fly' ? 0.12 : clip === 'rest' ? 0.2 : 0.035 * Math.sin(t * 2),
      0,
      clip === 'idle' ? 0.08 * Math.sin(t * 1.5) : 0,
    ];
  if (name === 'beak') return [clip === 'rest' ? 0.05 * Math.sin(t * 2) : 0, 0, 0];
  if (name.startsWith('feather')) {
    const s = name.includes('L') ? -1 : 1;
    const n = Number(name.slice(-1));
    return [
      0,
      s * (clip === 'fly' ? 0.12 * Math.sin(t * 8 - n * 0.55) * power : 0.06),
      s * n * (0.08 + glide * 0.035),
    ];
  }
  if (name.startsWith('tail')) {
    const tail = tailMotion(t, clip, power);
    if (name === 'tail') return [tail.pitch, 0, 0];
    const n = Number(name.slice(-1)) - 2;
    const ripple = Math.sin(t * 4 - 0.65 - n * 0.3);
    return [0.06 * ripple * tail.flutter, 0, n * tail.fan];
  }
  if (name.startsWith('shoulder'))
    return [
      0,
      side *
        (clip === 'fly' || clip === 'takeoff'
          ? stroke.shoulder
          : clip === 'land'
            ? -0.38
            : 0.9 + (clip === 'walk' ? wave * 0.08 : 0.05)),
      0,
    ];
  if (name.startsWith('elbow')) {
    const flying = clip === 'fly' || clip === 'takeoff';
    return [0, side * (flying ? stroke.elbow : clip === 'land' ? 0.1 : 0.25), side * 0.12];
  }
  if (name.startsWith('wrist')) {
    const flying = clip === 'fly' || clip === 'takeoff';
    return [0, side * (flying ? stroke.wrist : 0.16), 0];
  }
  if (name.startsWith('hip')) {
    const pitch = {
      idle: 0,
      walk: side * wave * 0.45,
      fly: -0.55,
      takeoff: -0.3,
      land: 0.18,
      rest: 0.25,
    };
    return [pitch[clip], 0, 0];
  }
  if (name.startsWith('knee'))
    return [clip === 'walk' ? Math.max(0, side * wave) * 0.55 : clip === 'fly' ? 0.7 : 0, 0, 0];
  if (name.startsWith('foot'))
    return [clip === 'walk' ? -side * wave * 0.2 : clip === 'fly' ? -0.15 : 0, 0, 0];
  if (name === 'crest') return [0.08 * Math.sin(t * 3), 0, 0];
  return [0, 0, 0];
}
/** Shortest-arc rotation from bind direction to solved segment direction. */
function align(from: V, to: V): M {
  const a = unit(from);
  const b = unit(to);
  const d = Math.max(-1, Math.min(1, dot(a, b)));
  const v = cross(a, b);
  if (d < -0.9999) {
    const q = unit(cross(a, Math.abs(a[0]) < 0.8 ? [1, 0, 0] : [0, 1, 0]));
    const [x, y, z] = q;
    return [
      2 * x * x - 1,
      2 * x * y,
      2 * x * z,
      2 * y * x,
      2 * y * y - 1,
      2 * y * z,
      2 * z * x,
      2 * z * y,
      2 * z * z - 1,
    ];
  }
  const [x, y, z] = v;
  const s = 1 / (1 + d);
  return [
    1 - s * (y * y + z * z),
    -z + s * x * y,
    y + s * x * z,
    z + s * x * y,
    1 - s * (x * x + z * z),
    -x + s * y * z,
    -y + s * x * z,
    x + s * y * z,
    1 - s * (x * x + y * y),
  ];
}
/** Blend a free foot orientation to its flat planted pose without scaling the mesh. */
function plantedRotation(r: M, contact: number): M {
  if (contact >= 1) return I;
  // Quaternion extraction using the largest component avoids a singularity at 180 degrees.
  const components = [
    1 + r[0] + r[4] + r[8],
    1 + r[0] - r[4] - r[8],
    1 - r[0] + r[4] - r[8],
    1 - r[0] - r[4] + r[8],
  ];
  const largest = components.indexOf(Math.max(...components));
  const d = Math.sqrt(Math.max(0, components[largest]!)) / 2;
  const divisor = 4 * d;
  let w: number;
  let x: number;
  let y: number;
  let z: number;
  if (largest === 0) {
    w = d;
    x = (r[7] - r[5]) / divisor;
    y = (r[2] - r[6]) / divisor;
    z = (r[3] - r[1]) / divisor;
  } else if (largest === 1) {
    w = (r[7] - r[5]) / divisor;
    x = d;
    y = (r[1] + r[3]) / divisor;
    z = (r[2] + r[6]) / divisor;
  } else if (largest === 2) {
    w = (r[2] - r[6]) / divisor;
    x = (r[1] + r[3]) / divisor;
    y = d;
    z = (r[5] + r[7]) / divisor;
  } else {
    w = (r[3] - r[1]) / divisor;
    x = (r[2] + r[6]) / divisor;
    y = (r[5] + r[7]) / divisor;
    z = d;
  }
  // The identity quaternion is the positive-w endpoint of the shortest arc.
  const remaining = (1 - contact) * (w < 0 ? -1 : 1);
  w = w * remaining + contact;
  x *= remaining;
  y *= remaining;
  z *= remaining;
  const length = Math.hypot(w, x, y, z);
  w /= length;
  x /= length;
  y /= length;
  z /= length;
  return [
    1 - 2 * (y * y + z * z),
    2 * (x * y - w * z),
    2 * (x * z + w * y),
    2 * (x * y + w * z),
    1 - 2 * (x * x + z * z),
    2 * (y * z - w * x),
    2 * (x * z - w * y),
    2 * (y * z + w * x),
    1 - 2 * (x * x + y * y),
  ];
}
export function boneTransforms(rig: BirdRig, pose: RigPose): Transform[] {
  const transforms: Transform[] = [];
  const flightTime = pose.time * rig.motion.flightRate;
  const rhythm = flightRhythm(flightTime, pose.forwardFlight);
  const rootHeight = (clip: Clip) => {
    if (clip === 'walk') {
      const phase = pose.stridePhase ?? pose.time * 9;
      return Math.abs(Math.sin(phase)) * 0.025 * rig.motion.walkBounce;
    }
    if (clip === 'fly' || clip === 'takeoff')
      return Math.sin(flightTime * 8) * 0.025 * (clip === 'fly' ? rhythm.power : 1);
    if (clip === 'rest') return -0.045;
    if (clip === 'land') return -0.025;
    return Math.sin(pose.time * 2.5) * 0.007 * rig.motion.idleSway;
  };
  const blend = Math.max(0, Math.min(1, pose.blend ?? 1));
  // Apply expression and flight modifiers to both clip endpoints so starting a
  // transition does not instantly discard the old pose's bank or expression.
  const delight = Math.max(0, Math.min(1, pose.delight ?? 0));
  const posedAngles = (name: Joint, clip: Clip) => {
    const airborne = clip === 'fly' || clip === 'takeoff';
    const time = airborne ? flightTime : pose.time;
    const a = angles(name, clip, time, rhythm, pose.stridePhase);
    if (name === 'body' && clip === 'walk') a[1] *= rig.motion.walkBounce;
    if (rig.motion === STAGE_MOTION[4] && /^tail[0-4]$/.test(name)) {
      // A stronger delayed tip response remains subdued during gliding.
      a[0] *= airborne ? 2.2 : 1.4;
      if (clip === 'fly') a[1] += (pose.bank ?? 0) * 0.12;
    }
    if (name === 'head' && (clip === 'idle' || clip === 'walk')) {
      a[0] *= rig.motion.idleSway;
      a[2] *= rig.motion.idleSway;
    }
    // Mature birds lean into forward travel, most strongly while gliding.
    // Counter-pitch the head to keep the eyes looking ahead, not at the ground.
    if (clip === 'fly' && rig.motion.flightRate <= 1) {
      const forward = Number.isFinite(pose.forwardFlight)
        ? Math.max(0, Math.min(1, pose.forwardFlight!))
        : 1;
      if (name === 'body') a[0] -= forward * (0.38 + rhythm.glide * 0.38);
      if (name === 'head') a[0] += forward * (0.43 + rhythm.glide * 0.27);
    }
    if (name === 'head') {
      a[0] -= delight * 0.12;
      if (clip === 'idle' && pose.mood !== 'sleep') {
        const yaw = Number.isFinite(pose.gazeYaw) ? pose.gazeYaw! : 0;
        a[2] += Math.max(-0.32, Math.min(0.32, yaw));
        const pitch = Number.isFinite(pose.gazePitch) ? pose.gazePitch! : 0;
        a[0] += Math.max(-0.12, Math.min(0.12, pitch));
      }
    }
    if (name.startsWith('shoulder') && delight > 0 && !airborne && clip !== 'land') {
      const side = name.endsWith('L') ? -1 : 1;
      a[1] = a[1] * (1 - delight) + side * Math.sin(pose.time * 15) * 0.45 * delight;
    }
    if (clip === 'fly') {
      const bank = Math.max(-0.45, Math.min(0.45, pose.bank ?? 0));
      if (name === 'body') a[1] += bank;
      // Counter-roll the head and subtly adjust wing lift on turns.
      if (name === 'head') a[1] -= bank * 0.55;
      if (name.startsWith('shoulder')) a[1] -= bank * 0.22;
      if (name.startsWith('wrist')) a[1] -= bank * 0.12;
    }
    if (name === 'head' && pose.mood === 'tired') a[0] += 0.12;
    if (name === 'head' && (pose.mood === 'celebrate' || pose.mood === 'vacation')) {
      a[0] -= 0.07;
      a[2] += 0.08 * Math.sin(pose.time * 3);
    }
    return a;
  };
  for (const [i, bone] of rig.bones.entries()) {
    const name = JOINTS[i]!;
    const a = posedAngles(name, pose.clip);
    const previous = pose.previous ? posedAngles(name, pose.previous) : a;
    const r = pose.bind ? I : rotation(...(pose.previous ? mix(previous, a, blend) : a));
    if (bone.parent < 0) {
      const target = rootHeight(pose.clip);
      const before = rootHeight(pose.previous ?? pose.clip);
      transforms.push({ r, p: [0, 0, pose.bind ? 0 : before + (target - before) * blend] });
    } else {
      const parent = transforms[bone.parent]!;
      transforms.push({
        r: mul(parent.r, r),
        p: add(parent.p, apply(parent.r, sub(bone.bind, rig.bones[bone.parent]!.bind))),
      });
    }
  }
  const contact = Math.max(0, Math.min(1, pose.footContact ?? 1));
  if (
    pose.feet &&
    !pose.bind &&
    contact > 0 &&
    (pose.clip === 'idle' || pose.clip === 'walk' || pose.clip === 'rest' || pose.clip === 'land')
  ) {
    for (const [side, target] of (['L', 'R'] as const).map(
      (s, i) => [s, pose.feet![i]!] as const,
    )) {
      const h = index(('hip' + side) as Joint);
      const k = index(('knee' + side) as Joint);
      const f = index(('foot' + side) as Joint);
      const hip = transforms[h]!.p;
      const upper = minus(rig.bones[k]!.bind, rig.bones[h]!.bind);
      const lower = minus(rig.bones[f]!.bind, rig.bones[k]!.bind);
      const goal = mix(transforms[f]!.p, target, contact);
      const pole = mix(unit(minus(transforms[k]!.p, hip)), [0, -1, 0], contact);
      const solved = solveLeg(hip, goal, Math.hypot(...upper), Math.hypot(...lower), pole);
      transforms[h] = { p: hip, r: align(upper, minus(solved.knee, hip)) };
      transforms[k] = { p: solved.knee, r: align(lower, minus(solved.foot, solved.knee)) };
      transforms[f] = { p: solved.foot, r: plantedRotation(transforms[f]!.r, contact) };
    }
  }
  return transforms;
}
/** Linear blend skinning using inverse bind translations and hierarchical joint matrices. */
/** Mood, affection and blink combine continuously rather than forcing all happy eyes shut. */
export function eyeOpenness(
  pose: Pick<RigPose, 'mood' | 'delight' | 'blinkWeight' | 'blink' | 'bind'>,
) {
  if (pose.bind) return 1;
  if (pose.blink || pose.mood === 'sleep') return 0.12;
  const base =
    pose.mood === 'tired'
      ? 0.55
      : pose.mood === 'celebrate'
        ? 0.36
        : pose.mood === 'payday'
          ? 0.52
          : pose.mood === 'vacation'
            ? 0.72
            : pose.mood === 'lunch'
              ? 0.8
              : 1;
  function clamp(value: number | undefined) {
    return Number.isFinite(value) ? Math.max(0, Math.min(1, value!)) : 0;
  }
  const delighted = base - Math.max(0, base - 0.36) * clamp(pose.delight);
  return delighted + (0.12 - delighted) * clamp(pose.blinkWeight);
}

/** Small delayed rigid rotation about the wrist grip, never a loose or stretched prop. */
function heldPropPitch(pose: RigPose, rate: number) {
  if (pose.bind) return 0;
  const time = pose.time * rate;
  const forward = Number.isFinite(pose.forwardFlight)
    ? Math.max(0, Math.min(1, pose.forwardFlight!))
    : 1;
  const rhythm = flightRhythm(time, forward);
  const pitch = (clip: Clip) => {
    const lag = Math.sin(time * 8 - 0.75) * 0.1;
    if (clip === 'fly') return forward * 0.1 + lag * rhythm.power;
    return clip === 'takeoff' ? lag : 0;
  };
  const current = pitch(pose.clip);
  const blend = Math.max(0, Math.min(1, pose.blend ?? 1));
  if (!pose.previous || blend === 1) return current;
  const before = pitch(pose.previous);
  return before + (current - before) * blend;
}

export function skinBird(rig: BirdRig, pose: RigPose, indexed = false): Mesh {
  const transforms = boneTransforms(rig, pose);
  rig.footHeights[0] = transforms[index('footL')]!.p[2];
  rig.footHeights[1] = transforms[index('footR')]!.p[2];
  const offsets = transforms.map((t, i) => sub(t.p, apply(t.r, rig.bones[i]!.bind)));
  const propPitch = rig.heldHands.length ? heldPropPitch(pose, rig.motion.flightRate) : 0;
  const held = new Map<number, { r: M; offset: V }>();
  if (propPitch) {
    const swing = rotation(propPitch, 0, 0);
    for (const joint of rig.heldHands) {
      const transform = transforms[joint]!;
      const r = mul(transform.r, swing);
      held.set(joint, { r, offset: sub(transform.p, apply(r, rig.bones[joint]!.bind)) });
    }
  }
  const eyeL = index('eyeL');
  const eyeR = index('eyeR');
  const eyeOpen = eyeOpenness(pose);
  for (let i = 0; i < rig.vertices.length; i += 1) {
    const v = rig.vertices[i]!;
    const prop = v.held ? held.get(v.a) : undefined;
    const a = prop?.r ?? transforms[v.a]!.r;
    const b = transforms[v.b]!.r;
    const oa = prop?.offset ?? offsets[v.a]!;
    const ob = offsets[v.b]!;
    const w = v.weight;
    const rigid = v.a === v.b || w === 0;
    const [x, y, bindZ] = v.p;
    const [nx, ny, bindNz] = v.n;
    const eye = v.a === eyeL || v.a === eyeR;
    const center = eye ? rig.bones[v.a]!.bind[2] : 0;
    // Scale in the eye's bind space before applying its parent rotation.
    const z = eye ? center + (bindZ - center) * eyeOpen : bindZ;
    const nz = eye ? bindNz / eyeOpen : bindNz;
    const at = i * 6;
    let lightX = 0;
    let lightY = 0;
    let lightZ = 0;
    for (let k = 0; k < 3; k += 1) {
      const j = k * 3;
      const p1 = a[j]! * x + a[j + 1]! * y + a[j + 2]! * z + oa[k]!;
      const n1 = a[j]! * nx + a[j + 1]! * ny + a[j + 2]! * nz;
      let n = n1;
      let p = p1;
      if (!rigid) {
        const p2 = b[j]! * x + b[j + 1]! * y + b[j + 2]! * z + ob[k]!;
        const n2 = b[j]! * nx + b[j + 1]! * ny + b[j + 2]! * nz;
        p += (p2 - p1) * w;
        n += (n2 - n1) * w;
      }
      rig.skinned[at + k] = p;
      if (k === 0) lightX = n;
      else if (k === 1) lightY = n;
      else lightZ = n;
    }
    const normalLength = Math.hypot(lightX, lightY, lightZ) || 1;
    const key = Math.max(0, (-lightX * 0.3 + lightY * 0.35 + lightZ * 0.8) / normalLength);
    const sky = 0.5 + 0.5 * (lightZ / normalLength);
    const bounce = Math.max(0, (lightX * 0.6 - lightY * 0.7 + lightZ * 0.2) / normalLength);
    // Palette-aware hemisphere fill and a soft backlight, without extra geometry.
    const light = 0.65 + key * 0.25 + sky * 0.07 + bounce * 0.07;
    rig.skinned[at + 3] = Math.min(1, v.c[0] * light);
    rig.skinned[at + 4] = Math.min(1, v.c[1] * (light + bounce * 0.02));
    rig.skinned[at + 5] = Math.min(1, v.c[2] * (light + bounce * 0.04));
  }
  if (indexed && rig.indices16) return rig.skinned;
  for (let i = 0; i < rig.indices.length; i += 1) {
    const at = rig.indices[i]! * 6;
    for (let k = 0; k < 6; k += 1) rig.mesh[i * 6 + k] = rig.skinned[at + k]!;
  }
  return rig.mesh;
}

/** WebGL1 can reuse the rig's shared vertices without expanding each triangle. */
export function skinBirdVertices(rig: BirdRig, pose: RigPose): Mesh {
  return skinBird(rig, pose, true);
}
