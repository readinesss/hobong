interface VertexLayout {
  buffer: WebGLBuffer;
  stride: number;
  attributes: readonly [location: number, offset: number][];
}

/** Cache immutable attribute layouts on WebGL1 where the extension is available. */
export function createVertexLayouts(gl: WebGLRenderingContext, specs: readonly VertexLayout[]) {
  const ext = gl.getExtension('OES_vertex_array_object');
  if (!ext) return null;
  const objects = new Map<WebGLBuffer, WebGLVertexArrayObjectOES>();
  function dispose() {
    ext!.bindVertexArrayOES(null);
    for (const vao of objects.values()) ext!.deleteVertexArrayOES(vao);
    objects.clear();
  }
  for (const spec of specs) {
    const vao = ext.createVertexArrayOES();
    if (!vao) {
      dispose();
      return null;
    }
    objects.set(spec.buffer, vao);
    ext.bindVertexArrayOES(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, spec.buffer);
    for (const [location, offset] of spec.attributes) {
      gl.enableVertexAttribArray(location);
      gl.vertexAttribPointer(location, 3, gl.FLOAT, false, spec.stride, offset);
    }
  }
  ext.bindVertexArrayOES(null);
  return {
    bind(buffer: WebGLBuffer) {
      const vao = objects.get(buffer);
      if (!vao) throw new Error('unknown vertex layout');
      ext.bindVertexArrayOES(vao);
    },
    unbind: () => ext.bindVertexArrayOES(null),
    dispose,
  };
}
