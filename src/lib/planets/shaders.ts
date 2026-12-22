/**
 * UNPACK turns a world's map file (public/planets/, made by
 * scripts/planets/bake.ts) into two cube textures: colour with its own light in
 * alpha, slope with gloss in alpha. DRAW reads those for every frame.
 *
 * Keep both short. Windows browsers hand them to Direct3D, whose compiler
 * writes out every loop and call in full, and the page waits for it.
 */
export const VERT = `#version 300 es
out vec2 uv;
void main() {
  uv = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(uv * 2.0 - 1.0, 0.0, 1.0);
}`;

/** One map file: five blocks from the top, each three faces wide and two high. */
export const UNPACK = `#version 300 es
precision highp float;
precision highp int;
in vec2 uv;
uniform sampler2D uMap;
uniform int uFace;
uniform int uSide;
layout(location = 0) out vec4 outColor;
layout(location = 1) out vec4 outSlope;

vec3 block(int n) {
  // Each face stands in a margin of its own ground, a 32nd of it wide, so that
  // the file's compression mixes in nothing foreign at a border.
  int margin = uSide / 32;
  ivec2 at = ivec2(uFace % 3, uFace / 3 + n * 2) * (uSide + 2 * margin) + margin + ivec2(gl_FragCoord.xy);
  return texelFetch(uMap, at, 0).rgb;
}
/** The point on the cube for a place on this face. */
vec3 cube(vec2 p) {
  return uFace == 0 ? vec3(1, -p.y, -p.x) : uFace == 1 ? vec3(-1, -p.y, p.x)
       : uFace == 2 ? vec3(p.x, 1, p.y) : uFace == 3 ? vec3(p.x, -1, -p.y)
       : uFace == 4 ? vec3(p.x, -p.y, 1) : vec3(-p.x, -p.y, -1);
}

void main() {
  vec2 p = uv * 2.0 - 1.0;
  vec3 d = normalize(cube(p));
  vec3 across = cube(p + vec2(1, 0)) - cube(p);
  across = normalize(across - d * dot(across, d));
  vec2 lean = vec2(block(1).g, block(2).g) * 2.0 - 1.0;
  vec3 n = across * lean.x + cross(d, across) * lean.y + d * sqrt(max(1.0 - dot(lean, lean), 0.0));
  outColor = vec4(block(0), block(3).g);
  outSlope = vec4(normalize(n) * 0.5 + 0.5, block(4).g);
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

/**
 * The way down to the core: a stepped shaft from the ground to a chamber with
 * the melt in the middle. The line of sight is followed through it in short
 * steps; no texture is read on the way, only once it has met a wall.
 */
const CORE_PARTS = `
uniform sampler2D uStrata; // colour by depth, own glow in alpha (strata.ts)
uniform vec3 uAxis;        // the middle of the shaft, on the planet
uniform float uOpen;       // half its width at the ground, in radians
uniform float uMelt;       // where the melt stands, in planet radii
uniform float uHeat;       // the melt's clock

const float CHAMBER = 0.56;
const float STEPS = 5.0;

/** Room round p: how far the nearest rock is. Less than 0 is inside it. */
float room(vec3 p) {
  float r = length(p);
  float q = clamp((1.0 - r) / (1.0 - CHAMBER), 0.0, 1.0) * STEPS;
  // The last step has no ledge: over the chamber it would be a sheet too thin to hit.
  float stair = min(floor(q) + smoothstep(0.6, 1.0, fract(q)), STEPS - 1.0);
  float rough = 0.02 * (sin(p.x * 23.0 + p.y * 17.0) + sin(p.y * 29.0 - p.z * 19.0) + sin(p.z * 31.0 + p.x * 13.0));
  float wide = uOpen * (1.0 - 0.42 * stair / (STEPS - 1.0) + rough);
  float wall = r * (wide - acos(clamp(dot(p, uAxis) / r, -1.0, 1.0)));
  return max(wall, CHAMBER + rough * 0.4 - r);
}
/** Glowing rock: dark red, orange, yellow, near white. */
vec3 hot(float x) {
  return vec3(2.6, 0.25, 0.02) * x * x + vec3(1.2, 1.7, 0.4) * pow(max(x - 0.48, 0.0), 2.0) * 3.2;
}

/** Light from inside the shaft, where the line of sight goes in. Returns 0 where it comes out again. */
float inside(vec3 eye, vec3 ray, float start, vec3 sun, inout vec3 v) {
  vec3 o = uTurn * eye, w = uTurn * ray;
  vec3 p = o + w * start;
  if (room(p) < 0.0) {
    // Snow at the edge takes the glow from below.
    v += hot(0.55) * 0.5 * exp(room(p) * 14.0) * uOpen;
    return 1.0;
  }
  float t = start, gap = 1.0, r = 1.0, last = 0.0;
  for (int i = 0; i < 72; i++) {
    p = o + w * t;
    r = length(p);
    gap = min(room(p), r - uMelt);
    if (gap < 0.0008 || r > 1.001) break;
    // Short steps, so that a lip of rock is not jumped over.
    last = min(gap * 0.55 + 0.001, 0.035);
    t += last;
  }
  // Past the face of the rock: go back to it.
  if (gap < 0.0) {
    for (int i = 0; i < 5; i++) {
      last *= 0.5;
      p = o + w * (t - last);
      if (min(room(p), length(p) - uMelt) < 0.0) t -= last;
    }
    p = o + w * t;
    r = length(p);
  }
  // Nearest the line of sight comes to the core: the glow of the air there.
  float mid = clamp(-dot(o, w), start, t);
  float near = length(o + w * mid);
  vec3 air = hot(0.62) * (0.34 * exp(-max(near - uMelt, 0.0) / 0.07) + 0.035 * exp(-max(near - uMelt, 0.0) / 0.3));
  if (r > 1.0 && gap > 0.0008) {
    v = air;
    return 0.0;
  }
  vec3 q = p / r;
  float foot = uPx * t / uFocal;
  if (r - uMelt < 0.004) {
    // The melt: plates of crust that drift apart over the bright rock.
    float c = cos(uHeat), s = sin(uHeat);
    vec3 a = vec3(c * q.x + s * q.z, q.y, c * q.z - s * q.x);
    float far = max(log2(foot / uMelt * 330.0), 0.0);
    float n = textureLod(uCloudMap, a, far).r;
    vec3 b = normalize(vec3(q.x, c * q.y - s * q.z, c * q.z + s * q.y) * 1.0 + 0.5 * (n - 0.4) * q.yzx);
    float m = textureLod(uCloudMap, b, far).r;
    float seam = abs(n - m);
    float heat = 0.24 + 0.95 * exp(-seam * 16.0) + 0.45 * smoothstep(0.4, 0.75, m);
    float facing = max(-dot(q, w), 0.0);
    v = hot(heat) * (0.55 + 0.6 * facing) + hot(0.8) * pow(1.0 - facing, 3.0) * 0.5;
    return 1.0;
  }
  const vec2 e = vec2(1.0, -1.0) * 0.003;
  vec3 n = normalize(e.xyy * room(p + e.xyy) + e.yyx * room(p + e.yyx) + e.yxy * room(p + e.yxy) + e.xxx * room(p + e.xxx));
  float far = max(log2(foot * 1500.0), 0.0);
  vec3 g = textureLod(uGrainMap, p.xy * 3.0 + p.z, far).rgb + textureLod(uGrainMap, p.yz * 5.0 - p.x, far).rgb - 1.0;
  n = normalize(n + 0.55 * g);
  float depth = (1.0 - r) / (1.0 - CHAMBER);
  vec4 bed = textureLod(uStrata, vec2(depth + 0.05 * g.b + 0.03 * sin(p.x * 9.0 + p.y * 7.0), 0.5), 0.0);
  vec3 col = toLinear(bed.rgb) * (1.0 + 0.5 * g.b);
  // The melt lights the shaft from below; the day comes in from above.
  float below = 0.5 + 0.5 * dot(n, -q);
  float power = uMelt * uMelt / (r * r);
  // Each step is darkest where it meets the one above.
  float lip = fract(depth * STEPS);
  float nook = mix(0.35, 1.0, smoothstep(0.0, 0.5, lip) * smoothstep(1.0, 0.9, lip));
  vec3 lit = hot(0.7) * below * below * power * 13.0 * nook;
  float sky = max(dot(n, q), 0.0) * smoothstep(1.3, 0.0, depth);
  lit += (0.5 * toLinear(uAir) + 1.3 * max(dot(n, sun), 0.0)) * (0.12 + 0.88 * sky) * smoothstep(0.9, 0.0, depth);
  // Veins: melt that has found its way into the rock.
  float vein = abs(textureLod(uCloudMap, normalize(q + 1.6 * p.zxy), max(log2(foot * 330.0), 0.0)).r - 0.36 - 0.05 * g.r);
  float seam = exp(-vein * 60.0) * smoothstep(0.3, 0.85, depth);
  v = col * lit + hot(0.25 + 0.6 * bed.a) * bed.a * 0.7 + hot(0.7) * seam * 0.45 + air;
  return 1.0;
}
`;

/**
 * A planet from low orbit: seen by an eye close to it, with cloud, air, fine
 * grain and stars. Lengths are planet radii; the picture runs from -1 to 1 in
 * height. The lens is shifted, not turned, so the edge stays a true circle.
 */
const orbit = (core: boolean) => `#version 300 es
precision highp float;
in vec2 uv;
uniform samplerCube uColorMap;
uniform samplerCube uSlopeMap;
uniform samplerCube uCloudMap;
uniform sampler2D uGrainMap;
uniform mat3 uTurn;      // view to planet
uniform vec2 uAt;        // the planet's middle in the picture
uniform float uAspect;
uniform float uEye;      // eye to the planet's middle
uniform float uFocal;
uniform float uPx;       // one pixel of the picture
uniform vec2 uDrift;     // cosine and sine of the cloud's own turn
uniform vec3 uAir;
uniform vec3 uLight;
uniform vec3 uCloud;
uniform float uClear;    // cloud below this density is not there
uniform float uBreath;   // how thick the air is
uniform float uGrain;    // how rough the ground is close up; 0 leaves it out
uniform float uStars;    // 0 leaves the stars out
out vec4 outColor;

const vec3 SUN = normalize(vec3(-0.62, 0.52, 0.58));

vec3 toLinear(vec3 c) { return c * c * (c * 0.305 + 0.682) + c * 0.0125; }
vec3 toScreen(vec3 c) { c = c * (1.0 + 0.08 * c) / (1.0 + 0.62 * c); return pow(max(c, 0.0), vec3(0.4545)); }
vec3 drift(vec3 d) { return vec3(uDrift.x * d.x + uDrift.y * d.z, d.y, uDrift.x * d.z - uDrift.y * d.x); }
float cloud(vec3 d) {
  float x = max(texture(uCloudMap, drift(d)).r - uClear, 0.0) / 0.5;
  return 1.0 - exp(-3.4 * x * x);
}
float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}

${core ? CORE_PARTS : ''}void main() {
  vec2 s = (uv * 2.0 - 1.0) * vec2(uAspect, 1.0);
  vec3 ray = normalize(vec3((s - uAt) / uFocal, -1.0));
  vec3 eye = vec3(0, 0, uEye);
  float along = -dot(eye, ray);
  float r = sqrt(max(uEye * uEye - along * along, 0.0));
  float soft = uPx * along / uFocal;
  float a = 1.0 - smoothstep(1.0 - soft, 1.0 + soft, r);

  vec3 n = normalize(eye + ray * (along - sqrt(max(1.0 - r * r, 0.0))));
  vec3 d = uTurn * n;
  vec3 sun = uTurn * SUN;
  float facing = dot(n, SUN);
  float day = smoothstep(-0.12, 0.34, facing);
  float look = max(dot(n, -ray), 0.0);

  // The ground.
  vec4 c = texture(uColorMap, d);
  vec4 sl = texture(uSlopeMap, d);
  vec3 col = toLinear(c.rgb);
  vec3 m = sl.xyz * 2.0 - 1.0;
  if (uGrain > 0.0) {
    vec3 w = d * d * d * d;
    w /= w.x + w.y + w.z;
    vec3 gx = texture(uGrainMap, d.yz * 5.0).rgb + 0.6 * texture(uGrainMap, d.yz * 17.0).rgb;
    vec3 gy = texture(uGrainMap, d.zx * 5.0).rgb + 0.6 * texture(uGrainMap, d.zx * 17.0).rgb;
    vec3 gz = texture(uGrainMap, d.xy * 5.0).rgb + 0.6 * texture(uGrainMap, d.xy * 17.0).rgb;
    gx -= 0.8; gy -= 0.8; gz -= 0.8;
    float rough = uGrain * (1.0 - 0.75 * sl.a);
    m += rough * (w.x * vec3(0, gx.r, gx.g) + w.y * vec3(gy.g, 0, gy.r) + w.z * vec3(gz.r, gz.g, 0));
    col *= 1.0 + 0.5 * rough * dot(w, vec3(gx.b, gy.b, gz.b));
  }
  m = normalize(m);
  float over = cloud(d)${core ? ' * smoothstep(0.0, 0.12, acos(clamp(dot(d, uAxis), -1.0, 1.0)) - uOpen)' : ''};
  float shade = cloud(normalize(d + (sun - d * facing) * 0.022));
  float lit = max(dot(m, sun), 0.0) * day * (1.0 - 0.6 * shade);
  vec3 v = col * (0.022 + 1.9 * lit);
  vec3 h = normalize(SUN - ray);
  float shine = max(dot(m, uTurn * h), 0.0);
  v += toLinear(mix(uAir, vec3(1.0), 0.4)) * (pow(shine, 90.0) * 0.9 + pow(shine, 14.0) * 0.12) * sl.a * day * (1.0 - shade);
  v += toLinear(uLight) * c.a * c.a * (0.3 + 1.4 * c.a * c.a + 3.2 * (1.0 - smoothstep(-0.05, 0.42, facing))) * (1.0 - 0.7 * over);

  // Cloud, lit from the side by what it has in front of it.
  float thick = over - shade;
  vec3 white = toLinear(uCloud) * (0.012 + day * max(0.35 + 1.05 * facing + 1.3 * thick, 0.12));
  v = mix(v, white, over * 0.93);

  // Air: thin overhead, deep toward the edge, warm where the sun is low.
  vec3 sky = toLinear(uAir);
  vec3 dusk = mix(vec3(1.0, 0.36, 0.12), sky, smoothstep(-0.05, 0.26, facing));
  float deep = pow(1.0 - look, 3.2);
  float glow = smoothstep(-0.16, 0.34, facing);
  v = v * (1.0 - clamp(uBreath * 0.8 * deep, 0.0, 0.9)) + dusk * glow * uBreath * (0.03 + 0.95 * deep);
${core ? '  a *= inside(eye, ray, along - sqrt(max(1.0 - r * r, 0.0)), sun, v);\n' : ''}  vec3 ground = toScreen(v);

  // Past the edge: the air's own light, then stars.
  float high = max(r - 1.0, 0.0);
  float rim = (0.85 * exp(-high / 0.014) + 0.3 * exp(-high / 0.06)) * glow * uBreath;
  vec3 halo = pow(max(dusk, 0.0), vec3(0.4545)) * rim;
  vec2 cell = s * 21.0;
  vec2 id = floor(cell);
  float pick = hash(id);
  vec2 at = 0.2 + 0.6 * vec2(hash(id + 7.1), hash(id + 19.7));
  float size = 21.0 * uPx * (0.7 + 1.1 * hash(id + 3.3));
  float star = step(0.8, pick) * (1.0 - smoothstep(size * 0.4, size, distance(fract(cell), at))) * (0.25 + 0.75 * hash(id + 5.9));
  vec3 space = halo + vec3(0.86, 0.92, 1.0) * star * uStars * (1.0 - min(rim * 2.0, 1.0));
  float behind = clamp(max(max(space.r, space.g), space.b), 0.0, 1.0);
  outColor = vec4(mix(min(space, vec3(1.0)), ground, a), mix(behind, 1.0, a));
}`;

export const ORBIT = orbit(false);
/** The same planet with a way down to its core. */
export const ORBIT_CORE = orbit(true);

const EYE = `
uniform mat3 uTurn;      // view to planet
uniform vec2 uAt;
uniform float uAspect;
uniform float uEye;
uniform float uFocal;
vec4 seen(vec3 v) {
  float far = uEye - v.z;
  return vec4((uAt * far + v.xy * uFocal) / vec2(uAspect, 1.0), far * 1.01 - 0.2, far);
}
const vec3 SUN = normalize(vec3(-0.62, 0.52, 0.58));`;

/** Leaves out what the planet itself hides. */
const BEHIND = `
uniform float uEye;
bool behind(vec3 at) {
  vec3 ray = at - vec3(0, 0, uEye);
  float far = length(ray);
  ray /= far;
  float along = -uEye * ray.z;
  float r2 = uEye * uEye - along * along;
  return r2 < 1.0 && along - sqrt(1.0 - r2) < far - 0.004;
}`;

/** Obelisks on the capital (standing.ts), one draw for all of them. */
export const OBELISK_VERT = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aCorner;   // across, across, level
layout(location = 1) in vec3 aSide;     // the side's direction, and where along it
layout(location = 2) in vec4 aStands;   // place, height
layout(location = 3) in float aBuilt;
out vec3 vAt;
out vec3 vFacing;
out vec3 vOn;       // along the side, up the shaft, 1 on the tip
out float vUp;
flat out float vWhole;
flat out float vSeed;
${EYE}
void main() {
  vec3 up = aStands.xyz;
  vec3 east = normalize(cross(vec3(0, 1, 0), up));
  vec3 north = cross(up, east);
  float whole = step(1.0, aBuilt);
  float high = aCorner.z < 0.5 ? -0.03 : aCorner.z < 1.5 ? 0.9 * aBuilt : mix(0.9 * aBuilt, 1.0, whole);
  float wide = aStands.w / 20.0 * (aCorner.z > 1.5 ? 0.0 : 1.0 - 0.38 * max(high, 0.0) / 0.9);
  vec3 p = up * (1.0 + high * aStands.w) + (east * aCorner.x + north * aCorner.y) * wide;
  bool cap = aCorner.z > 1.5 || gl_VertexID % 9 > 5;
  vec3 n = cap && whole < 0.5 ? up : normalize(east * aSide.x + north * aSide.y + up * (cap ? 0.36 : 0.02));
  vAt = p * uTurn;             // the matrix from the left: planet to view
  vFacing = n * uTurn;
  vUp = dot(up * uTurn, SUN);
  vOn = vec3(aSide.z, high, cap ? 1.0 : 0.0);
  vWhole = whole;
  vSeed = fract(dot(up, vec3(37.1, 91.7, 53.3)));
  gl_Position = seen(vAt);
}`;

export const OBELISK = `#version 300 es
precision highp float;
in vec3 vAt;
in vec3 vFacing;
in vec3 vOn;
in float vUp;
flat in float vWhole;
flat in float vSeed;
uniform vec3 uLight;
out vec4 outColor;
const vec3 SUN = normalize(vec3(-0.62, 0.52, 0.58));
${BEHIND}
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main() {
  if (behind(vAt)) discard;
  float day = smoothstep(-0.12, 0.34, vUp);
  // Two kinds of marble, as on the one in Washington: the work stopped a third of the way up.
  vec3 marble = mix(vec3(0.74, 0.69, 0.60), vec3(0.95, 0.94, 0.90), smoothstep(0.27, 0.28, vOn.y));
  // Lines of a deed, cut into each side, once the shaft is near enough to show them.
  float row = vOn.y * 46.0;
  float word = step(0.24, hash(vec2(floor(vOn.x * 5.0 + vSeed * 9.0), floor(row) + vSeed * 50.0)));
  float cut = step(abs(vOn.x), 0.68) * step(0.32, vOn.y) * step(vOn.y, 0.84) * word * smoothstep(0.5, 0.6, fract(row)) * (1.0 - smoothstep(0.35, 0.8, fwidth(row)));
  marble *= 1.0 - 0.45 * cut * (1.0 - vOn.z);
  vec3 v = marble * (0.02 + day * (0.3 + 1.7 * max(dot(normalize(vFacing), SUN), 0.0)));
  // The tip is lit when the transaction closes.
  vec3 lamp = pow(uLight, vec3(2.2));
  v += lamp * vOn.z * vWhole * mix(1.5, 0.35, day);
  v += lamp * 0.25 * (1.0 - day) * smoothstep(0.5, 0.0, vOn.y);
  v = v * (1.0 + 0.08 * v) / (1.0 + 0.62 * v);
  outColor = vec4(pow(max(v, 0.0), vec3(0.4545)), 1.0);
}`;

export const SHADOW_VERT = `#version 300 es
precision highp float;
layout(location = 0) in vec2 aAlong;
layout(location = 2) in vec4 aStands;
layout(location = 3) in float aBuilt;
out vec3 vAt;
out float vDark;
${EYE}
void main() {
  vec3 up = aStands.xyz;
  vec3 sun = uTurn * SUN;
  float high = dot(up, sun);
  vec3 away = -normalize(sun - up * high);
  float reach = min(aStands.w * aBuilt * sqrt(1.0 - high * high) / max(high, 0.05), 0.5);
  float wide = aStands.w / 18.0 * (1.0 - 0.45 * aAlong.x);
  vec3 p = normalize(up + away * reach * aAlong.x + cross(up, away) * wide * aAlong.y);
  vAt = p * uTurn;
  vDark = 0.62 * smoothstep(0.02, 0.2, high) * (1.0 - 0.4 * aAlong.x);
  gl_Position = seen(vAt);
}`;

export const SHADOW = `#version 300 es
precision highp float;
in vec3 vAt;
in float vDark;
out vec4 outColor;
${BEHIND}
void main() {
  if (behind(vAt)) discard;
  outColor = vec4(0, 0, 0, vDark);
}`;

/** What stands on the highlands (standing.ts): one shader for all its shapes. */
const PLACED = `
layout(location = 0) in vec3 aAt;
layout(location = 1) in vec3 aOut;
layout(location = 2) in vec4 aStands;   // place, height
layout(location = 3) in float aSpin;
layout(location = 4) in float aMade;`;

export const THING_VERT = `#version 300 es
precision highp float;
${PLACED}
out vec3 vAt;
out vec3 vFacing;
out float vUp;
out float vHigh;
flat out float vMade;
${EYE}
void main() {
  vec3 up = aStands.xyz;
  vec3 east = normalize(cross(vec3(0, 1, 0), up));
  vec3 north = cross(up, east);
  float c = cos(aSpin), s = sin(aSpin);
  mat3 stand = mat3(east * c + north * s, up, north * c - east * s);
  vec3 p = up + stand * aAt * aStands.w;
  vAt = p * uTurn;
  vFacing = (stand * aOut) * uTurn;
  vUp = dot(up * uTurn, SUN);
  vHigh = aAt.y;
  vMade = aMade;
  gl_Position = seen(vAt);
}`;

export const THING = `#version 300 es
precision highp float;
in vec3 vAt;
in vec3 vFacing;
in float vUp;
in float vHigh;
flat in float vMade;
uniform vec3 uLight;
out vec4 outColor;
const vec3 SUN = normalize(vec3(-0.62, 0.52, 0.58));
${BEHIND}
void main() {
  if (behind(vAt)) discard;
  float day = smoothstep(-0.12, 0.34, vUp);
  vec3 n = normalize(vFacing);
  if (dot(n, vec3(0, 0, uEye) - vAt) < 0.0) n = -n;
  vec3 made = vMade < 0.5 ? mix(vec3(0.40, 0.35, 0.29), vec3(0.62, 0.55, 0.45), vHigh)
            : vMade < 1.5 ? vec3(0.11, 0.13, 0.17)
            : vMade < 2.5 ? vec3(0.05, 0.05, 0.06)
            : vMade < 3.5 ? mix(vec3(0.34, 0.22, 0.12), vec3(0.93, 0.86, 0.70), smoothstep(0.1, 1.0, vHigh))
            : mix(vec3(0.012, 0.04, 0.02), vec3(0.05, 0.12, 0.05), vHigh);
  vec3 v = made * (0.015 + day * (0.26 + 1.6 * max(dot(n, SUN), 0.0)));
  if (vMade > 1.5 && vMade < 2.5) v += pow(uLight, vec3(2.2)) * mix(2.2, 0.12, day);
  v = v * (1.0 + 0.08 * v) / (1.0 + 0.62 * v);
  outColor = vec4(pow(max(v, 0.0), vec3(0.4545)), 1.0);
}`;

/** The same shapes laid flat along the ground, away from the sun. */
export const THING_SHADOW_VERT = `#version 300 es
precision highp float;
${PLACED}
out vec3 vAt;
out float vDark;
${EYE}
void main() {
  vec3 up = aStands.xyz;
  vec3 east = normalize(cross(vec3(0, 1, 0), up));
  vec3 north = cross(up, east);
  float c = cos(aSpin), s = sin(aSpin);
  vec3 across = (east * c + north * s) * aAt.x + (north * c - east * s) * aAt.z;
  vec3 sun = uTurn * SUN;
  float high = dot(up, sun);
  vec3 away = -normalize(sun - up * high);
  float reach = min(sqrt(1.0 - high * high) / max(high, 0.05), 3.0);
  vAt = normalize(up + (across + away * reach * max(aAt.y, 0.0)) * aStands.w) * uTurn;
  vDark = 0.6 * smoothstep(0.02, 0.2, high);
  gl_Position = seen(vAt);
}`;

/** Santa's sleigh (sleigh.ts): each corner is carried to its own place on the round. */
const TRAIN = `
layout(location = 0) in vec3 aAt;       // right, up, ahead
layout(location = 1) in vec3 aOut;
layout(location = 2) in vec4 aColor;    // w = own light
layout(location = 3) in vec2 aRun;      // how far ahead of the sleigh, how far a hoof swings
uniform vec4 uRound;     // cosine and sine of its latitude, height, size of a unit
uniform float uLon;      // where on the round the sleigh is
mat3 frame(out vec3 mid) {
  float far = 1.0 + uRound.z;
  float lon = uLon + aRun.x * uRound.w / (far * uRound.x);
  // Each pair is a little higher or lower than the one before.
  far += 0.006 * sin(uLon * 14.0 - aRun.x * 0.7);
  vec3 up = vec3(uRound.x * sin(lon), uRound.y, uRound.x * cos(lon));
  vec3 ahead = vec3(cos(lon), 0.0, -sin(lon));
  mid = up * far;
  return mat3(cross(up, ahead), up, ahead);
}
vec3 on() {
  vec3 p = aAt;
  p.z += aRun.y * sin(uLon * 60.0 + aRun.x * 2.3);
  return p * uRound.w;
}`;

export const SLEIGH_VERT = `#version 300 es
precision highp float;
${TRAIN}
out vec3 vAt;
out vec3 vFacing;
out vec4 vColor;
out float vUp;
${EYE}
void main() {
  vec3 mid;
  mat3 f = frame(mid);
  vAt = (mid + f * on()) * uTurn;
  vFacing = (f * aOut) * uTurn;
  vColor = aColor;
  vUp = dot(normalize(mid) * uTurn, SUN);
  gl_Position = seen(vAt);
}`;

export const SLEIGH = `#version 300 es
precision highp float;
in vec3 vAt;
in vec3 vFacing;
in vec4 vColor;
in float vUp;
out vec4 outColor;
const vec3 SUN = normalize(vec3(-0.62, 0.52, 0.58));
${BEHIND}
void main() {
  if (behind(vAt)) discard;
  vec3 n = normalize(vFacing);
  if (dot(n, vec3(0, 0, uEye) - vAt) < 0.0) n = -n;
  // High up, it stays in the sun a little longer than the ground; the snow lights it from below.
  float day = smoothstep(-0.3, 0.2, vUp);
  vec3 v = vColor.rgb * (0.07 + day * (0.42 + 1.9 * max(dot(n, SUN), 0.0)));
  v += vColor.rgb * vColor.a * 2.5;
  v = v * (1.0 + 0.08 * v) / (1.0 + 0.62 * v);
  outColor = vec4(pow(max(v, 0.0), vec3(0.4545)), 1.0);
}`;

/** Its shadow: each corner followed away from the sun until it meets the ground. */
export const SLEIGH_SHADOW_VERT = `#version 300 es
precision highp float;
${TRAIN}
out vec3 vAt;
out float vDark;
${EYE}
void main() {
  vec3 mid;
  mat3 f = frame(mid);
  vec3 p = (mid + f * on()) * uTurn;
  float b = dot(p, SUN);
  float c = b * b - dot(p, p) + 1.0;
  vAt = normalize(p - SUN * (b - sqrt(max(c, 0.0))));
  vDark = 0.5 * smoothstep(0.05, 0.3, dot(vAt, SUN)) * step(0.0, c) * step(0.0, b);
  gl_Position = seen(vAt);
}`;
