import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { getLevelById } from '../levels';
import type { GridLevelDefinition, LevelTheme } from '../types';
import { CharacterRig } from './CharacterRig';
import { GuardDogRig } from './GuardDogRig';
import { buildGridLevel3D, deterministicTileHash, inferGateAxis } from './LevelBuilder3D';
import {
  createCausticsTexture,
  createCrateTexture,
  createSandTexture,
  createStoneTexture,
  createWoodTexture,
} from './proceduralTextures';
import { getSceneThemePreset } from './themePresets';
import { createWaterTileGeometry } from './waterShader';

function createBiomeTestGridLevel(theme: LevelTheme): GridLevelDefinition {
  return {
    id: `test-biome-${theme}`,
    order: 999,
    blockGroup: 'A',
    missionCode: 'T.1',
    title: `Teste Bioma ${theme}`,
    subtitle: 'Fase sintética para testar bioma, água, poças e grama instanciada.',
    hint: 'Teste.',
    movementMode: 'grid',
    theme,
    world: {
      tileSize: 1,
      elevationStep: 0.5,
      legend: {
        W: { type: 'water', visual: 'water' },
        G: { type: 'ground', height: 0, visual: 'grass' },
        H: { type: 'tall_grass', height: 0, visual: 'grass' },
        S: { type: 'ground', height: 0, visual: 'stone' },
        D: { type: 'ground', height: 0, visual: 'wood' },
        P: { type: 'low_obstacle', height: 0, visual: 'puddle', jumpable: true },
        T: { type: 'obstacle', height: 0, visual: 'tree' },
        R: { type: 'obstacle', height: 0, visual: 'rock' },
        B: { type: 'obstacle', height: 0, visual: 'bush' },
      },
      map: [
        'WWWWWWW',
        'WGTGHGW',
        'WGPGSGW',
        'WGRGDGW',
        'WGBGGGW',
        'WWWWWWW',
      ],
      start: { x: 1, z: 1, yawDeg: 90 },
      goal: { x: 5, z: 4 },
      collectibles: [],
      movableBoxes: [{ id: 'box-1', x: 3, z: 4 }],
    },
    pedagogy: {
      concept: 'sequencia',
      allowedBlocks: ['andar'],
      idealBlockCount: 2,
      requireAllCollectibles: false,
    },
    camera: { offset: [0, 10, 10], lookAtOffset: [0, 0, 0] },
  };
}

describe('Assets 3D, Temas, Clareza Visual e Cache (Etapa 10.5.4)', () => {
  it('fornece presets de atmosfera por tema incluindo céu noturno estrelado legível (V-01)', () => {
    const meadow = getSceneThemePreset('meadow');
    const beach = getSceneThemePreset('beach');
    const night = getSceneThemePreset('night');

    expect(meadow.showStars).toBe(false);
    expect(beach.showStars).toBe(false);
    expect(night.showStars).toBe(true);
    expect(night.skyColor).toBe('#1e2a45');
    expect(night.hemiIntensity).toBeGreaterThanOrEqual(1.0);
    expect(night.skyColor).not.toBe(meadow.skyColor);
  });

  it('infere automaticamente o eixo Leste-Oeste nas pontes de C.7 e D.5 e respeita gate.axis (V-05)', () => {
    const c7 = getLevelById('level-c7') as GridLevelDefinition;
    const d5 = getLevelById('level-d5') as GridLevelDefinition;

    expect(inferGateAxis(c7.world, c7.world.gates![0]!)).toBe('x');
    expect(inferGateAxis(d5.world, d5.world.gates![0]!)).toBe('x');
    expect(inferGateAxis(c7.world, { x: 6, z: 2, axis: 'z' })).toBe('z');
  });

  it('compartilha geometrias e materiais por nível e desativa castShadow na grama comum (V-08)', () => {
    const level = getLevelById('level-d1') as GridLevelDefinition;
    const built = buildGridLevel3D(level);

    let meshCount = 0;
    const uniqueGeometries = new Set<THREE.BufferGeometry>();
    const uniqueMaterials = new Set<THREE.Material>();

    built.root.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        meshCount += 1;
        uniqueGeometries.add(obj.geometry);
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        mats.forEach((m) => uniqueMaterials.add(m));
      }
    });

    expect(meshCount).toBeGreaterThan(60);
    // Com cache por nível, o número de geometrias e materiais únicos é muito menor que o total de meshes
    expect(uniqueGeometries.size).toBeLessThan(meshCount / 3);
    expect(uniqueMaterials.size).toBeLessThan(meshCount / 4);

    // Folhas dos tufos de grama (compatibilidade) e InstancedMesh de grama não projetam sombra
    for (const tuft of built.grassTufts) {
      tuft.group.traverse((child) => {
        if (child instanceof THREE.Mesh) {
          expect(child.castShadow).toBe(false);
        }
      });
    }
    built.root.traverse((obj) => {
      if (obj instanceof THREE.InstancedMesh && obj.userData.isWindFoliage) {
        expect(obj.castShadow).toBe(false);
      }
    });
  });

  it('gera hash determinístico estável no intervalo [0, 1) para variação de obstáculos (V-07a)', () => {
    const a = deterministicTileHash(3, 5, 1);
    const b = deterministicTileHash(3, 5, 1);
    const c = deterministicTileHash(4, 5, 1);
    expect(a).toBe(b);
    expect(a).not.toBe(c);
    expect(a).toBeGreaterThanOrEqual(0);
    expect(a).toBeLessThan(1);
  });

  it('aplica cor lilás na distração e eleva bordas do cone de visão sobre grama alta (V-04)', () => {
    const dog = new GuardDogRig('dog-test', 1);
    dog.setDistracted(true);
    dog.updateVisionCells(
      {
        yawDeg: 90,
        nextYawDeg: 180,
        visionCells: [
          { x: 2, z: 1 },
          { x: 3, z: 1 },
        ],
      },
      () => 0,
      1,
      (gx) => gx === 2,
    );

    // A primeira célula (grama alta) tem borda elevada (y=0.42); a segunda fica próxima ao piso (y=0.048)
    const firstCellGroup = dog.visionGroup.children[0] as THREE.Group;
    const secondCellGroup = dog.visionGroup.children[1] as THREE.Group;
    const firstBorder = firstCellGroup.children[1] as THREE.Group;
    const secondBorder = secondCellGroup.children[1] as THREE.Group;

    expect(firstBorder.position.y).toBeCloseTo(0.42, 3);
    expect(secondBorder.position.y).toBeCloseTo(0.048, 3);
  });

  it('mantém proporção da cabeça do gatinho ao agachar na grama alta (V-06)', () => {
    const cat = new CharacterRig();
    const standingHeadY = cat.headGroup.position.y;
    cat.setHiding(true);
    expect(cat.headGroup.position.y).toBeLessThan(standingHeadY);
    expect(cat.bodyGroup.scale.y).toBe(1);
    expect(cat.headGroup.scale.y).toBe(1);
  });
});

describe('Onda 2: Shaders de Água, Vento Instanciado, Poças Orgânicas e Biomas 3D', () => {
  it('cria texturas procedurais com fallback seguro em Node/Vitest sem lançar erro', () => {
    const textures = [
      createWoodTexture(),
      createStoneTexture(),
      createSandTexture(),
      createCrateTexture(),
      createCausticsTexture(),
    ];
    for (const tex of textures) {
      expect(tex).toBeInstanceOf(THREE.Texture);
      expect(tex.wrapS).toBe(THREE.RepeatWrapping);
      expect(tex.wrapT).toBe(THREE.RepeatWrapping);
    }
  });

  it('gera geometria de água com atributo aShore (0 no centro, 1 na margem) e expõe shaderTimeUniforms', () => {
    const geo = createWaterTileGeometry(1, { n: true, s: false, e: false, w: false });
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const shore = geo.attributes.aShore as THREE.BufferAttribute;

    expect(shore).toBeDefined();
    expect(shore.count).toBe(25); // plano 4×4 segmentos -> 5×5 vértices

    let foundCenterZero = false;
    let foundNorthOne = false;
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vz = pos.getZ(i);
      const val = shore.getX(i);
      if (Math.abs(vx) < 0.01 && Math.abs(vz) < 0.01) {
        expect(val).toBeCloseTo(0, 5);
        foundCenterZero = true;
      }
      if (vz < -0.45) {
        expect(val).toBeCloseTo(1, 5);
        foundNorthOne = true;
      }
      if (vz > 0.45) {
        expect(val).toBeCloseTo(0, 5);
      }
    }
    expect(foundCenterZero).toBe(true);
    expect(foundNorthOne).toBe(true);

    const level = getLevelById('level-d1') as GridLevelDefinition;
    const built = buildGridLevel3D(level);

    expect(built.waterMeshes.length).toBeGreaterThan(10);
    expect(built.shaderTimeUniforms.length).toBeGreaterThanOrEqual(2);

    let tilesWithShoreFoam = 0;
    let tilesWithoutShoreFoam = 0;
    for (const water of built.waterMeshes) {
      expect(water.material).toBeInstanceOf(THREE.ShaderMaterial);
      const mat = water.material as THREE.ShaderMaterial;
      expect(mat.uniforms.uTime).toBeDefined();
      expect(mat.uniforms.uBaseColor).toBeDefined();
      expect(mat.uniforms.uFoamColor).toBeDefined();

      const shoreAttr = water.geometry.attributes.aShore as THREE.BufferAttribute;
      expect(shoreAttr).toBeDefined();
      let maxShore = 0;
      for (let i = 0; i < shoreAttr.count; i++) {
        maxShore = Math.max(maxShore, shoreAttr.getX(i));
      }
      if (maxShore > 0.9) tilesWithShoreFoam += 1;
      else tilesWithoutShoreFoam += 1;
    }

    expect(tilesWithShoreFoam).toBeGreaterThan(0);
    expect(tilesWithoutShoreFoam).toBeGreaterThan(0);

    // Fundo marinho com cáusticas animadas
    const seabed = built.root.getObjectByName('seabed-caustics') as THREE.Mesh | undefined;
    expect(seabed).toBeDefined();
    expect(seabed?.material).toBeInstanceOf(THREE.ShaderMaterial);
  });

  it('constrói poças orgânicas com múltiplos lóbulos, aro de terra úmida, brilho especular e ripples', () => {
    const level = getLevelById('level-d1') as GridLevelDefinition;
    const built = buildGridLevel3D(level);

    const organicPuddles: THREE.Object3D[] = [];
    built.root.traverse((obj) => {
      if (obj.userData.isOrganicPuddle) {
        organicPuddles.push(obj);
      }
    });

    expect(organicPuddles.length).toBe(3);
    expect(built.puddleRipples.length).toBe(6);

    for (const puddle of organicPuddles) {
      let waterLobes = 0;
      let wetRims = 0;
      let speculars = 0;
      puddle.traverse((child) => {
        if (child.userData.puddlePart === 'water-lobe') waterLobes += 1;
        if (child.userData.puddlePart === 'wet-rim') wetRims += 1;
        if (child.userData.puddlePart === 'specular') speculars += 1;
      });
      expect(waterLobes).toBeGreaterThanOrEqual(2);
      expect(wetRims).toBeGreaterThanOrEqual(2);
      expect(speculars).toBeGreaterThanOrEqual(1);
    }
  });

  it('diferencia vegetação e decorações entre os biomas beach, park e night mantendo occludables e windCanopies', () => {
    const beachBuilt = buildGridLevel3D(createBiomeTestGridLevel('beach'));
    const parkBuilt = buildGridLevel3D(createBiomeTestGridLevel('park'));
    const nightBuilt = buildGridLevel3D(createBiomeTestGridLevel('night'));

    const collectVariants = (root: THREE.Object3D) => {
      const variants = new Set<string>();
      const decors = new Set<string>();
      let palmFronds = 0;
      root.traverse((obj) => {
        if (typeof obj.userData.biomeVariant === 'string') variants.add(obj.userData.biomeVariant);
        if (typeof obj.userData.biomeDecor === 'string') decors.add(obj.userData.biomeDecor);
        if (obj.userData.isPalmFrond) palmFronds += 1;
      });
      return { variants, decors, palmFronds };
    };

    const beachInfo = collectVariants(beachBuilt.root);
    const parkInfo = collectVariants(parkBuilt.root);
    const nightInfo = collectVariants(nightBuilt.root);

    // Beach: coqueiro com 5 folhas em leque + conchinhas
    expect(beachInfo.variants.has('palm')).toBe(true);
    expect(beachInfo.palmFronds).toBe(5);
    expect(beachInfo.decors.has('seashell')).toBe(true);

    // Park: árvore florida de copa arredondada
    expect(parkInfo.variants.has('flowering-tree')).toBe(true);

    // Night: pinheiro noturno + cogumelos emissivos + lanterninhas quentes
    expect(nightInfo.variants.has('night-pine')).toBe(true);
    expect(nightInfo.decors.has('glow-mushroom')).toBe(true);
    expect(nightInfo.decors.has('warm-lantern')).toBe(true);

    // Todos mantêm occludables e windCanopies
    for (const built of [beachBuilt, parkBuilt, nightBuilt]) {
      expect(built.occludables.length).toBeGreaterThanOrEqual(3);
      expect(built.windCanopies.length).toBeGreaterThanOrEqual(2);
      for (const occ of built.occludables) {
        expect(occ.userData.occludable).toBe(true);
      }
    }
  });

  it('renderiza grama comum, grama alta e florzinhas em até 3 InstancedMesh com shader de vento', () => {
    const built = buildGridLevel3D(createBiomeTestGridLevel('meadow'));
    const instancedMeshes: THREE.InstancedMesh[] = [];

    built.root.traverse((obj) => {
      if (obj instanceof THREE.InstancedMesh) {
        instancedMeshes.push(obj);
      }
    });

    expect(instancedMeshes.length).toBeGreaterThanOrEqual(2);
    expect(instancedMeshes.length).toBeLessThanOrEqual(3);

    const kinds = new Set<string>();
    for (const mesh of instancedMeshes) {
      expect(mesh.castShadow).toBe(false);
      expect(mesh.count).toBeGreaterThan(0);
      expect(mesh.userData.isWindFoliage).toBe(true);
      kinds.add(String(mesh.userData.instancedKind));
      const mat = mesh.material as THREE.MeshStandardMaterial;
      expect(mat.userData.isWindInstanced).toBe(true);
      expect(built.shaderTimeUniforms).toContain(mat.userData.uTime);
    }

    expect(kinds.has('grass')).toBe(true);
    expect(kinds.has('tall_grass')).toBe(true);
  });

  it('expõe conduitMaterials para cabos botão↔portão e windFlags para bandeirinhas de cestos', () => {
    const c7 = getLevelById('level-c7') as GridLevelDefinition;
    const builtC7 = buildGridLevel3D(c7);
    expect(builtC7.conduitMaterials.length).toBeGreaterThan(0);

    const b4 = getLevelById('level-b4') as GridLevelDefinition;
    const builtB4 = buildGridLevel3D(b4);
    expect(builtB4.windFlags.length).toBeGreaterThan(0);
  });
});
