/**
 * Draws planets. Each world comes as a map file and is laid once onto the faces
 * of a cube (shaders.ts); after that a planet costs two texture reads a pixel.
 * One hidden WebGL canvas draws every planet asked for and hands each its own
 * square.
 */
import { DRAW, UNPACK, VERT } from './shaders';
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
  private unpack: Program;
  /** Map files: on their way, then in hand until painted. */
  private maps = new Map<World, ImageBitmap | null>();
  private draw: Program;
  private worlds = new Map<World, Baked>();
  private face: number;
  /** Worlds whose map did not arrive. Their still picture stays. */
  readonly broken = new Set<World>();
  /** The graphics driver dropped the canvas. Make a new Painter. */
  get lost() {
    return this.gl.isContextLost();
  }

  /** face: side of a cube face in the map file. onLost: the canvas is gone; see lost. */
  constructor(face: 128 | 256 | 512, onLost: () => void) {
    const gl = this.canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, powerPreference: 'low-power' });
    if (!gl) throw new Error('No WebGL 2');
    this.gl = gl;
    this.face = face;
    this.canvas.addEventListener('webglcontextlost', onLost);
    this.unpack = new Program(gl, UNPACK);
    this.draw = new Program(gl, DRAW);
    gl.bindVertexArray(gl.createVertexArray());
  }

  has(world: World) {
    return this.worlds.has(world);
  }

  /** Send for a world's map; true once it can be painted. */
  ready(world: World): boolean {
    if (!this.maps.has(world)) {
      this.maps.set(world, null);
      this.fetchMap(world).catch((e) => {
        console.warn(e);
        this.broken.add(world);
      });
    }
    // Both are asked, so that a fault in either is heard.
    const [a, b] = [this.unpack.ready(), this.draw.ready()];
    return a && b && !!this.maps.get(world);
  }

  private async fetchMap(world: World) {
    const res = await fetch(`/planets/${world}-${this.face}.webp`);
    if (!res.ok) throw new Error(`Planet map ${world}: ${res.status}`);
    this.maps.set(world, await createImageBitmap(await res.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }));
  }

  /** Lay a world's map onto its cube. Only once ready() is true. */
  paint(world: World) {
    const { gl, face, unpack } = this;
    const image = this.maps.get(world)!;
    const map = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, map);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, image);
    image.close();
    this.maps.delete(world);

    const levels = Math.log2(face) + 1;
    const cube = () => {
      const t = gl.createTexture()!;
      gl.bindTexture(gl.TEXTURE_CUBE_MAP, t);
      gl.texStorage2D(gl.TEXTURE_CUBE_MAP, levels, gl.RGBA8, face, face);
      gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      return t;
    };
    const baked = { color: cube(), slope: cube() };
    gl.bindTexture(gl.TEXTURE_CUBE_MAP, null);
    const target = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, target);
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
    gl.viewport(0, 0, face, face);
    unpack.use();
    gl.uniform1i(unpack.at('uMap'), 0);
    gl.uniform1i(unpack.at('uSide'), face);
    for (let f = 0; f < 6; f++) {
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_CUBE_MAP_POSITIVE_X + f, baked.color, 0);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_CUBE_MAP_POSITIVE_X + f, baked.slope, 0);
      gl.uniform1i(unpack.at('uFace'), f);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.deleteFramebuffer(target);
    gl.deleteTexture(map);
    for (const t of [baked.color, baked.slope]) {
      gl.bindTexture(gl.TEXTURE_CUBE_MAP, t);
      gl.generateMipmap(gl.TEXTURE_CUBE_MAP);
    }
    this.worlds.set(world, baked);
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
