import { newPlant, stepPlant, type FootPlant, type Vec } from '../../lib/game/world-leg-ik.ts';

export interface Gait {
  plants: [FootPlant, FootPlant];
  nextFoot: 0 | 1;
}
export function createGait(desired: [Vec, Vec]): Gait {
  return { plants: [newPlant(desired[0]), newPlant(desired[1])], nextFoot: 0 };
}
export function gaitTooFar(gait: Gait, x: number, y: number) {
  return gait.plants.some((p) => Math.hypot(p.anchor[0] - x, p.anchor[1] - y) > 0.65);
}
/** Bounded visual substeps preserve swing duration and never lift both feet at once. */
export function stepGait(
  gait: Gait,
  desired: [Vec, Vec],
  dt: number,
  landed?: (position: Vec, foot: 0 | 1) => void,
): [Vec, Vec] {
  const { plants } = gait;
  let remaining = Number.isFinite(dt) ? Math.max(0, Math.min(0.15, dt)) : 0;
  let result: [Vec, Vec];
  do {
    const step = Math.min(0.05, remaining);
    const leftWasSwinging = plants[0].swingTo !== null;
    const rightWasSwinging = plants[1].swingTo !== null;
    result = [
      stepPlant(plants[0], desired[0], step, 0.08, gait.nextFoot === 0 && !rightWasSwinging),
      stepPlant(plants[1], desired[1], step, 0.08, gait.nextFoot === 1 && !leftWasSwinging),
    ];
    if (leftWasSwinging && !plants[0].swingTo) {
      gait.nextFoot = 1;
      landed?.(plants[0].anchor, 0);
    } else if (rightWasSwinging && !plants[1].swingTo) {
      gait.nextFoot = 0;
      landed?.(plants[1].anchor, 1);
    }
    else if (!plants[0].swingTo && !plants[1].swingTo) {
      const lag = (i: 0 | 1) =>
        Math.hypot(desired[i][0] - plants[i].anchor[0], desired[i][1] - plants[i].anchor[1]);
      if (lag(gait.nextFoot === 0 ? 1 : 0) > 0.085 && lag(gait.nextFoot) <= 0.085)
        gait.nextFoot = gait.nextFoot === 0 ? 1 : 0;
    }
    remaining -= step;
  } while (remaining > 0.000001);
  return result;
}
