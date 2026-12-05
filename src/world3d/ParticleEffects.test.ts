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
});
