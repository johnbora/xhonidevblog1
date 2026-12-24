/**
 * The finish: the planet is drawn in its true light, brighter than a screen can
 * show, and brought to the screen here. What is too bright spreads into a glow,
 * and a film's curve holds colour in the fires and depth in the dark.
 */
import { Program } from './program';
import { VERT } from './shaders';

/** Sizes of glow, each half the one before. */
const GLOWS = 5;

/** Half the size. The first time, only what is brighter than the ground is kept. */
const DOWN = `#version 300 es
precision highp float;
in vec2 uv;
uniform sampler2D uFrom;
uniform float uFirst;
out vec4 outColor;
vec3 tap(vec2 at) {
  vec3 c = min(texture(uFrom, at).rgb, vec3(24.0));
  if (uFirst < 0.5) return c;
  float b = max(c.r, max(c.g, c.b));
  return c * max(b - 0.95, 0.0) / max(b, 1e-4) / (1.0 + 0.12 * b);
}
void main() {
  vec2 t = 1.0 / vec2(textureSize(uFrom, 0));
  outColor = vec4(0.25 * (tap(uv + t) + tap(uv - t) + tap(uv + vec2(t.x, -t.y)) + tap(uv + vec2(-t.x, t.y))), 1.0);
}`;

/** Back up, laid over the size above. */
const UP = `#version 300 es
precision highp float;
in vec2 uv;
uniform sampler2D uFrom;
out vec4 outColor;
void main() {
  vec2 t = 1.0 / vec2(textureSize(uFrom, 0));
  vec3 c = vec3(0);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    c += texture(uFrom, uv + vec2(x, y) * t).rgb * float((2 - abs(x)) * (2 - abs(y))) / 16.0;
  }
  outColor = vec4(c, 1.0);
}`;

/** The curve is a published fit of AgX by Benjamin Wrensch (MIT). */
const LAST = `#version 300 es
precision highp float;
in vec2 uv;
uniform sampler2D uScene;
uniform sampler2D uGlow;
uniform float uSeed;
uniform float uPlain;    // 1 for the planet's plain curve, which the melt was coloured by
out vec4 outColor;
vec3 film(vec3 c) {
  const mat3 into = mat3(0.842479, 0.0423282, 0.0423757, 0.0784336, 0.878469, 0.0784336, 0.0792237, 0.0791661, 0.879143);
  const mat3 back = mat3(1.196879, -0.0528969, -0.0529716, -0.0980209, 1.151903, -0.0980435, -0.0990297, -0.0989612, 1.151074);
  vec3 x = (clamp(log2(max(into * c, 1e-10)), -12.47393, 4.026069) + 12.47393) / 16.5;
  vec3 x2 = x * x, x4 = x2 * x2;
  return back * (15.5 * x4 * x2 - 40.14 * x4 * x + 31.96 * x4 - 6.868 * x2 * x + 0.4298 * x2 + 0.1191 * x - 0.00232);
}
float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
void main() {
  vec4 scene = texture(uScene, uv);
  vec3 light = scene.rgb + 0.24 * texture(uGlow, uv).rgb;
  vec3 c = film(light * 1.2);
  float grey = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = grey + (c - grey) * 1.16;
  c = (c - 0.46) * 1.16 + 0.46;
  vec3 plain = pow(light * (1.0 + 0.08 * light) / (1.0 + 0.62 * light), vec3(0.4545));
  c = mix(c, plain, uPlain);
  // A little grain keeps the dark side from breaking into bands. The empty sky has none.
  vec2 at = gl_FragCoord.xy + uSeed;
  c += (hash(at) + hash(at + 71.3) - 1.0) * 0.012 * scene.a;
  c = clamp(c, 0.0, 1.0);
  // The glow shows over the page's own dark as well.
  outColor = vec4(c, max(scene.a, max(c.r, max(c.g, c.b))));
}`;

interface Sheet {
  target: WebGLFramebuffer;
  map: WebGLTexture;
  w: number;
  h: number;
}

export class Finish {
  private programs: Program[];
  private sheets: Sheet[] = [];
  private smooth: { target: WebGLFramebuffer; color: WebGLRenderbuffer; depth: WebGLRenderbuffer } | null = null;
  private vao: WebGLVertexArrayObject;
  private size = '';

  private constructor(private gl: WebGL2RenderingContext) {
    this.programs = [DOWN, UP, LAST].map((f) => new Program(gl, f, VERT));
    this.vao = gl.createVertexArray()!;
  }

  /** Null where the browser cannot draw light brighter than the screen. */
  static make(gl: WebGL2RenderingContext): Finish | null {
    return gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float') ? new Finish(gl) : null;
  }

  ready(): boolean {
    return this.programs.map((p) => p.ready()).every(Boolean);
  }

  private fit(width: number, height: number) {
    const { gl } = this;
    if (this.size === `${width} ${height}`) return;
    this.drop();
    for (let i = 0; i <= GLOWS; i++) {
      const [w, h] = [Math.max(1, width >> i), Math.max(1, height >> i)];
      const map = gl.createTexture()!;
      gl.bindTexture(gl.TEXTURE_2D, map);
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA16F, w, h);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      const target = gl.createFramebuffer()!;
      gl.bindFramebuffer(gl.FRAMEBUFFER, target);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, map, 0);
      this.sheets.push({ target, map, w, h });
    }
    this.size = `${width} ${height}`;
  }

  /** Where the planet is to be drawn. solids: something stands on it or flies round it, and needs depth and clean edges. */
  begin(width: number, height: number, solids: boolean) {
    const { gl } = this;
    gl.activeTexture(gl.TEXTURE5);
    this.fit(width, height);
    if (!solids) return gl.bindFramebuffer(gl.FRAMEBUFFER, this.sheets[0]!.target);
    if (!this.smooth) {
      this.smooth = { target: gl.createFramebuffer()!, color: gl.createRenderbuffer()!, depth: gl.createRenderbuffer()! };
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.smooth.target);
      // At 4K the points are small enough for two samples, and four would take half a gigabyte.
      const samples = Math.min(width * height > 5e6 ? 2 : 4, (gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA16F, gl.SAMPLES) as Int32Array | null)?.[0] ?? 0);
      for (const [buffer, format, at] of [[this.smooth.color, gl.RGBA16F, gl.COLOR_ATTACHMENT0], [this.smooth.depth, gl.DEPTH24_STENCIL8, gl.DEPTH_STENCIL_ATTACHMENT]] as const) {
        gl.bindRenderbuffer(gl.RENDERBUFFER, buffer);
        gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, format, width, height);
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER, at, gl.RENDERBUFFER, buffer);
      }
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.smooth.target);
  }

  /** From what was drawn since begin() to the canvas. plain: how much of the plain curve is used, 0 to 1. */
  end(solids: boolean, seed: number, plain: number) {
    const { gl, sheets } = this;
    const [down, up, last] = this.programs as [Program, Program, Program];
    const [scene, ...glows] = sheets as [Sheet, ...Sheet[]];
    if (solids) {
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.smooth!.target);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, scene.target);
      gl.blitFramebuffer(0, 0, scene.w, scene.h, 0, 0, scene.w, scene.h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    }
    const before = gl.getParameter(gl.VERTEX_ARRAY_BINDING);
    gl.bindVertexArray(this.vao);
    gl.activeTexture(gl.TEXTURE5);
    const lay = (from: Sheet, to: Sheet) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, to.target);
      gl.viewport(0, 0, to.w, to.h);
      gl.bindTexture(gl.TEXTURE_2D, from.map);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    down.use();
    gl.uniform1i(down.at('uFrom'), 5);
    glows.forEach((to, i) => {
      gl.uniform1f(down.at('uFirst'), i ? 0 : 1);
      lay(sheets[i]!, to);
    });
    up.use();
    gl.uniform1i(up.at('uFrom'), 5);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    for (let i = glows.length - 1; i > 0; i--) lay(glows[i]!, glows[i - 1]!);
    gl.disable(gl.BLEND);

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, scene.w, scene.h);
    last.use();
    gl.uniform1i(last.at('uScene'), 5);
    gl.uniform1i(last.at('uGlow'), 6);
    gl.uniform1f(last.at('uSeed'), seed);
    gl.uniform1f(last.at('uPlain'), plain);
    gl.bindTexture(gl.TEXTURE_2D, scene.map);
    gl.activeTexture(gl.TEXTURE6);
    gl.bindTexture(gl.TEXTURE_2D, glows[0]!.map);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindVertexArray(before);
  }

  /** Give the memory back. The next begin() takes it again. */
  drop() {
    const { gl, smooth } = this;
    for (const { target, map } of this.sheets) {
      gl.deleteFramebuffer(target);
      gl.deleteTexture(map);
    }
    if (smooth) {
      gl.deleteFramebuffer(smooth.target);
      gl.deleteRenderbuffer(smooth.color);
      gl.deleteRenderbuffer(smooth.depth);
    }
    this.smooth = null;
    this.sheets = [];
    this.size = '';
  }
}
