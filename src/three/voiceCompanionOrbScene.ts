import * as THREE from 'three';
import {
  createAuraDiscTexture,
  createSoftGlowSpriteTexture,
  ViewportSceneController,
} from './sharedThreeUtils';

export type CompanionOrbStatus =
  | 'idle'
  | 'requesting_mic'
  | 'listening'
  | 'processing'
  | 'speaking'
  | 'paused'
  | 'disconnected'
  | 'error';

export interface CompanionOrbController extends ViewportSceneController {
  setOrbTelemetry: (telemetry: {
    status: CompanionOrbStatus;
    level: number;
    showParticles: boolean;
  }) => void;
  triggerPulse: () => void;
}

export function createVoiceCompanionOrbScene(options: {
  isSoftwareGl: boolean;
  isMobile: boolean;
}): CompanionOrbController {
  const { isMobile } = options;
  const disposables: Array<{ dispose: () => void }> = [];

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 60);
  camera.position.set(0, 0.12, isMobile ? 6.8 : 6.2);

  scene.add(new THREE.AmbientLight(0xe9d5ff, 0.85));

  const keyLight = new THREE.PointLight(0xf044a7, 16, 18, 1.3);
  keyLight.position.set(2.8, 2.2, 4.0);
  scene.add(keyLight);

  const rimLight = new THREE.PointLight(0x8b5cf6, 14, 18, 1.3);
  rimLight.position.set(-3.0, -1.6, 2.8);
  scene.add(rimLight);

  const goldLight = new THREE.PointLight(0xffc66d, 10, 16, 1.4);
  goldLight.position.set(0, 2.6, 2.4);
  scene.add(goldLight);

  const rootGroup = new THREE.Group();
  scene.add(rootGroup);

  const auraTex = createAuraDiscTexture(
    'rgba(240, 68, 167, 0.45)',
    'rgba(139, 92, 246, 0.18)'
  );
  const glowTex = createSoftGlowSpriteTexture(
    'rgba(255, 248, 252, 1)',
    'rgba(255, 198, 109, 0.5)'
  );
  disposables.push(auraTex, glowTex);

  const backdropSpriteMat = new THREE.SpriteMaterial({
    map: auraTex,
    color: 0xffffff,
    transparent: true,
    opacity: 0.78,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const backdropSprite = new THREE.Sprite(backdropSpriteMat);
  backdropSprite.scale.set(5.6, 5.6, 1);
  backdropSprite.position.z = -1.2;
  rootGroup.add(backdropSprite);
  disposables.push(backdropSpriteMat);

  // Translucent Cosmic Aurora glass sphere
  const outerGeo = new THREE.IcosahedronGeometry(1.18, isMobile ? 3 : 4);
  const outerMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(0x8b5cf6),
    emissive: new THREE.Color(0x241044),
    emissiveIntensity: 0.72,
    roughness: 0.14,
    metalness: 0.08,
    transmission: 0.56,
    transparent: true,
    opacity: 0.9,
    ior: 1.42,
    thickness: 0.85,
    clearcoat: 1,
    clearcoatRoughness: 0.12,
  });
  const outerOrb = new THREE.Mesh(outerGeo, outerMat);
  rootGroup.add(outerOrb);
  disposables.push(outerGeo, outerMat);

  // Inner luminous plasma core
  const innerGeo = new THREE.SphereGeometry(0.68, 28, 28);
  const innerMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(0xfff8fc),
    emissive: new THREE.Color(0xf044a7),
    emissiveIntensity: 1.65,
    roughness: 0.2,
    metalness: 0.05,
    transparent: true,
    opacity: 0.92,
  });
  const innerCore = new THREE.Mesh(innerGeo, innerMat);
  rootGroup.add(innerCore);
  disposables.push(innerGeo, innerMat);

  // Sound wave & thinking orbital rings
  const ringConfigs = [
    { radius: 1.56, tube: 0.018, color: 0x8b5cf6, tiltX: 0.95, tiltZ: 0.25 },
    { radius: 1.84, tube: 0.015, color: 0xf044a7, tiltX: -0.78, tiltZ: -0.45 },
    { radius: 2.12, tube: 0.012, color: 0xffc66d, tiltX: 0.35, tiltZ: 0.85 },
  ];

  const rings = ringConfigs.map((cfg) => {
    const geo = new THREE.TorusGeometry(cfg.radius, cfg.tube, 12, 84);
    const mat = new THREE.MeshBasicMaterial({
      color: cfg.color,
      transparent: true,
      opacity: 0.56,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.x = cfg.tiltX;
    mesh.rotation.z = cfg.tiltZ;
    rootGroup.add(mesh);
    disposables.push(geo, mat);
    return { mesh, mat, baseTiltX: cfg.tiltX, baseTiltZ: cfg.tiltZ };
  });

  // Expanding voice ripple pulse ring
  const pulseGeo = new THREE.TorusGeometry(1.3, 0.022, 10, 72);
  const pulseMat = new THREE.MeshBasicMaterial({
    color: 0xff795c,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const pulseRing = new THREE.Mesh(pulseGeo, pulseMat);
  rootGroup.add(pulseRing);
  disposables.push(pulseGeo, pulseMat);

  // Orbiting cosmic particles
  const particleCount = isMobile ? 55 : 110;
  const pPos = new Float32Array(particleCount * 3);
  const pMeta: Array<{ radius: number; theta: number; phi: number; speed: number }> = [];
  for (let i = 0; i < particleCount; i++) {
    const radius = 1.65 + Math.random() * 1.35;
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    pMeta.push({ radius, theta, phi, speed: 0.18 + Math.random() * 0.32 });
    pPos[i * 3] = radius * Math.sin(phi) * Math.cos(theta);
    pPos[i * 3 + 1] = radius * Math.cos(phi);
    pPos[i * 3 + 2] = radius * Math.sin(phi) * Math.sin(theta);
  }

  const pGeo = new THREE.BufferGeometry();
  const pAttr = new THREE.BufferAttribute(pPos, 3);
  pGeo.setAttribute('position', pAttr);
  const pMat = new THREE.PointsMaterial({
    size: 0.11,
    map: glowTex,
    color: 0xe9d5ff,
    transparent: true,
    opacity: 0.72,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const particles = new THREE.Points(pGeo, pMat);
  rootGroup.add(particles);
  disposables.push(pGeo, pMat);

  let orbStatus: CompanionOrbStatus = 'idle';
  let targetLevel = 0;
  let smoothLevel = 0;
  let showParticles = true;
  let pulseProgress = 1;

  const COLOR_MAP: Record<CompanionOrbStatus, { outer: number; inner: number; ring: number }> = {
    idle: { outer: 0x8b5cf6, inner: 0xf044a7, ring: 0xe9d5ff },
    requesting_mic: { outer: 0x8b5cf6, inner: 0xffc66d, ring: 0xe9d5ff },
    listening: { outer: 0x8b5cf6, inner: 0xffc66d, ring: 0xffc66d },
    processing: { outer: 0xa855f7, inner: 0x8b5cf6, ring: 0xf044a7 },
    speaking: { outer: 0xf044a7, inner: 0xff795c, ring: 0xffc66d },
    paused: { outer: 0x3b2366, inner: 0x6d4a9e, ring: 0x8b5cf6 },
    disconnected: { outer: 0x4c2473, inner: 0xff795c, ring: 0xe9d5ff },
    error: { outer: 0x5c1d3d, inner: 0xff5252, ring: 0xff795c },
  };

  const targetOuterColor = new THREE.Color(COLOR_MAP.idle.outer);
  const targetInnerColor = new THREE.Color(COLOR_MAP.idle.inner);

  const setOrbTelemetry = (telemetry: {
    status: CompanionOrbStatus;
    level: number;
    showParticles: boolean;
  }) => {
    orbStatus = telemetry.status;
    targetLevel = Math.min(1, Math.max(0, telemetry.level));
    showParticles = telemetry.showParticles;
    const palette = COLOR_MAP[orbStatus];
    targetOuterColor.setHex(palette.outer);
    targetInnerColor.setHex(palette.inner);
  };

  const triggerPulse = () => {
    pulseProgress = 0;
  };

  const update = (
    elapsed: number,
    delta: number,
    pointer: { x: number; y: number },
    reducedMotion: boolean
  ) => {
    const dt = Math.min(Math.max(delta, 0.001), 0.1);
    const t = reducedMotion ? 0.5 : elapsed;

    smoothLevel = THREE.MathUtils.damp(smoothLevel, targetLevel, 10, dt);

    outerMat.color.lerp(targetOuterColor, 0.12);
    innerMat.emissive.lerp(targetInnerColor, 0.14);

    // Status-reactive breathing & audio responsiveness
    let scaleTarget = 1.0;
    let emissiveTarget = 1.45;
    let ringSpinMult = 1.0;

    if (orbStatus === 'listening') {
      scaleTarget = 1.03 + smoothLevel * 0.24;
      emissiveTarget = 1.75 + smoothLevel * 1.45;
      ringSpinMult = 1.45 + smoothLevel * 1.1;
    } else if (orbStatus === 'requesting_mic') {
      scaleTarget = 0.98 + Math.sin(t * 4.2) * 0.06;
      emissiveTarget = 1.55 + Math.sin(t * 5.0) * 0.4;
      ringSpinMult = 2.9;
    } else if (orbStatus === 'processing') {
      scaleTarget = 0.96 + Math.sin(t * 3.2) * 0.045;
      emissiveTarget = 1.65 + Math.sin(t * 4.5) * 0.45;
      ringSpinMult = 2.6;
    } else if (orbStatus === 'speaking') {
      scaleTarget = 1.04 + smoothLevel * 0.28 + Math.sin(t * 5.2) * 0.03;
      emissiveTarget = 1.9 + smoothLevel * 1.9;
      ringSpinMult = 1.8 + smoothLevel * 1.4;
    } else if (orbStatus === 'error' || orbStatus === 'disconnected') {
      scaleTarget = 0.9;
      emissiveTarget = 0.95 + Math.sin(t * 2.2) * 0.25;
      ringSpinMult = 0.25;
    } else if (orbStatus === 'paused') {
      scaleTarget = 0.92;
      emissiveTarget = 0.55;
      ringSpinMult = 0.15;
    } else {
      scaleTarget = 1.0 + Math.sin(t * 1.1) * 0.025;
      emissiveTarget = 1.35 + Math.sin(t * 1.4) * 0.2;
      ringSpinMult = 0.65;
    }

    const nextOrbScale = THREE.MathUtils.damp(outerOrb.scale.x, scaleTarget, 8, dt);
    outerOrb.scale.setScalar(nextOrbScale);
    innerCore.scale.setScalar(
      THREE.MathUtils.damp(innerCore.scale.x, 0.95 + smoothLevel * 0.34, 9, dt)
    );
    innerMat.emissiveIntensity = THREE.MathUtils.damp(
      innerMat.emissiveIntensity,
      emissiveTarget,
      8,
      dt
    );

    backdropSprite.scale.setScalar(5.2 + smoothLevel * 1.6);
    backdropSpriteMat.opacity =
      orbStatus === 'paused' || orbStatus === 'error' || orbStatus === 'disconnected'
        ? 0.32
        : 0.64 + smoothLevel * 0.28;

    rootGroup.rotation.y = THREE.MathUtils.damp(
      rootGroup.rotation.y,
      pointer.x * 0.22 +
        (orbStatus === 'paused' || orbStatus === 'error' || orbStatus === 'disconnected'
          ? 0
          : Math.sin(t * 0.35) * 0.12),
      4,
      dt
    );
    rootGroup.rotation.x = THREE.MathUtils.damp(
      rootGroup.rotation.x,
      -pointer.y * 0.14,
      4,
      dt
    );

    rings.forEach((ring, idx) => {
      const dir = idx % 2 === 0 ? 1 : -1;
      ring.mesh.rotation.y = t * (0.28 + idx * 0.12) * ringSpinMult * dir;
      ring.mesh.rotation.x =
        ring.baseTiltX +
        Math.sin(t * 0.6 + idx) * (orbStatus === 'processing' || orbStatus === 'requesting_mic' ? 0.25 : 0.08);
      const waveExpand = 1 + smoothLevel * (0.14 + idx * 0.05);
      ring.mesh.scale.setScalar(THREE.MathUtils.damp(ring.mesh.scale.x, waveExpand, 8, dt));
      ring.mat.opacity =
        orbStatus === 'paused' || orbStatus === 'error' || orbStatus === 'disconnected'
          ? 0.22
          : Math.min(
              0.95,
              0.42 +
                smoothLevel * 0.48 +
                (orbStatus === 'processing' || orbStatus === 'requesting_mic' ? 0.2 : 0)
            );
    });

    if (pulseProgress < 1) {
      pulseProgress = Math.min(1, pulseProgress + dt * 1.25);
      pulseRing.visible = true;
      pulseRing.scale.setScalar(1 + pulseProgress * 1.45);
      pulseMat.opacity = (1 - pulseProgress) * 0.72;
    } else {
      pulseRing.visible = false;
    }

    particles.visible = showParticles;
    if (showParticles && !reducedMotion && orbStatus !== 'paused') {
      const arr = pAttr.array as Float32Array;
      for (let i = 0; i < particleCount; i++) {
        const meta = pMeta[i];
        const theta = meta.theta + t * meta.speed * (0.5 + ringSpinMult * 0.38);
        const r = meta.radius + smoothLevel * 0.45 * Math.sin(t * 2 + i);
        arr[i * 3] = r * Math.sin(meta.phi) * Math.cos(theta);
        arr[i * 3 + 1] = r * Math.cos(meta.phi);
        arr[i * 3 + 2] = r * Math.sin(meta.phi) * Math.sin(theta);
      }
      pAttr.needsUpdate = true;
    }
  };

  const resize = (width: number, height: number) => {
    camera.aspect = width / Math.max(height, 1);
    camera.updateProjectionMatrix();
  };

  const dispose = () => {
    for (const item of disposables) item.dispose();
  };

  return {
    scene,
    camera,
    setOrbTelemetry,
    triggerPulse,
    update,
    resize,
    dispose,
  };
}
