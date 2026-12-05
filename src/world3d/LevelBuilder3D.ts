import * as THREE from 'three';
import type {
  CollectibleDefinition,
  DropZoneDefinition,
  GateDefinition,
  GridLevelDefinition,
  LevelTheme,
  MovableBoxDefinition,
  PressurePlateDefinition,
  TileDefinition,
} from '../types';
import { GuardDogRig } from './GuardDogRig';
import {
  computeGridMapCenter,
  getTileHeightAt,
  gridToWorldPosition,
} from './gridCoordinates';
import { ITEM_COLOR_PALETTES, createCollectibleVisualGroup } from './itemMeshes';

export interface PuddleRippleEffect {
  ring: THREE.Mesh;
  droplet: THREE.Mesh;
  phaseOffset: number;
}

export interface GrassTuftEffect {
  group: THREE.Group;
  phaseOffset: number;
}

export interface BuiltDropZone {
  group: THREE.Group;
  depositedMesh: THREE.Group;
}

export interface BuiltPressurePlate {
  group: THREE.Group;
  pad: THREE.Mesh;
  mat: THREE.MeshStandardMaterial;
  x: number;
  z: number;
  gateId: string;
}

export interface BuiltGate {
  group: THREE.Group;
  barrier: THREE.Object3D;
  visual: 'gate' | 'bridge';
  x: number;
  z: number;
}

export interface BuiltGridLevel {
  root: THREE.Group;
  center: [number, number, number];
  collectibles: Map<string, THREE.Group>;
  dropZones: Map<string, BuiltDropZone>;
  boxes: Map<string, THREE.Group>;
  guardDogs: Map<string, GuardDogRig>;
  pressurePlates: Map<string, BuiltPressurePlate>;
  gates: Map<string, BuiltGate>;
  waterMeshes: THREE.Mesh[];
  puddleRipples: PuddleRippleEffect[];
  grassTufts: GrassTuftEffect[];
  goalBeacon: THREE.Object3D;
}

interface ThemePalette {
  grassLight: string;
  grassDark: string;
  soil: string;
  water: string;
}

const THEME_PALETTES: Record<LevelTheme, ThemePalette> = {
  meadow: {
    grassLight: '#7bd87b',
    grassDark: '#65c465',
    soil: '#9e7450',
    water: '#4cb5f5',
  },
  park: {
    grassLight: '#84dc82',
    grassDark: '#6cc86a',
    soil: '#8e6b4f',
    water: '#54bdf8',
  },
  beach: {
    grassLight: '#f3dc9b',
    grassDark: '#e7cb82',
    soil: '#cfa866',
    water: '#38bdf8',
  },
  night: {
    grassLight: '#4e8a77',
    grassDark: '#3f7564',
    soil: '#574a4d',
    water: '#2b6cb0',
  },
};

function createGroundTile(
  tile: TileDefinition,
  x: number,
  z: number,
  tileSize: number,
  elevationStep: number,
  palette: ThemePalette,
): THREE.Group {
  const group = new THREE.Group();
  const height = tile.height ?? 0;
  const topY = height * elevationStep;
  const bodyHeight = 0.45 + topY;

  const isEven = (x + z) % 2 === 0;
  let topColor = isEven ? palette.grassLight : palette.grassDark;
  if (tile.type === 'tall_grass') {
    topColor = isEven ? '#4da852' : '#3d9142';
  } else if (tile.visual === 'stone') {
    topColor = isEven ? '#cbd5e1' : '#b6c2d1';
  } else if (tile.visual === 'wood') {
    topColor = isEven ? '#d9a066' : '#c78c52';
  }

  const baseGeo = new THREE.BoxGeometry(tileSize * 0.96, bodyHeight, tileSize * 0.96);
  const baseMat = new THREE.MeshStandardMaterial({
    color: palette.soil,
    roughness: 0.88,
  });
  const baseMesh = new THREE.Mesh(baseGeo, baseMat);
  baseMesh.position.set(x * tileSize, topY - bodyHeight / 2, z * tileSize);
  baseMesh.receiveShadow = true;
  baseMesh.castShadow = true;
  group.add(baseMesh);

  const capGeo = new THREE.BoxGeometry(tileSize * 0.98, 0.1, tileSize * 0.98);
  const capMat = new THREE.MeshStandardMaterial({
    color: topColor,
    roughness: 0.75,
  });
  const capMesh = new THREE.Mesh(capGeo, capMat);
  capMesh.position.set(x * tileSize, topY - 0.03, z * tileSize);
  capMesh.receiveShadow = true;
  group.add(capMesh);

  return group;
}

function createWaterTile(
  x: number,
  z: number,
  tileSize: number,
  palette: ThemePalette,
): THREE.Mesh {
  const geo = new THREE.BoxGeometry(tileSize * 0.98, 0.28, tileSize * 0.98);
  const mat = new THREE.MeshStandardMaterial({
    color: palette.water,
    roughness: 0.18,
    metalness: 0.12,
    transparent: true,
    opacity: 0.88,
  });
  const mesh = new THREE.Mesh(geo, mat);
  const baseY = -0.22;
  mesh.position.set(x * tileSize, baseY, z * tileSize);
  mesh.userData.baseY = baseY;
  mesh.userData.phaseOffset = x * 0.85 + z * 0.65;
  mesh.receiveShadow = true;
  return mesh;
}

function createGrassTuftsForTile(
  wx: number,
  wy: number,
  wz: number,
  palette: ThemePalette,
): GrassTuftEffect[] {
  const effects: GrassTuftEffect[] = [];
  const bladeMat = new THREE.MeshStandardMaterial({
    color: palette.grassLight,
    roughness: 0.72,
  });
  const bladeGeo = new THREE.ConeGeometry(0.028, 0.13, 4);
  bladeGeo.translate(0, 0.065, 0);

  // Dois tufos pequenos nos cantos da célula para não atrapalhar o caminho do gatinho
  const offsets: Array<[number, number]> = [
    [-0.31, -0.29],
    [0.29, 0.31],
  ];

  offsets.forEach(([ox, oz], idx) => {
    const tuft = new THREE.Group();
    tuft.position.set(wx + ox, wy + 0.01, wz + oz);

    for (let b = 0; b < 3; b++) {
      const blade = new THREE.Mesh(bladeGeo, bladeMat);
      blade.position.set((b - 1) * 0.032, 0, (b % 2) * 0.022);
      blade.rotation.z = (b - 1) * 0.18;
      blade.scale.y = 0.85 + (b % 2) * 0.3;
      blade.castShadow = true;
      tuft.add(blade);
    }

    effects.push({
      group: tuft,
      phaseOffset: wx * 0.9 + wz * 0.7 + idx * 1.4,
    });
  });

  return effects;
}

function createLowObstacleVisual(
  tile: TileDefinition,
  wx: number,
  wy: number,
  wz: number,
): { group: THREE.Group; ripples: PuddleRippleEffect[] } {
  const group = new THREE.Group();
  group.position.set(wx, wy, wz);
  const ripples: PuddleRippleEffect[] = [];

  if (tile.visual === 'log') {
    const logGeo = new THREE.CylinderGeometry(0.14, 0.14, 0.78, 10);
    const logMat = new THREE.MeshStandardMaterial({ color: '#8d5b36', roughness: 0.85 });
    const log = new THREE.Mesh(logGeo, logMat);
    log.rotation.z = Math.PI / 2;
    log.position.y = 0.14;
    log.castShadow = true;
    group.add(log);
  } else {
    // Poça de água brilhante pulável com ondas leves e gotinha caindo
    const puddleGeo = new THREE.CylinderGeometry(0.36, 0.4, 0.04, 16);
    const puddleMat = new THREE.MeshStandardMaterial({
      color: '#4fc3f7',
      roughness: 0.15,
      metalness: 0.12,
    });
    const puddle = new THREE.Mesh(puddleGeo, puddleMat);
    puddle.position.y = 0.03;
    puddle.receiveShadow = true;
    group.add(puddle);

    const ringGeo = new THREE.RingGeometry(0.24, 0.31, 20);
    const dropletGeo = new THREE.SphereGeometry(0.036, 8, 8);

    for (let i = 0; i < 2; i++) {
      const ringMat = new THREE.MeshBasicMaterial({
        color: '#e0f7ff',
        transparent: true,
        opacity: 0.7,
        side: THREE.DoubleSide,
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.056;
      group.add(ring);

      const dropletMat = new THREE.MeshStandardMaterial({
        color: '#b3ebff',
        roughness: 0.1,
        transparent: true,
        opacity: 0.85,
      });
      const droplet = new THREE.Mesh(dropletGeo, dropletMat);
      droplet.position.set((i === 0 ? -0.06 : 0.08), 0.35, (i === 0 ? 0.05 : -0.06));
      ring.position.x = droplet.position.x;
      ring.position.z = droplet.position.z;
      group.add(droplet);

      ripples.push({
        ring,
        droplet,
        phaseOffset: wx * 0.5 + wz * 0.3 + i * 0.5,
      });
    }
  }

  return { group, ripples };
}

function createHighObstacleVisual(
  tile: TileDefinition,
  wx: number,
  wy: number,
  wz: number,
): THREE.Group {
  const group = new THREE.Group();
  group.position.set(wx, wy, wz);

  if (tile.visual === 'rock') {
    const rockGeo = new THREE.DodecahedronGeometry(0.34, 0);
    const rockMat = new THREE.MeshStandardMaterial({ color: '#8e9aaf', roughness: 0.85 });
    const rock = new THREE.Mesh(rockGeo, rockMat);
    rock.position.y = 0.28;
    rock.scale.set(1.05, 0.82, 0.95);
    rock.castShadow = true;
    rock.receiveShadow = true;
    group.add(rock);
  } else if (tile.visual === 'bush') {
    const bushMat = new THREE.MeshStandardMaterial({ color: '#3ea85c', roughness: 0.8 });
    const main = new THREE.Mesh(new THREE.IcosahedronGeometry(0.3, 1), bushMat);
    main.position.y = 0.24;
    main.castShadow = true;
    group.add(main);
  } else {
    // Árvore low-poly simpática
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.1, 0.14, 0.42, 7),
      new THREE.MeshStandardMaterial({ color: '#8b5a2b', roughness: 0.9 }),
    );
    trunk.position.y = 0.21;
    trunk.castShadow = true;
    group.add(trunk);

    const canopyMat = new THREE.MeshStandardMaterial({ color: '#399e5a', roughness: 0.75 });
    const canopyBottom = new THREE.Mesh(new THREE.ConeGeometry(0.38, 0.55, 7), canopyMat);
    canopyBottom.position.y = 0.62;
    canopyBottom.castShadow = true;
    group.add(canopyBottom);

    const canopyTop = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.45, 7), canopyMat);
    canopyTop.position.y = 0.92;
    canopyTop.castShadow = true;
    group.add(canopyTop);
  }

  return group;
}

function createCollectibleMesh(
  item: CollectibleDefinition,
  wx: number,
  wy: number,
  wz: number,
): THREE.Group {
  const group = createCollectibleVisualGroup(item.visual, item.color, 1);
  group.position.set(wx, wy + 0.34, wz);
  group.userData.baseY = wy + 0.34;
  return group;
}

function createDropZoneVisual(
  zone: DropZoneDefinition,
  wx: number,
  wy: number,
  wz: number,
): BuiltDropZone {
  const palette = ITEM_COLOR_PALETTES[zone.acceptedColor];
  const group = new THREE.Group();
  group.position.set(wx, wy, wz);

  // Base do cesto/caminha colorida
  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(0.32, 0.08, 10, 20),
    new THREE.MeshStandardMaterial({ color: palette.main, roughness: 0.65 }),
  );
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.08;
  rim.castShadow = true;
  rim.receiveShadow = true;
  group.add(rim);

  const innerMat = new THREE.MeshStandardMaterial({ color: palette.light, roughness: 0.8 });
  const cushion = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.06, 16), innerMat);
  cushion.position.y = 0.04;
  cushion.receiveShadow = true;
  group.add(cushion);

  // Postinho indicador colorido no canto do cesto
  const post = new THREE.Mesh(
    new THREE.CylinderGeometry(0.02, 0.02, 0.28, 6),
    new THREE.MeshStandardMaterial({ color: '#8d5b36', roughness: 0.85 }),
  );
  post.position.set(0.3, 0.14, -0.28);
  group.add(post);

  const flag = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 0.1, 0.03),
    new THREE.MeshStandardMaterial({ color: palette.main, roughness: 0.45 }),
  );
  flag.position.set(0.36, 0.24, -0.28);
  group.add(flag);

  // Novelo depositado que aparece dentro do cesto após soltar()
  const depositedMesh = createCollectibleVisualGroup('yarn', zone.acceptedColor, 0.88);
  depositedMesh.position.set(0, 0.18, 0);
  depositedMesh.visible = false;
  group.add(depositedMesh);

  return { group, depositedMesh };
}

function createGoalCatBed(wx: number, wy: number, wz: number): {
  group: THREE.Group;
  beacon: THREE.Object3D;
} {
  const group = new THREE.Group();
  group.position.set(wx, wy, wz);

  // Borda fofa da caminha do gatinho
  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(0.32, 0.09, 10, 20),
    new THREE.MeshStandardMaterial({ color: '#ff8fab', roughness: 0.7 }),
  );
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.08;
  rim.castShadow = true;
  rim.receiveShadow = true;
  group.add(rim);

  // Almofada interna creme
  const cushion = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.28, 0.07, 16),
    new THREE.MeshStandardMaterial({ color: '#fff3d6', roughness: 0.85 }),
  );
  cushion.position.y = 0.05;
  cushion.receiveShadow = true;
  group.add(cushion);

  // Marcador luminoso flutuante acima da caminha
  const beacon = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.12, 0),
    new THREE.MeshStandardMaterial({
      color: '#ffd43b',
      emissive: '#f5b700',
      emissiveIntensity: 0.45,
      roughness: 0.25,
    }),
  );
  beacon.position.y = 0.55;
  beacon.userData.baseY = 0.55;
  group.add(beacon);

  return { group, beacon };
}

function createTallGrassTuftsForTile(
  wx: number,
  wy: number,
  wz: number,
): GrassTuftEffect[] {
  const effects: GrassTuftEffect[] = [];
  const bladeMatDark = new THREE.MeshStandardMaterial({ color: '#2b7a38', roughness: 0.72 });
  const bladeMatLight = new THREE.MeshStandardMaterial({ color: '#3ea34b', roughness: 0.68 });
  const bladeGeo = new THREE.ConeGeometry(0.048, 0.48, 4);
  bladeGeo.translate(0, 0.24, 0);

  const clusterOffsets: Array<[number, number]> = [
    [-0.24, -0.22],
    [0.24, -0.22],
    [-0.22, 0.24],
    [0.24, 0.22],
    [0.0, 0.0],
  ];

  clusterOffsets.forEach(([ox, oz], idx) => {
    const tuft = new THREE.Group();
    tuft.position.set(wx + ox, wy, wz + oz);

    for (let b = 0; b < 3; b++) {
      const blade = new THREE.Mesh(bladeGeo, (b + idx) % 2 === 0 ? bladeMatDark : bladeMatLight);
      blade.position.set((b - 1) * 0.055, 0, ((b + idx) % 2) * 0.04 - 0.02);
      blade.rotation.z = (b - 1) * 0.16;
      blade.rotation.x = (idx % 2 === 0 ? 1 : -1) * 0.08;
      blade.scale.y = idx === 4 ? 0.78 + (b % 2) * 0.12 : 0.95 + (b % 3) * 0.15;
      blade.castShadow = true;
      tuft.add(blade);
    }

    effects.push({
      group: tuft,
      phaseOffset: wx * 0.8 + wz * 0.6 + idx * 1.1,
    });
  });

  return effects;
}

function createMovableBoxVisual(
  box: MovableBoxDefinition,
  wx: number,
  wy: number,
  wz: number,
): THREE.Group {
  const group = new THREE.Group();
  group.name = `movable-box-${box.id}`;
  group.position.set(wx, wy, wz);

  const cardboardMat = new THREE.MeshStandardMaterial({ color: '#d49a59', roughness: 0.85 });
  const flapMat = new THREE.MeshStandardMaterial({ color: '#c48645', roughness: 0.85 });
  const tapeMat = new THREE.MeshStandardMaterial({ color: '#ead2a8', roughness: 0.55 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.64, 0.68), cardboardMat);
  body.position.y = 0.32;
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  const lid = new THREE.Mesh(new THREE.BoxGeometry(0.71, 0.05, 0.71), flapMat);
  lid.position.y = 0.63;
  lid.castShadow = true;
  group.add(lid);

  const tapeTop = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.06, 0.72), tapeMat);
  tapeTop.position.y = 0.635;
  group.add(tapeTop);

  const tapeFront = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.22, 0.7), tapeMat);
  tapeFront.position.y = 0.52;
  group.add(tapeFront);

  return group;
}

function createPressurePlateVisual(
  plate: PressurePlateDefinition,
  wx: number,
  wy: number,
  wz: number,
): BuiltPressurePlate {
  const group = new THREE.Group();
  group.position.set(wx, wy, wz);

  const frameMat = new THREE.MeshStandardMaterial({ color: '#495057', roughness: 0.7 });
  const frame = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.04, 0.74), frameMat);
  frame.position.y = 0.02;
  frame.receiveShadow = true;
  group.add(frame);

  const mat = new THREE.MeshStandardMaterial({
    color: '#ff922b',
    emissive: '#e8590c',
    emissiveIntensity: 0.35,
    roughness: 0.4,
  });
  const pad = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.07, 0.56), mat);
  pad.position.y = 0.065;
  pad.castShadow = true;
  group.add(pad);

  return {
    group,
    pad,
    mat,
    x: plate.x,
    z: plate.z,
    gateId: plate.gateId,
  };
}

function createGateVisual(
  gate: GateDefinition,
  wx: number,
  wy: number,
  wz: number,
  tileSize: number,
): BuiltGate {
  const visual = gate.visual ?? 'gate';
  const group = new THREE.Group();
  group.position.set(wx, wy, wz);

  if (visual === 'bridge') {
    const deckGroup = new THREE.Group();
    const plankMat = new THREE.MeshStandardMaterial({ color: '#b0723b', roughness: 0.8 });
    const railMat = new THREE.MeshStandardMaterial({ color: '#7f4f24', roughness: 0.85 });

    const deck = new THREE.Mesh(new THREE.BoxGeometry(tileSize * 0.9, 0.1, tileSize * 0.9), plankMat);
    deck.position.set(0, 0.05, tileSize * 0.45);
    deck.castShadow = true;
    deck.receiveShadow = true;
    deckGroup.add(deck);

    const trim = new THREE.Mesh(new THREE.BoxGeometry(tileSize * 0.94, 0.14, 0.08), railMat);
    trim.position.set(0, 0.06, tileSize * 0.05);
    deckGroup.add(trim);

    // Pivot na borda traseira (-Z ou +Z): fechado = levantado em pé, aberto = abaixado sobre a água
    deckGroup.position.set(0, -0.02, -tileSize * 0.45);
    deckGroup.rotation.x = -Math.PI / 2.2;
    group.add(deckGroup);

    return {
      group,
      barrier: deckGroup,
      visual,
      x: gate.x,
      z: gate.z,
    };
  }

  const barrier = new THREE.Group();
  const postMat = new THREE.MeshStandardMaterial({ color: '#8d5524', roughness: 0.78 });
  const barMat = new THREE.MeshStandardMaterial({ color: '#c68642', roughness: 0.72 });

  const leftPost = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.75, 0.12), postMat);
  leftPost.position.set(-0.34, 0.375, 0);
  leftPost.castShadow = true;
  const rightPost = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.75, 0.12), postMat);
  rightPost.position.set(0.34, 0.375, 0);
  rightPost.castShadow = true;
  const topBar = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.14, 0.09), barMat);
  topBar.position.set(0, 0.56, 0);
  topBar.castShadow = true;
  const midBar = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.14, 0.09), barMat);
  midBar.position.set(0, 0.28, 0);
  midBar.castShadow = true;

  barrier.add(leftPost, rightPost, topBar, midBar);
  group.add(barrier);

  return {
    group,
    barrier,
    visual,
    x: gate.x,
    z: gate.z,
  };
}

function yawDegToDelta(yawDeg: number): { dx: number; dz: number } {
  const n = ((yawDeg % 360) + 360) % 360;
  if (n === 0) return { dx: 0, dz: -1 };
  if (n === 90) return { dx: 1, dz: 0 };
  if (n === 180) return { dx: 0, dz: 1 };
  return { dx: -1, dz: 0 };
}

/**
 * Constrói a cena 3D completa de uma fase em grade a partir do JSON (LevelDefinition).
 */
export function buildGridLevel3D(level: GridLevelDefinition): BuiltGridLevel {
  const { world } = level;
  const palette = THEME_PALETTES[level.theme] ?? THEME_PALETTES.meadow;
  const root = new THREE.Group();
  const collectibles = new Map<string, THREE.Group>();
  const dropZones = new Map<string, BuiltDropZone>();
  const boxes = new Map<string, THREE.Group>();
  const guardDogs = new Map<string, GuardDogRig>();
  const pressurePlates = new Map<string, BuiltPressurePlate>();
  const gates = new Map<string, BuiltGate>();
  const waterMeshes: THREE.Mesh[] = [];
  const puddleRipples: PuddleRippleEffect[] = [];
  const grassTufts: GrassTuftEffect[] = [];

  for (let gz = 0; gz < world.map.length; gz++) {
    const row = world.map[gz] ?? '';
    for (let gx = 0; gx < row.length; gx++) {
      const symbol = row[gx];
      if (!symbol) continue;
      const tile = world.legend[symbol];
      if (!tile || tile.type === 'void') continue;

      if (tile.type === 'water') {
        const water = createWaterTile(gx, gz, world.tileSize, palette);
        waterMeshes.push(water);
        root.add(water);
        continue;
      }

      // Ground, tall_grass, low_obstacle e obstacle possuem uma base de chão
      root.add(
        createGroundTile(
          tile,
          gx,
          gz,
          world.tileSize,
          world.elevationStep,
          palette,
        ),
      );

      const pos = gridToWorldPosition(world, gx, gz, tile.height ?? 0);
      if (tile.type === 'tall_grass') {
        const tallTufts = createTallGrassTuftsForTile(pos.x, pos.y, pos.z);
        for (const tuft of tallTufts) {
          grassTufts.push(tuft);
          root.add(tuft.group);
        }
      } else if (tile.type === 'ground' && (!tile.visual || tile.visual === 'grass')) {
        const tufts = createGrassTuftsForTile(pos.x, pos.y, pos.z, palette);
        for (const tuft of tufts) {
          grassTufts.push(tuft);
          root.add(tuft.group);
        }
      } else if (tile.type === 'low_obstacle') {
        const puddleBuilt = createLowObstacleVisual(tile, pos.x, pos.y, pos.z);
        puddleRipples.push(...puddleBuilt.ripples);
        root.add(puddleBuilt.group);
      } else if (tile.type === 'obstacle') {
        root.add(createHighObstacleVisual(tile, pos.x, pos.y, pos.z));
      }
    }
  }

  // Coletáveis (peixinhos / novelos / estrelas)
  for (const item of world.collectibles) {
    const height = getTileHeightAt(world, item.x, item.z);
    const pos = gridToWorldPosition(world, item.x, item.z, height);
    const meshGroup = createCollectibleMesh(item, pos.x, pos.y, pos.z);
    collectibles.set(item.id, meshGroup);
    root.add(meshGroup);
  }

  // Zonas de depósito coloridas (Bloco B.4+)
  for (const zone of world.dropZones ?? []) {
    const height = getTileHeightAt(world, zone.x, zone.z);
    const pos = gridToWorldPosition(world, zone.x, zone.z, height);
    const builtZone = createDropZoneVisual(zone, pos.x, pos.y, pos.z);
    dropZones.set(zone.id, builtZone);
    root.add(builtZone.group);
  }

  // Botões de pressão (Bloco C.7+)
  for (const plate of world.pressurePlates ?? []) {
    const height = getTileHeightAt(world, plate.x, plate.z);
    const pos = gridToWorldPosition(world, plate.x, plate.z, height);
    const builtPlate = createPressurePlateVisual(plate, pos.x, pos.y, pos.z);
    pressurePlates.set(plate.id, builtPlate);
    root.add(builtPlate.group);
  }

  // Portões / pontes retráteis (Bloco C.7+)
  for (const gate of world.gates ?? []) {
    const tile = world.legend[world.map[gate.z]?.[gate.x] ?? ''];
    const height = tile?.type === 'water' || tile?.type === 'void' ? 0 : getTileHeightAt(world, gate.x, gate.z);
    const pos = gridToWorldPosition(world, gate.x, gate.z, height);
    const builtGate = createGateVisual(gate, pos.x, pos.y, pos.z, world.tileSize);
    gates.set(gate.id, builtGate);
    root.add(builtGate.group);
  }

  // Caixas de papelão empurráveis/puxáveis (Bloco C.5+)
  for (const box of world.movableBoxes ?? []) {
    const height = getTileHeightAt(world, box.x, box.z);
    const pos = gridToWorldPosition(world, box.x, box.z, height);
    const boxGroup = createMovableBoxVisual(box, pos.x, pos.y, pos.z);
    boxes.set(box.id, boxGroup);
    root.add(boxGroup);
  }

  // Cães de guarda por turno (Bloco C.1+)
  for (const dog of world.guardDogs ?? []) {
    const dogRig = new GuardDogRig(dog.id, world.tileSize);
    const step = dog.path[0] ?? { x: 0, z: 0, yawDeg: 0 };
    const dogHeight = getTileHeightAt(world, step.x, step.z);
    dogRig.setGridPose(step.x, step.z, step.yawDeg, dogHeight * world.elevationStep, world.tileSize);

    const visionRange = dog.visionRange ?? 3;
    const { dx, dz } = yawDegToDelta(step.yawDeg);
    const initialCells: Array<{ x: number; z: number }> = [];
    for (let s = 1; s <= visionRange; s++) {
      const cx = step.x + dx * s;
      const cz = step.z + dz * s;
      const symbol = world.map[cz]?.[cx];
      const t = symbol ? world.legend[symbol] : undefined;
      const hasBox = (world.movableBoxes ?? []).some((b) => b.x === cx && b.z === cz);
      const hasClosedGate = (world.gates ?? []).some((g) => g.x === cx && g.z === cz);
      if (!t || t.type === 'obstacle' || hasBox || hasClosedGate) {
        break;
      }
      initialCells.push({ x: cx, z: cz });
    }
    dogRig.updateVisionCells(
      { visionCells: initialCells },
      (cx, cz) => getTileHeightAt(world, cx, cz) * world.elevationStep,
      world.tileSize,
    );

    guardDogs.set(dog.id, dogRig);
    root.add(dogRig.root);
    root.add(dogRig.visionGroup);
  }

  // Objetivo (caminha aconchegante do gatinho)
  const goalHeight = getTileHeightAt(world, world.goal.x, world.goal.z);
  const goalPos = gridToWorldPosition(world, world.goal.x, world.goal.z, goalHeight);
  const goalBed = createGoalCatBed(goalPos.x, goalPos.y, goalPos.z);
  root.add(goalBed.group);

  return {
    root,
    center: computeGridMapCenter(world),
    collectibles,
    dropZones,
    boxes,
    guardDogs,
    pressurePlates,
    gates,
    waterMeshes,
    puddleRipples,
    grassTufts,
    goalBeacon: goalBed.beacon,
  };
}
