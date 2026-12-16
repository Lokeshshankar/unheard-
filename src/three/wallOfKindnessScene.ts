import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createSoftGlowSpriteTexture, ViewportSceneController } from './sharedThreeUtils';

export interface WallOfKindnessController extends ViewportSceneController {
  pulseCapsuleBurst: () => void;
}

export function createWallOfKindnessScene(
  renderer: THREE.WebGLRenderer,
  options: { isSoftwareGl: boolean; isMobile: boolean }
): WallOfKindnessController {
  const { isSoftwareGl, isMobile } = options;
  const disposables: Array<{ dispose: () => void }> = [];

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(44, 16 / 9, 0.1, 70);
  camera.position.set(0, 0, 8.8);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04);
  scene.environment = envTex.texture;
  scene.environmentIntensity = 0.46;
  pmrem.dispose();
  disposables.push(envTex);

  const hemi = new THREE.HemisphereLight(0xf044a7, 0x130b26, 0.92);
  scene.add(hemi);

  const goldKey = new THREE.DirectionalLight(0xffc66d, 2.2);
  goldKey.position.set(4, 4, 6);
  scene.add(goldKey);

  const glowTex = createSoftGlowSpriteTexture();
  disposables.push(glowTex);

  // Twinkling cosmic sky starfield
  const starCount = isMobile ? 160 : isSoftwareGl ? 240 : 480;
  const starPos = new Float32Array(starCount * 3);
  const starCol = new Float32Array(starCount * 3);
  const STAR_HEXES = [0xfff8fc, 0xffc66d, 0xe9d5ff, 0xf044a7] as const;
  const c = new THREE.Color();

  for (let i = 0; i < starCount; i++) {
    starPos[i * 3] = (((i * 73) % 100) / 100 - 0.5) * 20;
    starPos[i * 3 + 1] = (((i * 41) % 100) / 100 - 0.5) * 10;
    starPos[i * 3 + 2] = -2 - ((i * 23) % 100) * 0.08;
    c.setHex(STAR_HEXES[i % STAR_HEXES.length]);
    starCol[i * 3] = c.r;
    starCol[i * 3 + 1] = c.g;
    starCol[i * 3 + 2] = c.b;
  }

  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  starGeo.setAttribute('color', new THREE.BufferAttribute(starCol, 3));
  const starMat = new THREE.PointsMaterial({
    size: 0.13,
    map: glowTex,
    vertexColors: true,
    transparent: true,
    opacity: 0.85,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const stars = new THREE.Points(starGeo, starMat);
  scene.add(stars);
  disposables.push(starGeo, starMat);

  // Slowly rotating constellations group
  const constellationGroup = new THREE.Group();
  scene.add(constellationGroup);

  const constPts: Array<[number, number, number]> = [
    [-4.8, 1.8, -1.8],
    [-3.4, 2.3, -2.2],
    [-2.1, 1.4, -1.9],
    [-1.1, 2.1, -2.5],
    [1.2, 2.0, -2.1],
    [2.6, 2.5, -2.4],
    [3.9, 1.6, -1.9],
    [4.9, 2.2, -2.3],
    [-3.6, -1.5, -2.2],
    [-1.9, -2.0, -2.4],
    [2.2, -1.7, -2.1],
    [3.8, -1.3, -2.4],
  ];
  const constEdges: Array<[number, number]> = [
    [0, 1],
    [1, 2],
    [2, 3],
    [4, 5],
    [5, 6],
    [6, 7],
    [8, 9],
    [10, 11],
  ];

  const cEdgeArr = new Float32Array(constEdges.length * 2 * 3);
  constEdges.forEach(([a, b], idx) => {
    const base = idx * 6;
    cEdgeArr[base] = constPts[a][0];
    cEdgeArr[base + 1] = constPts[a][1];
    cEdgeArr[base + 2] = constPts[a][2];
    cEdgeArr[base + 3] = constPts[b][0];
    cEdgeArr[base + 4] = constPts[b][1];
    cEdgeArr[base + 5] = constPts[b][2];
  });
  const cEdgeGeo = new THREE.BufferGeometry();
  cEdgeGeo.setAttribute('position', new THREE.BufferAttribute(cEdgeArr, 3));
  const cEdgeMat = new THREE.LineBasicMaterial({
    color: 0xffc66d,
    transparent: true,
    opacity: 0.42,
    blending: THREE.AdditiveBlending,
  });
  constellationGroup.add(new THREE.LineSegments(cEdgeGeo, cEdgeMat));
  disposables.push(cEdgeGeo, cEdgeMat);

  // Floating glass message capsules & glowing message orbs
  interface MessageCapsule {
    group: THREE.Group;
    coreMat: THREE.MeshStandardMaterial;
    basePos: THREE.Vector3;
    speed: number;
    phase: number;
  }

  const capsuleGeo = new THREE.CapsuleGeometry(0.24, 0.56, 8, 18);
  const coreGeo = new THREE.SphereGeometry(0.14, 14, 14);
  disposables.push(capsuleGeo, coreGeo);

  const CAPSULE_SPECS = [
    { x: -3.6, y: 0.3, z: 0.2, tint: 0xf044a7, speed: 0.65, phase: 0.1 },
    { x: -1.8, y: -0.5, z: 0.7, tint: 0xffc66d, speed: 0.55, phase: 1.2 },
    { x: 0.0, y: 0.6, z: 0.4, tint: 0xff795c, speed: 0.72, phase: 2.3 },
    { x: 1.9, y: -0.35, z: 0.6, tint: 0x8b5cf6, speed: 0.6, phase: 3.1 },
    { x: 3.6, y: 0.45, z: 0.1, tint: 0xf044a7, speed: 0.68, phase: 4.2 },
    { x: -0.8, y: 1.55, z: -0.5, tint: 0xffc66d, speed: 0.5, phase: 5.0 },
  ] as const;

  const capsules: MessageCapsule[] = CAPSULE_SPECS.map((spec) => {
    const g = new THREE.Group();
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0xe9d5ff,
      emissive: new THREE.Color(spec.tint),
      emissiveIntensity: 0.3,
      roughness: 0.06,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.48,
    });
    const capsuleMesh = new THREE.Mesh(capsuleGeo, glassMat);
    capsuleMesh.rotation.z = 0.25;
    g.add(capsuleMesh);

    const coreMat = new THREE.MeshStandardMaterial({
      color: 0xfff8fc,
      emissive: new THREE.Color(spec.tint),
      emissiveIntensity: 1.4,
    });
    const orbMesh = new THREE.Mesh(coreGeo, coreMat);
    g.add(orbMesh);

    g.position.set(spec.x, spec.y, spec.z);
    scene.add(g);
    disposables.push(glassMat, coreMat);

    return {
      group: g,
      coreMat,
      basePos: new THREE.Vector3(spec.x, spec.y, spec.z),
      speed: spec.speed,
      phase: spec.phase,
    };
  });

  let burstEnergy = 0;

  const pulseCapsuleBurst = () => {
    burstEnergy = 1.2;
  };

  const update = (
    elapsed: number,
    delta: number,
    pointer: { x: number; y: number },
    reducedMotion: boolean
  ) => {
    const dt = Math.min(Math.max(delta, 0.001), 0.1);
    const t = reducedMotion ? 0.5 : elapsed;
    burstEnergy = THREE.MathUtils.damp(burstEnergy, 0, 2.8, dt);

    camera.position.x = THREE.MathUtils.damp(camera.position.x, pointer.x * 0.45, 3.8, dt);
    camera.position.y = THREE.MathUtils.damp(camera.position.y, pointer.y * 0.28, 3.8, dt);
    camera.lookAt(0, 0, 0);

    stars.rotation.y = t * 0.018;
    constellationGroup.rotation.z = Math.sin(t * 0.12) * 0.05;
    constellationGroup.rotation.y = t * 0.025;

    capsules.forEach((cap, idx) => {
      cap.group.position.y =
        cap.basePos.y +
        (reducedMotion ? 0 : Math.sin(t * cap.speed + cap.phase) * 0.28 + burstEnergy * 0.2);
      cap.group.rotation.y = t * 0.35 + idx;
      cap.group.rotation.x = Math.sin(t * 0.4 + idx) * 0.18;
      cap.coreMat.emissiveIntensity =
        1.3 + Math.sin(t * 1.5 + cap.phase) * 0.25 + burstEnergy * 1.1;
    });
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

  return { scene, camera, pulseCapsuleBurst, update, resize, dispose };
}
