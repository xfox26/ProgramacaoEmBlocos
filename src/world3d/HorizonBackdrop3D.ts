import * as THREE from 'three';
import type { GraphicsQuality, LevelTheme } from '../types';

export interface HorizonBackdropHandle {
  group: THREE.Group;
  update(elapsedSeconds: number, dt: number): void;
  dispose(): void;
}

type UpdateCallback = (elapsedSeconds: number, dt: number) => void;

class BackdropResourceTracker {
  private readonly geometries = new Set<THREE.BufferGeometry>();
  private readonly materials = new Set<THREE.Material>();
  private readonly textures = new Set<THREE.Texture>();
  private disposed = false;

  public geo<T extends THREE.BufferGeometry>(geometry: T): T {
    this.geometries.add(geometry);
    return geometry;
  }

  public mat<T extends THREE.Material>(material: T): T {
    this.materials.add(material);
    return material;
  }

  public tex<T extends THREE.Texture>(texture: T): T {
    this.textures.add(texture);
    return texture;
  }

  public disposeAll(root: THREE.Object3D): void {
    if (this.disposed) return;
    this.disposed = true;

    root.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.Points || obj instanceof THREE.Line) {
        if (obj.geometry) {
          this.geometries.add(obj.geometry);
        }
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          if (m) this.materials.add(m);
        }
      }
    });

    for (const material of this.materials) {
      const candidate = material as THREE.MeshStandardMaterial;
      if (candidate.map) this.textures.add(candidate.map);
      if (candidate.alphaMap) this.textures.add(candidate.alphaMap);
      if (candidate.emissiveMap) this.textures.add(candidate.emissiveMap);
      material.dispose();
    }
    for (const geometry of this.geometries) {
      geometry.dispose();
    }
    for (const texture of this.textures) {
      texture.dispose();
    }

    this.materials.clear();
    this.geometries.clear();
    this.textures.clear();
  }
}

function disableShadows(obj: THREE.Object3D): void {
  obj.traverse((child) => {
    child.castShadow = false;
    child.receiveShadow = false;
  });
}

function createStylizedTree(
  tracker: BackdropResourceTracker,
  trunkGeo: THREE.BufferGeometry,
  canopyGeo: THREE.BufferGeometry,
  trunkMat: THREE.Material,
  canopyMat: THREE.Material,
  scale = 1,
): THREE.Group {
  const tree = new THREE.Group();
  const trunk = new THREE.Mesh(trunkGeo, trunkMat);
  trunk.position.y = 0.65;
  tree.add(trunk);

  const canopyA = new THREE.Mesh(canopyGeo, canopyMat);
  canopyA.position.set(0, 1.55, 0);
  canopyA.scale.set(1.0, 1.1, 1.0);
  tree.add(canopyA);

  const canopyB = new THREE.Mesh(canopyGeo, canopyMat);
  canopyB.position.set(0.42, 1.28, 0.2);
  canopyB.scale.set(0.68, 0.74, 0.68);
  tree.add(canopyB);

  // Keep tracker reference intentional for consistent helper signature
  void tracker;
  tree.scale.setScalar(scale);
  return tree;
}

function buildMeadowBackdrop(
  root: THREE.Group,
  safeRadius: number,
  quality: GraphicsQuality,
  tracker: BackdropResourceTracker,
  updaters: UpdateCallback[],
): void {
  const isHigh = quality === 'high';

  // Colinas verdes suaves low-poly em 360°
  const hillsGroup = new THREE.Group();
  hillsGroup.name = 'meadow-hills';
  const hillGeo = tracker.geo(new THREE.SphereGeometry(1, isHigh ? 10 : 7, 6, 0, Math.PI * 2, 0, Math.PI * 0.56));
  const nearHillMat = tracker.mat(
    new THREE.MeshStandardMaterial({ color: '#78cc6f', roughness: 0.92, flatShading: true }),
  );
  const midHillMat = tracker.mat(
    new THREE.MeshStandardMaterial({ color: '#64bc63', roughness: 0.94, flatShading: true }),
  );
  const farHillMat = tracker.mat(
    new THREE.MeshStandardMaterial({ color: '#8ad48a', roughness: 0.96, flatShading: true }),
  );

  const innerCount = isHigh ? 8 : 5;
  for (let i = 0; i < innerCount; i++) {
    const angle = (i / innerCount) * Math.PI * 2 + 0.28;
    const rx = 5.4 + (i % 3) * 1.4;
    const ry = 2.4 + (i % 3) * 0.85;
    const rz = 4.8 + ((i + 1) % 3) * 1.2;
    const dist = safeRadius + Math.max(rx, rz) + 2.2 + (i % 2) * 2.4;

    const hill = new THREE.Mesh(hillGeo, i % 2 === 0 ? nearHillMat : midHillMat);
    hill.position.set(Math.cos(angle) * dist, -1.25, Math.sin(angle) * dist);
    hill.scale.set(rx, ry, rz);
    hill.rotation.y = angle;
    hillsGroup.add(hill);
  }

  if (isHigh) {
    const outerCount = 6;
    for (let i = 0; i < outerCount; i++) {
      const angle = (i / outerCount) * Math.PI * 2 + 0.72;
      const rx = 7.8 + (i % 2) * 2.2;
      const ry = 3.8 + (i % 3) * 1.1;
      const dist = safeRadius + rx + 9.2;

      const hill = new THREE.Mesh(hillGeo, farHillMat);
      hill.position.set(Math.cos(angle) * dist, -1.6, Math.sin(angle) * dist);
      hill.scale.set(rx, ry, rx * 0.85);
      hill.rotation.y = angle * 1.3;
      hillsGroup.add(hill);
    }
  }
  root.add(hillsGroup);

  // Landmark Norte (-Z): Moinho de vento aconchegante com pás girando
  const windmill = new THREE.Group();
  windmill.name = 'meadow-windmill';
  const windmillDist = safeRadius + 5.6;
  windmill.position.set(0, -0.35, -windmillDist);

  const moundMat = tracker.mat(
    new THREE.MeshStandardMaterial({ color: '#6ec668', roughness: 0.92, flatShading: true }),
  );
  const mound = new THREE.Mesh(hillGeo, moundMat);
  mound.scale.set(4.2, 1.5, 3.8);
  mound.position.y = -0.9;
  windmill.add(mound);

  const stoneMat = tracker.mat(
    new THREE.MeshStandardMaterial({ color: '#b4bcc8', roughness: 0.9, flatShading: true }),
  );
  const plasterMat = tracker.mat(
    new THREE.MeshStandardMaterial({ color: '#fff4df', roughness: 0.82 }),
  );
  const roofMat = tracker.mat(
    new THREE.MeshStandardMaterial({ color: '#d85c43', roughness: 0.76, flatShading: true }),
  );
  const woodMat = tracker.mat(
    new THREE.MeshStandardMaterial({ color: '#8f5b34', roughness: 0.86 }),
  );
  const sailMat = tracker.mat(
    new THREE.MeshStandardMaterial({ color: '#fff8ea', roughness: 0.7, side: THREE.DoubleSide }),
  );
  const warmWindowMat = tracker.mat(
    new THREE.MeshBasicMaterial({ color: '#ffe58f' }),
  );

  const basePlinth = new THREE.Mesh(tracker.geo(new THREE.CylinderGeometry(1.38, 1.62, 0.9, 8)), stoneMat);
  basePlinth.position.y = 0.65;
  windmill.add(basePlinth);

  const tower = new THREE.Mesh(tracker.geo(new THREE.CylinderGeometry(0.95, 1.36, 3.25, 8)), plasterMat);
  tower.position.y = 2.7;
  windmill.add(tower);

  const roof = new THREE.Mesh(tracker.geo(new THREE.ConeGeometry(1.22, 1.45, 8)), roofMat);
  roof.position.y = 5.0;
  windmill.add(roof);

  const door = new THREE.Mesh(tracker.geo(new THREE.BoxGeometry(0.56, 0.95, 0.16)), woodMat);
  door.position.set(0, 1.15, 1.36);
  windmill.add(door);

  const windowMesh = new THREE.Mesh(tracker.geo(new THREE.BoxGeometry(0.46, 0.46, 0.14)), warmWindowMat);
  windowMesh.position.set(0, 2.55, 1.16);
  windmill.add(windowMesh);

  const hub = new THREE.Mesh(tracker.geo(new THREE.CylinderGeometry(0.22, 0.26, 0.55, 8)), woodMat);
  hub.rotation.x = Math.PI / 2;
  hub.position.set(0, 3.85, 1.12);
  windmill.add(hub);

  const bladesGroup = new THREE.Group();
  bladesGroup.name = 'windmill-blades';
  bladesGroup.position.set(0, 3.85, 1.38);

  const sparGeo = tracker.geo(new THREE.BoxGeometry(0.11, 2.35, 0.08));
  const sailGeo = tracker.geo(new THREE.BoxGeometry(0.56, 1.68, 0.04));

  for (let i = 0; i < 4; i++) {
    const arm = new THREE.Group();
    arm.rotation.z = (i * Math.PI) / 2 + 0.35;

    const spar = new THREE.Mesh(sparGeo, woodMat);
    spar.position.y = 1.18;
    arm.add(spar);

    const sail = new THREE.Mesh(sailGeo, sailMat);
    sail.position.set(0.32, 1.38, 0.02);
    sail.rotation.y = 0.16;
    arm.add(sail);

    bladesGroup.add(arm);
  }
  windmill.add(bladesGroup);
  root.add(windmill);

  updaters.push((_elapsed, dt) => {
    bladesGroup.rotation.z -= dt * 0.85;
  });

  // Casinha fofa + cerca distante no quadrante NE
  const cottageGroup = new THREE.Group();
  cottageGroup.name = 'meadow-cottage';
  const cottageAngle = -Math.PI * 0.24;
  const cottageDist = safeRadius + 6.4;
  cottageGroup.position.set(
    Math.cos(cottageAngle) * cottageDist,
    -0.45,
    Math.sin(cottageAngle) * cottageDist,
  );
  cottageGroup.lookAt(0, -0.45, 0);

  const cottageBody = new THREE.Mesh(tracker.geo(new THREE.BoxGeometry(1.9, 1.35, 1.55)), plasterMat);
  cottageBody.position.y = 0.7;
  cottageGroup.add(cottageBody);

  const cottageRoof = new THREE.Mesh(tracker.geo(new THREE.ConeGeometry(1.55, 1.05, 4)), roofMat);
  cottageRoof.rotation.y = Math.PI / 4;
  cottageRoof.position.y = 1.88;
  cottageGroup.add(cottageRoof);

  const chimney = new THREE.Mesh(tracker.geo(new THREE.BoxGeometry(0.28, 0.72, 0.28)), stoneMat);
  chimney.position.set(0.5, 2.02, -0.2);
  cottageGroup.add(chimney);

  const cottageDoor = new THREE.Mesh(tracker.geo(new THREE.BoxGeometry(0.42, 0.72, 0.08)), woodMat);
  cottageDoor.position.set(-0.28, 0.4, 0.78);
  cottageGroup.add(cottageDoor);

  const cottageWin = new THREE.Mesh(tracker.geo(new THREE.BoxGeometry(0.42, 0.38, 0.08)), warmWindowMat);
  cottageWin.position.set(0.42, 0.78, 0.78);
  cottageGroup.add(cottageWin);

  root.add(cottageGroup);

  // Cerca distante curvando suavemente ao longo da colina Norte-Oeste
  const fenceGroup = new THREE.Group();
  fenceGroup.name = 'meadow-distant-fence';
  const postGeo = tracker.geo(new THREE.BoxGeometry(0.14, 0.72, 0.14));
  const railGeo = tracker.geo(new THREE.BoxGeometry(1.55, 0.09, 0.08));
  const fenceCount = isHigh ? 6 : 3;
  const fenceRadius = safeRadius + 4.4;
  for (let i = 0; i < fenceCount; i++) {
    const theta = -Math.PI * 0.74 + i * 0.11;
    const seg = new THREE.Group();
    seg.position.set(Math.cos(theta) * fenceRadius, -0.5, Math.sin(theta) * fenceRadius);
    seg.lookAt(0, -0.5, 0);

    const post = new THREE.Mesh(postGeo, woodMat);
    post.position.y = 0.36;
    seg.add(post);

    if (i < fenceCount - 1) {
      const railTop = new THREE.Mesh(railGeo, woodMat);
      railTop.position.set(0.75, 0.54, 0);
      seg.add(railTop);
      const railBot = new THREE.Mesh(railGeo, woodMat);
      railBot.position.set(0.75, 0.28, 0);
      seg.add(railBot);
    }
    fenceGroup.add(seg);
  }
  root.add(fenceGroup);

  // Árvores distantes complementares em high
  if (isHigh) {
    const treesGroup = new THREE.Group();
    treesGroup.name = 'meadow-distant-trees';
    const trunkGeo = tracker.geo(new THREE.CylinderGeometry(0.14, 0.2, 1.3, 6));
    const canopyGeo = tracker.geo(new THREE.IcosahedronGeometry(0.85, 0));
    const canopyMat = tracker.mat(
      new THREE.MeshStandardMaterial({ color: '#47a85b', roughness: 0.88, flatShading: true }),
    );
    const treeAngles = [-2.55, -2.1, -0.98, 0.45, 1.65, 2.75];
    treeAngles.forEach((theta, idx) => {
      const dist = safeRadius + 4.8 + (idx % 3) * 2.1;
      const tree = createStylizedTree(tracker, trunkGeo, canopyGeo, woodMat, canopyMat, 1.05 + (idx % 2) * 0.35);
      tree.position.set(Math.cos(theta) * dist, -0.55, Math.sin(theta) * dist);
      treesGroup.add(tree);
    });
    root.add(treesGroup);
  }
}

function buildParkBackdrop(
  root: THREE.Group,
  safeRadius: number,
  quality: GraphicsQuality,
  tracker: BackdropResourceTracker,
  updaters: UpdateCallback[],
): void {
  const isHigh = quality === 'high';

  // Colinas Golden Hour
  const hillsGroup = new THREE.Group();
  hillsGroup.name = 'park-hills';
  const hillGeo = tracker.geo(new THREE.SphereGeometry(1, isHigh ? 10 : 7, 6, 0, Math.PI * 2, 0, Math.PI * 0.56));
  const hillColors = ['#90c45e', '#b3be59', '#cfa95c'];
  const hillMats = hillColors.map((color) =>
    tracker.mat(new THREE.MeshStandardMaterial({ color, roughness: 0.92, flatShading: true })),
  );

  const hillCount = isHigh ? 10 : 5;
  for (let i = 0; i < hillCount; i++) {
    const angle = (i / hillCount) * Math.PI * 2 + 0.18;
    const rx = 5.6 + (i % 3) * 1.5;
    const ry = 2.2 + (i % 3) * 0.8;
    const dist = safeRadius + rx + 2.4 + (i % 2) * 3.8;

    const hill = new THREE.Mesh(hillGeo, hillMats[i % hillMats.length]!);
    hill.position.set(Math.cos(angle) * dist, -1.25, Math.sin(angle) * dist);
    hill.scale.set(rx, ry, rx * 0.88);
    hill.rotation.y = angle;
    hillsGroup.add(hill);
  }
  root.add(hillsGroup);

  // Landmark Norte (-Z): Coreto / Pavilhão Dourado
  const gazebo = new THREE.Group();
  gazebo.name = 'park-gazebo';
  const gazeboDist = safeRadius + 5.2;
  gazebo.position.set(0, -0.35, -gazeboDist);

  const terraceMat = tracker.mat(
    new THREE.MeshStandardMaterial({ color: '#e9dec4', roughness: 0.85, flatShading: true }),
  );
  const goldRoofMat = tracker.mat(
    new THREE.MeshStandardMaterial({
      color: '#e5a93c',
      roughness: 0.42,
      metalness: 0.25,
      flatShading: true,
    }),
  );
  const pillarMat = tracker.mat(
    new THREE.MeshStandardMaterial({ color: '#fff4da', roughness: 0.72 }),
  );
  const lanternGlowMat = tracker.mat(
    new THREE.MeshBasicMaterial({ color: '#ffe680' }),
  );

  const stepBase = new THREE.Mesh(tracker.geo(new THREE.CylinderGeometry(2.35, 2.6, 0.35, 8)), terraceMat);
  stepBase.position.y = 0.2;
  gazebo.add(stepBase);

  const deck = new THREE.Mesh(tracker.geo(new THREE.CylinderGeometry(1.98, 2.15, 0.36, 8)), terraceMat);
  deck.position.y = 0.55;
  gazebo.add(deck);

  const rail = new THREE.Mesh(tracker.geo(new THREE.TorusGeometry(1.78, 0.07, 6, 16)), pillarMat);
  rail.rotation.x = Math.PI / 2;
  rail.position.y = 1.25;
  gazebo.add(rail);

  const pillarGeo = tracker.geo(new THREE.CylinderGeometry(0.09, 0.11, 2.25, 6));
  for (let i = 0; i < 6; i++) {
    const theta = (i / 6) * Math.PI * 2 + Math.PI / 6;
    const pillar = new THREE.Mesh(pillarGeo, pillarMat);
    pillar.position.set(Math.cos(theta) * 1.72, 1.82, Math.sin(theta) * 1.72);
    gazebo.add(pillar);
  }

  const cornice = new THREE.Mesh(tracker.geo(new THREE.CylinderGeometry(2.12, 2.02, 0.22, 8)), pillarMat);
  cornice.position.y = 3.0;
  gazebo.add(cornice);

  const domeRoof = new THREE.Mesh(tracker.geo(new THREE.ConeGeometry(2.28, 1.55, 8)), goldRoofMat);
  domeRoof.position.y = 3.85;
  gazebo.add(domeRoof);

  const finial = new THREE.Mesh(tracker.geo(new THREE.OctahedronGeometry(0.24, 0)), goldRoofMat);
  finial.position.y = 4.78;
  gazebo.add(finial);

  const hangingLantern = new THREE.Group();
  hangingLantern.name = 'gazebo-lantern';
  hangingLantern.position.set(0, 2.95, 0);

  const cord = new THREE.Mesh(tracker.geo(new THREE.CylinderGeometry(0.025, 0.025, 0.45, 5)), goldRoofMat);
  cord.position.y = -0.22;
  hangingLantern.add(cord);

  const bulb = new THREE.Mesh(tracker.geo(new THREE.SphereGeometry(0.22, 8, 6)), lanternGlowMat);
  bulb.position.y = -0.52;
  hangingLantern.add(bulb);
  gazebo.add(hangingLantern);

  root.add(gazebo);

  updaters.push((elapsed) => {
    hangingLantern.rotation.z = Math.sin(elapsed * 1.35) * 0.08;
    hangingLantern.rotation.x = Math.cos(elapsed * 1.05) * 0.05;
  });

  // Silhuetas de árvores floridas ao longe
  const treesGroup = new THREE.Group();
  treesGroup.name = 'park-blossom-trees';
  const trunkGeo = tracker.geo(new THREE.CylinderGeometry(0.15, 0.22, 1.45, 6));
  const canopyGeo = tracker.geo(new THREE.IcosahedronGeometry(0.95, 0));
  const trunkMat = tracker.mat(
    new THREE.MeshStandardMaterial({ color: '#7a4f30', roughness: 0.9 }),
  );
  const blossomMats = ['#f497b6', '#f7b267', '#ffd166', '#72b852'].map((color) =>
    tracker.mat(new THREE.MeshStandardMaterial({ color, roughness: 0.84, flatShading: true })),
  );

  const treeCount = isHigh ? 10 : 4;
  for (let i = 0; i < treeCount; i++) {
    // Pula a direção exatamente Norte (-PI/2) para não tapar o coreto
    let theta = (i / treeCount) * Math.PI * 2 + 0.35;
    if (Math.abs(Math.sin(theta) + 1) < 0.08 && Math.abs(Math.cos(theta)) < 0.25) {
      theta += 0.38;
    }
    const dist = safeRadius + 4.4 + (i % 3) * 2.4;
    const tree = createStylizedTree(
      tracker,
      trunkGeo,
      canopyGeo,
      trunkMat,
      blossomMats[i % blossomMats.length]!,
      1.1 + (i % 3) * 0.25,
    );
    tree.position.set(Math.cos(theta) * dist, -0.5, Math.sin(theta) * dist);
    treesGroup.add(tree);
  }
  root.add(treesGroup);

  // 2 raios de sol diagonais sutis (somente em quality === 'high')
  if (isHigh) {
    const raysGroup = new THREE.Group();
    raysGroup.name = 'park-god-rays';
    const rayGeo = tracker.geo(new THREE.PlaneGeometry(3.8, 22));
    const rayMaterials: THREE.MeshBasicMaterial[] = [];

    const raySpecs = [
      { x: safeRadius * 0.65, y: 7.4, z: -(safeRadius + 4.2), rotY: -0.35, rotZ: -0.58 },
      { x: safeRadius + 4.0, y: 6.8, z: -safeRadius * 0.32, rotY: -0.82, rotZ: -0.54 },
    ];

    raySpecs.forEach((spec, idx) => {
      const mat = tracker.mat(
        new THREE.MeshBasicMaterial({
          color: '#ffe5a3',
          transparent: true,
          opacity: 0.06,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
          fog: false,
        }),
      );
      rayMaterials.push(mat);

      const beam = new THREE.Mesh(rayGeo, mat);
      beam.name = `park-god-ray-${idx}`;
      beam.position.set(spec.x, spec.y, spec.z);
      beam.rotation.set(0.12, spec.rotY, spec.rotZ);
      beam.renderOrder = 2;
      raysGroup.add(beam);
    });

    root.add(raysGroup);

    updaters.push((elapsed) => {
      rayMaterials.forEach((mat, idx) => {
        mat.opacity = 0.055 + Math.sin(elapsed * 0.65 + idx * 1.9) * 0.015;
      });
    });
  }
}

function createMiniPalmTree(
  tracker: BackdropResourceTracker,
  trunkMat: THREE.Material,
  frondMat: THREE.Material,
  scale = 1,
): THREE.Group {
  const palm = new THREE.Group();
  const segGeo = tracker.geo(new THREE.CylinderGeometry(0.1, 0.13, 0.85, 6));

  const seg1 = new THREE.Mesh(segGeo, trunkMat);
  seg1.position.set(0, 0.4, 0);
  seg1.rotation.z = 0.14;
  palm.add(seg1);

  const seg2 = new THREE.Mesh(segGeo, trunkMat);
  seg2.position.set(-0.14, 1.15, 0);
  seg2.rotation.z = 0.28;
  palm.add(seg2);

  const crown = new THREE.Group();
  crown.position.set(-0.3, 1.62, 0);
  const frondGeo = tracker.geo(new THREE.ConeGeometry(0.24, 1.35, 4));
  for (let i = 0; i < 5; i++) {
    const frondWrap = new THREE.Group();
    frondWrap.rotation.y = (i / 5) * Math.PI * 2;
    const frond = new THREE.Mesh(frondGeo, frondMat);
    frond.rotation.z = -1.18;
    frond.position.set(0.55, -0.08, 0);
    frond.scale.set(0.7, 1.0, 0.35);
    frondWrap.add(frond);
    crown.add(frondWrap);
  }
  palm.add(crown);
  palm.scale.setScalar(scale);
  return palm;
}

function buildBeachBackdrop(
  root: THREE.Group,
  safeRadius: number,
  quality: GraphicsQuality,
  tracker: BackdropResourceTracker,
  updaters: UpdateCallback[],
): void {
  const isHigh = quality === 'high';

  // Plano de oceano infinito estilizado em y = -0.58
  const oceanGeo = tracker.geo(new THREE.CircleGeometry(105, isHigh ? 48 : 24));
  const oceanMat = tracker.mat(
    new THREE.MeshStandardMaterial({
      color: '#1484bc',
      roughness: 0.3,
      metalness: 0.08,
      emissive: '#0a4366',
      emissiveIntensity: 0.28,
    }),
  );
  const ocean = new THREE.Mesh(oceanGeo, oceanMat);
  ocean.name = 'beach-ocean';
  ocean.rotation.x = -Math.PI / 2;
  ocean.position.y = -0.58;
  root.add(ocean);

  const foamMat = tracker.mat(
    new THREE.MeshBasicMaterial({
      color: '#e0f7ff',
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );

  // Sutil ondulação da superfície do oceano
  updaters.push((elapsed) => {
    ocean.position.y = -0.58 + Math.sin(elapsed * 1.1) * 0.02;
  });

  // Ilhotas distantes com mini coqueiros (4 em high, 2 em low)
  const isletsGroup = new THREE.Group();
  isletsGroup.name = 'beach-islets';
  const sandGeo = tracker.geo(new THREE.SphereGeometry(1, isHigh ? 10 : 7, 6, 0, Math.PI * 2, 0, Math.PI * 0.5));
  const sandMat = tracker.mat(
    new THREE.MeshStandardMaterial({ color: '#f2d68d', roughness: 0.9, flatShading: true }),
  );
  const trunkMat = tracker.mat(
    new THREE.MeshStandardMaterial({ color: '#9c6b3b', roughness: 0.88 }),
  );
  const frondMat = tracker.mat(
    new THREE.MeshStandardMaterial({ color: '#42b359', roughness: 0.82, flatShading: true }),
  );

  const isletSpecs = isHigh
    ? [
        { angle: -0.45, distOffset: 6.2, rx: 3.1, ry: 0.85, palms: 2 },
        { angle: 0.68, distOffset: 7.4, rx: 2.7, ry: 0.72, palms: 1 },
        { angle: 2.35, distOffset: 6.8, rx: 3.3, ry: 0.9, palms: 2 },
        { angle: -2.42, distOffset: 5.8, rx: 2.5, ry: 0.7, palms: 1 },
      ]
    : [
        { angle: -0.45, distOffset: 6.4, rx: 3.0, ry: 0.8, palms: 1 },
        { angle: 2.4, distOffset: 6.8, rx: 2.8, ry: 0.78, palms: 1 },
      ];

  const foamRings: THREE.Mesh[] = [];
  isletSpecs.forEach((spec, idx) => {
    const islet = new THREE.Group();
    islet.name = `beach-islet-${idx}`;
    const dist = safeRadius + spec.rx + spec.distOffset;
    islet.position.set(Math.cos(spec.angle) * dist, -0.58, Math.sin(spec.angle) * dist);

    const mound = new THREE.Mesh(sandGeo, sandMat);
    mound.scale.set(spec.rx, spec.ry, spec.rx * 0.86);
    islet.add(mound);

    const foam = new THREE.Mesh(
      tracker.geo(new THREE.RingGeometry(spec.rx * 0.94, spec.rx * 1.12, 18)),
      foamMat,
    );
    foam.rotation.x = -Math.PI / 2;
    foam.position.y = 0.025;
    islet.add(foam);
    foamRings.push(foam);

    for (let p = 0; p < spec.palms; p++) {
      const palm = createMiniPalmTree(tracker, trunkMat, frondMat, 0.95 + p * 0.22);
      palm.position.set((p - 0.5) * 0.9, spec.ry * 0.72, p * 0.35);
      palm.rotation.y = spec.angle + p * 2.1;
      islet.add(palm);
    }

    isletsGroup.add(islet);
  });
  root.add(isletsGroup);

  // Landmark Norte (-Z): Farol listrado vermelho e branco com lanterna giratória
  const lighthouse = new THREE.Group();
  lighthouse.name = 'beach-lighthouse';
  const lighthouseDist = safeRadius + 6.5;
  lighthouse.position.set(0, -0.62, -lighthouseDist);
  lighthouse.scale.setScalar(0.84);

  const rockMat = tracker.mat(
    new THREE.MeshStandardMaterial({ color: '#97948e', roughness: 0.92, flatShading: true }),
  );
  const redMat = tracker.mat(
    new THREE.MeshStandardMaterial({ color: '#df483d', roughness: 0.65 }),
  );
  const whiteMat = tracker.mat(
    new THREE.MeshStandardMaterial({ color: '#fff8f0', roughness: 0.68 }),
  );
  const darkMetalMat = tracker.mat(
    new THREE.MeshStandardMaterial({ color: '#2b3445', roughness: 0.55, metalness: 0.35 }),
  );
  const lanternCoreMat = tracker.mat(
    new THREE.MeshBasicMaterial({ color: '#ffe46b' }),
  );
  const beamMat = tracker.mat(
    new THREE.MeshBasicMaterial({
      color: '#ffe57f',
      transparent: true,
      opacity: 0.2,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );

  const rockyIslet = new THREE.Mesh(sandGeo, rockMat);
  rockyIslet.scale.set(2.9, 1.05, 2.6);
  lighthouse.add(rockyIslet);

  const lighthouseFoam = new THREE.Mesh(tracker.geo(new THREE.RingGeometry(2.75, 3.18, 20)), foamMat);
  lighthouseFoam.rotation.x = -Math.PI / 2;
  lighthouseFoam.position.y = 0.03;
  lighthouse.add(lighthouseFoam);
  foamRings.push(lighthouseFoam);

  // 5 anéis listrados vermelho e branco empilhados
  const bandHeight = 0.88;
  for (let b = 0; b < 5; b++) {
    const rBot = 1.15 - b * 0.1;
    const rTop = 1.05 - b * 0.1;
    const band = new THREE.Mesh(
      tracker.geo(new THREE.CylinderGeometry(rTop, rBot, bandHeight, 12)),
      b % 2 === 0 ? whiteMat : redMat,
    );
    band.position.y = 0.85 + b * bandHeight + bandHeight * 0.5;
    lighthouse.add(band);
  }

  const galleryY = 0.85 + 5 * bandHeight;
  const gallery = new THREE.Mesh(tracker.geo(new THREE.CylinderGeometry(0.92, 0.84, 0.18, 12)), darkMetalMat);
  gallery.position.y = galleryY + 0.08;
  lighthouse.add(gallery);

  const lanternRoom = new THREE.Mesh(tracker.geo(new THREE.CylinderGeometry(0.56, 0.56, 0.78, 10)), lanternCoreMat);
  lanternRoom.position.y = galleryY + 0.54;
  lighthouse.add(lanternRoom);

  const cap = new THREE.Mesh(tracker.geo(new THREE.ConeGeometry(0.76, 0.72, 10)), redMat);
  cap.position.y = galleryY + 1.28;
  lighthouse.add(cap);

  // Feixes giratórios da lanterna amarela
  const beamGroup = new THREE.Group();
  beamGroup.name = 'lighthouse-lantern-beam';
  beamGroup.position.y = galleryY + 0.54;

  const coneBeamGeo = tracker.geo(new THREE.ConeGeometry(1.15, 6.2, 10, 1, true));
  for (const dirSign of [-1, 1] as const) {
    const beam = new THREE.Mesh(coneBeamGeo, beamMat);
    beam.rotation.z = dirSign * (Math.PI / 2);
    beam.position.x = dirSign * 3.2;
    beamGroup.add(beam);
  }
  lighthouse.add(beamGroup);
  root.add(lighthouse);

  // Barquinho à vela balançando nas ondas
  const sailboat = new THREE.Group();
  sailboat.name = 'beach-sailboat';
  const boatAngle = -Math.PI * 0.78;
  const boatDist = safeRadius + 5.0;
  const boatBaseY = -0.52;
  sailboat.position.set(Math.cos(boatAngle) * boatDist, boatBaseY, Math.sin(boatAngle) * boatDist);
  sailboat.rotation.y = 0.55;

  const hullMat = tracker.mat(
    new THREE.MeshStandardMaterial({ color: '#c96f3b', roughness: 0.76, flatShading: true }),
  );
  const hull = new THREE.Mesh(tracker.geo(new THREE.CylinderGeometry(0.95, 0.62, 0.42, 6)), hullMat);
  hull.scale.set(0.65, 1, 1.65);
  hull.position.y = 0.16;
  sailboat.add(hull);

  const mast = new THREE.Mesh(tracker.geo(new THREE.CylinderGeometry(0.05, 0.06, 2.35, 6)), trunkMat);
  mast.position.set(0, 1.38, 0.06);
  sailboat.add(mast);

  const mainSailShape = new THREE.Shape();
  mainSailShape.moveTo(0, 0);
  mainSailShape.lineTo(0, 1.9);
  mainSailShape.lineTo(1.25, 0.15);
  mainSailShape.closePath();

  const mainSailMat = tracker.mat(
    new THREE.MeshStandardMaterial({ color: '#fff9ed', roughness: 0.72, side: THREE.DoubleSide }),
  );
  const mainSail = new THREE.Mesh(tracker.geo(new THREE.ShapeGeometry(mainSailShape)), mainSailMat);
  mainSail.rotation.y = Math.PI / 2;
  mainSail.position.set(0.04, 0.56, 0.04);
  sailboat.add(mainSail);

  const pennantMat = tracker.mat(
    new THREE.MeshBasicMaterial({ color: '#ff6b6b', side: THREE.DoubleSide }),
  );
  const pennant = new THREE.Mesh(tracker.geo(new THREE.PlaneGeometry(0.45, 0.18)), pennantMat);
  pennant.position.set(0.24, 2.48, 0.06);
  sailboat.add(pennant);

  root.add(sailboat);

  updaters.push((elapsed, dt) => {
    beamGroup.rotation.y += dt * 0.9;
    sailboat.position.y = boatBaseY + Math.sin(elapsed * 1.65) * 0.06;
    sailboat.rotation.z = Math.sin(elapsed * 1.35) * 0.085;
    sailboat.rotation.x = Math.cos(elapsed * 1.1) * 0.045;
    foamRings.forEach((ring, idx) => {
      const s = 1 + Math.sin(elapsed * 1.8 + idx * 1.1) * 0.035;
      ring.scale.set(s, s, 1);
    });
  });
}

function createCrescentMoonGeometry(): THREE.ShapeGeometry {
  const shape = new THREE.Shape();
  const outerR = 2.4;
  const innerR = 2.05;
  const offsetX = 0.85;
  const offsetY = 0.28;

  // Desenha contorno da lua crescente usando interseção analítica aproximada por arco suave
  const steps = 28;
  const startAngle = -Math.PI * 0.34;
  const endAngle = Math.PI * 1.34;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const a = startAngle + (endAngle - startAngle) * t;
    const x = Math.cos(a) * outerR;
    const y = Math.sin(a) * outerR;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  for (let i = steps; i >= 0; i--) {
    const t = i / steps;
    const a = startAngle + (endAngle - startAngle) * t;
    const x = offsetX + Math.cos(a) * innerR;
    const y = offsetY + Math.sin(a) * innerR;
    shape.lineTo(x, y);
  }
  shape.closePath();
  return new THREE.ShapeGeometry(shape);
}

function buildNightBackdrop(
  root: THREE.Group,
  safeRadius: number,
  quality: GraphicsQuality,
  tracker: BackdropResourceTracker,
  updaters: UpdateCallback[],
): void {
  const isHigh = quality === 'high';

  // Silhuetas de montanhas índigo ao redor
  const mountainsGroup = new THREE.Group();
  mountainsGroup.name = 'night-mountains';
  const peakGeo = tracker.geo(new THREE.ConeGeometry(1, 1, 5));
  const peakMats = ['#1b2848', '#233359', '#15203b'].map((color) =>
    tracker.mat(new THREE.MeshStandardMaterial({ color, roughness: 0.94, flatShading: true })),
  );

  const peakCount = isHigh ? 12 : 6;
  for (let i = 0; i < peakCount; i++) {
    const angle = (i / peakCount) * Math.PI * 2 + 0.24;
    const radiusBase = 4.2 + (i % 3) * 1.45;
    const height = 5.4 + (i % 4) * 1.9;
    const dist = safeRadius + radiusBase + 3.4 + (i % 2) * 4.5;

    const peak = new THREE.Mesh(peakGeo, peakMats[i % peakMats.length]!);
    peak.position.set(Math.cos(angle) * dist, height * 0.5 - 1.35, Math.sin(angle) * dist);
    peak.scale.set(radiusBase, height, radiusBase * 0.92);
    peak.rotation.y = angle * 1.7;
    mountainsGroup.add(peak);
  }
  root.add(mountainsGroup);

  // Lua crescente brilhante no céu (fog: false para brilhar nitidamente)
  const moonGroup = new THREE.Group();
  moonGroup.name = 'night-crescent-moon';
  moonGroup.position.set(-safeRadius * 0.55, 14.5, -(safeRadius + 13.5));

  const moonMat = tracker.mat(
    new THREE.MeshBasicMaterial({
      color: '#fff6c2',
      side: THREE.DoubleSide,
      fog: false,
    }),
  );
  const moonMesh = new THREE.Mesh(tracker.geo(createCrescentMoonGeometry()), moonMat);
  moonGroup.add(moonMesh);

  const haloMat = tracker.mat(
    new THREE.MeshBasicMaterial({
      color: '#9ec5ff',
      transparent: true,
      opacity: 0.2,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: false,
    }),
  );
  const moonHalo = new THREE.Mesh(tracker.geo(new THREE.CircleGeometry(4.2, 24)), haloMat);
  moonHalo.position.z = -0.15;
  moonGroup.add(moonHalo);

  moonGroup.lookAt(0, 1.5, 0);
  root.add(moonGroup);

  // Landmark Norte (-Z): Torre de observatório com janelinha quente amarela
  const observatory = new THREE.Group();
  observatory.name = 'night-observatory';
  const obsDist = safeRadius + 6.2;
  observatory.position.set(0, -0.55, -obsDist);

  const hillBaseMat = tracker.mat(
    new THREE.MeshStandardMaterial({ color: '#1d2b4d', roughness: 0.94, flatShading: true }),
  );
  const stoneWallMat = tracker.mat(
    new THREE.MeshStandardMaterial({ color: '#31446e', roughness: 0.86, flatShading: true }),
  );
  const domeMat = tracker.mat(
    new THREE.MeshStandardMaterial({
      color: '#4f6aa0',
      roughness: 0.45,
      metalness: 0.3,
      flatShading: true,
    }),
  );
  const brassMat = tracker.mat(
    new THREE.MeshStandardMaterial({ color: '#d8b46a', roughness: 0.4, metalness: 0.45 }),
  );
  const warmWindowMat = tracker.mat(
    new THREE.MeshBasicMaterial({ color: '#ffd866', fog: false }),
  );
  const windowGlowMat = tracker.mat(
    new THREE.MeshBasicMaterial({
      color: '#ffcf5c',
      transparent: true,
      opacity: 0.26,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    }),
  );

  const ridgeMound = new THREE.Mesh(
    tracker.geo(new THREE.SphereGeometry(1, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.55)),
    hillBaseMat,
  );
  ridgeMound.scale.set(4.0, 1.6, 3.5);
  ridgeMound.position.y = -0.6;
  observatory.add(ridgeMound);

  const tower = new THREE.Mesh(tracker.geo(new THREE.CylinderGeometry(1.18, 1.48, 3.65, 10)), stoneWallMat);
  tower.position.y = 2.4;
  observatory.add(tower);

  const collar = new THREE.Mesh(tracker.geo(new THREE.CylinderGeometry(1.34, 1.26, 0.28, 10)), brassMat);
  collar.position.y = 4.28;
  observatory.add(collar);

  const dome = new THREE.Mesh(
    tracker.geo(new THREE.SphereGeometry(1.22, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.52)),
    domeMat,
  );
  dome.position.y = 4.38;
  observatory.add(dome);

  // Telescópio apontando para o céu estrelado
  const telescope = new THREE.Mesh(tracker.geo(new THREE.CylinderGeometry(0.16, 0.22, 1.55, 8)), brassMat);
  telescope.position.set(0.55, 5.25, 0.35);
  telescope.rotation.z = -0.58;
  telescope.rotation.x = 0.28;
  observatory.add(telescope);

  // Janelinha quente amarela voltada para o Sul (+Z)
  const warmWindow = new THREE.Mesh(tracker.geo(new THREE.CircleGeometry(0.42, 12)), warmWindowMat);
  warmWindow.name = 'observatory-warm-window';
  warmWindow.position.set(0, 2.65, 1.33);
  observatory.add(warmWindow);

  const windowGlow = new THREE.Mesh(tracker.geo(new THREE.CircleGeometry(0.95, 16)), windowGlowMat);
  windowGlow.position.set(0, 2.65, 1.36);
  observatory.add(windowGlow);

  root.add(observatory);

  updaters.push((elapsed) => {
    haloMat.opacity = 0.17 + Math.sin(elapsed * 0.9) * 0.04;
    windowGlowMat.opacity = 0.23 + Math.sin(elapsed * 2.4) * 0.05;
  });
}

/**
 * Constrói o cenário envolvente 360° e os marcos cardinais (landmarks) de cada bioma
 * estritamente fora da área jogável (`raio >= Math.max(10, span * 0.85) + 4`).
 */
export function buildHorizonBackdrop(
  theme: LevelTheme,
  center: readonly [number, number, number],
  span: number,
  quality: GraphicsQuality,
): HorizonBackdropHandle {
  const group = new THREE.Group();
  group.name = `horizon-backdrop-${theme}`;
  group.position.set(center[0], center[1], center[2]);

  const safeRadius = Math.max(10, span * 0.85) + 4;
  const tracker = new BackdropResourceTracker();
  const updaters: UpdateCallback[] = [];

  switch (theme) {
    case 'meadow':
      buildMeadowBackdrop(group, safeRadius, quality, tracker, updaters);
      break;
    case 'park':
      buildParkBackdrop(group, safeRadius, quality, tracker, updaters);
      break;
    case 'beach':
      buildBeachBackdrop(group, safeRadius, quality, tracker, updaters);
      break;
    case 'night':
      buildNightBackdrop(group, safeRadius, quality, tracker, updaters);
      break;
  }

  disableShadows(group);

  let disposed = false;

  return {
    group,
    update(elapsedSeconds: number, dt: number): void {
      if (disposed) return;
      const safeDt = Math.max(0, Math.min(dt, 0.25));
      for (const fn of updaters) {
        fn(elapsedSeconds, safeDt);
      }
    },
    dispose(): void {
      if (disposed) return;
      disposed = true;
      if (group.parent) {
        group.parent.remove(group);
      }
      tracker.disposeAll(group);
    },
  };
}
