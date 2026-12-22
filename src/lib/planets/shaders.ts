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
  ivec2 at = ivec2(uFace % 3, uFace / 3 + n * 2) * uSide + ivec2(gl_FragCoord.xy);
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
