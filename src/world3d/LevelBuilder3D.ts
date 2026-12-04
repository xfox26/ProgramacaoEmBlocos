import * as THREE from 'three';
import type {
  CollectibleDefinition,
  GridLevelDefinition,
  LevelTheme,
  TileDefinition,
} from '../types';
import {
  computeGridMapCenter,
  getTileHeightAt,
  gridToWorldPosition,
} from './gridCoordinates';

export interface PuddleRippleEffect {
  ring: THREE.Mesh;
  droplet: THREE.Mesh;
  phaseOffset: number;
}

export interface GrassTuftEffect {
  group: THREE.Group;
  phaseOffset: number;
}

export interface BuiltGridLevel {
  root: THREE.Group;
  center: [number, number, number];
  collectibles: Map<string, THREE.Group>;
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
  if (tile.visual === 'stone') {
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
  const group = new THREE.Group();
  group.position.set(wx, wy + 0.34, wz);
  group.userData.baseY = wy + 0.34;

  if (item.visual === 'yarn') {
    const coreMat = new THREE.MeshStandardMaterial({ color: '#ff6b9d', roughness: 0.75 });
    const strandLightMat = new THREE.MeshStandardMaterial({
      color: '#ff94ba',
      roughness: 0.7,
    });
    const strandDarkMat = new THREE.MeshStandardMaterial({
      color: '#e64980',
      roughness: 0.72,
    });

    const core = new THREE.Mesh(new THREE.SphereGeometry(0.145, 12, 12), coreMat);
    core.castShadow = true;
    group.add(core);

    // Fios enrolados em diferentes ângulos para dar aparência de novelo
    const ringGeo = new THREE.TorusGeometry(0.148, 0.022, 6, 18);
    const ringAngles: Array<[number, number, number]> = [
      [0.35, 0.2, 0],
      [1.25, -0.4, 0.5],
      [-0.6, 1.1, 0.3],
      [0.85, 1.8, -0.4],
      [-1.1, -0.7, 0.8],
    ];
    ringAngles.forEach(([rx, ry, rz], idx) => {
      const strand = new THREE.Mesh(
        ringGeo,
        idx % 2 === 0 ? strandLightMat : strandDarkMat,
      );
      strand.rotation.set(rx, ry, rz);
      strand.castShadow = true;
      group.add(strand);
    });

    // Fiozinho solto escapando do novelo em curva suave
    const looseCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.12, -0.05, 0.06),
      new THREE.Vector3(0.22, -0.14, 0.12),
      new THREE.Vector3(0.28, -0.19, 0.02),
      new THREE.Vector3(0.24, -0.22, -0.09),
    ]);
    const looseThread = new THREE.Mesh(
      new THREE.TubeGeometry(looseCurve, 12, 0.016, 6, false),
      strandLightMat,
    );
    looseThread.castShadow = true;
    group.add(looseThread);
  } else if (item.visual === 'star') {
    const star = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.22, 0),
      new THREE.MeshStandardMaterial({
        color: '#ffd43b',
        emissive: '#f59f00',
        emissiveIntensity: 0.25,
        roughness: 0.3,
      }),
    );
    star.castShadow = true;
    group.add(star);
  } else {
    // Peixinho dourado low-poly
    const fishMat = new THREE.MeshStandardMaterial({
      color: '#ffb703',
      emissive: '#fb8500',
      emissiveIntensity: 0.2,
      roughness: 0.35,
    });
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 10), fishMat);
    body.scale.set(1.35, 0.85, 0.75);
    body.castShadow = true;
    group.add(body);

    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.16, 4), fishMat);
    tail.rotation.z = -Math.PI / 2;
    tail.position.x = -0.22;
    tail.castShadow = true;
    group.add(tail);
  }

  return group;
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

/**
 * Constrói a cena 3D completa de uma fase em grade a partir do JSON (LevelDefinition).
 */
export function buildGridLevel3D(level: GridLevelDefinition): BuiltGridLevel {
  const { world } = level;
  const palette = THEME_PALETTES[level.theme] ?? THEME_PALETTES.meadow;
  const root = new THREE.Group();
  const collectibles = new Map<string, THREE.Group>();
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

      // Ground, low_obstacle e obstacle possuem uma base de chão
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
      if (tile.type === 'ground' && (!tile.visual || tile.visual === 'grass')) {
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

  // Objetivo (caminha aconchegante do gatinho)
  const goalHeight = getTileHeightAt(world, world.goal.x, world.goal.z);
  const goalPos = gridToWorldPosition(world, world.goal.x, world.goal.z, goalHeight);
  const goalBed = createGoalCatBed(goalPos.x, goalPos.y, goalPos.z);
  root.add(goalBed.group);

  return {
    root,
    center: computeGridMapCenter(world),
    collectibles,
    waterMeshes,
    puddleRipples,
    grassTufts,
    goalBeacon: goalBed.beacon,
  };
}
