import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import type { Pose3D, SimulationOutcome } from '../types';
import { Animator3D, easeInOutQuad, shortestAngleDeltaDeg } from './Animator3D';
import { CAT_PAW_BASE_Y, CharacterRig } from './CharacterRig';
import { GuardDogRig } from './GuardDogRig';
import { ParticleEffects } from './ParticleEffects';
import { TrailRenderer3D } from './TrailRenderer3D';

function makeOutcome(overrides: Partial<SimulationOutcome>): SimulationOutcome {
  const defaultPose: Pose3D = { x: 0, y: 0, z: 0, yawDeg: 0 };
  return {
    action: 'MOVE_FORWARD',
    blockId: 'b1',
    fromPose: defaultPose,
    toPose: { x: 0, y: 0, z: -1, yawDeg: 0 },
    status: 'SUCCESS',
    fatal: false,
    ...overrides,
  };
}

describe('Animator3D helpers (Etapa 2.4)', () => {
  it('calcula menor delta angular evitando giros de 270 graus', () => {
    expect(shortestAngleDeltaDeg(0, 90)).toBe(90);
    expect(shortestAngleDeltaDeg(0, 270)).toBe(-90);
    expect(shortestAngleDeltaDeg(270, 0)).toBe(90);
    expect(shortestAngleDeltaDeg(90, 90)).toBe(0);
  });

  it('easeInOutQuad começa em 0, passa por 0.5 e termina em 1', () => {
    expect(easeInOutQuad(0)).toBe(0);
    expect(easeInOutQuad(0.5)).toBe(0.5);
    expect(easeInOutQuad(1)).toBe(1);
  });
});

describe('Animator3D transições suaves (Observação A) e Onda 1', () => {
  it('mantém crouchProgress === 1 durante todo o segundo bloco HIDE em sequência (nunca cai para 0)', async () => {
    const scene = new THREE.Scene();
    const rig = new CharacterRig();
    const particles = new ParticleEffects(scene);
    const animator = new Animator3D();
    const ac = new AbortController();

    const hideOutcome = makeOutcome({
      action: 'HIDE',
      status: 'HIDING',
      fromPose: { x: 1, y: 0, z: 1, yawDeg: 0 },
      toPose: { x: 1, y: 0, z: 1, yawDeg: 0 },
    });

    // Primeiro bloco HIDE: agacha suavemente de 0 → 1
    const firstPromise = animator.playAction(rig, hideOutcome, 1, ac.signal, particles);
    for (let i = 0; i < 20; i++) {
      animator.update(0.02);
    }
    await firstPromise;
    expect(rig.getCrouchProgress()).toBe(1);
    expect(rig.isHiding()).toBe(true);

    // Simula alguns frames de idle entre blocos
    rig.updateIdle(0.1, 0.016);
    expect(rig.getCrouchProgress()).toBe(1);

    // Segundo bloco HIDE: deve permanecer em crouchProgress === 1 em TODOS os frames e espiar pros lados
    const secondPromise = animator.playAction(rig, hideOutcome, 1, ac.signal, particles);
    let maxHeadPeek = 0;
    for (let i = 0; i < 20; i++) {
      animator.update(0.02);
      expect(rig.getCrouchProgress()).toBe(1);
      maxHeadPeek = Math.max(maxHeadPeek, Math.abs(rig.headGroup.rotation.y));
    }
    await secondPromise;

    expect(maxHeadPeek).toBeGreaterThan(0.15);
    expect(rig.getCrouchProgress()).toBe(1);
    expect(rig.isHiding()).toBe(true);
    expect(rig.headGroup.rotation.y).toBeCloseTo(0, 5);
    particles.dispose();
  });

  it('interpola suavemente crouchProgress de ~1 até 0 quando HIDE é seguido de MOVE_FORWARD', async () => {
    const scene = new THREE.Scene();
    const rig = new CharacterRig();
    const particles = new ParticleEffects(scene);
    const animator = new Animator3D();
    const ac = new AbortController();

    const hideOutcome = makeOutcome({
      action: 'HIDE',
      status: 'HIDING',
      fromPose: { x: 0, y: 0, z: 0, yawDeg: 0 },
      toPose: { x: 0, y: 0, z: 0, yawDeg: 0 },
    });

    const hidePromise = animator.playAction(rig, hideOutcome, 1, ac.signal, particles);
    animator.update(1.0);
    await hidePromise;
    expect(rig.getCrouchProgress()).toBe(1);

    const moveOutcome = makeOutcome({
      action: 'MOVE_FORWARD',
      status: 'SUCCESS',
      fromPose: { x: 0, y: 0, z: 0, yawDeg: 0 },
      toPose: { x: 0, y: 0, z: -1, yawDeg: 0 },
    });

    const trailProgressCalls: number[] = [];
    const onFootstep = vi.fn();

    const movePromise = animator.playAction(rig, moveOutcome, 1, ac.signal, particles, {
      onTrailProgress: (_from, _to, p) => trailProgressCalls.push(p),
      onFootstep,
    });

    // Logo no início (~5% do tween de 0.38s), ainda deve estar bem próximo de 1 (sem snap para 0!)
    animator.update(0.019);
    const earlyCrouch = rig.getCrouchProgress();
    expect(earlyCrouch).toBeGreaterThan(0.85);
    expect(earlyCrouch).toBeLessThan(1);

    // No meio da janela de levantar (~14% do tween), deve estar intermediário (~0.5)
    animator.update(0.034);
    const midRiseCrouch = rig.getCrouchProgress();
    expect(midRiseCrouch).toBeGreaterThan(0.15);
    expect(midRiseCrouch).toBeLessThan(0.85);

    // Conclui o restante do movimento
    for (let i = 0; i < 20; i++) {
      animator.update(0.02);
    }
    await movePromise;

    expect(rig.getCrouchProgress()).toBe(0);
    expect(rig.isHiding()).toBe(false);
    expect(rig.bodyGroup.scale.y).toBeCloseTo(1, 5);
    expect(trailProgressCalls.length).toBeGreaterThan(2);
    expect(trailProgressCalls[trailProgressCalls.length - 1]).toBe(1);
    expect(onFootstep).toHaveBeenCalled();
    particles.dispose();
  });

  it('executa pulo em 3 atos com antecipação, stretch no ar, squash no pouso e hooks de salto', async () => {
    const scene = new THREE.Scene();
    const rig = new CharacterRig();
    const particles = new ParticleEffects(scene);
    const animator = new Animator3D();
    const ac = new AbortController();

    const onJumpTakeoff = vi.fn();
    const onJumpLand = vi.fn();
    const onTrailSegment = vi.fn();
    const onTrailProgress = vi.fn();
    const getDustColor = vi.fn(() => '#d9b382');

    const jumpOutcome = makeOutcome({
      action: 'JUMP',
      status: 'SUCCESS',
      fromPose: { x: 0, y: 0, z: 0, yawDeg: 0 },
      toPose: { x: 0, y: 0, z: -2, yawDeg: 0 },
    });

    const promise = animator.playAction(rig, jumpOutcome, 1, ac.signal, particles, {
      onJumpTakeoff,
      onJumpLand,
      onTrailSegment,
      onTrailProgress,
      getDustColor,
    });

    // Duração base do JUMP = 0.48s
    // Ato 1 (~10% = 0.048s): agacha antecipando
    animator.update(0.048);
    expect(rig.bodyGroup.scale.y).toBeLessThan(0.95);
    expect(rig.leftEarGroup.rotation.x).toBeGreaterThan(0);

    // Ato 2 subida (~28% = +0.086s → total 0.134s): stretch > 1 e já decolou
    animator.update(0.086);
    expect(onJumpTakeoff).toHaveBeenCalledTimes(1);
    expect(rig.bodyGroup.scale.y).toBeGreaterThan(1.05);
    expect(rig.root.position.y).toBeGreaterThan(0.2);

    // Ato 3 pouso (~88% = +0.288s → total 0.422s): squash de aterrissagem + onJumpLand
    animator.update(0.288);
    expect(onJumpLand).toHaveBeenCalledTimes(1);
    expect(rig.bodyGroup.scale.y).toBeLessThan(0.92);

    // Conclusão (100%): retorna suavemente para scale (1, 1, 1)
    animator.update(0.1);
    await promise;
    expect(rig.bodyGroup.scale.y).toBeCloseTo(1, 5);
    expect(onTrailSegment).toHaveBeenCalledTimes(1);
    expect(onTrailProgress).toHaveBeenCalled();
    expect(getDustColor).toHaveBeenCalled();
    particles.dispose();
  });

  it('dispara spawnStartleBurst em SPOTTED_BY_DOG e camera shake + impact em BUMP_OBSTACLE', async () => {
    const scene = new THREE.Scene();
    const rig = new CharacterRig();
    const particles = new ParticleEffects(scene);
    const animator = new Animator3D();
    const ac = new AbortController();

    const startleSpy = vi.spyOn(particles, 'spawnStartleBurst');
    const bumpStarsSpy = vi.spyOn(particles, 'spawnBumpStars');
    const onActionImpact = vi.fn();
    const onCameraShake = vi.fn();

    const spottedOutcome = makeOutcome({
      action: 'MOVE_FORWARD',
      status: 'SPOTTED_BY_DOG',
      fatal: true,
    });

    const spottedPromise = animator.playAction(rig, spottedOutcome, 1, ac.signal, particles, {
      onActionImpact,
    });
    animator.update(0.6);
    await spottedPromise;

    expect(startleSpy).toHaveBeenCalledTimes(1);
    expect(bumpStarsSpy).not.toHaveBeenCalled();
    expect(onActionImpact).toHaveBeenCalledWith('spotted');

    const bumpOutcome = makeOutcome({
      action: 'MOVE_FORWARD',
      status: 'BUMP_OBSTACLE',
      fatal: false,
    });

    const bumpPromise = animator.playAction(rig, bumpOutcome, 1, ac.signal, particles, {
      onCameraShake,
      onActionImpact,
    });
    animator.update(0.2); // ~42% >= 32%
    expect(onCameraShake).toHaveBeenCalledWith(0.16);
    expect(onActionImpact).toHaveBeenCalledWith('bump');
    expect(bumpStarsSpy).toHaveBeenCalledTimes(1);

    animator.update(0.5);
    await bumpPromise;
    expect(rig.bodyGroup.scale.y).toBeCloseTo(1, 5);
    particles.dispose();
  });

  it('atualiza segmento progressivo em TrailRenderer3D.updateLiveSegment e limpa corretamente', () => {
    const scene = new THREE.Scene();
    const trail = new TrailRenderer3D(scene);
    const from: Pose3D = { x: 0, y: 0, z: 0, yawDeg: 0 };
    const to: Pose3D = { x: 0, y: 0, z: -4, yawDeg: 0 };

    trail.updateLiveSegment('seg-1', from, to, 0.25, '#4da6e8');
    expect(trail.getSegmentCount()).toBe(1);

    const root = scene.children[0] as THREE.Group;
    const strip = root.children[0] as THREE.Mesh;
    expect(strip.scale.z).toBeCloseTo(1.0, 4);

    trail.updateLiveSegment('seg-1', from, to, 1.0, '#4da6e8');
    expect(trail.getSegmentCount()).toBe(1);
    expect(strip.scale.z).toBeCloseTo(4.0, 4);

    trail.clear();
    expect(trail.getSegmentCount()).toBe(0);
    trail.dispose();
  });
});

describe('Onda 2: Expressões Faciais, Rabo Multi-Segmento e Rig Avançado (CharacterRig)', () => {
  it('alterna corretamente todas as expressões em setMood/getMood', () => {
    const rig = new CharacterRig();
    expect(rig.getMood()).toBe('neutral');
    expect(rig.leftEyeGroup.visible).toBe(true);
    expect(rig.dizzyEyesGroup.visible).toBe(false);
    expect(rig.happyEyesGroup.visible).toBe(false);
    expect(rig.leftBrow.visible).toBe(false);
    expect(rig.paws.frontLeft.position.y).toBeCloseTo(CAT_PAW_BASE_Y, 5);

    rig.setMood('determined');
    expect(rig.getMood()).toBe('determined');
    expect(rig.leftBrow.visible).toBe(true);
    expect(rig.rightBrow.visible).toBe(true);
    expect(rig.leftEyeGroup.visible).toBe(true);

    rig.setMood('scared');
    expect(rig.getMood()).toBe('scared');
    expect(rig.leftEyeGroup.scale.x).toBeCloseTo(1.32, 3);
    expect(rig.rightEyeGroup.scale.y).toBeCloseTo(1.32, 3);
    expect(rig.leftEarGroup.rotation.x).toBeGreaterThan(0.3);
    expect(rig.tailGroup.scale.x).toBeCloseTo(1.45, 3);
    expect(rig.tailGroup.scale.z).toBeCloseTo(1.45, 3);

    rig.setMood('dizzy');
    expect(rig.getMood()).toBe('dizzy');
    expect(rig.dizzyEyesGroup.visible).toBe(true);
    expect(rig.leftEyeGroup.visible).toBe(false);
    expect(rig.rightEyeGroup.visible).toBe(false);
    expect(rig.tailGroup.scale.x).toBeCloseTo(1, 3);

    rig.setMood('happy');
    expect(rig.getMood()).toBe('happy');
    expect(rig.happyEyesGroup.visible).toBe(true);
    expect(rig.cheeksGroup.visible).toBe(true);
    expect(rig.leftEyeGroup.visible).toBe(false);
    expect(rig.dizzyEyesGroup.visible).toBe(false);

    rig.setMood('curious');
    expect(rig.getMood()).toBe('curious');
    expect(rig.headGroup.rotation.z).toBeGreaterThan(0.1);
    expect(rig.leftEyeGroup.visible).toBe(true);

    rig.setMood('hint');
    expect(rig.getMood()).toBe('hint');
    expect(rig.cheeksGroup.visible).toBe(true);
    expect(rig.headGroup.rotation.z).toBeGreaterThan(0.05);

    rig.setMood('neutral');
    expect(rig.getMood()).toBe('neutral');
    expect(rig.leftEyeGroup.visible).toBe(true);
    expect(rig.cheeksGroup.visible).toBe(false);
    expect(rig.leftBrow.visible).toBe(false);
  });

  it('encadeia 3 segmentos de rabo com onda senoidal defasada e anima lenço e nudgeHappy', () => {
    const rig = new CharacterRig();
    expect(rig.tailMidGroup.parent).toBe(rig.tailGroup);
    expect(rig.tailTipGroup.parent).toBe(rig.tailMidGroup);

    const t = 0.6;
    rig.updateIdle(t, 0.016);
    expect(rig.tailGroup.rotation.z).toBeCloseTo(Math.sin(t * 4.2) * 0.28, 4);
    expect(rig.tailMidGroup.rotation.z).toBeCloseTo(Math.sin(t * 4.2 - 0.7) * (0.28 * 0.95), 4);
    expect(rig.tailTipGroup.rotation.z).toBeCloseTo(Math.sin(t * 4.2 - 1.4) * (0.28 * 0.9), 4);
    expect(rig.scarfTailGroup.rotation.x).not.toBe(0);

    // Reação feliz ao encaixar bloco (0.42s)
    rig.nudgeHappy();
    expect(rig.isNudgingHappy()).toBe(true);
    rig.updateIdle(0.8, 0.1);
    expect(rig.paws.frontRight.rotation.x).toBeLessThan(-0.15);

    // Após 0.42s totais, timer conclui
    for (let i = 0; i < 6; i++) {
      rig.updateIdle(0.9 + i * 0.1, 0.1);
    }
    expect(rig.isNudgingHappy()).toBe(false);
  });
});

describe('Onda 2: Animações Avançadas, Vitória 360° e playDisappointed (Animator3D)', () => {
  it('integra moods, passo real com rotação no ombro, giro com antecipação de cabeça e esforço em PUSH', async () => {
    const scene = new THREE.Scene();
    const rig = new CharacterRig();
    const particles = new ParticleEffects(scene);
    const animator = new Animator3D();
    const ac = new AbortController();

    // 1. Caminhada: determined durante o movimento, rotação nas patas, retorna para neutral
    const walkPromise = animator.playAction(
      rig,
      makeOutcome({ action: 'MOVE_FORWARD', status: 'SUCCESS' }),
      1,
      ac.signal,
      particles,
    );
    expect(rig.getMood()).toBe('determined');
    animator.update(0.095); // ~25% do ciclo -> pico de sin(2π * 0.25) = 1
    expect(Math.abs(rig.paws.frontLeft.rotation.x)).toBeGreaterThan(0.35);
    expect(rig.paws.frontLeft.rotation.x).toBeCloseTo(-rig.paws.frontRight.rotation.x, 4);
    expect(Math.abs(rig.bodyGroup.rotation.z)).toBeGreaterThan(0.03);
    animator.update(0.5);
    await walkPromise;
    expect(rig.getMood()).toBe('neutral');
    expect(rig.paws.frontLeft.rotation.x).toBeCloseTo(0, 5);

    // 2. Giro TURN_RIGHT: cabeça antecipa nos primeiros 30% + passinhos
    const turnPromise = animator.playAction(
      rig,
      makeOutcome({
        action: 'TURN_RIGHT',
        status: 'SUCCESS',
        fromPose: { x: 0, y: 0, z: 0, yawDeg: 0 },
        toPose: { x: 0, y: 0, z: 0, yawDeg: 90 },
      }),
      1,
      ac.signal,
      particles,
    );
    animator.update(0.08); // 25% de 0.32s
    expect(rig.headGroup.rotation.y).toBeLessThan(-0.15);
    animator.update(0.4);
    await turnPromise;
    expect(rig.headGroup.rotation.y).toBeCloseTo(0, 5);

    // 3. PUSH: mood determined + tronco inclinado em esforço (bodyGroup.rotation.x < 0)
    const pushPromise = animator.playAction(
      rig,
      makeOutcome({ action: 'PUSH', status: 'PUSHED_BOX' }),
      1,
      ac.signal,
      particles,
    );
    expect(rig.getMood()).toBe('determined');
    animator.update(0.21); // 50% de 0.42s
    expect(rig.bodyGroup.rotation.x).toBeLessThan(-0.12);
    animator.update(0.4);
    await pushPromise;
    expect(rig.bodyGroup.rotation.x).toBeCloseTo(0, 5);
    expect(rig.getMood()).toBe('neutral');

    // 4. PICK_ITEM COLLECTED -> happy | WAIT -> curious durante, neutral ao fim
    const pickPromise = animator.playAction(
      rig,
      makeOutcome({
        action: 'PICK_ITEM',
        status: 'COLLECTED',
        collectedItemId: 'fish-1',
        fromPose: { x: 0, y: 0, z: 0, yawDeg: 0 },
        toPose: { x: 0, y: 0, z: 0, yawDeg: 0 },
      }),
      1,
      ac.signal,
      particles,
    );
    expect(rig.getMood()).toBe('happy');
    animator.update(0.6);
    await pickPromise;
    expect(rig.getMood()).toBe('happy');

    const waitPromise = animator.playAction(
      rig,
      makeOutcome({
        action: 'WAIT',
        status: 'WAITED',
        fromPose: { x: 0, y: 0, z: 0, yawDeg: 0 },
        toPose: { x: 0, y: 0, z: 0, yawDeg: 0 },
      }),
      1,
      ac.signal,
      particles,
    );
    expect(rig.getMood()).toBe('curious');
    animator.update(0.6);
    await waitPromise;
    expect(rig.getMood()).toBe('neutral');

    // 5. Falhas e entregas mantêm ou restauram expressões adequadas
    const bumpPromise = animator.playAction(
      rig,
      makeOutcome({ action: 'MOVE_FORWARD', status: 'BUMP_OBSTACLE' }),
      1,
      ac.signal,
      particles,
    );
    expect(rig.getMood()).toBe('dizzy');
    animator.update(0.6);
    await bumpPromise;
    expect(rig.getMood()).toBe('dizzy');
    expect(rig.dizzyEyesGroup.visible).toBe(true);

    const waterPromise = animator.playAction(
      rig,
      makeOutcome({ action: 'MOVE_FORWARD', status: 'FALL_WATER', fatal: true }),
      1,
      ac.signal,
      particles,
    );
    expect(rig.getMood()).toBe('scared');
    animator.update(0.8);
    await waterPromise;
    expect(rig.getMood()).toBe('scared');
    expect(rig.tailGroup.scale.x).toBeCloseTo(1.45, 3);

    const dropPromise = animator.playAction(
      rig,
      makeOutcome({
        action: 'DROP_ITEM',
        status: 'DROPPED',
        dropZoneId: 'zone-1',
        fromPose: { x: 0, y: 0, z: 0, yawDeg: 0 },
        toPose: { x: 0, y: 0, z: 0, yawDeg: 0 },
      }),
      1,
      ac.signal,
      particles,
    );
    expect(rig.getMood()).toBe('happy');
    animator.update(0.6);
    await dropPromise;
    expect(rig.getMood()).toBe('happy');
    expect(rig.happyEyesGroup.visible).toBe(true);

    const wrongDropPromise = animator.playAction(
      rig,
      makeOutcome({
        action: 'DROP_ITEM',
        status: 'WRONG_DROP_TARGET',
        fromPose: { x: 0, y: 0, z: 0, yawDeg: 0 },
        toPose: { x: 0, y: 0, z: 0, yawDeg: 0 },
      }),
      1,
      ac.signal,
      particles,
    );
    expect(rig.getMood()).toBe('curious');
    animator.update(0.6);
    await wrongDropPromise;
    expect(rig.getMood()).toBe('neutral');

    particles.dispose();
  });

  it('reproduz playVictory com giro 360° no ar, patinhas comemorando, mood happy e 2ª onda de confete', async () => {
    const scene = new THREE.Scene();
    const rig = new CharacterRig();
    const particles = new ParticleEffects(scene);
    const animator = new Animator3D();
    const ac = new AbortController();

    const confettiSpy = vi.spyOn(particles, 'spawnVictoryConfetti');
    const burstSpy = vi.spyOn(particles, 'spawnCollectBurst');

    const promise = animator.playVictory(rig, ac.signal, particles);
    expect(rig.getMood()).toBe('happy');
    expect(confettiSpy).toHaveBeenCalledTimes(1);

    // No meio do pulo aéreo (~38% de 1.05s ≈ 0.40s): girando no ar + patinhas erguidas
    animator.update(0.4);
    expect(rig.bodyGroup.position.y).toBeGreaterThan(0.35);
    expect(rig.bodyGroup.rotation.y).toBeGreaterThan(1.0);
    expect(rig.paws.frontLeft.rotation.x).toBeLessThan(-0.7);
    expect(rig.paws.frontRight.rotation.x).toBeLessThan(-0.7);

    // Após rawT >= 0.45 (~0.52s): dispara 2ª onda de confete + estrelas
    animator.update(0.12);
    expect(confettiSpy).toHaveBeenCalledTimes(2);
    expect(burstSpy).toHaveBeenCalledTimes(1);

    // Pouso com squash (~70% ≈ 0.735s)
    animator.update(0.215);
    expect(rig.bodyGroup.scale.y).toBeLessThan(0.95);

    // Conclusão
    animator.update(0.5);
    await promise;
    expect(rig.getMood()).toBe('happy');
    expect(rig.bodyGroup.rotation.y).toBeCloseTo(0, 5);
    expect(rig.bodyGroup.scale.y).toBeCloseTo(1, 5);
    particles.dispose();
  });

  it('reproduz playDisappointed (0.65s) com corpo abaixado, cabeça inclinada 0.22 rad e mood curious', async () => {
    const rig = new CharacterRig();
    const animator = new Animator3D();
    const ac = new AbortController();

    const promise = animator.playDisappointed(rig, ac.signal);
    expect(rig.getMood()).toBe('curious');

    // No meio da animação (0.325s = 50% de 0.65s)
    animator.update(0.325);
    expect(rig.bodyGroup.position.y).toBeLessThan(-0.04);
    expect(rig.leftEarGroup.rotation.x).toBeGreaterThan(0.15);
    expect(rig.headGroup.rotation.z).toBeCloseTo(0.22, 3);

    // Conclusão (total >= 0.65s)
    animator.update(0.35);
    await promise;
    expect(rig.getMood()).toBe('curious');
    expect(rig.headGroup.rotation.z).toBeCloseTo(0.22, 3);
    expect(rig.bodyGroup.scale.y).toBeCloseTo(1, 5);
  });
});

describe('Onda 2: GuardDogRig marchando, latindo e distraído', () => {
  it('salva 4 patas com pivô no topo e anima marcha tanto via setWalkCycle quanto via setWorldPose', () => {
    const dog = new GuardDogRig('dog-1', 1);
    expect(dog.legs).toHaveLength(4);
    expect(dog.barkRings).toHaveLength(2);
    for (const leg of dog.legs) {
      expect(leg.position.y).toBeCloseTo(0.16, 5);
    }

    // Controle explícito via setWalkCycle
    dog.setWalkCycle(Math.PI / 2, true);
    expect(dog.legs[0].rotation.x).toBeGreaterThan(0.4);
    expect(dog.legs[3].rotation.x).toBeGreaterThan(0.4);
    expect(dog.legs[1].rotation.x).toBeLessThan(-0.4);
    expect(dog.legs[2].rotation.x).toBeLessThan(-0.4);

    dog.setWalkCycle(0, false);
    expect(dog.legs[0].rotation.x).toBe(0);

    // Detecção automática de deslocamento via setWorldPose
    dog.setGridPose(0, 0, 0, 0, 1);
    dog.setWorldPose({ x: 0.2, y: 0, z: 0, yawDeg: 0 });
    expect(Math.abs(dog.legs[0].rotation.x)).toBeGreaterThan(0.2);
    expect(dog.legs[0].rotation.x).toBeCloseTo(-dog.legs[1].rotation.x, 4);
    expect(Math.abs(dog.bodyGroup.rotation.z)).toBeGreaterThan(0.02);
  });

  it('anima alerta de latido em setSpotted(true) e estado curioso em setDistracted(true)', () => {
    const dog = new GuardDogRig('dog-2', 1);

    // Estado distraído
    dog.setDistracted(true);
    dog.updateIdle(0.1);
    expect(dog.distractedBadge.visible).toBe(true);
    expect(dog.headGroup.rotation.z).toBeCloseTo(0.22, 1);
    expect(dog.leftEar.rotation.z).toBeGreaterThan(0.4);
    expect(dog.distractedBadge.rotation.y).toBeGreaterThan(0);

    // Estado alerta / latindo
    dog.setSpotted(true);
    expect(dog.leftBrow.visible).toBe(true);
    expect(dog.rightBrow.visible).toBe(true);
    expect(dog.alertBadge.visible).toBe(true);

    let maxHeadPitch = 0;
    let sawRingVisible = false;
    for (let i = 1; i <= 12; i++) {
      dog.updateIdle(0.1 + i * 0.05);
      // Cauda permanece rígida e ereta (sem abanar feliz em Z)
      expect(dog.tailGroup.rotation.z).toBe(0);
      expect(dog.tailGroup.rotation.x).toBeLessThan(-0.2);
      maxHeadPitch = Math.max(maxHeadPitch, Math.abs(dog.headGroup.rotation.x));
      if (dog.barkRings.every((r) => r.visible)) {
        sawRingVisible = true;
      }
    }
    expect(maxHeadPitch).toBeGreaterThan(0.08);
    expect(sawRingVisible).toBe(true);

    // Desativar alerta oculta sobrancelhas e anéis
    dog.setSpotted(false);
    expect(dog.leftBrow.visible).toBe(false);
    expect(dog.barkRings.every((r) => !r.visible)).toBe(true);
  });
});


