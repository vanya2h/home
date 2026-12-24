/** Width of one line in CSS pixels: a third of a background grid cell, so the two line up in scale. */
export const LINE_WIDTH = 6;

const VERTEX_SHADER = `
attribute vec2 aPosition;
void main() {
  gl_Position = vec4(aPosition, 0.0, 1.0);
}
`;

/**
 * Rings of light growing from the centre, seen through a screen of vertical lines. Every line runs a
 * little ahead of or behind its neighbours, which breaks the rings up, and red, green and blue are
 * slightly out of step, which gives the edges their colour.
 *
 * One canvas pixel is one line wide and one CSS pixel tall.
 */
const FRAGMENT_SHADER = `
precision highp float;

uniform vec2 uSize;
uniform float uPhase;
uniform float uDark;
uniform vec2 uTextArea;

const float LINE_WIDTH = ${LINE_WIDTH.toFixed(1)};
const float REACH = 1.35;  // how far a ring grows, in units of the shorter side

// The lines are dimmed behind the text over them: uTextArea in the middle, and on wide screens the
// ETH price in the bottom right corner. Areas are half width and half height, in CSS pixels.
const float QUIET = 0.12;
const vec2 PRICE_AREA = vec2(190.0, 130.0);
const float PRICE_FROM_WIDTH = 768.0;

float hash(float n) {
  n = fract(n * 0.1031);
  n *= n + 33.33;
  return fract(n * (n + n));
}

float wave(float x) {
  float i = floor(x), f = fract(x);
  return mix(hash(i), hash(i + 1.0), f * f * (3.0 - 2.0 * f));
}

float ring(float distance, float phase) {
  float light = 0.0;
  for (int i = 0; i < 4; i++) {
    float age = fract(phase - float(i) * 0.016);
    // Faded at both ends of its life, so a ring never pops in or out.
    float strength = smoothstep(0.0, 0.3, age) * (1.0 - smoothstep(0.7, 1.0, age));
    float weight = 1.0 - float(i) * 0.22;
    light += strength * weight * 0.02 / (abs(distance - age * REACH) + 0.008);
  }
  return light;
}

// Two rings half a loop apart: one is forming while the other leaves, so the page is never empty.
float rings(float distance, float phase) {
  float light = ring(distance, phase) + ring(distance, phase + 0.5);
  return 1.0 - exp(-max(light - 0.3, 0.0));
}

// 0 inside the area, 1 well outside it
float outside(vec2 offset, vec2 area) {
  return smoothstep(0.75, 1.3, length(offset / area));
}

void main() {
  vec2 cell = gl_FragCoord.xy - 0.5 * uSize;
  float line = floor(cell.x) + 512.0;
  vec2 size = uSize * vec2(LINE_WIDTH, 1.0);
  vec2 position = cell * vec2(LINE_WIDTH, 1.0);

  float phase = uPhase + 0.16 * wave(line / 5.0) + 0.1 * hash(line + 71.0);
  float distance = length(position) / min(size.x, size.y);
  vec3 light = vec3(
    rings(distance, phase),
    rings(distance, phase - 0.006),
    rings(distance, phase - 0.012)
  );
  float loud = outside(position, uTextArea);
  if (size.x >= PRICE_FROM_WIDTH) loud *= outside(position - size * vec2(0.5, -0.5), PRICE_AREA);
  light *= mix(QUIET, 1.0, loud);

  // Premultiplied. Dark theme: the light itself. Light theme: the same light taken away from white.
  float alpha = max(light.r, max(light.g, light.b));
  gl_FragColor = vec4(mix(alpha - light, light, uDark), alpha);
}
`;

/** Where the page has its text, as the half width and half height of an oval in the middle. */
const TEXT_AREAS = {
  hero: [430, 250],
  // Tall enough to be a column that runs from top to bottom
  article: [540, 100_000],
} as const;

export type TextLayout = keyof typeof TEXT_AREAS;

export type ShaderLinesLook = { isDark: boolean; textLayout: TextLayout };

function compile(gl: WebGLRenderingContext, type: number, source: string) {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  return shader;
}

export type ShaderLinesRenderer = {
  /**
   * `phase` is the position in the loop, from 0 to 1. Returns false when the context is gone and
   * nothing was drawn.
   */
  draw: (phase: number, look: ShaderLinesLook) => boolean;
  dispose: () => void;
};

/** Returns null when WebGL is unavailable or the shader doesn't build on this device. */
export function createShaderLinesRenderer(canvas: HTMLCanvasElement): ShaderLinesRenderer | null {
  const gl = canvas.getContext("webgl", { alpha: true, antialias: false, depth: false, stencil: false });
  if (!gl || gl.isContextLost()) return null;

  // Browsers cap live contexts per page, so hand it back instead of waiting for GC.
  const dispose = () => gl.getExtension("WEBGL_lose_context")?.loseContext();

  const program = gl.createProgram();
  const vertex = compile(gl, gl.VERTEX_SHADER, VERTEX_SHADER);
  const fragment = compile(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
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
  const phaseAt = gl.getUniformLocation(program, "uPhase");
  const dark = gl.getUniformLocation(program, "uDark");
  const textArea = gl.getUniformLocation(program, "uTextArea");

  const draw = (phase: number, { isDark, textLayout }: ShaderLinesLook) => {
    if (gl.isContextLost()) return false;
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(size, canvas.width, canvas.height);
    gl.uniform1f(phaseAt, phase);
    gl.uniform1f(dark, isDark ? 1 : 0);
    gl.uniform2fv(textArea, TEXT_AREAS[textLayout]);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    return true;
  };

  return { draw, dispose };
}
