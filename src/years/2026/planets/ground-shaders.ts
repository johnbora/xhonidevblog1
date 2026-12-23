/**
 * Shaders for the landing (ground.ts). Short ones, each with its own small job:
 * see the note on Direct3D in shaders.ts.
 */

/** Shared by all: the light, the air, and how bright light becomes a colour on the screen. */
const COMMON = `#version 300 es
precision highp float;
uniform vec3 uEye;
uniform float uBlaze;   // the fire's strength, 1 at rest
uniform float uFog;     // cloud on the way down, 0 to 1
const vec3 FIRE = vec3(0.0, 0.62, 0.3);
const vec3 EMBER = vec3(1.0, 0.36, 0.085);
const vec3 MOON = vec3(0.52, 0.5, -0.69);
const vec3 COLD = vec3(0.22, 0.35, 0.62);

/** The night air at a direction: lighter at the horizon. */
vec3 air(vec3 d) {
  float up = max(d.y, 0.0);
  vec3 c = mix(vec3(0.030, 0.056, 0.108), vec3(0.006, 0.011, 0.028), 1.0 - exp(-up * 3.6));
  return c + vec3(0.05, 0.075, 0.115) * pow(max(dot(d, MOON), 0.0), 9.0);
}
vec3 veil(vec3 c, vec3 to) {
  float far = length(to);
  float thick = 1.0 - exp(-far * 0.0042 - far * uFog * 0.14);
  vec3 d = to / far;
  return mix(c, mix(air(vec3(d.x, abs(d.y) * 0.5, d.z)), vec3(0.2, 0.27, 0.37), uFog), thick);
}
vec4 film(vec3 c, float a) {
  c *= 1.25;
  c = clamp((c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14), 0.0, 1.0);
  c = pow(c, vec3(1.0 / 2.2));
  float n = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  return vec4(c + (n - 0.5) / 255.0, a);
}
/** Firelight at a place: what falls on it straight, and what the snow and stone throw back. */
vec3 fire(vec3 at, vec3 n, float seen, float wrap) {
  vec3 to = FIRE - at;
  float d2 = dot(to, to);
  float face = max((dot(n, to) / sqrt(d2) + wrap) / (1.0 + wrap), 0.0);
  return EMBER * uBlaze * (seen * face * 7.5 / (d2 + 1.1) + 0.10 / (d2 * 0.3 + 1.0));
}`;

export const SKY = `${COMMON}
in vec2 uv;
uniform mat3 uLook;     // view to world, scaled to the picture's edges
uniform float uTime;
out vec4 color;
void main() {
  vec3 d = normalize(uLook * vec3(uv * 2.0 - 1.0, -1.0));
  vec3 c = air(d);
  // One star to a cell of the sky, in some of them.
  vec3 q = d * 90.0;
  vec3 cell = floor(q);
  vec3 h = fract(sin(vec3(dot(cell, vec3(127.1, 311.7, 74.7)), dot(cell, vec3(269.5, 183.3, 246.1)), dot(cell, vec3(113.5, 271.9, 124.6)))) * 43758.5453);
  float star = smoothstep(0.17, 0.0, length(fract(q) - 0.3 - 0.4 * h)) * step(0.86, h.x) * (0.4 + 1.6 * h.y * h.y);
  c += star * mix(vec3(0.7, 0.82, 1.0), vec3(1.0, 0.86, 0.7), h.z) * smoothstep(0.02, 0.3, d.y);
  // Northern lights, low over the mountains.
  float way = atan(d.x, -d.z);
  float fold = 0.34 + 0.055 * sin(way * 3.1 + uTime * 0.07) + 0.03 * sin(way * 7.7 - uTime * 0.11);
  float up = d.y - fold;
  float rays = 0.55 + 0.25 * sin(way * 37.0 + 3.0 * sin(way * 9.0 + uTime * 0.13)) + 0.2 * sin(way * 83.0 - uTime * 0.3);
  float band = smoothstep(-0.05, 0.035, up) * exp(-max(up, 0.0) * 8.0) * rays * smoothstep(1.5, 0.2, abs(way + 0.35));
  c += band * mix(vec3(0.012, 0.085, 0.065), vec3(0.035, 0.03, 0.10), smoothstep(0.0, 0.22, up));
  c = mix(c, vec3(0.2, 0.27, 0.37), 1.0 - exp(-uFog * 5.0));
  color = film(c, 1.0);
}`;

const PLACE = `
uniform mat4 uView;     // world to picture`;

export const GROUND_VERT = `#version 300 es
layout(location = 0) in vec3 aAt;
layout(location = 1) in vec3 aUp;
${PLACE}
uniform float uThaw;
out vec3 at;
out vec3 up;
void main() {
  at = aAt;
  up = aUp;
  // The snow lies a hand high, and is gone where it thawed.
  float r = length(at.xz - vec2(0.0, 0.7));
  at.y += 0.13 * smoothstep(uThaw - 0.5, uThaw + 0.35, r) - 0.02;
  gl_Position = uView * vec4(at, 1.0);
}`;

export const GROUND = `${COMMON}
in vec3 at;
in vec3 up;
uniform sampler2D uGrain;   // slope, height
uniform sampler2D uLit;     // firelight that reaches the ground
uniform float uThaw;
uniform float uReach;
uniform float uTime;
out vec4 color;
void main() {
  vec3 to = at - uEye;
  float far = length(to);
  vec3 see = to / far;
  vec3 broad = texture(uGrain, at.xz * 0.055).xyz;
  vec3 fine = texture(uGrain, at.xz * 0.37 + 0.3).xyz;
  float near = exp(-far * 0.045);
  vec2 lit = (at.xz - vec2(0.0, 1.0)) / (2.0 * uReach) + 0.5;
  float edge = smoothstep(uReach, uReach * 0.72, length(at.xz - vec2(0.0, 1.0)));
  float seen = mix(1.0, texture(uLit, lit).r, step(abs(lit.x - 0.5), 0.5) * step(abs(lit.y - 0.5), 0.5));
  seen = mix(seen * step(0.0, at.z), seen, edge);

  // How far the ground has thawed. The edge follows the lie of the snow.
  float r = length(at.xz - vec2(0.0, 0.7));
  float bare = smoothstep(0.35, -0.3, r - uThaw + (broad.z - 0.5) * 3.4 + (fine.z - 0.5) * 1.1);

  vec2 lean = ((broad.xy - 0.5) * 0.5 + (fine.xy - 0.5) * 0.75 * near);
  // The bank where the snow ends slopes to the fire.
  lean += (at.xz - vec2(0.0, 0.7)) / r * -1.3 * bare * (1.0 - bare) * 2.0;
  vec3 n = normalize(up + vec3(lean.x, 0.0, lean.y));

  // Snow, and rock on what is too steep for it.
  float steep = smoothstep(0.80, 0.62, up.y + (broad.z - 0.5) * 0.35);
  vec3 snow = mix(vec3(0.80, 0.87, 0.96), vec3(0.09, 0.10, 0.125), steep);
  float moon = max(dot(n, MOON), 0.0);
  vec3 c = snow * (COLD * (0.055 + 0.075 * n.y) + vec3(0.55, 0.72, 1.0) * 0.26 * moon);
  c += snow * fire(at, n, seen, 0.35);
  // Crystals that catch the light, close by.
  vec3 spark = texture(uGrain, at.xz * 2.9).xyz;
  float glint = smoothstep(0.86, 1.0, spark.x + 0.25 * dot(see, n) + 0.12) * near * (1.0 - steep);
  c += glint * (vec3(0.5, 0.65, 0.9) * 0.5 + fire(at, n, seen, 0.6) * 1.8);

  // Thawed: moss and dark earth, and water in the low places.
  float low = smoothstep(0.50, 0.40, broad.z + (fine.z - 0.5) * 0.25);
  vec3 earth = mix(vec3(0.050, 0.036, 0.026), vec3(0.050, 0.115, 0.034), smoothstep(0.42, 0.62, fine.z + (broad.z - 0.5) * 0.5));
  vec3 m = normalize(vec3((fine.x - 0.5) * 1.3, 1.0, (fine.y - 0.5) * 1.3));
  vec3 w = earth * (COLD * 0.11 + fire(at, m, seen, 0.2) * 0.85);
  vec2 stir = texture(uGrain, at.xz * 0.21 + vec2(uTime * 0.011, uTime * 0.017)).xy - 0.5;
  vec3 still = normalize(mix(m, vec3(stir.x * 0.09, 1.0, stir.y * 0.09), low));
  vec3 back = reflect(see, still);
  // The flames, seen in the wet: where the ray thrown back meets the hearth's front.
  float t = (0.3 - at.z) / min(back.z, -0.02);
  vec3 hit = at + back * t;
  float glow = exp(-pow(hit.x * 1.75, 2.0) - pow((hit.y - 0.55) * 1.7, 2.0)) * step(0.3, at.z) * step(back.z, 0.0);
  float sheen = 0.04 + 0.96 * pow(1.0 - max(dot(-see, still), 0.0), 5.0);
  w += (air(back) * 1.3 + EMBER * 5.0 * uBlaze * glow) * sheen * mix(0.35, 1.0, low);
  c = mix(c, w, bare);

  color = film(veil(c, to), 1.0);
}`;

export const SOLID_VERT = `#version 300 es
layout(location = 0) in vec3 aAt;
layout(location = 1) in vec3 aOut;
layout(location = 2) in vec3 aColor;
layout(location = 3) in vec2 aLit;
${PLACE}
out vec3 at;
out vec3 n;
out vec3 tone;
out float seen;
flat out float made;
void main() {
  at = aAt;
  n = aOut;
  tone = aColor;
  seen = aLit.x;
  made = aLit.y;
  gl_Position = uView * vec4(at, 1.0);
}`;

export const SOLID = `${COMMON}
in vec3 at;
in vec3 n;
in vec3 tone;
in float seen;
flat in float made;
uniform sampler2D uGrain;
uniform float uTime;
out vec4 color;
void main() {
  vec3 to = at - uEye;
  vec3 a = abs(n);
  vec2 on = a.z > max(a.x, a.y) ? at.xy : a.x > a.y ? at.zy : at.xz;
  // Wood runs along its grain; stone is rough all ways.
  vec3 g = texture(uGrain, on * (made > 2.5 ? vec2(0.35, 2.6) : vec2(1.15))).xyz;
  vec3 b = texture(uGrain, on * 0.31).xyz;
  float rough = made < 0.5 || abs(made - 3.0) < 0.5 ? 1.0 : 0.25;
  vec3 bump = vec3(g.x - 0.5, g.y - 0.5, (g.x - g.y) * 0.5) * rough * 0.95;
  vec3 m = normalize(n + bump);
  vec3 c = tone * mix(1.0, 0.45 + g.z * 0.7 + b.z * 0.4, rough);
  // Rime on what faces the sky, away from the fire.
  float rime = made < 0.5 ? smoothstep(0.55, 0.95, n.y + (g.z - 0.5)) * smoothstep(2.0, 5.0, length(at - FIRE)) : 0.0;
  c = mix(c, vec3(0.8, 0.87, 0.95), rime);
  float wrap = made > 3.5 ? 0.5 : 0.0;
  float moon = max((dot(m, MOON) + wrap) / (1.0 + wrap), 0.0);
  vec3 lit = COLD * (0.075 + 0.07 * m.y) + vec3(0.55, 0.72, 1.0) * 0.26 * moon;
  // The roughness may not turn a side to the fire that faces away from it.
  float straight = seen * (made > 3.5 ? 1.0 : smoothstep(0.0, 0.12, dot(n, normalize(FIRE - at))));
  vec3 out_ = c * (lit + fire(at, m, straight, wrap));
  if (abs(made - 1.0) < 0.5) {
    // Coals: cracks that breathe between orange and yellow.
    float hot = smoothstep(0.40, 0.68, g.z + 0.12 * sin(uTime * 1.3 + at.x * 9.0 + b.z * 14.0));
    out_ = c * 0.4 + mix(vec3(0.55, 0.05, 0.008), vec3(1.9, 0.5, 0.07), hot) * (0.35 + 0.65 * hot) * uBlaze;
  }
  color = film(veil(out_, to), 1.0);
}`;

/** The flames: sheets that stand in the opening and turn to the eye. */
export const FLAME_VERT = `#version 300 es
${PLACE}
uniform float uBlaze;
uniform vec2 uSide;     // across the view, on the ground
out vec2 p;
flat out float sheet;
void main() {
  vec2 q = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  // One large triangle a sheet; what lies past the edges is thrown away below.
  p = vec2(q.x * 2.0 - 1.0, q.y * 1.0);
  sheet = float(gl_InstanceID);
  float tall = 0.78 + 0.24 * uBlaze - 0.1 * sheet;
  vec2 mid = vec2(0.10 * (sheet - 1.0), 0.02 + 0.11 * sheet);
  vec3 at = vec3(mid.x + uSide.x * p.x * 0.66, 0.2 + p.y * tall, mid.y + uSide.y * p.x * 0.66);
  gl_Position = uView * vec4(at, 1.0);
}`;

export const FLAME = `#version 300 es
precision highp float;
in vec2 p;
flat in float sheet;
uniform sampler2D uGrain;
uniform float uTime;
uniform float uBlaze;
out vec4 color;
void main() {
  if (abs(p.x) > 1.0 || p.y > 1.0) discard;
  float t = uTime * (0.62 + 0.09 * sheet);
  vec2 q = vec2(p.x * 0.34 + sheet * 0.37, p.y * 0.26);
  float slow = texture(uGrain, q * 0.55 - vec2(0.0, t * 0.33)).b;
  float fast = texture(uGrain, q * vec2(1.35, 1.0) + vec2(slow * 0.22, -t * 0.72)).b;
  // Tongues: the flame leans with the slow stir and narrows as it climbs.
  float x = p.x + (slow - 0.5) * 1.5 * p.y;
  float body = 1.0 - abs(x) * (0.95 + 1.1 * p.y) - p.y * (1.12 - 0.12 * uBlaze);
  float heat = body * 1.15 + (fast - 0.5) * (1.3 + 1.5 * p.y);
  heat *= smoothstep(1.0, 0.8, abs(p.x)) * smoothstep(1.0, 0.75, p.y);
  float a = smoothstep(0.05, 0.42, heat);
  vec3 c = mix(vec3(0.75, 0.10, 0.01), vec3(1.0, 0.42, 0.06), smoothstep(0.08, 0.42, heat));
  c = mix(c, vec3(1.0, 0.80, 0.36), smoothstep(0.38, 0.85, heat));
  color = vec4(c * a, a * 0.75);
}`;

/** Snow in the air, sparks and smoke: round points. */
export const MOTE_VERT = `#version 300 es
layout(location = 0) in vec4 aSeed;
${PLACE}
uniform vec3 uEye;
uniform float uTime;
uniform float uBlaze;
uniform float uTall;    // the picture's height, in pixels
uniform float uFocal;
uniform float uKind;    // 0 snow, 1 sparks, 2 smoke
uniform float uFog;
out vec4 tint;
void main() {
  vec3 at;
  float size;
  if (uKind < 0.5) {
    // A box of falling snow that goes along with the eye.
    vec3 box = vec3(22.0, 12.0, 22.0);
    vec3 fall = vec3(0.55 + 0.5 * aSeed.w, -0.75 - 0.6 * aSeed.w, 0.2) * uTime;
    fall.xz += 0.35 * sin(uTime * 0.7 + aSeed.w * 40.0 + aSeed.zx * 9.0);
    vec3 mid = uEye + vec3(0.0, 0.0, -4.0);
    at = mid + (fract(aSeed.xyz + (fall - mid) / box) - 0.5) * box;
    size = 0.011 + 0.014 * aSeed.w;
    float d = length(at - vec3(0.0, 0.8, 0.9));
    // Snow does not live long over the fire.
    float warm = 1.0 / (1.0 + d * d * 0.35);
    float front = smoothstep(-0.4, 0.8, at.z);
    vec3 c = mix(vec3(0.42, 0.52, 0.68), vec3(1.0, 0.62, 0.30), clamp(warm * 2.2 * front * uBlaze, 0.0, 0.85));
    tint = vec4(c, 0.75 * smoothstep(0.6, 1.8, length(at - uEye)) * smoothstep(0.7, 1.7, d) * smoothstep(0.0, 0.3, at.y));
  } else if (uKind < 1.5) {
    float age = fract(aSeed.x + uTime * (0.22 + 0.25 * aSeed.w));
    // Half leap out over the slab, half go up the flue and out at the top.
    float out_ = step(aSeed.w, 0.5);
    vec3 a = vec3((aSeed.y - 0.5) * 1.1 + 0.25 * sin(age * 9.0 + aSeed.z * 20.0), 0.4 + age * 1.5 - 0.9 * age * age, 0.35 + age * (0.4 + aSeed.z * 1.5));
    vec3 b = vec3((aSeed.y - 0.5) * 0.7 + age * 1.5 + 0.2 * sin(age * 12.0 + aSeed.z * 20.0), 5.2 + age * 3.2, -0.15 + (aSeed.z - 0.5) * 0.5);
    at = mix(b, a, out_);
    size = 0.010 * (1.0 - age * 0.6);
    float bright = (1.0 - age) * smoothstep(0.0, 0.06, age) * step(aSeed.y * aSeed.z * 1.6, uBlaze * 0.55);
    tint = vec4(vec3(1.0, 0.5, 0.14) * bright * 1.6, 0.0);
  } else {
    float age = fract(aSeed.x + uTime * 0.055);
    at = vec3((aSeed.y - 0.5) * 0.3 + age * age * 6.5 + age * 0.9, 5.3 + age * 6.0, -0.15 + (aSeed.z - 0.5) * (0.3 + age * 2.0));
    size = 0.28 + age * 1.75;
    float a = 0.15 * (1.0 - uFog) * smoothstep(0.0, 0.1, age) * (1.0 - age) * (1.0 - age);
    tint = vec4((vec3(0.17, 0.2, 0.27) + vec3(0.6, 0.2, 0.05) * exp(-age * 14.0)) * a, a);
  }
  gl_Position = uView * vec4(at, 1.0);
  float px = size * uFocal * uTall / gl_Position.w;
  float least = 1.6;
  if (uKind < 0.5) tint.rgb *= tint.a;
  tint *= min(px / least, 1.0) * min(px / least, 1.0) * (1.0 - uFog * 0.5);
  gl_PointSize = clamp(px, least, 420.0);
}`;

export const MOTE = `#version 300 es
precision highp float;
in vec4 tint;
out vec4 color;
void main() {
  vec2 q = gl_PointCoord * 2.0 - 1.0;
  float a = max(1.0 - dot(q, q), 0.0);
  color = tint * a * a;
}`;

/** The glow about the fire, in the air. */
export const GLOW_VERT = `#version 300 es
${PLACE}
uniform float uAspect;
uniform float uFocal;
out vec2 p;
void main() {
  p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2) * 2.0 - 1.0;
  vec4 mid = uView * vec4(0.0, 0.75, 0.5, 1.0);
  float r = 5.2 * 2.0 * uFocal / mid.w;
  gl_Position = mid.w < 0.1 ? vec4(2.0) : vec4(mid.xy / mid.w + p * vec2(r / uAspect, r), 0.0, 1.0);
}`;

export const GLOW = `#version 300 es
precision highp float;
in vec2 p;
uniform float uBlaze;
uniform float uFront;   // 1 in front of the opening, 0 behind it
uniform float uFog;
out vec4 color;
void main() {
  float r = length(p);
  if (r > 1.0) discard;
  float a = exp(-r * 3.4) * (1.0 - r) + 0.30 * exp(-r * 15.0);
  float n = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  color = vec4(vec3(1.0, 0.42, 0.13) * a * 0.2 * uBlaze * uFront * (1.0 - 0.6 * uFog) + (n - 0.5) / 255.0, 0.0);
}`;
