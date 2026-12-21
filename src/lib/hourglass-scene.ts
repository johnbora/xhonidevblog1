import type * as ThreeNS from 'three';
import { createGlowPass } from '@/lib/glow-pass';
import { capturing, logBurst, shouldDraw } from '@/lib/capture';
import {
  captureSettings,
  FrameGovernor,
  lowerTier,
  markDocument,
  pixelRatioFor,
  rememberTier,
  settingsFor,
  startTier,
} from '@/lib/gfx-tier';
import { RIM_R, RIM_Y, wallOutline } from '@/lib/hourglass-shape';

/**
 * The homepage scene: two large tubes, an empty glass hourglass drawn between
 * them on the lines of a blackletter X, and a small sun at the waist. A tap
 * on the sun makes it burst. Nothing else moves but the light.
 */
export interface HourglassScene {
  /** Set the sun off. With Movement off it only swells. */
  burst(): void;
  /** The pointer or the keyboard is on the sun. */
  setSunLit(lit: boolean): void;
}

export interface SceneOptions {
  canvas: HTMLCanvasElement;
  stage: HTMLElement;
  /** Read each frame, so a switch in the controls takes effect at once. */
  prefs: { glow: boolean; movement: boolean };
  /** True while a page lies over the scene and it need not be drawn. */
  covered(): boolean;
}

const SUN_R = 0.042;
const CORONA_HALF = 0.3;
const BURST_MS = 2700;

const FACING_VERT = /* glsl */ `
  varying vec3 vN;
  varying vec3 vV;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vN = normalize(normalMatrix * normal);
    vV = normalize(-mv.xyz);
    gl_Position = projectionMatrix * mv;
  }`;

const SHEET_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`;

const NOISE = /* glsl */ `
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
               mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
  }`;

// The glass. A clear wall shows itself in three ways: a milky body, light
// lines where it is seen edge-on, and the windows of the room in it. The
// windows are three soft boxes worked out from the reflected ray, so they
// bend along the curve of the bulb as they would in a real one.
const GLASS_VERT = /* glsl */ `
  varying vec3 vP;
  varying vec3 vN;
  void main() {
    vec4 w = modelMatrix * vec4(position, 1.0);
    vP = w.xyz;
    vN = mat3(modelMatrix) * normal;
    gl_Position = projectionMatrix * viewMatrix * w;
  }`;

const GLASS_FRAG = /* glsl */ `
  uniform float uFront;
  uniform float uSun;
  uniform float uWave;
  uniform float uWaveGain;
  varying vec3 vP;
  varying vec3 vN;

  // A soft-edged window facing the glass from direction d. half: its size.
  float window(vec3 r, vec3 d, vec2 half2, float soft) {
    float z = dot(r, d);
    if (z <= 0.0) return 0.0;
    vec3 right = normalize(cross(vec3(0.0, 1.0, 0.0), d));
    vec3 up = cross(d, right);
    vec2 q = abs(vec2(dot(r, right), dot(r, up)) / z) - half2;
    return (1.0 - smoothstep(-soft, soft, q.x)) * (1.0 - smoothstep(-soft, soft, q.y));
  }

  void main() {
    vec3 v = normalize(cameraPosition - vP);
    vec3 n = faceforward(normalize(vN), -v, normalize(vN));
    float ndv = clamp(dot(n, v), 0.0, 1.0);
    float edge = pow(1.0 - ndv, 3.0);
    // A broad pen held at one angle makes the falling stroke of an X heavy
    // and the rising one fine. The edge light is weighted the same way.
    float falling = -vP.x / max(length(vP.xz), 1e-3) * vP.y / (abs(vP.y) + 0.06);
    float heavy = smoothstep(-0.8, 0.8, falling);
    float line = pow(1.0 - ndv, mix(13.0, 6.0, heavy)) * mix(0.8, 1.0, heavy);
    vec3 r = reflect(-v, n);

    // Cyan to violet across the glass, as on the tubes.
    vec3 cyan = vec3(0.60, 0.88, 0.98);
    vec3 violet = vec3(0.70, 0.66, 1.0);
    vec3 tint = mix(cyan, violet, smoothstep(-0.7, 0.7, vP.x * sign(vP.y) * 0.9 + vP.z * 0.3));

    // Milky body, a little denser toward the tubes.
    float high = abs(vP.y) / 0.84;
    float body = 0.035 + 0.05 * high * high + 0.16 * edge;
    vec3 col = mix(vec3(0.92, 0.95, 1.0), tint, 0.45) * body;

    // Edge light.
    col += mix(tint, vec3(1.0), 0.55) * (0.16 * edge + 0.8 * line);

    // Windows.
    float tall = window(r, normalize(vec3(-0.75, 0.25, 0.62)), vec2(0.20, 0.85), 0.05);
    float slim = window(r, normalize(vec3(0.88, 0.1, 0.45)), vec2(0.07, 0.9), 0.03);
    float top = window(r, normalize(vec3(0.1, 0.92, 0.38)), vec2(0.7, 0.16), 0.08);
    float shine = (0.30 * tall + 0.34 * slim + 0.20 * top) * mix(0.45, 1.0, uFront);
    col += mix(vec3(1.0), tint, 0.3) * shine * (0.35 + 0.65 * edge + 0.25 * high);

    // The sun lights the waist from within, and its burst runs up the walls.
    float d = length(vP);
    vec3 warm = vec3(1.0, 0.62, 0.30);
    col += warm * uSun * (0.07 + 0.6 * edge) * 0.5 / (1.0 + 50.0 * d * d);
    float w = (d - uWave) / 0.11;
    col += mix(warm, tint, smoothstep(0.1, 0.9, uWave)) * exp(-w * w) * uWaveGain * (0.16 + 0.9 * edge);

    float a = clamp(body * 0.9 + 0.5 * line + 0.5 * shine, 0.0, 0.9);
    gl_FragColor = vec4(col, a);
  }`;

const SUN_FRAG = /* glsl */ `
  uniform float uGlow;
  uniform float uTime;
  varying vec3 vN;
  varying vec3 vV;
  ${NOISE}
  void main() {
    vec3 n = normalize(vN);
    float ndv = clamp(dot(n, normalize(vV)), 0.0, 1.0);
    vec3 core = mix(vec3(0.95, 0.42, 0.12), vec3(1.0, 0.95, 0.82), pow(ndv, 0.55));
    core *= 0.94 + 0.12 * noise(n.xy * 9.0 + vec2(uTime * 0.25, -uTime * 0.18));
    vec3 o = core * (0.8 + 0.6 * uGlow);
    gl_FragColor = vec4(o, clamp(max(o.r, max(o.g, o.b)), 0.0, 1.0));
  }`;

const CORONA_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uGlow;
  uniform float uDisc;
  varying vec2 vUv;
  ${NOISE}
  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) { v += a * noise(p); p = p * 2.07 + 7.3; a *= 0.5; }
    return v;
  }
  void main() {
    vec2 p = (vUv - 0.5) * 2.0;
    float r = length(p);
    // Seamless angle: sample noise on a circle.
    vec2 ring = p / max(r, 1e-4);
    float d = max(r - uDisc, 0.0);
    float n1 = fbm(ring * 2.2 + vec2(0.0, d * 5.0 - uTime * 0.22));
    float n2 = fbm(ring * 5.5 + vec2(3.1, d * 9.0 - uTime * 0.41));
    float rays = 0.45 + 0.55 * n1 + 0.3 * n2 * n2;
    float reach = 0.6 + 0.35 * uGlow;
    float halo = exp(-d / (0.2 * reach)) * rays;
    float bloom = exp(-d / 0.05);
    float outer = exp(-d / (0.45 * reach)) * 0.22;
    vec3 col = mix(vec3(1.0, 0.5, 0.16), vec3(1.0, 0.9, 0.7), exp(-d / 0.08));
    float inside = 1.0 - smoothstep(uDisc * 0.92, uDisc, r);
    vec3 c = col * (halo * 0.95 + bloom * 1.1 + outer) * (1.0 - 0.75 * inside);
    c *= (1.0 - smoothstep(0.62, 1.0, r)) * (0.75 + 0.6 * uGlow);
    gl_FragColor = vec4(c, clamp(max(c.r, max(c.g, c.b)), 0.0, 1.0));
  }`;

// The burst: a short white flash with four spikes, then a shell of coloured
// gas that rushes out past the edges of the screen and thins as it goes.
const BURST_FRAG = /* glsl */ `
  uniform float uK;
  uniform float uFlash;
  uniform float uSeed;
  varying vec2 vUv;
  ${NOISE}
  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 5; i++) { v += a * noise(p); p = p * 2.03 + 11.7; a *= 0.5; }
    return v;
  }
  void main() {
    vec2 p = (vUv - 0.5) * 2.0;
    float r = length(p);
    vec2 dir = p / max(r, 1e-4);
    float k = uK;
    float ease = 1.0 - pow(1.0 - k, 3.0);
    float R = 0.02 + 1.05 * ease;
    vec2 q = dir * (1.4 + r * 2.2) + vec2(uSeed);
    float n = fbm(q + vec2(fbm(q * 1.7 + 3.1), fbm(q * 1.3 - 5.7)) * 1.4 - k * 0.8);
    float width = 0.03 + 0.34 * ease;
    float shell = exp(-pow((r - R) / width, 2.0));
    float inner = (1.0 - smoothstep(0.0, R + 0.001, r)) * smoothstep(0.0, 0.3, k);
    float fade = pow(1.0 - k, 1.7);
    float neb = (shell * (0.35 + 1.1 * n * n) + inner * n * 0.55) * fade;
    vec3 cyan = vec3(0.37, 0.83, 0.95);
    vec3 violet = vec3(0.55, 0.49, 0.96);
    vec3 ember = vec3(1.0, 0.31, 0.18);
    vec3 col = mix(violet, cyan, smoothstep(0.0, 1.0, r / (R + 0.001)));
    col = mix(col, vec3(1.0), shell * (1.0 - ease) * 0.7);
    col = mix(col, ember, 0.16 * smoothstep(0.55, 0.9, n) * shell);
    vec3 c = col * neb * 0.5;
    float core = exp(-r * r / 0.0004) * 2.6 + exp(-r * r / 0.006) * 0.9 + exp(-r * r / 0.06) * 0.25;
    float spikes = exp(-abs(p.y) * 260.0) * exp(-abs(p.x) * 4.0) + exp(-abs(p.x) * 260.0) * exp(-abs(p.y) * 4.0);
    c += mix(vec3(1.0), cyan, 0.25) * (core + spikes * 0.9) * uFlash;
    gl_FragColor = vec4(c, clamp(max(c.r, max(c.g, c.b)), 0.0, 1.0));
  }`;

/** Build the scene. Null when the browser has no 3D drawing. */
export async function createHourglassScene(opts: SceneOptions): Promise<HourglassScene | null> {
  const { canvas, stage, prefs, covered } = opts;
  const [THREE, { RoomEnvironment }] = await Promise.all([
    import('three'),
    import('three/examples/jsm/environments/RoomEnvironment.js'),
  ]);

  // How much this machine can draw: see gfx-tier. The scene steps down by
  // itself if its frames run long.
  let gfx = capturing ? captureSettings() : settingsFor(startTier());
  markDocument(gfx.tier);

  let renderer: ThreeNS.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: gfx.antialias,
      alpha: true,
      powerPreference: 'high-performance',
    });
  } catch {
    return null;
  }
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.22;

  const scene = new THREE.Scene();
  // Things that give off light are also drawn on this layer, for the glow.
  const GLOW_LAYER = 1;
  const GLOW_STRENGTH = 0.9;
  let glowPass = createGlowPass(THREE, renderer, gfx.glowLevels, gfx.glowScale);
  glowPass.strength = GLOW_STRENGTH;

  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.03).texture;
  scene.environmentIntensity = 1.24;

  // Long lens, low tilt: both tubes read the same and the walls make one
  // even X.
  const camera = new THREE.PerspectiveCamera(10, 1, 0.05, 100);
  const ELEVATION = THREE.MathUtils.degToRad(9);
  const LOOK_Y = -0.055;

  const lights: [colour: string, power: number, at: [number, number, number]][] = [
    ['#f4f5f7', 3.5, [3.2, 2.8, 3.6]],
    ['#56d6d2', 2.95, [-3.4, 2.0, 2.4]],
    ['#8b7cf6', 2.35, [2.4, -2.6, -2.8]],
    ['#ffffff', 2.3, [0, 4.8, 0.8]],
    ['#ff7ca8', 0.7, [-2.0, -3.2, 1.5]],
  ];
  for (const [colour, power, at] of lights) {
    const light = new THREE.DirectionalLight(colour, power);
    light.position.set(...at);
    scene.add(light);
  }

  // Draw order of everything see-through: the far wall, the sun inside, then
  // the near wall over it. Glass never writes depth, so one wall cannot cut
  // another.
  const ORDER = { tubes: 0, glassFar: 1, sun: 2, corona: 3, glassNear: 4, burst: 5 } as const;

  // ---- The two tubes ----
  const sweep = { value: 0 };
  const tubeMats: ThreeNS.MeshPhysicalMaterial[] = [];
  function makeTube(side: 1 | -1) {
    const mat = new THREE.MeshPhysicalMaterial({
      color: '#162b36',
      metalness: 0.92,
      clearcoatRoughness: 0.035,
      iridescenceIOR: 1.38,
      reflectivity: 1,
    });
    const uniforms = {
      uSweep: sweep,
      uBase: { value: THREE.MathUtils.degToRad(side > 0 ? -155 : -25) },
      uCore: { value: new THREE.Color('#0e1720') },
      uTeal: { value: new THREE.Color('#21576b') },
      uCyan: { value: new THREE.Color('#5fd3f3') },
      uViolet: { value: new THREE.Color('#8b7cf6') },
      uGlint: { value: new THREE.Color('#f4f5f7') },
    };
    mat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vLocal;\nvarying vec3 vWorldN;\nvarying vec3 vWorldP;')
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          vLocal = position;
          vWorldP = (modelMatrix * vec4(position, 1.0)).xyz;
          vWorldN = normalize(mat3(modelMatrix) * normal);`,
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform vec3 uCore;
          uniform vec3 uTeal;
          uniform vec3 uCyan;
          uniform vec3 uViolet;
          uniform vec3 uGlint;
          uniform float uBase;
          uniform float uSweep;
          varying vec3 vLocal;
          varying vec3 vWorldN;
          varying vec3 vWorldP;
          // A cyan light and a violet one behind it travel round the tube.
          void tubeLight(out vec3 albedo, out vec3 glow) {
            vec2 dir = normalize(vec2(vLocal.x, -vLocal.z));
            float a = uBase + uSweep;
            float lead = pow(clamp(0.5 + 0.5 * dot(dir, vec2(cos(a), sin(a))), 0.0, 1.0), 1.35);
            float trail = pow(clamp(0.5 + 0.5 * dot(dir, vec2(cos(a + 1.18), sin(a + 1.18))), 0.0, 1.0), 1.755);
            float rim = pow(1.0 - clamp(abs(dot(normalize(vWorldN), normalize(cameraPosition - vWorldP))), 0.0, 1.0), 2.4);
            albedo = mix(uCore, uTeal, smoothstep(0.0, 0.52, lead));
            albedo = mix(albedo, uViolet, 0.44 * smoothstep(0.18, 0.95, trail) * (1.0 - 0.52 * lead));
            albedo = mix(albedo, uCyan, smoothstep(0.22, 0.96, lead));
            albedo = mix(albedo, uGlint, 0.34 * pow(lead, 2.8) + 0.24 * rim);
            glow = uCyan * (0.28 * lead * lead) + uViolet * (0.17 * trail * trail) + uCyan * (0.26 * rim);
          }`,
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          vec3 tubeAlbedo;
          vec3 tubeGlow;
          tubeLight(tubeAlbedo, tubeGlow);
          diffuseColor.rgb = tubeAlbedo;`,
        )
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += tubeGlow;');
    };
    tubeMats.push(mat);
    const geo = new THREE.TorusGeometry(RIM_R, 0.056, 28, 128);
    geo.rotateX(Math.PI / 2);
    const tube = new THREE.Mesh(geo, mat);
    tube.position.y = side * RIM_Y;
    tube.renderOrder = ORDER.tubes;
    scene.add(tube);
  }
  // Clearcoat and iridescence are the costliest parts of the tubes; slower
  // machines get the same metal without them.
  function dressTubes() {
    for (const m of tubeMats) {
      m.clearcoat = gfx.richMaterials ? 1 : 0;
      m.iridescence = gfx.richMaterials ? 0.5 : 0;
      m.roughness = gfx.richMaterials ? 0.075 : 0.06;
      m.needsUpdate = true;
    }
  }
  makeTube(1);
  makeTube(-1);
  dressTubes();

  // ---- The glass ----
  const glassLight = { uSun: { value: 1 }, uWave: { value: 0 }, uWaveGain: { value: 0 } };
  // A lathe winds its faces inward, so the near wall is the back side.
  const glassMat = (front: boolean) =>
    new THREE.ShaderMaterial({
      uniforms: { ...glassLight, uFront: { value: front ? 1 : 0 } },
      vertexShader: GLASS_VERT,
      fragmentShader: GLASS_FRAG,
      side: front ? THREE.BackSide : THREE.FrontSide,
      transparent: true,
      depthWrite: false,
      // Colour carries its own light; alpha only says how much it hides.
      premultipliedAlpha: true,
    });
  const farMat = glassMat(false);
  const nearMat = glassMat(true);
  // An outer and an inner skin: the gap between them is the thickness of the
  // glass and shows as a second line inside each edge.
  for (const skin of [0, 0.022]) {
    const geo = new THREE.LatheGeometry(
      wallOutline().map(([r, y]) => new THREE.Vector2(r - skin * Math.min(1, 0.35 + Math.abs(y) * 1.6), y)),
      144,
    );
    for (const [mat, order] of [
      [farMat, ORDER.glassFar],
      [nearMat, ORDER.glassNear],
    ] as const) {
      const mesh = new THREE.Mesh(geo, mat);
      mesh.renderOrder = order;
      scene.add(mesh);
    }
  }

  // ---- The sun ----
  // Light that adds onto the scene. The canvas is see-through, so alpha
  // follows brightness and the page ground stays visible behind it.
  const lightMat = (vertexShader: string, fragmentShader: string, uniforms: Record<string, ThreeNS.IUniform>) =>
    new THREE.ShaderMaterial({
      uniforms,
      vertexShader,
      fragmentShader,
      transparent: true,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendEquation: THREE.AddEquation,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneFactor,
      blendSrcAlpha: THREE.OneFactor,
      blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
      premultipliedAlpha: true,
    });
  const sunMat = lightMat(FACING_VERT, SUN_FRAG, { uGlow: { value: 0 }, uTime: { value: 0 } });
  const sun = new THREE.Mesh(new THREE.SphereGeometry(SUN_R, 40, 28), sunMat);
  sun.renderOrder = ORDER.sun;
  const coronaMat = lightMat(SHEET_VERT, CORONA_FRAG, { uTime: { value: 0 }, uGlow: { value: 0 }, uDisc: { value: 0.14 } });
  const corona = new THREE.Mesh(new THREE.PlaneGeometry(CORONA_HALF * 2, CORONA_HALF * 2), coronaMat);
  corona.renderOrder = ORDER.corona;
  const burstMat = lightMat(SHEET_VERT, BURST_FRAG, { uK: { value: 0 }, uFlash: { value: 0 }, uSeed: { value: 0 } });
  const burstSheet = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), burstMat);
  burstSheet.renderOrder = ORDER.burst;
  for (const m of [sun, corona, burstSheet]) {
    m.layers.enable(GLOW_LAYER);
    scene.add(m);
  }

  // ---- Framing ----
  // The glass fills most of the height, or the width on a narrow screen.
  const waist = new THREE.Vector3();
  function resize() {
    const w = Math.max(stage.clientWidth, 1);
    const h = Math.max(stage.clientHeight, 1);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(pixelRatioFor(gfx, w, h));
    renderer.setSize(w, h, false);
    glowPass.setSize(w * renderer.getPixelRatio(), h * renderer.getPixelRatio());

    const tanHalf = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const dist = Math.max(1.08 / (0.815 * tanHalf), 0.85 / (0.82 * tanHalf * Math.max(camera.aspect, 0.35)));
    camera.position.set(0, LOOK_Y + Math.sin(ELEVATION) * dist, Math.cos(ELEVATION) * dist);
    camera.lookAt(0, LOOK_Y, 0);
    camera.updateMatrixWorld();
    corona.quaternion.copy(camera.quaternion);
    // The burst covers more than the whole view.
    const span = 1.44 * 2 * camera.position.length() * tanHalf * Math.max(1, camera.aspect);
    burstSheet.quaternion.copy(camera.quaternion);
    burstSheet.scale.set(span, span, 1);

    // Where the sun is on screen, for the button that lies over it.
    waist.set(0, 0, 0).project(camera);
    stage.style.setProperty('--sun-x', `${((waist.x * 0.5 + 0.5) * w).toFixed(1)}px`);
    stage.style.setProperty('--sun-y', `${((0.5 - waist.y * 0.5) * h).toFixed(1)}px`);
  }
  resize();
  new ResizeObserver(resize).observe(stage);

  // ---- Fitting the scene to the machine ----
  // Step down one tier when frames run long. If the lowest still does, draw
  // every other screen refresh: an even 30 frames a second reads as smooth.
  const governor = new FrameGovernor();
  let halfRate = false;
  let skipFrame = false;
  let live = false;
  let glowTick = 0;
  function applyTier(next: typeof gfx) {
    const glowChanged = next.glowLevels !== gfx.glowLevels || next.glowScale !== gfx.glowScale;
    const richChanged = next.richMaterials !== gfx.richMaterials;
    gfx = next;
    markDocument(gfx.tier);
    if (richChanged) dressTubes();
    if (glowChanged) {
      glowPass.dispose();
      glowPass = createGlowPass(THREE, renderer, gfx.glowLevels, gfx.glowScale);
      glowPass.strength = GLOW_STRENGTH;
    }
    resize();
  }
  let lastWork = 0;
  function judgeFrame(now: number, frameMs: number) {
    if (!live || capturing || !governor.push(now, frameMs, lastWork)) return;
    const next = lowerTier(gfx.tier);
    if (next) {
      applyTier(settingsFor(next));
      rememberTier(next);
    } else halfRate = true;
    governor.reset(now);
  }

  // ---- Each frame ----
  let prev = performance.now();
  let seconds = 0;
  let burstAt = -1;
  let sunLit = false;
  let lit = 0;
  let looping = false;
  function animate(now: number) {
    if (looping) requestAnimationFrame(animate);
    if (document.hidden || covered()) {
      prev = now;
      governor.reset(now);
      return;
    }
    if (halfRate) {
      skipFrame = !skipFrame;
      if (skipFrame) return;
    }
    const workStart = performance.now();
    judgeFrame(now, (now - prev) / (halfRate ? 2 : 1));
    const dt = Math.min((now - prev) / 1000, 0.05);
    prev = now;

    // With Movement off nothing drifts; the sun still answers a tap.
    if (prefs.movement) seconds += dt;
    sweep.value = -(seconds * 0.3) % (Math.PI * 2);
    lit += ((sunLit ? 1 : 0) - lit) * (1 - Math.exp(-8 * dt));

    const k = burstAt < 0 ? 1 : (now - burstAt) / BURST_MS;
    if (k >= 1) burstAt = -1;
    const calm = !prefs.movement;
    const running = burstAt >= 0;
    // The sun flares, shrinks as it throws its light off, and gathers again.
    const flare = running ? Math.exp(-k * 9) : 0;
    const spent = running && !calm ? Math.min(1, k * 14) * (1 - Math.min(1, k * 1.15)) : 0;
    const glow = 0.3 + 0.35 * lit + 0.05 * Math.sin(seconds * 0.9) + flare * (calm ? 0.8 : 1.4);
    sun.scale.setScalar((1 + 0.06 * lit) * (1 - 0.45 * spent * spent));
    sunMat.uniforms.uGlow.value = glow;
    sunMat.uniforms.uTime.value = seconds;
    coronaMat.uniforms.uGlow.value = glow - 0.7 * spent;
    coronaMat.uniforms.uTime.value = seconds;
    coronaMat.uniforms.uDisc.value = (SUN_R * sun.scale.x) / CORONA_HALF;
    glassLight.uSun.value = 0.8 + glow - 0.6 * spent;
    glassLight.uWave.value = running ? 1.35 * (1 - Math.pow(1 - Math.min(1, k * 1.5), 2)) : 0;
    glassLight.uWaveGain.value = running && !calm ? 0.9 * Math.pow(1 - Math.min(1, k * 1.5), 1.2) : 0;

    burstSheet.visible = (running && !calm) || !live;
    if (burstSheet.visible) {
      const ms = k * BURST_MS;
      burstMat.uniforms.uK.value = Math.min(1, k);
      burstMat.uniforms.uFlash.value = running ? Math.min(1, ms / 35) * Math.exp(-Math.max(0, ms - 35) / 120) : 0;
    }

    if (shouldDraw()) {
      renderer.render(scene, camera);
      if (prefs.glow) glowPass.render(scene, camera, GLOW_LAYER, ++glowTick % gfx.glowEvery !== 0);
    }
    lastWork = performance.now() - workStart;
  }

  // Build every shader behind the still picture, the burst included, then
  // draw two frames out of sight so the first ones a visitor sees are smooth.
  try {
    await renderer.compileAsync(scene, camera);
  } catch {
    /* compiled on first draw instead */
  }
  animate(performance.now());
  animate(performance.now());
  prev = performance.now();
  live = true;
  governor.reset(prev);
  looping = true;
  requestAnimationFrame(animate);

  return {
    burst() {
      burstAt = performance.now();
      burstMat.uniforms.uSeed.value = Math.random() * 40;
      logBurst();
    },
    setSunLit(on) {
      sunLit = on;
    },
  };
}
