/**
 * Two kinds of program. bake(n) paints world n once onto the six faces of a
 * cube: colour with its own light in alpha, then slope with gloss in alpha.
 * DRAW reads those for every frame, so a turning planet costs two texture reads
 * a pixel and no noise.
 *
 * Each world gets a program of its own. Windows browsers hand these to
 * Direct3D, whose compiler writes every loop and call out in full; all worlds
 * in one program take it far longer than one at a time.
 */
export const VERT = `#version 300 es
out vec2 uv;
void main() {
  uv = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(uv * 2.0 - 1.0, 0.0, 1.0);
}`;

export const bake = (world: number) => `#version 300 es
#define WORLD ${world}
precision highp float;
precision highp int;
in vec2 uv;
uniform int uFace;
layout(location = 0) out vec4 outColor;
layout(location = 1) out vec4 outSlope;

float fall(float lo, float hi, float x) { return 1.0 - smoothstep(lo, hi, x); }
float hash(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.zyx + 31.32);
  return fract((p.x + p.y) * p.z);
}
vec3 hash3(vec3 p) {
  return vec3(hash(p), hash(p + 17.17), hash(p + 41.41));
}
float noise(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  vec3 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(
    mix(mix(hash(i), hash(i + vec3(1, 0, 0)), u.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), u.x), u.y),
    mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), u.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), u.x), u.y),
    u.z);
}
float fbm(vec3 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 6; i++) { v += a * noise(p); p = p.yzx * 2.03 + 11.7; a *= 0.5; }
  return v;
}
/** Sharp crests: ice cracks, branches. */
float ridge(vec3 p) {
  float v = 0.0, a = 0.55;
  for (int i = 0; i < 5; i++) { float n = 1.0 - abs(noise(p) * 2.0 - 1.0); v += a * n * n; p = p.yzx * 2.1 + 5.3; a *= 0.48; }
  return v;
}
/** Craters: a bowl with a raised lip around each scattered point. */
float craters(vec3 d, float s) {
  vec3 p = d * s, i = floor(p);
  float h = 0.0;
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) {
    vec3 c = i + vec3(x, y, z);
    vec3 r = hash3(c);
    if (r.x > 0.62) continue;
    float size = 0.16 + 0.34 * r.y * r.y;
    float q = distance(p, c + 0.2 + 0.6 * hash3(c + 7.7)) / size;
    h += (fall(1.0, 1.35, q) * 0.45 - fall(0.45, 1.02, q)) * size;
  }
  return h;
}
/** Scattered towns: bright points gathered where the ground suits them. */
float towns(vec3 d, float s, float where) {
  vec3 p = d * s, i = floor(p);
  float v = 0.0;
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) {
    vec3 c = i + vec3(x, y, z);
    vec3 r = hash3(c);
    if (r.x > where) continue;
    v += fall(0.0, 0.36, distance(p, c + r.zxy)) * (0.4 + 0.6 * r.y);
  }
  return min(v, 1.0);
}

const vec3 FIRE = vec3(0.44, 0.16, 0.884);

float height(vec3 d) {
#if WORLD == 0
  return fbm(d * 2.4) * 0.7 - ridge(d * 2.1 + fbm(d * 3.0)) * 0.35;
#elif WORLD == 1
  return fbm(d * 3.0) * 0.45 + craters(d, 2.6) * 0.8 + craters(d + 3.1, 5.5) * 0.45 + craters(d + 9.2, 11.0) * 0.24;
#elif WORLD == 2
  return max(fbm(d * 1.9 + 4.0), 0.535) * 0.8;
#elif WORLD == 3
  return fbm(d * 2.2 + fbm(d * 1.7) * 1.4) * 0.9;
#elif WORLD == 4
  return ridge(d * 2.7 + fbm(d * 2.6) * 1.1) * 0.4;
#elif WORLD == 5
  return floor(fbm(d * 1.8 + fbm(d * 1.3 + 2.0)) * 11.0) / 11.0 * 0.5;
#else
  return 0.0;
#endif
}

vec3 hex(int c) { return vec3((c >> 16) & 255, (c >> 8) & 255, c & 255) / 255.0; }

void main() {
  vec2 p = uv * 2.0 - 1.0;
  vec3 d = uFace == 0 ? vec3(1, -p.y, -p.x) : uFace == 1 ? vec3(-1, -p.y, p.x)
         : uFace == 2 ? vec3(p.x, 1, p.y) : uFace == 3 ? vec3(p.x, -1, -p.y)
         : uFace == 4 ? vec3(p.x, -p.y, 1) : vec3(-p.x, -p.y, -1);
  d = normalize(d);

  const float E = 0.009;
  float h = height(d);
  vec3 g = vec3(height(d + vec3(E, 0, 0)), height(d + vec3(0, E, 0)), height(d + vec3(0, 0, E))) - h;
  g /= E;
  const float relief = WORLD == 1 ? 0.5 : WORLD == 5 ? 0.05 : WORLD == 4 ? 0.34 : 0.17;
  vec3 n = normalize(d - relief * (g - dot(g, d) * d));

  vec3 col = vec3(0.5);
  float light = 0.0, gloss = 0.0;
  float f = fbm(d * 5.0 + 3.0);

#if WORLD == 0
  float crack = smoothstep(0.62, 0.86, ridge(d * 2.1 + fbm(d * 3.0)));
  col = mix(hex(0x9fb6d2), hex(0xf1fbfb), smoothstep(0.3, 0.62, fbm(d * 2.4)));
  col = mix(col, hex(0x4a6f9e), crack * 0.75);
  col = mix(col, vec3(1.0), smoothstep(0.62, 0.9, abs(d.y) + f * 0.22) * 0.7);
  float a = distance(d, normalize(FIRE));
  col = mix(col, hex(0x5b3a2c), fall(0.05, 0.17, a + (f - 0.5) * 0.12));
  light = exp(-a * a / 0.0016) + 0.42 * exp(-a * a / 0.02);
  gloss = 0.35 * (1.0 - crack);
#elif WORLD == 1
  col = mix(hex(0x5c6370), hex(0xc3c9d4), smoothstep(0.28, 0.7, fbm(d * 2.1 + 6.0)));
  col *= 0.86 + 0.28 * f;
  float road = abs(dot(d, normalize(vec3(0.55, 0.78, -0.3))) + 0.07 * (fbm(d * 3.0) - 0.5) - 0.05);
  light = fall(0.004, 0.02, road) * (0.55 + 0.45 * step(0.45, noise(d * 60.0)));
  light = max(light, towns(d, 13.0, 0.22) * fall(0.02, 0.2, road));
#elif WORLD == 2
  float land = fbm(d * 1.9 + 4.0);
  float shore = smoothstep(0.44, 0.545, land);
  col = mix(hex(0x0f4c5a), hex(0x2f9c98), smoothstep(0.3, 0.5, land));
  col = mix(col, hex(0x8fe0d0), shore * shore);
  float shell = 0.5 + 0.5 * sin(land * 190.0);
  float dry = smoothstep(0.545, 0.56, land);
  col = mix(col, mix(hex(0xead9c4), hex(0xfbfaf8), shell), dry);
  vec3 w = d * vec3(1.5, 2.6, 1.5);
  float cloud = smoothstep(0.5, 0.74, fbm(w + 1.8 * fbm(w * 1.4 + 9.0)));
  col = mix(col, hex(0xfbfaf8), cloud * 0.88);
  gloss = (1.0 - dry) * (1.0 - cloud);
#elif WORLD == 3
  float k = fbm(d * 2.2 + fbm(d * 1.7) * 1.4);
  col = mix(hex(0x6e2116), hex(0xeb6747), smoothstep(0.32, 0.56, k));
  col = mix(col, hex(0xf9c3a4), smoothstep(0.58, 0.74, k));
  // Drawing-paper lines: every 15 degrees.
  float lat = asin(d.y) * 12.0 / 3.14159, lon = atan(d.x, d.z) * 12.0 / 3.14159;
  vec2 q = abs(fract(vec2(lat, lon) + 0.5) - 0.5) * vec2(1.0, sqrt(max(1.0 - d.y * d.y, 0.0)));
  col = mix(col, hex(0xffe3d2), fall(0.012, 0.035, min(q.x, q.y)) * 0.34);
  light = towns(d, 17.0, 0.5) * smoothstep(0.46, 0.56, k);
#elif WORLD == 4
  float b = ridge(d * 2.7 + fbm(d * 2.6) * 1.1);
  col = mix(hex(0x1c2114), hex(0x4a4a2a), f * 1.2);
  float gilt = smoothstep(0.52, 0.72, b);
  col = mix(col, mix(hex(0xa8935a), hex(0xffeebc), smoothstep(0.66, 0.88, b)), gilt);
  light = smoothstep(0.72, 0.92, b) * 0.5;
  gloss = gilt * 0.8;
#elif WORLD == 5
  float k = floor(fbm(d * 1.8 + fbm(d * 1.3 + 2.0)) * 11.0) / 11.0;
  col = mix(hex(0x0b1030), hex(0x1c3594), smoothstep(0.26, 0.44, k));
  col = mix(col, hex(0x5773e0), smoothstep(0.44, 0.56, k));
  col = mix(col, hex(0x43b9f0), smoothstep(0.6, 0.72, k));
  light = towns(d, 9.0, 0.3) + 0.8 * towns(d, 21.0, 0.34) * smoothstep(0.45, 0.6, k);
  gloss = 0.3;
#else
  float lon = fbm(d * vec3(1.6, 5.0, 1.6) + 2.0);
  float v = fbm(vec3(d.y * 6.5 + lon * 1.5, d.y * 2.0, lon * 1.2));
  v = mix(v, fbm(d * vec3(3.0, 16.0, 3.0) + lon * 2.0), 0.4);
  float eye = distance(d, normalize(vec3(-0.35, -0.3, 0.9)));
  v = mix(v, 0.78, fall(0.12, 0.24, eye * (1.0 + 0.5 * abs(d.y + 0.3))) * 0.8);
  col = vec3(smoothstep(0.25, 0.75, v));
#endif

  outColor = vec4(clamp(col, 0.0, 1.0), clamp(light, 0.0, 1.0));
  outSlope = vec4(n * 0.5 + 0.5, gloss);
}`;

export const DRAW = `#version 300 es
precision highp float;
in vec2 uv;
uniform samplerCube uColorMap;
uniform samplerCube uSlopeMap;
uniform mat3 uTurn;     // view to planet
uniform float uSpan;    // half the picture, in planet radii
uniform float uPx;      // one pixel, in planet radii
uniform float uPane;    // top edge of the glass, in planet radii, up is positive
uniform float uFrost;   // texture level that stands for the frost
uniform float uLift;    // 0 at rest, 1 open
uniform vec3 uAir;
uniform vec3 uLight;
uniform vec4 uTint;     // colour for the banded planet; w = 1 to use it
out vec4 outColor;

const vec3 SUN = normalize(vec3(-0.62, 0.52, 0.58));

vec3 toLinear(vec3 c) { return c * c * (c * 0.305 + 0.682) + c * 0.0125; }
vec3 toScreen(vec3 c) { c = c / (1.0 + 0.18 * c); return pow(max(c, 0.0), vec3(0.4545)); }

/** Light leaving the ball at p. soft = 1 behind the glass. */
vec3 ground(vec2 p, float soft) {
  float r2 = min(dot(p, p), 0.985);
  vec3 n = vec3(p * inversesqrt(max(dot(p, p) / r2, 1.0)), sqrt(1.0 - r2));
  vec3 d = uTurn * n;
  vec4 c = soft > 0.5 ? textureLod(uColorMap, d, uFrost) : texture(uColorMap, d);
  vec4 s = soft > 0.5 ? textureLod(uSlopeMap, d, uFrost) : texture(uSlopeMap, d);
  vec3 m = normalize(s.xyz * 2.0 - 1.0);
  vec3 sun = uTurn * SUN;
  vec3 col = toLinear(c.rgb);
  if (uTint.w > 0.5) col = mix(uTint.rgb * 0.16, mix(uTint.rgb, vec3(1.0), 0.42), c.r);

  float facing = dot(n, SUN);
  float day = smoothstep(-0.12, 0.3, facing);
  float lit = max(dot(m, sun), 0.0) * day;
  vec3 v = col * (0.028 + 2.1 * lit);
  // The sun on water and gilt.
  vec3 h = normalize(sun + uTurn * vec3(0, 0, 1));
  v += toLinear(mix(uAir, vec3(1.0), 0.3)) * pow(max(dot(m, h), 0.0), 60.0) * s.a * day * 0.8;
  // Fires and towns show as the day goes.
  v += toLinear(uLight) * c.a * c.a * (0.12 + 2.6 * (1.0 - smoothstep(-0.05, 0.42, facing)));
  // Air at the edge.
  float edge = pow(1.0 - n.z, 2.6);
  v += toLinear(uAir) * edge * (0.05 + 0.85 * day);
  return v;
}

void main() {
  vec2 p = (uv * 2.0 - 1.0) * uSpan;
  float r = length(p);
  float toSun = 0.5 + 0.5 * dot(p / max(r, 1e-4), normalize(SUN.xy));

  // In the open.
  vec3 col = toScreen(ground(p, 0.0));
  float a = 1.0 - smoothstep(1.0 - uPx, 1.0 + uPx, r);
  vec4 open = vec4(col * a, a);
  float air = exp(-max(r - 1.0, 0.0) / 0.07) * toSun * toSun * (0.34 + 0.2 * uLift) * (1.0 - a);
  open += vec4(uAir * air, air * 0.55);

  // Behind the glass: the same ball out of focus, drawn here so the page
  // needs no live blur over a moving picture.
  const float B = 0.2;
  float fa = 1.0 - smoothstep(1.0 - B, 1.0 + B, r);
  fa = fa * fa * (3.0 - 2.0 * fa);
  vec3 fc = toScreen(ground(p, 1.0));
  vec4 frost = vec4(fc * fa, fa) * 0.92;

  float under = 1.0 - smoothstep(uPane - uPx, uPane + uPx, p.y);
  float fade = 1.0 - smoothstep(uSpan * 0.86, uSpan, r);
  outColor = mix(open, frost, under) * fade;
}`;
