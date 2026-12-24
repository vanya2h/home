import { createShaderProgram } from "@/lib/shaderProgram";

/** Width of one line in CSS pixels. */
export const LINE_WIDTH = 6;

/** Time a ring takes to grow from the centre to past the edges. */
export const LOOP_MS = 9000;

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

export function createShaderLinesRenderer(canvas: HTMLCanvasElement) {
  const program = createShaderProgram(canvas, FRAGMENT_SHADER, ["uPhase", "uDark", "uTextArea"]);
  if (!program) return null;

  return {
    dispose: program.dispose,
    draw: (time: number, { isDark, textLayout }: ShaderLinesLook) =>
      program.draw((gl, at) => {
        gl.uniform1f(at.uPhase, (time / LOOP_MS) % 1);
        gl.uniform1f(at.uDark, isDark ? 1 : 0);
        gl.uniform2fv(at.uTextArea, TEXT_AREAS[textLayout]);
      }),
  };
}
