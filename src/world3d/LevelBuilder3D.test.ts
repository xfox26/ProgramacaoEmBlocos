import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { getLevelById } from '../levels';
import type { GridLevelDefinition } from '../types';
import { CharacterRig } from './CharacterRig';
import { GuardDogRig } from './GuardDogRig';
import { buildGridLevel3D, deterministicTileHash, inferGateAxis } from './LevelBuilder3D';
import { getSceneThemePreset } from './themePresets';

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

    // Folhas dos tufos de grama não projetam sombra
    for (const tuft of built.grassTufts) {
      tuft.group.traverse((child) => {
        if (child instanceof THREE.Mesh) {
          expect(child.castShadow).toBe(false);
        }
      });
    }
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
