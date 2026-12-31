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
uniform int uColumns; // of blocks: one as in the file, two where the file is taller than a card takes
layout(location = 0) out vec4 outColor;
layout(location = 1) out vec4 outSlope;

vec3 block(int n) {
  // Each face stands in a margin of its own ground, a 32nd of it wide, so that
  // the file's compression mixes in nothing foreign at a border.
  int margin = uSide / 32;
  ivec2 at = ivec2(uFace % 3 + n % uColumns * 3, uFace / 3 + n / uColumns * 2) * (uSide + 2 * margin) + margin + ivec2(gl_FragCoord.xy);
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

/**
 * Seconds after which the sea is back where it began, so that the shader never
 * works with a large number: after hours the waves would move in jerks. For
 * that, waves times speed in SWELL has to be a whole number of hundredths, and
 * everything else that runs makes whole turns in this time.
 */
export const SEA_ROUND = 200 * Math.PI;
/** Where the trains of waves come from. */
const WIND = ['vec3(0.932, -0.301, 0.200)', 'vec3(0.803, -0.582, 0.120)', 'vec3(0.971, 0.020, -0.240)', 'vec3(0.700, -0.500, 0.510)', 'vec3(0.881, 0.280, 0.381)'];
/** Waves in a radian, speed in radians a second, height. The large planet has room for shorter ones; the shortest run slower, so that they do not flicker. */
export const SWELL = {
  far: [[17, 0.62, 0.34], [25, 0.55, 0.26], [37, 0.5, 0.24], [55, 0.44, 0.2], [83, 0.38, 0.15]],
  near: [[37, 0.58, 0.32], [59, 0.48, 0.28], [92, 0.38, 0.24], [143, 0.29, 0.2], [220, 0.21, 0.15]],
};
/**
 * A sea that runs fast. The foam comes from the world's map, carried along by
 * the currents in two takes that relieve each other, so that it never stretches
 * far. Five trains of waves go over it, and the foam gathers on their crests.
 * The chart (alpha of the colour map) is read where it lies and does not move.
 */
const waves = (near: boolean) => `
uniform float uClock;    // seconds, back to 0 after SEA_ROUND
const float ROUND = 0.00159154943; // 1 / SEA_ROUND
vec4 tap(samplerCube map, vec3 d, float level) { return level > 0.0 ? textureLod(map, d, level) : texture(map, d); }
/** One train: its axis, waves in a radian, speed in radians a second, height. Sharp at the crest, flat in the trough. Adds the slope, returns the height. */
float train(vec3 p, vec3 axis, float many, float speed, float high, inout vec3 slope) {
  float x = many * (dot(p, axis) - speed * uClock);
  float e = exp(1.6 * (sin(x) - 1.0));
  slope += axis * (1.6 * cos(x) * e * high * many);
  return e * high;
}
/** Colour of the water at d, and its lean. level: texture level, or 0 for what the picture asks for. a = foam. */
vec4 sea(vec3 d, float level, out vec3 lean) {
  vec3 run = cross(vec3(0.0, 0.9, 0.0) + 0.9 * sin(d.yzx * 4.0 + vec3(0.0, 2.1, 4.2)), d) * 0.3;
  float t = uClock * 500.0 * ROUND;
  float a = fract(t), b = fract(t + 0.5);
  float w = abs(2.0 * a - 1.0);
  vec3 da = normalize(d - run * (a - 0.5)), db = normalize(d - run * (b - 0.5)).yzx;
  vec3 c = mix(tap(uColorMap, da, level).rgb, tap(uColorMap, db, level).rgb, w);
  vec3 s = mix(tap(uSlopeMap, da, level).xyz, tap(uSlopeMap, db, level).zxy, w) * 2.0 - 1.0;
  // Bent a little, so that no crest is a straight line.
  vec3 p = d + 0.055 * sin(d.zxy * 8.0 + uClock * 0.9) + 0.02 * sin(d.yzx * 23.0 - uClock * 1.7);
  vec3 slope = vec3(0);
  // All five come from one quarter, as a sea does under a steady wind.
  float h = 0.0;
${(near ? SWELL.near : SWELL.far).map(([many, speed, high], i) => `  h += train(p, ${WIND[i]}, ${many.toFixed(1)}, ${speed.toFixed(2)}, ${high.toFixed(3)}, slope);`).join('\n')}
  float torn = dot(c, vec3(0.34));
${near ? '  // Close to, the map is soft. It keeps the tone, and the crests carry the white.\n  c = mix(vec3(0.09, 0.27, 0.56), c, 0.5);\n' : ''}  float foam = smoothstep(${near ? '0.78, 1.22' : '0.72, 1.2'}, h * 1.15 + torn * 0.8);
  lean = normalize(d + 0.45 * (s - d * dot(s, d)) - ${near ? '0.013' : '0.026'} * (slope - d * dot(slope, d)));
  return vec4(mix(c * mix(0.42, 1.12, smoothstep(0.08, 0.75, h)), vec3(0.93, 0.98, 1.0), foam * 0.8), foam);
}
`;

/** The chart's lines: a shade under them and light on them, so they read over foam and over the dark. */
const CHART = `float line = smoothstep(0.1, 0.75, c.a);
  v = mix(v, toLinear(uLight) * (0.35 + 1.0 * day), line * 0.9);`;

const folder = (open: boolean) => `#version 300 es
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
${open ? waves(false) : ''}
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
${open ? '  vec4 water = sea(d, soft * uFrost, m);\n  c.rgb = water.rgb;\n  s.a = 1.0 - 0.8 * water.a;\n' : ''}  vec3 col = toLinear(c.rgb);
  if (uTint.w > 0.5) col = mix(uTint.rgb * 0.16, mix(uTint.rgb, vec3(1.0), 0.42), c.r);

  float facing = dot(n, SUN);
  float day = smoothstep(-0.12, 0.3, facing);
  float lit = max(dot(m, sun), 0.0) * day;
  vec3 v = col * (0.028 + 2.1 * lit);
  // The sun on water and gilt.
  vec3 h = normalize(sun + uTurn * vec3(0, 0, 1));
  v += toLinear(mix(uAir, vec3(1.0), 0.3)) * pow(max(dot(m, h), 0.0), 60.0) * s.a * day * 0.8;
  // Fires and towns show as the day goes.
  ${open ? CHART : 'v += toLinear(uLight) * c.a * c.a * (0.12 + 2.6 * (1.0 - smoothstep(-0.05, 0.42, facing)));'}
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

export const DRAW = folder(false);
/** A world of open water. */
export const DRAW_WAVES = folder(true);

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
  float fine = float(textureSize(uCloudMap, 0).x) * 0.645;
  if (r - uMelt < 0.004) {
    // The melt: plates of crust that drift apart over the bright rock.
    float c = cos(uHeat), s = sin(uHeat);
    vec3 a = vec3(c * q.x + s * q.z, q.y, c * q.z - s * q.x);
    float far = max(log2(foot / uMelt * fine), 0.0);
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
  float vein = abs(textureLod(uCloudMap, normalize(q + 1.6 * p.zxy), max(log2(foot * fine), 0.0)).r - 0.36 - 0.05 * g.r);
  float seam = exp(-vein * 60.0) * smoothstep(0.3, 0.85, depth);
  v = col * lit + hot(0.25 + 0.6 * bed.a) * bed.a * 0.7 + hot(0.7) * seam * 0.45 + air;
  return 1.0;
}
`;

/** Light to a colour on the screen, unless the finish (finish.ts) comes after and does it there. */
const SCREEN = `
uniform float uRaw;      // 1 when the finish follows
vec3 toScreen(vec3 c) {
  if (uRaw > 0.5) return max(c, 0.0);
  c = c * (1.0 + 0.08 * c) / (1.0 + 0.62 * c);
  return pow(max(c, 0.0), vec3(0.4545));
}`;

/**
 * For a world lit by its own fires, under a low sun: what each fire throws on
 * the ground round it, and ground finer than the map holds.
 */
const FIRES = 4;
const LIT_PARTS = `
uniform vec4 uFires[${FIRES}];  // place on the planet, strength now
vec3 blaze(vec3 d, vec3 m, float wrap) {
  float e = 0.0;
  for (int i = 0; i < ${FIRES}; i++) {
    vec3 to = uFires[i].xyz * 1.09 - d;
    float d2 = dot(to, to);
    e += uFires[i].w * max(dot(m, to) * inversesqrt(d2) + wrap, 0.0) / (1.0 + wrap) * 0.010 / pow(d2 + 0.012, 1.5);
  }
  // The small springs between them have no place of their own here. Their light is in the map, and spreads in its small sizes.
  float wide = log2(float(textureSize(uColorMap, 0).x)) - 5.0;
  e += 1.1 * (textureLod(uColorMap, d, wide).a + 1.5 * textureLod(uColorMap, d, wide + 1.0).a);
  return vec3(1.0, 0.36, 0.10) * e;
}
/** Rough ground at a scale. Turned, so that the scales do not line up. */
const mat3 ASKEW = mat3(0.36, 0.48, -0.8, -0.8, 0.6, 0.0, 0.48, 0.64, 0.6);
vec3 rough(vec3 d, float scale) {
  vec3 w = d * d;
  w *= w;
  w /= w.x + w.y + w.z;
  return w.x * texture(uGrainMap, d.yz * scale).rgb + w.y * texture(uGrainMap, d.zx * scale + 0.37).rgb + w.z * texture(uGrainMap, d.xy * scale + 0.71).rgb - vec3(0.5);
}
`;

/**
 * A planet from low orbit: seen by an eye close to it, with cloud, air, fine
 * grain and stars. Lengths are planet radii; the picture runs from -1 to 1 in
 * height. The lens is shifted, not turned, so the edge stays a true circle.
 */
const orbit = (core: boolean, lit: boolean, open = false) => `#version 300 es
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
uniform float uDay;      // 1 as ever, less when a holiday is kept at night
out vec4 outColor;

uniform vec3 uSun;       // the sun, seen from the eye

vec3 toLinear(vec3 c) { return c * c * (c * 0.305 + 0.682) + c * 0.0125; }
${SCREEN}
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

${open ? waves(true) : ''}${lit ? LIT_PARTS : ''}${core ? CORE_PARTS : ''}void main() {
  vec2 s = (uv * 2.0 - 1.0) * vec2(uAspect, 1.0);
  vec3 ray = normalize(vec3((s - uAt) / uFocal, -1.0));
  vec3 eye = vec3(0, 0, uEye);
  float along = -dot(eye, ray);
  float r = sqrt(max(uEye * uEye - along * along, 0.0));
  float soft = uPx * along / uFocal;
  float a = 1.0 - smoothstep(1.0 - soft, 1.0 + soft, r);

  vec3 n = normalize(eye + ray * (along - sqrt(max(1.0 - r * r, 0.0))));
  vec3 d = uTurn * n;
  vec3 sun = uTurn * uSun;
  float facing = dot(n, uSun);
  float day = smoothstep(-0.12, 0.34, facing) * uDay;
  float look = max(dot(n, -ray), 0.0);

  // The ground.
${lit ? `  vec3 g1 = vec3(0), g2 = vec3(0), g3 = vec3(0), spot = d;
  if (uGrain > 0.0) {
    g1 = rough(d, 3.0);
    g2 = rough(ASKEW * d, 9.0);
    g3 = rough(d.yzx, 27.0);
    // The map is coarser than the screen: its borders are broken up between its points.
    spot = normalize(d + 0.012 * g1.brg + 0.007 * g2.gbr + 0.003 * g3.rbg);
  }` : '  vec3 spot = d;'}
  vec4 c = texture(uColorMap, spot);
  vec4 sl = texture(uSlopeMap, spot);
  vec3 m = sl.xyz * 2.0 - 1.0;
${open ? '  vec4 water = sea(d, 0.0, m);\n  c.rgb = water.rgb;\n  sl.a = 0.5 * (1.0 - water.a);\n' : ''}  vec3 col = toLinear(c.rgb);
${lit ? `  // Slopes along the ground, from all three scales.
  vec3 east = normalize(cross(vec3(0.02, 1.0, 0.0), d));
  vec2 slope = 0.55 * g1.rg + 0.6 * g2.rg + 0.5 * g3.rg;
  float stony = uGrain * (1.0 - 0.85 * sl.a);
  m += stony * (east * slope.x + cross(d, east) * slope.y);
  col *= clamp(1.0 + stony * (1.6 * g1.b + 1.3 * g2.b + 1.0 * g3.b), 0.3, 1.6);` : `  if (uGrain > 0.0) {
    vec3 w = d * d * d * d;
    w /= w.x + w.y + w.z;
${open ? '    // On water the grain is chop, and it runs too.\n    vec2 by = uClock * ROUND * vec2(1194.0, 503.0), against = uClock * ROUND * vec2(-1068.0, 1948.0);' : '    const vec2 by = vec2(0), against = vec2(0);'}
    vec3 gx = texture(uGrainMap, d.yz * 5.0 + by).rgb + 0.6 * texture(uGrainMap, d.yz * 17.0 + against).rgb;
    vec3 gy = texture(uGrainMap, d.zx * 5.0 + by).rgb + 0.6 * texture(uGrainMap, d.zx * 17.0 + against).rgb;
    vec3 gz = texture(uGrainMap, d.xy * 5.0 + by).rgb + 0.6 * texture(uGrainMap, d.xy * 17.0 + against).rgb;
    gx -= 0.8; gy -= 0.8; gz -= 0.8;
    float rough = uGrain * (1.0 - 0.75 * sl.a);
    m += rough * (w.x * vec3(0, gx.r, gx.g) + w.y * vec3(gy.g, 0, gy.r) + w.z * vec3(gz.r, gz.g, 0));
    col *= 1.0 + 0.5 * rough * dot(w, vec3(gx.b, gy.b, gz.b));
  }`}
  m = normalize(m);
${lit ? `  // Cloud, torn finer than its map, with sides that take the light.
  vec3 there = drift(d), p1 = vec3(0), p2 = vec3(0);
  if (uGrain > 0.0) {
    p1 = rough(ASKEW * there, 6.0);
    p2 = rough(there.zxy, 19.0);
  }
  float dense = texture(uCloudMap, there).r + 0.20 * p1.b + 0.13 * p2.b;
  float body = max(dense - uClear, 0.0) / 0.5;
  vec2 puff = 0.5 * p1.rg + 0.45 * p2.rg;
  float side = dot(normalize(d + 0.55 * (east * puff.x + cross(d, east) * puff.y)), sun) - facing;
  side += 1.6 * (texture(uCloudMap, there).r - texture(uCloudMap, drift(normalize(d + (sun - d * facing) * 0.006))).r);
  float over = (1.0 - exp(-3.4 * body * body))` : '  float over = cloud(d)'}${core ? ' * smoothstep(0.0, 0.12, acos(clamp(dot(d, uAxis), -1.0, 1.0)) - uOpen)' : ''};
${lit ? `  // The shadow of the cloud: long under a low sun, and softer the farther it falls.
  vec3 reach = (sun - d * facing) * 0.011 / max(facing, 0.3);
  float shade = 0.4 * cloud(normalize(d + reach)) + 0.35 * cloud(normalize(d + reach * 2.0)) + 0.25 * cloud(normalize(d + reach * 3.2));` : '  float shade = cloud(normalize(d + (sun - d * facing) * 0.022));'}
  float lit = max(dot(m, sun), 0.0) * day * (1.0 - ${lit ? '0.85' : '0.6'} * shade);
${lit ? '  // Grass and water take the strength of the fire and not its orange, and ground in daylight little of it, so that they keep their own colour.\n  vec3 fire = blaze(d, m, 0.4) * (1.0 - 0.7 * day);\n  float green = smoothstep(0.05, 0.3, (col.g - col.r) / max(col.g, 0.02));\n  fire = mix(fire, vec3(0.9, 1.0, 0.85) * dot(fire, vec3(0.2126, 0.7152, 0.0722)), max(0.85 * green, 0.55 * smoothstep(-0.2, 0.25, facing)));\n  vec3 v = col * (vec3(0.012, 0.015, 0.021) + vec3(0.018, 0.024, 0.036) * max(dot(m, uTurn * vec3(0.62, 0.1, 0.78)), 0.0) * (1.0 - 0.6 * over) + vec3(2.25, 2.25, 2.2) * lit + fire);' : '  vec3 v = col * (0.022 + 1.9 * lit);'}
  vec3 h = normalize(uSun - ray);
  float shine = max(dot(m, uTurn * h), 0.0);
  v += toLinear(mix(uAir, vec3(1.0), 0.4)) * (pow(shine, 90.0) * 0.9 + pow(shine, 14.0) * 0.12) * sl.a * day * (1.0 - shade);
  ${open ? CHART : `v += toLinear(uLight) * c.a * c.a * (${lit ? '0.5 + 9.0 * c.a * c.a * c.a * c.a + 1.6' : '0.3 + 1.4 * c.a * c.a + 3.2'} * (1.0 - smoothstep(-0.05, 0.42, facing) * uDay)) * (1.0 - 0.7 * over);`}

  // Cloud, lit from the side by what it has in front of it.
  float thick = over - shade;
  vec3 white = toLinear(uCloud) * (0.012 + day * max(0.35 + 1.05 * facing + 1.3 * thick${lit ? ' + 1.1 * side' : ''}, 0.12));
${lit ? '  white += toLinear(uCloud) * blaze(d, d, 0.6) * 0.35 * (1.0 - 0.7 * day);\n' : ''}  v = mix(v, white, over * 0.93);

  // Air: thin overhead, deep toward the edge, warm where the sun is low.
  vec3 sky = toLinear(uAir);
  vec3 dusk = mix(vec3(1.0, 0.36, 0.12), sky, smoothstep(-0.05, 0.26, facing));
  float deep = pow(1.0 - look, 3.2);
  float glow = smoothstep(-0.16, 0.34, facing) * mix(0.3, 1.0, uDay);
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
  space = min(space, vec3(1.0));
  if (uRaw > 0.5) space = toLinear(space);
  outColor = vec4(mix(space, ground, a), mix(behind, 1.0, a));
}`;

export const ORBIT = orbit(false, false);
/** A world of open water. */
export const ORBIT_WAVES = orbit(false, false, true);
/** A world lit by its own fires. */
export const ORBIT_LIT = orbit(false, true);
/** The same with a way down to its core. */
export const ORBIT_CORE = orbit(true, true);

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
uniform float uDay;
uniform vec3 uSun;       // the sun, seen from the eye`;

/** Leaves out what the planet itself hides. */
const BEHIND = `
uniform float uEye;
uniform float uDay;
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
  vUp = dot(up * uTurn, uSun);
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
uniform vec3 uSun;       // the sun, seen from the eye
${BEHIND}${SCREEN}
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main() {
  if (behind(vAt)) discard;
  float day = smoothstep(-0.12, 0.34, vUp) * uDay;
  // Two kinds of marble, as on the one in Washington: the work stopped a third of the way up.
  vec3 marble = mix(vec3(0.74, 0.69, 0.60), vec3(0.95, 0.94, 0.90), smoothstep(0.27, 0.28, vOn.y));
  // Lines of a deed, cut into each side, once the shaft is near enough to show them.
  float row = vOn.y * 46.0;
  float word = step(0.24, hash(vec2(floor(vOn.x * 5.0 + vSeed * 9.0), floor(row) + vSeed * 50.0)));
  float cut = step(abs(vOn.x), 0.68) * step(0.32, vOn.y) * step(vOn.y, 0.84) * word * smoothstep(0.5, 0.6, fract(row)) * (1.0 - smoothstep(0.35, 0.8, fwidth(row)));
  marble *= 1.0 - 0.45 * cut * (1.0 - vOn.z);
  vec3 v = marble * (0.02 + day * (0.3 + 1.7 * max(dot(normalize(vFacing), uSun), 0.0)));
  // The tip is lit when the transaction closes.
  vec3 lamp = pow(uLight, vec3(2.2));
  v += lamp * vOn.z * vWhole * mix(1.5, 0.35, day);
  v += lamp * 0.25 * (1.0 - day) * smoothstep(0.5, 0.0, vOn.y);
  outColor = vec4(toScreen(v), 1.0);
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
  vec3 sun = uTurn * uSun;
  float high = dot(up, sun);
  vec3 away = -normalize(sun - up * high);
  float reach = min(aStands.w * aBuilt * sqrt(1.0 - high * high) / max(high, 0.05), 0.5);
  float wide = aStands.w / 18.0 * (1.0 - 0.45 * aAlong.x);
  vec3 p = normalize(up + away * reach * aAlong.x + cross(up, away) * wide * aAlong.y);
  vAt = p * uTurn;
  vDark = uDay * 0.62 * smoothstep(0.02, 0.2, high) * (1.0 - 0.4 * aAlong.x);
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
  vUp = dot(up * uTurn, uSun);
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
uniform vec3 uSun;       // the sun, seen from the eye
${BEHIND}${SCREEN}
void main() {
  if (behind(vAt)) discard;
  float day = smoothstep(-0.12, 0.34, vUp) * uDay;
  vec3 n = normalize(vFacing);
  if (dot(n, vec3(0, 0, uEye) - vAt) < 0.0) n = -n;
  vec3 made = vMade < 0.5 ? mix(vec3(0.40, 0.35, 0.29), vec3(0.62, 0.55, 0.45), vHigh)
            : vMade < 1.5 ? vec3(0.11, 0.13, 0.17)
            : vMade < 2.5 ? vec3(0.05, 0.05, 0.06)
            : vMade < 3.5 ? mix(vec3(0.34, 0.22, 0.12), vec3(0.93, 0.86, 0.70), smoothstep(0.1, 1.0, vHigh))
            : mix(vec3(0.012, 0.04, 0.02), vec3(0.05, 0.12, 0.05), vHigh);
  vec3 v = made * (0.015 + day * (0.26 + 1.6 * max(dot(n, uSun), 0.0)));
  if (vMade > 1.5 && vMade < 2.5) v += pow(uLight, vec3(2.2)) * mix(2.2, 0.12, day);
  outColor = vec4(toScreen(v), 1.0);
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
  vec3 sun = uTurn * uSun;
  float high = dot(up, sun);
  vec3 away = -normalize(sun - up * high);
  float reach = min(sqrt(1.0 - high * high) / max(high, 0.05), 3.0);
  vAt = normalize(up + (across + away * reach * max(aAt.y, 0.0)) * aStands.w) * uTurn;
  vDark = uDay * 0.6 * smoothstep(0.02, 0.2, high);
  gl_Position = seen(vAt);
}`;

/** What goes round the planet (trains.ts): each corner is carried to its own place on the round. */
const TRAIN = `
layout(location = 0) in vec3 aAt;       // right, up, ahead
layout(location = 1) in vec3 aOut;
layout(location = 2) in vec4 aColor;    // w = own light
layout(location = 3) in vec2 aRun;      // how far ahead of the train's middle, how far a hoof swings
uniform vec4 uRound;     // cosine and sine of its latitude, height, size of a unit
uniform vec3 uMove;      // gallop, rise and fall, angle from one train to the next
uniform mat3 uLean;      // the round's own axis
uniform float uLon;      // where on the round the train is
void stand(out vec3 p, out vec3 n, out vec3 up) {
  bool stays = aRun.y > 9.0;
  float far = 1.0 + uRound.z;
  float lon = stays ? aRun.x : uLon + aRun.x * uRound.w / (far * uRound.x);
  // Each piece is a little higher or lower than the one before.
  far += uMove.y * sin(uLon * 14.0 - aRun.x * 0.7);
  up = vec3(uRound.x * sin(lon), uRound.y, uRound.x * cos(lon));
  vec3 ahead = vec3(cos(lon), 0.0, -sin(lon));
  vec3 q = aAt * uRound.w;
  if (stays) {
    // Taken up as a train comes by, back once it is far off.
    float since = mod(uLon - lon, uMove.z);
    q *= smoothstep(0.4, 0.55, since / uMove.z) * (1.0 - smoothstep(0.1, 0.05, uMove.z - since));
  } else {
    q.z += aRun.y * uRound.w * sin(uLon * uMove.x + aRun.x * 2.3);
  }
  mat3 f = mat3(cross(up, ahead), up, ahead);
  p = (uLean * (up * far + f * q)) * uTurn;
  n = (uLean * (f * aOut)) * uTurn;
  up = (uLean * up) * uTurn;
}`;

/** What is put up on the planet (dressing.ts), already in its place. */
const DRESSING = `
layout(location = 0) in vec3 aAt;
layout(location = 1) in vec3 aOut;
layout(location = 2) in vec4 aColor;
layout(location = 3) in vec2 aRun;      // see dressing.ts
uniform float uClock;
void stand(out vec3 p, out vec3 n, out vec3 up) {
  p = aAt;
  up = normalize(aAt);
  if (aRun.x >= 0.0) p += aOut * aRun.y * sin(uClock * 5.0 * aRun.x + aRun.y * 200.0);
  // Lines not drawn yet lie under the ground.
  else if (uClock * 0.22 + aRun.x + 1.0 < aRun.y) p *= 0.5;
  p = p * uTurn;
  n = aOut * uTurn;
  up = up * uTurn;
}`;

const solid = (stand: string) => `#version 300 es
precision highp float;
${EYE}
${stand}
out vec3 vAt;
out vec3 vFacing;
out vec4 vColor;
out float vUp;
void main() {
  vec3 up;
  stand(vAt, vFacing, up);
  vColor = aColor;
  vUp = dot(up, uSun);
  gl_Position = seen(vAt);
}`;

/** The shadow: each corner followed away from the sun until it meets the ground. */
const shaded = (stand: string) => `#version 300 es
precision highp float;
${EYE}
${stand}
out vec3 vAt;
out float vDark;
void main() {
  vec3 p, n, up;
  stand(p, n, up);
  float b = dot(p, uSun);
  float c = b * b - dot(p, p) + 1.0;
  vAt = normalize(p - uSun * (b - sqrt(max(c, 0.0))));
  vDark = 0.5 * smoothstep(0.05, 0.3, dot(vAt, uSun)) * step(0.0, c) * step(0.0, b) * step(0.99, dot(p, p)) * uDay;
  gl_Position = seen(vAt);
}`;

export const TRAIN_VERT = solid(TRAIN);
export const TRAIN_SHADOW_VERT = shaded(TRAIN);
export const DRESSING_VERT = solid(DRESSING);
export const DRESSING_SHADOW_VERT = shaded(DRESSING);

export const FESTIVE = `#version 300 es
precision highp float;
in vec3 vAt;
in vec3 vFacing;
in vec4 vColor;
in float vUp;
out vec4 outColor;
uniform vec3 uSun;       // the sun, seen from the eye
${BEHIND}${SCREEN}
void main() {
  if (behind(vAt)) discard;
  vec3 n = normalize(vFacing);
  if (dot(n, vec3(0, 0, uEye) - vAt) < 0.0) n = -n;
  // It stays in the sun a little longer than the ground.
  float day = smoothstep(-0.3, 0.2, vUp) * mix(0.25, 1.0, uDay);
  vec3 v = vColor.rgb * (0.07 + day * (0.42 + 1.9 * max(dot(n, uSun), 0.0)));
  v += vColor.rgb * vColor.a * 2.5;
  outColor = vec4(toScreen(v), 1.0);
}`;

/** Fireworks, petals, flames, signals (sparks.ts). */
export const SPARK_VERT = `#version 300 es
precision highp float;
layout(location = 0) in vec4 aP;
layout(location = 1) in vec4 aD;
uniform highp int uKind;
uniform float uClock;
uniform float uTall;     // half the picture's height, in pixels
flat out vec3 vAt;
flat out vec4 vColor;    // w = how solid
flat out vec2 vSpin;
flat out float vSeed;
${EYE}
void main() {
  vec3 p = aP.xyz;
  float size = 0.01;
  float spin = 0.0;
  vSeed = aP.w;
  vColor = vec4(1);
  if (uKind == 0) {
    float t = fract(uClock / 4.2 + aP.w);
    float trail = fract(aD.w + 0.001) ;
    float rise = min(t / 0.24, 1.0);
    float g = max((t - 0.24) / 0.76 - trail * 0.3, 0.0);
    float high = 0.2 + 0.1 * fract(aP.w * 7.0);
    vec3 up = p;
    p = up * (1.0 + high * (1.0 - (1.0 - rise) * (1.0 - rise)) - 0.1 * g * g);
    p += aD.xyz * (0.12 + 0.05 * fract(aP.w * 13.0)) * (1.0 - exp(-5.0 * g));
    float hue = floor(aD.w + 0.001);
    vec3 c = hue < 0.5 ? vec3(1.0, 0.16, 0.14) : hue < 1.5 ? vec3(1.0, 0.95, 0.86) : hue < 2.5 ? vec3(0.3, 0.5, 1.0) : vec3(1.0, 0.72, 0.28);
    float glow = t < 0.24 ? 0.1 : pow(1.0 - g, 1.4) * (1.0 - trail * 2.2) * step(0.001, g + 1.0 - trail * 9.0);
    vColor = vec4(mix(vec3(1.0, 0.95, 0.85), c, smoothstep(0.0, 0.12, g)), glow);
    size = 0.016 * (1.0 - trail * 1.5);
  } else if (uKind == 1) {
    float turn = uClock * (0.012 + 0.012 * aP.w);
    p = vec3(cos(turn) * p.x + sin(turn) * p.z, p.y, cos(turn) * p.z - sin(turn) * p.x);
    p.y += 0.03 * sin(uClock * 0.35 + aP.w * 40.0);
    p = normalize(p) * (1.0 + aD.w + 0.006 * sin(uClock * 0.8 + aP.w * 90.0));
    spin = uClock * (0.5 + aP.w) + aP.w * 30.0;
    float day = smoothstep(-0.3, 0.3, dot(p * uTurn, uSun)) * uDay;
    vColor = vec4(aD.rgb * (0.18 + 0.82 * day), 0.96);
    size = 0.012 + 0.01 * fract(aP.w * 17.0);
  } else if (uKind == 2) {
    vec4 foot = seen(p * uTurn), tip = seen(p * (1.0 + aP.w) * uTurn);
    vec2 way = (tip.xy / tip.w - foot.xy / foot.w) * vec2(uAspect, 1.0);
    spin = atan(way.x, way.y);
    size = aP.w * 2.0;
    // From above it is short.
    float full = aP.w * uFocal / foot.w;
    vColor.x = clamp(length(way) / full, 0.55, 1.0);
    // Seen from straight above, the flame still has some height.
    vec3 q = p * uTurn;
    q.xy += normalize(way + vec2(0.0, 1e-4)) * aP.w * 0.45 * vColor.x;
    p = uTurn * (q + vec3(0, 0, aP.w));
    vSeed = aD.w;
  } else {
    bool ring = aD.w > 9.0;
    if (ring) {
      float r = fract(uClock * 0.16 + aP.w);
      p = normalize(p + aD.xyz * r * 0.2) * 1.004;
      vColor = vec4(0.35, 0.95, 1.0, 0.75 * (1.0 - r) * smoothstep(0.0, 0.1, r));
      size = 0.009;
    } else {
      float w = acos(clamp(dot(p, aD.xyz), -1.0, 1.0));
      float s = aP.w;
      p = (sin((1.0 - s) * w) * p + sin(s * w) * aD.xyz) / sin(w);
      p *= 1.004 + 0.3 * w * s * (1.0 - s);
      float head = fract(uClock * 0.17 + aD.w) * 1.5;
      float after = head - s;
      float pulse = after < 0.0 ? 0.0 : exp(-after * 9.0);
      vColor = vec4(mix(vec3(0.18, 0.75, 0.9), vec3(0.9, 1.0, 1.0), pulse), 0.16 + 0.84 * pulse);
      size = 0.007 + 0.012 * pulse;
    }
  }
  vAt = p * uTurn;
  vSpin = vec2(cos(spin), sin(spin));
  gl_Position = seen(vAt);
  gl_PointSize = max(size * uFocal / (uEye - vAt.z) * uTall, 1.5);
}`;

export const SPARK = `#version 300 es
precision highp float;
flat in vec3 vAt;
flat in vec4 vColor;
flat in vec2 vSpin;
flat in float vSeed;
uniform highp int uKind;
uniform float uClock;
uniform float uRaw;      // 1 when the finish follows
out vec4 outColor;
${BEHIND}
void main() {
  if (behind(vAt)) discard;
  vec2 q = gl_PointCoord * 2.0 - 1.0;
  q.y = -q.y;
  q = vec2(q.x * vSpin.x - q.y * vSpin.y, q.x * vSpin.y + q.y * vSpin.x);
  if (uKind == 1) {
    // A petal: an oval with a notch.
    float edge = length(q * vec2(1.0, 1.7)) + 0.35 * smoothstep(0.3, 0.0, abs(q.y)) * smoothstep(0.4, 1.0, q.x);
    float a = (1.0 - smoothstep(0.75, 0.95, edge)) * vColor.a;
    outColor = vec4(vColor.rgb * (0.86 + 0.14 * q.x) * a, a);
  } else if (uKind == 2) {
    float t = uClock * 2.6 + vSeed * 40.0;
    q.y /= vColor.x;
    float y = (q.y + 0.75) / 1.5;
    float sway = (0.05 * sin(y * 5.0 - t * 2.1) + 0.03 * sin(y * 12.0 - t * 3.7)) * y;
    float wide = 0.42 * pow(max(1.0 - y, 0.0), 0.9) * smoothstep(-0.05, 0.16, y) * (1.0 + 0.16 * sin(t * 1.7));
    float in_ = 1.0 - abs(q.x + sway) / max(wide, 0.001);
    float body = smoothstep(0.0, 0.35, in_) * step(0.0, wide);
    float heat = clamp(in_ * 1.1 - y * 0.55, 0.0, 1.0);
    vec3 c = mix(vec3(0.95, 0.2, 0.03), vec3(1.0, 0.72, 0.18), smoothstep(0.0, 0.45, heat));
    c = mix(c, vec3(1.0, 0.96, 0.75), smoothstep(0.45, 0.9, heat));
    // Its light on the snow and the smoke.
    float glow = 0.5 * exp(-dot(q - vec2(0, -0.35), q - vec2(0, -0.35)) * 4.5) * (1.0 - smoothstep(0.75, 1.0, length(q)));
    outColor = vec4(c * body, body) + vec4(1.0, 0.42, 0.1, 0.75) * glow * (1.0 - body);
  } else {
    float a = pow(max(1.0 - length(q), 0.0), 1.3) * vColor.a;
    outColor = vec4(vColor.rgb * min(a * 1.8, 1.0), min(a * 1.8, 1.0));
  }
  // These are drawn in the screen's own colours.
  if (uRaw > 0.5) outColor.rgb = pow(outColor.rgb, vec3(2.2)) * 2.0;
}`;
