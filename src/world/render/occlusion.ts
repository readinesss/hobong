type Vec3 = readonly [number, number, number];
type Ray = [number, number, number, number];
const INNER = 0.82;
const OUTER = 1.16;

/** One perspective cone from the eye to the body centre; w = length (zero disables). */
export function occlusionRay(eye: Vec3, actor: Vec3, enabled: boolean): Ray {
  if (!enabled || ![...eye, ...actor].every(Number.isFinite)) return [0, 0, 0, 0];
  const x = actor[0] - eye[0];
  const y = actor[1] - eye[1];
  const z = actor[2] + 0.52 - eye[2];
  const length = Math.hypot(x, y, z);
  return length > 0.2 ? [x / length, y / length, z / length, length] : [0, 0, 0, 0];
}

/** CPU reference for the shader: 0 is clear, 1 is opaque. Supports below the feet stay solid. */
export function occlusionOpacity(point: Vec3, eye: Vec3, actor: Vec3, ray: Ray) {
  if (!ray[3] || !point.every(Number.isFinite)) return 1;
  const dx = point[0] - eye[0];
  const dy = point[1] - eye[1];
  const dz = point[2] - eye[2];
  const depth = dx * ray[0] + dy * ray[1] + dz * ray[2];
  if (depth <= 0 || depth >= ray[3] - 0.05) return 1;
  if (
    point[2] <= actor[2] + 0.03 &&
    Math.hypot(point[0] - actor[0], point[1] - actor[1]) < 0.6
  )
    return 1;
  const t = depth / ray[3];
  const radius = Math.hypot(dx - ray[0] * depth, dy - ray[1] * depth, dz - ray[2] * depth) / t;
  const u = Math.max(0, Math.min(1, (radius - INNER) / (OUTER - INNER)));
  return u * u * (3 - 2 * u);
}

/** Screen-door transparency retains normal depth testing and needs no sorted second pass. */
export const OCCLUSION_GLSL = `
uniform vec4 uOcclusionRay;
float occlusionOpacity() {
  if (uOcclusionRay.w <= 0.0 || uActor > 0.5 || uTrailAlpha < 0.99) return 1.0;
  vec3 delta = vWorld-uCameraPosition;
  float depth = dot(delta,uOcclusionRay.xyz);
  if (depth <= 0.0 || depth >= uOcclusionRay.w-0.05) return 1.0;
  vec3 local = vWorld-uActorPosition;
  if (local.z <= 0.03 && dot(local.xy,local.xy)<0.36) return 1.0;
  float t = depth/uOcclusionRay.w;
  vec3 radial = delta-uOcclusionRay.xyz*depth;
  float outer = ${OUTER.toFixed(2)}*t;
  if (dot(radial,radial)>=outer*outer) return 1.0;
  return smoothstep(${INNER.toFixed(2)}*t,outer,length(radial));
}
float occlusionThreshold() {
  vec2 p = mod(floor(gl_FragCoord.xy),4.0);
  vec2 low = mod(p,2.0);
  vec2 high = floor(p*0.5);
  float a = 2.0*mod(low.x+low.y,2.0)+low.y;
  float b = 2.0*mod(high.x+high.y,2.0)+high.y;
  return (4.0*a+b+0.5)/16.0;
}
`;
