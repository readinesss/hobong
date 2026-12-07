import { describe, expect, it, vi } from 'vitest';
import { createVertexLayouts } from '../../src/world/render/vertex-layouts.ts';

function fixture(fail = false) {
  const first = {} as WebGLVertexArrayObjectOES;
  const second = {} as WebGLVertexArrayObjectOES;
  const create = vi.fn();
  create.mockReturnValueOnce(first).mockReturnValueOnce(fail ? null : second);
  const ext = {
    createVertexArrayOES: create,
    bindVertexArrayOES: vi.fn(),
    deleteVertexArrayOES: vi.fn(),
  };
  const gl = {
    ARRAY_BUFFER: 34962,
    FLOAT: 5126,
    getExtension: vi.fn().mockReturnValue(ext),
    bindBuffer: vi.fn(),
    enableVertexAttribArray: vi.fn(),
    vertexAttribPointer: vi.fn(),
  };
  const buffers = [{}, {}] as WebGLBuffer[];
  const attributes: [number, number][] = [];
  attributes.push([0, 0], [1, 12]);
  const specs = buffers.map((buffer) => ({ buffer, stride: 24, attributes }));
  const context = gl as unknown as WebGLRenderingContext;
  return { gl, context, ext, specs, buffers, first, second };
}

describe('optional WebGL vertex layouts', () => {
  it('sets pointers once, rebinds cached layouts and frees every object', () => {
    const f = fixture();
    const layouts = createVertexLayouts(f.context, f.specs)!;
    expect(f.gl.vertexAttribPointer).toHaveBeenCalledTimes(4);
    layouts.bind(f.buffers[0]!);
    layouts.bind(f.buffers[1]!);
    layouts.bind(f.buffers[0]!);
    expect(f.gl.vertexAttribPointer).toHaveBeenCalledTimes(4);
    layouts.unbind();
    expect(f.ext.bindVertexArrayOES).toHaveBeenLastCalledWith(null);
    layouts.dispose();
    expect(f.ext.deleteVertexArrayOES).toHaveBeenCalledTimes(2);
  });

  it('uses the legacy path when unavailable or a partial allocation fails', () => {
    const unavailable = fixture();
    unavailable.gl.getExtension.mockReturnValue(null);
    expect(createVertexLayouts(unavailable.context, unavailable.specs)).toBeNull();
    expect(unavailable.gl.vertexAttribPointer).not.toHaveBeenCalled();
    const partial = fixture(true);
    expect(createVertexLayouts(partial.context, partial.specs)).toBeNull();
    expect(partial.ext.deleteVertexArrayOES).toHaveBeenCalledWith(partial.first);
    expect(partial.ext.bindVertexArrayOES).toHaveBeenLastCalledWith(null);
  });
});
