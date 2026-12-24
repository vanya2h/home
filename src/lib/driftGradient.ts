import { createShaderProgram } from "@/lib/shaderProgram";

/** Large soft blobs of plum, pink and white drifting over the page colour, under still film grain. */
const FRAGMENT_SHADER = `
precision highp float;

uniform vec2 uSize;
uniform float uTime;  // in seconds
uniform float uDark;

// The middle of the page, where the text runs, is calmer than the sides. In CSS pixels from the centre.
const float TEXT_EDGE = 380.0;
const float SIDE_EDGE = 760.0;
// So is the bottom right corner, for the ETH price.
const vec2 PRICE_AREA = vec2(260.0, 190.0);

float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}

float blob(vec2 p, vec2 centre, vec2 radius) {
  vec2 d = (p - centre) / radius;
  // A flatter middle and a quicker falloff than a plain gaussian
  return exp(-pow(dot(d, d), 1.4));
}

vec4 over(vec4 below, vec3 color, float alpha) {
  return vec4(color * alpha, alpha) + below * (1.0 - alpha);
}

void main() {
  vec2 uv = gl_FragCoord.xy / uSize;
  float t = uTime * 0.26;
  // Bends the blobs, so they never look like plain circles
  vec2 p = uv + 0.06 * sin(uv.yx * vec2(5.0, 6.0) + vec2(t * 1.3, -t));

  float side = smoothstep(TEXT_EDGE, SIDE_EDGE, abs(gl_FragCoord.x - 0.5 * uSize.x));
  side *= smoothstep(0.5, 1.3, length((gl_FragCoord.xy - vec2(uSize.x, 0.0)) / PRICE_AREA));
  // In the dark theme the pale colours are what makes light text hard to read, so they fade the most.
  float pale = mix(mix(1.0, 0.45, uDark), 1.0, side);

  vec4 c = vec4(0.0);
  // Plum
  c = over(c, mix(vec3(0.80, 0.68, 0.90), vec3(0.50, 0.22, 0.47), uDark),
    0.90 * blob(p, vec2(0.28 + 0.20 * sin(t * 0.7), 0.78 + 0.14 * cos(t * 0.9)), vec2(0.36, 0.38)));
  c = over(c, mix(vec3(0.88, 0.68, 0.86), vec3(0.58, 0.29, 0.54), uDark),
    0.80 * blob(p, vec2(0.74 + 0.18 * cos(t * 0.5), 0.24 + 0.18 * sin(t * 0.8)), vec2(0.32, 0.34)));
  // Pink
  c = over(c, mix(vec3(0.98, 0.72, 0.88), vec3(0.78, 0.48, 0.70), uDark),
    pale * 0.85 * blob(p, vec2(0.72 + 0.24 * sin(t * 0.6 + 1.0), 0.66 + 0.18 * cos(t * 0.7)), vec2(0.27, 0.32)));
  // White, which is a cool grey on the light page
  c = over(c, mix(vec3(0.80, 0.78, 0.86), vec3(0.90, 0.84, 0.89), uDark),
    pale * 0.70 * blob(p, vec2(0.22 + 0.18 * cos(t * 0.8 + 1.0), 0.28 + 0.18 * sin(t * 0.6 + 0.5)), vec2(0.22, 0.30)));

  c *= mix(mix(0.55, 0.36, uDark), 0.85, side);

  // Grain lets more or less of the page colour through. It also hides the banding of a dark gradient.
  c *= 1.0 + (hash(gl_FragCoord.xy) - 0.5) * mix(0.5, 0.9, uDark);
  gl_FragColor = c / max(c.a, 1.0);
}
`;

export type DriftGradientLook = { isDark: boolean };

export function createDriftGradientRenderer(canvas: HTMLCanvasElement) {
  const program = createShaderProgram(canvas, FRAGMENT_SHADER, ["uTime", "uDark"]);
  if (!program) return null;

  return {
    dispose: program.dispose,
    draw: (time: number, { isDark }: DriftGradientLook) =>
      program.draw((gl, at) => {
        gl.uniform1f(at.uTime, time / 1000);
        gl.uniform1f(at.uDark, isDark ? 1 : 0);
      }),
  };
}
