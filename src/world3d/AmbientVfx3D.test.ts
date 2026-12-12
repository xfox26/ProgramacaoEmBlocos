import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import type { GraphicsQuality, LevelTheme } from '../types';
import { AmbientVfx3D } from './AmbientVfx3D';
import { buildHorizonBackdrop } from './HorizonBackdrop3D';
import { ParticleEffects } from './ParticleEffects';

function countMeshes(root: THREE.Object3D): number {
  let total = 0;
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) total++;
  });
  return total;
}

function collectMaterials(root: THREE.Object3D): Set<THREE.Material> {
  const mats = new Set<THREE.Material>();
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      const list = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of list) mats.add(m);
    }
  });
  return mats;
}

describe('HorizonBackdrop3D (Onda 3)', () => {
  const themes: LevelTheme[] = ['meadow', 'park', 'beach', 'night'];
  const qualities: GraphicsQuality[] = ['high', 'low'];

  it('constrói, anima e descarta todos os 4 biomas em high e low sem vazamentos', () => {
    const center: [number, number, number] = [4, 0, -2];
    const span = 12;

    for (const theme of themes) {
      for (const quality of qualities) {
        const scene = new THREE.Scene();
        const handle = buildHorizonBackdrop(theme, center, span, quality);
        scene.add(handle.group);

        expect(handle.group.position.x).toBeCloseTo(center[0]);
        expect(handle.group.position.y).toBeCloseTo(center[1]);
        expect(handle.group.position.z).toBeCloseTo(center[2]);
        expect(countMeshes(handle.group)).toBeGreaterThan(5);

        const geometries = new Set<THREE.BufferGeometry>();
        const materials = collectMaterials(handle.group);
        handle.group.traverse((obj) => {
          if (obj instanceof THREE.Mesh) geometries.add(obj.geometry);
        });

        const geoSpies = Array.from(geometries).map((g) => vi.spyOn(g, 'dispose'));
        const matSpies = Array.from(materials).map((m) => vi.spyOn(m, 'dispose'));

        handle.update(0.5, 0.016);
        handle.update(2.2, 0.032);

        handle.dispose();
        expect(scene.children).not.toContain(handle.group);
        for (const spy of geoSpies) expect(spy).toHaveBeenCalledTimes(1);
        for (const spy of matSpies) expect(spy).toHaveBeenCalledTimes(1);

        // Chamadas repetidas após dispose são no-op seguras
        expect(() => {
          handle.update(3.0, 0.016);
          handle.dispose();
        }).not.toThrow();
      }
    }
  });

  it('mantém marcos e colinas fora do raio jogável (>= Math.max(10, span * 0.85) + 4) e reduz densidade em low', () => {
    const span = 14;
    const safeRadius = Math.max(10, span * 0.85) + 4;

    for (const theme of themes) {
      const high = buildHorizonBackdrop(theme, [0, 0, 0], span, 'high');
      const low = buildHorizonBackdrop(theme, [0, 0, 0], span, 'low');

      expect(countMeshes(low.group)).toBeLessThan(countMeshes(high.group));

      // Verifica que os marcos cardinais ao Norte (-Z) estão fora da área jogável
      const northLandmarkNames = [
        'meadow-windmill',
        'park-gazebo',
        'beach-lighthouse',
        'night-observatory',
      ];
      for (const name of northLandmarkNames) {
        const landmark = high.group.getObjectByName(name);
        if (!landmark) continue;
        const horizDist = Math.hypot(landmark.position.x, landmark.position.z);
        expect(horizDist).toBeGreaterThanOrEqual(safeRadius);
        expect(landmark.position.z).toBeLessThan(-safeRadius);
      }

      high.dispose();
      low.dispose();
    }
  });

  it('meadow gira suavemente as pás do moinho e inclui casinha + cerca distante', () => {
    const handle = buildHorizonBackdrop('meadow', [0, 0, 0], 10, 'high');
    const blades = handle.group.getObjectByName('windmill-blades');
    const cottage = handle.group.getObjectByName('meadow-cottage');
    const fence = handle.group.getObjectByName('meadow-distant-fence');

    expect(blades).toBeDefined();
    expect(cottage).toBeDefined();
    expect(fence).toBeDefined();

    const initialZ = blades!.rotation.z;
    handle.update(1.0, 0.2);
    expect(blades!.rotation.z).not.toBe(initialZ);

    handle.dispose();
  });

  it('park cria coreto dourado e 2 raios de sol aditivos apenas em high', () => {
    const high = buildHorizonBackdrop('park', [0, 0, 0], 10, 'high');
    const low = buildHorizonBackdrop('park', [0, 0, 0], 10, 'low');

    expect(high.group.getObjectByName('park-gazebo')).toBeDefined();
    expect(low.group.getObjectByName('park-gazebo')).toBeDefined();

    const highRays = high.group.getObjectByName('park-god-rays');
    expect(highRays).toBeDefined();
    expect(highRays!.children).toHaveLength(2);
    for (const child of highRays!.children) {
      const mat = (child as THREE.Mesh).material as THREE.MeshBasicMaterial;
      expect(mat.blending).toBe(THREE.AdditiveBlending);
      expect(mat.depthWrite).toBe(false);
      expect(mat.opacity).toBeGreaterThan(0.03);
      expect(mat.opacity).toBeLessThan(0.12);
    }

    expect(low.group.getObjectByName('park-god-rays')).toBeUndefined();

    high.dispose();
    low.dispose();
  });

  it('beach cria oceano em y=-0.58, farol com lanterna giratória, ilhotas e barquinho balançando', () => {
    const handle = buildHorizonBackdrop('beach', [0, 0, 0], 10, 'high');
    const ocean = handle.group.getObjectByName('beach-ocean') as THREE.Mesh;
    const beam = handle.group.getObjectByName('lighthouse-lantern-beam');
    const boat = handle.group.getObjectByName('beach-sailboat');
    const islets = handle.group.getObjectByName('beach-islets');

    expect(ocean).toBeDefined();
    expect(ocean.position.y).toBeCloseTo(-0.58, 2);
    expect(beam).toBeDefined();
    expect(boat).toBeDefined();
    expect(islets!.children.length).toBeGreaterThanOrEqual(3);

    const beamRot0 = beam!.rotation.y;
    const boatRoll0 = boat!.rotation.z;
    handle.update(1.2, 0.25);
    expect(beam!.rotation.y).toBeGreaterThan(beamRot0);
    expect(boat!.rotation.z).not.toBe(boatRoll0);

    handle.dispose();
  });

  it('night cria montanhas índigo, lua crescente sem fog e observatório com janela quente', () => {
    const handle = buildHorizonBackdrop('night', [0, 0, 0], 10, 'high');
    const mountains = handle.group.getObjectByName('night-mountains');
    const moon = handle.group.getObjectByName('night-crescent-moon');
    const observatory = handle.group.getObjectByName('night-observatory');
    const warmWindow = handle.group.getObjectByName('observatory-warm-window') as THREE.Mesh;

    expect(mountains!.children.length).toBeGreaterThanOrEqual(8);
    expect(moon).toBeDefined();
    expect(observatory).toBeDefined();
    expect(warmWindow).toBeDefined();

    const moonMesh = moon!.children[0] as THREE.Mesh;
    const moonMat = moonMesh.material as THREE.MeshBasicMaterial;
    expect(moonMat.fog).toBe(false);

    handle.update(2.0, 0.1);
    handle.dispose();
  });
});

describe('AmbientVfx3D (Onda 3)', () => {
  it('usa pool fixo (22 em high, 10 em low) sem criar novos materiais ao trocar tema ou atualizar', () => {
    const scene = new THREE.Scene();
    const vfx = new AmbientVfx3D(scene, 'high');

    const initialMaterials = collectMaterials(vfx.getRoot());

    const themes: LevelTheme[] = ['meadow', 'park', 'beach', 'night'];
    for (const theme of themes) {
      vfx.configureForLevel(theme, [2, 0, 3], 10);
      expect(vfx.getAmbientActiveCount()).toBe(22);
      vfx.update(1.5, 0.016);
      vfx.update(3.0, 0.016);
    }

    // Troca para qualidade low reduz partículas ativas para 10 sem recriar materiais
    vfx.setQuality('low');
    expect(vfx.getAmbientActiveCount()).toBe(10);

    // Volta para high restaura 22 partículas
    vfx.setQuality('high');
    expect(vfx.getAmbientActiveCount()).toBe(22);

    const afterMaterials = collectMaterials(vfx.getRoot());
    expect(afterMaterials.size).toBe(initialMaterials.size);
    for (const mat of afterMaterials) {
      expect(initialMaterials.has(mat)).toBe(true);
    }

    vfx.dispose();
    expect(scene.children).not.toContain(vfx.getRoot());
  });

  it('noite configura vagalumes amarelo-esverdeados brilhantes que pulsam em update()', () => {
    const scene = new THREE.Scene();
    const vfx = new AmbientVfx3D(scene, 'high');

    vfx.configureForLevel('night', [0, 0, 0], 10);
    const ambientGroup = vfx.getRoot().getObjectByName('ambient-biome-particles')!;
    const firstFirefly = ambientGroup.children[0] as THREE.Mesh;
    const mat = firstFirefly.material as THREE.MeshBasicMaterial;

    expect(mat.blending).toBe(THREE.AdditiveBlending);
    expect(['d9ff66', 'ffe066', 'c4ff4d', 'f4ff80']).toContain(mat.color.getHexString());

    vfx.update(0.2, 0.016);
    const opA = mat.opacity;
    vfx.update(1.6, 0.016);
    const opB = mat.opacity;
    expect(opA).not.toBeCloseTo(opB, 3);

    vfx.dispose();
  });

  it('spawnPawPrint usa pool circular de 18 decalques 0.18x0.18 com polygonOffset e fade-out em 3.5s', () => {
    const scene = new THREE.Scene();
    const vfx = new AmbientVfx3D(scene, 'high');
    vfx.configureForLevel('beach', [0, 0, 0], 10);

    // Spawna 22 pegadas -> pool circular limita a 18 ativas
    for (let i = 0; i < 22; i++) {
      vfx.spawnPawPrint(i * 0.4, 0, 0, 90, '#8d6e3f');
    }
    expect(vfx.getActivePawPrintCount()).toBe(18);

    const pawGroup = vfx.getRoot().getObjectByName('ambient-paw-prints')!;
    const pawMesh = pawGroup.children[0] as THREE.Mesh;
    const pawGeo = pawMesh.geometry as THREE.PlaneGeometry;
    const pawMat = pawMesh.material as THREE.MeshBasicMaterial;

    expect(pawGeo).toBeInstanceOf(THREE.PlaneGeometry);
    expect(pawGeo.parameters.width).toBeCloseTo(0.18);
    expect(pawGeo.parameters.height).toBeCloseTo(0.18);
    expect(pawMat.depthWrite).toBe(false);
    expect(pawMat.polygonOffset).toBe(true);
    expect(pawMat.map).toBeInstanceOf(THREE.Texture);

    const startOpacity = pawMat.opacity;
    expect(startOpacity).toBeGreaterThan(0.3);

    // Após ~2.0s (em passos válidos de dt) deve ter feito fade parcial
    for (let step = 0; step < 10; step++) {
      vfx.update(step * 0.2, 0.2);
    }
    expect(pawMat.opacity).toBeLessThan(startOpacity);
    expect(vfx.getActivePawPrintCount()).toBe(18);

    // Após passar de 3.5s todas expiram suavemente
    for (let step = 0; step < 10; step++) {
      vfx.update(2.0 + step * 0.2, 0.2);
    }
    expect(vfx.getActivePawPrintCount()).toBe(0);
    expect(pawMesh.visible).toBe(false);

    vfx.dispose();
  });

  it('spawnTurboSpark usa pool leve de 14 faíscas atrás do gatinho e clear() limpa efeitos transitórios', () => {
    const scene = new THREE.Scene();
    const vfx = new AmbientVfx3D(scene, 'high');
    vfx.configureForLevel('meadow', [0, 0, 0], 10);

    // Spawna 20 faíscas -> pool limita a 14
    for (let i = 0; i < 20; i++) {
      vfx.spawnTurboSpark(0, 0, 0, 0); // olhando para Norte (-Z) -> faíscas vão para +Z (atrás)
    }
    expect(vfx.getActiveTurboSparkCount()).toBe(14);

    const turboGroup = vfx.getRoot().getObjectByName('ambient-turbo-sparks')!;
    const firstSpark = turboGroup.children[0] as THREE.Mesh;
    const zBefore = firstSpark.position.z;
    expect(zBefore).toBeGreaterThan(0); // nasce atrás do gatinho (+Z)

    vfx.update(0.1, 0.1);
    expect(firstSpark.position.z).toBeGreaterThan(zBefore);

    // clear() limpa pegadas e faíscas imediatamente
    vfx.spawnPawPrint(1, 0, 1, 0);
    expect(vfx.getActivePawPrintCount()).toBe(1);
    vfx.clear();
    expect(vfx.getActivePawPrintCount()).toBe(0);
    expect(vfx.getActiveTurboSparkCount()).toBe(0);

    vfx.dispose();
  });
});

describe('ParticleEffects.spawnFireworkBurst (Onda 3)', () => {
  it('emite estrelas e faíscas radiais coloridas sem mutar origin e preserva cache de geometrias', () => {
    const scene = new THREE.Scene();
    const effects = new ParticleEffects(scene);
    const origin = new THREE.Vector3(2, 2.5, -1);

    effects.spawnFireworkBurst(origin);
    expect(origin.x).toBe(2);
    expect(origin.y).toBe(2.5);
    expect(origin.z).toBe(-1);

    const spawnedCount = effects.getActiveCount();
    expect(spawnedCount).toBeGreaterThanOrEqual(16);

    const group = scene.children[0] as THREE.Group;
    const firstMesh = group.children[0] as THREE.Mesh;
    const sharedGeo = firstMesh.geometry;
    const geoDisposeSpy = vi.spyOn(sharedGeo, 'dispose');

    effects.update(0.2);
    expect(firstMesh.position.distanceTo(origin)).toBeGreaterThan(0.15);

    // Expira completamente sem descartar a geometria compartilhada
    effects.update(1.5);
    expect(effects.getActiveCount()).toBe(0);
    expect(geoDisposeSpy).not.toHaveBeenCalled();

    // Só descarta geometria no dispose()
    effects.dispose();
    expect(geoDisposeSpy).toHaveBeenCalledTimes(1);
  });
});
