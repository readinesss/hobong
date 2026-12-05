import type { Mesh } from './world-mesh.ts';

export interface Camera3D {
  x: number;
  y: number;
  z: number;
  yaw: number;
  distance: number;
  pitch: number;
}
export interface Actor3D {
  x: number;
  y: number;
  z: number;
  heading: number;
}
export const VERTEX = `
in vec3 aPosition;
in vec3 aColor;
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
out mediump vec3 vColor;
out mediump float vDepth;
out mediump vec3 vWorld;
void main() {
  vec3 p = aPosition;
  if (uNature > 0.5) {
    float sway = smoothstep(0.35, 1.6, p.z);
    p.x += sin(uTime*1.5 + p.x*0.67 + p.y*0.53) * sway * 0.055;
    p.y += cos(uTime*1.1 + p.x*0.44) * sway * 0.032;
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
  float farPlane = 100.0;
  gl_Position = vec4(right * 1.8 / uAspect, up * 1.8,
    ((farPlane + nearPlane) * depth - 2.0 * farPlane * nearPlane) /
    (farPlane - nearPlane), depth);
  vColor = aColor;
  vDepth = depth;
  vWorld = p + uOffset;
}
`;
export const FRAGMENT = `
precision mediump float;
uniform vec3 uSky;
uniform float uNight;
uniform mediump float uTime;
uniform mediump float uActor;
uniform vec3 uActorPosition;
in mediump vec3 vColor;
in mediump float vDepth;
in mediump vec3 vWorld;
out vec4 fragmentColor;
void main() {
  vec3 light = mix(vec3(1.0, 0.98, 0.94), vec3(0.51, 0.63, 0.89), uNight);
  float fog = smoothstep(15.0, 60.0, vDepth);
  vec3 warm = mix(vColor * light, vec3(1.0,0.87,0.64)*vColor, (1.0-uNight)*0.10);
  // Water has a shallow, blue surface; highlights move without shifting collision geometry.
  if (uActor < 0.5 && vWorld.z < -0.075 && vWorld.z > -0.17 && vColor.b > vColor.r*1.19 && vColor.b > vColor.g) {
    float wave = sin(vWorld.x*6.8 + vWorld.y*4.6 + uTime*2.1) +
      sin(vWorld.y*11.5 - vWorld.x*2.4 - uTime*1.4);
    float glint = smoothstep(1.42,1.98,wave);
    warm = mix(warm, mix(vec3(0.86,0.96,0.94),vec3(0.35,0.55,0.77),uNight),glint*0.48);
  }
  // World-space fine vegetation and soil shading, not screen-space noise.
  if (uActor < 0.5 && vWorld.z > -0.045 && vWorld.z < 0.025 && vColor.g > vColor.r * 1.06 && vColor.g > vColor.b * 1.1) {
    float blades = sin(vWorld.x*49.0 + sin(vWorld.y*13.0)) * cos(vWorld.y*37.0);
    float soilPatch = sin(vWorld.x*2.3 + vWorld.y*1.7)*sin(vWorld.y*2.9);
    float detail = (0.035*blades + 0.055*soilPatch) * (1.0-smoothstep(6.0,16.0,vDepth));
    warm *= 1.0 + detail;
  }
  float radius = 0.37 + uActorPosition.z * 0.10;
  float shadow = (1.0-smoothstep(radius*0.22,radius,length(vWorld.xy-uActorPosition.xy))) *
    (1.0-uActor) * (1.0-smoothstep(0.16,0.48,vWorld.z)) * 0.28;
  fragmentColor = vec4(mix(warm*(1.0-shadow), uSky, fog * 0.92), 1.0);
}
`;

// Research-only stylized directional light, Schlick-like water sheen, and soft projected shadows.
// Not a true reflection or shadow map; all geometry and collision are unchanged.
const ENHANCED = FRAGMENT
  .replace('vec3 warm = mix(vColor * light, vec3(1.0,0.87,0.64)*vColor, (1.0-uNight)*0.10);', `
    vec3 warm = mix(vColor * light, vec3(1.0,0.87,0.64)*vColor, (1.0-uNight)*0.10);
    vec3 n = cross(dFdx(vWorld), dFdy(vWorld));
    float len = length(n);
    n = len > 0.000001 ? n / len : vec3(0.0,0.0,1.0);
    float diffuse = max(0.0, dot(n, normalize(vec3(-0.55,-0.38,0.78))));
    float skyLight = 0.5 + 0.5*n.z;
    warm *= (0.76 + 0.22*diffuse + 0.12*skyLight);
    warm += (1.0-uNight)*0.045*diffuse*vec3(1.0,0.83,0.55)*vColor;
  `)
  .replace('warm = mix(warm, mix(vec3(0.86,0.96,0.94),vec3(0.35,0.55,0.77),uNight),glint*0.48);', `
    float sheen = clamp(vDepth/32.0,0.0,1.0);
    warm = mix(warm, uSky, 0.12+0.22*sheen*sheen);
    warm = mix(warm, mix(vec3(0.98,0.98,0.83),vec3(0.35,0.55,0.77),uNight),glint*0.40);
  `)
  .replace('length(vWorld.xy-uActorPosition.xy)', 'length((vWorld.xy-uActorPosition.xy-vec2(0.28,0.20)*uActorPosition.z)*vec2(0.82,1.16))');

function shader(gl: WebGLRenderingContext, type: number, source: string): WebGLShader {
  const s = gl.createShader(type);
  if (!s) throw new Error('shader allocation');
  gl.shaderSource(s, '#version 300 es\n' + source);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    const message = gl.getShaderInfoLog(s);
    gl.deleteShader(s);
    throw new Error(message ?? 'shader compile');
  }
  return s;
}
function programOf(gl: WebGLRenderingContext, fragment = FRAGMENT): WebGLProgram {
  const v = shader(gl, gl.VERTEX_SHADER, VERTEX);
  let f: WebGLShader | undefined;
  let program: WebGLProgram | null = null;
  try {
    f = shader(gl, gl.FRAGMENT_SHADER, fragment);
    program = gl.createProgram();
    if (!program) throw new Error('program allocation');
    gl.attachShader(program, v);
    gl.attachShader(program, f);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) || 'program link');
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
  nature(mesh: Mesh): void;
  companion(mesh: Mesh): void;
  resident(mesh: Mesh): void;
  draw(camera: Camera3D, actor: Actor3D, night: boolean, time?: number, resident?: Actor3D): void;
  dispose(): void;
}
/** One terrain batch and one character batch, depth-tested in actual perspective. */
export function createWorldRenderer(canvas: HTMLCanvasElement, enhanced = false): WorldRenderer | null {
  const context = canvas.getContext('webgl2', { alpha: true, antialias: true, depth: true });
  if (!context) return null;
  const gl: WebGLRenderingContext = context;
  const program = programOf(gl, enhanced ? ENHANCED : FRAGMENT);
  const terrainBuffer = gl.createBuffer();
  const actorBuffer = gl.createBuffer();
  const natureBuffer = gl.createBuffer();
  const residentBuffer = gl.createBuffer();
  if (!terrainBuffer || !actorBuffer || !natureBuffer || !residentBuffer) {
    gl.deleteProgram(program);
    if (terrainBuffer) gl.deleteBuffer(terrainBuffer);
    if (actorBuffer) gl.deleteBuffer(actorBuffer);
    if (natureBuffer) gl.deleteBuffer(natureBuffer);
    if (residentBuffer) gl.deleteBuffer(residentBuffer);
    return null;
  }
  const position = gl.getAttribLocation(program, 'aPosition');
  const color = gl.getAttribLocation(program, 'aColor');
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
  const sky = uniform('uSky');
  const natureMode = uniform('uNature');
  const timeMode = uniform('uTime');
  const nightMode = uniform('uNight');
  let terrainCount = 0;
  let actorCount = 0;
  let natureCount = 0;
  let residentCount = 0;
  let disposed = false;
  function upload(buffer: WebGLBuffer, mesh: Mesh, dynamic = false) {
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, mesh, dynamic ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW);
    return mesh.length / 6;
  }
  function batch(buffer: WebGLBuffer, count: number) {
    if (!count) return;
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.vertexAttribPointer(position, 3, gl.FLOAT, false, 24, 0);
    gl.vertexAttribPointer(color, 3, gl.FLOAT, false, 24, 12);
    gl.drawArrays(gl.TRIANGLES, 0, count);
  }
  gl.enable(gl.DEPTH_TEST);
  gl.depthFunc(gl.LEQUAL);
  gl.useProgram(program);
  gl.enableVertexAttribArray(position);
  gl.enableVertexAttribArray(color);
  return {
    terrain(mesh) {
      if (!disposed) terrainCount = upload(terrainBuffer, mesh);
    },
    nature(mesh) {
      if (!disposed) natureCount = upload(natureBuffer, mesh);
    },
    companion(mesh) {
      if (!disposed) actorCount = upload(actorBuffer, mesh, true);
    },
    resident(mesh) {
      if (!disposed) residentCount = upload(residentBuffer, mesh, true);
    },
    draw(camera, actor, night, time = 0, resident) {
      if (disposed || gl.isContextLost()) return;
      const tint: [number, number, number] = night ? [0.13, 0.19, 0.31] : [0.62, 0.78, 0.82];
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.uniform3f(sky, ...tint);
      gl.uniform1f(nightMode, night ? 1 : 0);
      gl.uniform1f(timeMode, time % 600);
      gl.uniform3f(focus, camera.x, camera.y, camera.z);
      gl.uniform2f(angle, Math.cos(camera.yaw), Math.sin(camera.yaw));
      gl.uniform1f(distance, camera.distance);
      gl.uniform2f(pitch, Math.cos(camera.pitch), Math.sin(camera.pitch));
      gl.uniform1f(aspect, canvas.width / canvas.height);
      gl.uniform3f(actorPosition, actor.x, actor.y, actor.z);
      gl.uniform1f(actorMode, 0);
      gl.uniform3f(offset, 0, 0, 0);
      gl.uniform1f(natureMode, 0);
      batch(terrainBuffer, terrainCount);
      gl.uniform1f(natureMode, 1);
      batch(natureBuffer, natureCount);
      gl.uniform1f(natureMode, 0);
      gl.uniform1f(actorMode, 1);
      gl.uniform3f(offset, actor.x, actor.y, actor.z);
      gl.uniform2f(heading, Math.cos(actor.heading), Math.sin(actor.heading));
      batch(actorBuffer, actorCount);
      if (resident) {
        gl.uniform3f(offset, resident.x, resident.y, resident.z);
        gl.uniform2f(heading, Math.cos(resident.heading), Math.sin(resident.heading));
        batch(residentBuffer, residentCount);
      }
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      gl.deleteBuffer(terrainBuffer);
      gl.deleteBuffer(actorBuffer);
      gl.deleteBuffer(natureBuffer);
      gl.deleteBuffer(residentBuffer);
      gl.deleteProgram(program);
    },
  };
}
