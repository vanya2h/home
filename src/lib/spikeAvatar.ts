/** Everything about the character that changes from frame to frame. */
export type SpikePose = {
  /** Head turn in radians: positive looks right / up / leans right. */
  yaw: number;
  pitch: number;
  roll: number;
  /** Extra eye travel inside the face, on top of the head turn. */
  eyeX: number;
  eyeY: number;
  /** 0 is open, 1 is shut. */
  blink: number;
  /** 0 is the resting smirk, 1 is a wide open mouth. */
  mouth: number;
  /** Vertical scale; the width compensates, so the volume looks constant. */
  stretch: number;
  /** Vertical offset, in ball radii. */
  lift: number;
};

/** Also the pose in `spike-avatar.webp`, so swapping the image for the canvas doesn't show. */
export const REST_POSE: SpikePose = {
  yaw: -0.2,
  pitch: 0.02,
  roll: 0.07,
  eyeX: -0.02,
  eyeY: 0,
  blink: 0,
  mouth: 0,
  stretch: 1,
  lift: 0,
};

const VERTEX_SHADER = `
attribute vec2 aPosition;
void main() { gl_Position = vec4(aPosition, 0.0, 1.0); }
`;

const FRAGMENT_SHADER = `
precision highp float;

uniform float uSize;
uniform vec3 uTurn;    // yaw, pitch, roll
uniform vec2 uEyes;
uniform float uBlink;
uniform float uMouth;
uniform vec2 uBody;    // stretch, lift

const float CAMERA_Z = 7.0;
const float HALF_VIEW = 1.60;  // half the frame height at the ball's centre, in ball radii
const float CENTER_Y = 0.15;   // the stem makes the character taller above the ball than below it
const float SPIKE_TIP = 1.33;

mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }

float smin(float a, float b, float k) {
  float h = max(k - abs(a - b), 0.0) / k;
  return min(a, b) - h * h * k * 0.25;
}

// Only the closest spike is ever evaluated, which keeps the field cheap enough for phones.
float spikes(vec3 p) {
  p.x = abs(p.x);
  // How far along the closest spike's axis the point is
  float along = -1e3;
  // Around the silhouette
  along = max(along, dot(p, vec3(0.7030, 0.7030, -0.1070)));
  along = max(along, dot(p, vec3(0.9937, 0.0497, -0.0994)));
  along = max(along, dot(p, vec3(0.7276, -0.6791, -0.0970)));
  along = max(along, dot(p, vec3(0.0, -0.9950, 0.0995)));
  // Framing the face
  along = max(along, dot(p, vec3(0.4370, 0.7055, 0.5579)));
  // Behind, seen when the head turns
  along = max(along, dot(p, vec3(0.7071, 0.3536, -0.6124)));
  along = max(along, dot(p, vec3(0.6172, -0.2572, -0.7436)));
  along = max(along, dot(p, vec3(0.0, 0.5145, -0.8575)));
  along = max(along, dot(p, vec3(0.0, -0.6402, -0.7682)));
  float r = sqrt(max(dot(p, p) - along * along, 0.0));
  return dot(vec2(r, along - SPIKE_TIP), vec2(0.8638, 0.5039)) - 0.012;
}

float stem(vec3 p) {
  p.y -= 0.93;
  float bend = clamp(p.y, 0.0, 0.5);
  p.x += 0.42 * bend * bend;
  float flare = 0.075 + 0.035 * smoothstep(0.3, 0.5, p.y);
  p.y -= clamp(p.y, 0.0, 0.40);
  return (length(p) - flare) * 0.85;
}

// The leaf's own space: x runs from the stem to the tip, y is across, z is the thickness.
vec3 toLeaf(vec3 p) {
  p -= vec3(-0.05, 1.30, 0.02);
  p.xy = rot(0.1) * p.xy;
  p.yz = rot(-0.95) * p.yz;
  p.z += 0.42 * p.x * p.x - 0.05 - 0.35 * p.y * p.y;
  return p;
}

const float LEAF_HALF = 0.42;
float leaf(vec3 p) {
  p = toLeaf(p);
  p.x -= LEAF_HALF;
  float w = 0.23;
  float r = (LEAF_HALF * LEAF_HALF + w * w) / (2.0 * w);
  float outline = length(vec2(p.x, abs(p.y) + r - w)) - r;
  vec2 q = vec2(outline + 0.03, abs(p.z));
  return (length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - 0.03) * 0.75;
}

vec3 toBody(vec3 p) {
  p.y -= uBody.y;
  // Stretch from the bottom, so a squash lands on something.
  p.y = (p.y + 1.0) / uBody.x - 1.0;
  p.xz *= sqrt(uBody.x);
  p.xy = rot(uTurn.z) * p.xy;
  p.yz = rot(uTurn.y) * p.yz;
  p.xz = rot(uTurn.x) * p.xz;
  return p;
}

float steel(vec3 p) { return smin(length(p) - 1.0, spikes(p), 0.07); }

float map(vec3 world) {
  vec3 p = toBody(world);
  return min(steel(p), min(stem(p), leaf(p))) * 0.9;
}

vec3 normalAt(vec3 p) {
  vec2 e = vec2(1.0, -1.0) * 0.0015;
  return normalize(
    e.xyy * map(p + e.xyy) + e.yyx * map(p + e.yyx) + e.yxy * map(p + e.yxy) + e.xxx * map(p + e.xxx)
  );
}

float box(vec2 p, vec2 size, float soft) {
  vec2 d = abs(p) - size;
  return 1.0 - smoothstep(-soft, soft, max(d.x, d.y));
}

// A made-up photo studio for the metal to reflect.
vec3 studio(vec3 r) {
  vec3 c = mix(vec3(0.03, 0.03, 0.045), vec3(0.50, 0.53, 0.58), smoothstep(-0.6, 0.8, r.y));
  float horizon = (r.y + 0.08) * 4.0;
  c *= 1.0 - 0.6 * exp(-horizon * horizon);
  c += vec3(1.5, 1.52, 1.6) * box(vec2(r.x + 0.48, r.y - 0.60), vec2(0.20, 0.15), 0.12);
  c += vec3(0.62, 0.60, 0.80) * box(vec2(r.x - 0.80, r.y + 0.05), vec2(0.09, 0.45), 0.12);
  c += vec3(0.26, 0.25, 0.33) * smoothstep(-0.55, -1.0, r.y);
  return c;
}

// The face is painted on: x and y are angles from its centre.
// Returns the paint colour and how much of it covers the metal.
vec4 face(vec3 p, float px) {
  vec2 uv = vec2(atan(p.x, p.z), asin(clamp(p.y, -1.0, 1.0)));
  vec3 ink = vec3(0.020, 0.016, 0.035);

  // A bun: flat-ish bottom, narrower top. Drops its jaw when the mouth opens.
  vec2 f = uv - vec2(0.0, -0.06 - 0.05 * uMouth);
  vec2 size = vec2(0.70 - 0.10 * f.y, 0.54 + 0.05 * uMouth);
  vec2 s = abs(f) / size;
  float patchD = (pow(pow(s.x, 2.6) + pow(s.y, 2.6), 1.0 / 2.6) - 1.0) * 0.5;
  float cover = 1.0 - smoothstep(-px, px, patchD - 0.035);
  if (cover <= 0.0) return vec4(0.0);

  vec3 c = vec3(0.93, 0.90, 0.86);
  // Cheeks
  vec2 cheek = vec2(abs(f.x) - 0.45, f.y + 0.14);
  c = mix(c, vec3(0.95, 0.52, 0.56), 0.55 * exp(-dot(cheek, cheek) * 70.0));

  // Eyes: ink ovals cut by a slanted lid
  vec2 e = uv - uEyes - vec2(0.0, 0.10 + 0.05 * uMouth);
  float side = sign(e.x);
  e.x = abs(e.x) - 0.28;
  float open = 1.0 - uBlink;
  vec2 radius = vec2(0.15, mix(0.048, 0.235, open));
  float eyeD = (length(e / radius) - 1.0) * min(radius.x, radius.y);
  float lid = dot(e - vec2(0.0, 0.13 - 0.05 * uMouth), normalize(vec2(-0.42, 1.0)));
  eyeD = max(eyeD, mix(-1.0, lid, open));
  c = mix(ink, c, smoothstep(-px, px, eyeD));
  vec2 g = e - vec2(-0.045 * side, 0.035);
  float glint = (length(g) - 0.046) + (1.0 - open);
  c = mix(vec3(1.0), c, smoothstep(-px, px, glint));

  // Mouth: a lopsided smirk with one fang, opening into two rows of teeth
  vec2 m = uv - uEyes * 0.6 - vec2(0.02, -0.27 - 0.05 * uMouth);
  float show = smoothstep(0.06, 0.2, uMouth);
  float smirkY = m.y - 1.9 * m.x * m.x - 0.12 * m.x + 0.03;
  float smirk = max(abs(smirkY) - 0.03, abs(m.x) - 0.18);
  float fang = max(smirkY, -smirkY - 0.135 + 1.9 * abs(m.x - 0.085));
  vec3 closed = mix(ink, c, smoothstep(-px, px, fang - 0.024));
  closed = mix(vec3(1.0), closed, smoothstep(-px, px, fang));
  closed = mix(ink, closed, smoothstep(-px, px, smirk));

  vec2 gape = vec2(0.20 + 0.14 * uMouth, 0.03 + 0.20 * uMouth);
  float jaw = (pow(pow(abs(m.x) / gape.x, 3.0) + pow(abs(m.y) / gape.y, 3.0), 1.0 / 3.0) - 1.0) * gape.y;
  float zig = abs(fract(m.x / 0.136) - 0.5) * 2.0;
  float bite = gape.y - 0.02 - 0.125 * zig;
  float teeth = max(jaw + 0.028, bite - abs(m.y));
  vec3 inside = mix(vec3(0.62, 0.16, 0.34), ink, smoothstep(-px, px, length(m * vec2(0.7, 1.0) + vec2(0.0, gape.y)) - 0.13));
  inside = mix(vec3(1.0, 0.99, 0.96), inside, smoothstep(-px, px, teeth));
  vec3 opened = mix(inside, c, smoothstep(-px, px, jaw));
  c = mix(closed, opened, show);

  // Outline
  c = mix(c, ink, smoothstep(-px, px, patchD));
  return vec4(c, cover);
}

vec3 shade(vec3 world, vec3 rd, float px) {
  vec3 n = normalAt(world);
  vec3 p = toBody(world);
  vec3 r = reflect(rd, n);
  vec3 key = normalize(vec3(-0.55, 0.75, 0.65));
  float diffuse = max(dot(n, key), 0.0);
  float sky = 0.5 + 0.5 * n.y;
  float fresnel = pow(1.0 - max(dot(n, -rd), 0.0), 3.0);
  float ao = clamp(0.35 + 0.65 * map(world + n * 0.16) / 0.144, 0.0, 1.0);
  vec3 rim = vec3(0.52, 0.50, 0.70) * fresnel;

  float dSteel = steel(p), dStem = stem(p), dLeaf = leaf(p);
  if (dSteel < min(dStem, dLeaf)) {
    vec3 metal = vec3(0.21, 0.22, 0.25) * (0.2 + 0.3 * sky + 1.1 * diffuse) + studio(r) * 0.72;
    metal = metal * ao + rim * 0.6;
    if (length(p) > 1.03 || p.z < 0.0) return metal;
    vec4 paint = face(p, px / max(dot(n, -rd), 0.35));
    vec3 painted = paint.rgb * (0.50 + 0.18 * sky + 0.45 * diffuse) + studio(r) * 0.05 + rim * 0.2;
    return mix(metal, painted, paint.a);
  }

  float gloss = pow(max(dot(r, key), 0.0), 28.0);
  vec3 base;
  if (dStem < dLeaf) {
    base = mix(vec3(0.20, 0.10, 0.46), vec3(0.42, 0.28, 0.80), smoothstep(0.95, 1.4, p.y));
  } else {
    vec3 q = toLeaf(p);
    base = mix(vec3(0.10, 0.50, 0.30), vec3(0.42, 0.80, 0.42), smoothstep(0.0, 0.8, q.x));
    base *= 1.0 - 0.45 * (1.0 - smoothstep(0.008, 0.03, abs(q.y)));
  }
  return base * (0.42 + 0.35 * sky + 0.65 * diffuse) * mix(ao, 1.0, 0.4) + 0.65 * gloss + rim * 0.35;
}

void main() {
  vec2 ndc = gl_FragCoord.xy / uSize * 2.0 - 1.0;
  vec3 ro = vec3(0.0, CENTER_Y, CAMERA_Z);
  vec3 rd = normalize(vec3(ndc * HALF_VIEW, -CAMERA_Z));
  float cone = 2.0 * HALF_VIEW / uSize / CAMERA_Z;  // width of a pixel per unit of distance

  float t = CAMERA_Z - 2.0;
  float nearest = 1e3, nearestT = t;
  bool hit = false;
  for (int i = 0; i < 72; i++) {
    float d = map(ro + rd * t);
    float inPixels = d / (cone * t);
    if (inPixels < nearest) { nearest = inPixels; nearestT = t; }
    if (inPixels < 0.15) { hit = true; break; }
    t += d;
    if (t > CAMERA_Z + 1.8) break;
  }

  // Rays that only graze the shape get partial coverage, which is what smooths the silhouette.
  float alpha = hit ? 1.0 : 1.0 - smoothstep(0.15, 1.4, nearest);
  if (alpha <= 0.0) { gl_FragColor = vec4(0.0); return; }

  vec3 c = shade(ro + rd * nearestT, rd, cone * CAMERA_Z);
  c = pow(clamp(c, 0.0, 1.0), vec3(0.88));
  gl_FragColor = vec4(c * alpha, alpha);
}
`;

const UNIFORMS = ["uSize", "uTurn", "uEyes", "uBlink", "uMouth", "uBody"] as const;

function compile(gl: WebGLRenderingContext, type: number, source: string) {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  return shader;
}

export type SpikeRenderer = {
  /** Returns false when the context is gone and nothing was drawn. */
  draw: (pose: SpikePose) => boolean;
  dispose: () => void;
};

/** Returns null when WebGL is unavailable or the shader doesn't build on this device. */
export function createSpikeRenderer(canvas: HTMLCanvasElement): SpikeRenderer | null {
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
    console.warn("Avatar shader failed to build", gl.getShaderInfoLog(fragment));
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

  const at = Object.fromEntries(UNIFORMS.map((name) => [name, gl.getUniformLocation(program, name)])) as Record<
    (typeof UNIFORMS)[number],
    WebGLUniformLocation | null
  >;

  const draw = (pose: SpikePose) => {
    if (gl.isContextLost()) return false;
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform1f(at.uSize, canvas.width);
    gl.uniform3f(at.uTurn, pose.yaw, pose.pitch, pose.roll);
    gl.uniform2f(at.uEyes, pose.eyeX, pose.eyeY);
    gl.uniform1f(at.uBlink, pose.blink);
    gl.uniform1f(at.uMouth, pose.mouth);
    gl.uniform2f(at.uBody, pose.stretch, pose.lift);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    return true;
  };

  return { draw, dispose };
}
