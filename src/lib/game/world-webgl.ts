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
  flying: boolean;
  phase: number;
  heading: number;
  moving: boolean;
}
const VERTEX = `
attribute vec3 aPosition;
attribute vec3 aColor;
uniform vec3 uFocus;
uniform vec3 uOffset;
uniform vec2 uAngle;
uniform vec2 uPitch;
uniform vec2 uHeading;
uniform float uMoving;
uniform float uDistance;
uniform float uAspect;
uniform mediump float uActor;
uniform float uFlight;
uniform float uPhase;
varying vec3 vColor;
varying float vDepth;
varying mediump vec3 vWorld;
void main() {
  vec3 p = aPosition;
  if (uActor > 0.5) {
    p.z += uFlight * sin(uPhase * 7.0) * max(0.0, abs(p.x) - 0.13) * 0.8;
    p.z += (1.0-uFlight)*uMoving*abs(sin(uPhase*9.0))*0.065;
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
const FRAGMENT = `
precision mediump float;
uniform vec3 uSky;
uniform float uNight;
uniform mediump float uActor;
uniform vec3 uActorPosition;
varying vec3 vColor;
varying float vDepth;
varying mediump vec3 vWorld;
void main() {
  vec3 light = mix(vec3(1.0, 0.98, 0.94), vec3(0.51, 0.63, 0.89), uNight);
  float fog = smoothstep(11.0, 44.0, vDepth);
  vec3 warm = mix(vColor * light, vec3(1.0,0.87,0.64)*vColor, (1.0-uNight)*0.10);
  float radius = 0.37 + uActorPosition.z * 0.10;
  float shadow = (1.0-smoothstep(radius*0.22,radius,length(vWorld.xy-uActorPosition.xy))) *
    (1.0-uActor) * (1.0-smoothstep(0.16,0.48,vWorld.z)) * 0.28;
  gl_FragColor = vec4(mix(warm*(1.0-shadow), uSky, fog * 0.86), 1.0);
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
function programOf(gl: WebGLRenderingContext): WebGLProgram {
  const v = shader(gl, gl.VERTEX_SHADER, VERTEX);
  let f: WebGLShader | undefined;
  let program: WebGLProgram | null = null;
  try {
    f = shader(gl, gl.FRAGMENT_SHADER, FRAGMENT);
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
  companion(mesh: Mesh): void;
  draw(camera: Camera3D, actor: Actor3D, night: boolean): void;
  dispose(): void;
}
/** One terrain batch and one character batch, depth-tested in actual perspective. */
export function createWorldRenderer(canvas: HTMLCanvasElement): WorldRenderer | null {
  const context = canvas.getContext('webgl', { alpha: true, antialias: true, depth: true });
  if (!context) return null;
  const gl: WebGLRenderingContext = context;
  const program = programOf(gl);
  const terrainBuffer = gl.createBuffer();
  const actorBuffer = gl.createBuffer();
  if (!terrainBuffer || !actorBuffer) {
    gl.deleteProgram(program);
    if (terrainBuffer) gl.deleteBuffer(terrainBuffer);
    if (actorBuffer) gl.deleteBuffer(actorBuffer);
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
  const moving = uniform('uMoving');
  const aspect = uniform('uAspect');
  const actorMode = uniform('uActor');
  const actorPosition = uniform('uActorPosition');
  const flight = uniform('uFlight');
  const phase = uniform('uPhase');
  const sky = uniform('uSky');
  const nightMode = uniform('uNight');
  let terrainCount = 0;
  let actorCount = 0;
  let disposed = false;
  function upload(buffer: WebGLBuffer, mesh: Mesh) {
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, mesh, gl.STATIC_DRAW);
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
    companion(mesh) {
      if (!disposed) actorCount = upload(actorBuffer, mesh);
    },
    draw(camera, actor, night) {
      if (disposed || gl.isContextLost()) return;
      const tint: [number, number, number] = night ? [0.13, 0.19, 0.31] : [0.62, 0.78, 0.82];
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.uniform3f(sky, ...tint);
      gl.uniform1f(nightMode, night ? 1 : 0);
      gl.uniform3f(focus, camera.x, camera.y, camera.z);
      gl.uniform2f(angle, Math.cos(camera.yaw), Math.sin(camera.yaw));
      gl.uniform1f(distance, camera.distance);
      gl.uniform2f(pitch, Math.cos(camera.pitch), Math.sin(camera.pitch));
      gl.uniform1f(aspect, canvas.width / canvas.height);
      gl.uniform3f(actorPosition, actor.x, actor.y, actor.z);
      gl.uniform1f(actorMode, 0);
      gl.uniform3f(offset, 0, 0, 0);
      batch(terrainBuffer, terrainCount);
      gl.uniform1f(actorMode, 1);
      gl.uniform3f(offset, actor.x, actor.y, actor.z);
      gl.uniform1f(flight, actor.flying ? 1 : 0);
      gl.uniform2f(heading, Math.cos(actor.heading), Math.sin(actor.heading));
      gl.uniform1f(moving, actor.moving ? 1 : 0);
      gl.uniform1f(phase, actor.phase);
      batch(actorBuffer, actorCount);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      gl.deleteBuffer(terrainBuffer);
      gl.deleteBuffer(actorBuffer);
      gl.deleteProgram(program);
    },
  };
}
