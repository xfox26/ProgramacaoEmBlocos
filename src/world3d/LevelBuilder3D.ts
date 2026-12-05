import * as THREE from 'three';
import type {
  CollectibleDefinition,
  CollectibleVisual,
  DropZoneDefinition,
  GateDefinition,
  GridLevelDefinition,
  GridWorldDefinition,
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
import { getSceneThemePreset } from './themePresets';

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
  axis: 'x' | 'z';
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
  stepTrim: string;
}

const THEME_PALETTES: Record<LevelTheme, ThemePalette> = {
  meadow: {
    grassLight: '#7bd87b',
    grassDark: '#65c465',
    soil: '#9e7450',
    water: '#4cb5f5',
    stepTrim: '#e9dec9',
  },
  park: {
    grassLight: '#84dc82',
    grassDark: '#6cc86a',
    soil: '#8e6b4f',
    water: '#54bdf8',
    stepTrim: '#ede4d3',
  },
  beach: {
    grassLight: '#f3dc9b',
    grassDark: '#e7cb82',
    soil: '#cfa866',
    water: '#38bdf8',
    stepTrim: '#fff3d4',
  },
  night: {
    grassLight: '#569c86',
    grassDark: '#478673',
    soil: '#5e5057',
    water: '#2b6cb0',
    stepTrim: '#9cb3c9',
  },
};

/**
 * Cache de geometrias e materiais compartilhados por nível (V-08 / ADR-017).
 * O `disposeObjectTree` em Scene3DController usa `Set`, descartando cada recurso exatamente uma vez.
 */
class LevelAssetCache {
  private readonly geometries = new Map<string, THREE.BufferGeometry>();
  private readonly materials = new Map<string, THREE.Material>();

  public getGeometry<T extends THREE.BufferGeometry>(key: string, factory: () => T): T {
    const existing = this.geometries.get(key);
    if (existing) {
      return existing as T;
    }
    const created = factory();
    this.geometries.set(key, created);
    return created;
  }

  public getStandardMaterial(
    color: string,
    roughness = 0.78,
    options?: {
      metalness?: number;
      flatShading?: boolean;
      transparent?: boolean;
      opacity?: number;
    },
  ): THREE.MeshStandardMaterial {
    const key = [
      color,
      roughness.toFixed(2),
      (options?.metalness ?? 0).toFixed(2),
      options?.flatShading ? '1' : '0',
      options?.transparent ? '1' : '0',
      (options?.opacity ?? 1).toFixed(2),
    ].join('|');

    const existing = this.materials.get(key);
    if (existing) {
      return existing as THREE.MeshStandardMaterial;
    }

    const mat = new THREE.MeshStandardMaterial({
      color,
      roughness,
      metalness: options?.metalness ?? 0,
      flatShading: options?.flatShading ?? false,
      transparent: options?.transparent ?? false,
      opacity: options?.opacity ?? 1,
    });
    this.materials.set(key, mat);
    return mat;
  }
}

/**
 * Hash determinístico leve [0, 1) por coordenada de grade para variação sutil de árvores e pedras (V-07a).
 */
export function deterministicTileHash(gx: number, gz: number, salt = 0): number {
  const n = Math.sin(gx * 127.1 + gz * 311.7 + salt * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

function walkableNeighborWeight(world: GridWorldDefinition, gx: number, gz: number): number {
  const symbol = world.map[gz]?.[gx];
  if (!symbol) return 0;
  const tile = world.legend[symbol];
  if (!tile) return 0;
  if (tile.type === 'ground' || tile.type === 'tall_grass') return 2;
  if (tile.type === 'low_obstacle') return 1;
  return 0;
}

function isWalkableNeighbor(world: GridWorldDefinition, gx: number, gz: number): boolean {
  return walkableNeighborWeight(world, gx, gz) > 0;
}

/**
 * Infere automaticamente o eixo de travessia ('x' = Leste-Oeste, 'z' = Norte-Sul) de uma ponte/portão
 * comparando o suporte caminhável nos dois pares de vizinhos opostos, respeitando `gate.axis` (V-05).
 */
export function inferGateAxis(
  world: GridWorldDefinition,
  gate: Pick<GateDefinition, 'x' | 'z' | 'axis'>,
): 'x' | 'z' {
  if (gate.axis === 'x' || gate.axis === 'z') {
    return gate.axis;
  }
  const horizScore =
    walkableNeighborWeight(world, gate.x - 1, gate.z) +
    walkableNeighborWeight(world, gate.x + 1, gate.z);
  const vertScore =
    walkableNeighborWeight(world, gate.x, gate.z - 1) +
    walkableNeighborWeight(world, gate.x, gate.z + 1);

  if (horizScore > vertScore) {
    return 'x';
  }
  return 'z';
}

function brightenHex(hex: string, factor: number): string {
  const c = new THREE.Color(hex);
  c.offsetHSL(0, 0, factor);
  return `#${c.getHexString()}`;
}

function createGroundTile(
  tile: TileDefinition,
  x: number,
  z: number,
  tileSize: number,
  elevationStep: number,
  palette: ThemePalette,
  cache: LevelAssetCache,
): THREE.Group {
  const group = new THREE.Group();
  const height = tile.height ?? 0;
  const topY = height * elevationStep;
  const bodyHeight = 0.48 + topY;

  const isEven = (x + z) % 2 === 0;
  let topColor = isEven ? palette.grassLight : palette.grassDark;
  if (tile.type === 'tall_grass') {
    topColor = isEven ? '#4da852' : '#3d9142';
  } else if (tile.visual === 'stone') {
    topColor = isEven ? '#cbd5e1' : '#b6c2d1';
  } else if (tile.visual === 'wood') {
    topColor = isEven ? '#d9a066' : '#c78c52';
  }

  // Variação sutil de luminosidade para degraus elevados (V-06a)
  if (height > 0) {
    topColor = brightenHex(topColor, Math.min(0.11, height * 0.055));
  }

  // Base encaixada sem frestas verticais (tileSize * 1.002 — V-02)
  const baseGeo = cache.getGeometry(
    `ground-base-${tileSize}-${bodyHeight.toFixed(3)}`,
    () => new THREE.BoxGeometry(tileSize * 1.002, bodyHeight, tileSize * 1.002),
  );
  const baseMat = cache.getStandardMaterial(palette.soil, 0.88);
  const baseMesh = new THREE.Mesh(baseGeo, baseMat);
  baseMesh.position.set(x * tileSize, topY - bodyHeight / 2, z * tileSize);
  baseMesh.receiveShadow = true;
  baseMesh.castShadow = true;
  group.add(baseMesh);

  // Faixa lateral clara nos degraus elevados para leitura espacial imediata (V-06a)
  if (height > 0) {
    const trimGeo = cache.getGeometry(
      `step-trim-${tileSize}`,
      () => new THREE.BoxGeometry(tileSize * 0.996, 0.06, tileSize * 0.996),
    );
    const trimMat = cache.getStandardMaterial(palette.stepTrim, 0.72);
    const trimMesh = new THREE.Mesh(trimGeo, trimMat);
    trimMesh.position.set(x * tileSize, topY - 0.1, z * tileSize);
    trimMesh.receiveShadow = true;
    group.add(trimMesh);
  }

  // Tampo com chanfro sutil sobre base contínua (preserva leitura da grade sem vazar o céu)
  const capGeo = cache.getGeometry(
    `ground-cap-${tileSize}`,
    () => new THREE.BoxGeometry(tileSize * 0.968, 0.095, tileSize * 0.968),
  );
  const capMat = cache.getStandardMaterial(topColor, 0.75);
  const capMesh = new THREE.Mesh(capGeo, capMat);
  capMesh.position.set(x * tileSize, topY - 0.028, z * tileSize);
  capMesh.receiveShadow = true;
  group.add(capMesh);

  return group;
}

function createWaterTile(
  x: number,
  z: number,
  tileSize: number,
  palette: ThemePalette,
  cache: LevelAssetCache,
): THREE.Mesh {
  // Água contínua sem frestas verticais (tileSize * 1.008 — V-02)
  const geo = cache.getGeometry(
    `water-tile-${tileSize}`,
    () => new THREE.BoxGeometry(tileSize * 1.008, 0.28, tileSize * 1.008),
  );
  const mat = cache.getStandardMaterial(palette.water, 0.18, {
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
  cache: LevelAssetCache,
): GrassTuftEffect[] {
  const effects: GrassTuftEffect[] = [];
  const bladeMat = cache.getStandardMaterial(palette.grassLight, 0.72);
  const bladeGeo = cache.getGeometry('small-grass-blade', () => {
    const g = new THREE.ConeGeometry(0.028, 0.13, 4);
    g.translate(0, 0.065, 0);
    return g;
  });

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
      // Desativa sombra nas folhas minúsculas de grama comum para desempenho 60 FPS (V-08)
      blade.castShadow = false;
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
  cache: LevelAssetCache,
): { group: THREE.Group; ripples: PuddleRippleEffect[] } {
  const group = new THREE.Group();
  group.position.set(wx, wy, wz);
  const ripples: PuddleRippleEffect[] = [];

  if (tile.visual === 'log') {
    const logGeo = cache.getGeometry(
      'low-log',
      () => new THREE.CylinderGeometry(0.14, 0.14, 0.78, 10),
    );
    const logMat = cache.getStandardMaterial('#8d5b36', 0.85, { flatShading: true });
    const log = new THREE.Mesh(logGeo, logMat);
    log.rotation.z = Math.PI / 2;
    log.position.y = 0.14;
    log.castShadow = true;
    group.add(log);
  } else {
    const puddleGeo = cache.getGeometry(
      'puddle-base',
      () => new THREE.CylinderGeometry(0.36, 0.4, 0.04, 16),
    );
    const puddleMat = cache.getStandardMaterial('#4fc3f7', 0.15, { metalness: 0.12 });
    const puddle = new THREE.Mesh(puddleGeo, puddleMat);
    puddle.position.y = 0.03;
    puddle.receiveShadow = true;
    group.add(puddle);

    const ringGeo = cache.getGeometry(
      'puddle-ring',
      () => new THREE.RingGeometry(0.24, 0.31, 20),
    );
    const dropletGeo = cache.getGeometry(
      'puddle-droplet',
      () => new THREE.SphereGeometry(0.036, 8, 8),
    );
    const dropletMat = cache.getStandardMaterial('#b3ebff', 0.1, {
      transparent: true,
      opacity: 0.85,
    });

    for (let i = 0; i < 2; i++) {
      // Material próprio por anel porque a opacidade anima por fase no Scene3DController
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

      const droplet = new THREE.Mesh(dropletGeo, dropletMat);
      droplet.position.set(i === 0 ? -0.06 : 0.08, 0.35, i === 0 ? 0.05 : -0.06);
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
  gx: number,
  gz: number,
  wx: number,
  wy: number,
  wz: number,
  cache: LevelAssetCache,
): THREE.Group {
  const group = new THREE.Group();
  group.position.set(wx, wy, wz);

  // Variação determinística de rotação, escala e tom estilizado (V-07a)
  const h1 = deterministicTileHash(gx, gz, 1);
  const h2 = deterministicTileHash(gx, gz, 2);
  const h3 = deterministicTileHash(gx, gz, 3);
  const yaw = h1 * Math.PI * 2;
  const scale = 0.9 + h2 * 0.2;

  if (tile.visual === 'rock') {
    const rockColors = ['#8e9aaf', '#7c899e', '#9ba7ba'];
    const rockColor = rockColors[Math.floor(h3 * rockColors.length)] ?? '#8e9aaf';
    const rockGeo = cache.getGeometry('rock-dodec', () => new THREE.DodecahedronGeometry(0.34, 0));
    const rockMat = cache.getStandardMaterial(rockColor, 0.85, { flatShading: true });
    const rock = new THREE.Mesh(rockGeo, rockMat);
    rock.position.y = 0.27 * scale;
    rock.rotation.set(h2 * 0.4, yaw, h3 * 0.3);
    rock.scale.set(1.05 * scale, 0.82 * scale, 0.95 * scale);
    rock.castShadow = true;
    rock.receiveShadow = true;
    group.add(rock);
  } else if (tile.visual === 'bush') {
    const bushColors = ['#3ea85c', '#359650', '#48b566'];
    const bushColor = bushColors[Math.floor(h3 * bushColors.length)] ?? '#3ea85c';
    const bushGeo = cache.getGeometry('bush-ico', () => new THREE.IcosahedronGeometry(0.3, 1));
    const bushMat = cache.getStandardMaterial(bushColor, 0.8, { flatShading: true });
    const main = new THREE.Mesh(bushGeo, bushMat);
    main.position.y = 0.24 * scale;
    main.rotation.y = yaw;
    main.scale.setScalar(scale);
    main.castShadow = true;
    group.add(main);
  } else {
    const trunkGeo = cache.getGeometry(
      'tree-trunk',
      () => new THREE.CylinderGeometry(0.1, 0.14, 0.42, 7),
    );
    const trunkMat = cache.getStandardMaterial('#8b5a2b', 0.9, { flatShading: true });
    const trunk = new THREE.Mesh(trunkGeo, trunkMat);
    trunk.position.y = 0.21;
    trunk.castShadow = true;
    group.add(trunk);

    const canopyColors = ['#399e5a', '#2f8f50', '#45ab62'];
    const canopyColor = canopyColors[Math.floor(h3 * canopyColors.length)] ?? '#399e5a';
    const canopyMat = cache.getStandardMaterial(canopyColor, 0.76, { flatShading: true });

    const bottomGeo = cache.getGeometry(
      'tree-canopy-bottom',
      () => new THREE.ConeGeometry(0.38, 0.55, 7),
    );
    const canopyBottom = new THREE.Mesh(bottomGeo, canopyMat);
    canopyBottom.position.y = 0.62;
    canopyBottom.castShadow = true;
    group.add(canopyBottom);

    const topGeo = cache.getGeometry(
      'tree-canopy-top',
      () => new THREE.ConeGeometry(0.28, 0.45, 7),
    );
    const canopyTop = new THREE.Mesh(topGeo, canopyMat);
    canopyTop.position.y = 0.92;
    canopyTop.castShadow = true;
    group.add(canopyTop);

    group.rotation.y = yaw;
    group.scale.set(scale, 0.92 + h1 * 0.2, scale);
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

/**
 * Cesto quadrado trançado com moldura colorida da cor aceita — silhueta distinta da caminha objetivo (V-03)
 * e exibindo o visual real do item entregue (V-07b).
 */
function createDropZoneVisual(
  zone: DropZoneDefinition,
  depositedVisual: CollectibleVisual,
  wx: number,
  wy: number,
  wz: number,
  cache: LevelAssetCache,
): BuiltDropZone {
  const palette = ITEM_COLOR_PALETTES[zone.acceptedColor];
  const group = new THREE.Group();
  group.position.set(wx, wy, wz);

  const wickerMat = cache.getStandardMaterial('#c69258', 0.85, { flatShading: true });
  const wickerDarkMat = cache.getStandardMaterial('#a9743c', 0.88, { flatShading: true });
  const accentMat = cache.getStandardMaterial(palette.main, 0.5);
  const innerMat = cache.getStandardMaterial(palette.light, 0.8);

  // Fundo quadrado do cesto trançado
  const floorGeo = cache.getGeometry('basket-floor', () => new THREE.BoxGeometry(0.66, 0.05, 0.66));
  const floor = new THREE.Mesh(floorGeo, wickerDarkMat);
  floor.position.y = 0.025;
  floor.receiveShadow = true;
  group.add(floor);

  const linerGeo = cache.getGeometry('basket-liner', () => new THREE.BoxGeometry(0.56, 0.03, 0.56));
  const liner = new THREE.Mesh(linerGeo, innerMat);
  liner.position.y = 0.052;
  liner.receiveShadow = true;
  group.add(liner);

  // 4 paredes baixas trançadas + borda superior colorida
  const wallXGeo = cache.getGeometry('basket-wall-x', () => new THREE.BoxGeometry(0.68, 0.18, 0.06));
  const wallZGeo = cache.getGeometry('basket-wall-z', () => new THREE.BoxGeometry(0.06, 0.18, 0.68));
  const rimXGeo = cache.getGeometry('basket-rim-x', () => new THREE.BoxGeometry(0.72, 0.06, 0.085));
  const rimZGeo = cache.getGeometry('basket-rim-z', () => new THREE.BoxGeometry(0.085, 0.06, 0.72));

  for (const sign of [-1, 1] as const) {
    const wallFB = new THREE.Mesh(wallXGeo, wickerMat);
    wallFB.position.set(0, 0.11, sign * 0.31);
    wallFB.castShadow = true;
    wallFB.receiveShadow = true;
    group.add(wallFB);

    const wallLR = new THREE.Mesh(wallZGeo, wickerDarkMat);
    wallLR.position.set(sign * 0.31, 0.11, 0);
    wallLR.castShadow = true;
    wallLR.receiveShadow = true;
    group.add(wallLR);

    const rimFB = new THREE.Mesh(rimXGeo, accentMat);
    rimFB.position.set(0, 0.21, sign * 0.31);
    rimFB.castShadow = true;
    group.add(rimFB);

    const rimLR = new THREE.Mesh(rimZGeo, accentMat);
    rimLR.position.set(sign * 0.31, 0.21, 0);
    rimLR.castShadow = true;
    group.add(rimLR);
  }

  // Bandeirola/etiqueta colorida no canto para leitura imediata da cor
  const postGeo = cache.getGeometry('basket-post', () => new THREE.CylinderGeometry(0.022, 0.022, 0.34, 6));
  const post = new THREE.Mesh(postGeo, wickerDarkMat);
  post.position.set(0.32, 0.17, -0.32);
  group.add(post);

  const flagGeo = cache.getGeometry('basket-flag', () => new THREE.BoxGeometry(0.18, 0.12, 0.03));
  const flag = new THREE.Mesh(flagGeo, accentMat);
  flag.position.set(0.4, 0.29, -0.32);
  flag.castShadow = true;
  group.add(flag);

  // Item real depositado dentro do cesto após soltar() (V-07b)
  const depositedMesh = createCollectibleVisualGroup(depositedVisual, zone.acceptedColor, 0.88);
  depositedMesh.position.set(0, 0.22, 0);
  depositedMesh.visible = false;
  group.add(depositedMesh);

  return { group, depositedMesh };
}

/**
 * Caminha objetivo redonda acolhedora com travesseiro, orelhinhas de gato no encosto
 * e estrela dourada pulsante (V-03).
 */
function createGoalCatBed(wx: number, wy: number, wz: number): {
  group: THREE.Group;
  beacon: THREE.Object3D;
} {
  const group = new THREE.Group();
  group.position.set(wx, wy, wz);

  const rimMat = new THREE.MeshStandardMaterial({ color: '#ff8fab', roughness: 0.68 });
  const innerEarMat = new THREE.MeshStandardMaterial({ color: '#ffc2d1', roughness: 0.72 });
  const cushionMat = new THREE.MeshStandardMaterial({ color: '#fff3d6', roughness: 0.85 });
  const pillowMat = new THREE.MeshStandardMaterial({ color: '#ffccd5', roughness: 0.75 });

  // Borda fofa redonda da caminha
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.095, 10, 24), rimMat);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.09;
  rim.castShadow = true;
  rim.receiveShadow = true;
  group.add(rim);

  // Orelhinhas de gato no encosto (-Z) da caminha
  const earGeo = new THREE.ConeGeometry(0.085, 0.15, 4);
  const innerGeo = new THREE.ConeGeometry(0.048, 0.09, 4);
  for (const side of [-1, 1] as const) {
    const ear = new THREE.Mesh(earGeo, rimMat);
    ear.position.set(side * 0.18, 0.21, -0.28);
    ear.rotation.y = Math.PI / 4;
    ear.rotation.z = -side * 0.14;
    ear.castShadow = true;
    group.add(ear);

    const inner = new THREE.Mesh(innerGeo, innerEarMat);
    inner.position.set(side * 0.18, 0.2, -0.26);
    inner.rotation.y = Math.PI / 4;
    inner.rotation.z = -side * 0.14;
    group.add(inner);
  }

  // Almofada interna creme + travesseirinho
  const cushion = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.29, 0.075, 18), cushionMat);
  cushion.position.y = 0.055;
  cushion.receiveShadow = true;
  group.add(cushion);

  const pillow = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.08, 0.14), pillowMat);
  pillow.position.set(0, 0.11, -0.14);
  pillow.rotation.x = 0.16;
  pillow.castShadow = true;
  group.add(pillow);

  // Estrela dourada flutuante (2 octaedros cruzados formando estrela luminosa)
  const beaconGroup = new THREE.Group();
  const starMat = new THREE.MeshStandardMaterial({
    color: '#ffd43b',
    emissive: '#f59f00',
    emissiveIntensity: 0.55,
    roughness: 0.22,
    metalness: 0.2,
  });
  const starA = new THREE.Mesh(new THREE.OctahedronGeometry(0.145, 0), starMat);
  starA.scale.set(0.65, 1.25, 0.65);
  const starB = new THREE.Mesh(new THREE.OctahedronGeometry(0.145, 0), starMat);
  starB.scale.set(1.25, 0.65, 0.65);
  beaconGroup.add(starA, starB);
  beaconGroup.position.y = 0.6;
  beaconGroup.userData.baseY = 0.6;
  group.add(beaconGroup);

  return { group, beacon: beaconGroup };
}

function createTallGrassTuftsForTile(
  wx: number,
  wy: number,
  wz: number,
  cache: LevelAssetCache,
): GrassTuftEffect[] {
  const effects: GrassTuftEffect[] = [];
  const bladeMatDark = cache.getStandardMaterial('#2b7a38', 0.72);
  const bladeMatLight = cache.getStandardMaterial('#3ea34b', 0.68);
  const bladeGeo = cache.getGeometry('tall-grass-blade', () => {
    const g = new THREE.ConeGeometry(0.048, 0.48, 4);
    g.translate(0, 0.24, 0);
    return g;
  });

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
      blade.castShadow = false;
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
  cache: LevelAssetCache,
): THREE.Group {
  const group = new THREE.Group();
  group.name = `movable-box-${box.id}`;
  group.position.set(wx, wy, wz);

  const cardboardMat = cache.getStandardMaterial('#d49a59', 0.85);
  const flapMat = cache.getStandardMaterial('#c48645', 0.85);
  const tapeMat = cache.getStandardMaterial('#ead2a8', 0.55);

  const body = new THREE.Mesh(
    cache.getGeometry('box-body', () => new THREE.BoxGeometry(0.68, 0.64, 0.68)),
    cardboardMat,
  );
  body.position.y = 0.32;
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  const lid = new THREE.Mesh(
    cache.getGeometry('box-lid', () => new THREE.BoxGeometry(0.71, 0.05, 0.71)),
    flapMat,
  );
  lid.position.y = 0.63;
  lid.castShadow = true;
  group.add(lid);

  const tapeTop = new THREE.Mesh(
    cache.getGeometry('box-tape-top', () => new THREE.BoxGeometry(0.14, 0.06, 0.72)),
    tapeMat,
  );
  tapeTop.position.y = 0.635;
  group.add(tapeTop);

  const tapeFront = new THREE.Mesh(
    cache.getGeometry('box-tape-front', () => new THREE.BoxGeometry(0.14, 0.22, 0.7)),
    tapeMat,
  );
  tapeFront.position.y = 0.52;
  group.add(tapeFront);

  return group;
}

function createPressurePlateVisual(
  plate: PressurePlateDefinition,
  wx: number,
  wy: number,
  wz: number,
  cache: LevelAssetCache,
): BuiltPressurePlate {
  const group = new THREE.Group();
  group.position.set(wx, wy, wz);

  const frameMat = cache.getStandardMaterial('#495057', 0.7);
  const frame = new THREE.Mesh(
    cache.getGeometry('plate-frame', () => new THREE.BoxGeometry(0.74, 0.04, 0.74)),
    frameMat,
  );
  frame.position.y = 0.02;
  frame.receiveShadow = true;
  group.add(frame);

  // Material dedicado por botão (muda de laranja para verde junto com o cabo luminoso)
  const mat = new THREE.MeshStandardMaterial({
    color: '#ff922b',
    emissive: '#e8590c',
    emissiveIntensity: 0.4,
    roughness: 0.38,
  });
  const pad = new THREE.Mesh(
    cache.getGeometry('plate-pad', () => new THREE.BoxGeometry(0.56, 0.07, 0.56)),
    mat,
  );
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

/**
 * Cria trilha/cabo luminoso no piso conectando visualmente o botão de pressão ao portão/ponte (V-05b).
 * Compartilha `plate.mat`, mudando automaticamente de laranja para verde quando ativado!
 */
function createPlateGateConduit(
  world: GridWorldDefinition,
  plate: BuiltPressurePlate,
  gate: BuiltGate,
): THREE.Group {
  const group = new THREE.Group();
  const y = Math.max(
    getTileHeightAt(world, plate.x, plate.z),
    getTileHeightAt(world, gate.x, gate.z),
  ) * world.elevationStep + 0.032;

  const px = plate.x * world.tileSize;
  const pz = plate.z * world.tileSize;
  const gx = gate.x * world.tileSize;
  const gz = gate.z * world.tileSize;

  // Segmento em L (primeiro em Z até a linha do portão ou X até a coluna do portão)
  const cornerX = px;
  const cornerZ = gz;

  const dz = cornerZ - pz;
  if (Math.abs(dz) > 0.01) {
    const segZ = new THREE.Mesh(
      new THREE.BoxGeometry(0.09, 0.024, Math.abs(dz) + 0.09),
      plate.mat,
    );
    segZ.position.set(px, y, (pz + cornerZ) / 2);
    group.add(segZ);
  }

  const dx = gx - cornerX;
  if (Math.abs(dx) > 0.01) {
    const segX = new THREE.Mesh(
      new THREE.BoxGeometry(Math.abs(dx) + 0.09, 0.024, 0.09),
      plate.mat,
    );
    segX.position.set((cornerX + gx) / 2, y, cornerZ);
    group.add(segX);
  }

  // Nó luminoso na quina
  if (Math.abs(dx) > 0.01 && Math.abs(dz) > 0.01) {
    const node = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.032, 10), plate.mat);
    node.position.set(cornerX, y + 0.004, cornerZ);
    group.add(node);
  }

  return group;
}

function createGateVisual(
  world: GridWorldDefinition,
  gate: GateDefinition,
  wx: number,
  wy: number,
  wz: number,
  tileSize: number,
  cache: LevelAssetCache,
): BuiltGate {
  const visual = gate.visual ?? 'gate';
  const axis = inferGateAxis(world, gate);
  const group = new THREE.Group();
  group.position.set(wx, wy, wz);

  if (visual === 'bridge') {
    const orientationGroup = new THREE.Group();
    if (axis === 'x') {
      // Ponte Leste-Oeste: articula a partir do lado Oeste (-X) se houver solo lá, senão Leste (+X)
      const hingeOnWest = isWalkableNeighbor(world, gate.x - 1, gate.z);
      orientationGroup.rotation.y = hingeOnWest ? Math.PI / 2 : -Math.PI / 2;
    } else {
      const hingeOnNorth = isWalkableNeighbor(world, gate.x, gate.z - 1);
      orientationGroup.rotation.y = hingeOnNorth ? 0 : Math.PI;
    }

    const deckGroup = new THREE.Group();
    const plankMat = cache.getStandardMaterial('#b0723b', 0.8);
    const railMat = cache.getStandardMaterial('#7f4f24', 0.85);

    const deck = new THREE.Mesh(
      cache.getGeometry(
        `bridge-deck-${tileSize}`,
        () => new THREE.BoxGeometry(tileSize * 0.94, 0.1, tileSize * 0.96),
      ),
      plankMat,
    );
    deck.position.set(0, 0.05, tileSize * 0.48);
    deck.castShadow = true;
    deck.receiveShadow = true;
    deckGroup.add(deck);

    const trim = new THREE.Mesh(
      cache.getGeometry(
        `bridge-trim-${tileSize}`,
        () => new THREE.BoxGeometry(tileSize * 0.98, 0.14, 0.08),
      ),
      railMat,
    );
    trim.position.set(0, 0.06, tileSize * 0.05);
    deckGroup.add(trim);

    // Pivot na borda traseira (-Z local): fechado = levantado em pé, aberto = abaixado sobre a água
    deckGroup.position.set(0, -0.02, -tileSize * 0.48);
    deckGroup.rotation.x = -Math.PI / 2.2;
    orientationGroup.add(deckGroup);
    group.add(orientationGroup);

    return {
      group,
      barrier: deckGroup,
      visual,
      axis,
      x: gate.x,
      z: gate.z,
    };
  }

  const barrier = new THREE.Group();
  if (axis === 'x') {
    barrier.rotation.y = Math.PI / 2;
  }
  const postMat = cache.getStandardMaterial('#8d5524', 0.78);
  const barMat = cache.getStandardMaterial('#c68642', 0.72);

  const postGeo = cache.getGeometry('gate-post', () => new THREE.BoxGeometry(0.12, 0.75, 0.12));
  const barGeo = cache.getGeometry('gate-bar', () => new THREE.BoxGeometry(0.76, 0.14, 0.09));

  const leftPost = new THREE.Mesh(postGeo, postMat);
  leftPost.position.set(-0.34, 0.375, 0);
  leftPost.castShadow = true;
  const rightPost = new THREE.Mesh(postGeo, postMat);
  rightPost.position.set(0.34, 0.375, 0);
  rightPost.castShadow = true;
  const topBar = new THREE.Mesh(barGeo, barMat);
  topBar.position.set(0, 0.56, 0);
  topBar.castShadow = true;
  const midBar = new THREE.Mesh(barGeo, barMat);
  midBar.position.set(0, 0.28, 0);
  midBar.castShadow = true;

  barrier.add(leftPost, rightPost, topBar, midBar);
  group.add(barrier);

  return {
    group,
    barrier,
    visual,
    axis,
    x: gate.x,
    z: gate.z,
  };
}

/**
 * Constrói a cena 3D completa de uma fase em grade a partir do JSON (LevelDefinition).
 */
export function buildGridLevel3D(level: GridLevelDefinition): BuiltGridLevel {
  const { world } = level;
  const palette = THEME_PALETTES[level.theme] ?? THEME_PALETTES.meadow;
  const themePreset = getSceneThemePreset(level.theme);
  const cache = new LevelAssetCache();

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
        const water = createWaterTile(gx, gz, world.tileSize, palette, cache);
        waterMeshes.push(water);
        root.add(water);
        continue;
      }

      root.add(
        createGroundTile(
          tile,
          gx,
          gz,
          world.tileSize,
          world.elevationStep,
          palette,
          cache,
        ),
      );

      const pos = gridToWorldPosition(world, gx, gz, tile.height ?? 0);
      if (tile.type === 'tall_grass') {
        const tallTufts = createTallGrassTuftsForTile(pos.x, pos.y, pos.z, cache);
        for (const tuft of tallTufts) {
          grassTufts.push(tuft);
          root.add(tuft.group);
        }
      } else if (tile.type === 'ground' && (!tile.visual || tile.visual === 'grass')) {
        const tufts = createGrassTuftsForTile(pos.x, pos.y, pos.z, palette, cache);
        for (const tuft of tufts) {
          grassTufts.push(tuft);
          root.add(tuft.group);
        }
      } else if (tile.type === 'low_obstacle') {
        const puddleBuilt = createLowObstacleVisual(tile, pos.x, pos.y, pos.z, cache);
        puddleRipples.push(...puddleBuilt.ripples);
        root.add(puddleBuilt.group);
      } else if (tile.type === 'obstacle') {
        root.add(createHighObstacleVisual(tile, gx, gz, pos.x, pos.y, pos.z, cache));
      }
    }
  }

  const center = computeGridMapCenter(world);

  // Plano de fundo marinho contínuo sob a ilha quando há água (V-02)
  if (waterMeshes.length > 0) {
    const rows = world.map.length;
    const cols = world.map.reduce((max, r) => Math.max(max, r.length), 0);
    const seabed = new THREE.Mesh(
      new THREE.PlaneGeometry((cols + 1.5) * world.tileSize, (rows + 1.5) * world.tileSize),
      cache.getStandardMaterial(themePreset.seabedColor, 0.92),
    );
    seabed.rotation.x = -Math.PI / 2;
    seabed.position.set(center[0], -0.42, center[2]);
    seabed.receiveShadow = true;
    root.add(seabed);
  }

  // Coletáveis (peixinhos / novelos / estrelas)
  for (const item of world.collectibles) {
    const height = getTileHeightAt(world, item.x, item.z);
    const pos = gridToWorldPosition(world, item.x, item.z, height);
    const meshGroup = createCollectibleMesh(item, pos.x, pos.y, pos.z);
    collectibles.set(item.id, meshGroup);
    root.add(meshGroup);
  }

  // Zonas de depósito coloridas (cestos quadrados trançados — V-03 & V-07b)
  for (const zone of world.dropZones ?? []) {
    const height = getTileHeightAt(world, zone.x, zone.z);
    const pos = gridToWorldPosition(world, zone.x, zone.z, height);
    const matchingCollectible = world.collectibles.find((c) => c.color === zone.acceptedColor);
    const depositedVisual: CollectibleVisual = matchingCollectible?.visual ?? 'yarn';
    const builtZone = createDropZoneVisual(zone, depositedVisual, pos.x, pos.y, pos.z, cache);
    dropZones.set(zone.id, builtZone);
    root.add(builtZone.group);
  }

  // Botões de pressão (Bloco C.7+)
  for (const plate of world.pressurePlates ?? []) {
    const height = getTileHeightAt(world, plate.x, plate.z);
    const pos = gridToWorldPosition(world, plate.x, plate.z, height);
    const builtPlate = createPressurePlateVisual(plate, pos.x, pos.y, pos.z, cache);
    pressurePlates.set(plate.id, builtPlate);
    root.add(builtPlate.group);
  }

  // Portões / pontes retráteis com eixo auto-detectado (V-05a)
  for (const gate of world.gates ?? []) {
    const tile = world.legend[world.map[gate.z]?.[gate.x] ?? ''];
    const height =
      tile?.type === 'water' || tile?.type === 'void'
        ? 0
        : getTileHeightAt(world, gate.x, gate.z);
    const pos = gridToWorldPosition(world, gate.x, gate.z, height);
    const builtGate = createGateVisual(world, gate, pos.x, pos.y, pos.z, world.tileSize, cache);
    gates.set(gate.id, builtGate);
    root.add(builtGate.group);
  }

  // Cabos luminosos ligando visualmente cada botão ao seu portão/ponte (V-05b)
  for (const builtPlate of pressurePlates.values()) {
    const targetGate = gates.get(builtPlate.gateId);
    if (targetGate) {
      root.add(createPlateGateConduit(world, builtPlate, targetGate));
    }
  }

  // Caixas de papelão empurráveis/puxáveis (Bloco C.5+)
  for (const box of world.movableBoxes ?? []) {
    const height = getTileHeightAt(world, box.x, box.z);
    const pos = gridToWorldPosition(world, box.x, box.z, height);
    const boxGroup = createMovableBoxVisual(box, pos.x, pos.y, pos.z, cache);
    boxes.set(box.id, boxGroup);
    root.add(boxGroup);
  }

  // Cães de guarda por turno (o snapshot inicial autoritativo da simulação atualiza visão e próximo turno)
  for (const dog of world.guardDogs ?? []) {
    const dogRig = new GuardDogRig(dog.id, world.tileSize);
    const step = dog.path[0] ?? { x: 0, z: 0, yawDeg: 0 };
    const dogHeight = getTileHeightAt(world, step.x, step.z);
    dogRig.setGridPose(step.x, step.z, step.yawDeg, dogHeight * world.elevationStep, world.tileSize);
    guardDogs.set(dog.id, dogRig);
    root.add(dogRig.root);
    root.add(dogRig.visionGroup);
  }

  // Objetivo (caminha aconchegante com orelhinhas de gato e estrela dourada — V-03)
  const goalHeight = getTileHeightAt(world, world.goal.x, world.goal.z);
  const goalPos = gridToWorldPosition(world, world.goal.x, world.goal.z, goalHeight);
  const goalBed = createGoalCatBed(goalPos.x, goalPos.y, goalPos.z);
  root.add(goalBed.group);

  return {
    root,
    center,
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
