/**
 * Draws what a planet shows on its holidays (seasons.ts), over the ground and
 * whatever stands on it: trains that go round it, things put up on it, and
 * points of light and colour. Nothing here is built on an ordinary day.
 */
import type { Show } from '../seasons';
import { blossomMesh, flagsMesh, housesMesh, tartansMesh, woodMesh } from './dressing';
import { CORNER } from './mesh';
import type { OrbitShot } from './painter';
import { Program } from './program';
import { DRESSING_SHADOW_VERT, DRESSING_VERT, FESTIVE, SHADOW, SPARK as SPARK_FRAG, SPARK_VERT, TRAIN_SHADOW_VERT, TRAIN_VERT } from './shaders';
import { fireworks, flames, KIND, petals, signals, SPARK } from './sparks';
import { TRAINS, type Train } from './trains';
import { facing, type Vec3 } from './turn';
import { FIRST_PLACE, type World } from './worlds';

interface Layer {
  program: Program;
  shadow?: Program;
  vao: WebGLVertexArrayObject;
  corners: number;
  train?: Train & { axis: Float32Array };
  kind?: number;
}

const PINK: Vec3[] = [[1, 0.8, 0.86], [1, 0.7, 0.8], [1, 0.9, 0.93]];
const ROSE: Vec3[] = [[0.8, 0.07, 0.16], [0.95, 0.3, 0.38], [1, 0.72, 0.68], [0.62, 0.03, 0.1]];

/** From the round to the planet, by columns: lean it, then turn it. */
export function leanMatrix([lean, turn]: [number, number]): Float32Array {
  const [cl, sl, ct, st] = [Math.cos(lean), Math.sin(lean), Math.cos(turn), Math.sin(turn)];
  return new Float32Array([ct, 0, -st, st * sl, cl, ct * sl, st * cl, -sl, ct * cl]);
}

export class Pageant {
  private layers: Layer[] = [];
  private programs = new Map<string, Program>();
  /** The turn that faces the visitor on arrival. */
  private start: number;

  constructor(private gl: WebGL2RenderingContext, world: World, shows: Show[]) {
    const before = gl.getParameter(gl.VERTEX_ARRAY_BINDING);
    this.start = facing(FIRST_PLACE[world]).yaw;
    const fires = world === 'highlands' ? 'highlands' : 'ice';
    for (const show of shows) {
      if (show === 'santa' || show === 'stags' || show === 'cleanup' || show === 'fleet') this.train(TRAINS[show]);
      if (show === 'flags') this.dressing(flagsMesh());
      if (show === 'tartans') this.dressing(tartansMesh());
      if (show === 'houses') this.dressing(housesMesh());
      if (show === 'blossom') {
        this.dressing(blossomMesh());
        this.sparks(KIND.petals, petals(PINK, 900, 0.12));
      }
      if (show === 'bonfires') {
        this.dressing(woodMesh(fires));
        this.sparks(KIND.flames, flames(fires));
      }
      if (show === 'roses') this.sparks(KIND.petals, petals(ROSE, 1500, 0.2));
      if (show === 'fireworks') this.sparks(KIND.fireworks, fireworks());
      if (show === 'signals') this.sparks(KIND.signals, signals());
    }
    // Points let what lies behind them through, so they come last.
    this.layers.sort((a, b) => Number(a.kind !== undefined) - Number(b.kind !== undefined));
    gl.bindVertexArray(before);
  }

  private program(name: string, frag: string, vert: string) {
    if (!this.programs.has(name)) this.programs.set(name, new Program(this.gl, frag, vert));
    return this.programs.get(name)!;
  }

  private fill(data: Float32Array, size: number, parts: readonly (readonly [number, number])[]) {
    const { gl } = this;
    const vao = gl.createVertexArray()!;
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    let from = 0;
    parts.forEach(([at, n]) => {
      gl.enableVertexAttribArray(at);
      gl.vertexAttribPointer(at, n, gl.FLOAT, false, size * 4, from * 4);
      from += n;
    });
    return { vao, corners: data.length / size };
  }

  private solid(mesh: Float32Array) {
    return this.fill(mesh, CORNER, [[0, 3], [1, 3], [2, 4], [3, 2]]);
  }

  private train(train: Train) {
    const [program, shadow] = [this.program('train', FESTIVE, TRAIN_VERT), this.program('train shadow', SHADOW, TRAIN_SHADOW_VERT)];
    this.layers.push({ program, shadow, ...this.solid(train.mesh()), train: { ...train, axis: leanMatrix(train.lean) } });
  }

  private dressing(mesh: Float32Array) {
    const [program, shadow] = [this.program('dressing', FESTIVE, DRESSING_VERT), this.program('dressing shadow', SHADOW, DRESSING_SHADOW_VERT)];
    this.layers.push({ program, shadow, ...this.solid(mesh) });
  }

  private sparks(kind: number, points: Float32Array) {
    this.layers.push({ program: this.program('sparks', SPARK_FRAG, SPARK_VERT), ...this.fill(points, SPARK, [[0, 4], [1, 4]]), kind });
  }

  ready(): boolean {
    return [...this.programs.values()].map((p) => p.ready()).every(Boolean);
  }

  /** Over the picture that orbit() has begun, with its depth and its stencil. */
  draw({ turn, camera, clock = 0, day = 1 }: OrbitShot, aspect: number, height: number, sun: Float32Array, raw: boolean) {
    const { gl } = this;
    const before = gl.getParameter(gl.VERTEX_ARRAY_BINDING);
    const set = (program: Program, { train, kind }: Layer) => {
      program.use();
      gl.uniformMatrix3fv(program.at('uTurn'), false, turn);
      gl.uniform2f(program.at('uAt'), camera.x, camera.y);
      gl.uniform1f(program.at('uAspect'), aspect);
      gl.uniform1f(program.at('uEye'), camera.eye);
      gl.uniform1f(program.at('uFocal'), camera.focal);
      gl.uniform1f(program.at('uClock'), clock);
      gl.uniform1f(program.at('uDay'), day);
      gl.uniform3fv(program.at('uSun'), sun);
      gl.uniform1f(program.at('uRaw'), raw ? 1 : 0);
      gl.uniform1f(program.at('uTall'), height / 2);
      if (kind !== undefined) gl.uniform1i(program.at('uKind'), kind);
      if (train) {
        gl.uniform4f(program.at('uRound'), Math.cos(train.north), Math.sin(train.north), train.high, train.unit);
        gl.uniform3f(program.at('uMove'), train.gait, train.bob, (Math.PI * 2) / train.many);
        gl.uniformMatrix3fv(program.at('uLean'), false, train.axis);
        gl.uniform1f(program.at('uLon'), this.start + train.from - train.lean[1] + ((Math.PI * 2) / train.lap) * clock);
      }
    };
    // A shadow only darkens the ground, and only once.
    gl.enable(gl.BLEND);
    gl.enable(gl.STENCIL_TEST);
    gl.stencilFunc(gl.EQUAL, 0, 255);
    gl.stencilOp(gl.KEEP, gl.KEEP, gl.INCR);
    gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
    for (const layer of this.layers) {
      if (!layer.shadow) continue;
      set(layer.shadow, layer);
      gl.bindVertexArray(layer.vao);
      gl.drawArrays(gl.TRIANGLES, 0, layer.corners);
    }
    gl.disable(gl.STENCIL_TEST);
    gl.disable(gl.BLEND);
    gl.enable(gl.DEPTH_TEST);
    for (const layer of this.layers) {
      const points = layer.kind !== undefined;
      if (points) {
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        gl.depthMask(false);
      }
      set(layer.program, layer);
      gl.bindVertexArray(layer.vao);
      gl.drawArrays(points ? gl.POINTS : gl.TRIANGLES, 0, layer.corners);
    }
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.disable(gl.DEPTH_TEST);
    gl.bindVertexArray(before);
  }
}
