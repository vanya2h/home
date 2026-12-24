const VERTEX_SHADER = `
attribute vec2 aPosition;
void main() {
  gl_Position = vec4(aPosition, 0.0, 1.0);
}
`;

function compile(gl: WebGLRenderingContext, type: number, source: string) {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  return shader;
}

type Locations<Name extends string> = Record<Name, WebGLUniformLocation | null>;

/**
 * Sets up a fragment shader that covers the whole canvas. It must declare `uniform vec2 uSize`,
 * which is kept at the canvas size. Returns null when WebGL is unavailable or the shader doesn't
 * build on this device.
 */
export function createShaderProgram<Name extends string>(
  canvas: HTMLCanvasElement,
  fragmentShader: string,
  uniforms: readonly Name[],
) {
  const gl = canvas.getContext("webgl", { alpha: true, antialias: false, depth: false, stencil: false });
  if (!gl || gl.isContextLost()) return null;

  // Browsers cap live contexts per page, so hand it back instead of waiting for GC.
  const dispose = () => gl.getExtension("WEBGL_lose_context")?.loseContext();

  const program = gl.createProgram();
  const vertex = compile(gl, gl.VERTEX_SHADER, VERTEX_SHADER);
  const fragment = compile(gl, gl.FRAGMENT_SHADER, fragmentShader);
  if (!program || !vertex || !fragment) {
    dispose();
    return null;
  }
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.warn("Background shader failed to build", gl.getShaderInfoLog(fragment));
    dispose();
    return null;
  }
  gl.useProgram(program);

  // One triangle that covers the whole frame
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const position = gl.getAttribLocation(program, "aPosition");
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);

  const size = gl.getUniformLocation(program, "uSize");
  const at = Object.fromEntries(
    uniforms.map((name) => [name, gl.getUniformLocation(program, name)]),
  ) as Locations<Name>;

  /** Returns false when the context is gone and nothing was drawn. */
  const draw = (setUniforms: (gl: WebGLRenderingContext, at: Locations<Name>) => void) => {
    if (gl.isContextLost()) return false;
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(size, canvas.width, canvas.height);
    setUniforms(gl, at);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    return true;
  };

  return { draw, dispose };
}
