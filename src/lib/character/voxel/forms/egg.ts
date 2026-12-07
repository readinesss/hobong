/**
 * 알봉이 — 둥근 몸과 짧은 양발. 껍질 모자는 공통 장식 단계에서 붙인다.
 */
import { ellipsoid, smooth, mirrorX, cutBelow, rimFill, type Grid } from '../kit.ts';
import { headSdf, fillBody, legs, type Env } from '../parts.ts';

export function* build(g: Grid, env: Env): Generator<void, void, void> {
  const hy = env.headY;
  const head = headSdf(hy, { z: 0.4, rz: 9.4, q: 2, p: 2.2 });
  const belly = ellipsoid(24, hy + 13.5, 0, 11.8, 6.8, 9.4);
  const body = cutBelow(smooth(3, head, belly), hy + 19.5);
  const hand = ellipsoid(11.7, hy + 14.1, 1.4, 2.8, 2.2, 3.2);
  const pset = fillBody(g, env, {
    head,
    blob: body,
    bbox: [9, hy, -12, 39, hy + 20, 12],
    arms: [
      {
        sdf: mirrorX(hand),
        nsdf: smooth(3, body, mirrorX(hand)),
        bbox: [8, hy + 11, -3, 40, hy + 18, 6],
      },
    ],
  });
  for (const pi of pset) if (g.parts[pi]!.name !== 'beak') rimFill(g, pi, 3);
  yield;
  legs(g, env, { toe: 3 });
}
