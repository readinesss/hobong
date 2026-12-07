/** Reference for the analytic ray/ellipsoid intersection used by the fragment shader.
 * Coordinates are relative to the ellipsoid center. A negative return means a miss.
 */
export type V3 = readonly [number, number, number];
export function rayEllipsoid(origin: V3, direction: V3, radii: V3): number {
  if (![...origin, ...direction, ...radii].every(Number.isFinite) || radii.some((r) => r <= 0))
    return -1;
  const q = origin.map((v, i) => v / radii[i]!);
  const d = direction.map((v, i) => v / radii[i]!);
  const a = d.reduce((s, v) => s + v * v, 0);
  const b = q.reduce((s, v, i) => s + v * d[i]!, 0);
  const c = q.reduce((s, v) => s + v * v, 0) - 1;
  const disc = b * b - a * c;
  if (a < 1e-9 || disc < 0) return -1;
  const near = (-b - Math.sqrt(disc)) / a;
  const far = (-b + Math.sqrt(disc)) / a;
  return near > 0.001 ? near : far > 0.001 ? far : -1;
}
export const RAY_GLSL = `
float rayEllipsoid(vec3 origin, vec3 direction, vec3 radii) {
  vec3 q = origin/radii;
  vec3 d = direction/radii;
  float a = dot(d,d);
  float b = dot(q,d);
  float c = dot(q,q)-1.0;
  float discriminant = b*b-a*c;
  if (discriminant < 0.0 || a < 0.00001) return -1.0;
  float root = sqrt(discriminant);
  float nearHit = (-b-root)/a;
  float farHit = (-b+root)/a;
  return nearHit > 0.001 ? nearHit : farHit > 0.001 ? farHit : -1.0;
}
float birdRay(vec3 origin, vec3 direction, vec3 base) {
  // Torso and head are two bounded analytic proxies; no per-frame BVH build.
  vec3 p = origin-base;
  if (dot(p.xy,p.xy)>256.0 || abs(p.z)>18.0) return -1.0;
  float body = rayEllipsoid(p-vec3(0.0,0.0,0.43), direction, vec3(0.27,0.31,0.39));
  float head = rayEllipsoid(p-vec3(0.0,0.02,0.8), direction, vec3(0.24,0.24,0.24));
  return body < 0.0 ? head : head < 0.0 ? body : min(body,head);
}
`;
