import type * as ThreeNS from 'three';

type Three = typeof ThreeNS;

/**
 * Light that spills from the bright parts of the scene: the sun, its corona,
 * the planets and the burst. Only objects on the glow layer are drawn into a
 * half-size buffer (a quarter on slower machines), which is blurred down a chain of ever smaller buffers and
 * back up again (the dual filter of Marius Bjørge, 2015), then added onto the
 * picture already on the canvas. The canvas keeps its own transparency: the
 * glow adds light and never covers the page.
 */
export interface GlowPass {
  /** How much light the glow adds. */
  strength: number;
  /** Size of the first glow buffer against the canvas (0.5 = half, 0.25 = quarter). */
  scale: number;
  setSize(width: number, height: number): void;
  /** reuse: add the last glow again without working it out (for slower machines). */
  render(scene: ThreeNS.Scene, camera: ThreeNS.Camera, layer: number, reuse?: boolean): void;
  dispose(): void;
}

const VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = position.xy * 0.5 + 0.5;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }`;

const DOWN = /* glsl */ `
  uniform sampler2D tSrc;
  uniform vec2 uTexel;
  varying vec2 vUv;
  void main() {
    vec4 s = texture2D(tSrc, vUv) * 4.0;
    s += texture2D(tSrc, vUv - uTexel);
    s += texture2D(tSrc, vUv + uTexel);
    s += texture2D(tSrc, vUv + vec2(uTexel.x, -uTexel.y));
    s += texture2D(tSrc, vUv - vec2(uTexel.x, -uTexel.y));
    gl_FragColor = s / 8.0;
  }`;

const UP = /* glsl */ `
  uniform sampler2D tSrc;
  uniform sampler2D tSame;
  uniform vec2 uTexel;
  uniform float uSame;
  varying vec2 vUv;
  void main() {
    vec2 h = uTexel;
    vec4 s = texture2D(tSrc, vUv + vec2(-h.x * 2.0, 0.0));
    s += texture2D(tSrc, vUv + vec2(-h.x, h.y)) * 2.0;
    s += texture2D(tSrc, vUv + vec2(0.0, h.y * 2.0));
    s += texture2D(tSrc, vUv + vec2(h.x, h.y)) * 2.0;
    s += texture2D(tSrc, vUv + vec2(h.x * 2.0, 0.0));
    s += texture2D(tSrc, vUv + vec2(h.x, -h.y)) * 2.0;
    s += texture2D(tSrc, vUv + vec2(0.0, -h.y * 2.0));
    s += texture2D(tSrc, vUv + vec2(-h.x, -h.y)) * 2.0;
    gl_FragColor = s / 12.0 + texture2D(tSame, vUv) * uSame;
  }`;

const ADD = /* glsl */ `
  uniform sampler2D tSrc;
  uniform float uStrength;
  varying vec2 vUv;
  void main() {
    vec3 g = texture2D(tSrc, vUv).rgb * uStrength;
    // Roll off softly so a strong burst never clips to a flat white.
    g = 1.0 - exp(-g);
    // The canvas holds sRGB values.
    g = pow(g, vec3(1.0 / 2.2));
    gl_FragColor = vec4(g, 0.0);
  }`;

export function createGlowPass(THREE: Three, renderer: ThreeNS.WebGLRenderer, levels = 5, scale = 0.5): GlowPass {
  const opts = {
    type: THREE.HalfFloatType,
    format: THREE.RGBAFormat,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    generateMipmaps: false,
    depthBuffer: false,
  } as const;
  const src = new THREE.WebGLRenderTarget(1, 1, { ...opts, depthBuffer: true });
  const down = Array.from({ length: levels }, () => new THREE.WebGLRenderTarget(1, 1, opts));
  const up = Array.from({ length: levels - 1 }, () => new THREE.WebGLRenderTarget(1, 1, opts));

  const pass = (fragmentShader: string, uniforms: Record<string, ThreeNS.IUniform>) =>
    new THREE.ShaderMaterial({
      uniforms,
      vertexShader: VERT,
      fragmentShader,
      depthTest: false,
      depthWrite: false,
    });
  const downMat = pass(DOWN, { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() } });
  const upMat = pass(UP, {
    tSrc: { value: null },
    tSame: { value: null },
    uTexel: { value: new THREE.Vector2() },
    uSame: { value: 1 },
  });
  const addMat = pass(ADD, { tSrc: { value: null }, uStrength: { value: 1 } });
  addMat.blending = THREE.CustomBlending;
  addMat.blendEquation = THREE.AddEquation;
  addMat.blendSrc = THREE.OneFactor;
  addMat.blendDst = THREE.OneFactor;
  addMat.blendSrcAlpha = THREE.ZeroFactor;
  addMat.blendDstAlpha = THREE.OneFactor;
  addMat.transparent = true;

  // One triangle that covers the screen.
  const tri = new THREE.BufferGeometry();
  tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const quad = new THREE.Mesh(tri, downMat);
  quad.frustumCulled = false;
  const quadScene = new THREE.Scene();
  quadScene.add(quad);
  const quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  const draw = (mat: ThreeNS.ShaderMaterial, target: ThreeNS.WebGLRenderTarget | null) => {
    quad.material = mat;
    renderer.setRenderTarget(target);
    renderer.render(quadScene, quadCam);
  };
  const clearColor = new THREE.Color();
  let last: ThreeNS.WebGLRenderTarget | null = null;
  const layersBefore = new THREE.Layers();

  const glow: GlowPass = {
    strength: 1,
    scale,
    setSize(width, height) {
      let w = Math.max(1, Math.round(width * glow.scale));
      let h = Math.max(1, Math.round(height * glow.scale));
      src.setSize(w, h);
      for (let i = 0; i < levels; i++) {
        w = Math.max(1, Math.round(w / 2));
        h = Math.max(1, Math.round(h / 2));
        down[i].setSize(w, h);
        if (i < levels - 1) up[i].setSize(w, h);
      }
      last = null;
    },
    render(scene, camera, layer, reuse = false) {
      const autoClear = renderer.autoClear;
      const alpha = renderer.getClearAlpha();
      if (reuse && last) {
        renderer.autoClear = false;
        addMat.uniforms.tSrc.value = last.texture;
        addMat.uniforms.uStrength.value = glow.strength / levels;
        draw(addMat, null);
        renderer.autoClear = autoClear;
        return;
      }
      renderer.getClearColor(clearColor);
      layersBefore.mask = camera.layers.mask;

      // The bright things alone, on black.
      renderer.autoClear = true;
      renderer.setClearColor(0x000000, 0);
      camera.layers.set(layer);
      renderer.setRenderTarget(src);
      renderer.render(scene, camera);
      camera.layers.mask = layersBefore.mask;

      // Down the chain.
      let from: ThreeNS.WebGLRenderTarget = src;
      for (let i = 0; i < levels; i++) {
        downMat.uniforms.tSrc.value = from.texture;
        downMat.uniforms.uTexel.value.set(0.5 / from.width, 0.5 / from.height);
        draw(downMat, down[i]);
        from = down[i];
      }
      // And back up, gathering each level on the way.
      for (let i = levels - 2; i >= 0; i--) {
        upMat.uniforms.tSrc.value = from.texture;
        upMat.uniforms.tSame.value = down[i].texture;
        upMat.uniforms.uTexel.value.set(0.5 / from.width, 0.5 / from.height);
        draw(upMat, up[i]);
        from = up[i];
      }

      // Onto the canvas, adding light only.
      last = from;
      renderer.autoClear = false;
      addMat.uniforms.tSrc.value = from.texture;
      addMat.uniforms.uStrength.value = glow.strength / levels;
      draw(addMat, null);

      renderer.autoClear = autoClear;
      renderer.setClearColor(clearColor, alpha);
    },
    dispose() {
      src.dispose();
      for (const t of down) t.dispose();
      for (const t of up) t.dispose();
      downMat.dispose();
      upMat.dispose();
      addMat.dispose();
      tri.dispose();
    },
  };
  return glow;
}
