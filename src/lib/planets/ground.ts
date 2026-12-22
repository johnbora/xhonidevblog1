/** Draws the landing (refuge.ts) on a canvas of its own. */
import { FLAME, FLAME_VERT, GLOW, GLOW_VERT, GROUND, GROUND_VERT, MOTE, MOTE_VERT, SKY, SOLID, SOLID_VERT } from './ground-shaders';
import { grainPixels } from './grain';
import { Program } from './program';
import { CORNER, GROUND_REACH, groundHeight, groundLight, groundMesh, refugeMesh } from './refuge';
import { VERT } from './shaders';

export interface Stand {
  /** About the fire, in radians; 0 looks straight into it. */
  way: number;
  /** Metres from the fire. */
  far: number;
  /** 1 high up in the cloud, 0 on the ground. */
  drop: number;
  /** Middle of the open part of the picture, from -1 to 1. */
  shift: number;
  /** Seconds. */
  time: number;
  /** The fire's strength; 1 at rest. */
  blaze: number;
  /** Metres of thawed ground about it. */
  thaw: number;
}

const SNOW = 3600;
const SPARKS = 90;
const SMOKE = 26;
const FOCAL = 2.05;

export class Ground {
  private gl: WebGL2RenderingContext;
  private programs: Record<'sky' | 'ground' | 'solid' | 'flame' | 'mote' | 'glow', Program>;
  private bare: WebGLVertexArrayObject;
  private land: { vao: WebGLVertexArrayObject; count: number };
  private solid: { vao: WebGLVertexArrayObject; count: number };
  private motes: WebGLVertexArrayObject;
  private snow: number;

  get lost() {
    return this.gl.isContextLost();
  }

  constructor(private canvas: HTMLCanvasElement, fine: boolean, smooth: boolean) {
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: smooth, depth: true, powerPreference: 'low-power' });
    if (!gl) throw new Error('No WebGL 2');
    this.gl = gl;
    this.programs = {
      sky: new Program(gl, SKY, VERT),
      ground: new Program(gl, GROUND, GROUND_VERT),
      solid: new Program(gl, SOLID, SOLID_VERT),
      flame: new Program(gl, FLAME, FLAME_VERT),
      mote: new Program(gl, MOTE, MOTE_VERT),
      glow: new Program(gl, GLOW, GLOW_VERT),
    };
    this.bare = gl.createVertexArray()!;
    this.snow = fine ? SNOW : SNOW / 3;

    const { corners, order } = groundMesh(fine);
    this.land = { vao: this.shape(corners, [3, 3]), count: order.length };
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, order, gl.STATIC_DRAW);
    const solid = refugeMesh();
    this.solid = { vao: this.shape(solid, [3, 3, 3, 2]), count: solid.length / CORNER };
    let seed = 11;
    this.motes = this.shape(Float32Array.from({ length: SNOW * 4 }, () => (seed = (seed * 16807) % 2147483647) / 2147483647), [4]);
    gl.bindVertexArray(null);

    const side = 256;
    this.texture(0, side, gl.RGBA8, gl.RGBA, grainPixels(side), true);
    const wide = fine ? 256 : 128;
    this.texture(1, wide, gl.R8, gl.RED, groundLight(wide), false);
    gl.clearColor(0, 0, 0, 1);
  }

  private shape(data: Float32Array, parts: number[]) {
    const { gl } = this;
    const vao = gl.createVertexArray()!;
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    const size = parts.reduce((a, b) => a + b, 0) * 4;
    let from = 0;
    parts.forEach((n, i) => {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, n, gl.FLOAT, false, size, from);
      from += n * 4;
    });
    return vao;
  }

  private texture(unit: number, side: number, store: number, format: number, pixels: Uint8Array, repeat: boolean) {
    const { gl } = this;
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, store, side, side, 0, format, gl.UNSIGNED_BYTE, pixels);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    if (!repeat) for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, p, gl.CLAMP_TO_EDGE);
    const most = gl.getExtension('EXT_texture_filter_anisotropic');
    if (most) gl.texParameteri(gl.TEXTURE_2D, most.TEXTURE_MAX_ANISOTROPY_EXT, 8);
  }

  ready(): boolean {
    return Object.values(this.programs).map((p) => p.ready()).every(Boolean);
  }

  draw({ way, far, drop, shift, time, blaze, thaw }: Stand) {
    const { gl, canvas, programs } = this;
    const { width, height } = canvas;
    const aspect = width / height;
    // The eye comes down in a long bow and ends at a person's height.
    const back = far + drop * 30;
    const eye = [Math.sin(way) * back, 0, Math.cos(way) * back];
    eye[1] = Math.max(groundHeight(eye[0]!, eye[2]!), 0) + 1.5 + Math.max(far - 5, 0) * 0.07 + drop ** 1.5 * 46;
    const aim = [0, 1.28 + Math.max(far - 5, 0) * 0.09, 0];
    // On a narrow screen the whole hearth still has to fit in.
    const focal = FOCAL * Math.min(1, 0.45 + aspect * 0.5);
    const f = aim.map((v, i) => v - eye[i]!);
    const fl = Math.hypot(...f);
    const [fx, fy, fz] = f.map((v) => v / fl) as [number, number, number];
    const rl = Math.hypot(fx, fz);
    const r = [-fz / rl, 0, fx / rl] as const;
    const u = [r[1] * fz - r[2] * fy, r[2] * fx - r[0] * fz, r[0] * fy - r[1] * fx] as const;
    const at = (v: readonly number[]) => v[0]! * eye[0]! + v[1]! * eye[1]! + v[2]! * eye[2]!;
    const [near, end] = [0.15, 700];
    const [zs, zo] = [(end + near) / (end - near), (-2 * end * near) / (end - near)];
    const [fo, wo] = [-at([fx, fy, fz]), -at(r)];
    const view = new Float32Array(16);
    [fx, fy, fz, fo].forEach((w, i) => {
      view[i * 4] = ((i < 3 ? r[i]! : wo) * focal) / aspect + shift * w;
      view[i * 4 + 1] = (i < 3 ? u[i]! : -at(u)) * focal;
      view[i * 4 + 2] = zs * w + (i < 3 ? 0 : zo);
      view[i * 4 + 3] = w;
    });
    const [sx, sy] = [aspect / focal, 1 / focal];
    const look = new Float32Array([...r.map((v) => v * sx), ...u.map((v) => v * sy), ...[fx, fy, fz].map((v, i) => r[i]! * shift * sx - v)]);
    const fog = Math.min(1, drop * 1.15) ** 1.4;
    const flicker = blaze * (1 + 0.07 * Math.sin(time * 9.1) * Math.sin(time * 5.3) + 0.05 * Math.sin(time * 14.7 + 1));

    const use = (p: Program) => {
      p.use();
      gl.uniformMatrix4fv(p.at('uView'), false, view);
      gl.uniform3f(p.at('uEye'), eye[0]!, eye[1]!, eye[2]!);
      gl.uniform1f(p.at('uTime'), time);
      gl.uniform1f(p.at('uBlaze'), flicker);
      gl.uniform1f(p.at('uFog'), fog);
      gl.uniform1f(p.at('uFocal'), focal);
      gl.uniform1i(p.at('uGrain'), 0);
      return p;
    };
    gl.viewport(0, 0, width, height);
    gl.depthMask(true);
    gl.enable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.clear(gl.DEPTH_BUFFER_BIT | gl.COLOR_BUFFER_BIT);

    use(programs.solid);
    gl.bindVertexArray(this.solid.vao);
    gl.drawArrays(gl.TRIANGLES, 0, this.solid.count);

    const g = use(programs.ground);
    gl.uniform1i(g.at('uLit'), 1);
    gl.uniform1f(g.at('uThaw'), thaw);
    gl.uniform1f(g.at('uReach'), GROUND_REACH);
    gl.bindVertexArray(this.land.vao);
    gl.drawElements(gl.TRIANGLES, this.land.count, gl.UNSIGNED_INT, 0);

    // The sky last, only where nothing stands before it.
    const s = use(programs.sky);
    gl.uniformMatrix3fv(s.at('uLook'), false, look);
    gl.bindVertexArray(this.bare);
    gl.depthRange(1, 1);
    gl.depthFunc(gl.LEQUAL);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.depthRange(0, 1);
    gl.depthFunc(gl.LESS);

    // Light in the air: laid over the picture, never in front of what is nearer.
    gl.depthMask(false);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const m = use(programs.mote);
    gl.uniform1f(m.at('uTall'), height);
    gl.bindVertexArray(this.motes);
    gl.uniform1f(m.at('uKind'), 2);
    gl.drawArrays(gl.POINTS, 0, SMOKE);
    const fl2 = use(programs.flame);
    gl.uniform2f(fl2.at('uSide'), r[0], r[2]);
    gl.bindVertexArray(this.bare);
    gl.drawArraysInstanced(gl.TRIANGLES, 0, 3, 3);
    m.use();
    gl.bindVertexArray(this.motes);
    gl.uniform1f(m.at('uKind'), 1);
    gl.drawArrays(gl.POINTS, 0, SPARKS);
    gl.uniform1f(m.at('uKind'), 0);
    gl.drawArrays(gl.POINTS, 0, this.snow);
    gl.disable(gl.DEPTH_TEST);
    const w = use(programs.glow);
    gl.uniform1f(w.at('uAspect'), aspect);
    gl.uniform1f(w.at('uFront'), 1);
    gl.bindVertexArray(this.bare);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}
