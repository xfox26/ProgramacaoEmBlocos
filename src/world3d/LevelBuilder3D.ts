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
import {
  ITEM_COLOR_PALETTES,
  createCollectibleVisualGroup,
  createFivePointStarGeometry,
} from './itemMeshes';
import {
  createCausticsTexture,
  createCrateTexture,
  createSandTexture,
  createStoneTexture,
  createWoodTexture,
} from './proceduralTextures';
import { type ThemeTerrainPalette, getSceneThemePreset } from './themePresets';
import {
  type ShoreEdges,
  createSeabedCausticsMaterial,
  createStylizedWaterMaterial,
  createWaterTileGeometry,
} from './waterShader';
import {
  type WindClockUniform,
  createWindClockUniform,
  createWindInstancedMaterial,
} from './windShader';

export type TileSurface =
  | 'grass'
  | 'tall_grass'
  | 'stone'
  | 'wood'
  | 'water'
  | 'puddle'
  | 'log'
  | 'void';

export type ProceduralTextureKind = 'wood' | 'stone' | 'sand' | 'crate' | 'caustics';

export interface PuddleRippleEffect {
  ring: THREE.Mesh;
  droplet: THREE.Mesh;
  phaseOffset: number;
}

export interface GrassTuftEffect {
  group: THREE.Group;
  phaseOffset: number;
}

export interface WindCanopyTarget {
  object: THREE.Object3D;
  phase: number;
  strength: number;
}

export interface WindFlagTarget {
  mesh: THREE.Mesh;
  phase: number;
}

export type ShaderTimeUniform = WindClockUniform;

export interface FoliageInstanceSpec {
  x: number;
  y: number;
  z: number;
  yaw: number;
  tiltX: number;
  tiltZ: number;
  scaleX: number;
  scaleY: number;
  scaleZ: number;
  colorHex: string;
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
  occludables: THREE.Object3D[];
  windCanopies: WindCanopyTarget[];
  windFlags: WindFlagTarget[];
  shaderTimeUniforms: ShaderTimeUniform[];
  conduitMaterials: THREE.MeshStandardMaterial[];
  goalBeacon: THREE.Object3D;
}

function createContactShadowTexture(): THREE.Texture {
  if (typeof document !== 'undefined') {
    try {
      const size = 64;
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        const half = size / 2;
        const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
        grad.addColorStop(0, 'rgba(18, 28, 42, 0.46)');
        grad.addColorStop(0.52, 'rgba(18, 28, 42, 0.22)');
        grad.addColorStop(0.84, 'rgba(18, 28, 42, 0.06)');
        grad.addColorStop(1, 'rgba(18, 28, 42, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, size, size);
        const texture = new THREE.CanvasTexture(canvas);
        texture.needsUpdate = true;
        return texture;
      }
    } catch {
      // Fallback procedural abaixo para Node/Vitest sem Canvas2D
    }
  }

  // Fallback procedural leve sem DOM (usado em testes Node/Vitest)
  const size = 16;
  const data = new Uint8Array(size * size * 4);
  const center = (size - 1) / 2;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dist = Math.min(1, Math.hypot(x - center, y - center) / center);
      const alpha = Math.round((1 - dist) * (1 - dist) * 118);
      const idx = (y * size + x) * 4;
      data[idx] = 18;
      data[idx + 1] = 28;
      data[idx + 2] = 42;
      data[idx + 3] = alpha;
    }
  }
  const fallback = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  fallback.needsUpdate = true;
  return fallback;
}

/**
 * Cache de geometrias, materiais e texturas procedurais compartilhados por nível (V-08 / ADR-017),
 * incluindo a textura radial e plano compartilhado de Contact Shadow (Blob AO).
 * O `disposeObjectTree` em Scene3DController usa `Set`, descartando cada recurso exatamente uma vez.
 */
export class LevelAssetCache {
  private readonly geometries = new Map<string, THREE.BufferGeometry>();
  private readonly materials = new Map<string, THREE.Material>();
  private readonly textures = new Map<ProceduralTextureKind, THREE.Texture>();
  private contactShadowTexture: THREE.Texture | null = null;

  public getGeometry<T extends THREE.BufferGeometry>(key: string, factory: () => T): T {
    const existing = this.geometries.get(key);
    if (existing) {
      return existing as T;
    }
    const created = factory();
    this.geometries.set(key, created);
    return created;
  }

  public getProceduralTexture(kind: ProceduralTextureKind): THREE.Texture {
    const existing = this.textures.get(kind);
    if (existing) {
      return existing;
    }
    let created: THREE.Texture;
    switch (kind) {
      case 'wood':
        created = createWoodTexture();
        break;
      case 'stone':
        created = createStoneTexture();
        break;
      case 'sand':
        created = createSandTexture();
        break;
      case 'crate':
        created = createCrateTexture();
        break;
      case 'caustics':
        created = createCausticsTexture();
        break;
    }
    this.textures.set(kind, created);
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
      emissive?: string;
      emissiveIntensity?: number;
      map?: THREE.Texture;
      mapKey?: string;
      vertexColors?: boolean;
    },
  ): THREE.MeshStandardMaterial {
    const key = [
      color,
      roughness.toFixed(2),
      (options?.metalness ?? 0).toFixed(2),
      options?.flatShading ? '1' : '0',
      options?.transparent ? '1' : '0',
      (options?.opacity ?? 1).toFixed(2),
      options?.emissive ?? '',
      (options?.emissiveIntensity ?? 0).toFixed(2),
      options?.mapKey ?? (options?.map ? 'custom-map' : ''),
      options?.vertexColors ? '1' : '0',
    ].join('|');

    const existing = this.materials.get(key);
    if (existing) {
      return existing as THREE.MeshStandardMaterial;
    }

    const params: THREE.MeshStandardMaterialParameters = {
      color,
      roughness,
      metalness: options?.metalness ?? 0,
      flatShading: options?.flatShading ?? false,
      transparent: options?.transparent ?? false,
      opacity: options?.opacity ?? 1,
      vertexColors: options?.vertexColors ?? false,
    };
    if (options?.emissive !== undefined) {
      params.emissive = options.emissive;
      params.emissiveIntensity = options.emissiveIntensity ?? 0;
    }
    if (options?.map) {
      params.map = options.map;
    }

    const mat = new THREE.MeshStandardMaterial(params);
    this.materials.set(key, mat);
    return mat;
  }

  public getContactShadowMaterial(): THREE.MeshBasicMaterial {
    const key = '__contact-shadow-blob__';
    const existing = this.materials.get(key);
    if (existing) {
      return existing as THREE.MeshBasicMaterial;
    }
    if (!this.contactShadowTexture) {
      this.contactShadowTexture = createContactShadowTexture();
    }
    const mat = new THREE.MeshBasicMaterial({
      map: this.contactShadowTexture,
      transparent: true,
      opacity: 1,
      depthWrite: false,
    });
    this.materials.set(key, mat);
    return mat;
  }

  public createContactShadow(diameter: number, y = 0.015): THREE.Mesh {
    const geo = this.getGeometry('contact-shadow-plane', () => new THREE.PlaneGeometry(1, 1));
    const mesh = new THREE.Mesh(geo, this.getContactShadowMaterial());
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = y;
    mesh.scale.set(diameter, diameter, 1);
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.renderOrder = 1;
    mesh.userData.isContactShadow = true;
    return mesh;
  }
}

/**
 * Marca um obstáculo alto e suas malhas sólidas internas (excluindo contact shadows)
 * como `occludable = true` para o Auto-Occlusion X-Ray Fade no Scene3DController.
 */
export function markObjectOccludable(root: THREE.Object3D): void {
  root.userData.occludable = true;
  root.traverse((child) => {
    if (child instanceof THREE.Mesh && !child.userData.isContactShadow) {
      child.userData.occludable = true;
      child.userData.occludableRoot = root;
    }
  });
}

/**
 * Identifica o tipo de superfície pisável em uma coordenada da grade
 * (útil para foley de patinhas e cor de poeira por terreno).
 */
export function getTileSurfaceAt(
  world: GridWorldDefinition,
  gx: number,
  gz: number,
): TileSurface {
  const symbol = world.map[gz]?.[gx];
  if (!symbol) return 'void';
  const tile = world.legend[symbol];
  if (!tile || tile.type === 'void') return 'void';
  if (tile.type === 'water') return 'water';
  if (tile.type === 'tall_grass') return 'tall_grass';
  if (tile.type === 'low_obstacle') {
    return tile.visual === 'log' ? 'log' : 'puddle';
  }
  if (tile.visual === 'stone') return 'stone';
  if (tile.visual === 'wood') return 'wood';
  return 'grass';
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

function isShoreNeighbor(world: GridWorldDefinition, gx: number, gz: number): boolean {
  const symbol = world.map[gz]?.[gx];
  if (!symbol) return false;
  const tile = world.legend[symbol];
  if (!tile) return false;
  return tile.type !== 'water' && tile.type !== 'void';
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
  theme: LevelTheme,
  palette: ThemeTerrainPalette,
  cache: LevelAssetCache,
): THREE.Group {
  const group = new THREE.Group();
  const height = tile.height ?? 0;
  const topY = height * elevationStep;
  const bodyHeight = 0.48 + topY;

  const isEven = (x + z) % 2 === 0;
  let topColor = isEven ? palette.grassLight : palette.grassDark;
  let capTextureKind: ProceduralTextureKind | null = null;

  if (tile.type === 'tall_grass') {
    topColor = isEven ? palette.tallGrassLight : palette.tallGrassDark;
  } else if (tile.visual === 'stone') {
    topColor = isEven ? '#cbd5e1' : '#b6c2d1';
    capTextureKind = 'stone';
  } else if (tile.visual === 'wood') {
    topColor = isEven ? '#d9a066' : '#c78c52';
    capTextureKind = 'wood';
  } else if (theme === 'beach') {
    capTextureKind = 'sand';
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

  // Tampo com chanfro sutil sobre base contínua + textura procedural por material/bioma
  const capGeo = cache.getGeometry(
    `ground-cap-${tileSize}`,
    () => new THREE.BoxGeometry(tileSize * 0.968, 0.095, tileSize * 0.968),
  );
  const capMat = capTextureKind
    ? cache.getStandardMaterial(topColor, capTextureKind === 'stone' ? 0.8 : 0.78, {
        map: cache.getProceduralTexture(capTextureKind),
        mapKey: capTextureKind,
      })
    : cache.getStandardMaterial(topColor, 0.75);
  const capMesh = new THREE.Mesh(capGeo, capMat);
  capMesh.position.set(x * tileSize, topY - 0.028, z * tileSize);
  capMesh.receiveShadow = true;
  group.add(capMesh);

  return group;
}

function createWaterTile(
  world: GridWorldDefinition,
  x: number,
  z: number,
  waterMaterial: THREE.ShaderMaterial,
  cache: LevelAssetCache,
): THREE.Mesh {
  const shoreEdges: ShoreEdges = {
    n: isShoreNeighbor(world, x, z - 1),
    s: isShoreNeighbor(world, x, z + 1),
    e: isShoreNeighbor(world, x + 1, z),
    w: isShoreNeighbor(world, x - 1, z),
  };
  const maskKey =
    (shoreEdges.n ? 1 : 0) |
    (shoreEdges.s ? 2 : 0) |
    (shoreEdges.e ? 4 : 0) |
    (shoreEdges.w ? 8 : 0);

  const geo = cache.getGeometry(`water-tile-${world.tileSize}-${maskKey}`, () =>
    createWaterTileGeometry(world.tileSize, shoreEdges),
  );
  const mesh = new THREE.Mesh(geo, waterMaterial);
  const baseY = -0.085;
  mesh.position.set(x * world.tileSize, baseY, z * world.tileSize);
  mesh.userData.baseY = baseY;
  mesh.userData.phaseOffset = x * 0.85 + z * 0.65;
  mesh.userData.isShaderWater = true;
  mesh.userData.shoreEdges = shoreEdges;
  mesh.receiveShadow = false;
  mesh.castShadow = false;
  return mesh;
}

/**
 * Geometria leve de florzinha silvestre low-poly (haste fixa em y=0 + corola de 5 pétalas no topo)
 * para ser renderizada em massa em um único `InstancedMesh` com shader de vento.
 */
function createWildflowerGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];

  const pushTri = (
    ax: number,
    ay: number,
    az: number,
    bx: number,
    by: number,
    bz: number,
    cx: number,
    cy: number,
    cz: number,
  ) => {
    positions.push(ax, ay, az, bx, by, bz, cx, cy, cz);
  };

  // Haste fina de 3 faces (raiz exatamente em y = 0 para ficar fixa no shader de vento)
  const stemH = 0.135;
  const rBot = 0.014;
  const rTop = 0.009;
  for (let i = 0; i < 3; i++) {
    const a0 = (i / 3) * Math.PI * 2;
    const a1 = ((i + 1) / 3) * Math.PI * 2;
    const bx0 = Math.cos(a0) * rBot;
    const bz0 = Math.sin(a0) * rBot;
    const bx1 = Math.cos(a1) * rBot;
    const bz1 = Math.sin(a1) * rBot;
    const tx0 = Math.cos(a0) * rTop;
    const tz0 = Math.sin(a0) * rTop;
    const tx1 = Math.cos(a1) * rTop;
    const tz1 = Math.sin(a1) * rTop;
    pushTri(bx0, 0, bz0, bx1, 0, bz1, tx1, stemH, tz1);
    pushTri(bx0, 0, bz0, tx1, stemH, tz1, tx0, stemH, tz0);
  }

  // Corola com 5 pétalas abertas suavemente inclinadas para cima
  const petalCount = 5;
  const petalLen = 0.068;
  const petalHalfAngle = 0.36;
  const centerY = stemH + 0.012;
  const tipY = stemH + 0.026;

  for (let i = 0; i < petalCount; i++) {
    const angle = (i / petalCount) * Math.PI * 2;
    const tipX = Math.cos(angle) * petalLen;
    const tipZ = Math.sin(angle) * petalLen;
    const leftX = Math.cos(angle - petalHalfAngle) * (petalLen * 0.56);
    const leftZ = Math.sin(angle - petalHalfAngle) * (petalLen * 0.56);
    const rightX = Math.cos(angle + petalHalfAngle) * (petalLen * 0.56);
    const rightZ = Math.sin(angle + petalHalfAngle) * (petalLen * 0.56);

    pushTri(0, centerY, 0, leftX, stemH + 0.018, leftZ, tipX, tipY, tipZ);
    pushTri(0, centerY, 0, tipX, tipY, tipZ, rightX, stemH + 0.018, rightZ);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Monta até 3 `InstancedMesh` (grama comum, grama alta e florzinhas silvestres)
 * com shader de vento contínuo em coordenadas de mundo, reduzindo centenas de draw calls para no máximo 3.
 */
export function buildInstancedFoliageMeshes(
  commonGrass: readonly FoliageInstanceSpec[],
  tallGrass: readonly FoliageInstanceSpec[],
  flowers: readonly FoliageInstanceSpec[],
  windTimeUniform: WindClockUniform,
  cache: LevelAssetCache,
): THREE.InstancedMesh[] {
  const meshes: THREE.InstancedMesh[] = [];
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();

  const populate = (
    name: string,
    kind: 'grass' | 'tall_grass' | 'flowers',
    specs: readonly FoliageInstanceSpec[],
    geo: THREE.BufferGeometry,
    swayStrength: number,
    roughness: number,
  ) => {
    if (specs.length === 0) return;
    const mat = createWindInstancedMaterial('#ffffff', swayStrength, {
      timeUniform: windTimeUniform,
      roughness,
      flatShading: true,
    });
    const instanced = new THREE.InstancedMesh(geo, mat, specs.length);
    instanced.name = name;
    instanced.castShadow = false;
    instanced.receiveShadow = false;
    instanced.userData.instancedKind = kind;
    instanced.userData.isWindFoliage = true;

    for (let i = 0; i < specs.length; i++) {
      const s = specs[i]!;
      dummy.position.set(s.x, s.y, s.z);
      dummy.rotation.set(s.tiltX, s.yaw, s.tiltZ);
      dummy.scale.set(s.scaleX, s.scaleY, s.scaleZ);
      dummy.updateMatrix();
      instanced.setMatrixAt(i, dummy.matrix);
      color.set(s.colorHex);
      instanced.setColorAt(i, color);
    }

    instanced.instanceMatrix.needsUpdate = true;
    if (instanced.instanceColor) {
      instanced.instanceColor.needsUpdate = true;
    }
    meshes.push(instanced);
  };

  if (commonGrass.length > 0) {
    const bladeGeo = cache.getGeometry('instanced-small-grass-blade', () => {
      const g = new THREE.ConeGeometry(0.032, 0.16, 4);
      g.translate(0, 0.08, 0);
      return g;
    });
    populate('instanced-common-grass', 'grass', commonGrass, bladeGeo, 0.28, 0.72);
  }

  if (tallGrass.length > 0) {
    const tallGeo = cache.getGeometry('instanced-tall-grass-blade', () => {
      const g = new THREE.ConeGeometry(0.052, 0.48, 4);
      g.translate(0, 0.24, 0);
      return g;
    });
    populate('instanced-tall-grass', 'tall_grass', tallGrass, tallGeo, 0.22, 0.68);
  }

  if (flowers.length > 0) {
    const flowerGeo = cache.getGeometry('instanced-wildflower-geo', () => createWildflowerGeometry());
    populate('instanced-wildflowers', 'flowers', flowers, flowerGeo, 0.25, 0.58);
  }

  return meshes;
}

function getFlowerPaletteForTheme(theme: LevelTheme): readonly string[] {
  switch (theme) {
    case 'park':
      return ['#ffd166', '#ff99c8', '#fff5d6', '#ffb703'];
    case 'night':
      return ['#72efdd', '#c8b6ff', '#ffe699', '#a5f3fc'];
    case 'beach':
      return [];
    case 'meadow':
    default:
      return ['#fff9db', '#ffd43b', '#ff8fab', '#c5a3ff', '#9be7ff'];
  }
}

function collectCommonGrassForTile(
  wx: number,
  wy: number,
  wz: number,
  gx: number,
  gz: number,
  theme: LevelTheme,
  palette: ThemeTerrainPalette,
  outGrass: FoliageInstanceSpec[],
  outFlowers: FoliageInstanceSpec[],
): void {
  const hTile = deterministicTileHash(gx, gz, 11);

  // Na praia, a areia predomina: apenas pequenos tufinhos de vegetação de duna em poucos tiles
  if (theme === 'beach') {
    if (hTile > 0.28) return;
    const ox = (deterministicTileHash(gx, gz, 12) - 0.5) * 0.55;
    const oz = (deterministicTileHash(gx, gz, 13) - 0.5) * 0.55;
    for (let b = 0; b < 3; b++) {
      outGrass.push({
        x: wx + ox + (b - 1) * 0.032,
        y: wy + 0.008,
        z: wz + oz + (b % 2) * 0.02,
        yaw: deterministicTileHash(gx, gz, 14 + b) * Math.PI * 2,
        tiltX: (b % 2 === 0 ? 1 : -1) * 0.14,
        tiltZ: (b - 1) * 0.2,
        scaleX: 0.9,
        scaleY: 0.85 + (b % 2) * 0.25,
        scaleZ: 0.9,
        colorHex: palette.tallGrassLight,
      });
    }
    return;
  }

  const grassBright = brightenHex(palette.grassLight, 0.06);
  const offsets: Array<[number, number]> = [
    [-0.31, -0.29],
    [0.29, 0.31],
  ];

  offsets.forEach(([ox, oz], idx) => {
    for (let b = 0; b < 3; b++) {
      const h = deterministicTileHash(gx, gz, 20 + idx * 4 + b);
      outGrass.push({
        x: wx + ox + (b - 1) * 0.032,
        y: wy + 0.008,
        z: wz + oz + (b % 2) * 0.022,
        yaw: h * Math.PI * 2,
        tiltX: (idx % 2 === 0 ? 1 : -1) * 0.08,
        tiltZ: (b - 1) * 0.18,
        scaleX: 0.9 + h * 0.2,
        scaleY: 0.85 + (b % 2) * 0.3,
        scaleZ: 0.9 + h * 0.2,
        colorHex: (b + idx) % 2 === 0 ? palette.grassLight : grassBright,
      });
    }
  });

  // Florzinhas silvestres em ~42% dos tiles de grama (meadow, park e night)
  const flowerColors = getFlowerPaletteForTheme(theme);
  if (flowerColors.length > 0 && hTile < 0.42) {
    const flowerCount = hTile < 0.18 ? 2 : 1;
    for (let f = 0; f < flowerCount; f++) {
      const hf1 = deterministicTileHash(gx, gz, 41 + f * 3);
      const hf2 = deterministicTileHash(gx, gz, 42 + f * 3);
      const hf3 = deterministicTileHash(gx, gz, 43 + f * 3);
      const fx = (hf1 - 0.5) * 0.62;
      const fz = (hf2 - 0.5) * 0.62;
      const fColor = flowerColors[Math.floor(hf3 * flowerColors.length)] ?? flowerColors[0]!;
      outFlowers.push({
        x: wx + fx,
        y: wy + 0.008,
        z: wz + fz,
        yaw: hf1 * Math.PI * 2,
        tiltX: (hf2 - 0.5) * 0.16,
        tiltZ: (hf3 - 0.5) * 0.16,
        scaleX: 0.88 + hf3 * 0.28,
        scaleY: 0.88 + hf1 * 0.3,
        scaleZ: 0.88 + hf3 * 0.28,
        colorHex: fColor,
      });
    }
  }
}

function collectTallGrassForTile(
  wx: number,
  wy: number,
  wz: number,
  gx: number,
  gz: number,
  palette: ThemeTerrainPalette,
  outTallGrass: FoliageInstanceSpec[],
): void {
  const clusterOffsets: Array<[number, number]> = [
    [-0.24, -0.22],
    [0.24, -0.22],
    [-0.22, 0.24],
    [0.24, 0.22],
    [0.0, 0.0],
  ];

  clusterOffsets.forEach(([ox, oz], idx) => {
    for (let b = 0; b < 3; b++) {
      const h = deterministicTileHash(gx, gz, 60 + idx * 3 + b);
      outTallGrass.push({
        x: wx + ox + (b - 1) * 0.055,
        y: wy,
        z: wz + oz + ((b + idx) % 2) * 0.04 - 0.02,
        yaw: h * Math.PI * 2,
        tiltX: (idx % 2 === 0 ? 1 : -1) * 0.08,
        tiltZ: (b - 1) * 0.16,
        scaleX: 0.92 + h * 0.18,
        scaleY: idx === 4 ? 0.78 + (b % 2) * 0.12 : 0.95 + (b % 3) * 0.15,
        scaleZ: 0.92 + h * 0.18,
        colorHex: (b + idx) % 2 === 0 ? palette.tallGrassDark : palette.tallGrassLight,
      });
    }
  });
}

/**
 * Adiciona anéis expansivos e gotículas leves de animação a uma poça (compartilhado entre Grid e Free360).
 */
export function createPuddleRippleMeshes(
  group: THREE.Group,
  wx: number,
  wz: number,
  cache: LevelAssetCache,
  radiusScale = 1,
  surfaceY = 0.056,
): PuddleRippleEffect[] {
  const ripples: PuddleRippleEffect[] = [];
  const safeScale = Math.max(0.5, radiusScale);
  const ringKey = `puddle-ring-${safeScale.toFixed(2)}`;
  const ringGeo = cache.getGeometry(
    ringKey,
    () => new THREE.RingGeometry(0.24 * safeScale, 0.31 * safeScale, 20),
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
      depthWrite: false,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = surfaceY;
    group.add(ring);

    const droplet = new THREE.Mesh(dropletGeo, dropletMat);
    droplet.position.set(
      (i === 0 ? -0.06 : 0.08) * safeScale,
      0.35,
      (i === 0 ? 0.05 : -0.06) * safeScale,
    );
    ring.position.x = droplet.position.x;
    ring.position.z = droplet.position.z;
    group.add(droplet);

    ripples.push({
      ring,
      droplet,
      phaseOffset: wx * 0.5 + wz * 0.3 + i * 0.5,
    });
  }

  return ripples;
}

/**
 * Monta uma poça orgânica estilizada composta por 3 lóbulos elípticos mesclados,
 * aro sutil de terra úmida, brilho especular suave e ripples expansivos (compartilhado entre Grid e Free360).
 */
export function createOrganicPuddleVisual(
  group: THREE.Group,
  wx: number,
  wz: number,
  radiusScale: number,
  palette: ThemeTerrainPalette,
  cache: LevelAssetCache,
): PuddleRippleEffect[] {
  const safeScale = Math.max(0.55, radiusScale);
  const yaw = deterministicTileHash(wx, wz, 71) * Math.PI * 2;
  group.userData.isOrganicPuddle = true;

  const puddleRoot = new THREE.Group();
  puddleRoot.rotation.y = yaw;
  puddleRoot.userData.puddlePart = 'organic-body';

  const unitDiscGeo = cache.getGeometry(
    'puddle-unit-lobe',
    () => new THREE.CylinderGeometry(0.95, 1.0, 0.036, 16),
  );
  const dampSoilColor = brightenHex(palette.soil, -0.14);
  const wetRimMat = cache.getStandardMaterial(dampSoilColor, 0.58, {
    metalness: 0.05,
  });
  const waterMat = cache.getStandardMaterial('#48bfe3', 0.08, {
    metalness: 0.24,
  });
  const sheenGeo = cache.getGeometry('puddle-sheen-disc', () => new THREE.CircleGeometry(1, 14));
  const sheenMat = cache.getStandardMaterial('#e8faff', 0.05, {
    transparent: true,
    opacity: 0.44,
    emissive: '#ccefff',
    emissiveIntensity: 0.25,
  });

  // 3 elipses orgânicas sobrepostas formando silhueta natural de poça
  const lobes: Array<{ ox: number; oz: number; sx: number; sz: number; rot: number }> = [
    { ox: 0.0, oz: 0.0, sx: 0.34, sz: 0.27, rot: 0.12 },
    { ox: 0.14, oz: -0.09, sx: 0.23, sz: 0.19, rot: -0.45 },
    { ox: -0.15, oz: 0.1, sx: 0.22, sz: 0.17, rot: 0.55 },
  ];

  for (const lobe of lobes) {
    // Aro sutil de terra úmida sob cada lóbulo
    const rim = new THREE.Mesh(unitDiscGeo, wetRimMat);
    rim.position.set(lobe.ox * safeScale, 0.015, lobe.oz * safeScale);
    rim.rotation.y = lobe.rot;
    rim.scale.set(lobe.sx * safeScale * 1.16, 0.72, lobe.sz * safeScale * 1.16);
    rim.receiveShadow = true;
    rim.userData.puddlePart = 'wet-rim';
    puddleRoot.add(rim);

    // Lóbulo d'água refletivo
    const water = new THREE.Mesh(unitDiscGeo, waterMat);
    water.position.set(lobe.ox * safeScale, 0.03, lobe.oz * safeScale);
    water.rotation.y = lobe.rot;
    water.scale.set(lobe.sx * safeScale, 1, lobe.sz * safeScale);
    water.receiveShadow = true;
    water.userData.puddlePart = 'water-lobe';
    puddleRoot.add(water);
  }

  // Brilho especular estilizado na lâmina d'água
  const sheen = new THREE.Mesh(sheenGeo, sheenMat);
  sheen.rotation.x = -Math.PI / 2;
  sheen.position.set(-0.07 * safeScale, 0.052, -0.05 * safeScale);
  sheen.scale.set(0.14 * safeScale, 0.065 * safeScale, 1);
  sheen.userData.puddlePart = 'specular';
  puddleRoot.add(sheen);

  group.add(puddleRoot);
  return createPuddleRippleMeshes(group, wx, wz, cache, safeScale, 0.058);
}

/**
 * Conchinhas e pedrinhas claras para decorar o bioma `beach`.
 */
export function createSeashellCluster(
  seedX: number,
  seedZ: number,
  cache: LevelAssetCache,
): THREE.Group {
  const group = new THREE.Group();
  group.userData.biomeDecor = 'seashell';

  const h1 = deterministicTileHash(seedX, seedZ, 81);
  const h2 = deterministicTileHash(seedX, seedZ, 82);
  const shellColor = h1 > 0.5 ? '#ffe5ec' : '#fff3d6';
  const shellMat = cache.getStandardMaterial(shellColor, 0.45, { flatShading: true });
  const pebbleMat = cache.getStandardMaterial('#e5dfd3', 0.82, { flatShading: true });

  const shellGeo = cache.getGeometry('beach-seashell', () => new THREE.ConeGeometry(0.055, 0.09, 6));
  const shell = new THREE.Mesh(shellGeo, shellMat);
  shell.position.set(0, 0.03, 0);
  shell.rotation.set(Math.PI / 2.2, h1 * Math.PI * 2, 0.3);
  shell.castShadow = false;
  group.add(shell);

  const pebbleGeo = cache.getGeometry('beach-pebble', () => new THREE.DodecahedronGeometry(0.042, 0));
  const pebble = new THREE.Mesh(pebbleGeo, pebbleMat);
  pebble.position.set(0.08, 0.022, (h2 - 0.5) * 0.08);
  pebble.scale.set(1.2, 0.55, 0.95);
  pebble.castShadow = false;
  group.add(pebble);

  return group;
}

/**
 * Cogumelos suavemente emissivos para o bioma `night` (zero custo de luz extra, brilho mágico acolhedor).
 */
export function createGlowMushroomCluster(
  seedX: number,
  seedZ: number,
  cache: LevelAssetCache,
): THREE.Group {
  const group = new THREE.Group();
  group.userData.biomeDecor = 'glow-mushroom';

  const h1 = deterministicTileHash(seedX, seedZ, 91);
  const capColor = h1 > 0.48 ? '#64dfdf' : '#c8b6ff';
  const emissiveColor = h1 > 0.48 ? '#38bdf8' : '#9d4edd';

  const stemGeo = cache.getGeometry('night-mushroom-stem', () => new THREE.CylinderGeometry(0.018, 0.025, 0.085, 6));
  const capGeo = cache.getGeometry('night-mushroom-cap', () => {
    const g = new THREE.SphereGeometry(0.058, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.58);
    return g;
  });
  const stemMat = cache.getStandardMaterial('#dbe7f0', 0.78);
  const capMat = cache.getStandardMaterial(capColor, 0.35, {
    emissive: emissiveColor,
    emissiveIntensity: 0.78,
    flatShading: true,
  });

  const offsets: Array<{ x: number; z: number; s: number }> = [
    { x: 0, z: 0, s: 1.0 },
    { x: 0.085, z: 0.045, s: 0.72 },
  ];

  for (const o of offsets) {
    const stem = new THREE.Mesh(stemGeo, stemMat);
    stem.position.set(o.x, 0.042 * o.s, o.z);
    stem.scale.setScalar(o.s);
    stem.castShadow = false;
    group.add(stem);

    const cap = new THREE.Mesh(capGeo, capMat);
    cap.position.set(o.x, 0.075 * o.s, o.z);
    cap.scale.setScalar(o.s);
    cap.castShadow = false;
    group.add(cap);
  }

  return group;
}

/**
 * Lanterninha quente acolhedora para bordas de mapa e ao lado da caminha no bioma `night`.
 */
export function createWarmLanternVisual(
  wx: number,
  wy: number,
  wz: number,
  cache: LevelAssetCache,
): THREE.Group {
  const group = new THREE.Group();
  group.position.set(wx, wy, wz);
  group.userData.biomeDecor = 'warm-lantern';

  const woodMat = cache.getStandardMaterial('#6b4c3b', 0.86, {
    map: cache.getProceduralTexture('wood'),
    mapKey: 'wood',
  });
  const glassMat = cache.getStandardMaterial('#ffe8a3', 0.2, {
    emissive: '#ff9f1c',
    emissiveIntensity: 0.95,
  });
  const haloMat = cache.getStandardMaterial('#ffb703', 0.6, {
    transparent: true,
    opacity: 0.24,
    emissive: '#ff9f1c',
    emissiveIntensity: 0.65,
  });

  const post = new THREE.Mesh(
    cache.getGeometry('lantern-post', () => new THREE.CylinderGeometry(0.028, 0.036, 0.34, 6)),
    woodMat,
  );
  post.position.y = 0.17;
  post.castShadow = true;
  group.add(post);

  const glass = new THREE.Mesh(
    cache.getGeometry('lantern-glass', () => new THREE.CylinderGeometry(0.068, 0.056, 0.13, 6)),
    glassMat,
  );
  glass.position.y = 0.39;
  glass.castShadow = false;
  group.add(glass);

  const cap = new THREE.Mesh(
    cache.getGeometry('lantern-cap', () => new THREE.ConeGeometry(0.095, 0.07, 6)),
    woodMat,
  );
  cap.position.y = 0.485;
  cap.castShadow = true;
  group.add(cap);

  const glowPool = new THREE.Mesh(
    cache.getGeometry('lantern-glow-pool', () => new THREE.CircleGeometry(0.28, 16)),
    haloMat,
  );
  glowPool.rotation.x = -Math.PI / 2;
  glowPool.position.y = 0.018;
  glowPool.userData.isContactShadow = true;
  group.add(glowPool);

  return group;
}

/**
 * Constrói a árvore estilizada própria de cada bioma (compartilhada entre Grid e Free360):
 * - `beach`: coqueiro/palmeira inclinada com tronco segmentado curvado + 5 folhas em leque no topo
 * - `park`: árvore de copa redonda/florida (ipê amarelo/rosa ou copa cheia colorida low-poly)
 * - `meadow`: pinheiro clássico estilizado
 * - `night`: pinheiro azul-petróleo + cogumelos suavemente emissivos na base
 */
export function createBiomeTreeVisual(
  theme: LevelTheme,
  seedX: number,
  seedZ: number,
  radiusScale: number,
  palette: ThemeTerrainPalette,
  cache: LevelAssetCache,
): {
  group: THREE.Group;
  canopy: THREE.Object3D;
  swayStrength: number;
  phase: number;
} {
  const group = new THREE.Group();
  const h1 = deterministicTileHash(seedX, seedZ, 1);
  const h2 = deterministicTileHash(seedX, seedZ, 2);
  const h3 = deterministicTileHash(seedX, seedZ, 3);
  const yaw = h1 * Math.PI * 2;
  const scale = (0.9 + h2 * 0.2) * radiusScale;
  const phase = seedX * 0.7 + seedZ * 0.5 + h1 * Math.PI * 2;

  const woodTex = cache.getProceduralTexture('wood');
  const trunkMat = cache.getStandardMaterial(palette.treeTrunkColor, 0.88, {
    flatShading: true,
    map: woodTex,
    mapKey: 'wood',
  });

  const canopyGroup = new THREE.Group();

  if (theme === 'beach') {
    group.userData.biomeVariant = 'palm';

    // Tronco segmentado levemente curvado em 4 blocos
    const segGeo = cache.getGeometry('palm-trunk-seg', () => new THREE.CylinderGeometry(0.08, 0.105, 0.26, 7));
    const leanStepX = 0.055;
    let curX = 0;
    let curY = 0;
    for (let s = 0; s < 4; s++) {
      const seg = new THREE.Mesh(segGeo, trunkMat);
      const t = s / 3;
      const taper = 1 - t * 0.24;
      seg.position.set(curX + leanStepX * 0.5 * (s + 0.5), curY + 0.12, 0);
      seg.rotation.z = -(0.1 + s * 0.085);
      seg.scale.set(taper, 1, taper);
      seg.castShadow = true;
      group.add(seg);
      curX += leanStepX * (s * 0.35 + 0.55);
      curY += 0.22;
    }

    // Copa de coqueiro posicionada no topo curvado do tronco
    canopyGroup.position.set(curX + 0.03, curY + 0.04, 0);
    canopyGroup.userData.canopyKind = 'palm';

    // 3 coquinhos sob o leque de folhas
    const coconutGeo = cache.getGeometry('palm-coconut', () => new THREE.DodecahedronGeometry(0.068, 0));
    const coconutMat = cache.getStandardMaterial('#6f4518', 0.82, { flatShading: true });
    for (let c = 0; c < 3; c++) {
      const angle = (c / 3) * Math.PI * 2 + 0.4;
      const nut = new THREE.Mesh(coconutGeo, coconutMat);
      nut.position.set(Math.cos(angle) * 0.08, -0.04, Math.sin(angle) * 0.08);
      nut.castShadow = true;
      canopyGroup.add(nut);
    }

    // 5 folhas em leque arqueadas no topo
    const frondColor = palette.treeCanopyColors[Math.floor(h3 * palette.treeCanopyColors.length)] ?? palette.treeCanopyColors[0];
    const frondMat = cache.getStandardMaterial(frondColor, 0.72, { flatShading: true });
    const frondInnerGeo = cache.getGeometry('palm-frond-inner', () => {
      const g = new THREE.BoxGeometry(0.17, 0.04, 0.34);
      g.translate(0, 0, 0.17);
      return g;
    });
    const frondOuterGeo = cache.getGeometry('palm-frond-outer', () => {
      const g = new THREE.ConeGeometry(0.11, 0.36, 4);
      g.rotateX(Math.PI / 2);
      g.scale(1.0, 0.35, 1.0);
      g.translate(0, 0, 0.16);
      return g;
    });

    for (let f = 0; f < 5; f++) {
      const frondPivot = new THREE.Group();
      frondPivot.rotation.y = (f / 5) * Math.PI * 2 + h2 * 0.4;
      frondPivot.userData.isPalmFrond = true;

      const inner = new THREE.Mesh(frondInnerGeo, frondMat);
      inner.rotation.x = -0.32;
      inner.castShadow = true;
      frondPivot.add(inner);

      const outer = new THREE.Mesh(frondOuterGeo, frondMat);
      outer.position.set(0, 0.095, 0.31);
      outer.rotation.x = 0.48;
      outer.castShadow = true;
      frondPivot.add(outer);

      canopyGroup.add(frondPivot);
    }

    group.add(canopyGroup);
    group.add(cache.createContactShadow(0.92, 0.015));

    // Conchinha/pedrinha na areia junto à raiz em metade dos coqueiros
    if (h3 > 0.42) {
      const shell = createSeashellCluster(seedX, seedZ, cache);
      shell.position.set(-0.24, 0.005, 0.22);
      group.add(shell);
    }

    group.rotation.y = yaw;
    group.scale.set(scale, scale * (0.94 + h1 * 0.16), scale);
    markObjectOccludable(group);
    return { group, canopy: canopyGroup, swayStrength: 0.042, phase };
  }

  if (theme === 'park') {
    group.userData.biomeVariant = 'flowering-tree';

    const trunkGeo = cache.getGeometry('park-tree-trunk', () => new THREE.CylinderGeometry(0.095, 0.145, 0.48, 7));
    const trunk = new THREE.Mesh(trunkGeo, trunkMat);
    trunk.position.y = 0.24;
    trunk.castShadow = true;
    group.add(trunk);

    // Paleta variada de parque: ipê amarelo, ipê rosa e copas verdes calorosas
    const parkCanopyPalette = ['#f4b942', '#f284b6', palette.treeCanopyColors[0], palette.treeCanopyColors[1]];
    const chosenColor = parkCanopyPalette[Math.floor(h3 * parkCanopyPalette.length)] ?? '#f4b942';
    const canopyMat = cache.getStandardMaterial(chosenColor, 0.74, { flatShading: true });
    const highlightMat = cache.getStandardMaterial(brightenHex(chosenColor, 0.09), 0.7, {
      flatShading: true,
    });

    canopyGroup.position.y = 0.46;
    canopyGroup.userData.canopyKind = 'flowering';

    const puffMainGeo = cache.getGeometry('park-canopy-main', () => new THREE.IcosahedronGeometry(0.32, 1));
    const puffSideGeo = cache.getGeometry('park-canopy-side', () => new THREE.IcosahedronGeometry(0.22, 1));

    const mainPuff = new THREE.Mesh(puffMainGeo, canopyMat);
    mainPuff.position.set(0, 0.22, 0);
    mainPuff.scale.set(1.06, 0.9, 1.04);
    mainPuff.castShadow = true;
    canopyGroup.add(mainPuff);

    const sideSpecs: Array<[number, number, number, boolean]> = [
      [0.2, 0.14, 0.12, false],
      [-0.2, 0.16, -0.1, true],
      [0.04, 0.38, -0.06, true],
    ];
    for (const [px, py, pz, isBright] of sideSpecs) {
      const puff = new THREE.Mesh(puffSideGeo, isBright ? highlightMat : canopyMat);
      puff.position.set(px, py, pz);
      puff.castShadow = true;
      canopyGroup.add(puff);
    }

    group.add(canopyGroup);
    group.add(cache.createContactShadow(0.96, 0.015));
    group.rotation.y = yaw;
    group.scale.set(scale, scale * (0.94 + h1 * 0.18), scale);
    markObjectOccludable(group);
    return { group, canopy: canopyGroup, swayStrength: 0.032, phase };
  }

  // Pinheiro estilizado (`meadow` clássico e `night` azul-petróleo)
  group.userData.biomeVariant = theme === 'night' ? 'night-pine' : 'pine';

  const trunkGeo = cache.getGeometry(
    'tree-trunk',
    () => new THREE.CylinderGeometry(0.1, 0.14, 0.42, 7),
  );
  const trunk = new THREE.Mesh(trunkGeo, trunkMat);
  trunk.position.y = 0.21;
  trunk.castShadow = true;
  group.add(trunk);

  const canopyColors = palette.treeCanopyColors;
  const canopyColor = canopyColors[Math.floor(h3 * canopyColors.length)] ?? canopyColors[0];
  const canopyMat = cache.getStandardMaterial(canopyColor, 0.76, { flatShading: true });

  canopyGroup.position.y = 0.42;
  canopyGroup.userData.canopyKind = theme === 'night' ? 'night-pine' : 'pine';

  const bottomGeo = cache.getGeometry(
    'tree-canopy-bottom',
    () => new THREE.ConeGeometry(0.38, 0.55, 7),
  );
  const canopyBottom = new THREE.Mesh(bottomGeo, canopyMat);
  canopyBottom.position.y = 0.2;
  canopyBottom.castShadow = true;
  canopyGroup.add(canopyBottom);

  const topGeo = cache.getGeometry(
    'tree-canopy-top',
    () => new THREE.ConeGeometry(0.28, 0.45, 7),
  );
  const canopyTop = new THREE.Mesh(topGeo, canopyMat);
  canopyTop.position.y = 0.5;
  canopyTop.castShadow = true;
  canopyGroup.add(canopyTop);

  group.add(canopyGroup);
  group.add(cache.createContactShadow(0.92, 0.015));

  // Cogumelos suavemente emissivos na base dos pinheiros noturnos
  if (theme === 'night') {
    const mushrooms = createGlowMushroomCluster(seedX, seedZ, cache);
    mushrooms.position.set(0.24, 0.004, 0.2);
    group.add(mushrooms);
  }

  group.rotation.y = yaw;
  group.scale.set(scale, scale * (0.92 + h1 * 0.2), scale);
  markObjectOccludable(group);
  return { group, canopy: canopyGroup, swayStrength: 0.028, phase };
}

function createLowObstacleVisual(
  tile: TileDefinition,
  wx: number,
  wy: number,
  wz: number,
  palette: ThemeTerrainPalette,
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
    const logMat = cache.getStandardMaterial('#8d5b36', 0.85, {
      flatShading: true,
      map: cache.getProceduralTexture('wood'),
      mapKey: 'wood',
    });
    const log = new THREE.Mesh(logGeo, logMat);
    log.rotation.z = Math.PI / 2;
    log.position.y = 0.14;
    log.castShadow = true;
    group.add(log);
  } else {
    ripples.push(...createOrganicPuddleVisual(group, wx, wz, 1, palette, cache));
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
  theme: LevelTheme,
  palette: ThemeTerrainPalette,
  cache: LevelAssetCache,
): { group: THREE.Group; windCanopy?: WindCanopyTarget } {
  if (tile.visual !== 'rock' && tile.visual !== 'bush') {
    const builtTree = createBiomeTreeVisual(theme, gx, gz, 1, palette, cache);
    builtTree.group.position.set(wx, wy, wz);
    return {
      group: builtTree.group,
      windCanopy: {
        object: builtTree.canopy,
        phase: builtTree.phase,
        strength: builtTree.swayStrength,
      },
    };
  }

  const group = new THREE.Group();
  group.position.set(wx, wy, wz);

  // Variação determinística de rotação, escala e tom estilizado (V-07a)
  const h1 = deterministicTileHash(gx, gz, 1);
  const h2 = deterministicTileHash(gx, gz, 2);
  const h3 = deterministicTileHash(gx, gz, 3);
  const yaw = h1 * Math.PI * 2;
  const scale = 0.9 + h2 * 0.2;

  if (tile.visual === 'rock') {
    const rockColors = palette.rockColors;
    const rockColor = rockColors[Math.floor(h3 * rockColors.length)] ?? rockColors[0];
    const rockGeo = cache.getGeometry('rock-dodec', () => new THREE.DodecahedronGeometry(0.34, 0));
    const rockMat = cache.getStandardMaterial(rockColor, 0.85, { flatShading: true });
    const rock = new THREE.Mesh(rockGeo, rockMat);
    rock.position.y = 0.27 * scale;
    rock.rotation.set(h2 * 0.4, yaw, h3 * 0.3);
    rock.scale.set(1.05 * scale, 0.82 * scale, 0.95 * scale);
    rock.castShadow = true;
    rock.receiveShadow = true;
    group.add(rock);
    group.add(cache.createContactShadow(0.84 * scale, 0.015));

    if (theme === 'beach') {
      const shell = createSeashellCluster(gx, gz, cache);
      shell.position.set(0.24, 0.005, 0.22);
      group.add(shell);
    } else if (theme === 'night' && h2 > 0.5) {
      const mushrooms = createGlowMushroomCluster(gx, gz, cache);
      mushrooms.position.set(-0.22, 0.004, 0.22);
      group.add(mushrooms);
    }

    markObjectOccludable(group);
    return { group };
  }

  // Arbusto
  const bushColors = palette.bushColors;
  const bushColor = bushColors[Math.floor(h3 * bushColors.length)] ?? bushColors[0];
  const bushGeo = cache.getGeometry('bush-ico', () => new THREE.IcosahedronGeometry(0.3, 1));
  const bushMat = cache.getStandardMaterial(bushColor, 0.8, { flatShading: true });
  const main = new THREE.Mesh(bushGeo, bushMat);
  main.position.y = 0.24 * scale;
  main.rotation.y = yaw;
  main.scale.setScalar(scale);
  main.castShadow = true;
  group.add(main);
  group.add(cache.createContactShadow(0.8 * scale, 0.015));

  if (theme === 'night' && h3 > 0.45) {
    const mushrooms = createGlowMushroomCluster(gx, gz, cache);
    mushrooms.position.set(0.22, 0.004, 0.2);
    group.add(mushrooms);
  }

  markObjectOccludable(group);
  return {
    group,
    windCanopy: {
      object: main,
      phase: gx * 0.8 + gz * 0.6,
      strength: 0.022,
    },
  };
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
  group.userData.floatPhase = deterministicTileHash(item.x, item.z, 17) * Math.PI * 2;
  return group;
}

/**
 * Cesto quadrado trançado com moldura colorida da cor aceita — silhueta distinta da caminha objetivo (V-03)
 * e exibindo o visual real do item entregue (V-07b), com bandeirinha articulada ao vento.
 */
function createDropZoneVisual(
  zone: DropZoneDefinition,
  depositedVisual: CollectibleVisual,
  wx: number,
  wy: number,
  wz: number,
  cache: LevelAssetCache,
): { dropZone: BuiltDropZone; flagMesh: THREE.Mesh } {
  const palette = ITEM_COLOR_PALETTES[zone.acceptedColor];
  const group = new THREE.Group();
  group.position.set(wx, wy, wz);
  group.add(cache.createContactShadow(0.94, 0.014));

  const wickerMat = cache.getStandardMaterial('#c69258', 0.85, {
    flatShading: true,
    map: cache.getProceduralTexture('wood'),
    mapKey: 'wood',
  });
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

  // Bandeirola/etiqueta colorida no canto com pivô no mastro para tremular ao vento
  const postGeo = cache.getGeometry('basket-post', () => new THREE.CylinderGeometry(0.022, 0.022, 0.34, 6));
  const post = new THREE.Mesh(postGeo, wickerDarkMat);
  post.position.set(0.32, 0.17, -0.32);
  group.add(post);

  const flagGeo = cache.getGeometry('basket-flag', () => {
    const g = new THREE.BoxGeometry(0.18, 0.12, 0.03);
    g.translate(0.09, 0, 0);
    return g;
  });
  const flag = new THREE.Mesh(flagGeo, accentMat);
  flag.position.set(0.32, 0.29, -0.32);
  flag.castShadow = true;
  group.add(flag);

  // Item real depositado dentro do cesto após soltar() (V-07b)
  const depositedMesh = createCollectibleVisualGroup(depositedVisual, zone.acceptedColor, 0.88);
  depositedMesh.position.set(0, 0.22, 0);
  depositedMesh.visible = false;
  group.add(depositedMesh);

  return { dropZone: { group, depositedMesh }, flagMesh: flag };
}

/**
 * Caminha objetivo redonda acolhedora com travesseiro fofo, orelhinhas de gato no encosto,
 * contact shadow suave e estrela dourada de 5 pontas extrudada (compartilhada entre Grid e Free360 — V-03).
 */
export function createGoalCatBedVisual(
  wx: number,
  wy: number,
  wz: number,
  cache: LevelAssetCache,
  beaconY = 0.62,
): {
  group: THREE.Group;
  beacon: THREE.Object3D;
} {
  const group = new THREE.Group();
  group.position.set(wx, wy, wz);
  group.add(cache.createContactShadow(0.96, 0.014));

  const rimMat = cache.getStandardMaterial('#ff8fab', 0.68);
  const innerEarMat = cache.getStandardMaterial('#ffc2d1', 0.72);
  const cushionMat = cache.getStandardMaterial('#fff3d6', 0.85);
  const pillowMat = cache.getStandardMaterial('#ffccd5', 0.75);

  // Borda fofa redonda da caminha
  const rim = new THREE.Mesh(
    cache.getGeometry('goal-bed-rim', () => new THREE.TorusGeometry(0.33, 0.095, 10, 24)),
    rimMat,
  );
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.09;
  rim.castShadow = true;
  rim.receiveShadow = true;
  group.add(rim);

  // Orelhinhas de gato no encosto (-Z) da caminha
  const earGeo = cache.getGeometry('goal-bed-ear', () => new THREE.ConeGeometry(0.085, 0.15, 4));
  const innerGeo = cache.getGeometry(
    'goal-bed-ear-inner',
    () => new THREE.ConeGeometry(0.048, 0.09, 4),
  );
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

  // Almofada interna creme + travesseirinho fofo
  const cushion = new THREE.Mesh(
    cache.getGeometry('goal-bed-cushion', () => new THREE.CylinderGeometry(0.29, 0.29, 0.075, 18)),
    cushionMat,
  );
  cushion.position.y = 0.055;
  cushion.receiveShadow = true;
  group.add(cushion);

  const pillow = new THREE.Mesh(
    cache.getGeometry('goal-bed-pillow', () => new THREE.BoxGeometry(0.24, 0.08, 0.14)),
    pillowMat,
  );
  pillow.position.set(0, 0.11, -0.14);
  pillow.rotation.x = 0.16;
  pillow.castShadow = true;
  group.add(pillow);

  // Estrela dourada de 5 pontas extrudada flutuante
  const beaconGroup = new THREE.Group();
  const starMat = cache.getStandardMaterial('#ffd43b', 0.22, {
    metalness: 0.22,
    emissive: '#f59f00',
    emissiveIntensity: 0.5,
  });
  const starGeo = cache.getGeometry('goal-bed-star-5pt', () =>
    createFivePointStarGeometry(0.2, 0.092, 0.052),
  );
  const starMesh = new THREE.Mesh(starGeo, starMat);
  starMesh.castShadow = true;
  beaconGroup.add(starMesh);
  beaconGroup.position.y = beaconY;
  beaconGroup.userData.baseY = beaconY;
  group.add(beaconGroup);

  return { group, beacon: beaconGroup };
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
  group.add(cache.createContactShadow(0.92, 0.015));

  const crateTex = cache.getProceduralTexture('crate');
  const cardboardMat = cache.getStandardMaterial('#f2dcbf', 0.84, {
    map: crateTex,
    mapKey: 'crate',
  });
  const flapMat = cache.getStandardMaterial('#e2c399', 0.85, {
    map: crateTex,
    mapKey: 'crate',
  });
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
  const y =
    Math.max(
      getTileHeightAt(world, plate.x, plate.z),
      getTileHeightAt(world, gate.x, gate.z),
    ) *
      world.elevationStep +
    0.032;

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
  const woodTex = cache.getProceduralTexture('wood');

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
    const plankMat = cache.getStandardMaterial('#c48448', 0.8, {
      map: woodTex,
      mapKey: 'wood',
    });
    const railMat = cache.getStandardMaterial('#8d5a2b', 0.84, {
      map: woodTex,
      mapKey: 'wood',
    });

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
  const postMat = cache.getStandardMaterial('#9b6230', 0.78, {
    map: woodTex,
    mapKey: 'wood',
  });
  const barMat = cache.getStandardMaterial('#d29450', 0.72, {
    map: woodTex,
    mapKey: 'wood',
  });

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
  markObjectOccludable(barrier);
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
  const themePreset = getSceneThemePreset(level.theme);
  const palette = themePreset.terrain;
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
  const occludables: THREE.Object3D[] = [];
  const windCanopies: WindCanopyTarget[] = [];
  const windFlags: WindFlagTarget[] = [];
  const shaderTimeUniforms: ShaderTimeUniform[] = [];
  const conduitMaterials: THREE.MeshStandardMaterial[] = [];

  const commonGrassSpecs: FoliageInstanceSpec[] = [];
  const tallGrassSpecs: FoliageInstanceSpec[] = [];
  const flowerSpecs: FoliageInstanceSpec[] = [];

  const waterTimeUniform = createWindClockUniform(0);
  const windTimeUniform = createWindClockUniform(0);
  let waterMaterial: THREE.ShaderMaterial | null = null;
  let nightLanternCount = 0;

  const occupiedSpecialCoords = new Set<string>();
  occupiedSpecialCoords.add(`${world.start.x},${world.start.z}`);
  occupiedSpecialCoords.add(`${world.goal.x},${world.goal.z}`);
  for (const c of world.collectibles) occupiedSpecialCoords.add(`${c.x},${c.z}`);
  for (const d of world.dropZones ?? []) occupiedSpecialCoords.add(`${d.x},${d.z}`);
  for (const b of world.movableBoxes ?? []) occupiedSpecialCoords.add(`${b.x},${b.z}`);
  for (const p of world.pressurePlates ?? []) occupiedSpecialCoords.add(`${p.x},${p.z}`);
  for (const g of world.gates ?? []) occupiedSpecialCoords.add(`${g.x},${g.z}`);

  for (let gz = 0; gz < world.map.length; gz++) {
    const row = world.map[gz] ?? '';
    for (let gx = 0; gx < row.length; gx++) {
      const symbol = row[gx];
      if (!symbol) continue;
      const tile = world.legend[symbol];
      if (!tile || tile.type === 'void') continue;

      if (tile.type === 'water') {
        if (!waterMaterial) {
          const foamColor = level.theme === 'night' ? '#cce8ff' : '#f2fcff';
          waterMaterial = createStylizedWaterMaterial(palette.water, foamColor, {
            sunDirection: themePreset.sunDirection,
            timeUniform: waterTimeUniform,
          });
          shaderTimeUniforms.push(waterTimeUniform);
        }
        const water = createWaterTile(world, gx, gz, waterMaterial, cache);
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
          level.theme,
          palette,
          cache,
        ),
      );

      const pos = gridToWorldPosition(world, gx, gz, tile.height ?? 0);
      if (tile.type === 'tall_grass') {
        collectTallGrassForTile(pos.x, pos.y, pos.z, gx, gz, palette, tallGrassSpecs);
      } else if (tile.type === 'ground' && (!tile.visual || tile.visual === 'grass')) {
        collectCommonGrassForTile(
          pos.x,
          pos.y,
          pos.z,
          gx,
          gz,
          level.theme,
          palette,
          commonGrassSpecs,
          flowerSpecs,
        );

        const coordKey = `${gx},${gz}`;
        if (!occupiedSpecialCoords.has(coordKey)) {
          const hDecor = deterministicTileHash(gx, gz, 105);
          if (level.theme === 'beach' && hDecor < 0.16) {
            const shell = createSeashellCluster(gx, gz, cache);
            shell.position.set(pos.x + 0.3, pos.y + 0.006, pos.z - 0.28);
            root.add(shell);
          } else if (level.theme === 'night') {
            const isEdgeTile =
              !isShoreNeighbor(world, gx, gz - 1) ||
              !isShoreNeighbor(world, gx, gz + 1) ||
              !isShoreNeighbor(world, gx - 1, gz) ||
              !isShoreNeighbor(world, gx + 1, gz);
            if (isEdgeTile && nightLanternCount < 4 && hDecor < 0.28) {
              root.add(createWarmLanternVisual(pos.x - 0.36, pos.y, pos.z - 0.36, cache));
              nightLanternCount += 1;
            } else if (hDecor > 0.86) {
              const mushrooms = createGlowMushroomCluster(gx, gz, cache);
              mushrooms.position.set(pos.x + 0.32, pos.y + 0.005, pos.z + 0.28);
              root.add(mushrooms);
            }
          }
        }
      } else if (tile.type === 'low_obstacle') {
        const puddleBuilt = createLowObstacleVisual(tile, pos.x, pos.y, pos.z, palette, cache);
        puddleRipples.push(...puddleBuilt.ripples);
        root.add(puddleBuilt.group);
      } else if (tile.type === 'obstacle') {
        const builtObs = createHighObstacleVisual(
          tile,
          gx,
          gz,
          pos.x,
          pos.y,
          pos.z,
          level.theme,
          palette,
          cache,
        );
        occludables.push(builtObs.group);
        if (builtObs.windCanopy) {
          windCanopies.push(builtObs.windCanopy);
        }
        root.add(builtObs.group);
      }
    }
  }

  // Adiciona até 3 InstancedMesh (grama comum, grama alta e florzinhas) com shader de vento
  const foliageMeshes = buildInstancedFoliageMeshes(
    commonGrassSpecs,
    tallGrassSpecs,
    flowerSpecs,
    windTimeUniform,
    cache,
  );
  if (foliageMeshes.length > 0) {
    shaderTimeUniforms.push(windTimeUniform);
    for (const mesh of foliageMeshes) {
      root.add(mesh);
    }
  }

  const center = computeGridMapCenter(world);

  // Plano de fundo marinho contínuo com cáusticas animadas sob a ilha quando há água (V-02)
  if (waterMeshes.length > 0) {
    const rows = world.map.length;
    const cols = world.map.reduce((max, r) => Math.max(max, r.length), 0);
    const seabedMat = createSeabedCausticsMaterial(themePreset.seabedColor, {
      causticsTexture: cache.getProceduralTexture('caustics'),
      timeUniform: waterTimeUniform,
    });
    const seabed = new THREE.Mesh(
      new THREE.PlaneGeometry((cols + 1.5) * world.tileSize, (rows + 1.5) * world.tileSize),
      seabedMat,
    );
    seabed.name = 'seabed-caustics';
    seabed.rotation.x = -Math.PI / 2;
    seabed.position.set(center[0], -0.42, center[2]);
    seabed.receiveShadow = false;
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
    dropZones.set(zone.id, builtZone.dropZone);
    windFlags.push({
      mesh: builtZone.flagMesh,
      phase: zone.x * 0.9 + zone.z * 0.7,
    });
    root.add(builtZone.dropZone.group);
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
    if (builtGate.visual === 'gate') {
      occludables.push(builtGate.barrier);
    }
    root.add(builtGate.group);
  }

  // Cabos luminosos ligando visualmente cada botão ao seu portão/ponte (V-05b)
  for (const builtPlate of pressurePlates.values()) {
    const targetGate = gates.get(builtPlate.gateId);
    if (targetGate) {
      root.add(createPlateGateConduit(world, builtPlate, targetGate));
      conduitMaterials.push(builtPlate.mat);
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

  // Objetivo (caminha aconchegante com orelhinhas de gato, travesseiro e estrela 5 pontas — V-03)
  const goalHeight = getTileHeightAt(world, world.goal.x, world.goal.z);
  const goalPos = gridToWorldPosition(world, world.goal.x, world.goal.z, goalHeight);
  const goalBed = createGoalCatBedVisual(goalPos.x, goalPos.y, goalPos.z, cache, 0.62);
  root.add(goalBed.group);

  // Lanterninha quente ao lado da caminha no bioma noturno
  if (level.theme === 'night') {
    root.add(createWarmLanternVisual(goalPos.x - 0.38, goalPos.y, goalPos.z - 0.34, cache));
  }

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
    occludables,
    windCanopies,
    windFlags,
    shaderTimeUniforms,
    conduitMaterials,
    goalBeacon: goalBed.beacon,
  };
}
