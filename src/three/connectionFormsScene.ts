import * as THREE from 'three';
import { createAuraDiscTexture, createSoftGlowSpriteTexture, ViewportSceneController } from './sharedThreeUtils';

export function createConnectionFormsScene(
  _renderer: THREE.WebGLRenderer,
  opts: { isSoftwareGl: boolean; isMobile: boolean }
): ViewportSceneController {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 40);
  camera.position.set(0, 0.1, 6.2);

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

  scene.add(new THREE.AmbientLight(0xe9d5ff, 0.78));

  const leftLight = new THREE.PointLight(0x8b5cf6, 4.5, 14, 1.5);
  leftLight.position.set(-2.2, 1.1, 2.6);
  scene.add(leftLight);

  const rightLight = new THREE.PointLight(0xff795c, 4.5, 14, 1.5);
  rightLight.position.set(2.2, -0.8, 2.6);
  scene.add(rightLight);

  const centerLight = new THREE.PointLight(0xffc66d, 3.6, 12, 1.6);
  centerLight.position.set(0, 0.4, 2.2);
  scene.add(centerLight);

  // Backdrop Aura
  const auraTex = trackTex(createAuraDiscTexture('rgba(240, 68, 167, 0.36)', 'rgba(139, 92, 246, 0.16)'));
  const auraMat = trackMat(
    new THREE.SpriteMaterial({
      map: auraTex,
      transparent: true,
      opacity: 0.75,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const auraSprite = new THREE.Sprite(auraMat);
  auraSprite.scale.set(7.4, 5.8, 1);
  auraSprite.position.set(0, 0, -1.8);
  root.add(auraSprite);

  // Form A: Electric Violet / Lavender Translucent Energy Form
  const leftFormGroup = new THREE.Group();
  leftFormGroup.position.set(-1.38, 0.08, 0);
  root.add(leftFormGroup);

  const leftMat = opts.isSoftwareGl || opts.isMobile
    ? trackMat(
        new THREE.MeshStandardMaterial({
          color: 0x8b5cf6,
          emissive: 0x4c1d95,
          emissiveIntensity: 0.75,
          roughness: 0.16,
          metalness: 0.18,
          transparent: true,
          opacity: 0.9,
        })
      )
    : trackMat(
        new THREE.MeshPhysicalMaterial({
          color: 0xa78bfa,
          emissive: 0x6d28d9,
          emissiveIntensity: 0.55,
          roughness: 0.1,
          metalness: 0.05,
          transmission: 0.65,
          thickness: 1.0,
          ior: 1.45,
          transparent: true,
          opacity: 0.94,
        })
      );

  const leftSphere = new THREE.Mesh(trackGeo(new THREE.IcosahedronGeometry(0.68, 3)), leftMat);
  leftFormGroup.add(leftSphere);

  const leftHalo = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.95, 0.02, 12, 64)),
    trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xe9d5ff,
        transparent: true,
        opacity: 0.55,
        blending: THREE.AdditiveBlending,
      })
    )
  );
  leftHalo.rotation.set(1.05, 0.35, 0);
  leftFormGroup.add(leftHalo);

  // Form B: Neon Magenta / Coral-Gold Translucent Energy Form
  const rightFormGroup = new THREE.Group();
  rightFormGroup.position.set(1.38, -0.06, 0);
  root.add(rightFormGroup);

  const rightMat = opts.isSoftwareGl || opts.isMobile
    ? trackMat(
        new THREE.MeshStandardMaterial({
          color: 0xf044a7,
          emissive: 0xff795c,
          emissiveIntensity: 0.7,
          roughness: 0.16,
          metalness: 0.18,
          transparent: true,
          opacity: 0.9,
        })
      )
    : trackMat(
        new THREE.MeshPhysicalMaterial({
          color: 0xf472b6,
          emissive: 0xff795c,
          emissiveIntensity: 0.52,
          roughness: 0.1,
          metalness: 0.05,
          transmission: 0.65,
          thickness: 1.0,
          ior: 1.45,
          transparent: true,
          opacity: 0.94,
        })
      );

  const rightSphere = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.66, 36, 36)), rightMat);
  rightFormGroup.add(rightSphere);

  const rightHalo = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.95, 0.02, 12, 64)),
    trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xffc66d,
        transparent: true,
        opacity: 0.58,
        blending: THREE.AdditiveBlending,
      })
    )
  );
  rightHalo.rotation.set(-1.05, -0.35, 0);
  rightFormGroup.add(rightHalo);

  // Flowing Light Ribbons Connecting Both Forms
  const ribbonCurves = [
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(-1.35, 0.08, 0),
      new THREE.Vector3(-0.52, 0.58, 0.42),
      new THREE.Vector3(0.52, -0.46, -0.35),
      new THREE.Vector3(1.35, -0.06, 0),
    ]),
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(-1.35, 0.08, 0),
      new THREE.Vector3(-0.45, -0.52, -0.38),
      new THREE.Vector3(0.45, 0.48, 0.36),
      new THREE.Vector3(1.35, -0.06, 0),
    ]),
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(-1.35, 0.08, 0),
      new THREE.Vector3(0, 0.12, 0.25),
      new THREE.Vector3(1.35, -0.06, 0),
    ]),
  ];

  const ribbonColors = [0xf044a7, 0xffc66d, 0xe9d5ff];
  const ribbons: THREE.Mesh[] = ribbonCurves.map((curve, idx) => {
    const geo = trackGeo(new THREE.TubeGeometry(curve, 56, idx === 2 ? 0.025 : 0.018, 10, false));
    const mat = trackMat(
      new THREE.MeshBasicMaterial({
        color: ribbonColors[idx],
        transparent: true,
        opacity: idx === 2 ? 0.65 : 0.48,
        blending: THREE.AdditiveBlending,
      })
    );
    const mesh = new THREE.Mesh(geo, mat);
    root.add(mesh);
    return mesh;
  });

  // Flowing Energy Sparks Along the Ribbons
  const sparkCount = opts.isSoftwareGl ? 65 : 130;
  const sparkPos = new Float32Array(sparkCount * 3);
  const sparkCol = new Float32Array(sparkCount * 3);
  const sparkMeta: Array<{ curveIndex: number; offset: number; speed: number }> = [];
  const palette = [new THREE.Color(0x8b5cf6), new THREE.Color(0xf044a7), new THREE.Color(0xffc66d), new THREE.Color(0xfff8fc)];

  for (let i = 0; i < sparkCount; i++) {
    const curveIndex = i % ribbonCurves.length;
    const offset = Math.random();
    sparkMeta.push({
      curveIndex,
      offset,
      speed: 0.14 + Math.random() * 0.18,
    });
    const pt = ribbonCurves[curveIndex].getPoint(offset);
    sparkPos[i * 3] = pt.x;
    sparkPos[i * 3 + 1] = pt.y;
    sparkPos[i * 3 + 2] = pt.z;

    const c = palette[i % palette.length];
    sparkCol[i * 3] = c.r;
    sparkCol[i * 3 + 1] = c.g;
    sparkCol[i * 3 + 2] = c.b;
  }

  const sparkGeo = trackGeo(new THREE.BufferGeometry());
  sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPos, 3));
  sparkGeo.setAttribute('color', new THREE.BufferAttribute(sparkCol, 3));

  const sparkTex = trackTex(createSoftGlowSpriteTexture());
  const sparkMat = trackMat(
    new THREE.PointsMaterial({
      size: opts.isMobile ? 0.14 : 0.17,
      map: sparkTex,
      vertexColors: true,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const sparks = new THREE.Points(sparkGeo, sparkMat);
  root.add(sparks);

  const tempVec = new THREE.Vector3();

  return {
    scene,
    camera,
    update(elapsed, delta, pointer, reducedMotion) {
      const dt = Math.min(Math.max(delta, 0.001), 0.1);
      const t = reducedMotion ? 1.0 : elapsed;

      root.rotation.y = THREE.MathUtils.damp(root.rotation.y, pointer.x * 0.25, 4.0, dt);
      root.rotation.x = THREE.MathUtils.damp(root.rotation.x, -pointer.y * 0.16, 4.0, dt);

      const drift = Math.sin(t * 0.95) * 0.12;
      leftFormGroup.position.x = -1.32 + drift;
      leftFormGroup.position.y = 0.08 + Math.sin(t * 1.1) * 0.08;
      leftSphere.rotation.y = t * 0.28;
      leftHalo.rotation.z = t * 0.36;

      rightFormGroup.position.x = 1.32 - drift;
      rightFormGroup.position.y = -0.06 + Math.cos(t * 1.1) * 0.08;
      rightSphere.rotation.y = -t * 0.28;
      rightHalo.rotation.z = -t * 0.36;

      ribbons.forEach((ribbon, idx) => {
        ribbon.rotation.x = Math.sin(t * 0.7 + idx) * 0.08;
      });

      const posAttr = sparkGeo.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < sparkCount; i++) {
        const meta = sparkMeta[i];
        const progress = (meta.offset + t * meta.speed) % 1;
        ribbonCurves[meta.curveIndex].getPoint(progress, tempVec);
        const spread = Math.sin(t * 2 + i) * 0.07;
        posAttr.setXYZ(i, tempVec.x, tempVec.y + spread, tempVec.z + spread * 0.6);
      }
      posAttr.needsUpdate = true;
    },
    resize(width, height) {
      const aspect = width / Math.max(height, 1);
      camera.aspect = aspect;
      camera.position.z = aspect < 1.1 ? 7.2 : 5.8;
      camera.updateProjectionMatrix();
    },
    dispose() {
      disposableGeometries.forEach((g) => g.dispose());
      disposableMaterials.forEach((m) => m.dispose());
      disposableTextures.forEach((tx) => tx.dispose());
    },
  };
}
