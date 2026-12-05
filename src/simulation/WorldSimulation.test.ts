import { describe, expect, it } from 'vitest';
import type { GridLevelDefinition } from '../types';
import { WorldSimulation } from './WorldSimulation';

function createTestLevel(overrides?: Partial<GridLevelDefinition>): GridLevelDefinition {
  return {
    id: 'test-level',
    order: 1,
    title: 'Fase Teste',
    subtitle: 'Testando regras da grade',
    hint: 'Use os blocos certos.',
    movementMode: 'grid',
    theme: 'meadow',
    pedagogy: {
      concept: 'teste',
      allowedBlocks: ['andar', 'virar_esquerda', 'virar_direita', 'pular', 'pegar'],
      idealBlockCount: 5,
      requireAllCollectibles: true,
    },
    world: {
      tileSize: 1,
      elevationStep: 0.5,
      legend: {
        '.': { type: 'void' },
        W: { type: 'water', visual: 'water' },
        G: { type: 'ground', height: 0, visual: 'grass' },
        H: { type: 'ground', height: 1, visual: 'grass' },
        P: { type: 'low_obstacle', height: 0, visual: 'puddle', jumpable: true },
        T: { type: 'obstacle', height: 0, visual: 'tree' },
      },
      map: [
        '.WWWWW.',
        'WTGGGTW',
        'WGGPGHW',
        'WGGGGGW',
        'WWWWWWW',
      ],
      start: { x: 1, z: 2, yawDeg: 90 },
      goal: { x: 5, z: 2 },
      collectibles: [{ id: 'fish-1', x: 4, z: 2, visual: 'fish' }],
    },
    camera: {
      offset: [0, 7.5, 7.5],
      lookAtOffset: [0, 0, 0],
    },
    ...overrides,
  };
}

describe('WorldSimulation & GridMovementStrategy (Etapa 3.1)', () => {
  it('anda nas 4 direções cardeais respeitando yawDeg (ADR-008)', () => {
    const sim = new WorldSimulation(createTestLevel());
    expect(sim.getCurrentPose()).toEqual({ x: 1, y: 0, z: 2, yawDeg: 90 });

    // Leste (+X)
    const step1 = sim.applyAction({ type: 'MOVE_FORWARD', blockId: 'b1' });
    expect(step1.fatal).toBe(false);
    expect(sim.getCurrentPose()).toEqual({ x: 2, y: 0, z: 2, yawDeg: 90 });

    // Vira direita -> Sul (+Z)
    sim.applyAction({ type: 'TURN_RIGHT', blockId: 'b2' });
    expect(sim.getCurrentPose().yawDeg).toBe(180);
    sim.applyAction({ type: 'MOVE_FORWARD', blockId: 'b3' });
    expect(sim.getCurrentPose()).toEqual({ x: 2, y: 0, z: 3, yawDeg: 180 });

    // Vira direita -> Oeste (-X)
    sim.applyAction({ type: 'TURN_RIGHT', blockId: 'b4' });
    expect(sim.getCurrentPose().yawDeg).toBe(270);
    sim.applyAction({ type: 'MOVE_FORWARD', blockId: 'b5' });
    expect(sim.getCurrentPose()).toEqual({ x: 1, y: 0, z: 3, yawDeg: 270 });

    // Vira direita -> Norte (-Z)
    sim.applyAction({ type: 'TURN_RIGHT', blockId: 'b6' });
    expect(sim.getCurrentPose().yawDeg).toBe(0);
    sim.applyAction({ type: 'MOVE_FORWARD', blockId: 'b7' });
    expect(sim.getCurrentPose()).toEqual({ x: 1, y: 0, z: 2, yawDeg: 0 });
  });

  it('vira à esquerda fazendo wrap de 0° para 270°', () => {
    const level = createTestLevel();
    level.world.start.yawDeg = 0;
    const sim = new WorldSimulation(level);

    sim.applyAction({ type: 'TURN_LEFT', blockId: 'b1' });
    expect(sim.getCurrentPose().yawDeg).toBe(270);
  });

  it('detecta colisão com árvore, poça sem pular e queda na água/abismo', () => {
    const sim = new WorldSimulation(createTestLevel());

    // Virar para Oeste -> água em (0, 2)
    sim.applyAction({ type: 'TURN_LEFT', blockId: 'b1' });
    sim.applyAction({ type: 'TURN_LEFT', blockId: 'b2' });
    const waterFall = sim.applyAction({ type: 'MOVE_FORWARD', blockId: 'b3' });
    expect(waterFall.status).toBe('FALL_WATER');
    expect(waterFall.fatal).toBe(true);

    // Resetar e bater na árvore em (1, 1)
    sim.reset();
    sim.applyAction({ type: 'TURN_LEFT', blockId: 'b4' }); // Norte (0°)
    const treeBump = sim.applyAction({ type: 'MOVE_FORWARD', blockId: 'b5' });
    expect(treeBump.status).toBe('BUMP_OBSTACLE');
    expect(treeBump.fatal).toBe(true);
    expect(sim.getCurrentPose()).toEqual({ x: 1, y: 0, z: 2, yawDeg: 0 });

    // Resetar e andar para a poça em (3, 2) sem pular
    sim.reset();
    sim.applyAction({ type: 'MOVE_FORWARD', blockId: 'b6' }); // (2, 2)
    const puddleBump = sim.applyAction({ type: 'MOVE_FORWARD', blockId: 'b7' });
    expect(puddleBump.status).toBe('BUMP_OBSTACLE');
    expect(puddleBump.fatal).toBe(true);
  });

  it('permite pular poça (+2), subir degrau (+1) e dá pulo alegre no plano', () => {
    const sim = new WorldSimulation(createTestLevel());

    // Pulo no plano: (1,2) -> (2,2)
    const flatJump = sim.applyAction({ type: 'JUMP', blockId: 'b1' });
    expect(flatJump.fatal).toBe(false);
    expect(sim.getCurrentPose()).toEqual({ x: 2, y: 0, z: 2, yawDeg: 90 });

    // Pular a poça (3,2) -> cai em (4,2)
    const puddleJump = sim.applyAction({ type: 'JUMP', blockId: 'b2' });
    expect(puddleJump.fatal).toBe(false);
    expect(sim.getCurrentPose()).toEqual({ x: 4, y: 0, z: 2, yawDeg: 90 });

    // Andar para degrau alto (5,2) sem pular falha
    const stepBump = sim.applyAction({ type: 'MOVE_FORWARD', blockId: 'b3' });
    expect(stepBump.status).toBe('BUMP_OBSTACLE');
    expect(stepBump.fatal).toBe(true);

    // Pular para cima do degrau H (height 1 -> y = 0.5)
    const stepJump = sim.applyAction({ type: 'JUMP', blockId: 'b4' });
    expect(stepJump.fatal).toBe(false);
    expect(sim.getCurrentPose()).toEqual({ x: 5, y: 0.5, z: 2, yawDeg: 90 });
  });

  it('coleta itens na casa atual, exige itens obrigatórios e calcula 2★ vs 3★', () => {
    const sim = new WorldSimulation(createTestLevel());

    // Tentar pegar onde não há item
    const emptyPick = sim.applyAction({ type: 'PICK_ITEM', blockId: 'b0' });
    expect(emptyPick.status).toBe('NOTHING_TO_PICK');
    expect(emptyPick.fatal).toBe(false);

    // Ir até (4,2) pulando a poça e pular até a meta sem pegar o peixinho
    sim.applyAction({ type: 'MOVE_FORWARD', blockId: 'b1' }); // (2,2)
    sim.applyAction({ type: 'JUMP', blockId: 'b2' }); // (4,2)
    sim.applyAction({ type: 'JUMP', blockId: 'b3' }); // (5,2)

    expect(sim.isGoalReached().reached).toBe(false);
    expect(sim.evaluateStarRating(3)).toBe(0);

    // Resetar e agora pegar o peixinho antes de ir para (5,2)
    sim.reset();
    expect(sim.getCollectedIds()).toEqual([]);

    sim.applyAction({ type: 'MOVE_FORWARD', blockId: 'b1' }); // (2,2)
    sim.applyAction({ type: 'JUMP', blockId: 'b2' }); // (4,2)
    const pick = sim.applyAction({ type: 'PICK_ITEM', blockId: 'b3' });
    expect(pick.status).toBe('COLLECTED');
    expect(pick.collectedItemId).toBe('fish-1');

    sim.applyAction({ type: 'JUMP', blockId: 'b4' }); // (5,2)
    expect(sim.isGoalReached().reached).toBe(true);
    expect(sim.evaluateStarRating(4)).toBe(3); // <= ideal (5)
    expect(sim.evaluateStarRating(7)).toBe(2); // > ideal (5)
  });

  it('detecta FALL_VOID ao sair dos limites do mapa', () => {
    const level = createTestLevel();
    level.world.start = { x: 0, z: 0, yawDeg: 0 };
    const sim = new WorldSimulation(level);

    const out = sim.applyAction({ type: 'MOVE_FORWARD', blockId: 'b1' });
    expect(out.status).toBe('FALL_VOID');
    expect(out.fatal).toBe(true);
  });

  it('impõe limite de 1 item na mochila e valida depósito na cor certa', () => {
    const level = createTestLevel();
    level.world.map = ['WWWWWWW', 'WGGGGGW', 'WWWWWWW'];
    level.world.start = { x: 1, z: 1, yawDeg: 90 };
    level.world.goal = { x: 5, z: 1 };
    level.world.collectibles = [
      { id: 'yarn-b', x: 2, z: 1, visual: 'yarn', color: 'blue' },
      { id: 'yarn-y', x: 3, z: 1, visual: 'yarn', color: 'yellow' },
    ];
    level.world.dropZones = [
      { id: 'zone-b', x: 4, z: 1, acceptedColor: 'blue', visual: 'basket' },
      { id: 'zone-y', x: 5, z: 1, acceptedColor: 'yellow', visual: 'basket' },
    ];

    const sim = new WorldSimulation(level);

    // Soltar com mochila vazia
    const emptyDrop = sim.applyAction({ type: 'DROP_ITEM', blockId: 'd0' });
    expect(emptyDrop.status).toBe('NOTHING_TO_DROP');

    // Pegar novelo azul em (2,1)
    sim.applyAction({ type: 'MOVE_FORWARD', blockId: 'm1' });
    const pickBlue = sim.applyAction({ type: 'PICK_ITEM', blockId: 'p1' });
    expect(pickBlue.status).toBe('COLLECTED');
    expect(pickBlue.carriedItem).toEqual({ id: 'yarn-b', visual: 'yarn', color: 'blue' });

    // Tentar pegar o amarelo em (3,1) com mochila cheia -> BAG_FULL
    sim.applyAction({ type: 'MOVE_FORWARD', blockId: 'm2' });
    const bagFull = sim.applyAction({ type: 'PICK_ITEM', blockId: 'p2' });
    expect(bagFull.status).toBe('BAG_FULL');
    expect(bagFull.fatal).toBe(false);

    // Tentar soltar fora de um cesto em (3,1) -> WRONG_DROP_TARGET
    const wrongTile = sim.applyAction({ type: 'DROP_ITEM', blockId: 'd1' });
    expect(wrongTile.status).toBe('WRONG_DROP_TARGET');

    // Ir até (5,1) (cesto amarelo) com novelo azul -> cor errada
    sim.applyAction({ type: 'MOVE_FORWARD', blockId: 'm3' }); // (4,1)
    sim.applyAction({ type: 'MOVE_FORWARD', blockId: 'm4' }); // (5,1)
    const wrongColor = sim.applyAction({ type: 'DROP_ITEM', blockId: 'd2' });
    expect(wrongColor.status).toBe('WRONG_DROP_TARGET');
    expect(wrongColor.messagePtBr).toContain('outra cor');
  });
});
