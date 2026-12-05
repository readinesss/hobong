import * as T from 'three';
import { VERTEX, FRAGMENT } from '../../../lib/game/world-webgl.ts';

/** Experimental adapter: same shader, same mesh, same WebGL1 context; no new visual features. */
export function threeRenderer(canvas) {
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: true, depth: true, stencil: false });
  if (!gl) return null;
  const renderer = new T.WebGLRenderer({ canvas, context: gl, alpha: true, antialias: true });
  renderer.setPixelRatio(1);
  renderer.setSize(canvas.width, canvas.height, false);
  renderer.setClearColor(0x000000, 0);
  renderer.sortObjects = false;
  const scene = new T.Scene();
  const cam = new T.Camera();
  const batches = Array.from({length:4}, (_,i) => {
    const uniforms = Object.fromEntries(Object.entries({
      uFocus:[0,0,0], uOffset:[0,0,0], uAngle:[1,0], uPitch:[1,0], uHeading:[1,0],
      uNature:i===1?1:0, uTime:0, uDistance:8.8, uAspect:canvas.width/canvas.height,
      uActor:i>=2?1:0, uSky:[0.62,0.78,0.82], uNight:0, uActorPosition:[0,0,0],
    }).map(([key,value])=>[key,{value}]));
    const material = new T.RawShaderMaterial({
      vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms, glslVersion: T.GLSL3,
      side: T.DoubleSide, depthTest:true, depthWrite:true, depthFunc:T.LessEqualDepth,
      toneMapped:false, transparent:false, blending:T.NoBlending,
    });
    const object = new T.Mesh(new T.BufferGeometry(),material);
    object.frustumCulled=false;
    object.renderOrder=i;
    object.visible=false;
    scene.add(object);
    return {object,material,uniforms,buffer:null,vertices:0};
  });
  function upload(i, mesh) {
    const batch=batches[i];
    if(!batch.buffer || batch.buffer.array.length!==mesh.length) {
      batch.object.geometry.dispose();
      const geometry=new T.BufferGeometry();
      const buffer=new T.InterleavedBuffer(new Float32Array(mesh),6);
      buffer.setUsage(i>=2?T.DynamicDrawUsage:T.StaticDrawUsage);
      const pos=new T.InterleavedBufferAttribute(buffer,3,0);
      geometry.setAttribute('position',pos);
      geometry.setAttribute('aPosition',pos);
      geometry.setAttribute('aColor',new T.InterleavedBufferAttribute(buffer,3,3));
      batch.object.geometry=geometry;
      batch.buffer=buffer;
    } else {
      batch.buffer.array.set(mesh);
      batch.buffer.needsUpdate=true;
    }
    batch.vertices=mesh.length/6;
    batch.object.visible=batch.vertices>0;
  }
  return {
    terrain:mesh=>upload(0,mesh),
    nature:mesh=>upload(1,mesh),
    companion:mesh=>upload(2,mesh),
    resident:mesh=>upload(3,mesh),
    draw(camera,actor,night,time=0,resident) {
      batches.forEach((batch,i)=>{
        const u=batch.uniforms;
        const a=i===2?actor:i===3?resident:null;
        batch.object.visible=batch.vertices>0&&(i!==3||!!resident);
        u.uFocus.value=[camera.x,camera.y,camera.z];
        u.uAngle.value=[Math.cos(camera.yaw),Math.sin(camera.yaw)];
        u.uPitch.value=[Math.cos(camera.pitch),Math.sin(camera.pitch)];
        u.uDistance.value=camera.distance;
        u.uAspect.value=canvas.width/canvas.height;
        u.uActorPosition.value=[actor.x,actor.y,actor.z];
        u.uSky.value=night?[0.13,0.19,0.31]:[0.62,0.78,0.82];
        u.uNight.value=night?1:0;
        u.uTime.value=time%600;
        u.uOffset.value=a?[a.x,a.y,a.z]:[0,0,0];
        u.uHeading.value=a?[Math.cos(a.heading),Math.sin(a.heading)]:[1,0];
      });
      renderer.render(scene,cam);
      const visible=batches.filter(x=>x.object.visible);
      if(renderer.info.render.calls!==visible.length||
         renderer.info.render.triangles!==visible.reduce((sum,x)=>sum+x.vertices/3,0))
        throw Error('draw count mismatch');
    },
    dispose() {
      batches.forEach(({object,material})=>{object.geometry.dispose();material.dispose();});
      renderer.dispose();
    }
  };
}
