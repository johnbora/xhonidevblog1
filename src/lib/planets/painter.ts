/**
 * Draws planets. Each world comes as a map file and is laid once onto the faces
 * of a cube (shaders.ts); after that a planet costs two texture reads a pixel.
 * One hidden WebGL canvas draws every planet asked for and hands each its own
 * square.
 */
import { grainPixels } from './grain';
import { Program } from './program';
import { DRAW, OBELISK, OBELISK_VERT, ORBIT, ORBIT_CORE, SHADOW, SLEIGH, SLEIGH_SHADOW_VERT, SLEIGH_VERT, SHADOW_VERT, THING, THING_SHADOW_VERT, THING_VERT, UNPACK, VERT } from './shaders';
import { CORNER, ROUND, sleighMesh } from './sleigh';
import { strataPixels } from './strata';
import { antlers, highlands, obeliskMesh, obelisks, pine, shadowMesh, towerHouse, type Standing } from './standing';
import type { Camera, Vec3 } from './turn';
import { LOOKS, ORBITS, type World } from './worlds';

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

export interface CoreShot {
  /** The middle of the shaft, on the planet. */
  axis: Vec3;
  /** 0 shut, 1 open all the way down. */
  open: number;
  /** The melt's clock, in radians. */
  heat: number;
}

/** Half the shaft's width at the ground, in radians, and where the melt comes to rest, in planet radii. */
const SHAFT = 0.98;
const MELT = 0.36;

/** One planet from low orbit, over a whole canvas. */
export interface OrbitShot {
  ctx: CanvasRenderingContext2D;
  world: World;
  turn: Float32Array;
  camera: Camera;
  /** The cloud's own turn, in radians. */
  drift: number;
  /** Fine grain on the ground. Costs six texture reads a pixel. */
  grain: boolean;
  /** Off for a still picture that lies over the page's own stars. */
  stars?: boolean;
  /** The way down to the core. Left out, the planet is closed. */
  core?: CoreShot;
  /** Where Santa's sleigh is on its round, in radians. Left out, there is none. */
  sleigh?: number;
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

/** One draw: a shape, or its shadow, at every place it stands. */
interface Pass {
  program: Program;
  vao: WebGLVertexArrayObject;
  corners: number;
  count: number;
  shadow: boolean;
}

/** Everything that stands on a planet. The shadows are laid down first. */
class Skyline {
  private passes: Pass[] = [];

  constructor(private gl: WebGL2RenderingContext, world: World) {
    const before = gl.getParameter(gl.VERTEX_ARRAY_BINDING);
    if (world === 'capital') {
      const stands = this.stands(obelisks());
      this.add(new Program(gl, SHADOW, SHADOW_VERT), shadowMesh(), [[0, 2]], stands, true);
      this.add(new Program(gl, OBELISK, OBELISK_VERT), obeliskMesh(), [[0, 3], [1, 3]], stands, false);
    } else {
      const { houses, antlers: horns, pines } = highlands();
      const [shape, shadow] = [new Program(gl, THING, THING_VERT), new Program(gl, SHADOW, THING_SHADOW_VERT)];
      const kinds = [[towerHouse(), houses], [antlers(), horns], [pine(), pines]] as const;
      for (const [mesh, at] of kinds) {
        const stands = this.stands(at);
        const vao = this.add(shadow, mesh, [[0, 3], [1, 3], [4, 1]], stands, true);
        this.passes.push({ ...vao, program: shape, shadow: false });
      }
      this.passes.sort((a, b) => Number(b.shadow) - Number(a.shadow));
    }
    gl.bindVertexArray(before);
  }

  static for(world: World) {
    return world === 'capital' || world === 'highlands';
  }

  private fill(data: Float32Array) {
    const { gl } = this;
    const buffer = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    return buffer;
  }

  private stands(all: Standing[]) {
    return { buffer: this.fill(new Float32Array(all.flatMap((o) => [...o.place, o.height, o.built]))), count: all.length };
  }

  /** parts: for each number a corner carries, its place in the shader and how many floats it takes, in order. */
  private add(program: Program, mesh: Float32Array, parts: [number, number][], stands: { buffer: WebGLBuffer; count: number }, shadow: boolean): Pass {
    const { gl } = this;
    const vao = gl.createVertexArray()!;
    gl.bindVertexArray(vao);
    const size = parts.reduce((sum, [, n]) => sum + n, 0);
    this.fill(mesh);
    let from = 0;
    for (const [at, n] of parts) {
      gl.enableVertexAttribArray(at);
      gl.vertexAttribPointer(at, n, gl.FLOAT, false, size * 4, from * 4);
      from += n;
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, stands.buffer);
    for (const [at, n, start] of [[2, 4, 0], [3, 1, 4]] as const) {
      gl.enableVertexAttribArray(at);
      gl.vertexAttribPointer(at, n, gl.FLOAT, false, 20, start * 4);
      gl.vertexAttribDivisor(at, 1);
    }
    const pass = { program, vao, corners: mesh.length / size, count: stands.count, shadow };
    this.passes.push(pass);
    return pass;
  }

  ready(): boolean {
    return this.passes.map((p) => p.program.ready()).every(Boolean);
  }

  draw({ turn, camera }: OrbitShot, aspect: number, light: [number, number, number]) {
    const { gl } = this;
    const before = gl.getParameter(gl.VERTEX_ARRAY_BINDING);
    // The picture stays as solid as it was; a shadow only darkens it, and only once.
    gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
    gl.stencilFunc(gl.EQUAL, 0, 255);
    gl.stencilOp(gl.KEEP, gl.KEEP, gl.INCR);
    for (const { program, vao, corners, count, shadow } of this.passes) {
      program.use();
      gl.uniformMatrix3fv(program.at('uTurn'), false, turn);
      gl.uniform2f(program.at('uAt'), camera.x, camera.y);
      gl.uniform1f(program.at('uAspect'), aspect);
      gl.uniform1f(program.at('uEye'), camera.eye);
      gl.uniform1f(program.at('uFocal'), camera.focal);
      gl.uniform3fv(program.at('uLight'), light);
      gl.bindVertexArray(vao);
      gl[shadow ? 'disable' : 'enable'](gl.DEPTH_TEST);
      gl[shadow ? 'enable' : 'disable'](gl.STENCIL_TEST);
      gl[shadow ? 'enable' : 'disable'](gl.BLEND);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, corners, count);
    }
    gl.disable(gl.DEPTH_TEST);
    gl.bindVertexArray(before);
  }
}

/** Santa's sleigh, over the ground and whatever stands on it. */
class Sleigh {
  private shape: Program;
  private shadow: Program;
  private vao: WebGLVertexArrayObject;
  private corners: number;

  constructor(private gl: WebGL2RenderingContext) {
    this.shape = new Program(gl, SLEIGH, SLEIGH_VERT);
    this.shadow = new Program(gl, SHADOW, SLEIGH_SHADOW_VERT);
    const before = gl.getParameter(gl.VERTEX_ARRAY_BINDING);
    const mesh = sleighMesh();
    this.corners = mesh.length / CORNER;
    this.vao = gl.createVertexArray()!;
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, mesh, gl.STATIC_DRAW);
    for (const [at, n, from] of [[0, 3, 0], [1, 3, 3], [2, 4, 6], [3, 2, 10]] as const) {
      gl.enableVertexAttribArray(at);
      gl.vertexAttribPointer(at, n, gl.FLOAT, false, CORNER * 4, from * 4);
    }
    gl.bindVertexArray(before);
  }

  ready(): boolean {
    return [this.shape.ready(), this.shadow.ready()].every(Boolean);
  }

  draw({ turn, camera, sleigh }: OrbitShot, aspect: number) {
    const { gl } = this;
    const before = gl.getParameter(gl.VERTEX_ARRAY_BINDING);
    gl.bindVertexArray(this.vao);
    gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
    gl.stencilFunc(gl.EQUAL, 0, 255);
    gl.stencilOp(gl.KEEP, gl.KEEP, gl.INCR);
    for (const program of [this.shadow, this.shape]) {
      const flat = program === this.shadow;
      program.use();
      gl.uniformMatrix3fv(program.at('uTurn'), false, turn);
      gl.uniform2f(program.at('uAt'), camera.x, camera.y);
      gl.uniform1f(program.at('uAspect'), aspect);
      gl.uniform1f(program.at('uEye'), camera.eye);
      gl.uniform1f(program.at('uFocal'), camera.focal);
      gl.uniform4f(program.at('uRound'), Math.cos(ROUND.north), Math.sin(ROUND.north), ROUND.high, ROUND.unit);
      gl.uniform1f(program.at('uLon'), sleigh!);
      gl[flat ? 'disable' : 'enable'](gl.DEPTH_TEST);
      gl[flat ? 'enable' : 'disable'](gl.STENCIL_TEST);
      gl[flat ? 'enable' : 'disable'](gl.BLEND);
      gl.drawArrays(gl.TRIANGLES, 0, this.corners);
    }
    gl.disable(gl.DEPTH_TEST);
    gl.bindVertexArray(before);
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
  private skylines = new Map<World, Skyline>();
  /** Four samples a pixel, for clean edges on what stands. */
  private smooth: { target: WebGLFramebuffer; color: WebGLRenderbuffer; depth: WebGLRenderbuffer; size: string } | null = null;
  private low: { program: Program; cloud: WebGLTexture | null; grain: WebGLTexture } | null = null;
  private core: { program: Program; strata: WebGLTexture } | null = null;
  private warm = false;
  private sleigh: Sleigh | null = null;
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
    this.unpack = new Program(gl, UNPACK, VERT);
    this.draw = new Program(gl, DRAW, VERT);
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

  /** Send for what low orbit needs besides the world; true once orbit() can draw. */
  orbitReady(world: World): boolean {
    const { gl } = this;
    if (!this.low) {
      const side = 256;
      const grain = gl.createTexture()!;
      gl.bindTexture(gl.TEXTURE_2D, grain);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, side, side, 0, gl.RGBA, gl.UNSIGNED_BYTE, grainPixels(side));
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      const low = (this.low = { program: new Program(gl, ORBIT, VERT), cloud: null as WebGLTexture | null, grain });
      this.fetchCloud()
        .catch((e) => {
          console.warn(e);
          return this.cloudFrom([]);
        })
        .then((t) => (low.cloud = t));
    }
    if (Skyline.for(world) && !this.skylines.has(world)) this.skylines.set(world, new Skyline(gl, world));
    const [a, b] = [this.low.program.ready(), this.skylines.get(world)?.ready() ?? true];
    return a && b && !!this.low.cloud;
  }

  /** Send for Santa's sleigh; true once orbit() can draw it. */
  sleighReady(): boolean {
    return (this.sleigh ??= new Sleigh(this.gl)).ready();
  }

  /** Send for the way down; true once orbit() can draw it. */
  coreReady(): boolean {
    const { gl } = this;
    if (!this.core) {
      const strata = gl.createTexture()!;
      gl.activeTexture(gl.TEXTURE4);
      gl.bindTexture(gl.TEXTURE_2D, strata);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 512, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, strataPixels(512));
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      this.core = { program: new Program(gl, ORBIT_CORE, VERT), strata };
    }
    return this.core.program.ready();
  }

  /** The first drawing with a new shader holds up the page. This has it done on one pixel, while the still picture is up. */
  warmCore(shot: OrbitShot) {
    if (this.warm) return;
    this.warm = true;
    const { gl } = this;
    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(0, 0, 1, 1);
    this.orbit(shot);
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    gl.disable(gl.SCISSOR_TEST);
  }

  private async fetchCloud() {
    const res = await fetch('/planets/cloud-512.webp');
    if (!res.ok) throw new Error(`Cloud map: ${res.status}`);
    const file = await res.blob();
    return this.cloudFrom(await Promise.all([0, 1, 2, 3, 4, 5].map((f) => createImageBitmap(file, (f % 3) * 544 + 16, (f > 2 ? 544 : 0) + 16, 512, 512, { colorSpaceConversion: 'none' }))));
  }

  /** No faces: a clear sky. */
  private cloudFrom(faces: ImageBitmap[]) {
    const { gl } = this;
    const t = gl.createTexture()!;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_CUBE_MAP, t);
    for (let f = 0; f < 6; f++) {
      const to = gl.TEXTURE_CUBE_MAP_POSITIVE_X + f;
      if (faces[f]) gl.texImage2D(to, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, faces[f]!);
      else gl.texImage2D(to, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
      faces[f]?.close();
    }
    gl.generateMipmap(gl.TEXTURE_CUBE_MAP);
    gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    return t;
  }

  private smoothTarget(width: number, height: number) {
    const { gl } = this;
    const size = `${width} ${height}`;
    this.smooth ??= { target: gl.createFramebuffer()!, color: gl.createRenderbuffer()!, depth: gl.createRenderbuffer()!, size: '' };
    const { smooth } = this;
    gl.bindFramebuffer(gl.FRAMEBUFFER, smooth.target);
    if (smooth.size !== size) {
      const samples = Math.min(4, gl.getParameter(gl.MAX_SAMPLES));
      for (const [buffer, format, at] of [[smooth.color, gl.RGBA8, gl.COLOR_ATTACHMENT0], [smooth.depth, gl.DEPTH24_STENCIL8, gl.DEPTH_STENCIL_ATTACHMENT]] as const) {
        gl.bindRenderbuffer(gl.RENDERBUFFER, buffer);
        gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, format, width, height);
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER, at, gl.RENDERBUFFER, buffer);
      }
      smooth.size = size;
    }
    return smooth.target;
  }

  /** Draw one planet from low orbit. Only once has(world) and orbitReady() are true. */
  orbit(shot: OrbitShot) {
    const { ctx, world, turn, camera, drift, grain, stars = true } = shot;
    const { gl, canvas } = this;
    const { cloud, grain: grainMap } = this.low!;
    const way = shot.core && shot.core.open > 0 ? shot.core : null;
    const program = way ? this.core!.program : this.low!.program;
    const { width, height } = ctx.canvas;
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    const { color, slope } = this.worlds.get(world)!;
    const look = LOOKS[world];
    const far = ORBITS[world];
    program.use();
    const cubes = [['uColorMap', color], ['uSlopeMap', slope], ['uCloudMap', cloud]] as const;
    cubes.forEach(([name, map], i) => {
      gl.activeTexture(gl.TEXTURE0 + i);
      gl.bindTexture(gl.TEXTURE_CUBE_MAP, map);
      gl.uniform1i(program.at(name), i);
    });
    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_2D, grainMap);
    gl.uniform1i(program.at('uGrainMap'), 3);
    gl.viewport(0, 0, width, height);
    gl.uniformMatrix3fv(program.at('uTurn'), false, turn);
    gl.uniform2f(program.at('uAt'), camera.x, camera.y);
    gl.uniform1f(program.at('uAspect'), width / height);
    gl.uniform1f(program.at('uEye'), camera.eye);
    gl.uniform1f(program.at('uFocal'), camera.focal);
    gl.uniform1f(program.at('uPx'), 2 / height);
    gl.uniform2f(program.at('uDrift'), Math.cos(drift), Math.sin(drift));
    gl.uniform3fv(program.at('uAir'), toRgb(look.air));
    gl.uniform3fv(program.at('uLight'), toRgb(look.light));
    gl.uniform3fv(program.at('uCloud'), toRgb(far.cloud));
    gl.uniform1f(program.at('uClear'), far.clear);
    gl.uniform1f(program.at('uBreath'), far.breath);
    gl.uniform1f(program.at('uGrain'), grain ? far.grain : 0);
    gl.uniform1f(program.at('uStars'), stars ? 1 : 0);
    if (way) {
      gl.activeTexture(gl.TEXTURE4);
      gl.bindTexture(gl.TEXTURE_2D, this.core!.strata);
      gl.uniform1i(program.at('uStrata'), 4);
      gl.uniform3fv(program.at('uAxis'), way.axis);
      gl.uniform1f(program.at('uOpen'), SHAFT * way.open);
      // The ground melts through first, then the melt sinks away.
      gl.uniform1f(program.at('uMelt'), 1 - (1 - MELT) * way.open ** 1.5);
      gl.uniform1f(program.at('uHeat'), way.heat);
    }
    const skyline = this.skylines.get(world);
    const sleigh = shot.sleigh === undefined ? null : this.sleigh;
    if (skyline || sleigh) {
      const target = this.smoothTarget(width, height);
      gl.clear(gl.DEPTH_BUFFER_BIT | gl.STENCIL_BUFFER_BIT);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      skyline?.draw(shot, width / height, toRgb(look.light));
      sleigh?.draw(shot, width / height);
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, target);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null);
      gl.blitFramebuffer(0, 0, width, height, 0, 0, width, height, gl.COLOR_BUFFER_BIT, gl.NEAREST);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    } else {
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(canvas, 0, 0);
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
