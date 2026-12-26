import type { Vec3 } from '../../src/years/2026/planets/turn.ts';

/** A place the surface is shaped round, and how far that reaches, in planet radii. */
export type Site = [...Vec3, number];

/**
 * How each world's surface is worked out: noise, craters, cracks, towns. Run
 * once by bake.ts, on this side; visitors get the finished maps. It is far too
 * long for a visitor's machine to build: Direct3D took a minute on an RTX 3090.
 * fine: smaller and smaller shapes, for a map with the room to hold them.
 */
export const bake = (world: number, sites: Site[] = [], fine = false) => `#version 300 es
#define WORLD ${world}
precision highp float;
precision highp int;
in vec2 uv;
uniform int uFace;
#if WORLD == 7
uniform sampler2D uChart;   // this face of the chart (chart.ts)
#endif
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
  for (int i = 0; i < ${fine ? 10 : 6}; i++) { v += a * noise(p); p = p.yzx * 2.03 + 11.7; a *= 0.5; }
  return v;
}
/** Sharp crests: ice cracks, branches. */
float ridge(vec3 p) {
  float v = 0.0, a = 0.55;
  for (int i = 0; i < ${fine ? 8 : 5}; i++) { float n = 1.0 - abs(noise(p) * 2.0 - 1.0); v += a * n * n; p = p.yzx * 2.1 + 5.3; a *= 0.48; }
  return v;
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

#define SITES ${Math.max(sites.length, 1)}
const vec4 sites[SITES] = vec4[SITES](${(sites.length ? sites : [[0, 1, 0, 0.1]]).map((p) => `vec4(${p.map((v) => v!.toFixed(5)).join(', ')})`).join(', ')});

/** Ice world: how far a place is from the nearest fire, in reaches of its warmth. */
float warmth(vec3 d) {
  float near = 9.0;
  float ragged = (fbm(d * 7.0 + 2.0) - 0.5) * 0.9 + (fbm(d * 19.0) - 0.5) * 0.35;
  for (int i = 0; i < SITES; i++) near = min(near, distance(d, sites[i].xyz) / sites[i].w);
  return near * (1.0 + ragged);
}
/** Meltwater: pools in the low ground of the thaw. */
float pool(vec3 d, float near, float bank) {
  return smoothstep(0.5 - bank, 0.54, fbm(d * 6.0 + 30.0) + 0.1 * near) * fall(0.7, 0.78 + bank, near) * smoothstep(0.16 - bank, 0.22, near);
}

/** Capital: a river that winds through the plan. bank: how far the shore slopes; its colour ends at once. */
float river(vec3 d, float bank) {
  return fall(0.012 - 0.3 * bank, 0.02 + bank, abs(fbm(d * 1.5 + 0.35 * fbm(d * 5.0) + 3.0) - 0.47));
}
/** Distance to the nearest line of a grid, in planet radii. step: degrees between lines. */
float grid(vec2 deg, float narrow, float every) {
  vec2 q = abs(fract(deg / every + 0.5) - 0.5) * every * vec2(1.0, narrow) * 0.01745;
  return min(q.x, q.y);
}

/** Highlands: ridges that branch as antlers do. */
float hills(vec3 d) {
  vec3 p = d * vec3(2.3, 2.9, 2.3) + fbm(d * 2.2) * 0.9;
  return 0.62 * ridge(p) + 0.38 * fbm(d * 3.4 + 8.0);
}
float loch(vec3 d, float bank) {
  float w = fall(0.30 - 0.3 * bank, 0.315 + bank, hills(d) + 0.12 * (fbm(d * 1.7 + 5.0) - 0.45));
  for (int i = 0; i < SITES; i++) {
    vec3 a = sites[i].xyz;
    vec3 east = normalize(cross(vec3(0, 1, 0), a));
    vec2 q = vec2(dot(d - a, east), dot(d - a, cross(a, east))) - vec2(0.05, -0.1);
    q = vec2(q.x * 0.8 + q.y * 0.6, q.y * 0.8 - q.x * 0.6);
    float far = length(q / vec2(0.2, 0.055)) + (fbm(d * 11.0) - 0.5) * 1.1;
    w = max(w, fall(0.95 - 3.0 * bank, 1.02 + 7.0 * bank, far) * step(0.0, dot(d, a)));
    // Dry ground for the house.
    w *= smoothstep(0.03, 0.036, distance(d, a));
  }
  return w;
}
vec2 degrees_(vec3 d) { return vec2(asin(d.y), atan(d.x, d.z)) * 57.29578; }
/** Where the tartan lies: the open flanks, not the tops, the glens or the poles. */
float cloth(vec3 d) {
  return smoothstep(0.44, 0.5, fbm(d * 1.6 + 15.0) + 0.12 * (fbm(d * 9.0) - 0.5)) * fall(52.0, 58.0, abs(degrees_(d).x));
}
/** The slanting ribs of a twill. */
float twill(vec3 d) {
  vec2 g = degrees_(d);
  return abs(fract((g.x + g.y) / 0.9) - 0.5) * 2.0;
}

float height(vec3 d) {
#if WORLD == 0
  float near = warmth(d);
  float snow = fbm(d * 2.4) * 0.7 - ridge(d * 2.1 + fbm(d * 3.0)) * 0.35;
  // The thaw lies lower than the snow round it, and its water is flat.
  float bed = 0.1 + fbm(d * 13.0) * 0.12 * (1.0 - pool(d, near, 0.1));
  return mix(bed, snow, smoothstep(0.78, 1.05, near));
#elif WORLD == 1
  return fbm(d * 2.0) * 0.3 - 0.022 * river(d, 0.022);
#elif WORLD == 2
  return max(fbm(d * 1.9 + 4.0), 0.535) * 0.8;
#elif WORLD == 3
  return fbm(d * 2.2 + fbm(d * 1.7) * 1.4) * 0.9;
#elif WORLD == 4
  // Hills with long glens, lochs lying flat in them, and cloth that has a weave to it.
  float w = loch(d, 0.06);
  return mix(hills(d) * 0.5 + 0.0035 * twill(d) * cloth(d), 0.12, w);
#elif WORLD == 5
  return floor(fbm(d * 1.8 + fbm(d * 1.3 + 2.0)) * 11.0) / 11.0 * 0.5;
#elif WORLD == 7
  // Torn water: streaks drawn out by the wind, with chop on them.
  return 0.5 * ridge(d * vec3(5.0, 9.0, 5.0) + 0.9 * fbm(d * 4.0)) + 0.3 * fbm(d * 24.0);
#else
  return 0.0;
#endif
}

vec3 hex(int c) { return vec3((c >> 16) & 255, (c >> 8) & 255, c & 255) / 255.0; }
/** One thread of the sett: broad green and navy, with gilt and oxblood lines. t: degrees. */
vec3 thread(float t) {
  float x = abs(fract(t / 15.0) - 0.5) * 2.0;
  vec3 c = x < 0.44 ? hex(0x2f4a38) : hex(0x22324a);
  if (x > 0.41 && x < 0.47) c = hex(0x14181c);
  if (x < 0.045) c = hex(0xb8a470);
  if (abs(x - 0.2) < 0.035) c = hex(0x7c2f2d);
  if (abs(x - 0.72) < 0.022) c = hex(0xb8a470);
  if (x > 0.95) c = hex(0xd8d2c0);
  return c;
}



void main() {
  // Past the face on each side by a 32nd of it: the margin in the map file.
  vec2 p = (uv * 2.0 - 1.0) * 1.0625;
  vec3 d = uFace == 0 ? vec3(1, -p.y, -p.x) : uFace == 1 ? vec3(-1, -p.y, p.x)
         : uFace == 2 ? vec3(p.x, 1, p.y) : uFace == 3 ? vec3(p.x, -1, -p.y)
         : uFace == 4 ? vec3(p.x, -p.y, 1) : vec3(-p.x, -p.y, -1);
  d = normalize(d);

  const float E = ${fine ? '0.0025' : '0.009'};
  float h = height(d);
  vec3 g = vec3(height(d + vec3(E, 0, 0)), height(d + vec3(0, E, 0)), height(d + vec3(0, 0, E))) - h;
  g /= E;
  const float relief =  WORLD == 7 ? 0.06 : WORLD == 5 ? 0.05 : WORLD == 4 ? 0.3 : 0.17;
  vec3 n = normalize(d - relief * (g - dot(g, d) * d));

  vec3 col = vec3(0.5);
  float light = 0.0, gloss = 0.0;
  float f = fbm(d * 5.0 + 3.0);

#if WORLD == 0
  float crack = smoothstep(0.62, 0.86, ridge(d * 2.1 + fbm(d * 3.0)));
  col = mix(hex(0x9fb6d2), hex(0xf1fbfb), smoothstep(0.3, 0.62, fbm(d * 2.4)));
  col = mix(col, hex(0x4a6f9e), crack * 0.75);
  col = mix(col, vec3(1.0), smoothstep(0.62, 0.9, abs(d.y) + f * 0.22) * 0.7);
  gloss = 0.35 * (1.0 - crack);
  // Round each fire: wet earth at the snow line, then green, then meltwater.
  float near = warmth(d);
  float thaw = fall(0.86, 1.0, near);
  float water = pool(d, near, 0.0);
  vec3 green = mix(hex(0x23402c), hex(0x74834c), smoothstep(0.35, 0.65, fbm(d * 26.0)));
  vec3 bare = mix(hex(0x4b382c), hex(0x7d6a50), f);
  vec3 open = mix(green, bare, smoothstep(0.62, 0.86, near + (f - 0.5) * 0.4));
  open = mix(open, mix(hex(0x1e8f96), hex(0x7fe0d6), smoothstep(0.35, 0.75, near)), water);
  open = mix(open, hex(0x2b1a14), fall(0.08, 0.2, near));
  col = mix(col, open, thaw);
  gloss = mix(gloss, water, thaw);
  for (int i = 0; i < SITES; i++) {
    float a = distance(d, sites[i].xyz) / sites[i].w;
    light = max(light, exp(-a * a / 0.0045) + 0.3 * exp(-a * a / 0.09));
  }
#elif WORLD == 1
  vec2 deg = vec2(asin(d.y), atan(d.x, d.z)) * 57.29578;
  float narrow = sqrt(max(1.0 - d.y * d.y, 0.0));
  float poles = smoothstep(60.0, 61.0, abs(deg.x));
  // Every square of the plan is lawn or stone, and is cut into lots.
  vec2 square = floor(deg / 10.0);
  float kind = hash(vec3(square, 3.0));
  float lot = hash(vec3(floor(deg / 2.5), 8.0));
  vec3 lawn = mix(hex(0x4c5f50), hex(0x7d8c74), 0.5 * lot + 0.5 * f);
  vec3 stone = mix(hex(0x8d929b), hex(0xd0d3d8), 0.75 * lot + 0.35 * f);
  col = mix(stone, lawn, max(step(0.8, kind), step(0.86, lot)));
  col = mix(col, hex(0xd9dbdd), fall(0.0012, 0.0032, grid(deg, narrow, 2.5)) * 0.4);
  float street = fall(0.0032, 0.0062, grid(deg, narrow, 10.0));
  col = mix(col, mix(lawn, hex(0xe8ebee), smoothstep(0.4, 0.6, f)), poles);
  street *= 1.0 - poles;
  // Broad avenues run from great square to great square.
  float avenue = 0.0;
  for (int i = 0; i < SITES; i++) {
    vec3 a = sites[i].xyz, b = sites[(i + 1) % SITES].xyz;
    float off = abs(dot(d, normalize(cross(a, b))));
    float between = step(dot(a, b), min(dot(d, a), dot(d, b)) + 0.001);
    avenue = max(avenue, fall(0.009, 0.014, off) * between);
  }
  col = mix(col, hex(0xe4e2dc), max(street * 0.7, avenue));
  float lamps = max(street * 0.45, avenue * 0.8) * step(0.4, noise(d * 110.0));
  // The river, then the squares with their long pools.
  float water = river(d, 0.0) * (1.0 - avenue);
  for (int i = 0; i < SITES; i++) {
    vec3 a = sites[i].xyz;
    vec3 east = normalize(cross(vec3(0, 1, 0), a));
    vec2 q = vec2(dot(d - a, east), dot(d - a, cross(a, east)));
    float front = step(0.0, dot(d, a));
    float mall = fall(0.055, 0.058, abs(q.x)) * fall(0.225, 0.228, abs(q.y + 0.13)) * front;
    float round_ = fall(0.085, 0.088, length(q)) * front;
    float pool = fall(0.016, 0.018, abs(q.x)) * fall(0.095, 0.097, abs(q.y + 0.215)) * front;
    float edge = fall(0.021, 0.023, abs(q.x)) * fall(0.1, 0.102, abs(q.y + 0.215)) * front;
    col = mix(col, lawn * 1.05, mall);
    col = mix(col, mix(hex(0xd8d6d0), hex(0xf3f1ea), step(0.5, fract(length(q) * 40.0))), round_);
    col = mix(col, hex(0xe9e6dd), edge);
    lamps = max(lamps * (1.0 - max(mall, round_)), (edge - pool) * 0.5 * step(0.5, fract(q.y * 60.0)));
    water = max(water * (1.0 - max(mall, round_)), pool);
  }
  col = mix(col, mix(hex(0x24455e), hex(0x4d7f99), f), water);
  light = max(lamps, towns(d, 24.0, 0.2) * 0.5 * (1.0 - poles)) * (1.0 - water);
  gloss = water;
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
  float top = hills(d);
  float water = loch(d, 0.0);
  // Heather, moss and bracken on the moor; stone and old snow on the tops.
  vec3 moor = mix(hex(0x4a5a34), hex(0x7a6a3c), smoothstep(0.35, 0.65, fbm(d * 6.0 + 2.0)));
  moor = mix(moor, hex(0x7d5474), smoothstep(0.5, 0.62, fbm(d * 4.2 + 21.0)) * 0.8);
  moor *= 0.75 + 0.5 * fbm(d * 30.0);
  col = moor;
  vec2 at = degrees_(d);
  vec3 warp = thread(at.y), weft = thread(at.x + 4.0);
  vec3 woven = mix(warp, weft, smoothstep(0.35, 0.65, twill(d))) * (0.82 + 0.36 * f);
  col = mix(col, woven * 1.15, cloth(d) * 0.92);
  float stone = smoothstep(0.6, 0.68, top + 0.1 * (f - 0.5));
  col = mix(col, mix(hex(0x5d5c58), hex(0x8f8d86), f), stone);
  col = mix(col, hex(0xeef1f2), smoothstep(0.69, 0.75, top + 0.12 * (f - 0.5) + 0.16 * smoothstep(0.75, 1.0, abs(d.y))));
  col = mix(col, mix(hex(0x14262e), hex(0x35525c), f), water);
  light = towns(d, 15.0, 0.12) * (1.0 - water) * (1.0 - stone) * 0.8;
  gloss = water;
#elif WORLD == 5
  float k = floor(fbm(d * 1.8 + fbm(d * 1.3 + 2.0)) * 11.0) / 11.0;
  col = mix(hex(0x0b1030), hex(0x1c3594), smoothstep(0.26, 0.44, k));
  col = mix(col, hex(0x5773e0), smoothstep(0.44, 0.56, k));
  col = mix(col, hex(0x43b9f0), smoothstep(0.6, 0.72, k));
  light = towns(d, 9.0, 0.3) + 0.8 * towns(d, 21.0, 0.34) * smoothstep(0.45, 0.6, k);
  gloss = 0.3;
#elif WORLD == 7
  // Mottled as foam is from high above: pale rags over blue, drawn out by the wind.
  vec3 w = d * vec3(3.2, 4.6, 3.2);
  vec3 wind = vec3(fbm(w * 1.3 + 9.0), fbm(w * 1.3 + 23.0), fbm(w * 1.3 + 41.0)) - 0.5;
  float broad = fbm(w * 1.4 + 2.2 * wind);
  float rags = fbm(d * vec3(30.0, 46.0, 30.0) + 7.0 * wind);
  float lace = ridge(d * vec3(20.0, 30.0, 20.0) + 4.0 * wind);
  float pale = 0.3 * broad + 0.78 * rags + 0.22 * lace - 0.13;
  col = mix(hex(0x0c2f6e), hex(0x2d66b4), smoothstep(0.3, 0.5, pale));
  col = mix(col, hex(0x8fbbe4), smoothstep(0.5, 0.66, pale));
  col = mix(col, hex(0xeaf6fd), smoothstep(0.64, 0.82, pale));
  light = texture(uChart, uv).r;
  gloss = 0.8;
#elif WORLD == 8
  // Cloud: density only, for every world. Torn by a wind that is itself noise.
  vec3 w = d * vec3(1.5, 2.7, 1.5);
  vec3 wind = vec3(fbm(w * 1.2 + 9.0), fbm(w * 1.2 + 23.0), fbm(w * 1.2 + 41.0)) - 0.5;
  float v = 0.66 * fbm(w * 1.5 + 2.6 * wind) + 0.34 * fbm(d * 12.0 + 7.0 * wind);
  col = vec3(clamp((v - 0.3) / 0.42, 0.0, 1.0));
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
