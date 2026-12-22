/**
 * Draws planets. Each world is painted once onto the faces of a cube
 * (shaders.ts); after that a planet costs two texture reads a pixel. One hidden
 * WebGL canvas draws every planet asked for and hands each its own square.
 */
import { bake, DRAW, VERT } from './shaders';
import { LOOKS, WORLDS, type World } from './worlds';

export interface Shot {
  ctx: CanvasRenderingContext2D;
  /** Side of the square, in canvas pixels. */
  size: number;
  world: World;
  tint: [number, number, number] | null;
  /** View to planet, by columns (turn.ts). */
  turn: Float32Array;
  /** Half the picture, in planet radii. */
  span: number;
  /** Top edge of the frosted glass, in planet radii from the middle. */
  pane: number;
  /** 0 at rest, 1 when the folder is open: a little more air. */
  lift: number;
}

interface Baked {
  color: WebGLTexture;
  slope: WebGLTexture;
  /** Cube faces painted so far. */
  faces: number;
}

export const toRgb = (hex: string): [number, number, number] => {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};
const linear = (c: number) => c ** 2.2;

/** A shader program that the browser builds in the background where it can. */
class Program {
  private gl: WebGL2RenderingContext;
  private p: WebGLProgram;
  private done: number | undefined;
  private linked = false;
  private places = new Map<string, WebGLUniformLocation | null>();

  constructor(gl: WebGL2RenderingContext, frag: string) {
    this.gl = gl;
    this.done = gl.getExtension('KHR_parallel_shader_compile')?.COMPLETION_STATUS_KHR;
    this.p = gl.createProgram()!;
    for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, frag]] as const) {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      gl.attachShader(this.p, s);
    }
    gl.linkProgram(this.p);
  }

  /** False while the browser still builds it. Asking does not hold up the page. */
  ready(): boolean {
    const { gl, p } = this;
    if (this.linked) return true;
    if (gl.isContextLost()) return false;
    if (this.done && !gl.getProgramParameter(p, this.done)) return false;
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      if (gl.isContextLost()) return false;
      const logs = gl.getAttachedShaders(p)!.map((s) => gl.getShaderInfoLog(s)).join('\n');
      throw new Error(`Planet shader: ${gl.getProgramInfoLog(p)}\n${logs}`);
    }
    return (this.linked = true);
  }

  use() {
    this.gl.useProgram(this.p);
  }

  at(name: string) {
    if (!this.places.has(name)) this.places.set(name, this.gl.getUniformLocation(this.p, name));
    return this.places.get(name)!;
  }
}

export class Painter {
  readonly canvas = document.createElement('canvas');
  private gl: WebGL2RenderingContext;
  private bakes = new Map<World, Program>();
  private draw: Program;
  private worlds = new Map<World, Baked>();
  private face: number;
  /** Worlds this machine cannot build. Their still picture stays. */
  readonly broken = new Set<World>();
  /** The graphics driver dropped the canvas. Make a new Painter. */
  lost = false;

  constructor(face: number) {
    const gl = this.canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, powerPreference: 'low-power' });
    if (!gl) throw new Error('No WebGL 2');
    this.gl = gl;
    this.face = face;
    this.draw = new Program(gl, DRAW);
    gl.bindVertexArray(gl.createVertexArray());
    this.canvas.addEventListener('webglcontextlost', () => (this.lost = true));
  }

  has(world: World) {
    return this.worlds.get(world)?.faces === 6;
  }

  /** Start building what a world needs; true once it can be painted. */
  ready(world: World): boolean {
    if (this.broken.has(world)) return false;
    let p = this.bakes.get(world);
    if (!p) this.bakes.set(world, (p = new Program(this.gl, bake(WORLDS.indexOf(world)))));
    const drawn = this.draw.ready();
    try {
      return p.ready() && drawn;
    } catch (e) {
      console.warn(e);
      this.broken.add(world);
      return false;
    }
  }

  /** Paint a world, a few cube faces a call. Call again until has() is true. */
  paint(world: World, faces = 6) {
    if (!this.ready(world)) return;
    const program = this.bakes.get(world)!;
    const { gl, face } = this;
    const levels = Math.log2(face) + 1;
    const cube = () => {
      const t = gl.createTexture()!;
      gl.bindTexture(gl.TEXTURE_CUBE_MAP, t);
      gl.texStorage2D(gl.TEXTURE_CUBE_MAP, levels, gl.RGBA8, face, face);
      gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      return t;
    };
    let baked = this.worlds.get(world);
    if (!baked) this.worlds.set(world, (baked = { color: cube(), slope: cube(), faces: 0 }));
    const until = Math.min(6, baked.faces + faces);
    const target = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, target);
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
    gl.viewport(0, 0, face, face);
    program.use();
    for (let f = baked.faces; f < until; f++) {
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_CUBE_MAP_POSITIVE_X + f, baked.color, 0);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_CUBE_MAP_POSITIVE_X + f, baked.slope, 0);
      gl.uniform1i(program.at('uFace'), f);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.deleteFramebuffer(target);
    baked.faces = until;
    if (until < 6) return;
    for (const t of [baked.color, baked.slope]) {
      gl.bindTexture(gl.TEXTURE_CUBE_MAP, t);
      gl.generateMipmap(gl.TEXTURE_CUBE_MAP);
    }
  }

  /** Drop every painted world but one. A large world takes tens of megabytes. */
  keepOnly(world: World) {
    for (const [w, { color, slope }] of this.worlds) {
      if (w === world) continue;
      this.gl.deleteTexture(color);
      this.gl.deleteTexture(slope);
      this.worlds.delete(w);
    }
  }

  /** Draw all planets into one sheet and hand each its square. */
  sheet(list: Shot[]) {
    if (list.length === 0) return;
    const { gl, canvas, draw } = this;
    const cell = Math.max(...list.map((f) => f.size));
    const cols = Math.ceil(Math.sqrt(list.length));
    const rows = Math.ceil(list.length / cols);
    if (canvas.width < cols * cell || canvas.height < rows * cell) {
      canvas.width = Math.max(canvas.width, cols * cell);
      canvas.height = Math.max(canvas.height, rows * cell);
    }
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    draw.use();
    gl.uniform1i(draw.at('uColorMap'), 0);
    gl.uniform1i(draw.at('uSlopeMap'), 1);
    gl.uniform1f(draw.at('uFrost'), Math.log2(this.face) - 3.2);
    list.forEach((f, i) => {
      const x = (i % cols) * cell;
      const y = Math.floor(i / cols) * cell;
      const { color, slope } = this.worlds.get(f.world)!;
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_CUBE_MAP, slope);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_CUBE_MAP, color);
      gl.viewport(x, canvas.height - y - f.size, f.size, f.size);
      gl.uniformMatrix3fv(draw.at('uTurn'), false, f.turn);
      gl.uniform1f(draw.at('uSpan'), f.span);
      gl.uniform1f(draw.at('uPx'), (2 * f.span) / f.size);
      gl.uniform1f(draw.at('uPane'), f.pane);
      gl.uniform1f(draw.at('uLift'), f.lift);
      const look = LOOKS[f.world];
      gl.uniform3fv(draw.at('uAir'), f.tint ?? toRgb(look.air));
      gl.uniform3fv(draw.at('uLight'), toRgb(look.light));
      const [r, g, b] = f.tint ?? [0, 0, 0];
      gl.uniform4f(draw.at('uTint'), linear(r), linear(g), linear(b), f.tint ? 1 : 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    });
    list.forEach((f, i) => {
      f.ctx.clearRect(0, 0, f.size, f.size);
      f.ctx.drawImage(canvas, (i % cols) * cell, Math.floor(i / cols) * cell, f.size, f.size, 0, 0, f.size, f.size);
    });
  }
}
