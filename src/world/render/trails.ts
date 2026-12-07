import type { Vec } from '../../lib/game/world-leg-ik.ts';
import type { Mesh } from '../../lib/game/world-mesh.ts';

const EMPTY = new Float32Array(0);

interface Mark {
  position: Vec;
  heading: number;
  time: number;
}

export class WorldTrails {
  private feet: Mark[] = [];
  private clouds: Mark[] = [];
  private lastCloud: Vec | null = null;

  get visible() {
    return this.feet.length > 0 || this.clouds.length > 0;
  }

  clear() {
    this.feet = [];
    this.clouds = [];
    this.lastCloud = null;
  }

  foot(position: Vec, heading: number, time: number) {
    this.feet.push({ position: [...position], heading, time });
    if (this.feet.length > 64) this.feet.shift();
  }

  fly(position: Vec, heading: number, time: number) {
    if (this.lastCloud) {
      const d = Math.hypot(
        position[0] - this.lastCloud[0],
        position[1] - this.lastCloud[1],
        position[2] - this.lastCloud[2],
      );
      if (d < 0.22) return;
      if (d > 3) {
        this.lastCloud = [...position];
        return;
      }
    }
    this.lastCloud = [...position];
    this.clouds.push({ position: [...position], heading, time });
    if (this.clouds.length > 48) this.clouds.shift();
  }

  stopFlight() {
    this.lastCloud = null;
  }

  mesh(now: number): { feet: Mesh; clouds: Mesh } {
    if (!this.visible) return { feet: EMPTY, clouds: EMPTY };
    this.feet = this.feet.filter((m) => now - m.time < 18000);
    this.clouds = this.clouds.filter((m) => now - m.time < 4200);
    const feet: number[] = [];
    const clouds: number[] = [];
    for (const mark of this.feet) {
      const [x, y, z] = mark.position;
      const age = Math.max(0, (now - mark.time) / 18000);
      const scale = 1 - age * 0.6;
      const c = Math.cos(mark.heading);
      const s = Math.sin(mark.heading);
      const tone = 0.28 + age * 0.22;
      const vertex = (u: number, v: number) =>
        feet.push(
          x + (u * c + v * s) * scale,
          y + (-u * s + v * c) * scale,
          z - 0.046,
          tone,
          tone * 0.76,
          tone * 0.55,
        );
      // Three tapered toes and a heel, all on the same planted ground plane.
      for (const side of [-1, 0, 1]) {
        vertex(-0.015, -0.035);
        vertex(side * 0.052, 0.074);
        vertex(0.015, -0.035);
      }
      vertex(-0.028, -0.035);
      vertex(0, -0.07);
      vertex(0.028, -0.035);
    }
    for (const mark of this.clouds) {
      const age = Math.max(0, (now - mark.time) / 4200);
      const [x, y, z] = mark.position;
      // Expand and dissipate smoothly rather than disappearing at full size.
      const fade = Math.min(1, (1 - age) * 4);
      const radius = (0.07 + age * 0.17) * fade;
      const rise = age * 0.16;
      const c = 0.92 - age * 0.2;
      const sin = Math.sin(mark.heading);
      const cos = Math.cos(mark.heading);
      const vertex = (a: number, b: number, d: number) =>
        clouds.push(
          x + (a * cos + b * sin * 1.45) * radius,
          y + (-a * sin + b * cos * 1.45) * radius,
          z + rise + d * radius * 0.65,
          c,
          c,
          1,
        );
      for (let i = 0; i < 6; i += 1) {
        const a = (i * Math.PI) / 3;
        const b = ((i + 1) * Math.PI) / 3;
        vertex(0, 0, 0.75);
        vertex(Math.cos(a), Math.sin(a), 0);
        vertex(Math.cos(b), Math.sin(b), 0);
        vertex(0, 0, -0.75);
        vertex(Math.cos(b), Math.sin(b), 0);
        vertex(Math.cos(a), Math.sin(a), 0);
      }
    }
    return { feet: Float32Array.from(feet), clouds: Float32Array.from(clouds) };
  }
}
