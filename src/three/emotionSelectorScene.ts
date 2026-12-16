import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createSoftGlowSpriteTexture, ViewportSceneController } from './sharedThreeUtils';

export type EmotionId = 'lonely' | 'stressed' | 'sad' | 'confused' | 'listen' | 'talk';

export interface EmotionSelectorController extends ViewportSceneController {
  setSelectedMood: (moodId: string | null) => void;
  pickAtNdc: (ndcX: number, ndcY: number) => EmotionId | null;
  hoverAtNdc: (ndcX: number, ndcY: number) => EmotionId | null;
}

interface EmotionNode {
  id: EmotionId;
  group: THREE.Group;
  halo: THREE.Sprite;
  haloMat: THREE.SpriteMaterial;
  coreMats: Array<THREE.MeshPhysicalMaterial | THREE.MeshStandardMaterial>;
  basePos: THREE.Vector3;
  baseScale: number;
  phase: number;
  animateExtra?: (elapsed: number, activeWeight: number) => void;
}

const _raycaster = new THREE.Raycaster();
const _ndc = new THREE.Vector2();

function assignMoodId(obj: THREE.Object3D, moodId: EmotionId) {
  obj.userData.moodId = moodId;
  obj.traverse((child) => {
    child.userData.moodId = moodId;
  });
}

function createHeartGeometry(): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, -0.36);
  shape.bezierCurveTo(0.45, -0.08, 0.56, 0.34, 0.28, 0.48);
  shape.bezierCurveTo(0.11, 0.56, 0, 0.42, 0, 0.28);
  shape.bezierCurveTo(0, 0.42, -0.11, 0.56, -0.28, 0.48);
  shape.bezierCurveTo(-0.56, 0.34, -0.45, -0.08, 0, -0.36);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.16,
    bevelEnabled: true,
    bevelSegments: 4,
    steps: 1,
    bevelSize: 0.08,
    bevelThickness: 0.08,
  });
  geo.center();
  return geo;
}

function createDropletGeometry(): THREE.LatheGeometry {
  const pts: THREE.Vector2[] = [];
  const steps = 20;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps; // 0 bottom -> 1 tip
    const y = (t - 0.45) * 1.1;
    const r = Math.sin(Math.pow(1 - t, 0.85) * Math.PI * 0.88) * 0.42 * (1 - t * 0.15);
    pts.push(new THREE.Vector2(Math.max(0.004, r), y));
  }
  const geo = new THREE.LatheGeometry(pts, 28);
  geo.center();
  return geo;
}

export function createEmotionSelectorScene(
  renderer: THREE.WebGLRenderer,
  options: { isSoftwareGl: boolean; isMobile: boolean }
): EmotionSelectorController {
  const { isSoftwareGl, isMobile } = options;
  const disposables: Array<{ dispose: () => void }> = [];

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, 16 / 9, 0.1, 60);
  camera.position.set(0, 0, 9.2);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04);
  scene.environment = envTex.texture;
  scene.environmentIntensity = 0.52;
  pmrem.dispose();
  disposables.push(envTex);

  const hemi = new THREE.HemisphereLight(0xf044a7, 0x130b26, 1.0);
  scene.add(hemi);

  const keyLight = new THREE.DirectionalLight(0xffc66d, 2.4);
  keyLight.position.set(4, 5, 6);
  scene.add(keyLight);

  const rimLight = new THREE.PointLight(0x8b5cf6, 7.5, 22, 1.2);
  rimLight.position.set(-4, -2, 3);
  scene.add(rimLight);

  const glowTex = createSoftGlowSpriteTexture(
    'rgba(255, 248, 252, 0.88)',
    'rgba(240, 68, 167, 0.36)',
    'rgba(19, 11, 38, 0)'
  );
  disposables.push(glowTex);

  // Background ambient stardust
  const dustCount = isMobile ? 80 : 180;
  const dustPos = new Float32Array(dustCount * 3);
  for (let i = 0; i < dustCount; i++) {
    dustPos[i * 3] = (((i * 71) % 100) / 100 - 0.5) * 14;
    dustPos[i * 3 + 1] = (((i * 39) % 100) / 100 - 0.5) * 7.5;
    dustPos[i * 3 + 2] = -2.0 - ((i * 19) % 100) * 0.04;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dustMat = new THREE.PointsMaterial({
    size: 0.09,
    map: glowTex,
    color: 0xe9d5ff,
    transparent: true,
    opacity: 0.45,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const dustField = new THREE.Points(dustGeo, dustMat);
  scene.add(dustField);
  disposables.push(dustGeo, dustMat);

  const makeHalo = (tintHex: number) => {
    const haloMat = new THREE.SpriteMaterial({
      map: glowTex,
      color: tintHex,
      transparent: true,
      opacity: 0.48,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const sprite = new THREE.Sprite(haloMat);
    sprite.scale.set(2.3, 2.3, 1);
    sprite.position.z = -0.35;
    disposables.push(haloMat);
    return { sprite, haloMat };
  };

  const nodes: EmotionNode[] = [];

  // 1. LONELY — Floating purple crystal
  {
    const g = new THREE.Group();
    const { sprite, haloMat } = makeHalo(0x8b5cf6);
    g.add(sprite);

    const crystalGeo = new THREE.OctahedronGeometry(0.62, 0);
    crystalGeo.scale(0.84, 1.24, 0.84);
    const crystalMat = new THREE.MeshPhysicalMaterial({
      color: 0x8b5cf6,
      emissive: new THREE.Color(0x6d28d9),
      emissiveIntensity: 0.55,
      roughness: 0.08,
      metalness: 0.16,
      clearcoat: 1.0,
      sheen: 0.9,
      sheenColor: new THREE.Color(0xe9d5ff),
      transparent: true,
      opacity: 0.88,
    });
    const crystalMesh = new THREE.Mesh(crystalGeo, crystalMat);
    g.add(crystalMesh);

    const ringGeo = new THREE.TorusGeometry(0.82, 0.016, 10, 48);
    const ringMat = new THREE.MeshStandardMaterial({
      color: 0xe9d5ff,
      emissive: new THREE.Color(0x8b5cf6),
      emissiveIntensity: 0.7,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = Math.PI * 0.36;
    g.add(ring);

    assignMoodId(g, 'lonely');
    scene.add(g);
    disposables.push(crystalGeo, crystalMat, ringGeo, ringMat);
    nodes.push({
      id: 'lonely',
      group: g,
      halo: sprite,
      haloMat,
      coreMats: [crystalMat, ringMat],
      basePos: new THREE.Vector3(-3.2, 1.2, 0),
      baseScale: 1,
      phase: 0.2,
      animateExtra: (t) => {
        crystalMesh.rotation.y = t * 0.45;
        ring.rotation.z = t * 0.6;
      },
    });
  }

  // 2. STRESSED — Slowly rotating coral glass sphere with orbital tension ring
  {
    const g = new THREE.Group();
    const { sprite, haloMat } = makeHalo(0xff795c);
    g.add(sprite);

    const sphereGeo = new THREE.IcosahedronGeometry(0.56, isSoftwareGl ? 2 : 3);
    const sphereMat = new THREE.MeshPhysicalMaterial({
      color: 0xff795c,
      emissive: new THREE.Color(0xe11d48),
      emissiveIntensity: 0.48,
      roughness: 0.1,
      metalness: 0.14,
      clearcoat: 1.0,
      sheen: 0.9,
      sheenColor: new THREE.Color(0xffc66d),
      transparent: true,
      opacity: 0.88,
    });
    const sphere = new THREE.Mesh(sphereGeo, sphereMat);
    g.add(sphere);

    const cageGeo = new THREE.TorusKnotGeometry(0.48, 0.02, isSoftwareGl ? 40 : 72, 8, 2, 3);
    const cageMat = new THREE.MeshStandardMaterial({
      color: 0xffc66d,
      emissive: new THREE.Color(0xff795c),
      emissiveIntensity: 0.75,
      transparent: true,
      opacity: 0.82,
    });
    const cage = new THREE.Mesh(cageGeo, cageMat);
    g.add(cage);

    assignMoodId(g, 'stressed');
    scene.add(g);
    disposables.push(sphereGeo, sphereMat, cageGeo, cageMat);
    nodes.push({
      id: 'stressed',
      group: g,
      halo: sprite,
      haloMat,
      coreMats: [sphereMat, cageMat],
      basePos: new THREE.Vector3(0, 1.2, 0),
      baseScale: 1,
      phase: 1.1,
      animateExtra: (t) => {
        sphere.rotation.y = t * 0.3;
        cage.rotation.y = -t * 0.42;
        cage.rotation.x = t * 0.24;
      },
    });
  }

  // 3. SAD — Floating blue-lavender water droplet
  {
    const g = new THREE.Group();
    const { sprite, haloMat } = makeHalo(0xa78bfa);
    g.add(sprite);

    const dropGeo = createDropletGeometry();
    const dropMat = new THREE.MeshPhysicalMaterial({
      color: 0xc4b5fd,
      emissive: new THREE.Color(0x7c3aed),
      emissiveIntensity: 0.44,
      roughness: 0.06,
      metalness: 0.1,
      clearcoat: 1.0,
      sheen: 0.95,
      sheenColor: new THREE.Color(0xe9d5ff),
      transparent: true,
      opacity: 0.9,
    });
    const dropMesh = new THREE.Mesh(dropGeo, dropMat);
    g.add(dropMesh);

    const rippleGeo = new THREE.TorusGeometry(0.55, 0.014, 10, 48);
    const rippleMat = new THREE.MeshStandardMaterial({
      color: 0xe9d5ff,
      emissive: new THREE.Color(0xa78bfa),
      emissiveIntensity: 0.65,
      transparent: true,
      opacity: 0.72,
    });
    const ripple = new THREE.Mesh(rippleGeo, rippleMat);
    ripple.rotation.x = Math.PI * 0.5;
    ripple.position.y = -0.42;
    g.add(ripple);

    assignMoodId(g, 'sad');
    scene.add(g);
    disposables.push(dropGeo, dropMat, rippleGeo, rippleMat);
    nodes.push({
      id: 'sad',
      group: g,
      halo: sprite,
      haloMat,
      coreMats: [dropMat, rippleMat],
      basePos: new THREE.Vector3(3.2, 1.2, 0),
      baseScale: 1,
      phase: 2.0,
      animateExtra: (t) => {
        dropMesh.rotation.y = t * 0.35;
        const s = 0.92 + Math.sin(t * 1.4) * 0.12;
        ripple.scale.set(s, s, 1);
      },
    });
  }

  // 4. CONFUSED — Interconnected animated geometric objects
  {
    const g = new THREE.Group();
    const { sprite, haloMat } = makeHalo(0xe9d5ff);
    g.add(sprite);

    const tetraGeo = new THREE.TetrahedronGeometry(0.42);
    const tetraMat = new THREE.MeshPhysicalMaterial({
      color: 0xe9d5ff,
      emissive: new THREE.Color(0x8b5cf6),
      emissiveIntensity: 0.5,
      roughness: 0.12,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.88,
    });
    const tetra = new THREE.Mesh(tetraGeo, tetraMat);
    g.add(tetra);

    const boxGeo = new THREE.BoxGeometry(0.58, 0.58, 0.58);
    const boxEdges = new THREE.EdgesGeometry(boxGeo);
    const boxMat = new THREE.LineBasicMaterial({
      color: 0xffc66d,
      transparent: true,
      opacity: 0.85,
    });
    const boxWire = new THREE.LineSegments(boxEdges, boxMat);
    g.add(boxWire);

    const orbitRingGeo = new THREE.TorusGeometry(0.72, 0.018, 10, 48);
    const orbitRingMat = new THREE.MeshStandardMaterial({
      color: 0xf044a7,
      emissive: new THREE.Color(0x8b5cf6),
      emissiveIntensity: 0.72,
    });
    const orbitRing = new THREE.Mesh(orbitRingGeo, orbitRingMat);
    g.add(orbitRing);

    assignMoodId(g, 'confused');
    scene.add(g);
    disposables.push(tetraGeo, tetraMat, boxGeo, boxEdges, boxMat, orbitRingGeo, orbitRingMat);
    nodes.push({
      id: 'confused',
      group: g,
      halo: sprite,
      haloMat,
      coreMats: [tetraMat, orbitRingMat],
      basePos: new THREE.Vector3(-3.2, -1.15, 0),
      baseScale: 1,
      phase: 2.9,
      animateExtra: (t) => {
        tetra.rotation.set(t * 0.55, t * 0.4, 0);
        boxWire.rotation.set(-t * 0.32, t * 0.48, 0.4);
        orbitRing.rotation.set(Math.sin(t * 0.6) * 0.8, t * 0.5, 0);
      },
    });
  }

  // 5. NEED SOMEONE TO LISTEN — Glowing pink heart-shaped abstract sculpture
  {
    const g = new THREE.Group();
    const { sprite, haloMat } = makeHalo(0xf044a7);
    g.add(sprite);

    const heartGeo = createHeartGeometry();
    const heartMat = new THREE.MeshPhysicalMaterial({
      color: 0xf044a7,
      emissive: new THREE.Color(0xdb2777),
      emissiveIntensity: 0.62,
      roughness: 0.08,
      metalness: 0.14,
      clearcoat: 1.0,
      sheen: 0.95,
      sheenColor: new THREE.Color(0xffc66d),
      transparent: true,
      opacity: 0.92,
    });
    const heartMesh = new THREE.Mesh(heartGeo, heartMat);
    heartMesh.scale.setScalar(0.95);
    g.add(heartMesh);

    assignMoodId(g, 'listen');
    scene.add(g);
    disposables.push(heartGeo, heartMat);
    nodes.push({
      id: 'listen',
      group: g,
      halo: sprite,
      haloMat,
      coreMats: [heartMat],
      basePos: new THREE.Vector3(0, -1.15, 0),
      baseScale: 1,
      phase: 3.7,
      animateExtra: (t, activeWeight) => {
        heartMesh.rotation.y = Math.sin(t * 0.6) * 0.42;
        const beat = 1 + Math.sin(t * 2.2) * (0.04 + activeWeight * 0.04);
        heartMesh.scale.setScalar(0.95 * beat);
      },
    });
  }

  // 6. JUST WANT TO TALK — Two floating connected glass spheres
  {
    const g = new THREE.Group();
    const { sprite, haloMat } = makeHalo(0xffc66d);
    g.add(sprite);

    const orbGeo = new THREE.SphereGeometry(0.32, 24, 24);
    const orbMatA = new THREE.MeshPhysicalMaterial({
      color: 0xf044a7,
      emissive: new THREE.Color(0xf044a7),
      emissiveIntensity: 0.56,
      roughness: 0.06,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.9,
    });
    const orbMatB = new THREE.MeshPhysicalMaterial({
      color: 0xffc66d,
      emissive: new THREE.Color(0xff795c),
      emissiveIntensity: 0.56,
      roughness: 0.06,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.9,
    });
    const orbA = new THREE.Mesh(orbGeo, orbMatA);
    orbA.position.set(-0.38, 0.06, 0);
    const orbB = new THREE.Mesh(orbGeo, orbMatB);
    orbB.position.set(0.38, -0.06, 0);
    g.add(orbA, orbB);

    const linkGeo = new THREE.CylinderGeometry(0.032, 0.032, 0.78, 12);
    linkGeo.rotateZ(Math.PI / 2 - 0.16);
    const linkMat = new THREE.MeshStandardMaterial({
      color: 0xfff8fc,
      emissive: new THREE.Color(0xffc66d),
      emissiveIntensity: 1.2,
      transparent: true,
      opacity: 0.85,
    });
    const linkMesh = new THREE.Mesh(linkGeo, linkMat);
    g.add(linkMesh);

    assignMoodId(g, 'talk');
    scene.add(g);
    disposables.push(orbGeo, orbMatA, orbMatB, linkGeo, linkMat);
    nodes.push({
      id: 'talk',
      group: g,
      halo: sprite,
      haloMat,
      coreMats: [orbMatA, orbMatB, linkMat],
      basePos: new THREE.Vector3(3.2, -1.15, 0),
      baseScale: 1,
      phase: 4.5,
      animateExtra: (t) => {
        orbA.position.y = Math.sin(t * 1.3) * 0.09;
        orbB.position.y = -Math.sin(t * 1.3) * 0.09;
        g.rotation.y = Math.sin(t * 0.4) * 0.25;
      },
    });
  }

  let selectedId: string | null = null;
  let hoveredId: EmotionId | null = null;
  let currentAspect = 16 / 9;

  const computeSlotLayout = () => {
    const isCompact = currentAspect < 1.15;
    if (isCompact) {
      // 2 columns x 3 rows for mobile/tablet portrait
      const cols = [-1.45, 1.45];
      const rows = [2.1, 0.05, -2.05];
      nodes.forEach((n, idx) => {
        n.basePos.set(cols[idx % 2], rows[Math.floor(idx / 2)], 0);
        n.baseScale = 0.86;
      });
      camera.position.z = 11.4;
    } else {
      // 3 columns x 2 rows for desktop cosmic gallery
      const cols = [-3.15, 0, 3.15];
      const rows = [1.18, -1.18];
      nodes.forEach((n, idx) => {
        n.basePos.set(cols[idx % 3], rows[Math.floor(idx / 3)], 0);
        n.baseScale = 1.02;
      });
      camera.position.z = 8.4;
    }
  };

  const intersectMood = (ndcX: number, ndcY: number): EmotionId | null => {
    _ndc.set(ndcX, ndcY);
    _raycaster.setFromCamera(_ndc, camera);
    const hits = _raycaster.intersectObjects(
      nodes.map((n) => n.group),
      true
    );
    for (const hit of hits) {
      const id = hit.object.userData.moodId as EmotionId | undefined;
      if (id) return id;
    }
    return null;
  };

  const setSelectedMood = (moodId: string | null) => {
    selectedId = moodId;
  };

  const hoverAtNdc = (ndcX: number, ndcY: number): EmotionId | null => {
    hoveredId = intersectMood(ndcX, ndcY);
    return hoveredId;
  };

  const pickAtNdc = (ndcX: number, ndcY: number): EmotionId | null => {
    const picked = intersectMood(ndcX, ndcY);
    return picked;
  };

  const update = (
    elapsed: number,
    delta: number,
    pointer: { x: number; y: number },
    reducedMotion: boolean
  ) => {
    const dt = Math.min(Math.max(delta, 0.001), 0.1);
    const t = reducedMotion ? 0.6 : elapsed;

    camera.position.x = THREE.MathUtils.damp(camera.position.x, pointer.x * 0.35, 4, dt);
    camera.position.y = THREE.MathUtils.damp(camera.position.y, pointer.y * 0.22, 4, dt);
    camera.lookAt(0, 0, 0);

    dustField.rotation.y = t * 0.025;

    for (const node of nodes) {
      const isSelected = selectedId === node.id;
      const isHovered = hoveredId === node.id;
      const activeWeight = isSelected ? 1 : isHovered ? 0.6 : 0;

      const floatY = reducedMotion ? 0 : Math.sin(t * 1.15 + node.phase) * 0.11;
      const targetScale = node.baseScale * (1 + (isSelected ? 0.22 : isHovered ? 0.12 : 0));
      const targetZ = isSelected ? 0.65 : isHovered ? 0.32 : 0;

      node.group.position.x = THREE.MathUtils.damp(node.group.position.x, node.basePos.x, 6, dt);
      node.group.position.y = THREE.MathUtils.damp(
        node.group.position.y,
        node.basePos.y + floatY,
        6,
        dt
      );
      node.group.position.z = THREE.MathUtils.damp(node.group.position.z, targetZ, 6, dt);
      const nextScale = THREE.MathUtils.damp(node.group.scale.x, targetScale, 6, dt);
      node.group.scale.setScalar(nextScale);

      node.haloMat.opacity = isSelected ? 0.92 : isHovered ? 0.72 : 0.4;
      const haloSize = isSelected ? 3.1 : isHovered ? 2.65 : 2.15;
      node.halo.scale.set(haloSize, haloSize, 1);

      for (const mat of node.coreMats) {
        if ('emissiveIntensity' in mat) {
          mat.emissiveIntensity = isSelected ? 1.15 : isHovered ? 0.85 : 0.52;
        }
      }

      if (!reducedMotion) {
        node.animateExtra?.(t, activeWeight);
      }
    }
  };

  const resize = (width: number, height: number) => {
    currentAspect = width / Math.max(height, 1);
    camera.aspect = currentAspect;
    camera.updateProjectionMatrix();
    computeSlotLayout();
  };

  const dispose = () => {
    for (const res of disposables) {
      res.dispose();
    }
  };

  return {
    scene,
    camera,
    setSelectedMood,
    pickAtNdc,
    hoverAtNdc,
    update,
    resize,
    dispose,
  };
}
