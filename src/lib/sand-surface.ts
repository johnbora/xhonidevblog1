import type * as ThreeNS from 'three';

type Three = typeof ThreeNS;

/**
 * The sand surface, drawn smooth. The simulation keeps one height per
 * column, and reading those heights in straight lines between columns
 * leaves a crease along every column edge. This pass runs once per change
 * of the sand: it passes a cubic B-spline through the columns, which has no
 * creases in height or in slope, and writes the result to two finer
 * textures that the sand shader can then read with a single tap each.
 *
 * - heights: surface of bulb 0, of bulb 1, motion of bulb 0, of bulb 1.
 * - slopes: d/dx and d/dz of bulb 0, then of bulb 1.
 *
 * Columns with no sand near them (EMPTY) take no part: the spline is
 * weighted over the columns that have a surface.
 */
export interface SandSurface {
  heights: ThreeNS.Texture;
  slopes: ThreeNS.Texture;
  /** Work the surface out again from the column heights. */
  update(): void;
  dispose(): void;
}

const VERT = /* glsl */ `
  void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const FRAG = /* glsl */ `
  precision highp float;
  precision highp sampler2D;
  uniform sampler2D tCols;
  uniform ivec2 uCols;
  uniform float uFine;
  uniform float uCell;
  layout(location = 0) out vec4 oHeights;
  layout(location = 1) out vec4 oSlopes;

  vec4 weights(float t) {
    float s = 1.0 - t;
    return vec4(
      s * s * s,
      3.0 * t * t * t - 6.0 * t * t + 4.0,
      3.0 * s * s * s - 6.0 * s * s + 4.0,
      t * t * t) / 6.0;
  }
  vec4 rates(float t) {
    float s = 1.0 - t;
    return vec4(-0.5 * s * s, 1.5 * t * t - 2.0 * t, -1.5 * s * s + 2.0 * s, 0.5 * t * t);
  }

  void main() {
    // Where this pixel sits, counted in columns from the first one's centre.
    vec2 at = gl_FragCoord.xy / uFine - 0.5;
    ivec2 c = ivec2(floor(at));
    vec2 t = at - vec2(c);
    vec4 wx = weights(t.x);
    vec4 wz = weights(t.y);
    vec4 rx = rates(t.x);
    vec4 rz = rates(t.y);

    vec2 sum = vec2(0.0);
    vec2 sumX = vec2(0.0);
    vec2 sumZ = vec2(0.0);
    vec2 w = vec2(0.0);
    vec2 wX = vec2(0.0);
    vec2 wZ = vec2(0.0);
    vec2 motion = vec2(0.0);
    for (int k = 0; k < 4; k++) {
      for (int i = 0; i < 4; i++) {
        vec4 v = texelFetch(tCols, clamp(c + ivec2(i - 1, k - 1), ivec2(0), uCols - 1), 0);
        vec2 has = step(vec2(-5.0), v.xy);
        float a = wx[i] * wz[k];
        float ax = rx[i] * wz[k];
        float az = wx[i] * rz[k];
        sum += a * has * v.xy;
        sumX += ax * has * v.xy;
        sumZ += az * has * v.xy;
        w += a * has;
        wX += ax * has;
        wZ += az * has;
        motion += a * v.zw;
      }
    }
    vec2 on = step(vec2(0.02), w);
    vec2 d = max(w, 0.02);
    vec2 h = sum / d;
    vec2 hx = (sumX - h * wX) / d / uCell;
    vec2 hz = (sumZ - h * wZ) / d / uCell;
    oHeights = vec4(mix(vec2(-10.0), h, on), motion);
    oSlopes = vec4(hx.x * on.x, hz.x * on.x, hx.y * on.y, hz.y * on.y);
  }`;

/**
 * cols: the column heights, one float texel per column, read without
 * filtering. fine: points per column each way; 4 looks no different from 2.
 */
export function createSandSurface(
  THREE: Three,
  renderer: ThreeNS.WebGLRenderer,
  cols: ThreeNS.DataTexture,
  cell: number,
  fine = 2,
): SandSurface {
  const nx = cols.image.width as number;
  const nz = cols.image.height as number;
  const target = new THREE.WebGLRenderTarget(nx * fine, nz * fine, {
    count: 2,
    type: THREE.HalfFloatType,
    format: THREE.RGBAFormat,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    generateMipmaps: false,
    depthBuffer: false,
  });
  const mat = new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3,
    uniforms: {
      tCols: { value: cols },
      uCols: { value: new THREE.Vector2(nx, nz) },
      uFine: { value: fine },
      uCell: { value: cell },
    },
    vertexShader: `in vec3 position;\n${VERT}`,
    fragmentShader: FRAG,
    depthTest: false,
    depthWrite: false,
    blending: THREE.NoBlending,
  });
  // One triangle that covers the target.
  const tri = new THREE.BufferGeometry();
  tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const mesh = new THREE.Mesh(tri, mat);
  mesh.frustumCulled = false;
  const scene = new THREE.Scene();
  scene.add(mesh);
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  return {
    heights: target.textures[0],
    slopes: target.textures[1],
    update() {
      const before = renderer.getRenderTarget();
      renderer.setRenderTarget(target);
      renderer.render(scene, cam);
      renderer.setRenderTarget(before);
    },
    dispose() {
      target.dispose();
      mat.dispose();
      tri.dispose();
    },
  };
}
