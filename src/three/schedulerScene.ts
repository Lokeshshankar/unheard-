import * as THREE from 'three';
import { createAuraDiscTexture, createSoftGlowSpriteTexture, ViewportSceneController } from './sharedThreeUtils';

export type TimeWindowPreset = 'morning' | 'afternoon' | 'evening' | 'late' | 'flexible';

export interface SchedulerController extends ViewportSceneController {
  setTimeWindow: (preset: TimeWindowPreset) => void;
}

const PRESET_HOUR_ANGLES: Record<TimeWindowPreset, number> = {
  morning: -Math.PI * 0.45, // ~9:30 AM position
  afternoon: -Math.PI * 0.95, // ~2:00 PM position
  evening: Math.PI * 0.65, // ~6:30 PM position
  late: Math.PI * 0.25, // ~9:45 PM position
  flexible: 0,
};

export function createSchedulerScene(
  _renderer: THREE.WebGLRenderer,
  opts: { isSoftwareGl: boolean; isMobile: boolean }
): SchedulerController {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 45);
  camera.position.set(0, 0.15, 7.1);

  const root = new THREE.Group();
  scene.add(root);

  const disposableGeometries: THREE.BufferGeometry[] = [];
  const disposableMaterials: THREE.Material[] = [];
  const disposableTextures: THREE.Texture[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposableGeometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposableMaterials.push(m);
    return m;
  };
  const trackTex = <T extends THREE.Texture>(t: T): T => {
    disposableTextures.push(t);
    return t;
  };

  // Lighting
  scene.add(new THREE.AmbientLight(0xe9d5ff, 0.8));

  const keyLight = new THREE.DirectionalLight(0xfff8fc, 2.1);
  keyLight.position.set(4.5, 5.5, 6);
  scene.add(keyLight);

  const magentaLight = new THREE.PointLight(0xf044a7, 4.2, 16, 1.5);
  magentaLight.position.set(-3.2, 1.8, 3.2);
  scene.add(magentaLight);

  const goldLight = new THREE.PointLight(0xffc66d, 3.8, 16, 1.5);
  goldLight.position.set(3.2, -1.2, 3.4);
  scene.add(goldLight);

  // Soft Cosmic Aura backdrop
  const auraTex = trackTex(createAuraDiscTexture('rgba(139, 92, 246, 0.4)', 'rgba(240, 68, 167, 0.14)'));
  const auraMat = trackMat(
    new THREE.SpriteMaterial({
      map: auraTex,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const auraSprite = new THREE.Sprite(auraMat);
  auraSprite.scale.set(8.2, 8.2, 1);
  auraSprite.position.set(0, 0, -2.1);
  root.add(auraSprite);

  // 1. Floating 3D Translucent Glass Calendar Tablet (left-center)
  const calendarGroup = new THREE.Group();
  calendarGroup.position.set(-1.12, 0.04, 0.15);
  calendarGroup.rotation.set(0.14, 0.28, -0.05);
  root.add(calendarGroup);

  const glassSlabMat = opts.isSoftwareGl || opts.isMobile
    ? trackMat(
        new THREE.MeshStandardMaterial({
          color: 0x3b1f6c,
          emissive: 0x241044,
          emissiveIntensity: 0.55,
          roughness: 0.2,
          metalness: 0.15,
          transparent: true,
          opacity: 0.84,
        })
      )
    : trackMat(
        new THREE.MeshPhysicalMaterial({
          color: 0x6b3fa0,
          emissive: 0x241044,
          emissiveIntensity: 0.42,
          roughness: 0.14,
          metalness: 0.08,
          transmission: 0.52,
          thickness: 0.5,
          ior: 1.4,
          transparent: true,
          opacity: 0.9,
        })
      );

  const slabGeo = trackGeo(new THREE.BoxGeometry(2.35, 2.55, 0.14));
  const slabMesh = new THREE.Mesh(slabGeo, glassSlabMat);
  calendarGroup.add(slabMesh);

  // Top Header Bar on Calendar
  const headerBarMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf044a7,
      emissive: 0x8b5cf6,
      emissiveIntensity: 0.65,
      roughness: 0.25,
      metalness: 0.35,
      transparent: true,
      opacity: 0.92,
    })
  );
  const headerBar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.1, 0.36, 0.17)), headerBarMat);
  headerBar.position.set(0, 0.96, 0.02);
  calendarGroup.add(headerBar);

  // Spiral Golden Rings at top of calendar
  const ringMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffc66d,
      emissive: 0xff795c,
      emissiveIntensity: 0.55,
      roughness: 0.2,
      metalness: 0.75,
    })
  );
  const spiralGeo = trackGeo(new THREE.TorusGeometry(0.11, 0.028, 12, 24));
  for (let i = -2; i <= 2; i++) {
    const spiral = new THREE.Mesh(spiralGeo, ringMat);
    spiral.position.set(i * 0.42, 1.28, 0.04);
    spiral.rotation.y = Math.PI / 2;
    calendarGroup.add(spiral);
  }

  // Calendar Grid Date Tiles (4 cols x 3 rows)
  const tileGeo = trackGeo(new THREE.BoxGeometry(0.36, 0.36, 0.08));
  const baseTileMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe9d5ff,
      emissive: 0x8b5cf6,
      emissiveIntensity: 0.35,
      roughness: 0.25,
      metalness: 0.2,
      transparent: true,
      opacity: 0.76,
    })
  );
  const highlightTileMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffc66d,
      emissive: 0xf044a7,
      emissiveIntensity: 0.95,
      roughness: 0.18,
      metalness: 0.3,
    })
  );

  let highlightedTile: THREE.Mesh | null = null;
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 4; col++) {
      const isHighlight = row === 1 && col === 2;
      const tile = new THREE.Mesh(tileGeo, isHighlight ? highlightTileMat : baseTileMat);
      tile.position.set(-0.72 + col * 0.48, 0.38 - row * 0.52, isHighlight ? 0.12 : 0.085);
      calendarGroup.add(tile);
      if (isHighlight) highlightedTile = tile;
    }
  }

  // 2. Floating 3D Glass Clock with Slowly Orbiting Hands (right-front)
  const clockGroup = new THREE.Group();
  clockGroup.position.set(1.25, -0.05, 0.65);
  clockGroup.rotation.set(0.1, -0.26, 0.04);
  root.add(clockGroup);

  const clockDiscMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x241044,
      emissive: 0x4c1d95,
      emissiveIntensity: 0.45,
      roughness: 0.18,
      metalness: 0.25,
      transparent: true,
      opacity: 0.88,
    })
  );
  const clockDisc = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(1.02, 1.02, 0.12, 48)), clockDiscMat);
  clockDisc.rotation.x = Math.PI / 2;
  clockGroup.add(clockDisc);

  const clockBezelMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffc66d,
      emissive: 0xf044a7,
      emissiveIntensity: 0.65,
      roughness: 0.22,
      metalness: 0.65,
    })
  );
  const clockBezel = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(1.04, 0.055, 18, 56)), clockBezelMat);
  clockGroup.add(clockBezel);

  // 12 Hour Ticks
  const tickGeo = trackGeo(new THREE.BoxGeometry(0.045, 0.13, 0.04));
  const tickMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfff8fc,
      emissive: 0xffc66d,
      emissiveIntensity: 0.8,
      roughness: 0.25,
    })
  );
  for (let h = 0; h < 12; h++) {
    const angle = (h / 12) * Math.PI * 2;
    const tick = new THREE.Mesh(tickGeo, tickMat);
    tick.position.set(Math.sin(angle) * 0.83, Math.cos(angle) * 0.83, 0.075);
    tick.rotation.z = -angle;
    clockGroup.add(tick);
  }

  // Center Pivot + Hour & Minute Hands
  const centerCap = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.08, 16, 16)), clockBezelMat);
  centerCap.position.z = 0.11;
  clockGroup.add(centerCap);

  const hourPivot = new THREE.Group();
  hourPivot.position.z = 0.095;
  const hourHandGeo = trackGeo(new THREE.BoxGeometry(0.065, 0.46, 0.03));
  const hourHandMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffc66d,
      emissive: 0xff795c,
      emissiveIntensity: 0.85,
    })
  );
  const hourHand = new THREE.Mesh(hourHandGeo, hourHandMat);
  hourHand.position.y = 0.2;
  hourPivot.add(hourHand);
  clockGroup.add(hourPivot);

  const minutePivot = new THREE.Group();
  minutePivot.position.z = 0.115;
  const minuteHandGeo = trackGeo(new THREE.BoxGeometry(0.042, 0.68, 0.025));
  const minuteHandMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfff8fc,
      emissive: 0xf044a7,
      emissiveIntensity: 0.9,
    })
  );
  const minuteHand = new THREE.Mesh(minuteHandGeo, minuteHandMat);
  minuteHand.position.y = 0.3;
  minutePivot.add(minuteHand);
  clockGroup.add(minutePivot);

  // 3. Glowing Orbital Time Rings around the Calendar + Clock
  const orbitRing1Mat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xf044a7,
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
    })
  );
  const orbitRing1 = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(2.85, 0.018, 12, 96)), orbitRing1Mat);
  orbitRing1.rotation.set(1.12, 0.28, 0.2);
  root.add(orbitRing1);

  const orbitRing2Mat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xffc66d,
      transparent: true,
      opacity: 0.34,
      blending: THREE.AdditiveBlending,
    })
  );
  const orbitRing2 = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(2.35, 0.015, 12, 84)), orbitRing2Mat);
  orbitRing2.rotation.set(-0.95, -0.35, 0.4);
  root.add(orbitRing2);

  // 4. Floating Cosmic Particles
  const particleCount = opts.isSoftwareGl ? 90 : opts.isMobile ? 120 : 220;
  const pPos = new Float32Array(particleCount * 3);
  const pCol = new Float32Array(particleCount * 3);
  const palette = [new THREE.Color(0x8b5cf6), new THREE.Color(0xf044a7), new THREE.Color(0xffc66d), new THREE.Color(0xe9d5ff)];
  for (let i = 0; i < particleCount; i++) {
    const r = 1.9 + Math.random() * 2.5;
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    pPos[i * 3] = r * Math.sin(phi) * Math.cos(theta) * 1.25;
    pPos[i * 3 + 1] = r * Math.cos(phi) * 0.85;
    pPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta) * 0.65 - 0.3;
    const c = palette[i % palette.length];
    pCol[i * 3] = c.r;
    pCol[i * 3 + 1] = c.g;
    pCol[i * 3 + 2] = c.b;
  }
  const pGeo = trackGeo(new THREE.BufferGeometry());
  pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
  pGeo.setAttribute('color', new THREE.BufferAttribute(pCol, 3));

  const particleTex = trackTex(createSoftGlowSpriteTexture());
  const pMat = trackMat(
    new THREE.PointsMaterial({
      size: opts.isMobile ? 0.14 : 0.16,
      map: particleTex,
      vertexColors: true,
      transparent: true,
      opacity: 0.86,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const particles = new THREE.Points(pGeo, pMat);
  root.add(particles);

  let targetPreset: TimeWindowPreset = 'flexible';
  let currentHourAngle = 0;

  return {
    scene,
    camera,
    setTimeWindow(preset) {
      targetPreset = preset;
    },
    update(elapsed, delta, pointer, reducedMotion) {
      const dt = Math.min(Math.max(delta, 0.001), 0.1);
      const t = reducedMotion ? 1.2 : elapsed;

      root.rotation.y = THREE.MathUtils.damp(root.rotation.y, pointer.x * 0.22, 4.0, dt);
      root.rotation.x = THREE.MathUtils.damp(root.rotation.x, -pointer.y * 0.14, 4.0, dt);

      calendarGroup.position.y = 0.04 + Math.sin(t * 0.8) * 0.08;
      clockGroup.position.y = -0.05 + Math.cos(t * 0.9) * 0.09;

      if (highlightedTile) {
        highlightedTile.position.z = 0.12 + Math.sin(t * 2.2) * 0.025;
      }

      if (targetPreset === 'flexible') {
        hourPivot.rotation.z = -t * 0.14;
      } else {
        const desiredAngle = PRESET_HOUR_ANGLES[targetPreset];
        currentHourAngle = THREE.MathUtils.damp(currentHourAngle, desiredAngle, 3.6, dt);
        hourPivot.rotation.z = currentHourAngle + Math.sin(t * 0.5) * 0.04;
      }
      minutePivot.rotation.z = -t * 0.42;

      orbitRing1.rotation.z = 0.2 + t * 0.16;
      orbitRing2.rotation.z = 0.4 - t * 0.2;
      particles.rotation.y = t * 0.06;
    },
    resize(width, height) {
      const aspect = width / Math.max(height, 1);
      camera.aspect = aspect;
      camera.position.z = aspect < 1.1 ? 8.1 : 7.0;
      camera.updateProjectionMatrix();
    },
    dispose() {
      disposableGeometries.forEach((g) => g.dispose());
      disposableMaterials.forEach((m) => m.dispose());
      disposableTextures.forEach((tx) => tx.dispose());
    },
  };
}
