import * as THREE from 'three';
import type {
  Free360CollectibleDefinition,
  Free360LevelDefinition,
  Free360ObstacleDefinition,
  LevelTheme,
} from '../types';
import { deterministicTileHash } from './LevelBuilder3D';
import { createCollectibleVisualGroup } from './itemMeshes';

export interface BuiltFree360Level {
  root: THREE.Group;
  center: [number, number, number];
  span: number;
  collectibles: Map<string, THREE.Group>;
  goalBeacon: THREE.Object3D;
}

interface Free360Palette {
  ground: string;
  gridLine: string;
  border: string;
  fence: string;
}

const FREE360_PALETTES: Record<LevelTheme, Free360Palette> = {
  meadow: {
    ground: '#78d478',
    gridLine: '#63be63',
    border: '#9e7450',
    fence: '#b07a49',
  },
  park: {
    ground: '#82db80',
    gridLine: '#6cc46a',
    border: '#8e6b4f',
    fence: '#9e6b3f',
  },
  beach: {
    ground: '#f3dc9b',
    gridLine: '#dfc47c',
    border: '#cfa866',
    fence: '#b8864c',
  },
  night: {
    ground: '#4d8e7a',
    gridLine: '#3d7765',
    border: '#5e5057',
    fence: '#7f6d73',
  },
};

function createFloorRuler(
  width: number,
  depth: number,
  lineColor: string,
): THREE.Group {
  const group = new THREE.Group();
  const halfW = width / 2;
  const halfD = depth / 2;
  const lineMat = new THREE.MeshBasicMaterial({
    color: lineColor,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });

  // Linhas sutis a cada 1 unidade (1 passo = 1 quadrado) para crianças contarem distâncias visualmente (ADR-018)
  const lineZGeo = new THREE.PlaneGeometry(0.032, depth);
  for (let x = Math.ceil(-halfW + 0.5); x <= Math.floor(halfW - 0.5); x += 1) {
    const line = new THREE.Mesh(lineZGeo, lineMat);
    line.rotation.x = -Math.PI / 2;
    line.position.set(x, 0.008, 0);
    group.add(line);
  }

  const lineXGeo = new THREE.PlaneGeometry(width, 0.032);
  for (let z = Math.ceil(-halfD + 0.5); z <= Math.floor(halfD - 0.5); z += 1) {
    const line = new THREE.Mesh(lineXGeo, lineMat);
    line.rotation.x = -Math.PI / 2;
    line.position.set(0, 0.008, z);
    group.add(line);
  }

  return group;
}

function createPerimeterFence(
  width: number,
  depth: number,
  fenceColor: string,
): THREE.Group {
  const group = new THREE.Group();
  const halfW = width / 2;
  const halfD = depth / 2;
  const postMat = new THREE.MeshStandardMaterial({ color: fenceColor, roughness: 0.84 });
  const railMat = new THREE.MeshStandardMaterial({ color: fenceColor, roughness: 0.78 });
  const postGeo = new THREE.BoxGeometry(0.14, 0.46, 0.14);

  const railXGeo = new THREE.BoxGeometry(width, 0.08, 0.08);
  const railZGeo = new THREE.BoxGeometry(0.08, 0.08, depth);

  for (const sign of [-1, 1] as const) {
    const railH = new THREE.Mesh(railXGeo, railMat);
    railH.position.set(0, 0.3, sign * halfD);
    railH.castShadow = true;
    group.add(railH);

    const railV = new THREE.Mesh(railZGeo, railMat);
    railV.position.set(sign * halfW, 0.3, 0);
    railV.castShadow = true;
    group.add(railV);
  }

  for (let x = -halfW; x <= halfW + 0.01; x += 2) {
    for (const sign of [-1, 1] as const) {
      const post = new THREE.Mesh(postGeo, postMat);
      post.position.set(Math.min(halfW, x), 0.23, sign * halfD);
      post.castShadow = true;
      group.add(post);
    }
  }

  for (let z = -halfD + 2; z <= halfD - 1.99; z += 2) {
    for (const sign of [-1, 1] as const) {
      const post = new THREE.Mesh(postGeo, postMat);
      post.position.set(sign * halfW, 0.23, z);
      post.castShadow = true;
      group.add(post);
    }
  }

  return group;
}

function createFree360Obstacle(
  obs: Free360ObstacleDefinition,
  idx: number,
): THREE.Group {
  const group = new THREE.Group();
  group.name = `free360-obstacle-${obs.id}`;
  group.position.set(obs.x, 0, obs.z);

  const h1 = deterministicTileHash(obs.x, obs.z, idx + 1);
  const yaw = h1 * Math.PI * 2;
  const r = Math.max(0.22, obs.radius);

  if (obs.visual === 'puddle') {
    const puddle = new THREE.Mesh(
      new THREE.CylinderGeometry(r * 0.96, r * 1.04, 0.05, 18),
      new THREE.MeshStandardMaterial({ color: '#4fc3f7', roughness: 0.16, metalness: 0.12 }),
    );
    puddle.position.y = 0.03;
    puddle.receiveShadow = true;
    group.add(puddle);
    return group;
  }

  if (obs.visual === 'log') {
    const log = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.16, Math.max(0.9, r * 2), 10),
      new THREE.MeshStandardMaterial({ color: '#8d5b36', roughness: 0.85, flatShading: true }),
    );
    log.rotation.z = Math.PI / 2;
    log.position.y = 0.16;
    log.castShadow = true;
    group.add(log);
    return group;
  }

  if (obs.visual === 'rock') {
    const rock = new THREE.Mesh(
      new THREE.DodecahedronGeometry(r * 0.92, 0),
      new THREE.MeshStandardMaterial({ color: '#8a97ab', roughness: 0.84, flatShading: true }),
    );
    rock.position.y = r * 0.72;
    rock.rotation.set(h1 * 0.3, yaw, h1 * 0.2);
    rock.scale.set(1.05, 0.85, 0.95);
    rock.castShadow = true;
    rock.receiveShadow = true;
    group.add(rock);
    return group;
  }

  if (obs.visual === 'bush') {
    const bush = new THREE.Mesh(
      new THREE.IcosahedronGeometry(r * 0.9, 1),
      new THREE.MeshStandardMaterial({ color: '#3ea85c', roughness: 0.78, flatShading: true }),
    );
    bush.position.y = r * 0.75;
    bush.rotation.y = yaw;
    bush.castShadow = true;
    group.add(bush);
    return group;
  }

  // Árvore estilizada proporcional ao raio do obstáculo
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(r * 0.24, r * 0.34, 0.52, 7),
    new THREE.MeshStandardMaterial({ color: '#8b5a2b', roughness: 0.9, flatShading: true }),
  );
  trunk.position.y = 0.26;
  trunk.castShadow = true;
  group.add(trunk);

  const canopyMat = new THREE.MeshStandardMaterial({
    color: '#399e5a',
    roughness: 0.76,
    flatShading: true,
  });
  const bottom = new THREE.Mesh(new THREE.ConeGeometry(r * 0.95, 0.72, 7), canopyMat);
  bottom.position.y = 0.78;
  bottom.castShadow = true;
  group.add(bottom);

  const top = new THREE.Mesh(new THREE.ConeGeometry(r * 0.68, 0.56, 7), canopyMat);
  top.position.y = 1.18;
  top.castShadow = true;
  group.add(top);

  group.rotation.y = yaw;
  return group;
}

function createFree360Collectible(item: Free360CollectibleDefinition): THREE.Group {
  const wrapper = new THREE.Group();
  const baseY = (item.y ?? 0) + 0.34;
  wrapper.position.set(item.x, baseY, item.z);
  wrapper.userData.baseY = baseY;

  const visual = createCollectibleVisualGroup(item.visual, item.color, 1.05);
  wrapper.add(visual);

  // Anel luminoso discreto no chão indicando a zona generosa de coleta (ADR-018)
  const halo = new THREE.Mesh(
    new THREE.RingGeometry(Math.max(0.28, item.radius * 0.7), Math.max(0.38, item.radius * 0.88), 20),
    new THREE.MeshBasicMaterial({
      color: '#ffd43b',
      transparent: true,
      opacity: 0.45,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  halo.rotation.x = -Math.PI / 2;
  halo.position.y = -baseY + 0.025;
  wrapper.add(halo);

  return wrapper;
}

function createFree360GoalPortal(
  gx: number,
  gy: number,
  gz: number,
  radius: number,
): { group: THREE.Group; beacon: THREE.Object3D } {
  const group = new THREE.Group();
  group.position.set(gx, gy, gz);

  // Anel luminoso exatamente no raio de chegada da missão (ADR-018)
  const portalRing = new THREE.Mesh(
    new THREE.RingGeometry(Math.max(0.35, radius - 0.12), radius, 28),
    new THREE.MeshBasicMaterial({
      color: '#ffd43b',
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  portalRing.rotation.x = -Math.PI / 2;
  portalRing.position.y = 0.03;
  group.add(portalRing);

  const rimMat = new THREE.MeshStandardMaterial({ color: '#ff8fab', roughness: 0.68 });
  const cushionMat = new THREE.MeshStandardMaterial({ color: '#fff3d6', roughness: 0.85 });

  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.095, 10, 24), rimMat);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.09;
  rim.castShadow = true;
  rim.receiveShadow = true;
  group.add(rim);

  const cushion = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.075, 18), cushionMat);
  cushion.position.y = 0.055;
  cushion.receiveShadow = true;
  group.add(cushion);

  const beaconGroup = new THREE.Group();
  const starMat = new THREE.MeshStandardMaterial({
    color: '#ffd43b',
    emissive: '#f59f00',
    emissiveIntensity: 0.55,
    roughness: 0.22,
    metalness: 0.2,
  });
  const starA = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), starMat);
  starA.scale.set(0.65, 1.25, 0.65);
  const starB = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), starMat);
  starB.scale.set(1.25, 0.65, 0.65);
  beaconGroup.add(starA, starB);
  beaconGroup.position.y = 0.65;
  beaconGroup.userData.baseY = 0.65;
  group.add(beaconGroup);

  return { group, beacon: beaconGroup };
}

/**
 * Constrói a cena 3D contínua de uma fase `free360` (Grupo 2 / Bloco G — Etapa 11.1).
 */
export function buildFree360Level3D(level: Free360LevelDefinition): BuiltFree360Level {
  const { world } = level;
  const palette = FREE360_PALETTES[level.theme] ?? FREE360_PALETTES.meadow;
  const root = new THREE.Group();
  const collectibles = new Map<string, THREE.Group>();

  const { width, depth } = world.bounds;

  // Plataforma contínua do campo aberto
  const baseBlock = new THREE.Mesh(
    new THREE.BoxGeometry(width + 0.5, 0.52, depth + 0.5),
    new THREE.MeshStandardMaterial({ color: palette.border, roughness: 0.88 }),
  );
  baseBlock.position.set(0, -0.27, 0);
  baseBlock.receiveShadow = true;
  root.add(baseBlock);

  const surface = new THREE.Mesh(
    new THREE.BoxGeometry(width, 0.08, depth),
    new THREE.MeshStandardMaterial({ color: palette.ground, roughness: 0.78 }),
  );
  surface.position.set(0, -0.04, 0);
  surface.receiveShadow = true;
  root.add(surface);

  root.add(createFloorRuler(width, depth, palette.gridLine));
  root.add(createPerimeterFence(width, depth, palette.fence));

  world.obstacles.forEach((obs, idx) => {
    root.add(createFree360Obstacle(obs, idx));
  });

  for (const item of world.collectibles) {
    const meshGroup = createFree360Collectible(item);
    collectibles.set(item.id, meshGroup);
    root.add(meshGroup);
  }

  const portal = createFree360GoalPortal(
    world.goal.x,
    world.goal.y ?? 0,
    world.goal.z,
    world.goal.radius,
  );
  root.add(portal.group);

  return {
    root,
    center: [0, 0, 0],
    span: Math.max(width, depth),
    collectibles,
    goalBeacon: portal.beacon,
  };
}
