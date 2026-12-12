import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import type { Free360LevelDefinition, LevelTheme } from '../types';
import { buildFree360Level3D } from './Free360Builder3D';
import { TrailRenderer3D } from './TrailRenderer3D';

function createTestFree360Level(theme: LevelTheme = 'park'): Free360LevelDefinition {
  return {
    id: `g-builder-test-${theme}`,
    order: 101,
    blockGroup: 'G',
    missionCode: 'G.1',
    title: 'Campo Aberto',
    subtitle: 'Teste do construtor 3D 360°.',
    hint: 'Dica.',
    movementMode: 'free360',
    theme,
    cameraMode: 'third_person',
    world: {
      bounds: { width: 14, depth: 12 },
      start: { x: 0, y: 0, z: 4, yawDeg: 0 },
      goal: { x: 0, z: -4, radius: 1.1 },
      obstacles: [
        { id: 't1', visual: 'tree', x: -3, z: 0, radius: 0.7 },
        { id: 'r1', visual: 'rock', x: 3, z: 1, radius: 0.6 },
        { id: 'l1', visual: 'log', x: 0, z: 1, radius: 0.5, jumpable: true },
        { id: 'p1', visual: 'puddle', x: -1, z: -2, radius: 0.6, jumpable: true },
        { id: 'b1', visual: 'bush', x: 2, z: -2, radius: 0.5 },
      ],
      collectibles: [
        { id: 'star-a', visual: 'star', x: 0, z: 2, radius: 0.6 },
        { id: 'fish-b', visual: 'fish', x: 2, z: 0, radius: 0.6, color: 'blue' },
      ],
      drawTrail: true,
      trailColor: '#ff922b',
    },
    pedagogy: {
      concept: 'graus_rotacao',
      allowedBlocks: ['andar'],
      idealBlockCount: 2,
      requireAllCollectibles: true,
    },
    camera: { offset: [0, 8, 8], lookAtOffset: [0, 0.5, 0] },
  };
}

describe('Free360Builder3D e TrailRenderer3D (Etapa 11.1)', () => {
  it('constrói o campo aberto 360° com coletáveis, obstáculos e portal de objetivo', () => {
    const built = buildFree360Level3D(createTestFree360Level());

    expect(built.center).toEqual([0, 0, 0]);
    expect(built.span).toBe(14);
    expect(built.collectibles.size).toBe(2);
    expect(built.collectibles.has('star-a')).toBe(true);
    expect(built.collectibles.has('fish-b')).toBe(true);
    expect(built.goalBeacon).toBeDefined();
    expect(built.root.children.length).toBeGreaterThan(5);
  });

  it('constrói poças orgânicas, grama instanciada, bandeirinhas e vegetação por bioma (beach, park, night)', () => {
    const parkBuilt = buildFree360Level3D(createTestFree360Level('park'));
    const beachBuilt = buildFree360Level3D(createTestFree360Level('beach'));
    const nightBuilt = buildFree360Level3D(createTestFree360Level('night'));

    const inspect = (root: THREE.Object3D) => {
      const variants = new Set<string>();
      const decors = new Set<string>();
      let organicPuddles = 0;
      let instancedCount = 0;
      root.traverse((obj) => {
        if (typeof obj.userData.biomeVariant === 'string') variants.add(obj.userData.biomeVariant);
        if (typeof obj.userData.biomeDecor === 'string') decors.add(obj.userData.biomeDecor);
        if (obj.userData.isOrganicPuddle) organicPuddles += 1;
        if (obj instanceof THREE.InstancedMesh && obj.userData.isWindFoliage) {
          instancedCount += 1;
          expect(obj.castShadow).toBe(false);
        }
      });
      return { variants, decors, organicPuddles, instancedCount };
    };

    const parkInfo = inspect(parkBuilt.root);
    const beachInfo = inspect(beachBuilt.root);
    const nightInfo = inspect(nightBuilt.root);

    expect(parkInfo.variants.has('flowering-tree')).toBe(true);
    expect(beachInfo.variants.has('palm')).toBe(true);
    expect(beachInfo.decors.has('seashell')).toBe(true);
    expect(nightInfo.variants.has('night-pine')).toBe(true);
    expect(nightInfo.decors.has('glow-mushroom')).toBe(true);
    expect(nightInfo.decors.has('warm-lantern')).toBe(true);

    for (const [built, info] of [
      [parkBuilt, parkInfo],
      [beachBuilt, beachInfo],
      [nightBuilt, nightInfo],
    ] as const) {
      expect(info.organicPuddles).toBe(1);
      expect(info.instancedCount).toBeGreaterThanOrEqual(1);
      expect(built.puddleRipples.length).toBe(2);
      expect(built.windCanopies.length).toBeGreaterThanOrEqual(2);
      expect(built.windFlags.length).toBeGreaterThanOrEqual(2);
      expect(built.shaderTimeUniforms.length).toBeGreaterThanOrEqual(1);
      expect(built.occludables.length).toBe(3);
      for (const occ of built.occludables) {
        expect(occ.userData.occludable).toBe(true);
      }
    }
  });

  it('adiciona, limpa e descarta segmentos de rastro 3D no piso', () => {
    const scene = new THREE.Scene();
    const trail = new TrailRenderer3D(scene);

    // Segmento muito curto (apenas giro no lugar) é ignorado
    trail.addSegment(
      { x: 0, y: 0, z: 0, yawDeg: 0 },
      { x: 0, y: 0, z: 0, yawDeg: 90 },
    );
    expect(trail.getSegmentCount()).toBe(0);

    // Dois segmentos válidos
    trail.addSegment(
      { x: 0, y: 0, z: 0, yawDeg: 0 },
      { x: 0, y: 0, z: -3, yawDeg: 0 },
      '#ffd43b',
    );
    trail.addSegment(
      { x: 0, y: 0, z: -3, yawDeg: 90 },
      { x: 3, y: 0, z: -3, yawDeg: 90 },
      '#ffd43b',
    );
    expect(trail.getSegmentCount()).toBe(2);

    trail.clear();
    expect(trail.getSegmentCount()).toBe(0);

    trail.dispose();
    expect(scene.children.length).toBe(0);
  });
});
