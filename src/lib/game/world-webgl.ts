import type { Mesh } from './world-mesh.ts';
import type { CelestialSky } from '../../world/render/celestial.ts';
import { weatherKind, type LocalWeather } from '../../world/render/weather.ts';
import { PRECIPITATION_CAPACITY, precipitationMesh } from '../../world/render/precipitation.ts';
import { OCCLUSION_GLSL, occlusionRay } from '../../world/render/occlusion.ts';
import { cloudVolumeLayers, visibleCloudRange } from '../../world/render/atmosphere.ts';
import { createVertexLayouts } from '../../world/render/vertex-layouts.ts';
import { LIGHT_CLIP, createStaticShadowMap, sunBasis } from './world-shadows.ts';
import { RAY_GLSL } from '../../world/render/ray-lighting.ts';
import { submitNatureRanges, type NatureLod } from './world-nature-lod.ts';

export interface Camera3D {
  x: number;
  y: number;
  z: number;
  yaw: number;
  distance: number;
  pitch: number;
  /** Follow-camera only; the overview keeps all scenery opaque. */
  occlusionFade?: boolean;
}
export interface Actor3D {
  x: number;
  y: number;
  z: number;
  heading: number;
}
const VERTEX = `
attribute vec3 aPosition;
attribute vec3 aColor;
uniform vec3 uFocus;
uniform vec3 uOffset;
uniform vec2 uAngle;
uniform vec2 uPitch;
uniform vec2 uHeading;
uniform float uNature;
uniform mediump float uTime;
uniform float uDistance;
uniform float uAspect;
uniform mediump float uActor;
varying vec3 vColor;
varying float vDepth;
varying mediump vec3 vWorld;
varying mediump vec3 vLight;
${LIGHT_CLIP}
void main() {
  vec3 p = aPosition;
  if (uNature > 0.5) {
    float sway = smoothstep(0.35, 1.6, p.z);
    float blades = smoothstep(0.025,0.32,p.z)*(1.0-smoothstep(0.3,0.65,p.z));
    float gust = sin(uTime*1.5 + p.x*0.67 + p.y*0.53);
    p.x += gust * (sway*0.055+blades*0.025);
    p.y += cos(uTime*1.1 + p.x*0.44) * (sway*0.032+blades*0.014);
  }
  if (uActor > 0.5) {
    p.xy = vec2(p.x * uHeading.x + p.y * uHeading.y, -p.x * uHeading.y + p.y * uHeading.x);
  }
  vec3 delta = p + uOffset - uFocus;
  float right = delta.x * uAngle.x - delta.y * uAngle.y;
  float forward = delta.x * uAngle.y + delta.y * uAngle.x;
  float up = delta.z * uPitch.x - forward * uPitch.y;
  float depth = uDistance - forward * uPitch.x - delta.z * uPitch.y;
  float nearPlane = 0.1;
  float farPlane = 150.0;
  gl_Position = vec4(right * 1.8 / uAspect, up * 1.8,
    ((farPlane + nearPlane) * depth - 2.0 * farPlane * nearPlane) /
    (farPlane - nearPlane), depth);
  vColor = aColor;
  vDepth = depth;
  vWorld = p + uOffset;
  vLight = lightClip(vWorld) * 0.5 + 0.5;
}
`;
const FRAGMENT = `
precision mediump float;
uniform vec3 uSky;
uniform float uNight;
uniform vec3 uSun;
uniform float uTwilight;
uniform mediump float uTime;
uniform mediump float uActor;
uniform vec3 uActorPosition;
uniform vec3 uCameraPosition;
uniform vec3 uResidentPosition;
uniform float uHasResident;
uniform float uQuality;
uniform float uOutdoor;
uniform sampler2D uShadowMap;
uniform float uShadowEnabled;
uniform float uTrailAlpha;
uniform float uWet;
uniform float uFog;
varying vec3 vColor;
varying float vDepth;
varying mediump vec3 vWorld;
varying mediump vec3 vLight;
${RAY_GLSL}
${OCCLUSION_GLSL}
float shadowTap(vec2 offset) {
  vec2 encodedDepth = texture2D(uShadowMap, vLight.xy + offset / 1024.0).rg;
  float depth = encodedDepth.x + encodedDepth.y / 255.0;
  return step(depth + 0.0028, vLight.z);
}
void main() {
  float occluderOpacity = occlusionOpacity();
  if (occluderOpacity < 1.0 && occluderOpacity <= occlusionThreshold()) discard;
  vec3 light = mix(vec3(1.0, 0.98, 0.94), vec3(0.51, 0.63, 0.89), uNight);
  light *= mix(vec3(1.0),vec3(1.0,0.75,0.51),uTwilight*0.62);
  float heightAir = smoothstep(5.0, 40.0, uCameraPosition.z) * uOutdoor;
  float fog = max(smoothstep(15.0, 85.0, vDepth),1.0-exp(-uFog*vDepth*0.065));
  // Depth-based aerial perspective on all tiers; angular tint only in high quality.
  float lowAir = 1.0-smoothstep(0.0,22.0,vWorld.z);
  float optical = smoothstep(10.0,85.0,vDepth)*lowAir*uOutdoor;
  vec3 scatter = uSky;
  if (uQuality > 1.5 && uOutdoor > 0.5) {
    vec3 ray = vWorld-uCameraPosition;
    float sunward = max(0.0, dot(ray/max(length(ray),0.01),uSun));
    scatter = mix(uSky,vec3(0.87,0.83,0.70),sunward*sunward*(1.0-uNight)*0.3);
  }
  fog = max(fog, heightAir * smoothstep(12.0,55.0,vDepth) * 0.52 * (1.0-uActor));
  fog = max(fog,optical*0.55*(1.0-uActor));
  vec3 warm = mix(vColor * light, vec3(1.0,0.87,0.64)*vColor, (1.0-uNight)*0.10);
  warm *= 1.0-uWet*0.18*(1.0-uActor);
  // Water has a shallow, blue surface; highlights move without shifting collision geometry.
  if (uActor < 0.5 && vWorld.z < -0.075 && vWorld.z > -0.17 && vColor.b > vColor.r*1.19 && vColor.b > vColor.g) {
    float wave = sin(vWorld.x*6.8 + vWorld.y*4.6 + uTime*2.1) +
      sin(vWorld.y*11.5 - vWorld.x*2.4 - uTime*1.4);
    float glint = smoothstep(1.42,1.98,wave);
    wave += uWet*0.7*sin(length(fract(vWorld.xy*2.7)-0.5)*32.0-uTime*15.0);
    float depthTint = 0.5 + 0.5*sin(vWorld.x*0.9 + vWorld.y*0.75);
    warm = mix(warm*0.86,warm*vec3(0.95,1.07,1.08),depthTint);
    warm = mix(warm, mix(vec3(0.86,0.96,0.94),vec3(0.35,0.55,0.77),uNight),glint*0.38);
    if (uQuality > 1.5) {
      float ripple = sin(vWorld.x*3.4 - vWorld.y*5.1 + uTime*0.7);
      // Approximate sky reflection at grazing angles; no extra texture or geometry.
      vec3 eye = uCameraPosition - vWorld;
      float facing = clamp(eye.z / max(length(eye), 0.01), 0.0, 1.0);
      float fresnel = 1.0 - facing;
      fresnel *= fresnel;
      float sheen = smoothstep(0.1,0.95,ripple) * (1.0-smoothstep(9.0,24.0,vDepth));
      vec3 reflection = mix(vec3(0.72,0.88,0.95),vec3(0.25,0.36,0.58),uNight);
      // One bounce: trace the perturbed reflection direction against actor proxies.
      if (vDepth < 18.0 && uOutdoor > 0.5) {
        vec3 normal = normalize(vec3(0.035*cos(vWorld.x*6.8+vWorld.y*4.6+uTime*2.1),
          0.04*cos(vWorld.y*11.5-vWorld.x*2.4-uTime*1.4),1.0));
        vec3 reflected = reflect(-normalize(eye), normal);
        float hit = birdRay(vWorld+normal*0.02, reflected, uActorPosition);
        if (hit > 0.0 && hit < 15.0)
          reflection = mix(reflection, vec3(0.75,0.49,0.22)*light, 0.65*(1.0-hit/20.0));
      }
      float glimmer = pow(max(0.0,ripple*0.5+wave*0.25),4.0) * (1.0-uNight);
      warm = mix(warm, reflection, 0.08 + fresnel*0.35 + sheen*0.12);
      warm += vec3(0.15,0.13,0.08)*glimmer*(1.0-smoothstep(10.0,30.0,vDepth));
    }
  }
  // World-space fine vegetation and soil shading, not screen-space noise.
  if (uQuality > 0.5 && vDepth < 16.0 && uActor < 0.5 && vWorld.z > -0.045 && vWorld.z < 0.025 && vColor.g > vColor.r * 1.06 && vColor.g > vColor.b * 1.1) {
    float blades = sin(vWorld.x*31.0 + vWorld.y*17.0 + sin(vWorld.y*13.0)) * cos(vWorld.y*23.0-vWorld.x*11.0);
    float patch = sin(vWorld.x*2.3 + vWorld.y*1.7)*sin(vWorld.y*2.9+vWorld.x*0.7);
    float detail = (0.018*blades + 0.038*patch) * (1.0-smoothstep(6.0,16.0,vDepth));
    warm *= 1.0 + detail;
  }
  // Mountain mineral colors are baked into the continuous terrain vertices.
  // Avoid repeating screen-visible bands and expensive per-fragment trigonometry.
  float radius = 0.37 + uActorPosition.z * 0.10;
  vec2 shadowDelta = vWorld.xy-uActorPosition.xy;
  float opacity = 0.28;
  if (uQuality > 1.5) {
    shadowDelta -= vec2(0.18,0.11)*uActorPosition.z;
    shadowDelta.x *= 0.8;
    opacity *= 1.0/(1.0+max(0.0,uActorPosition.z)*0.4);
    warm *= mix(1.0, 0.94+0.10*smoothstep(0.0,1.8,vWorld.z),1.0-uNight);
  }
  float shadow = 0.0;
  if (uActor < 0.5 && vWorld.z < 0.48 && uActorPosition.z < 35.0 &&
      dot(shadowDelta,shadowDelta) < radius*radius) {
    shadow = (1.0-smoothstep(radius*0.22,radius,length(shadowDelta))) *
      (1.0-smoothstep(0.16,0.48,vWorld.z)) * opacity *
      (1.0-smoothstep(8.0,35.0,uActorPosition.z));
  }
  if (uQuality > 1.5 && uHasResident > 0.5 && uActor < 0.5) {
    float neighborShadow = (1.0-smoothstep(0.09,0.34,length(vWorld.xy-uResidentPosition.xy))) *
      (1.0-smoothstep(0.16,0.48,vWorld.z)) * 0.22;
    shadow = max(shadow, neighborShadow);
  }
  // True bounded ray intersection for dynamic characters; lower tiers retain the cheap blob.
  if (uQuality > 1.5 && uOutdoor > 0.5 && uActor < 0.5 && uSun.z > 0.05 &&
      vDepth < 24.0 && uNight < 0.75) {
    vec3 origin = vWorld+vec3(0.0,0.0,0.035);
    float hit = birdRay(origin, uSun, uActorPosition);
    float neighborHit = uHasResident > 0.5 ? birdRay(origin,uSun,uResidentPosition) : -1.0;
    float occluded = max(step(0.001,hit)*(1.0-smoothstep(12.0,18.0,hit)),
      step(0.001,neighborHit)*(1.0-smoothstep(12.0,18.0,neighborHit)));
    shadow = occluded*0.43*(1.0-uNight)*(1.0-smoothstep(19.0,24.0,vDepth));
  }
  // Near-ground static sunlight is independent of the translucent cloud pass.
  if (uShadowEnabled > 0.5 && vDepth < 30.0 &&
      all(greaterThan(vLight, vec3(0.004))) && all(lessThan(vLight, vec3(0.996)))) {
    float shade = (shadowTap(vec2(-0.7,-0.7)) + shadowTap(vec2(0.7,-0.7)) +
      shadowTap(vec2(-0.7,0.7)) + shadowTap(vec2(0.7,0.7))) * 0.25;
    shade *= 1.0 - smoothstep(23.0,30.0,vDepth);
    warm *= mix(vec3(1.0),vec3(0.66,0.73,0.84),shade);
  }
  gl_FragColor = vec4(mix(warm*(1.0-shadow), scatter, fog * 0.92), uTrailAlpha);
}
`;
// Specialized passes keep expensive cloud/sky branches out of every opaque fragment.
const SKY_VERTEX = `
attribute vec3 aPosition;
uniform vec2 uAngle;
uniform vec2 uPitch;
uniform float uAspect;
varying mediump vec3 vWorld;
void main() {
  vec2 screen = aPosition.xy * vec2(uAspect,1.0)/1.8;
  vec3 forward = vec3(-uAngle.y*uPitch.x,-uAngle.x*uPitch.x,-uPitch.y);
  vec3 right = vec3(uAngle.x,-uAngle.y,0.0);
  vec3 up = vec3(-uAngle.y*uPitch.y,-uAngle.x*uPitch.y,uPitch.x);
  vWorld = forward + right*screen.x + up*screen.y;
  gl_Position = vec4(aPosition.xy,1.0,1.0);
}
`;
const SKY_FRAGMENT = `
precision mediump float;
uniform vec3 uCameraPosition;
uniform float uNight;
uniform vec3 uSun;
uniform float uTwilight;
uniform vec3 uMoon;
uniform float uMoonLit;
uniform float uCloudCover;
varying mediump vec3 vWorld;
void main() {
  vec3 ray = normalize(vWorld);
  float altitude = smoothstep(5.0,40.0,uCameraPosition.z);
  float zenith = sqrt(max(0.0,ray.z));
  vec3 horizon = mix(vec3(0.79,0.88,0.88),vec3(0.65,0.80,0.92),altitude);
  vec3 blue = mix(vec3(0.34,0.60,0.82),vec3(0.12,0.37,0.69),altitude);
  vec3 daySky = mix(horizon,blue,zenith);
  float sunward = max(0.0,dot(ray,uSun));
  daySky = mix(daySky,vec3(1.0,0.91,0.69),pow(sunward,16.0)*0.58);
  daySky = mix(daySky,vec3(1.0,0.98,0.88),(1.0-smoothstep(0.0035,0.0055,length(ray-uSun)))*step(-0.015,uSun.z));
  daySky = mix(daySky,vec3(1.0,0.43,0.19),uTwilight*pow(sunward,3.0)*(1.0-zenith)*0.78);
  vec3 nightSky = mix(vec3(0.23,0.34,0.49),vec3(0.035,0.075,0.18),zenith);
  float moon = dot(ray,uMoon);
  float moonVisible = step(-0.01,uMoon.z)*uMoonLit;
  nightSky += vec3(0.22,0.25,0.30)*pow(max(0.0,moon),32.0)*moonVisible;
  vec3 color = mix(daySky,nightSky,uNight);
  // Use angular distance, not nearly equal dot products (mediump WebGL1 precision).
  vec3 disk = (ray-uMoon*moon)/0.009;
  float radius = length(disk);
  vec3 normal = disk-uMoon*sqrt(max(0.0,1.0-radius*radius));
  float lit = smoothstep(-0.03,0.03,dot(normal,uSun));
  float diskMask = (1.0-smoothstep(0.9,1.0,radius))*step(0.0,moon)*step(-0.01,uMoon.z);
  color = mix(color,vec3(0.08,0.09,0.12)+vec3(0.85,0.85,0.72)*lit,diskMask);
  color = mix(color,vec3(0.48,0.53,0.58)*(1.0-uNight*0.68),uCloudCover*0.65);
  gl_FragColor = vec4(color,1.0);
}
`;
const CLOUD_VERTEX = `
attribute vec3 aPosition;
attribute vec3 aColor;
attribute vec3 aCloudCenter;
attribute vec3 aCloudRadii;
uniform vec3 uFocus;
uniform vec3 uOffset;
uniform vec2 uAngle;
uniform vec2 uPitch;
uniform float uDistance;
uniform float uAspect;
varying mediump vec3 vColor;
varying mediump float vDepth;
varying mediump vec3 vWorld;
varying mediump vec3 vCloudCenter;
varying mediump vec3 vCloudRadii;
void main() {
  vWorld = aPosition + uOffset;
  vCloudCenter = aCloudCenter + uOffset;
  vCloudRadii = aCloudRadii;
  vec3 delta = vWorld-uFocus;
  float right = delta.x*uAngle.x-delta.y*uAngle.y;
  float forward = delta.x*uAngle.y+delta.y*uAngle.x;
  float up = delta.z*uPitch.x-forward*uPitch.y;
  float depth = uDistance-forward*uPitch.x-delta.z*uPitch.y;
  float nearPlane = 0.1;
  float farPlane = 150.0;
  gl_Position = vec4(right*1.8/uAspect,up*1.8,
    ((farPlane+nearPlane)*depth-2.0*farPlane*nearPlane)/(farPlane-nearPlane),depth);
  vDepth = depth;
  vColor = aColor;
}
`;
const CLOUD_FRAGMENT = `
precision mediump float;
uniform vec3 uSky;
uniform float uNight;
uniform vec3 uSun;
uniform float uTwilight;
uniform float uQuality;
uniform vec3 uCameraPosition;
uniform vec3 uActorPosition;
varying mediump vec3 vColor;
varying mediump float vDepth;
varying mediump vec3 vWorld;
varying mediump vec3 vCloudCenter;
varying mediump vec3 vCloudRadii;
void main() {
  float fog = smoothstep(15.0,85.0,vDepth);
  vec3 scatter = uSky;
  if (uQuality > 1.5) {
    vec3 ray = vWorld-uCameraPosition;
    float sunward = max(0.0,dot(ray/max(length(ray),0.01),uSun));
    scatter = mix(uSky,vec3(0.87,0.83,0.70),sunward*sunward*(1.0-uNight)*0.3);
  }
  vec3 eye = uCameraPosition-vWorld;
  float distanceToEye = max(length(eye),0.01);
  float nearFade = smoothstep(0.5, 4.0, distanceToEye);
  float actorFade = smoothstep(0.6, 3.0, length(vWorld-uActorPosition));
  vec3 n = normalize(vColor*2.0-1.0);
  float facing = clamp(dot(n,eye/distanceToEye),0.0,1.0);
  // A soft optical silhouette rather than a constant-alpha transparent polygon.
  float density = smoothstep(0.06,0.82,facing);
  if (uQuality > 0.5) {
    // Integrate optical depth along the ray inside the analytic ellipsoid.
    vec3 p = (vWorld-vCloudCenter)/vCloudRadii;
    vec3 d = (-eye/distanceToEye)/vCloudRadii;
    float aa = max(dot(d,d),0.0001);
    float bb = dot(p,d);
    float cc = dot(p,p)-1.0;
    float root = sqrt(max(0.0,bb*bb-aa*cc));
    float entry = max(-distanceToEye,(-bb-root)/aa);
    float exit = (-bb+root)/aa;
    float chord = max(0.0,exit-entry);
    float extinction = 0.72;
    if (uQuality > 1.5) {
      vec3 sampleA = p+d*mix(entry,exit,0.3);
      vec3 sampleB = p+d*mix(entry,exit,0.7);
      float pockets = sin(dot(sampleA,vec3(4.2,3.1,2.7))) *
        sin(dot(sampleB,vec3(2.6,-4.1,3.3)));
      extinction *= 0.92 + pockets*0.16;
    }
    density = (1.0-exp(-chord*extinction))*smoothstep(0.0,0.15,facing);
  }
  // In a steep aerial view, retain gaps through the cloud bank to the village.
  float overhead = smoothstep(0.55,0.94,eye.z/distanceToEye);
  float aerialOpacity = mix(1.0,0.58,overhead);
  float sun = max(0.0,dot(n,uSun));
  vec3 cloud = mix(vec3(0.72,0.79,0.88),vec3(1.0,0.98,0.94),sun*0.75+0.15);
  cloud *= mix(vec3(1.0),vec3(1.0,0.66,0.45),uTwilight*sun);
  cloud = mix(cloud,cloud*vec3(0.31,0.44,0.68),uNight);
  gl_FragColor = vec4(mix(cloud,scatter,fog*0.42), nearFade*actorFade*density*0.84*aerialOpacity);
}
`;
function shader(gl: WebGLRenderingContext, type: number, source: string): WebGLShader {
  const s = gl.createShader(type);
  if (!s) throw new Error('shader allocation');
  gl.shaderSource(s, source);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    const message = gl.getShaderInfoLog(s);
    gl.deleteShader(s);
    throw new Error(message ?? 'shader compile');
  }
  return s;
}
function programOf(gl: WebGLRenderingContext, vertex: string, fragment: string): WebGLProgram {
  const v = shader(gl, gl.VERTEX_SHADER, vertex);
  let f: WebGLShader | undefined;
  let program: WebGLProgram | null = null;
  try {
    f = shader(gl, gl.FRAGMENT_SHADER, fragment);
    program = gl.createProgram();
    if (!program) throw new Error('program allocation');
    gl.attachShader(program, v);
    gl.attachShader(program, f);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error('program link');
    return program;
  } catch (error) {
    if (program) gl.deleteProgram(program);
    throw error;
  } finally {
    gl.deleteShader(v);
    if (f) gl.deleteShader(f);
  }
}
export interface WorldRenderer {
  terrain(mesh: Mesh): void;
  nature(mesh: Mesh | NatureLod): void;
  companion(mesh: Mesh, indices?: Uint16Array): void;
  resident(mesh: Mesh, indices?: Uint16Array): void;
  trails?(feet: Mesh, clouds: Mesh): void;
  draw(
    camera: Camera3D,
    actor: Actor3D,
    night: boolean,
    time?: number,
    resident?: Actor3D,
    quality?: number,
    outdoors?: boolean,
    celestial?: CelestialSky | null,
    weather?: LocalWeather | null,
  ): boolean;
  dispose(): void;
}
/** One terrain batch and one character batch, depth-tested in actual perspective. */
export function createWorldRenderer(canvas: HTMLCanvasElement): WorldRenderer | null {
  const context = canvas.getContext('webgl', { alpha: true, antialias: true, depth: true });
  if (!context) return null;
  const gl: WebGLRenderingContext = context;
  const program = programOf(gl, VERTEX, FRAGMENT);
  const extra: WebGLProgram[] = [];
  function auxiliary(vertex: string, fragment: string) {
    try {
      const p = programOf(gl, vertex, fragment);
      extra.push(p);
      return p;
    } catch (error) {
      gl.deleteProgram(program);
      for (const p of extra) gl.deleteProgram(p);
      throw error;
    }
  }
  const skyProgram = auxiliary(SKY_VERTEX, SKY_FRAGMENT);
  const cloudProgram = auxiliary(CLOUD_VERTEX, CLOUD_FRAGMENT);
  const terrainBuffer = gl.createBuffer();
  const actorBuffer = gl.createBuffer();
  const natureBuffer = gl.createBuffer();
  const residentBuffer = gl.createBuffer();
  const actorIndexBuffer = gl.createBuffer();
  const residentIndexBuffer = gl.createBuffer();
  const cloudBuffer = gl.createBuffer();
  const skyBuffer = gl.createBuffer();
  const footBuffer = gl.createBuffer();
  const trailBuffer = gl.createBuffer();
  const rainBuffer = gl.createBuffer();
  const rainScratch = new Float32Array(PRECIPITATION_CAPACITY);
  if (
    !terrainBuffer ||
    !actorBuffer ||
    !natureBuffer ||
    !residentBuffer ||
    !actorIndexBuffer ||
    !residentIndexBuffer ||
    !cloudBuffer ||
    !skyBuffer ||
    !footBuffer ||
    !trailBuffer ||
    !rainBuffer
  ) {
    gl.deleteProgram(program);
    for (const p of extra) gl.deleteProgram(p);
    if (terrainBuffer) gl.deleteBuffer(terrainBuffer);
    if (actorBuffer) gl.deleteBuffer(actorBuffer);
    if (natureBuffer) gl.deleteBuffer(natureBuffer);
    if (residentBuffer) gl.deleteBuffer(residentBuffer);
    if (actorIndexBuffer) gl.deleteBuffer(actorIndexBuffer);
    if (residentIndexBuffer) gl.deleteBuffer(residentIndexBuffer);
    if (cloudBuffer) gl.deleteBuffer(cloudBuffer);
    if (skyBuffer) gl.deleteBuffer(skyBuffer);
    if (footBuffer) gl.deleteBuffer(footBuffer);
    if (trailBuffer) gl.deleteBuffer(trailBuffer);
    if (rainBuffer) gl.deleteBuffer(rainBuffer);
    return null;
  }
  const position = gl.getAttribLocation(program, 'aPosition');
  const color = gl.getAttribLocation(program, 'aColor');
  const skyPosition = gl.getAttribLocation(skyProgram, 'aPosition');
  const cloudPosition = gl.getAttribLocation(cloudProgram, 'aPosition');
  const cloudColor = gl.getAttribLocation(cloudProgram, 'aColor');
  const cloudCenter = gl.getAttribLocation(cloudProgram, 'aCloudCenter');
  const cloudRadii = gl.getAttribLocation(cloudProgram, 'aCloudRadii');
  const skyUniform = (name: string) => gl.getUniformLocation(skyProgram, name);
  const cloudUniform = (name: string) => gl.getUniformLocation(cloudProgram, name);
  const skyPass = {
    angle: skyUniform('uAngle'),
    pitch: skyUniform('uPitch'),
    aspect: skyUniform('uAspect'),
    camera: skyUniform('uCameraPosition'),
    night: skyUniform('uNight'),
    sun: skyUniform('uSun'),
    twilight: skyUniform('uTwilight'),
    moon: skyUniform('uMoon'),
    moonLit: skyUniform('uMoonLit'),
    cloud: skyUniform('uCloudCover'),
  };
  const cloudPass = {
    focus: cloudUniform('uFocus'),
    offset: cloudUniform('uOffset'),
    angle: cloudUniform('uAngle'),
    pitch: cloudUniform('uPitch'),
    distance: cloudUniform('uDistance'),
    aspect: cloudUniform('uAspect'),
    camera: cloudUniform('uCameraPosition'),
    actor: cloudUniform('uActorPosition'),
    sky: cloudUniform('uSky'),
    night: cloudUniform('uNight'),
    sun: cloudUniform('uSun'),
    twilight: cloudUniform('uTwilight'),
    quality: cloudUniform('uQuality'),
  };
  const uniform = (name: string) => gl.getUniformLocation(program, name);
  const focus = uniform('uFocus');
  const offset = uniform('uOffset');
  const angle = uniform('uAngle');
  const distance = uniform('uDistance');
  const pitch = uniform('uPitch');
  const heading = uniform('uHeading');
  const aspect = uniform('uAspect');
  const actorMode = uniform('uActor');
  const actorPosition = uniform('uActorPosition');
  const cameraPosition = uniform('uCameraPosition');
  const occlusionMode = uniform('uOcclusionRay');
  const residentPosition = uniform('uResidentPosition');
  const hasResident = uniform('uHasResident');
  const sky = uniform('uSky');
  const natureMode = uniform('uNature');
  const timeMode = uniform('uTime');
  const nightMode = uniform('uNight');
  const sunMode = uniform('uSun');
  const twilightMode = uniform('uTwilight');
  const wetMode = uniform('uWet');
  const fogMode = uniform('uFog');
  const qualityMode = uniform('uQuality');
  const outdoorMode = uniform('uOutdoor');
  const shadowEnabled = uniform('uShadowEnabled');
  const shadowSampler = uniform('uShadowMap');
  const lightRight = uniform('uLightRight');
  const lightUp = uniform('uLightUp');
  const lightSun = uniform('uLightSun');
  let lastShadowKey = '';
  let shadowRefreshes = 0;
  let staticShadow: ReturnType<typeof createStaticShadowMap>;
  let shadowAttempted = false;
  let shadowDirty = true;
  let terrainCount = 0;
  let actorCount = 0;
  let natureCount = 0;
  let natureRanges: NatureLod['ranges'] = [];
  let nearChunks: boolean[] = [];
  let residentCount = 0;
  let actorIndices: Uint16Array | undefined;
  let residentIndices: Uint16Array | undefined;
  let footCount = 0;
  let trailCount = 0;
  const trailAlpha = uniform('uTrailAlpha');
  let disposed = false;
  const mainAttributes: [number, number][] = [
    [position, 0],
    [color, 12],
  ];
  const layouts = createVertexLayouts(gl, [
    ...[
      terrainBuffer,
      natureBuffer,
      actorBuffer,
      residentBuffer,
      footBuffer,
      trailBuffer,
      rainBuffer,
    ].map((buffer) => ({
      buffer,
      stride: 24,
      attributes: mainAttributes,
    })),
    { buffer: skyBuffer, stride: 24, attributes: [[skyPosition, 0]] },
    {
      buffer: cloudBuffer,
      stride: 48,
      attributes: [
        [cloudPosition, 0],
        [cloudColor, 12],
        [cloudCenter, 24],
        [cloudRadii, 36],
      ],
    },
  ]);
  canvas.dataset.vertexLayout = layouts ? 'vao' : 'legacy';
  function bindMain(buffer: WebGLBuffer) {
    if (layouts) layouts.bind(buffer);
    else {
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.vertexAttribPointer(position, 3, gl.FLOAT, false, 24, 0);
      gl.vertexAttribPointer(color, 3, gl.FLOAT, false, 24, 12);
    }
  }
  function upload(buffer: WebGLBuffer, mesh: Mesh, dynamic = false) {
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, mesh, dynamic ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW);
    return mesh.length / 6;
  }
  function batch(buffer: WebGLBuffer, count: number) {
    if (!count) return;
    bindMain(buffer);
    gl.drawArrays(gl.TRIANGLES, 0, count);
  }
  function uploadActor(
    buffer: WebGLBuffer,
    indexBuffer: WebGLBuffer,
    mesh: Mesh,
    indices: Uint16Array | undefined,
    previous: Uint16Array | undefined,
  ) {
    const count = upload(buffer, mesh, true);
    if (!indices) return count;
    // ELEMENT_ARRAY_BUFFER is VAO state. Bind the matching layout before changing it.
    if (indices !== previous) {
      bindMain(buffer);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indexBuffer);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
    }
    return indices.length;
  }
  function drawActor(
    buffer: WebGLBuffer,
    indexBuffer: WebGLBuffer,
    count: number,
    indices: Uint16Array | undefined,
  ) {
    if (!indices) {
      batch(buffer, count);
      return;
    }
    if (!count) return;
    bindMain(buffer);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indexBuffer);
    gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_SHORT, 0);
  }
  gl.enable(gl.DEPTH_TEST);
  gl.depthFunc(gl.LEQUAL);
  gl.useProgram(program);
  if (!layouts) {
    gl.enableVertexAttribArray(position);
    gl.enableVertexAttribArray(color);
  }
  const { mesh: volume, layers: cloudLayers } = cloudVolumeLayers();
  gl.bindBuffer(gl.ARRAY_BUFFER, cloudBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, volume, gl.STATIC_DRAW);
  const skyCount = upload(
    skyBuffer,
    Float32Array.of(-1, -1, 0, 0, 0, 0, 3, -1, 0, 0, 0, 0, -1, 3, 0, 0, 0, 0),
  );
  return {
    terrain(mesh) {
      if (!disposed) {
        terrainCount = upload(terrainBuffer, mesh);
        shadowDirty = true;
      }
    },
    nature(mesh) {
      if (!disposed) {
        if (mesh instanceof Float32Array) {
          natureCount = upload(natureBuffer, mesh);
          natureRanges = [];
        } else {
          upload(natureBuffer, mesh.mesh);
          natureCount = mesh.fullCount;
          natureRanges = mesh.ranges;
        }
        nearChunks = natureRanges.map(() => true);
        shadowDirty = true;
      }
    },
    companion(mesh, indices) {
      if (!disposed) {
        actorCount = uploadActor(actorBuffer, actorIndexBuffer, mesh, indices, actorIndices);
        actorIndices = indices;
        const mode = indices ? 'indexed' : 'expanded';
        if (canvas.dataset.actorIndexing !== mode) canvas.dataset.actorIndexing = mode;
      }
    },
    resident(mesh, indices) {
      if (!disposed) {
        residentCount = uploadActor(
          residentBuffer,
          residentIndexBuffer,
          mesh,
          indices,
          residentIndices,
        );
        residentIndices = indices;
      }
    },
    trails(feet, clouds) {
      if (!disposed) {
        if (feet.length || footCount) footCount = upload(footBuffer, feet, true);
        if (clouds.length || trailCount) trailCount = upload(trailBuffer, clouds, true);
      }
    },
    draw(
      camera,
      actor,
      night,
      time = 0,
      resident,
      quality = 1,
      outdoors = true,
      celestial,
      weather,
    ) {
      if (disposed || gl.isContextLost()) return false;
      const skyData = outdoors ? celestial : null;
      const nightMix = skyData ? 1 - skyData.daylight : night ? 1 : 0;
      const sun: [number, number, number] = skyData?.sun ?? [-0.403, 0.323, 0.857];
      const moon: [number, number, number] = skyData?.moon ?? [0.45, -0.45, 0.771];
      const twilight = skyData?.twilight ?? 0;
      const kind = weather && outdoors ? weatherKind(weather.code) : 'clear';
      const wet = kind === 'rain' || kind === 'storm' ? 1 : 0;
      const fog = kind === 'fog' ? 1 : wet ? 0.28 : 0;
      const basis = sunBasis(skyData ? sun : undefined);
      const wantsShadow =
        quality > 1.5 && nightMix < 0.75 && sun[2] > 0.08 && outdoors && actor.z < 16;
      if (lastShadowKey !== basis.key) shadowDirty = true;
      if (wantsShadow && !shadowAttempted) {
        shadowAttempted = true;
        staticShadow = createStaticShadowMap(gl);
      }
      if (wantsShadow && staticShadow && shadowDirty) {
        layouts?.unbind();
        staticShadow.render(
          [
            [terrainBuffer, terrainCount],
            [natureBuffer, natureCount],
          ],
          layouts ? [] : [position, color],
          basis,
        );
        lastShadowKey = basis.key;
        shadowRefreshes += 1;
        shadowDirty = false;
      }
      gl.useProgram(program);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, staticShadow?.texture ?? null);
      gl.uniform1i(shadowSampler, 0);
      gl.uniform3fv(lightRight, basis.right);
      gl.uniform3fv(lightUp, basis.up);
      gl.uniform3fv(lightSun, basis.sun);
      const rayState = quality > 1.5 && outdoors ? 'analytic' : 'off';
      if (canvas.dataset.rayLighting !== rayState) canvas.dataset.rayLighting = rayState;
      const refreshCount = String(shadowRefreshes);
      if (canvas.dataset.shadowRefreshes !== refreshCount)
        canvas.dataset.shadowRefreshes = refreshCount;
      const castsShadow = wantsShadow && !!staticShadow && !shadowDirty;
      gl.uniform1f(shadowEnabled, castsShadow ? 1 : 0);
      gl.uniform1f(trailAlpha, 1);
      const shadowState = wantsShadow ? (castsShadow ? 'active' : 'unavailable') : 'off';
      if (canvas.dataset.staticShadows !== shadowState) canvas.dataset.staticShadows = shadowState;
      const tint: [number, number, number] = [
        0.62 - nightMix * 0.49 + twilight * 0.14,
        0.78 - nightMix * 0.59 - twilight * 0.18,
        0.82 - nightMix * 0.51 - twilight * 0.23,
      ];
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.uniform3f(sky, ...tint);
      gl.uniform1f(nightMode, nightMix);
      gl.uniform3f(sunMode, ...sun);
      gl.uniform1f(twilightMode, twilight);
      gl.uniform1f(wetMode, wet);
      gl.uniform1f(fogMode, fog);
      gl.uniform1f(qualityMode, quality);
      gl.uniform1f(outdoorMode, outdoors ? 1 : 0);
      gl.uniform1f(timeMode, time % 600);
      gl.uniform3f(focus, camera.x, camera.y, camera.z);
      gl.uniform2f(angle, Math.cos(camera.yaw), Math.sin(camera.yaw));
      gl.uniform1f(distance, camera.distance);
      gl.uniform2f(pitch, Math.cos(camera.pitch), Math.sin(camera.pitch));
      gl.uniform1f(aspect, canvas.width / canvas.height);
      gl.uniform3f(actorPosition, actor.x, actor.y, actor.z);
      const horizontalDistance = camera.distance * Math.cos(camera.pitch);
      const cameraZ = camera.z + camera.distance * Math.sin(camera.pitch);
      const eye: [number, number, number] = [
        camera.x + horizontalDistance * Math.sin(camera.yaw),
        camera.y + horizontalDistance * Math.cos(camera.yaw),
        cameraZ,
      ];
      gl.uniform3f(cameraPosition, ...eye);
      const fade = occlusionRay(eye, [actor.x, actor.y, actor.z], !!camera.occlusionFade);
      gl.uniform4fv(occlusionMode, fade);
      const fadeMode = fade[3] ? 'depth-fade' : 'off';
      if (canvas.dataset.cameraOcclusion !== fadeMode) canvas.dataset.cameraOcclusion = fadeMode;
      const cameraRange = camera.distance.toFixed(3);
      if (canvas.dataset.cameraDistance !== cameraRange)
        canvas.dataset.cameraDistance = cameraRange;
      gl.uniform1f(hasResident, resident ? 1 : 0);
      if (resident) gl.uniform3f(residentPosition, resident.x, resident.y, resident.z);
      gl.uniform1f(actorMode, 0);
      gl.uniform3f(offset, 0, 0, 0);
      gl.uniform1f(natureMode, 0);
      batch(terrainBuffer, terrainCount);
      gl.uniform1f(natureMode, 1);
      let drawnNature: number;
      let natureCalls: number;
      if (natureRanges.length) {
        bindMain(natureBuffer);
        const submitted = submitNatureRanges(
          natureRanges,
          nearChunks,
          eye,
          camera.yaw,
          camera.pitch,
          canvas.width / canvas.height,
          quality,
          (first, count) => gl.drawArrays(gl.TRIANGLES, first, count),
        );
        drawnNature = submitted.vertices;
        natureCalls = submitted.calls;
      } else {
        batch(natureBuffer, natureCount);
        drawnNature = natureCount;
        natureCalls = natureCount ? 1 : 0;
      }
      const natureBudget = String(drawnNature / 3);
      if (canvas.dataset.natureTriangles !== natureBudget)
        canvas.dataset.natureTriangles = natureBudget;
      const callBudget = String(natureCalls);
      if (canvas.dataset.natureDrawCalls !== callBudget)
        canvas.dataset.natureDrawCalls = callBudget;
      gl.uniform1f(natureMode, 0);
      gl.uniform1f(actorMode, 1);
      gl.uniform3f(offset, actor.x, actor.y, actor.z);
      gl.uniform2f(heading, Math.cos(actor.heading), Math.sin(actor.heading));
      drawActor(actorBuffer, actorIndexBuffer, actorCount, actorIndices);
      if (resident) {
        gl.uniform3f(offset, resident.x, resident.y, resident.z);
        gl.uniform2f(heading, Math.cos(resident.heading), Math.sin(resident.heading));
        drawActor(residentBuffer, residentIndexBuffer, residentCount, residentIndices);
      }
      // Attribute enable state belongs to the context, not to individual programs.
      if (!layouts) {
        gl.disableVertexAttribArray(position);
        gl.disableVertexAttribArray(color);
      }
      if (outdoors) {
        gl.useProgram(skyProgram);
        gl.uniform2f(skyPass.angle, Math.cos(camera.yaw), Math.sin(camera.yaw));
        gl.uniform2f(skyPass.pitch, Math.cos(camera.pitch), Math.sin(camera.pitch));
        gl.uniform1f(skyPass.aspect, canvas.width / canvas.height);
        gl.uniform3f(skyPass.camera, ...eye);
        gl.uniform1f(skyPass.night, nightMix);
        gl.uniform3f(skyPass.sun, ...sun);
        gl.uniform3f(skyPass.moon, ...moon);
        gl.uniform1f(skyPass.twilight, twilight);
        gl.uniform1f(skyPass.moonLit, skyData?.moonLit ?? (night ? 1 : 0));
        gl.uniform1f(skyPass.cloud, (weather?.cloud ?? 0) / 100);
        gl.depthMask(false);
        if (layouts) layouts.bind(skyBuffer);
        else {
          gl.bindBuffer(gl.ARRAY_BUFFER, skyBuffer);
          gl.enableVertexAttribArray(skyPosition);
          gl.vertexAttribPointer(skyPosition, 3, gl.FLOAT, false, 24, 0);
        }
        gl.drawArrays(gl.TRIANGLES, 0, skyCount);
        if (!layouts) gl.disableVertexAttribArray(skyPosition);
        gl.depthMask(true);
      }
      const skyState = outdoors ? 'world' : 'off';
      if (canvas.dataset.skyMode !== skyState) canvas.dataset.skyMode = skyState;
      const cloudRange = outdoors
        ? visibleCloudRange(cloudLayers, cameraZ, camera.pitch)
        : { first: 0, count: 0 };
      const visibleClouds = cloudRange.count > 0;
      if (visibleClouds) {
        // One immutable geometry batch; slow world-space drift, no per-frame uploads.
        gl.useProgram(cloudProgram);
        gl.uniform3f(cloudPass.focus, camera.x, camera.y, camera.z);
        const driftX = Math.sin(time * 0.025) * 1.4;
        const driftY = Math.sin(time * 0.018) * 0.8;
        gl.uniform3f(cloudPass.offset, driftX, driftY, 0);
        gl.uniform2f(cloudPass.angle, Math.cos(camera.yaw), Math.sin(camera.yaw));
        gl.uniform2f(cloudPass.pitch, Math.cos(camera.pitch), Math.sin(camera.pitch));
        gl.uniform1f(cloudPass.distance, camera.distance);
        gl.uniform1f(cloudPass.aspect, canvas.width / canvas.height);
        gl.uniform3f(cloudPass.camera, ...eye);
        gl.uniform3f(cloudPass.actor, actor.x, actor.y, actor.z);
        gl.uniform3f(cloudPass.sky, ...tint);
        gl.uniform1f(cloudPass.night, nightMix);
        gl.uniform3f(cloudPass.sun, ...sun);
        gl.uniform1f(cloudPass.twilight, twilight);
        gl.uniform1f(cloudPass.quality, quality);
        gl.enable(gl.BLEND);
        gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        gl.depthMask(false);
        // Render only outward-facing surfaces to avoid double-opacity back faces.
        gl.enable(gl.CULL_FACE);
        gl.cullFace(gl.BACK);
        // The world camera's XY/Z projection reverses conventional face winding.
        gl.frontFace(gl.CW);
        if (layouts) layouts.bind(cloudBuffer);
        else {
          gl.bindBuffer(gl.ARRAY_BUFFER, cloudBuffer);
          gl.vertexAttribPointer(cloudPosition, 3, gl.FLOAT, false, 48, 0);
          gl.vertexAttribPointer(cloudColor, 3, gl.FLOAT, false, 48, 12);
          gl.enableVertexAttribArray(cloudPosition);
          gl.enableVertexAttribArray(cloudColor);
          gl.vertexAttribPointer(cloudCenter, 3, gl.FLOAT, false, 48, 24);
          gl.vertexAttribPointer(cloudRadii, 3, gl.FLOAT, false, 48, 36);
          gl.enableVertexAttribArray(cloudCenter);
          gl.enableVertexAttribArray(cloudRadii);
        }
        gl.drawArrays(gl.TRIANGLES, cloudRange.first, cloudRange.count);
        if (!layouts) {
          gl.disableVertexAttribArray(cloudCenter);
          gl.disableVertexAttribArray(cloudRadii);
          gl.disableVertexAttribArray(cloudPosition);
          gl.disableVertexAttribArray(cloudColor);
        }
        gl.frontFace(gl.CCW);
        gl.disable(gl.CULL_FACE);
        gl.depthMask(true);
        gl.disable(gl.BLEND);
      }
      const cloudTriangles = String(cloudRange.count / 3);
      if (canvas.dataset.cloudTriangles !== cloudTriangles)
        canvas.dataset.cloudTriangles = cloudTriangles;
      const volumeMode = visibleClouds ? (quality > 0.5 ? 'analytic' : 'surface') : 'off';
      if (canvas.dataset.cloudVolume !== volumeMode) canvas.dataset.cloudVolume = volumeMode;
      const cloudDraw = visibleClouds ? 'active' : 'culled';
      if (canvas.dataset.cloudDraw !== cloudDraw) canvas.dataset.cloudDraw = cloudDraw;
      const atmosphere = outdoors ? 'clouds' : 'off';
      if (canvas.dataset.atmosphere !== atmosphere) canvas.dataset.atmosphere = atmosphere;
      layouts?.unbind();
      gl.useProgram(program);
      if (!layouts) {
        gl.enableVertexAttribArray(position);
        gl.enableVertexAttribArray(color);
      }
      if (outdoors && (footCount || trailCount)) {
        gl.uniform1f(actorMode, 0);
        gl.uniform1f(natureMode, 0);
        gl.uniform3f(offset, 0, 0, 0);
        gl.enable(gl.BLEND);
        gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        gl.depthMask(false);
        gl.uniform1f(trailAlpha, 0.72);
        batch(footBuffer, footCount);
        gl.uniform1f(trailAlpha, 0.22);
        batch(trailBuffer, trailCount);
        gl.uniform1f(trailAlpha, 1);
        gl.depthMask(true);
        gl.disable(gl.BLEND);
      }
      const rain =
        outdoors && weather ? precipitationMesh(weather, actor, time, quality, rainScratch) : null;
      if (rain?.length) {
        const count = upload(rainBuffer, rain, true);
        gl.uniform1f(actorMode, 0);
        gl.uniform1f(natureMode, 0);
        gl.uniform3f(offset, 0, 0, 0);
        gl.enable(gl.BLEND);
        gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        gl.depthMask(false);
        gl.uniform1f(trailAlpha, 0.6);
        batch(rainBuffer, count);
        gl.uniform1f(trailAlpha, 1);
        gl.depthMask(true);
        gl.disable(gl.BLEND);
      }
      canvas.dataset.precipitation = String((rain?.length ?? 0) / 36);
      canvas.dataset.sunAltitude = skyData ? skyData.sunAltitude.toFixed(2) : 'preview';
      canvas.dataset.footprints = String(outdoors ? footCount / 12 : 0);
      canvas.dataset.flightTrail = String(outdoors ? trailCount / 36 : 0);
      return true;
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      layouts?.dispose();
      gl.deleteBuffer(terrainBuffer);
      gl.deleteBuffer(actorBuffer);
      gl.deleteBuffer(natureBuffer);
      gl.deleteBuffer(residentBuffer);
      gl.deleteBuffer(actorIndexBuffer);
      gl.deleteBuffer(residentIndexBuffer);
      gl.deleteBuffer(cloudBuffer);
      gl.deleteBuffer(skyBuffer);
      gl.deleteBuffer(footBuffer);
      gl.deleteBuffer(trailBuffer);
      gl.deleteBuffer(rainBuffer);
      staticShadow?.dispose();
      gl.deleteProgram(program);
      for (const p of extra) gl.deleteProgram(p);
    },
  };
}
