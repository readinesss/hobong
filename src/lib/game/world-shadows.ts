// Fixed, world-space orthographic sunlight. Both passes use identical coordinates.
export const LIGHT_CLIP = `
vec3 lightClip(vec3 world) {
  vec3 p = world - vec3(20.0,12.0,0.0);
  return vec3(dot(vec3(0.624695,0.780869,0.0),p)/28.0,
    dot(vec3(0.666,-0.533,0.512),p)/24.0,
    -dot(vec3(-0.403,0.323,0.857),p)/32.0);
}
`;

const SIZE = 1024;
const VERTEX = `
attribute vec3 aPosition;
${LIGHT_CLIP}
void main() { gl_Position = vec4(lightClip(aPosition),1.0); }
`;
const FRAGMENT = `
precision highp float;
void main() {
  float depth = min(gl_FragCoord.z,0.99999);
  vec2 encodedDepth = fract(vec2(1.0,255.0)*depth);
  encodedDepth.x -= encodedDepth.y/255.0;
  gl_FragColor = vec4(encodedDepth,0.0,1.0);
}
`;

interface StaticShadowMap {
  texture: WebGLTexture;
  render(batches: readonly [WebGLBuffer, number][], mainAttributes: readonly number[]): void;
  dispose(): void;
}

/** Optional WebGL1 depth-color atlas, cached until static geometry changes. */
export function createStaticShadowMap(gl: WebGLRenderingContext): StaticShadowMap | undefined {
  if (
    !gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT)?.precision ||
    gl.getParameter(gl.MAX_TEXTURE_SIZE) < SIZE ||
    gl.getParameter(gl.MAX_RENDERBUFFER_SIZE) < SIZE
  )
    return undefined;
  const texture = gl.createTexture();
  const framebuffer = gl.createFramebuffer();
  const depth = gl.createRenderbuffer();
  const program = gl.createProgram();
  const vertex = gl.createShader(gl.VERTEX_SHADER);
  const fragment = gl.createShader(gl.FRAGMENT_SHADER);
  function release() {
    gl.deleteTexture(texture);
    gl.deleteFramebuffer(framebuffer);
    gl.deleteRenderbuffer(depth);
    gl.deleteProgram(program);
  }
  try {
    if (!texture || !framebuffer || !depth || !program || !vertex || !fragment)
      throw new Error('shadow allocation');
    gl.shaderSource(vertex, VERTEX);
    gl.compileShader(vertex);
    gl.shaderSource(fragment, FRAGMENT);
    gl.compileShader(fragment);
    if (!gl.getShaderParameter(vertex, gl.COMPILE_STATUS)) throw new Error('shadow vertex');
    if (!gl.getShaderParameter(fragment, gl.COMPILE_STATUS)) throw new Error('shadow fragment');
    gl.attachShader(program, vertex);
    gl.attachShader(program, fragment);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error('shadow link');
    const position = gl.getAttribLocation(program, 'aPosition');
    if (position < 0) throw new Error('shadow attribute');
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, SIZE, SIZE, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.bindRenderbuffer(gl.RENDERBUFFER, depth);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, SIZE, SIZE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE)
      throw new Error('shadow framebuffer');
    return {
      texture,
      render(batches, mainAttributes) {
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, null);
        gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
        gl.viewport(0, 0, SIZE, SIZE);
        gl.useProgram(program);
        const dither = gl.isEnabled(gl.DITHER);
        gl.disable(gl.DITHER);
        gl.clearColor(1, 0, 0, 1);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        gl.enableVertexAttribArray(position);
        for (const [buffer, count] of batches) {
          if (!count) continue;
          gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
          gl.vertexAttribPointer(position, 3, gl.FLOAT, false, 24, 0);
          gl.drawArrays(gl.TRIANGLES, 0, count);
        }
        if (!mainAttributes.includes(position)) gl.disableVertexAttribArray(position);
        if (dither) gl.enable(gl.DITHER);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      },
      dispose: release,
    };
  } catch {
    release();
    return undefined;
  } finally {
    gl.deleteShader(vertex);
    gl.deleteShader(fragment);
    gl.bindTexture(gl.TEXTURE_2D, null);
    gl.bindRenderbuffer(gl.RENDERBUFFER, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
}
