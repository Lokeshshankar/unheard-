import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  createAuraDiscTexture,
  createSoftGlowSpriteTexture,
  ViewportSceneController,
} from './sharedThreeUtils';

export interface QuietMomentController extends ViewportSceneController {
  setBreathState: (breathFactor: number, active: boolean) => void;
}

const _inhaleColor = new THREE.Color(0xf044a7);
const _exhaleColor = new THREE.Color(0x8b5cf6);
const _goldColor = new THREE.Color(0xffc66d);

export function createQuietMomentScene(
  renderer: THREE.WebGLRenderer,
  options: { isSoftwareGl: boolean; isMobile: boolean }
): QuietMomentController {
  const { isSoftwareGl, isMobile } = options;
  const disposables: Array<{ dispose: () => void }> = [];

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, 4 / 3, 0.1, 50);
  camera.position.set(0, 0, 6.2);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04);
  scene.environment = envTex.texture;
  scene.environmentIntensity = 0.52;
  pmrem.dispose();
  disposables.push(envTex);

  const hemi = new THREE.HemisphereLight(0xf044a7, 0x130b26, 0.96);
  scene.add(hemi);

  const goldKey = new THREE.DirectionalLight(0xffc66d, 2.2);
  goldKey.position.set(4, 4.5, 5);
  scene.add(goldKey);

  const breathPointLight = new THREE.PointLight(0xf044a7, 7.5, 16, 1.2);
  breathPointLight.position.set(0, 0, 2.2);
  scene.add(breathPointLight);

  // Translucent aurora glow disc behind breathing sphere
  const auraTex = createAuraDiscTexture(
    'rgba(240, 68, 167, 0.45)',
    'rgba(255, 198, 109, 0.18)'
  );
  disposables.push(auraTex);
  const auraMat = new THREE.SpriteMaterial({
    map: auraTex,
    transparent: true,
    opacity: 0.78,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const auraSprite = new THREE.Sprite(auraMat);
  auraSprite.scale.set(5.4, 5.4, 1);
  auraSprite.position.z = -1.1;
  scene.add(auraSprite);
  disposables.push(auraMat);

  // Giant translucent 3D breathing glass sphere
  const sphereGroup = new THREE.Group();
  scene.add(sphereGroup);

  const outerGeo = new THREE.SphereGeometry(1.18, isSoftwareGl ? 24 : 42, isSoftwareGl ? 24 : 42);
  const outerMat = new THREE.MeshPhysicalMaterial({
    color: 0x8b5cf6,
    emissive: new THREE.Color(0xf044a7),
    emissiveIntensity: 0.48,
    roughness: 0.06,
    metalness: 0.1,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    sheen: 0.95,
    sheenColor: new THREE.Color(0xffc66d),
    transparent: true,
    opacity: 0.78,
  });
  const outerSphere = new THREE.Mesh(outerGeo, outerMat);
  sphereGroup.add(outerSphere);
  disposables.push(outerGeo, outerMat);

  const innerGeo = new THREE.SphereGeometry(0.62, 24, 24);
  const innerMat = new THREE.MeshStandardMaterial({
    color: 0xffc66d,
    emissive: new THREE.Color(0xf044a7),
    emissiveIntensity: 1.35,
    transparent: true,
    opacity: 0.85,
  });
  const innerCore = new THREE.Mesh(innerGeo, innerMat);
  sphereGroup.add(innerCore);
  disposables.push(innerGeo, innerMat);

  // Expanding light rings
  const ringCount = 3;
  const rings: Array<{ mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial }> = [];
  const ringGeo = new THREE.TorusGeometry(1.36, 0.014, 10, 72);
  disposables.push(ringGeo);
  const RING_COLORS = [0xf044a7, 0xffc66d, 0x8b5cf6] as const;

  for (let i = 0; i < ringCount; i++) {
    const rMat = new THREE.MeshBasicMaterial({
      color: RING_COLORS[i],
      transparent: true,
      opacity: 0.5,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const rMesh = new THREE.Mesh(ringGeo, rMat);
    rMesh.rotation.set(0.35 + i * 0.4, i * 0.6, 0);
    scene.add(rMesh);
    rings.push({ mesh: rMesh, mat: rMat });
    disposables.push(rMat);
  }

  // Slow aurora ribbons
  const ribbonSegments = 56;
  const makeRibbon = (hex: number, opacity: number) => {
    const pos = new Float32Array(ribbonSegments * 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.LineBasicMaterial({
      color: hex,
      transparent: true,
      opacity,
      blending: THREE.AdditiveBlending,
    });
    const line = new THREE.Line(geo, mat);
    line.frustumCulled = false;
    scene.add(line);
    disposables.push(geo, mat);
    return { pos, geo };
  };
  const ribbonA = makeRibbon(0xf044a7, 0.45);
  const ribbonB = makeRibbon(0xffc66d, 0.38);

  // Calm floating particles
  const pCount = isMobile ? 65 : isSoftwareGl ? 85 : 170;
  const pPos = new Float32Array(pCount * 3);
  const pCol = new Float32Array(pCount * 3);
  const pPhase = new Float32Array(pCount);
  const P_HEXES = [0xffc66d, 0xf044a7, 0xe9d5ff] as const;
  const tmpColor = new THREE.Color();

  for (let i = 0; i < pCount; i++) {
    pPhase[i] = (i / pCount) * Math.PI * 2;
    tmpColor.setHex(P_HEXES[i % P_HEXES.length]);
    pCol[i * 3] = tmpColor.r;
    pCol[i * 3 + 1] = tmpColor.g;
    pCol[i * 3 + 2] = tmpColor.b;
  }

  const pGeo = new THREE.BufferGeometry();
  const pPosAttr = new THREE.BufferAttribute(pPos, 3);
  pGeo.setAttribute('position', pPosAttr);
  pGeo.setAttribute('color', new THREE.BufferAttribute(pCol, 3));

  const glowTex = createSoftGlowSpriteTexture();
  disposables.push(glowTex);

  const pMat = new THREE.PointsMaterial({
    size: 0.12,
    map: glowTex,
    vertexColors: true,
    transparent: true,
    opacity: 0.85,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const particles = new THREE.Points(pGeo, pMat);
  particles.frustumCulled = false;
  scene.add(particles);
  disposables.push(pGeo, pMat);

  let targetBreath = 0.25;
  let smoothBreath = 0.25;
  let isActiveSession = false;

  const setBreathState = (breathFactor: number, active: boolean) => {
    targetBreath = THREE.MathUtils.clamp(breathFactor, 0, 1);
    isActiveSession = active;
  };

  const update = (
    elapsed: number,
    delta: number,
    pointer: { x: number; y: number },
    reducedMotion: boolean
  ) => {
    const dt = Math.min(Math.max(delta, 0.001), 0.1);
    const t = reducedMotion ? 0.5 : elapsed;

    const autoBreath = isActiveSession
      ? targetBreath
      : 0.28 + Math.sin(t * 0.65) * 0.14;
    smoothBreath = THREE.MathUtils.damp(
      smoothBreath,
      reducedMotion ? 0.35 : autoBreath,
      6.5,
      dt
    );

    const sphereScale = 0.78 + smoothBreath * 0.52;
    sphereGroup.scale.setScalar(sphereScale);
    sphereGroup.rotation.y = t * 0.14 + pointer.x * 0.18;
    sphereGroup.rotation.x = pointer.y * 0.12;

    // Smooth color glide between calm violet and luminous pink/gold as lungs expand
    outerMat.emissive.copy(_exhaleColor).lerp(_inhaleColor, smoothBreath);
    outerMat.emissiveIntensity = 0.38 + smoothBreath * 0.52;
    innerMat.color.copy(_exhaleColor).lerp(_goldColor, smoothBreath);
    innerMat.emissiveIntensity = 1.15 + smoothBreath * 0.9;
    breathPointLight.intensity = 6.2 + smoothBreath * 4.5;

    const auraSize = 4.6 + smoothBreath * 2.2;
    auraSprite.scale.set(auraSize, auraSize, 1);
    auraMat.opacity = 0.62 + smoothBreath * 0.28;

    rings.forEach((r, idx) => {
      const s = 0.85 + smoothBreath * (0.45 + idx * 0.14);
      r.mesh.scale.setScalar(s);
      r.mesh.rotation.z = t * (0.12 + idx * 0.05) * (idx % 2 === 0 ? 1 : -1);
      r.mat.opacity = 0.32 + smoothBreath * 0.35;
    });

    for (let i = 0; i < ribbonSegments; i++) {
      const u = i / (ribbonSegments - 1);
      const env = Math.sin(u * Math.PI);
      const x = (u - 0.5) * 6.2;
      const amp = (0.28 + smoothBreath * 0.45) * env;
      ribbonA.pos[i * 3] = x;
      ribbonA.pos[i * 3 + 1] = Math.sin(u * 8 - t * 1.1) * amp;
      ribbonA.pos[i * 3 + 2] = -0.8;

      ribbonB.pos[i * 3] = x;
      ribbonB.pos[i * 3 + 1] = Math.cos(u * 7 + t * 0.9) * amp;
      ribbonB.pos[i * 3 + 2] = -1.0;
    }
    ribbonA.geo.attributes.position.needsUpdate = true;
    ribbonB.geo.attributes.position.needsUpdate = true;

    for (let i = 0; i < pCount; i++) {
      const ang = pPhase[i] + t * 0.18;
      const tilt = ((i * 37) % 100) / 100 * Math.PI;
      const r = 1.45 + smoothBreath * 1.05 + ((i * 19) % 10) * 0.11;
      pPos[i * 3] = Math.sin(tilt) * Math.cos(ang) * r;
      pPos[i * 3 + 1] = Math.cos(tilt) * r * 0.8;
      pPos[i * 3 + 2] = Math.sin(tilt) * Math.sin(ang) * r * 0.7;
    }
    pPosAttr.needsUpdate = true;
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

  return { scene, camera, setBreathState, update, resize, dispose };
}
