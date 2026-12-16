import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createSoftGlowSpriteTexture, ViewportSceneController } from './sharedThreeUtils';

export interface LetItOutController extends ViewportSceneController {
  pulseInk: () => void;
}

export function createLetItOutScene(
  renderer: THREE.WebGLRenderer,
  options: { isSoftwareGl: boolean; isMobile: boolean }
): LetItOutController {
  const { isSoftwareGl, isMobile } = options;
  const disposables: Array<{ dispose: () => void }> = [];

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, 4 / 3, 0.1, 50);
  camera.position.set(0, 0.65, 6.2);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04);
  scene.environment = envTex.texture;
  scene.environmentIntensity = 0.5;
  pmrem.dispose();
  disposables.push(envTex);

  const hemi = new THREE.HemisphereLight(0xf044a7, 0x130b26, 0.95);
  scene.add(hemi);

  const goldKey = new THREE.DirectionalLight(0xffc66d, 2.3);
  goldKey.position.set(3.5, 4.5, 4.5);
  scene.add(goldKey);

  const violetFill = new THREE.PointLight(0x8b5cf6, 6.5, 16, 1.3);
  violetFill.position.set(-3.2, 1.5, 2.5);
  scene.add(violetFill);

  const notebookGroup = new THREE.Group();
  notebookGroup.rotation.set(-0.32, -0.24, 0.08);
  scene.add(notebookGroup);

  // Translucent back cover & glass page stack
  const coverGeo = new THREE.BoxGeometry(2.35, 3.05, 0.06);
  const coverMat = new THREE.MeshPhysicalMaterial({
    color: 0x3b0764,
    emissive: new THREE.Color(0x8b5cf6),
    emissiveIntensity: 0.32,
    roughness: 0.14,
    metalness: 0.12,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.72,
  });
  const backCover = new THREE.Mesh(coverGeo, coverMat);
  backCover.position.z = -0.09;
  notebookGroup.add(backCover);
  disposables.push(coverGeo, coverMat);

  // Frosted luminous glass page
  const pageGeo = new THREE.BoxGeometry(2.22, 2.9, 0.08);
  const pageMat = new THREE.MeshPhysicalMaterial({
    color: 0xe9d5ff,
    emissive: new THREE.Color(0xf044a7),
    emissiveIntensity: 0.24,
    roughness: 0.08,
    clearcoat: 1.0,
    sheen: 0.9,
    sheenColor: new THREE.Color(0xffc66d),
    transparent: true,
    opacity: 0.52,
  });
  const glassPage = new THREE.Mesh(pageGeo, pageMat);
  glassPage.position.set(0.03, 0, 0.01);
  notebookGroup.add(glassPage);
  disposables.push(pageGeo, pageMat);

  // Golden spiral binding rings
  const ringGeo = new THREE.TorusGeometry(0.11, 0.016, 8, 24);
  const ringMat = new THREE.MeshStandardMaterial({
    color: 0xffc66d,
    emissive: new THREE.Color(0xff795c),
    emissiveIntensity: 0.68,
    metalness: 0.75,
    roughness: 0.22,
  });
  disposables.push(ringGeo, ringMat);
  for (let i = 0; i < 8; i++) {
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.position.set(-1.14, -1.16 + i * 0.33, 0);
    ring.rotation.y = Math.PI * 0.5;
    notebookGroup.add(ring);
  }

  // Luminous ruled light lines etched onto the glass page
  const lineCount = 7;
  const rulePos = new Float32Array(lineCount * 2 * 3);
  for (let i = 0; i < lineCount; i++) {
    const y = 0.95 - i * 0.3;
    const base = i * 6;
    rulePos[base] = -0.82;
    rulePos[base + 1] = y;
    rulePos[base + 2] = 0.06;
    rulePos[base + 3] = 0.85;
    rulePos[base + 4] = y;
    rulePos[base + 5] = 0.06;
  }
  const ruleGeo = new THREE.BufferGeometry();
  ruleGeo.setAttribute('position', new THREE.BufferAttribute(rulePos, 3));
  const ruleMat = new THREE.LineBasicMaterial({
    color: 0xffc66d,
    transparent: true,
    opacity: 0.45,
    blending: THREE.AdditiveBlending,
  });
  const rules = new THREE.LineSegments(ruleGeo, ruleMat);
  notebookGroup.add(rules);
  disposables.push(ruleGeo, ruleMat);

  // 3D Floating Glass & Gold Pen
  const penGroup = new THREE.Group();
  const barrelGeo = new THREE.CylinderGeometry(0.045, 0.06, 1.55, 16);
  const barrelMat = new THREE.MeshPhysicalMaterial({
    color: 0xf044a7,
    emissive: new THREE.Color(0x8b5cf6),
    emissiveIntensity: 0.5,
    roughness: 0.08,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.88,
  });
  const barrel = new THREE.Mesh(barrelGeo, barrelMat);
  penGroup.add(barrel);

  const nibGeo = new THREE.ConeGeometry(0.045, 0.24, 16);
  const nibMat = new THREE.MeshStandardMaterial({
    color: 0xffc66d,
    emissive: new THREE.Color(0xffc66d),
    emissiveIntensity: 1.25,
    metalness: 0.8,
    roughness: 0.18,
  });
  const nib = new THREE.Mesh(nibGeo, nibMat);
  nib.position.y = -0.88;
  nib.rotation.x = Math.PI;
  penGroup.add(nib);

  penGroup.position.set(0.32, 0.15, 0.72);
  penGroup.rotation.set(0.25, 0.2, -0.58);
  notebookGroup.add(penGroup);
  disposables.push(barrelGeo, barrelMat, nibGeo, nibMat);

  // Animated Glowing Ink Particles
  const inkCount = isMobile ? 55 : isSoftwareGl ? 75 : 140;
  const inkPos = new Float32Array(inkCount * 3);
  const inkCol = new Float32Array(inkCount * 3);
  const inkOffsets = new Float32Array(inkCount);
  const INK_HEXES = [0xffc66d, 0xf044a7, 0xe9d5ff, 0xff795c] as const;
  const c = new THREE.Color();

  for (let i = 0; i < inkCount; i++) {
    inkOffsets[i] = (i / inkCount) * Math.PI * 2;
    c.setHex(INK_HEXES[i % INK_HEXES.length]);
    inkCol[i * 3] = c.r;
    inkCol[i * 3 + 1] = c.g;
    inkCol[i * 3 + 2] = c.b;
  }

  const inkGeo = new THREE.BufferGeometry();
  const inkPosAttr = new THREE.BufferAttribute(inkPos, 3);
  inkGeo.setAttribute('position', inkPosAttr);
  inkGeo.setAttribute('color', new THREE.BufferAttribute(inkCol, 3));

  const glowTex = createSoftGlowSpriteTexture();
  disposables.push(glowTex);

  const inkMat = new THREE.PointsMaterial({
    size: 0.14,
    map: glowTex,
    vertexColors: true,
    transparent: true,
    opacity: 0.88,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const inkPoints = new THREE.Points(inkGeo, inkMat);
  inkPoints.frustumCulled = false;
  scene.add(inkPoints);
  disposables.push(inkGeo, inkMat);

  // Soft aurora light wave behind notebook
  const waveSegs = 48;
  const wavePos = new Float32Array(waveSegs * 3);
  const waveGeo = new THREE.BufferGeometry();
  waveGeo.setAttribute('position', new THREE.BufferAttribute(wavePos, 3));
  const waveMat = new THREE.LineBasicMaterial({
    color: 0xf044a7,
    transparent: true,
    opacity: 0.42,
    blending: THREE.AdditiveBlending,
  });
  const waveLine = new THREE.Line(waveGeo, waveMat);
  scene.add(waveLine);
  disposables.push(waveGeo, waveMat);

  let inkPulse = 0;

  const pulseInk = () => {
    inkPulse = Math.min(1.3, inkPulse + 0.55);
  };

  const update = (
    elapsed: number,
    delta: number,
    pointer: { x: number; y: number },
    reducedMotion: boolean
  ) => {
    const dt = Math.min(Math.max(delta, 0.001), 0.1);
    const t = reducedMotion ? 0.5 : elapsed;

    inkPulse = THREE.MathUtils.damp(inkPulse, 0, 3.2, dt);

    notebookGroup.position.y = reducedMotion ? 0 : Math.sin(t * 0.85) * 0.12;
    notebookGroup.rotation.y = THREE.MathUtils.damp(
      notebookGroup.rotation.y,
      -0.24 + pointer.x * 0.22,
      4,
      dt
    );
    notebookGroup.rotation.x = THREE.MathUtils.damp(
      notebookGroup.rotation.x,
      -0.3 + pointer.y * 0.14,
      4,
      dt
    );

    // Pen gentle writing motion
    if (!reducedMotion) {
      penGroup.position.x = 0.15 + Math.sin(t * 1.45) * (0.48 + inkPulse * 0.18);
      penGroup.position.y = 0.05 + Math.cos(t * 0.9) * 0.34;
      penGroup.position.z = 0.72 + Math.sin(t * 2.2) * 0.06;
    }
    nibMat.emissiveIntensity = 1.2 + inkPulse * 1.6;
    pageMat.emissiveIntensity = 0.24 + inkPulse * 0.28;

    // Ink particles rising gently around the notebook & nib
    for (let i = 0; i < inkCount; i++) {
      const phase = inkOffsets[i];
      const angle = phase + t * (0.35 + (i % 4) * 0.08);
      const radius = 1.25 + ((i * 23) % 100) * 0.018 + inkPulse * 0.45;
      const lift = ((t * 0.4 + phase) % 3.4) - 1.7;
      inkPos[i * 3] = Math.cos(angle) * radius;
      inkPos[i * 3 + 1] = lift;
      inkPos[i * 3 + 2] = Math.sin(angle) * radius * 0.6 - 0.3;
    }
    inkPosAttr.needsUpdate = true;
    inkMat.size = 0.13 + inkPulse * 0.08;

    for (let i = 0; i < waveSegs; i++) {
      const u = i / (waveSegs - 1);
      const x = (u - 0.5) * 6.5;
      wavePos[i * 3] = x;
      wavePos[i * 3 + 1] = Math.sin(u * 10 - t * 2.1) * (0.35 + inkPulse * 0.35) - 0.8;
      wavePos[i * 3 + 2] = -1.2;
    }
    waveGeo.attributes.position.needsUpdate = true;
  };

  const resize = (width: number, height: number) => {
    camera.aspect = width / Math.max(height, 1);
    camera.updateProjectionMatrix();
  };

  const dispose = () => {
    for (const res of disposables) {
      res.dispose();
    }
  };

  return { scene, camera, pulseInk, update, resize, dispose };
}
