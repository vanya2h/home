import { createShaderProgram } from "@/lib/shaderProgram";

/**
 * Large soft blobs of blue drifting slowly over the page colour, under still film grain, with a
 * glow that follows the pointer.
 */
const FRAGMENT_SHADER = `
precision highp float;

uniform vec2 uSize;
uniform float uTime;  // in seconds
uniform vec3 uGlow;   // position from 0 to 1, and strength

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
  // A little smaller than given, which leaves some black between the blobs
  vec2 d = (p - centre) / (radius * 0.86);
  return exp(-dot(d, d));
}

vec4 over(vec4 below, vec3 color, float alpha) {
  return vec4(color * alpha, alpha) + below * (1.0 - alpha);
}

void main() {
  vec2 uv = gl_FragCoord.xy / uSize;
  float t = uTime * 0.16;
  // Bends the blobs, so they never look like plain circles
  vec2 p = uv + 0.07 * sin(uv.yx * vec2(4.0, 5.0) + vec2(t * 1.3, -t));

  float side = smoothstep(TEXT_EDGE, SIDE_EDGE, abs(gl_FragCoord.x - 0.5 * uSize.x));
  side *= smoothstep(0.5, 1.3, length((gl_FragCoord.xy - vec2(uSize.x, 0.0)) / PRICE_AREA));
  // The pale colours are what makes light text hard to read, so they fade the most.
  float pale = mix(0.4, 1.0, side);

  vec4 c = vec4(0.0);
  c = over(c, vec3(0.10, 0.31, 0.85),
    0.90 * blob(p, vec2(0.45 + 0.20 * sin(t * 0.9), 0.80 + 0.14 * cos(t * 0.7)), vec2(0.42, 0.50)));
  c = over(c, vec3(0.15, 0.39, 0.94),
    0.70 * blob(p, vec2(0.62 + 0.16 * cos(t * 0.6), 0.18 + 0.16 * sin(t * 0.8)), vec2(0.40, 0.36)));
  c = over(c, vec3(0.23, 0.51, 0.96),
    pale * 0.60 * blob(p, vec2(0.86 + 0.12 * sin(t * 0.7 + 2.0), 0.48 + 0.18 * cos(t * 0.5)), vec2(0.28, 0.38)));
  c = over(c, vec3(0.57, 0.77, 1.00),
    pale * 0.80 * blob(p, vec2(0.16 + 0.12 * cos(t * 0.8 + 1.0), 0.26 + 0.16 * sin(t * 0.6 + 0.5)), vec2(0.26, 0.36)));

  c *= mix(0.32, 0.85, side);

  vec2 toGlow = (uv - uGlow.xy) * uSize / 320.0;
  c = over(c, vec3(0.23, 0.51, 0.96), pale * 0.22 * uGlow.z * exp(-dot(toGlow, toGlow)));

  // Grain lets more or less of the page colour through. It also hides the banding of a dark gradient.
  c *= 1.0 + (hash(gl_FragCoord.xy) - 0.5) * 0.9;
  gl_FragColor = c / max(c.a, 1.0);
}
`;

export type DriftGradientLook = {
  /** Pointer position from 0 to 1, from the bottom left. Read on every frame; null when it's away. */
  pointer: { current: { x: number; y: number } | null };
};

export function createDriftGradientRenderer(canvas: HTMLCanvasElement) {
  const program = createShaderProgram(canvas, FRAGMENT_SHADER, ["uTime", "uGlow"]);
  if (!program) return null;

  const glow = { x: 0.5, y: 0.5, strength: 0 };
  let last: number | null = null;

  return {
    dispose: program.dispose,
    draw: (time: number, { pointer }: DriftGradientLook) => {
      // The glow trails behind the pointer. While the clock stands still, so does the glow.
      const elapsed = last === null ? 0 : time - last;
      last = time;
      const target = pointer.current;
      if (target && glow.strength < 0.01) Object.assign(glow, target);
      if (target) {
        const follow = 1 - Math.exp(-elapsed / 220);
        glow.x += (target.x - glow.x) * follow;
        glow.y += (target.y - glow.y) * follow;
      }
      glow.strength += ((target ? 1 : 0) - glow.strength) * (1 - Math.exp(-elapsed / 500));

      return program.draw((gl, at) => {
        gl.uniform1f(at.uTime, time / 1000);
        gl.uniform3f(at.uGlow, glow.x, glow.y, glow.strength);
      });
    },
  };
}
