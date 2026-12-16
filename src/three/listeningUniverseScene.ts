import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { AudioMetrics } from '../audio/ambientSoundEngine';

export interface UniversePointerState {
  targetX: number;
  targetY: number;
  currentX: number;
  currentY: number;
  pulseStrength: number;
}

export interface ListeningUniverseOptions {
  isSoftwareGl: boolean;
  isMobile: boolean;
}

export interface ListeningUniverseController {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  checkHeroSphereHover: (ndcX: number, ndcY: number) => boolean;
  triggerSphereBurst: (ndcX?: number, ndcY?: number) => void;
  setVisualOptions: (opts: { disableParticles: boolean; simplifiedMode: boolean }) => void;
  update: (
    elapsed: number,
    delta: number,
    scrollProgress: number,
    pointer: UniversePointerState,
    audio: AudioMetrics,
    reducedMotion: boolean
  ) => void;
  resize: (width: number, height: number) => void;
  dispose: () => void;
}

const _dummy = new THREE.Object3D();
const _color = new THREE.Color();
const _targetGlassColor = new THREE.Color();
const _targetEmissiveColor = new THREE.Color();
const _targetCoreColor = new THREE.Color();
const _raycaster = new THREE.Raycaster();
const _ndc = new THREE.Vector2();

const SPHERE_AURORA_THEMES = [
  { glass: 0x6b21a8, emissive: 0xc0268a, core: 0xffc66d, ring: 0xf044a7 }, // Cosmic Plum -> Magenta
  { glass: 0x9d174d, emissive: 0xf044a7, core: 0xff795c, ring: 0xffc66d }, // Neon Magenta -> Coral
  { glass: 0xc2410c, emissive: 0xff795c, core: 0xfff8fc, ring: 0x8b5cf6 }, // Coral -> Golden Warmth
  { glass: 0x4c1d95, emissive: 0x8b5cf6, core: 0xf044a7, ring: 0xff795c }, // Electric Violet -> Aurora
] as const;

export function detectSoftwareWebGL(): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    const gl =
      (canvas.getContext('webgl2') as WebGL2RenderingContext | null) ||
      (canvas.getContext('webgl') as WebGLRenderingContext | null);
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function createParticleSpriteTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const half = size / 2;

  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0.0, 'rgba(255, 248, 252, 1)');
  grad.addColorStop(0.28, 'rgba(240, 160, 220, 0.85)');
  grad.addColorStop(0.62, 'rgba(139, 92, 246, 0.34)');
  grad.addColorStop(1.0, 'rgba(19, 11, 38, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createAuraSpriteTexture(innerRgba: string, midRgba: string): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const half = size / 2;

  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0.0, innerRgba);
  grad.addColorStop(0.45, midRgba);
  grad.addColorStop(1.0, 'rgba(19, 11, 38, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function smoothWindow(x: number, edge0: number, peak: number, edge1: number): number {
  if (x <= edge0 || x >= edge1) return 0;
  if (x <= peak) {
    const t = (x - edge0) / Math.max(peak - edge0, 0.0001);
    return t * t * (3 - 2 * t);
  }
  const t = 1 - (x - peak) / Math.max(edge1 - peak, 0.0001);
  return t * t * (3 - 2 * t);
}

export function createListeningUniverseScene(
  renderer: THREE.WebGLRenderer,
  options: ListeningUniverseOptions
): ListeningUniverseController {
  const { isSoftwareGl, isMobile } = options;
  const disposables: Array<{ dispose: () => void }> = [];

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x130b26);
  scene.fog = new THREE.FogExp2(0x130b26, 0.034);

  const camera = new THREE.PerspectiveCamera(44, 16 / 9, 0.1, 100);
  camera.position.set(0, 0.3, 10.6);

  // Studio environment reflections for crisp golden & lavender glass highlights
  const pmremGenerator = new THREE.PMREMGenerator(renderer);
  const envTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
  scene.environment = envTarget.texture;
  scene.environmentIntensity = 0.48;
  pmremGenerator.dispose();
  disposables.push(envTarget);

  // Cosmic Aurora 3-point lighting with golden key light & magenta/violet atmospheric rim
  const hemiLight = new THREE.HemisphereLight(0xf044a7, 0x130b26, 0.95);
  scene.add(hemiLight);

  const goldenKeyLight = new THREE.DirectionalLight(0xffc66d, 2.45);
  goldenKeyLight.position.set(4.5, 5.5, 6.2);
  scene.add(goldenKeyLight);

  const violetRimLight = new THREE.PointLight(0x8b5cf6, 8.6, 22, 1.2);
  violetRimLight.position.set(-4.5, 2.4, -3.2);
  scene.add(violetRimLight);

  const pointerSpotlight = new THREE.PointLight(0xff795c, 7.0, 16, 1.3);
  pointerSpotlight.position.set(0, 0.5, 2.4);
  scene.add(pointerSpotlight);

  // Aurora ambient aura sprites
  const magentaAuraTex = createAuraSpriteTexture(
    'rgba(240, 68, 167, 0.44)',
    'rgba(139, 92, 246, 0.18)'
  );
  const goldAuraTex = createAuraSpriteTexture(
    'rgba(255, 121, 92, 0.38)',
    'rgba(255, 198, 109, 0.14)'
  );
  disposables.push(magentaAuraTex, goldAuraTex);

  const primaryAuraMat = new THREE.SpriteMaterial({
    map: magentaAuraTex,
    transparent: true,
    opacity: 0.9,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const primaryAuraSprite = new THREE.Sprite(primaryAuraMat);
  primaryAuraSprite.scale.set(7.8, 7.8, 1);
  scene.add(primaryAuraSprite);
  disposables.push(primaryAuraMat);

  const secondaryAuraMat = new THREE.SpriteMaterial({
    map: goldAuraTex,
    transparent: true,
    opacity: 0.38,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const secondaryAuraSprite = new THREE.Sprite(secondaryAuraMat);
  secondaryAuraSprite.scale.set(5.8, 5.8, 1);
  scene.add(secondaryAuraSprite);
  disposables.push(secondaryAuraMat);

  // ---------------------------------------------------------------------------
  // Centerpiece: Glowing Glass Planet + Inner Core + Hover Light-Ripple Shader
  // ---------------------------------------------------------------------------
  const primaryEnergyGroup = new THREE.Group();
  scene.add(primaryEnergyGroup);

  const glassUniforms = {
    uTime: { value: 0 },
    uPulse: { value: 0 },
    uHover: { value: 0 },
  };

  const sphereDetail = isSoftwareGl ? 3 : isMobile ? 4 : 5;
  const liquidGlassGeo = new THREE.IcosahedronGeometry(1.24, sphereDetail);
  const liquidGlassMat = new THREE.MeshPhysicalMaterial({
    color: SPHERE_AURORA_THEMES[0].glass,
    emissive: new THREE.Color(SPHERE_AURORA_THEMES[0].emissive),
    emissiveIntensity: 0.58,
    roughness: 0.06,
    metalness: 0.14,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    iridescence: isSoftwareGl ? 0 : 0.96,
    iridescenceIOR: 1.38,
    sheen: 0.95,
    sheenColor: new THREE.Color(0xffc66d),
    transmission: isSoftwareGl || isMobile ? 0 : 0.54,
    thickness: 1.35,
    ior: 1.44,
    transparent: true,
    opacity: isSoftwareGl || isMobile ? 0.76 : 0.85,
  });
  liquidGlassMat.customProgramCacheKey = () => 'unheard_aurora_glass_sphere_v2';
  liquidGlassMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = glassUniforms.uTime;
    shader.uniforms.uPulse = glassUniforms.uPulse;
    shader.uniforms.uHover = glassUniforms.uHover;
    shader.vertexShader =
      `
      uniform float uTime;
      uniform float uPulse;
      uniform float uHover;
      ` + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `
      #include <begin_vertex>
      float w1 = sin(position.x * 3.1 + uTime * 1.15) * cos(position.y * 2.9 - uTime * 0.95);
      float w2 = sin(position.z * 3.6 + uTime * 1.45) * 0.55;
      float hoverWave = sin(length(position.xy) * 9.0 - uTime * 5.2) * uHover * 0.042;
      float amp = 0.045 + uPulse * 0.13 + uHover * 0.035;
      transformed += normalize(position) * ((w1 + w2) * amp + hoverWave);
      `
    );
  };
  const liquidGlassMesh = new THREE.Mesh(liquidGlassGeo, liquidGlassMat);
  primaryEnergyGroup.add(liquidGlassMesh);
  disposables.push(liquidGlassGeo, liquidGlassMat);

  // Inner luminous plasma core
  const coreGeo = new THREE.SphereGeometry(0.6, 24, 24);
  const coreMat = new THREE.MeshStandardMaterial({
    color: SPHERE_AURORA_THEMES[0].core,
    emissive: new THREE.Color(SPHERE_AURORA_THEMES[0].emissive),
    emissiveIntensity: 1.82,
    roughness: 0.2,
    metalness: 0.06,
    transparent: true,
    opacity: 0.9,
  });
  const innerCoreMesh = new THREE.Mesh(coreGeo, coreMat);
  primaryEnergyGroup.add(innerCoreMesh);
  disposables.push(coreGeo, coreMat);

  // Orbital energy rings around hero sphere
  const ringGeoA = new THREE.TorusGeometry(1.7, 0.015, 12, 84);
  const ringMatA = new THREE.MeshPhysicalMaterial({
    color: 0xf044a7,
    emissive: new THREE.Color(0xf044a7),
    emissiveIntensity: 0.58,
    roughness: 0.18,
    metalness: 0.65,
    transparent: true,
    opacity: 0.76,
  });
  const orbitalRingA = new THREE.Mesh(ringGeoA, ringMatA);
  orbitalRingA.rotation.x = Math.PI * 0.36;
  primaryEnergyGroup.add(orbitalRingA);
  disposables.push(ringGeoA, ringMatA);

  const ringGeoB = new THREE.TorusGeometry(2.05, 0.012, 10, 84);
  const ringMatB = new THREE.MeshPhysicalMaterial({
    color: 0xff795c,
    emissive: new THREE.Color(0xffc66d),
    emissiveIntensity: 0.52,
    roughness: 0.22,
    metalness: 0.55,
    transparent: true,
    opacity: 0.64,
  });
  const orbitalRingB = new THREE.Mesh(ringGeoB, ringMatB);
  orbitalRingB.rotation.y = Math.PI * 0.28;
  primaryEnergyGroup.add(orbitalRingB);
  disposables.push(ringGeoB, ringMatB);

  // Floating golden geometric wireframe crown around hero planet
  const crownGeo = new THREE.DodecahedronGeometry(2.35, 0);
  const crownEdges = new THREE.EdgesGeometry(crownGeo);
  const crownMat = new THREE.LineBasicMaterial({
    color: 0xffc66d,
    transparent: true,
    opacity: 0.2,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const geometricCrown = new THREE.LineSegments(crownEdges, crownMat);
  primaryEnergyGroup.add(geometricCrown);
  disposables.push(crownGeo, crownEdges, crownMat);

  // ---------------------------------------------------------------------------
  // Click Particle Burst Ring (triggered on sphere click)
  // ---------------------------------------------------------------------------
  const burstCount = isMobile ? 96 : isSoftwareGl ? 120 : 220;
  const burstPositions = new Float32Array(burstCount * 3);
  const burstColors = new Float32Array(burstCount * 3);
  const burstDirs = new Float32Array(burstCount * 3);
  const BURST_HEXES = [0xffc66d, 0xf044a7, 0xff795c, 0xfff8fc] as const;

  for (let i = 0; i < burstCount; i++) {
    const theta = i * 2.3999632;
    const phi = Math.acos(1 - 2 * ((i + 0.5) / burstCount));
    burstDirs[i * 3] = Math.sin(phi) * Math.cos(theta);
    burstDirs[i * 3 + 1] = Math.cos(phi);
    burstDirs[i * 3 + 2] = Math.sin(phi) * Math.sin(theta);

    _color.setHex(BURST_HEXES[i % BURST_HEXES.length]);
    burstColors[i * 3] = _color.r;
    burstColors[i * 3 + 1] = _color.g;
    burstColors[i * 3 + 2] = _color.b;
  }

  const burstGeo = new THREE.BufferGeometry();
  const burstPosAttr = new THREE.BufferAttribute(burstPositions, 3);
  burstGeo.setAttribute('position', burstPosAttr);
  burstGeo.setAttribute('color', new THREE.BufferAttribute(burstColors, 3));

  const spriteTex = createParticleSpriteTexture();
  disposables.push(spriteTex);

  const burstMat = new THREE.PointsMaterial({
    size: isMobile ? 0.16 : 0.18,
    map: spriteTex,
    vertexColors: true,
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    sizeAttenuation: true,
  });
  const burstPoints = new THREE.Points(burstGeo, burstMat);
  burstPoints.frustumCulled = false;
  scene.add(burstPoints);
  disposables.push(burstGeo, burstMat);

  // ---------------------------------------------------------------------------
  // Second Luminous Energy Form (Coral Pink & Aurora Gold — Chapter 03)
  // ---------------------------------------------------------------------------
  const companionGroup = new THREE.Group();
  scene.add(companionGroup);

  const companionGeo = new THREE.IcosahedronGeometry(0.86, isSoftwareGl ? 2 : 4);
  const companionMat = new THREE.MeshPhysicalMaterial({
    color: 0xc8377c,
    emissive: new THREE.Color(0xff795c),
    emissiveIntensity: 0.65,
    roughness: 0.08,
    metalness: 0.16,
    clearcoat: 1.0,
    sheen: 0.92,
    sheenColor: new THREE.Color(0xffc66d),
    transparent: true,
    opacity: 0.0,
  });
  const companionMesh = new THREE.Mesh(companionGeo, companionMat);
  companionGroup.add(companionMesh);
  disposables.push(companionGeo, companionMat);

  const companionCoreGeo = new THREE.SphereGeometry(0.43, 20, 20);
  const companionCoreMat = new THREE.MeshStandardMaterial({
    color: 0xfff8fc,
    emissive: new THREE.Color(0xffc66d),
    emissiveIntensity: 1.5,
    transparent: true,
    opacity: 0.0,
  });
  const companionCoreMesh = new THREE.Mesh(companionCoreGeo, companionCoreMat);
  companionGroup.add(companionCoreMesh);
  disposables.push(companionCoreGeo, companionCoreMat);

  // ---------------------------------------------------------------------------
  // Floating Geometric Sculptures (Glass Crystals & Orbiting Polyhedra)
  // ---------------------------------------------------------------------------
  const glassShardCount = isMobile ? 28 : isSoftwareGl ? 40 : 72;
  const glassShardGeo = new THREE.OctahedronGeometry(0.115, 0);
  const glassShardMat = new THREE.MeshPhysicalMaterial({
    color: 0xe9d5ff,
    emissive: new THREE.Color(0x8b5cf6),
    emissiveIntensity: 0.36,
    roughness: 0.08,
    metalness: 0.24,
    clearcoat: 1.0,
    sheen: 0.85,
    sheenColor: new THREE.Color(0xffc66d),
    transparent: true,
    opacity: 0.8,
  });
  const glassShardsInstanced = new THREE.InstancedMesh(
    glassShardGeo,
    glassShardMat,
    glassShardCount
  );
  glassShardsInstanced.frustumCulled = false;
  const shardAngles = new Float32Array(glassShardCount);
  const shardRadii = new Float32Array(glassShardCount);
  const shardHeights = new Float32Array(glassShardCount);
  const shardScales = new Float32Array(glassShardCount);
  const SHARD_HEXES = [0xe9d5ff, 0xf044a7, 0xff795c, 0xffc66d] as const;
  for (let i = 0; i < glassShardCount; i++) {
    shardAngles[i] = (i / glassShardCount) * Math.PI * 2 + (i % 5) * 0.31;
    shardRadii[i] = 2.15 + ((i * 29) % 100) * 0.044;
    shardHeights[i] = (((i * 43) % 100) / 100 - 0.5) * 4.5;
    shardScales[i] = 0.65 + ((i * 17) % 10) * 0.085;
    _color.setHex(SHARD_HEXES[i % SHARD_HEXES.length]);
    glassShardsInstanced.setColorAt(i, _color);
  }
  if (glassShardsInstanced.instanceColor) {
    glassShardsInstanced.instanceColor.needsUpdate = true;
  }
  scene.add(glassShardsInstanced);
  disposables.push(glassShardGeo, glassShardMat);

  // ---------------------------------------------------------------------------
  // Expanding Pink & Coral/Gold Sound-Wave Rings (Audio + Hover Reactive)
  // ---------------------------------------------------------------------------
  const soundRingCount = isMobile ? 7 : 12;
  const soundRingGeo = new THREE.TorusGeometry(1.0, 0.011, 8, 72);
  const soundRingMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.36,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const soundRingsInstanced = new THREE.InstancedMesh(soundRingGeo, soundRingMat, soundRingCount);
  soundRingsInstanced.frustumCulled = false;
  const RING_HEXES = [0xf044a7, 0xff795c, 0xffc66d] as const;
  for (let i = 0; i < soundRingCount; i++) {
    _color.setHex(RING_HEXES[i % RING_HEXES.length]);
    soundRingsInstanced.setColorAt(i, _color);
  }
  if (soundRingsInstanced.instanceColor) {
    soundRingsInstanced.instanceColor.needsUpdate = true;
  }
  scene.add(soundRingsInstanced);
  disposables.push(soundRingGeo, soundRingMat);

  // ---------------------------------------------------------------------------
  // Liquid-Glass Aurora Ribbons (Coral Orange, Aurora Gold, Neon Magenta)
  // ---------------------------------------------------------------------------
  const bridgeSegments = isMobile ? 54 : 84;
  const makeRibbon = (colorHex: number, opacity: number) => {
    const pos = new Float32Array(bridgeSegments * 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.LineBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity,
      blending: THREE.AdditiveBlending,
    });
    const line = new THREE.Line(geo, mat);
    line.frustumCulled = false;
    scene.add(line);
    disposables.push(geo, mat);
    return { pos, geo, mat };
  };

  const ribbonA = makeRibbon(0xff795c, 0.52);
  const ribbonB = makeRibbon(0xffc66d, 0.46);
  const ribbonC = makeRibbon(0xf044a7, 0.4);

  // ---------------------------------------------------------------------------
  // Multi-Thousand Glow Particle Universe (Scaled for GPU vs Mobile/Software)
  // ---------------------------------------------------------------------------
  const particleCount = isMobile ? 280 : isSoftwareGl ? 420 : 1850;
  const particlePositions = new Float32Array(particleCount * 3);
  const particleColors = new Float32Array(particleCount * 3);
  const pAngles = new Float32Array(particleCount);
  const pTilts = new Float32Array(particleCount);
  const pRadii = new Float32Array(particleCount);
  const pPhases = new Float32Array(particleCount);
  const pSpeeds = new Float32Array(particleCount);
  const pBandKind = new Uint8Array(particleCount);

  const PARTICLE_HEXES = [0x8b5cf6, 0xf044a7, 0xff795c, 0xffc66d] as const;

  for (let i = 0; i < particleCount; i++) {
    const frac = i / particleCount;
    pAngles[i] = i * 2.3999632;
    pTilts[i] = Math.acos(1 - 2 * ((i + 0.5) / particleCount));
    pRadii[i] = 1.85 + ((i * 37) % 100) * 0.044;
    pPhases[i] = frac * Math.PI * 2;
    pSpeeds[i] = 0.22 + ((i * 19) % 23) * 0.017;

    const mod = i % 4;
    pBandKind[i] = mod === 0 ? 0 : mod === 3 ? 2 : 1;
    _color.setHex(PARTICLE_HEXES[mod]);
    particleColors[i * 3] = _color.r;
    particleColors[i * 3 + 1] = _color.g;
    particleColors[i * 3 + 2] = _color.b;
  }

  const particleGeo = new THREE.BufferGeometry();
  const particlePosAttr = new THREE.BufferAttribute(particlePositions, 3);
  particleGeo.setAttribute('position', particlePosAttr);
  particleGeo.setAttribute('color', new THREE.BufferAttribute(particleColors, 3));

  const particleMat = new THREE.PointsMaterial({
    size: isMobile ? 0.14 : 0.115,
    map: spriteTex,
    vertexColors: true,
    transparent: true,
    opacity: 0.9,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    sizeAttenuation: true,
  });
  const particleCloud = new THREE.Points(particleGeo, particleMat);
  particleCloud.frustumCulled = false;
  scene.add(particleCloud);
  disposables.push(particleGeo, particleMat);

  // Connected Luminous Structure Edges (Section 2: You Are Not Alone)
  const latticeEdgeCount = isMobile ? 90 : 190;
  const latticePositions = new Float32Array(latticeEdgeCount * 2 * 3);
  const latticeGeo = new THREE.BufferGeometry();
  const latticePosAttr = new THREE.BufferAttribute(latticePositions, 3);
  latticeGeo.setAttribute('position', latticePosAttr);
  const latticeMat = new THREE.LineBasicMaterial({
    color: 0xe9d5ff,
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const latticeLines = new THREE.LineSegments(latticeGeo, latticeMat);
  latticeLines.frustumCulled = false;
  scene.add(latticeLines);
  disposables.push(latticeGeo, latticeMat);

  // ---------------------------------------------------------------------------
  // Orbiting Miniature Glass Planets & Moons
  // ---------------------------------------------------------------------------
  interface SatelliteOrb {
    mesh: THREE.Mesh;
    mat: THREE.MeshPhysicalMaterial;
    baseRadius: number;
    orbitSpeed: number;
    angleOffset: number;
    baseY: number;
    baseZ: number;
    floatSpeed: number;
    scale: number;
  }

  const SATELLITE_SPECS = [
    { r: 0.36, color: 0x8b5cf6, emissive: 0xf044a7, orbitR: 3.35, speed: 0.16, offset: 0.4, y: 1.55, z: -1.4 },
    { r: 0.28, color: 0xf044a7, emissive: 0xff795c, orbitR: 4.15, speed: -0.13, offset: 2.1, y: -1.35, z: -1.8 },
    { r: 0.44, color: 0x5b21b6, emissive: 0x8b5cf6, orbitR: 4.85, speed: 0.11, offset: 3.8, y: 1.9, z: -2.6 },
    { r: 0.22, color: 0xff795c, emissive: 0xffc66d, orbitR: 3.05, speed: -0.19, offset: 5.0, y: -0.8, z: -0.9 },
    { r: 0.31, color: 0x9d174d, emissive: 0xf044a7, orbitR: 5.3, speed: 0.09, offset: 1.25, y: -1.95, z: -2.9 },
    { r: 0.18, color: 0xffc66d, emissive: 0xff795c, orbitR: 2.75, speed: 0.23, offset: 2.8, y: 0.9, z: -0.7 },
  ] as const;

  const satelliteGeo = new THREE.SphereGeometry(
    1,
    isSoftwareGl ? 14 : isMobile ? 18 : 26,
    isSoftwareGl ? 14 : isMobile ? 18 : 26
  );
  disposables.push(satelliteGeo);

  const satelliteOrbs: SatelliteOrb[] = SATELLITE_SPECS.map((spec, idx) => {
    const mat = new THREE.MeshPhysicalMaterial({
      color: spec.color,
      emissive: new THREE.Color(spec.emissive),
      emissiveIntensity: 0.45,
      roughness: 0.07,
      metalness: 0.12,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      sheen: 0.9,
      sheenColor: new THREE.Color(0xffc66d),
      transmission: isSoftwareGl || isMobile || idx > 2 ? 0 : 0.48,
      thickness: 0.85,
      ior: 1.42,
      transparent: true,
      opacity: isSoftwareGl || isMobile ? 0.64 : 0.78,
    });
    const mesh = new THREE.Mesh(satelliteGeo, mat);
    mesh.scale.setScalar(spec.r);
    scene.add(mesh);
    disposables.push(mat);
    return {
      mesh,
      mat,
      baseRadius: spec.orbitR,
      orbitSpeed: spec.speed,
      angleOffset: spec.offset,
      baseY: spec.y,
      baseZ: spec.z,
      floatSpeed: 0.45 + idx * 0.12,
      scale: spec.r,
    };
  });

  // ---------------------------------------------------------------------------
  // Animated Cosmic Constellations & Deep Starfield
  // ---------------------------------------------------------------------------
  interface ConstellationNode {
    bx: number;
    by: number;
    bz: number;
    phase: number;
  }

  const constellationNodes: ConstellationNode[] = [
    { bx: -5.4, by: 2.7, bz: -4.2, phase: 0.1 },
    { bx: -4.1, by: 3.1, bz: -4.6, phase: 0.7 },
    { bx: -3.0, by: 2.2, bz: -4.3, phase: 1.3 },
    { bx: -2.2, by: 2.9, bz: -5.0, phase: 1.9 },
    { bx: -4.5, by: 1.6, bz: -4.4, phase: 2.4 },
    { bx: 3.1, by: 2.8, bz: -4.5, phase: 0.4 },
    { bx: 4.3, by: 3.3, bz: -4.9, phase: 1.1 },
    { bx: 5.5, by: 2.4, bz: -4.4, phase: 1.7 },
    { bx: 4.6, by: 1.5, bz: -4.8, phase: 2.2 },
    { bx: 6.1, by: 1.2, bz: -5.2, phase: 2.9 },
    { bx: -4.8, by: -2.3, bz: -4.7, phase: 0.9 },
    { bx: -3.2, by: -2.8, bz: -4.4, phase: 1.5 },
    { bx: -1.9, by: -2.1, bz: -5.1, phase: 2.1 },
    { bx: 2.5, by: -2.4, bz: -4.6, phase: 0.3 },
    { bx: 4.0, by: -2.9, bz: -4.9, phase: 1.4 },
    { bx: 5.2, by: -2.0, bz: -4.5, phase: 2.6 },
  ];

  const constellationEdgePairs: Array<[number, number]> = [
    [0, 1], [1, 2], [2, 3], [0, 4], [4, 2],
    [5, 6], [6, 7], [7, 8], [8, 5], [7, 9],
    [10, 11], [11, 12],
    [13, 14], [14, 15],
  ];

  const cNodePositions = new Float32Array(constellationNodes.length * 3);
  const cNodeColors = new Float32Array(constellationNodes.length * 3);
  const CONSTELLATION_HEXES = [0xffc66d, 0xfff8fc, 0xf044a7, 0xe9d5ff] as const;
  for (let i = 0; i < constellationNodes.length; i++) {
    cNodePositions[i * 3] = constellationNodes[i].bx;
    cNodePositions[i * 3 + 1] = constellationNodes[i].by;
    cNodePositions[i * 3 + 2] = constellationNodes[i].bz;
    _color.setHex(CONSTELLATION_HEXES[i % CONSTELLATION_HEXES.length]);
    cNodeColors[i * 3] = _color.r;
    cNodeColors[i * 3 + 1] = _color.g;
    cNodeColors[i * 3 + 2] = _color.b;
  }

  const cNodeGeo = new THREE.BufferGeometry();
  const cNodePosAttr = new THREE.BufferAttribute(cNodePositions, 3);
  cNodeGeo.setAttribute('position', cNodePosAttr);
  cNodeGeo.setAttribute('color', new THREE.BufferAttribute(cNodeColors, 3));

  const cEdgePositions = new Float32Array(constellationEdgePairs.length * 2 * 3);
  const cEdgeGeo = new THREE.BufferGeometry();
  const cEdgePosAttr = new THREE.BufferAttribute(cEdgePositions, 3);
  cEdgeGeo.setAttribute('position', cEdgePosAttr);

  const cEdgeMat = new THREE.LineBasicMaterial({
    color: 0xffc66d,
    transparent: true,
    opacity: 0.28,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const constellationLines = new THREE.LineSegments(cEdgeGeo, cEdgeMat);
  constellationLines.frustumCulled = false;
  scene.add(constellationLines);
  disposables.push(cEdgeGeo, cEdgeMat);

  const starCount = isMobile ? 140 : 420;
  const starPositions = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    starPositions[i * 3] = (((i * 73) % 100) / 100 - 0.5) * 34;
    starPositions[i * 3 + 1] = (((i * 41) % 100) / 100 - 0.5) * 22;
    starPositions[i * 3 + 2] = -3.5 - ((i * 19) % 100) * 0.13;
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
  const starMat = new THREE.PointsMaterial({
    size: 0.08,
    map: spriteTex,
    color: 0xe9d5ff,
    transparent: true,
    opacity: 0.44,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const starField = new THREE.Points(starGeo, starMat);
  scene.add(starField);
  disposables.push(starGeo, starMat);

  const cNodeMat = new THREE.PointsMaterial({
    size: isMobile ? 0.22 : 0.26,
    map: spriteTex,
    vertexColors: true,
    transparent: true,
    opacity: 0.85,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    sizeAttenuation: true,
  });
  const constellationStars = new THREE.Points(cNodeGeo, cNodeMat);
  constellationStars.frustumCulled = false;
  scene.add(constellationStars);
  disposables.push(cNodeGeo, cNodeMat);

  let currentScroll = 0;
  let currentWidth = 1280;
  let smoothBass = 0;
  let smoothMid = 0;
  let smoothTreble = 0;
  let smoothEnergy = 0;
  let isSphereHovered = false;
  let hoverIntensity = 0;
  let burstAge = 99;
  let themeIndex = 0;

  const checkHeroSphereHover = (ndcX: number, ndcY: number): boolean => {
    _ndc.set(ndcX, ndcY);
    _raycaster.setFromCamera(_ndc, camera);
    const hits = _raycaster.intersectObject(liquidGlassMesh, false);
    isSphereHovered = hits.length > 0;
    return isSphereHovered;
  };

  const triggerSphereBurst = (ndcX?: number, ndcY?: number) => {
    if (typeof ndcX === 'number' && typeof ndcY === 'number') {
      _ndc.set(ndcX, ndcY);
    }
    burstAge = 0;
    themeIndex = (themeIndex + 1) % SPHERE_AURORA_THEMES.length;
  };

  const update = (
    elapsed: number,
    delta: number,
    scrollProgress: number,
    pointer: UniversePointerState,
    audio: AudioMetrics,
    reducedMotion: boolean
  ) => {
    const dt = Math.min(Math.max(delta, 0.001), 0.1);
    const activeTime = reducedMotion ? 1.5 : elapsed;

    const dampSpeed = reducedMotion ? 20 : 4.5;
    pointer.currentX = THREE.MathUtils.damp(pointer.currentX, pointer.targetX, dampSpeed, dt);
    pointer.currentY = THREE.MathUtils.damp(pointer.currentY, pointer.targetY, dampSpeed, dt);
    currentScroll = THREE.MathUtils.damp(currentScroll, scrollProgress, 4.8, dt);
    hoverIntensity = THREE.MathUtils.damp(hoverIntensity, isSphereHovered ? 1 : 0, 7.5, dt);

    // Smooth color interpolation across Cosmic Aurora sphere themes on click
    const activeTheme = SPHERE_AURORA_THEMES[themeIndex];
    _targetGlassColor.setHex(activeTheme.glass);
    _targetEmissiveColor.setHex(activeTheme.emissive);
    _targetCoreColor.setHex(activeTheme.core);
    const colorLerpFactor = reducedMotion ? 1 : Math.min(1, dt * 3.4);
    liquidGlassMat.color.lerp(_targetGlassColor, colorLerpFactor);
    liquidGlassMat.emissive.lerp(_targetEmissiveColor, colorLerpFactor);
    coreMat.color.lerp(_targetCoreColor, colorLerpFactor);
    coreMat.emissive.lerp(_targetEmissiveColor, colorLerpFactor);
    _color.setHex(activeTheme.ring);
    ringMatA.color.lerp(_color, colorLerpFactor);
    ringMatA.emissive.lerp(_color, colorLerpFactor);

    // Expanding burst ring update
    if (burstAge < 2.2) {
      burstAge += dt;
      const t = Math.min(1, burstAge / 1.85);
      const easeOut = 1 - Math.pow(1 - t, 3);
      const radius = 1.2 + easeOut * 4.4;
      const ox = primaryEnergyGroup.position.x;
      const oy = primaryEnergyGroup.position.y;
      for (let i = 0; i < burstCount; i++) {
        const wobble = Math.sin(i * 1.7 + burstAge * 4) * 0.16;
        burstPositions[i * 3] = ox + burstDirs[i * 3] * (radius + wobble);
        burstPositions[i * 3 + 1] = oy + burstDirs[i * 3 + 1] * (radius + wobble);
        burstPositions[i * 3 + 2] = burstDirs[i * 3 + 2] * (radius + wobble) * 0.75;
      }
      burstPosAttr.needsUpdate = true;
      burstMat.opacity = Math.max(0, (1 - t) * 0.95);
    } else {
      burstMat.opacity = 0;
    }

    const procBass = reducedMotion ? 0.05 : 0.08 + Math.sin(activeTime * 0.72) * 0.05;
    const procMid = reducedMotion ? 0.05 : 0.09 + Math.cos(activeTime * 0.95) * 0.05;
    const procTreble = reducedMotion ? 0.04 : 0.07 + Math.sin(activeTime * 1.35) * 0.04;
    const procEnergy = (procBass + procMid + procTreble) / 3;

    const targetBass = audio.active ? audio.bass : procBass;
    const targetMid = audio.active ? audio.mid : procMid;
    const targetTreble = audio.active ? audio.treble : procTreble;
    const targetEnergy = audio.active ? audio.energy : procEnergy;

    smoothBass = THREE.MathUtils.damp(smoothBass, targetBass, 8.5, dt);
    smoothMid = THREE.MathUtils.damp(smoothMid, targetMid, 8.5, dt);
    smoothTreble = THREE.MathUtils.damp(smoothTreble, targetTreble, 9.0, dt);
    smoothEnergy = THREE.MathUtils.damp(smoothEnergy, targetEnergy, 8.0, dt);

    const pulse = pointer.pulseStrength;
    const isNarrow = currentWidth < 768;

    const heroWeight = Math.max(0, 1 - currentScroll * 6.5);
    const ch1WaveWeight = smoothWindow(currentScroll, 0.07, 0.19, 0.32);
    const ch2GatherWeight = smoothWindow(currentScroll, 0.21, 0.34, 0.47);
    const ch3TwoFormsWeight = smoothWindow(currentScroll, 0.36, 0.49, 0.63);
    const ch4GlassSpaceWeight = smoothWindow(currentScroll, 0.51, 0.65, 0.8);

    // Slow camera orbit & pointer parallax
    const camDriftX = Math.sin(activeTime * 0.24) * 0.24 + pointer.currentX * 0.44;
    const camDriftY = Math.cos(activeTime * 0.2) * 0.16 + pointer.currentY * 0.3;
    const targetCamZ = (isNarrow ? 11.8 : 10.4) - Math.sin(currentScroll * Math.PI) * 1.15;

    camera.position.x = THREE.MathUtils.damp(camera.position.x, camDriftX, 3.6, dt);
    camera.position.y = THREE.MathUtils.damp(camera.position.y, camDriftY, 3.6, dt);
    camera.position.z = THREE.MathUtils.damp(camera.position.z, targetCamZ, 3.6, dt);
    camera.lookAt(pointer.currentX * 0.16, pointer.currentY * 0.12, 0);

    pointerSpotlight.position.set(pointer.currentX * 5.2, pointer.currentY * 3.1, 2.5);
    pointerSpotlight.intensity =
      6.4 + pulse * 5.4 + hoverIntensity * 3.2 + smoothEnergy * 3.8;

    const desktopRightHero = isNarrow ? 0 : 2.85 * heroWeight;
    const ch1Shift = isNarrow ? 0 : 1.75 * ch1WaveWeight;
    const ch2Shift = isNarrow ? 0 : -1.75 * ch2GatherWeight;
    const ch3LeftShift = (isNarrow ? -1.15 : -2.25) * ch3TwoFormsWeight;
    const ch4GlassShift = isNarrow ? 0 : 1.8 * ch4GlassSpaceWeight;
    const primaryTargetX = desktopRightHero + ch1Shift + ch2Shift + ch3LeftShift + ch4GlassShift;
    const primaryTargetY =
      (isNarrow ? 1.15 * heroWeight : 0.15) + Math.sin(activeTime * 0.6) * 0.14;

    primaryEnergyGroup.position.x = THREE.MathUtils.damp(
      primaryEnergyGroup.position.x,
      primaryTargetX + pointer.currentX * 0.18,
      3.8,
      dt
    );
    primaryEnergyGroup.position.y = THREE.MathUtils.damp(
      primaryEnergyGroup.position.y,
      primaryTargetY + pointer.currentY * 0.14,
      3.8,
      dt
    );

    const sphereScaleBase =
      (isNarrow ? 0.72 : 1.0) *
      (1 +
        ch4GlassSpaceWeight * 0.18 -
        ch3TwoFormsWeight * 0.16 +
        pulse * 0.11 +
        hoverIntensity * 0.05 +
        smoothBass * 0.12);
    primaryEnergyGroup.scale.setScalar(sphereScaleBase);

    glassUniforms.uTime.value = activeTime;
    glassUniforms.uPulse.value = pulse + smoothEnergy * 0.75;
    glassUniforms.uHover.value = hoverIntensity;
    liquidGlassMesh.rotation.y = activeTime * 0.22 + pointer.currentX * 0.3;
    liquidGlassMesh.rotation.x = Math.sin(activeTime * 0.32) * 0.22;
    liquidGlassMat.emissiveIntensity =
      0.56 + pulse * 0.5 + hoverIntensity * 0.38 + ch4GlassSpaceWeight * 0.24 + smoothEnergy * 0.65;

    innerCoreMesh.scale.setScalar(
      0.92 +
        Math.sin(activeTime * 1.45) * 0.08 +
        pulse * 0.2 +
        hoverIntensity * 0.1 +
        smoothBass * 0.24
    );
    coreMat.emissiveIntensity =
      1.75 +
      Math.sin(activeTime * 1.4) * 0.22 +
      pulse * 0.9 +
      hoverIntensity * 0.45 +
      smoothEnergy * 1.2;

    orbitalRingA.scale.setScalar(1 + smoothEnergy * 0.15 + hoverIntensity * 0.08);
    orbitalRingA.rotation.z = activeTime * (0.25 + smoothMid * 0.2 + hoverIntensity * 0.15);
    orbitalRingA.rotation.y = activeTime * 0.18 + pointer.currentX * 0.25;
    ringMatA.emissiveIntensity = 0.58 + smoothEnergy * 0.8 + hoverIntensity * 0.4;

    orbitalRingB.scale.setScalar(1 + smoothTreble * 0.16 + hoverIntensity * 0.06);
    orbitalRingB.rotation.x = -activeTime * (0.21 + smoothTreble * 0.2);
    orbitalRingB.rotation.z = activeTime * 0.15 + pointer.currentY * 0.2;
    ringMatB.emissiveIntensity = 0.52 + smoothTreble * 0.85;

    geometricCrown.rotation.y = -activeTime * 0.09;
    geometricCrown.rotation.x = Math.sin(activeTime * 0.2) * 0.18;
    crownMat.opacity = 0.15 + hoverIntensity * 0.16 + smoothEnergy * 0.18;

    primaryAuraSprite.position.copy(primaryEnergyGroup.position);
    primaryAuraSprite.position.z = -1.2;
    const auraScale =
      (isNarrow ? 5.8 : 8.2) * (1 + pulse * 0.28 + hoverIntensity * 0.14 + smoothEnergy * 0.32);
    primaryAuraSprite.scale.set(auraScale, auraScale, 1);
    primaryAuraMat.opacity = Math.min(1, 0.82 + hoverIntensity * 0.12 + smoothEnergy * 0.28);

    const companionVis = Math.min(1, ch3TwoFormsWeight * 1.35 + (1 - heroWeight) * 0.15);
    const companionTargetX =
      (isNarrow ? 1.15 : 2.25) * ch3TwoFormsWeight + (1 - ch3TwoFormsWeight) * 3.7;
    const companionTargetY = Math.cos(activeTime * 0.58) * 0.22 - 0.1;
    companionGroup.position.x = THREE.MathUtils.damp(
      companionGroup.position.x,
      companionTargetX - pointer.currentX * 0.14,
      3.5,
      dt
    );
    companionGroup.position.y = THREE.MathUtils.damp(
      companionGroup.position.y,
      companionTargetY,
      3.5,
      dt
    );
    companionGroup.scale.setScalar(
      (isNarrow ? 0.68 : 0.94) * (0.65 + companionVis * 0.35 + smoothTreble * 0.1)
    );
    companionMesh.rotation.y = -activeTime * 0.28;
    companionMat.emissiveIntensity = 0.62 + smoothTreble * 0.7;
    companionMat.opacity = Math.min(0.86, ch3TwoFormsWeight * 0.86 + 0.04);
    companionCoreMat.opacity = Math.min(0.9, ch3TwoFormsWeight * 0.9);
    companionCoreMat.emissiveIntensity = 1.45 + smoothTreble * 0.9;

    secondaryAuraSprite.position.copy(companionGroup.position);
    secondaryAuraSprite.position.z = -1.3;
    secondaryAuraMat.opacity = 0.2 + ch3TwoFormsWeight * 0.58 + pulse * 0.2 + smoothTreble * 0.25;

    const originX = primaryEnergyGroup.position.x;
    const originY = primaryEnergyGroup.position.y;
    const glassSpreadBoost = 1 + ch4GlassSpaceWeight * 0.55 + smoothTreble * 0.22;
    for (let i = 0; i < glassShardCount; i++) {
      const a = shardAngles[i] + activeTime * (0.14 + (i % 5) * 0.03 + smoothTreble * 0.12);
      const r = shardRadii[i] * (isNarrow ? 0.72 : 1.0) * glassSpreadBoost;
      const sx = originX + Math.cos(a) * r + pointer.currentX * 0.25;
      const sy =
        originY +
        shardHeights[i] * (0.7 + ch4GlassSpaceWeight * 0.45) +
        Math.sin(activeTime * 0.75 + i) * (0.28 + smoothMid * 0.32);
      const sz = Math.sin(a) * r * 0.75 - 0.6;
      _dummy.position.set(sx, sy, sz);
      _dummy.rotation.set(activeTime * 0.4 + i, activeTime * 0.55 + i * 0.5, 0);
      const s = shardScales[i] * (0.85 + ch4GlassSpaceWeight * 0.45 + smoothEnergy * 0.28);
      _dummy.scale.setScalar(s);
      _dummy.updateMatrix();
      glassShardsInstanced.setMatrixAt(i, _dummy.matrix);
    }
    glassShardsInstanced.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < soundRingCount; i++) {
      const cycle =
        ((activeTime * (0.26 + pulse * 0.16 + hoverIntensity * 0.14 + smoothEnergy * 0.24) +
          i / soundRingCount) %
          1 +
          1) %
        1;
      const ringRadius =
        1.18 +
        cycle * (isNarrow ? 2.8 : 4.6) +
        ch1WaveWeight * 1.35 +
        hoverIntensity * 0.55 +
        smoothEnergy * 1.2;
      _dummy.position.set(originX, originY, -0.4 - cycle * 1.6);
      _dummy.rotation.set(
        Math.sin(activeTime * 0.35 + i) * 0.18 + pointer.currentY * 0.12,
        Math.cos(activeTime * 0.28 + i) * 0.22 + pointer.currentX * 0.12,
        0
      );
      const thicknessScale = Math.max(
        0.01,
        (1 - cycle) *
          (1 + ch1WaveWeight * 0.5 + pulse * 0.45 + hoverIntensity * 0.35 + smoothEnergy * 0.68)
      );
      _dummy.scale.set(ringRadius, ringRadius, thicknessScale);
      _dummy.updateMatrix();
      soundRingsInstanced.setMatrixAt(i, _dummy.matrix);
    }
    soundRingsInstanced.instanceMatrix.needsUpdate = true;
    soundRingMat.opacity =
      0.26 + ch1WaveWeight * 0.26 + pulse * 0.24 + hoverIntensity * 0.18 + smoothEnergy * 0.36;

    const ax = primaryEnergyGroup.position.x;
    const ay = primaryEnergyGroup.position.y;
    const bx = companionGroup.position.x;
    const by = companionGroup.position.y;
    const ribbonVis =
      0.2 + heroWeight * 0.22 + ch1WaveWeight * 0.36 + ch3TwoFormsWeight * 0.56 + smoothMid * 0.36;
    ribbonA.mat.opacity = Math.min(0.92, ribbonVis);
    ribbonB.mat.opacity = Math.min(0.86, ribbonVis * 0.9);
    ribbonC.mat.opacity = Math.min(0.76, ribbonVis * 0.76);

    const wideSpan = isNarrow ? 3.8 : 6.4;
    const bridgeMix = ch3TwoFormsWeight;

    for (let i = 0; i < bridgeSegments; i++) {
      const t = i / (bridgeSegments - 1);
      const env = Math.sin(t * Math.PI);

      const wideX = (t - 0.5) * 2 * wideSpan;
      const wideY = originY * 0.35;
      const orbX = THREE.MathUtils.lerp(ax, bx, t);
      const orbY = THREE.MathUtils.lerp(ay, by, t);

      const lx = THREE.MathUtils.lerp(wideX, orbX, bridgeMix);
      const ly = THREE.MathUtils.lerp(wideY, orbY, bridgeMix);

      const ampScale =
        0.36 +
        ch1WaveWeight * 0.38 +
        bridgeMix * 0.34 +
        hoverIntensity * 0.2 +
        smoothMid * 0.7 +
        pulse * 0.35;
      const wave1 = Math.sin(t * 13.0 - activeTime * (2.8 + smoothEnergy * 2.4)) * env * ampScale;
      const wave2 =
        Math.cos(t * 10.5 + activeTime * (2.4 + smoothTreble * 2.2)) * env * ampScale * 0.85;
      const wave3 =
        Math.sin(t * 17.0 - activeTime * (3.4 + smoothBass * 2.0)) * env * ampScale * 0.62;

      ribbonA.pos[i * 3] = lx;
      ribbonA.pos[i * 3 + 1] = ly + wave1;
      ribbonA.pos[i * 3 + 2] = Math.sin(t * Math.PI * 2 + activeTime) * 0.35;

      ribbonB.pos[i * 3] = lx;
      ribbonB.pos[i * 3 + 1] = ly + wave2;
      ribbonB.pos[i * 3 + 2] = -Math.sin(t * Math.PI * 2 + activeTime) * 0.35;

      ribbonC.pos[i * 3] = lx;
      ribbonC.pos[i * 3 + 1] = ly + wave3;
      ribbonC.pos[i * 3 + 2] = Math.cos(t * Math.PI * 3 - activeTime) * 0.42;
    }
    ribbonA.geo.attributes.position.needsUpdate = true;
    ribbonB.geo.attributes.position.needsUpdate = true;
    ribbonC.geo.attributes.position.needsUpdate = true;

    const ptrX = pointer.currentX * 5.0;
    const ptrY = pointer.currentY * 3.0;
    for (let i = 0; i < particleCount; i++) {
      const band = pBandKind[i];
      const freqBoost = band === 0 ? smoothBass : band === 2 ? smoothTreble : smoothMid;

      const angle = pAngles[i] + activeTime * pSpeeds[i] * (0.35 + freqBoost * 0.48);
      const tilt = pTilts[i];
      const baseR =
        pRadii[i] * (isNarrow ? 0.78 : 1.0) * (1 + freqBoost * 0.24 + hoverIntensity * 0.08);
      const phase = pPhases[i];

      const ox = originX + Math.sin(tilt) * Math.cos(angle) * baseR;
      const oy =
        originY + Math.cos(tilt) * baseR * 0.82 + Math.sin(activeTime + phase) * freqBoost * 0.28;
      const oz = Math.sin(tilt) * Math.sin(angle) * baseR;

      const waveSpanX = (i / particleCount - 0.5) * (isNarrow ? 7.5 : 13.5);
      const waveHeightY =
        Math.sin(waveSpanX * 1.15 - activeTime * 1.9 + phase) *
        (0.95 + pulse * 0.65 + smoothEnergy * 0.85);
      const waveDepthZ = Math.cos(waveSpanX * 0.9 + activeTime * 1.1) * 1.4;

      const ringIdx = i % 3;
      const latR = (1.65 + ringIdx * 0.56) * (isNarrow ? 0.78 : 1.0) * (1 + smoothBass * 0.14);
      const cx = originX + Math.cos(angle * 1.6 + ringIdx) * latR;
      const cy =
        originY + Math.sin(angle * 1.6 + ringIdx) * latR * 0.72 + Math.sin(phase + activeTime) * 0.2;
      const cz = Math.sin(angle * 2.4 + activeTime * 0.6) * 0.85;

      const isWarmCluster = band > 0;
      const clusterCx = isWarmCluster ? bx : ax;
      const clusterCy = isWarmCluster ? by : ay;
      const clusterR = (1.15 + (i % 7) * 0.14) * (1 + freqBoost * 0.2);
      const hx = clusterCx + Math.sin(tilt) * Math.cos(angle * 1.2) * clusterR;
      const hy = clusterCy + Math.cos(tilt) * clusterR * 0.85;
      const hz = Math.sin(tilt) * Math.sin(angle * 1.2) * clusterR;

      const baseWeightSum = Math.max(
        0.001,
        heroWeight + ch1WaveWeight + ch2GatherWeight + ch3TwoFormsWeight + ch4GlassSpaceWeight + 0.35
      );
      let px =
        (ox * (heroWeight + ch4GlassSpaceWeight + 0.35) +
          waveSpanX * ch1WaveWeight +
          cx * ch2GatherWeight +
          hx * ch3TwoFormsWeight) /
        baseWeightSum;
      let py =
        (oy * (heroWeight + ch4GlassSpaceWeight + 0.35) +
          waveHeightY * ch1WaveWeight +
          cy * ch2GatherWeight +
          hy * ch3TwoFormsWeight) /
        baseWeightSum;
      let pz =
        (oz * (heroWeight + ch4GlassSpaceWeight + 0.35) +
          waveDepthZ * ch1WaveWeight +
          cz * ch2GatherWeight +
          hz * ch3TwoFormsWeight) /
        baseWeightSum;

      const dx = px - ptrX;
      const dy = py - ptrY;
      const distSq = dx * dx + dy * dy;
      if (distSq < 8.5 && distSq > 0.002) {
        const push = (1 - distSq / 8.5) * (0.42 + pulse * 0.95);
        const inv = 1 / Math.sqrt(distSq);
        px += dx * inv * push;
        py += dy * inv * push;
        pz += push * 0.45;
      }

      particlePositions[i * 3] = px;
      particlePositions[i * 3 + 1] = py;
      particlePositions[i * 3 + 2] = pz;
    }
    particlePosAttr.needsUpdate = true;
    particleMat.size = (isMobile ? 0.14 : 0.115) + smoothEnergy * 0.045;

    latticeMat.opacity = Math.min(0.45, ch2GatherWeight * 0.45 + smoothMid * 0.12 * ch2GatherWeight);
    if (latticeMat.opacity > 0.01) {
      for (let e = 0; e < latticeEdgeCount; e++) {
        const i1 = (e * 3) % particleCount;
        const i2 = (i1 + 11) % particleCount;
        const base = e * 6;
        latticePositions[base] = particlePositions[i1 * 3];
        latticePositions[base + 1] = particlePositions[i1 * 3 + 1];
        latticePositions[base + 2] = particlePositions[i1 * 3 + 2];
        latticePositions[base + 3] = particlePositions[i2 * 3];
        latticePositions[base + 4] = particlePositions[i2 * 3 + 1];
        latticePositions[base + 5] = particlePositions[i2 * 3 + 2];
      }
      latticePosAttr.needsUpdate = true;
    }

    for (let i = 0; i < satelliteOrbs.length; i++) {
      const orb = satelliteOrbs[i];
      const angle = orb.angleOffset + activeTime * orb.orbitSpeed + currentScroll * 1.4;
      const orbR = orb.baseRadius * (isNarrow ? 0.72 : 1.0) * (1 + smoothEnergy * 0.08);
      const tx = Math.cos(angle) * orbR + pointer.currentX * (0.28 + i * 0.05);
      const ty =
        orb.baseY +
        Math.sin(activeTime * orb.floatSpeed + orb.angleOffset) * 0.42 +
        pointer.currentY * 0.22 -
        currentScroll * 0.35;
      const tz = orb.baseZ + Math.sin(angle * 0.7) * 0.65;

      orb.mesh.position.x = THREE.MathUtils.damp(orb.mesh.position.x, tx, 3.2, dt);
      orb.mesh.position.y = THREE.MathUtils.damp(orb.mesh.position.y, ty, 3.2, dt);
      orb.mesh.position.z = THREE.MathUtils.damp(orb.mesh.position.z, tz, 3.2, dt);
      orb.mesh.rotation.y = activeTime * 0.25 + i;
      orb.mesh.rotation.x = activeTime * 0.16;
      const orbPulseScale = orb.scale * (1 + smoothTreble * 0.14 + pulse * 0.08);
      orb.mesh.scale.setScalar(orbPulseScale);
      orb.mat.emissiveIntensity = 0.38 + smoothEnergy * 0.48 + pulse * 0.22;
    }

    for (let i = 0; i < constellationNodes.length; i++) {
      const node = constellationNodes[i];
      const swayX = Math.sin(activeTime * 0.28 + node.phase) * 0.12 + pointer.currentX * 0.24;
      const swayY = Math.cos(activeTime * 0.24 + node.phase) * 0.1 + pointer.currentY * 0.18;
      cNodePositions[i * 3] = node.bx * (isNarrow ? 0.72 : 1.0) + swayX;
      cNodePositions[i * 3 + 1] = node.by + swayY;
      cNodePositions[i * 3 + 2] = node.bz;
    }
    cNodePosAttr.needsUpdate = true;
    cNodeMat.opacity = 0.68 + Math.sin(activeTime * 0.9) * 0.14 + smoothTreble * 0.22;
    cNodeMat.size = (isMobile ? 0.2 : 0.24) + smoothTreble * 0.05;

    for (let e = 0; e < constellationEdgePairs.length; e++) {
      const [aIdx, bIdx] = constellationEdgePairs[e];
      const base = e * 6;
      cEdgePositions[base] = cNodePositions[aIdx * 3];
      cEdgePositions[base + 1] = cNodePositions[aIdx * 3 + 1];
      cEdgePositions[base + 2] = cNodePositions[aIdx * 3 + 2];
      cEdgePositions[base + 3] = cNodePositions[bIdx * 3];
      cEdgePositions[base + 4] = cNodePositions[bIdx * 3 + 1];
      cEdgePositions[base + 5] = cNodePositions[bIdx * 3 + 2];
    }
    cEdgePosAttr.needsUpdate = true;
    cEdgeMat.opacity = 0.18 + Math.sin(activeTime * 0.7) * 0.06 + smoothMid * 0.18 + pulse * 0.12;

    starField.rotation.y = activeTime * 0.015;
  };

  const setVisualOptions = (opts: { disableParticles: boolean; simplifiedMode: boolean }) => {
    const showParticles = !opts.disableParticles && !opts.simplifiedMode;
    particleCloud.visible = showParticles;
    burstPoints.visible = showParticles;
    starField.visible = !opts.disableParticles;
    glassShardsInstanced.visible = !opts.disableParticles && !opts.simplifiedMode;

    soundRingsInstanced.visible = !opts.simplifiedMode;
    latticeLines.visible = !opts.simplifiedMode;
    secondaryAuraSprite.visible = !opts.simplifiedMode;
    ribbonB.mat.visible = !opts.simplifiedMode;
    ribbonC.mat.visible = !opts.simplifiedMode;
  };

  const resize = (width: number, height: number) => {
    currentWidth = width;
    camera.aspect = width / Math.max(height, 1);
    camera.updateProjectionMatrix();
  };

  const dispose = () => {
    for (const resource of disposables) {
      resource.dispose();
    }
  };

  return {
    scene,
    camera,
    checkHeroSphereHover,
    triggerSphereBurst,
    setVisualOptions,
    update,
    resize,
    dispose,
  };
}

