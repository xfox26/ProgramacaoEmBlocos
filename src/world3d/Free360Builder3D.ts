import * as THREE from 'three';
import type {
  Free360CollectibleDefinition,
  Free360LevelDefinition,
  Free360ObstacleDefinition,
  LevelTheme,
} from '../types';
import {
  type FoliageInstanceSpec,
  LevelAssetCache,
  type PuddleRippleEffect,
  type ShaderTimeUniform,
  type WindCanopyTarget,
  type WindFlagTarget,
  buildInstancedFoliageMeshes,
  createBiomeTreeVisual,
  createGlowMushroomCluster,
  createGoalCatBedVisual,
  createOrganicPuddleVisual,
  createSeashellCluster,
  createWarmLanternVisual,
  deterministicTileHash,
  markObjectOccludable,
} from './LevelBuilder3D';
import { createCollectibleVisualGroup } from './itemMeshes';
import { createSandTexture } from './proceduralTextures';
import { type ThemeTerrainPalette, getSceneThemePreset } from './themePresets';
import { createWindClockUniform } from './windShader';

export interface BuiltFree360Level {
  root: THREE.Group;
  center: [number, number, number];
  span: number;
  collectibles: Map<string, THREE.Group>;
  goalBeacon: THREE.Object3D;
  occludables: THREE.Object3D[];
  puddleRipples: PuddleRippleEffect[];
  windCanopies: WindCanopyTarget[];
  windFlags: WindFlagTarget[];
  shaderTimeUniforms: ShaderTimeUniform[];
}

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
  theme: LevelTheme,
  cache: LevelAssetCache,
): { group: THREE.Group; windFlags: WindFlagTarget[] } {
  const group = new THREE.Group();
  const windFlags: WindFlagTarget[] = [];
  const halfW = width / 2;
  const halfD = depth / 2;
  const woodTex = cache.getProceduralTexture('wood');
  const postMat = cache.getStandardMaterial(fenceColor, 0.84, {
    map: woodTex,
    mapKey: 'wood',
  });
  const railMat = cache.getStandardMaterial(fenceColor, 0.78, {
    map: woodTex,
    mapKey: 'wood',
  });
  const postGeo = cache.getGeometry('free360-fence-post', () => new THREE.BoxGeometry(0.14, 0.46, 0.14));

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

  // Bandeirinhas festivas nos cantos traseiros da cerca articuladas ao vento
  const flagColor =
    theme === 'beach' ? '#ff758f' : theme === 'night' ? '#72efdd' : theme === 'park' ? '#ffd166' : '#ff922b';
  const flagMat = cache.getStandardMaterial(flagColor, 0.52);
  const poleGeo = cache.getGeometry('free360-flag-pole', () => new THREE.CylinderGeometry(0.022, 0.026, 0.56, 6));
  const pennantGeo = cache.getGeometry('free360-flag-pennant', () => {
    const g = new THREE.BoxGeometry(0.32, 0.18, 0.028);
    g.translate(0.16, 0, 0);
    return g;
  });

  const flagCorners: Array<[number, number, number]> = [
    [-halfW, -halfD, 0.4],
    [halfW, -halfD, 2.2],
  ];
  for (const [fx, fz, phase] of flagCorners) {
    const pole = new THREE.Mesh(poleGeo, postMat);
    pole.position.set(fx, 0.72, fz);
    pole.castShadow = true;
    group.add(pole);

    const flag = new THREE.Mesh(pennantGeo, flagMat);
    flag.position.set(fx, 0.91, fz);
    flag.castShadow = true;
    group.add(flag);
    windFlags.push({ mesh: flag, phase });
  }

  return { group, windFlags };
}

function createFree360Obstacle(
  obs: Free360ObstacleDefinition,
  idx: number,
  theme: LevelTheme,
  palette: ThemeTerrainPalette,
  cache: LevelAssetCache,
): {
  group: THREE.Group;
  occludable: boolean;
  ripples: PuddleRippleEffect[];
  windCanopy?: WindCanopyTarget;
} {
  const r = Math.max(0.22, obs.radius);

  if (obs.visual === 'tree') {
    const radiusScale = Math.max(0.85, r / 0.52);
    const builtTree = createBiomeTreeVisual(theme, obs.x, obs.z, radiusScale, palette, cache);
    builtTree.group.name = `free360-obstacle-${obs.id}`;
    builtTree.group.position.set(obs.x, 0, obs.z);
    return {
      group: builtTree.group,
      occludable: true,
      ripples: [],
      windCanopy: {
        object: builtTree.canopy,
        phase: builtTree.phase,
        strength: builtTree.swayStrength,
      },
    };
  }

  const group = new THREE.Group();
  group.name = `free360-obstacle-${obs.id}`;
  group.position.set(obs.x, 0, obs.z);

  const h1 = deterministicTileHash(obs.x, obs.z, idx + 1);
  const h3 = deterministicTileHash(obs.x, obs.z, idx + 3);
  const yaw = h1 * Math.PI * 2;

  if (obs.visual === 'puddle') {
    const puddleScale = Math.max(0.75, r / 0.42);
    const ripples = createOrganicPuddleVisual(group, obs.x, obs.z, puddleScale, palette, cache);
    return { group, occludable: false, ripples };
  }

  if (obs.visual === 'log') {
    const log = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.16, Math.max(0.9, r * 2), 10),
      cache.getStandardMaterial('#8d5b36', 0.85, {
        flatShading: true,
        map: cache.getProceduralTexture('wood'),
        mapKey: 'wood',
      }),
    );
    log.rotation.z = Math.PI / 2;
    log.position.y = 0.16;
    log.castShadow = true;
    group.add(log);
    group.add(cache.createContactShadow(Math.max(0.85, r * 1.9), 0.014));
    return { group, occludable: false, ripples: [] };
  }

  if (obs.visual === 'rock') {
    const rockColor =
      palette.rockColors[Math.floor(h3 * palette.rockColors.length)] ?? palette.rockColors[0];
    const rock = new THREE.Mesh(
      new THREE.DodecahedronGeometry(r * 0.92, 0),
      cache.getStandardMaterial(rockColor, 0.84, { flatShading: true }),
    );
    rock.position.y = r * 0.72;
    rock.rotation.set(h1 * 0.3, yaw, h1 * 0.2);
    rock.scale.set(1.05, 0.85, 0.95);
    rock.castShadow = true;
    rock.receiveShadow = true;
    group.add(rock);
    group.add(cache.createContactShadow(r * 2.15, 0.014));

    if (theme === 'beach') {
      const shell = createSeashellCluster(obs.x, obs.z, cache);
      shell.position.set(r * 0.8, 0.005, r * 0.55);
      group.add(shell);
    } else if (theme === 'night') {
      const mushrooms = createGlowMushroomCluster(obs.x, obs.z, cache);
      mushrooms.position.set(-r * 0.75, 0.004, r * 0.55);
      group.add(mushrooms);
    }

    markObjectOccludable(group);
    return { group, occludable: true, ripples: [] };
  }

  // Arbusto
  const bushColor =
    palette.bushColors[Math.floor(h3 * palette.bushColors.length)] ?? palette.bushColors[0];
  const bush = new THREE.Mesh(
    new THREE.IcosahedronGeometry(r * 0.9, 1),
    cache.getStandardMaterial(bushColor, 0.78, { flatShading: true }),
  );
  bush.position.y = r * 0.75;
  bush.rotation.y = yaw;
  bush.castShadow = true;
  group.add(bush);
  group.add(cache.createContactShadow(r * 2.1, 0.014));

  if (theme === 'night') {
    const mushrooms = createGlowMushroomCluster(obs.x, obs.z, cache);
    mushrooms.position.set(r * 0.7, 0.004, r * 0.5);
    group.add(mushrooms);
  }

  markObjectOccludable(group);
  return {
    group,
    occludable: true,
    ripples: [],
    windCanopy: {
      object: bush,
      phase: obs.x * 0.7 + obs.z * 0.5,
      strength: 0.022,
    },
  };
}

function createFree360Collectible(item: Free360CollectibleDefinition): THREE.Group {
  const wrapper = new THREE.Group();
  const baseY = (item.y ?? 0) + 0.34;
  wrapper.position.set(item.x, baseY, item.z);
  wrapper.userData.baseY = baseY;
  wrapper.userData.floatPhase = deterministicTileHash(item.x, item.z, 23) * Math.PI * 2;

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
  cache: LevelAssetCache,
): { group: THREE.Group; beacon: THREE.Object3D } {
  // Caminha objetivo unificada com o modo Grid (orelhinhas de gato + travesseiro fofo + estrela 5 pontas + contact shadow)
  const { group, beacon } = createGoalCatBedVisual(gx, gy, gz, cache, 0.65);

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

  return { group, beacon };
}

function populateFree360Foliage(
  level: Free360LevelDefinition,
  palette: ThemeTerrainPalette,
  windTimeUniform: ShaderTimeUniform,
  cache: LevelAssetCache,
): THREE.InstancedMesh[] {
  const { width, depth } = level.world.bounds;
  const halfW = width / 2 - 0.75;
  const halfD = depth / 2 - 0.75;
  const grassSpecs: FoliageInstanceSpec[] = [];
  const flowerSpecs: FoliageInstanceSpec[] = [];

  const isClearSpot = (x: number, z: number): boolean => {
    if (Math.hypot(x - level.world.goal.x, z - level.world.goal.z) < level.world.goal.radius + 0.4) {
      return false;
    }
    if (Math.hypot(x - level.world.start.x, z - level.world.start.z) < 0.85) {
      return false;
    }
    for (const obs of level.world.obstacles) {
      if (Math.hypot(x - obs.x, z - obs.z) < obs.radius + 0.45) {
        return false;
      }
    }
    return true;
  };

  const flowerPalette =
    level.theme === 'park'
      ? ['#ffd166', '#ff99c8', '#fff5d6']
      : level.theme === 'night'
        ? ['#72efdd', '#c8b6ff', '#ffe699']
        : level.theme === 'meadow'
          ? ['#fff9db', '#ffd43b', '#ff8fab', '#c5a3ff']
          : [];

  for (let gz = Math.ceil(-halfD); gz <= Math.floor(halfD); gz += 1) {
    for (let gx = Math.ceil(-halfW); gx <= Math.floor(halfW); gx += 1) {
      const h = deterministicTileHash(gx, gz, 131);
      const jitterX = (deterministicTileHash(gx, gz, 132) - 0.5) * 0.7;
      const jitterZ = (deterministicTileHash(gx, gz, 133) - 0.5) * 0.7;
      const wx = gx + jitterX;
      const wz = gz + jitterZ;

      if (!isClearSpot(wx, wz)) continue;

      const grassChance = level.theme === 'beach' ? 0.16 : 0.52;
      if (h < grassChance) {
        const bladeColor = level.theme === 'beach' ? palette.tallGrassLight : palette.grassLight;
        for (let b = 0; b < 3; b++) {
          grassSpecs.push({
            x: wx + (b - 1) * 0.036,
            y: 0.008,
            z: wz + (b % 2) * 0.025,
            yaw: deterministicTileHash(gx, gz, 140 + b) * Math.PI * 2,
            tiltX: (b % 2 === 0 ? 1 : -1) * 0.1,
            tiltZ: (b - 1) * 0.18,
            scaleX: 0.95,
            scaleY: 0.9 + (b % 2) * 0.28,
            scaleZ: 0.95,
            colorHex: bladeColor,
          });
        }
      }

      if (flowerPalette.length > 0 && h > 0.74) {
        const fc =
          flowerPalette[Math.floor(deterministicTileHash(gx, gz, 150) * flowerPalette.length)] ??
          flowerPalette[0]!;
        flowerSpecs.push({
          x: wx + 0.18,
          y: 0.008,
          z: wz - 0.14,
          yaw: h * Math.PI * 2,
          tiltX: 0.08,
          tiltZ: -0.06,
          scaleX: 1.0,
          scaleY: 1.0,
          scaleZ: 1.0,
          colorHex: fc,
        });
      }
    }
  }

  return buildInstancedFoliageMeshes(grassSpecs, [], flowerSpecs, windTimeUniform, cache);
}

/**
 * Constrói a cena 3D contínua de uma fase `free360` (Grupo 2 / Bloco G — Etapa 11.1).
 */
export function buildFree360Level3D(level: Free360LevelDefinition): BuiltFree360Level {
  const { world } = level;
  const palette = getSceneThemePreset(level.theme).terrain;
  const cache = new LevelAssetCache();
  const root = new THREE.Group();
  const collectibles = new Map<string, THREE.Group>();
  const occludables: THREE.Object3D[] = [];
  const puddleRipples: PuddleRippleEffect[] = [];
  const windCanopies: WindCanopyTarget[] = [];
  const windFlags: WindFlagTarget[] = [];
  const shaderTimeUniforms: ShaderTimeUniform[] = [];

  const { width, depth } = world.bounds;

  // Plataforma contínua do campo aberto
  const baseBlock = new THREE.Mesh(
    new THREE.BoxGeometry(width + 0.5, 0.52, depth + 0.5),
    cache.getStandardMaterial(palette.soil, 0.88),
  );
  baseBlock.position.set(0, -0.27, 0);
  baseBlock.receiveShadow = true;
  root.add(baseBlock);

  const surfaceMat =
    level.theme === 'beach'
      ? (() => {
          const sandTex = createSandTexture();
          sandTex.repeat.set(Math.max(1, Math.round(width / 2)), Math.max(1, Math.round(depth / 2)));
          return new THREE.MeshStandardMaterial({
            color: palette.grassLight,
            roughness: 0.82,
            map: sandTex,
          });
        })()
      : cache.getStandardMaterial(palette.grassLight, 0.78);

  const surface = new THREE.Mesh(new THREE.BoxGeometry(width, 0.08, depth), surfaceMat);
  surface.position.set(0, -0.04, 0);
  surface.receiveShadow = true;
  root.add(surface);

  root.add(createFloorRuler(width, depth, palette.grassDark));

  const builtFence = createPerimeterFence(width, depth, palette.fence, level.theme, cache);
  windFlags.push(...builtFence.windFlags);
  root.add(builtFence.group);

  world.obstacles.forEach((obs, idx) => {
    const builtObstacle = createFree360Obstacle(obs, idx, level.theme, palette, cache);
    if (builtObstacle.occludable) {
      occludables.push(builtObstacle.group);
    }
    if (builtObstacle.ripples.length > 0) {
      puddleRipples.push(...builtObstacle.ripples);
    }
    if (builtObstacle.windCanopy) {
      windCanopies.push(builtObstacle.windCanopy);
    }
    root.add(builtObstacle.group);
  });

  // Grama & florzinhas instanciadas com shader de vento no campo aberto
  const windTimeUniform = createWindClockUniform(0);
  const foliageMeshes = populateFree360Foliage(level, palette, windTimeUniform, cache);
  if (foliageMeshes.length > 0) {
    shaderTimeUniforms.push(windTimeUniform);
    for (const mesh of foliageMeshes) {
      root.add(mesh);
    }
  }

  // Decorações ambientais por bioma nas bordas do campo aberto
  if (level.theme === 'beach') {
    const halfW = width / 2 - 0.9;
    const halfD = depth / 2 - 0.9;
    const shellSpots: Array<[number, number]> = [
      [-halfW, halfD],
      [halfW, halfD],
      [-halfW * 0.5, -halfD],
    ];
    for (const [sx, sz] of shellSpots) {
      const shell = createSeashellCluster(sx, sz, cache);
      shell.position.set(sx, 0.006, sz);
      root.add(shell);
    }
  } else if (level.theme === 'night') {
    const halfW = width / 2 - 0.55;
    const halfD = depth / 2 - 0.55;
    const lanternSpots: Array<[number, number]> = [
      [-halfW, -halfD],
      [halfW, -halfD],
      [-halfW, halfD],
      [halfW, halfD],
    ];
    for (const [lx, lz] of lanternSpots) {
      root.add(createWarmLanternVisual(lx, 0, lz, cache));
    }
  }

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
    cache,
  );
  root.add(portal.group);

  if (level.theme === 'night') {
    root.add(
      createWarmLanternVisual(world.goal.x - 0.68, world.goal.y ?? 0, world.goal.z - 0.52, cache),
    );
  }

  return {
    root,
    center: [0, 0, 0],
    span: Math.max(width, depth),
    collectibles,
    goalBeacon: portal.beacon,
    occludables,
    puddleRipples,
    windCanopies,
    windFlags,
    shaderTimeUniforms,
  };
}
