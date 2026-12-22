/** A shader program that the browser builds in the background where it can. */
export class Program {
  private gl: WebGL2RenderingContext;
  private p: WebGLProgram;
  private done: number | undefined;
  private linked = false;
  private places = new Map<string, WebGLUniformLocation | null>();

  constructor(gl: WebGL2RenderingContext, frag: string, vert: string) {
    this.gl = gl;
    this.done = gl.getExtension('KHR_parallel_shader_compile')?.COMPLETION_STATUS_KHR;
    this.p = gl.createProgram()!;
    for (const [type, src] of [[gl.VERTEX_SHADER, vert], [gl.FRAGMENT_SHADER, frag]] as const) {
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
      throw new Error(`Shader: ${gl.getProgramInfoLog(p)}\n${logs}`);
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
