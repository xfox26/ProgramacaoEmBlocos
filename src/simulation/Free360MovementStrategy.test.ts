import { describe, expect, it } from 'vitest';
import { ExecutionEngine } from '../engine';
import { validateFree360Level } from '../levels';
import type {
  Free360LevelDefinition,
  IAnimationPlayer,
  Pose3D,
  SimulationOutcome,
} from '../types';
import {
  Free360MovementStrategy,
  WorldSimulation,
  normalizeYawDeg360,
  segmentCircleIntersectT,
  segmentDistanceToPoint,
  yawDegToForwardVector,
  yawDegToRightVector,
} from './index';

function createSampleFree360Level(
  overrides?: Partial<Free360LevelDefinition['world']>,
): Free360LevelDefinition {
  return {
    id: 'g-test-1',
    order: 101,
    blockGroup: 'G',
    missionCode: 'G.1',
    title: 'Teste 360°',
    subtitle: 'Fase de teste para motor contínuo 360°.',
    hint: 'Dica de teste.',
    movementMode: 'free360',
    theme: 'meadow',
    cameraMode: 'third_person',
    world: {
      bounds: { width: 16, depth: 16 },
      start: { x: 0, y: 0, z: 4, yawDeg: 0 },
      goal: { x: 0, z: -2, radius: 1.0 },
      obstacles: [],
      collectibles: [],
      drawTrail: true,
      trailColor: '#ffd43b',
      autoCollect: true,
      ...overrides,
    },
    pedagogy: {
      concept: 'graus_rotacao',
      allowedBlocks: ['andar', 'virar_direita'],
      idealBlockCount: 3,
      requireAllCollectibles: true,
    },
    camera: {
      offset: [0, 8, 8],
      lookAtOffset: [0, 0.5, 0],
    },
  };
}

class MockPlayer implements IAnimationPlayer {
  public readonly played: SimulationOutcome[] = [];
  public lastResetPose: Pose3D | null = null;
  public victoryPlayed = false;

  resetToPose(pose: Pose3D): void {
    this.lastResetPose = pose;
  }

  async playAction(outcome: SimulationOutcome): Promise<void> {
    this.played.push(outcome);
  }

  async playVictory(): Promise<void> {
    this.victoryPlayed = true;
  }
}

describe('Free360MovementStrategy (Etapa 11.1)', () => {
  it('calcula vetores unitários frontal e lateral conforme convenção ADR-008', () => {
    expect(normalizeYawDeg360(-90)).toBe(270);
    expect(normalizeYawDeg360(360)).toBe(0);

    // 0° = Norte (0, -1), direita = Leste (+1, 0)
    expect(yawDegToForwardVector(0).dx).toBeCloseTo(0, 6);
    expect(yawDegToForwardVector(0).dz).toBeCloseTo(-1, 6);
    expect(yawDegToRightVector(0).dx).toBeCloseTo(1, 6);
    expect(yawDegToRightVector(0).dz).toBeCloseTo(0, 6);

    // 90° = Leste (+1, 0), direita = Sul (0, +1)
    expect(yawDegToForwardVector(90).dx).toBeCloseTo(1, 6);
    expect(yawDegToForwardVector(90).dz).toBeCloseTo(0, 6);
    expect(yawDegToRightVector(90).dx).toBeCloseTo(0, 6);
    expect(yawDegToRightVector(90).dz).toBeCloseTo(1, 6);

    // 45° = Nordeste (+√2/2, -√2/2)
    expect(yawDegToForwardVector(45).dx).toBeCloseTo(Math.SQRT1_2, 6);
    expect(yawDegToForwardVector(45).dz).toBeCloseTo(-Math.SQRT1_2, 6);
  });

  it('detecta distância segmento-ponto e interseção segmento-círculo sem tunneling', () => {
    expect(segmentDistanceToPoint(0, 0, 10, 0, 5, 2)).toBeCloseTo(2, 6);
    expect(segmentDistanceToPoint(0, 0, 10, 0, -3, 0)).toBeCloseTo(3, 6);

    const hitT = segmentCircleIntersectT(0, 0, 10, 0, 5, 0, 1);
    expect(hitT).not.toBeNull();
    expect(hitT!).toBeCloseTo(0.4, 5);

    expect(segmentCircleIntersectT(0, 0, 10, 0, 5, 3, 1)).toBeNull();
  });

  it('move para frente, ré e strafe lateral preservando yawDeg durante o strafing', () => {
    const level = createSampleFree360Level({
      start: { x: 0, y: 0, z: 0, yawDeg: 0 },
    });
    const strategy = new Free360MovementStrategy(level);

    // Anda 3 para Norte -> (0, -3)
    const fwd = strategy.applyAction({ type: 'MOVE_FORWARD', blockId: 'b1', amount: 3 });
    expect(fwd.status).toBe('SUCCESS');
    expect(fwd.toPose.x).toBeCloseTo(0, 5);
    expect(fwd.toPose.z).toBeCloseTo(-3, 5);
    expect(fwd.toPose.yawDeg).toBe(0);

    // Strafe à direita 2 -> (+2, -3) ainda olhando para 0°!
    const right = strategy.applyAction({ type: 'STRAFE_RIGHT', blockId: 'b2', amount: 2 });
    expect(right.status).toBe('SUCCESS');
    expect(right.toPose.x).toBeCloseTo(2, 5);
    expect(right.toPose.z).toBeCloseTo(-3, 5);
    expect(right.toPose.yawDeg).toBe(0);

    // Strafe à esquerda 1 -> (+1, -3), yawDeg = 0°
    const left = strategy.applyAction({ type: 'STRAFE_LEFT', blockId: 'b3', amount: 1 });
    expect(left.status).toBe('SUCCESS');
    expect(left.toPose.x).toBeCloseTo(1, 5);
    expect(left.toPose.z).toBeCloseTo(-3, 5);
    expect(left.toPose.yawDeg).toBe(0);

    // Anda para trás 2 -> (+1, -1), yawDeg = 0°
    const back = strategy.applyAction({ type: 'MOVE_BACKWARD', blockId: 'b4', amount: 2 });
    expect(back.status).toBe('SUCCESS');
    expect(back.toPose.x).toBeCloseTo(1, 5);
    expect(back.toPose.z).toBeCloseTo(-1, 5);
    expect(back.toPose.yawDeg).toBe(0);
  });

  it('fecha um triângulo equilátero com giros exatos de 120° e estrela de 5 pontas com 144°', () => {
    const level = createSampleFree360Level({
      start: { x: 0, y: 0, z: 0, yawDeg: 0 },
    });
    const strategy = new Free360MovementStrategy(level);

    for (let i = 0; i < 3; i++) {
      strategy.applyAction({ type: 'MOVE_FORWARD', blockId: `m${i}`, amount: 3 });
      strategy.applyAction({ type: 'TURN_RIGHT', blockId: `t${i}`, angleDeg: 120 });
    }
    const afterTri = strategy.getCurrentPose();
    expect(afterTri.x).toBeCloseTo(0, 4);
    expect(afterTri.z).toBeCloseTo(0, 4);
    expect(afterTri.yawDeg).toBeCloseTo(0, 4);

    // Estrela de 5 pontas: 5 × 144° = 720° -> volta à origem e 0°
    for (let i = 0; i < 5; i++) {
      strategy.applyAction({ type: 'MOVE_FORWARD', blockId: `sm${i}`, amount: 4 });
      strategy.applyAction({ type: 'TURN_RIGHT', blockId: `st${i}`, angleDeg: 144 });
    }
    const afterStar = strategy.getCurrentPose();
    expect(afterStar.x).toBeCloseTo(0, 4);
    expect(afterStar.z).toBeCloseTo(0, 4);
    expect(afterStar.yawDeg).toBeCloseTo(0, 4);
  });

  it('impede atravessar obstáculos em movimentos longos e respeita os limites da cerca', () => {
    const level = createSampleFree360Level({
      bounds: { width: 10, depth: 10 },
      start: { x: 0, y: 0, z: 3, yawDeg: 0 },
      obstacles: [{ id: 'rock-1', visual: 'rock', x: 0, z: 0, radius: 0.6 }],
    });
    const strategy = new Free360MovementStrategy(level);

    // Movimento longo de 6 unidades tenta atravessar a rocha em (0, 0)
    const bump = strategy.applyAction({ type: 'MOVE_FORWARD', blockId: 'b1', amount: 6 });
    expect(bump.status).toBe('BUMP_OBSTACLE');
    expect(bump.fatal).toBe(true);
    expect(strategy.getCurrentPose().z).toBeCloseTo(3, 5);

    // Movimento para fora da cerca (bounds 10 -> limite ±5)
    strategy.applyAction({ type: 'TURN_RIGHT', blockId: 'b2', angleDeg: 90 });
    const fence = strategy.applyAction({ type: 'MOVE_FORWARD', blockId: 'b3', amount: 8 });
    expect(fence.status).toBe('BUMP_OBSTACLE');
    expect(fence.fatal).toBe(true);
    expect(fence.messagePtBr).toContain('cerca');
  });

  it('permite pular sobre obstáculo baixo (jumpable: true), mas bloqueia obstáculo alto ou pouso em cima', () => {
    const level = createSampleFree360Level({
      start: { x: 0, y: 0, z: 3, yawDeg: 0 },
      obstacles: [
        { id: 'log-1', visual: 'log', x: 0, z: 1.5, radius: 0.5, jumpable: true },
        { id: 'tree-1', visual: 'tree', x: 0, z: -2.5, radius: 0.6, jumpable: false },
      ],
    });
    const strategy = new Free360MovementStrategy(level);

    // Andar bate no tronco baixo
    const walkHit = strategy.applyAction({ type: 'MOVE_FORWARD', blockId: 'b1', amount: 3 });
    expect(walkHit.status).toBe('BUMP_OBSTACLE');
    expect(walkHit.messagePtBr).toContain('Pular');

    // Pular 1.5 pousa em cima do tronco -> bloqueado
    const badJump = strategy.applyAction({ type: 'JUMP', blockId: 'b2', amount: 1.5 });
    expect(badJump.status).toBe('BUMP_OBSTACLE');

    // Pular 3.0 limpa o tronco e pousa em z = 0
    const goodJump = strategy.applyAction({ type: 'JUMP', blockId: 'b3', amount: 3 });
    expect(goodJump.status).toBe('SUCCESS');
    expect(goodJump.toPose.z).toBeCloseTo(0, 5);

    // Pular 4.0 em direção à árvore alta -> bloqueado
    const tallHit = strategy.applyAction({ type: 'JUMP', blockId: 'b4', amount: 4 });
    expect(tallHit.status).toBe('BUMP_OBSTACLE');
    expect(tallHit.messagePtBr).toContain('alto demais');
  });

  it('suporta autoCollect ao passar perto de itens e coleta explícita quando autoCollect=false', () => {
    const autoLevel = createSampleFree360Level({
      start: { x: 0, y: 0, z: 4, yawDeg: 0 },
      goal: { x: 0, z: -4, radius: 1.0 },
      autoCollect: true,
      collectibles: [
        { id: 'star-1', visual: 'star', x: 0, z: 2, radius: 0.6 },
        { id: 'star-2', visual: 'star', x: 0, z: 0, radius: 0.6 },
      ],
    });
    const autoSim = new Free360MovementStrategy(autoLevel);
    const sweep = autoSim.applyAction({ type: 'MOVE_FORWARD', blockId: 'b1', amount: 8 });
    expect(sweep.status).toBe('COLLECTED');
    expect(sweep.collectedItemIds).toEqual(['star-1', 'star-2']);
    expect(autoSim.isGoalReached(true).reached).toBe(true);

    const manualLevel = createSampleFree360Level({
      start: { x: 0, y: 0, z: 2, yawDeg: 0 },
      goal: { x: 0, z: 0, radius: 1.0 },
      autoCollect: false,
      collectibles: [{ id: 'fish-1', visual: 'fish', x: 0, z: 0, radius: 0.7 }],
    });
    const manualSim = new Free360MovementStrategy(manualLevel);
    const moveToFish = manualSim.applyAction({ type: 'MOVE_FORWARD', blockId: 'b1', amount: 2 });
    expect(moveToFish.status).toBe('SUCCESS');
    expect(manualSim.checkSensor('HAS_ITEM_HERE')).toBe(true);
    expect(manualSim.isGoalReached(true).reached).toBe(false);

    const pick = manualSim.applyAction({ type: 'PICK_ITEM', blockId: 'b2' });
    expect(pick.status).toBe('COLLECTED');
    expect(pick.collectedItemId).toBe('fish-1');
    expect(manualSim.checkSensor('HAS_ITEM_HERE')).toBe(false);
    expect(manualSim.isGoalReached(true).reached).toBe(true);
  });

  it('avalia corretamente sensores OBSTACLE_AHEAD, PATH_CLEAR e AT_GOAL', () => {
    const level = createSampleFree360Level({
      start: { x: 0, y: 0, z: 2, yawDeg: 0 },
      goal: { x: 2, z: 2, radius: 0.9 },
      obstacles: [{ id: 'bush-1', visual: 'bush', x: 0, z: 0.8, radius: 0.5 }],
    });
    const strategy = new Free360MovementStrategy(level);

    expect(strategy.checkSensor('OBSTACLE_AHEAD')).toBe(true);
    expect(strategy.checkSensor('PATH_CLEAR')).toBe(false);
    expect(strategy.checkSensor('AT_GOAL')).toBe(false);

    strategy.applyAction({ type: 'TURN_RIGHT', blockId: 'b1', angleDeg: 90 });
    expect(strategy.checkSensor('OBSTACLE_AHEAD')).toBe(false);
    expect(strategy.checkSensor('PATH_CLEAR')).toBe(true);

    strategy.applyAction({ type: 'MOVE_FORWARD', blockId: 'b2', amount: 2 });
    expect(strategy.checkSensor('AT_GOAL')).toBe(true);
  });

  it('integra WorldSimulation + ExecutionEngine com parâmetros amount e angleDeg', async () => {
    const level = createSampleFree360Level({
      start: { x: 0, y: 0, z: 0, yawDeg: 0 },
      goal: { x: 3, z: -3, radius: 1.0 },
      collectibles: [{ id: 's1', visual: 'star', x: 0, z: -3, radius: 0.7 }],
    });
    validateFree360Level(level);

    const sim = new WorldSimulation(level);
    const player = new MockPlayer();
    let passed = false;
    const engine = new ExecutionEngine({
      simulation: sim,
      player,
      callbacks: {
        onStatusChange: () => {},
        onHighlight: () => {},
        onOutcome: () => {},
        onComplete: (result) => {
          passed = result.passed;
        },
        onError: () => {},
      },
    });

    await engine.run({
      jsCode: `
        await api.exec('MOVE_FORWARD', 'b1', { amount: 3 });
        await api.exec('TURN_RIGHT', 'b2', { angleDeg: 90 });
        await api.exec('MOVE_FORWARD', 'b3', { amount: 3 });
      `,
      pythonProjection: { lines: [], blockToLines: new Map() },
      blocksUsed: 3,
      mode: 'RUN',
    });

    expect(passed).toBe(true);
    expect(player.victoryPlayed).toBe(true);
    expect(player.played).toHaveLength(3);
    expect(sim.getCollectedIds()).toEqual(['s1']);
  });
});
