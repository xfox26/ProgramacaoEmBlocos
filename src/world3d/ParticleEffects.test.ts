import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { ParticleEffects } from './ParticleEffects';

describe('ParticleEffects (Etapa 10.5.1)', () => {
  it('reutiliza geometrias em cache sem descartá-las enquanto partículas expiram e limpa ao chamar dispose()', () => {
    const scene = new THREE.Scene();
    const effects = new ParticleEffects(scene);

    effects.spawnCollectBurst(new THREE.Vector3(0, 0, 0));
    expect(effects.getActiveCount()).toBe(10);

    const group = scene.children[0] as THREE.Group;
    const sharedGeo = (group.children[0] as THREE.Mesh).geometry;
    const disposeSpy = vi.spyOn(sharedGeo, 'dispose');

    // Expira todas as partículas
    effects.update(1.0);
    expect(effects.getActiveCount()).toBe(0);
    // Geometria em cache NÃO deve ser descartada ao expirar partículas
    expect(disposeSpy).not.toHaveBeenCalled();

    // Pode spawnar novamente reutilizando a mesma geometria intacta
    effects.spawnCollectBurst(new THREE.Vector3(1, 0, 1));
    expect(effects.getActiveCount()).toBe(10);

    // Só descarta geometria em dispose()
    effects.dispose();
    expect(effects.getActiveCount()).toBe(0);
    expect(disposeSpy).toHaveBeenCalledTimes(1);
  });

  it('mantém velocidade vertical correta em spawnBumpStars clonando orbitCenter por estrela', () => {
    const scene = new THREE.Scene();
    const effects = new ParticleEffects(scene);

    effects.spawnBumpStars(new THREE.Vector3(0, 0, 0));
    expect(effects.getActiveCount()).toBe(4);

    // Após 0.5s com velocity.y = 0.12, cada estrela deve subir 0.06 (0.78 + 0.06 = 0.84), não 4x (0.24)
    effects.update(0.5);
    const group = scene.children[0] as THREE.Group;
    for (const child of group.children) {
      expect(child.position.y).toBeCloseTo(0.84, 4);
    }

    effects.dispose();
  });

  it('expande 3 anéis sonoros concêntricos em spawnMeowWave e cria poeira tátil em spawnDustPuff (V-07)', () => {
    const scene = new THREE.Scene();
    const effects = new ParticleEffects(scene);

    effects.spawnMeowWave(new THREE.Vector3(0, 0, 0));
    expect(effects.getActiveCount()).toBe(3);

    const group = scene.children[0] as THREE.Group;
    const firstRing = group.children[0] as THREE.Mesh;
    const initialScale = firstRing.scale.x;

    effects.update(0.25);
    expect(firstRing.scale.x).toBeGreaterThan(initialScale);

    effects.spawnDustPuff(new THREE.Vector3(1, 0, 1));
    expect(effects.getActiveCount()).toBe(8);

    effects.dispose();
  });

  it('cria 2 anéis de onda concêntricos (RingGeometry) e gotículas em spawnWaterSplash', () => {
    const scene = new THREE.Scene();
    const effects = new ParticleEffects(scene);

    effects.spawnWaterSplash(new THREE.Vector3(2, 0, 3));
    // 2 anéis concêntricos + 12 gotículas em arco
    expect(effects.getActiveCount()).toBe(14);

    const group = scene.children[0] as THREE.Group;
    const rings = group.children.filter(
      (child) => child instanceof THREE.Mesh && child.geometry instanceof THREE.RingGeometry,
    ) as THREE.Mesh[];
    expect(rings).toHaveLength(2);

    const initialScale0 = rings[0]!.scale.x;
    const initialScale1 = rings[1]!.scale.x;

    effects.update(0.2);
    expect(rings[0]!.scale.x).toBeGreaterThan(initialScale0);
    expect(rings[1]!.scale.x).toBeGreaterThan(initialScale1);

    // Expira tudo sem erros
    effects.update(1.0);
    expect(effects.getActiveCount()).toBe(0);
    effects.dispose();
  });

  it('cria raios radiais amarelos/brancos em spawnStartleBurst e aceita cor/contagem opcionais', () => {
    const scene = new THREE.Scene();
    const effects = new ParticleEffects(scene);

    effects.spawnStartleBurst(new THREE.Vector3(0, 0, 0));
    expect(effects.getActiveCount()).toBe(8);

    const group = scene.children[0] as THREE.Group;
    const firstRay = group.children[0] as THREE.Mesh;
    const startDist = firstRay.position.distanceTo(new THREE.Vector3(0, 0.52, 0));

    effects.update(0.15);
    const laterDist = firstRay.position.distanceTo(new THREE.Vector3(0, 0.52, 0));
    expect(laterDist).toBeGreaterThan(startDist);

    effects.update(0.5);
    expect(effects.getActiveCount()).toBe(0);

    // Parâmetros opcionais de cor e contagem
    effects.spawnCollectBurst(new THREE.Vector3(0, 0, 0), '#4da6e8');
    expect(effects.getActiveCount()).toBe(10);
    effects.spawnDustPuff(new THREE.Vector3(0, 0, 0), '#d9b382', 3);
    expect(effects.getActiveCount()).toBe(13);

    effects.clear();
    effects.spawnVictoryConfetti(new THREE.Vector3(0, 0, 0));
    expect(effects.getActiveCount()).toBe(24);
    effects.update(0.3);
    expect(effects.getActiveCount()).toBe(24);
    effects.update(2.0);
    expect(effects.getActiveCount()).toBe(0);

    effects.dispose();
  });
});

