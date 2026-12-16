import * as THREE from 'three';
import { KindnessNote, KindnessTheme } from '../data/content';
import {
  createSoftGlowSpriteTexture,
  ViewportSceneController,
} from './sharedThreeUtils';

export interface ConstellationHopeController extends ViewportSceneController {
  setFilterState: (
    notes: KindnessNote[],
    activeTheme: 'all' | KindnessTheme,
    selectedNoteId: string | null
  ) => void;
  pickStar: (ndcX: number, ndcY: number) => string | null;
  hoverStar: (ndcX: number, ndcY: number) => string | null;
  randomizeLayout: () => void;
}

const THEME_COLORS: Record<KindnessTheme, number> = {
  reminders: 0xffc66d,
  'late-nights': 0x8b5cf6,
  'quiet-strength': 0xe9d5ff,
  'difficult-days': 0xff795c,
  hope: 0xf044a7,
};

export function createConstellationHopeScene(
  notes: KindnessNote[],
  options: { isSoftwareGl: boolean; isMobile: boolean }
): ConstellationHopeController {
  const { isMobile } = options;
  const disposables: Array<{ dispose: () => void }> = [];

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, 16 / 9, 0.1, 80);
  camera.position.set(0, 0.15, isMobile ? 10.6 : 9.2);

  scene.add(new THREE.AmbientLight(0xe9d5ff, 0.7));
  const keyLight = new THREE.PointLight(0xffc66d, 10, 24, 1.3);
  keyLight.position.set(3.2, 3.0, 5.2);
  scene.add(keyLight);

  const rimLight = new THREE.PointLight(0xf044a7, 8, 22, 1.3);
  rimLight.position.set(-4.0, -2.0, 3.0);
  scene.add(rimLight);

  const group = new THREE.Group();
  scene.add(group);

  const glowTex = createSoftGlowSpriteTexture('rgba(255,248,252,1)', 'rgba(240,68,167,0.34)');
  disposables.push(glowTex);

  // Subtle background cosmic dust field
  const bgCount = isMobile ? 70 : 150;
  const bgPos = new Float32Array(bgCount * 3);
  for (let i = 0; i < bgCount; i++) {
    bgPos[i * 3] = (Math.random() - 0.5) * 16;
    bgPos[i * 3 + 1] = (Math.random() - 0.5) * 9;
    bgPos[i * 3 + 2] = -2.2 - Math.random() * 4.5;
  }
  const bgGeo = new THREE.BufferGeometry();
  bgGeo.setAttribute('position', new THREE.BufferAttribute(bgPos, 3));
  const bgMat = new THREE.PointsMaterial({
    size: 0.09,
    map: glowTex,
    color: 0xe9d5ff,
    transparent: true,
    opacity: 0.42,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const bgField = new THREE.Points(bgGeo, bgMat);
  scene.add(bgField);
  disposables.push(bgGeo, bgMat);

  interface StarEntity {
    note: KindnessNote;
    basePos: THREE.Vector3;
    phase: number;
    coreMesh: THREE.Mesh;
    coreMat: THREE.MeshStandardMaterial;
    haloSprite: THREE.Sprite;
    haloMat: THREE.SpriteMaterial;
    hitMesh: THREE.Mesh;
    visible: boolean;
  }

  const starGeo = new THREE.OctahedronGeometry(0.16, 1);
  const hitGeo = new THREE.SphereGeometry(0.46, 10, 10);
  const hitMat = new THREE.MeshBasicMaterial({ visible: false });
  disposables.push(starGeo, hitGeo, hitMat);

  const generatePositions = (count: number): THREE.Vector3[] => {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i < count; i++) {
      // Spread nicely across a gentle curved arc with random organic variation
      const frac = count > 1 ? i / (count - 1) : 0.5;
      const baseX = (frac - 0.5) * (isMobile ? 5.6 : 8.2) + (Math.random() - 0.5) * 0.9;
      const baseY = Math.sin(frac * Math.PI * 2.2 + i * 0.5) * 1.45 + (Math.random() - 0.5) * 1.1;
      const baseZ = (Math.random() - 0.5) * 2.1;
      pts.push(new THREE.Vector3(baseX, baseY, baseZ));
    }
    return pts;
  };

  const initialPositions = generatePositions(notes.length);

  const stars: StarEntity[] = notes.map((note, idx) => {
    const hex = THEME_COLORS[note.theme];
    const coreMat = new THREE.MeshStandardMaterial({
      color: 0xfff8fc,
      emissive: new THREE.Color(hex),
      emissiveIntensity: 1.4,
      roughness: 0.15,
      metalness: 0.1,
      transparent: true,
      opacity: 0.96,
    });
    const coreMesh = new THREE.Mesh(starGeo, coreMat);

    const haloMat = new THREE.SpriteMaterial({
      map: glowTex,
      color: hex,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const haloSprite = new THREE.Sprite(haloMat);
    haloSprite.scale.set(0.95, 0.95, 1);
    coreMesh.add(haloSprite);

    const hitMesh = new THREE.Mesh(hitGeo, hitMat);
    hitMesh.userData.noteId = note.id;
    coreMesh.add(hitMesh);

    const p = initialPositions[idx];
    coreMesh.position.copy(p);
    group.add(coreMesh);

    disposables.push(coreMat, haloMat);

    return {
      note,
      basePos: p.clone(),
      phase: idx * 0.85,
      coreMesh,
      coreMat,
      haloSprite,
      haloMat,
      hitMesh,
      visible: true,
    };
  });

  // Selection orbit ring around the currently selected star
  const ringGeo = new THREE.TorusGeometry(0.42, 0.016, 10, 48);
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0xffc66d,
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
  });
  const selectedRing = new THREE.Mesh(ringGeo, ringMat);
  selectedRing.visible = false;
  group.add(selectedRing);
  disposables.push(ringGeo, ringMat);

  // Constellation edge lines linking stars of matching theme (or neighboring visible stars)
  const maxEdges = notes.length * 2;
  const edgePositions = new Float32Array(maxEdges * 2 * 3);
  const edgeGeo = new THREE.BufferGeometry();
  const edgeAttr = new THREE.BufferAttribute(edgePositions, 3);
  edgeGeo.setAttribute('position', edgeAttr);
  const edgeMat = new THREE.LineBasicMaterial({
    color: 0xe9d5ff,
    transparent: true,
    opacity: 0.36,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const constellationLines = new THREE.LineSegments(edgeGeo, edgeMat);
  constellationLines.frustumCulled = false;
  group.add(constellationLines);
  disposables.push(edgeGeo, edgeMat);

  const raycaster = new THREE.Raycaster();
  const ndcVec = new THREE.Vector2();
  let activeTheme: 'all' | KindnessTheme = 'all';
  let selectedId: string | null = notes[0]?.id ?? null;
  let hoveredId: string | null = null;
  let edgePairs: Array<[number, number]> = [];

  const rebuildEdges = () => {
    edgePairs = [];
    const byTheme = new Map<KindnessTheme, number[]>();
    stars.forEach((star, idx) => {
      const visible = activeTheme === 'all' || star.note.theme === activeTheme;
      star.visible = visible;
      if (visible) {
        const arr = byTheme.get(star.note.theme) ?? [];
        arr.push(idx);
        byTheme.set(star.note.theme, arr);
      }
    });

    byTheme.forEach((indices) => {
      for (let i = 0; i < indices.length - 1; i++) {
        edgePairs.push([indices[i], indices[i + 1]]);
      }
    });

    if (activeTheme === 'all') {
      // Gently bridge each constellation cluster so the sky reads as one connected constellation map
      const themeOrder: KindnessTheme[] = [
        'reminders',
        'late-nights',
        'quiet-strength',
        'difficult-days',
        'hope',
      ];
      for (let t = 0; t < themeOrder.length - 1; t++) {
        const curr = byTheme.get(themeOrder[t]);
        const next = byTheme.get(themeOrder[t + 1]);
        if (curr?.length && next?.length) {
          edgePairs.push([curr[curr.length - 1], next[0]]);
        }
      }
    }
  };

  rebuildEdges();

  const setFilterState = (
    _notes: KindnessNote[],
    nextTheme: 'all' | KindnessTheme,
    nextSelectedId: string | null
  ) => {
    activeTheme = nextTheme;
    selectedId = nextSelectedId;
    rebuildEdges();
  };

  const randomizeLayout = () => {
    const nextPts = generatePositions(stars.length);
    stars.forEach((star, idx) => {
      star.basePos.copy(nextPts[idx]);
    });
  };

  const intersectStars = (ndcX: number, ndcY: number): string | null => {
    ndcVec.set(ndcX, ndcY);
    raycaster.setFromCamera(ndcVec, camera);
    const activeHits = stars.filter((s) => s.visible).map((s) => s.hitMesh);
    const hits = raycaster.intersectObjects(activeHits, false);
    if (hits.length === 0) return null;
    const noteId = hits[0].object.userData.noteId;
    return typeof noteId === 'string' ? noteId : null;
  };

  const pickStar = (ndcX: number, ndcY: number): string | null => {
    return intersectStars(ndcX, ndcY);
  };

  const hoverStar = (ndcX: number, ndcY: number): string | null => {
    hoveredId = intersectStars(ndcX, ndcY);
    return hoveredId;
  };

  const update = (
    elapsed: number,
    delta: number,
    pointer: { x: number; y: number },
    reducedMotion: boolean
  ) => {
    const dt = Math.min(Math.max(delta, 0.001), 0.1);
    const t = reducedMotion ? 0.5 : elapsed;

    group.rotation.y = THREE.MathUtils.damp(
      group.rotation.y,
      pointer.x * 0.24 + Math.sin(t * 0.18) * 0.08,
      3.5,
      dt
    );
    group.rotation.x = THREE.MathUtils.damp(
      group.rotation.x,
      -pointer.y * 0.15 + Math.cos(t * 0.15) * 0.04,
      3.5,
      dt
    );

    let selectedTargetStar: StarEntity | null = null;

    stars.forEach((star) => {
      const targetScale = !star.visible
        ? 0.001
        : star.note.id === selectedId
          ? 1.55
          : star.note.id === hoveredId
            ? 1.3
            : 1.0;

      const swayY = Math.sin(t * 0.7 + star.phase) * 0.12;
      const swayX = Math.cos(t * 0.55 + star.phase) * 0.07;

      star.coreMesh.position.x = THREE.MathUtils.damp(
        star.coreMesh.position.x,
        star.basePos.x + swayX,
        4.5,
        dt
      );
      star.coreMesh.position.y = THREE.MathUtils.damp(
        star.coreMesh.position.y,
        star.basePos.y + swayY,
        4.5,
        dt
      );
      star.coreMesh.position.z = THREE.MathUtils.damp(
        star.coreMesh.position.z,
        star.basePos.z,
        4.5,
        dt
      );

      const curScale = THREE.MathUtils.damp(star.coreMesh.scale.x, targetScale, 6.5, dt);
      star.coreMesh.scale.setScalar(curScale);
      star.coreMesh.rotation.y = t * 0.45 + star.phase;

      star.coreMat.opacity = star.visible ? 0.96 : 0;
      star.coreMat.emissiveIntensity =
        star.note.id === selectedId ? 2.4 : star.note.id === hoveredId ? 1.9 : 1.25;
      star.haloMat.opacity = star.visible
        ? star.note.id === selectedId
          ? 0.95
          : star.note.id === hoveredId
            ? 0.85
            : 0.62
        : 0;

      if (star.visible && star.note.id === selectedId) {
        selectedTargetStar = star;
      }
    });

    if (selectedTargetStar) {
      const target = selectedTargetStar as StarEntity;
      selectedRing.visible = true;
      selectedRing.position.copy(target.coreMesh.position);
      selectedRing.rotation.x = Math.PI * 0.32 + Math.sin(t * 0.8) * 0.14;
      selectedRing.rotation.y = t * 0.7;
    } else {
      selectedRing.visible = false;
    }

    // Update constellation line segments
    let writeIdx = 0;
    for (let i = 0; i < edgePairs.length && i < maxEdges; i++) {
      const [a, b] = edgePairs[i];
      const pa = stars[a].coreMesh.position;
      const pb = stars[b].coreMesh.position;
      edgePositions[writeIdx++] = pa.x;
      edgePositions[writeIdx++] = pa.y;
      edgePositions[writeIdx++] = pa.z;
      edgePositions[writeIdx++] = pb.x;
      edgePositions[writeIdx++] = pb.y;
      edgePositions[writeIdx++] = pb.z;
    }
    while (writeIdx < edgePositions.length) {
      edgePositions[writeIdx++] = 0;
    }
    edgeAttr.needsUpdate = true;
    edgeGeo.setDrawRange(0, edgePairs.length * 2);

    bgField.rotation.y = t * 0.015;
  };

  const resize = (width: number, height: number) => {
    camera.aspect = width / Math.max(height, 1);
    camera.updateProjectionMatrix();
  };

  const dispose = () => {
    for (const r of disposables) r.dispose();
  };

  return {
    scene,
    camera,
    setFilterState,
    pickStar,
    hoverStar,
    randomizeLayout,
    update,
    resize,
    dispose,
  };
}
