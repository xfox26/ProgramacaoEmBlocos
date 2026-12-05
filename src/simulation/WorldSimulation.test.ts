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

  it('protege o gatinho ao usar HIDE na grama alta e detecta SPOTTED_BY_DOG se exposto', () => {
    const level = createTestLevel();
    level.world.legend['M'] = { type: 'tall_grass', height: 0, visual: 'tall_grass' };
    level.world.map = ['WWWWWW', 'WGMGGW', 'WWWWWW'];
    level.world.start = { x: 1, z: 1, yawDeg: 90 };
    level.world.goal = { x: 3, z: 1 };
    // Cão em (4,1): turno 0 olha Norte (0), turno 1 olha Oeste (270), turno 2 olha Sul (180)
    level.world.guardDogs = [
      {
        id: 'dog-1',
        visionRange: 3,
        path: [
          { x: 4, z: 1, yawDeg: 0 },
          { x: 4, z: 1, yawDeg: 270 },
          { x: 4, z: 1, yawDeg: 180 },
        ],
      },
    ];

    const sim = new WorldSimulation(level);
    // Passo 1: entra na grama alta (2,1) no momento que o cão olha Oeste (270) -> sem esconder, é visto!
    const spotted = sim.applyAction({ type: 'MOVE_FORWARD', blockId: 'b1' });
    expect(spotted.status).toBe('SPOTTED_BY_DOG');
    expect(spotted.fatal).toBe(true);

    // Reset e espera 1 turno antes ou usa ciclo diferente:
    // Se avançar em turno onde cão olha Sul (180) vs esperar primeiro:
    sim.reset();
    sim.applyAction({ type: 'WAIT', blockId: 'w1' }); // cão vira Oeste (270), gatinho está em (1,1) -> mas 3 casas de (4,1) = 3,2,1!
    // Com visionRange = 2, (1,1) fica fora, mas (2,1) está dentro:
    level.world.guardDogs[0].visionRange = 2;
    const sim2 = new WorldSimulation(level);
    const w1 = sim2.applyAction({ type: 'WAIT', blockId: 'w1' }); // cão olha 270 -> (3,1),(2,1)
    expect(w1.status).toBe('WAITED');
    const stepIntoGrass = sim2.applyAction({ type: 'MOVE_FORWARD', blockId: 'm1' }); // (2,1), cão olha Sul (180)
    expect(stepIntoGrass.status).toBe('SUCCESS');
    // Avançando para o cão olhar Norte (0) e depois Oeste (270): esconder na grama alta evita detecção!
    sim2.applyAction({ type: 'HIDE', blockId: 'h1' }); // cão -> 0
    const hidSafe = sim2.applyAction({ type: 'HIDE', blockId: 'h2' }); // cão -> 270 (vê (2,1), mas está escondido!)
    expect(hidSafe.status).toBe('HIDING');
    expect(hidSafe.fatal).toBe(false);
    expect(hidSafe.worldSnapshot?.isHiding).toBe(true);
  });

  it('permite distrair o cão com MEOW por 2 turnos após o miado', () => {
    const level = createTestLevel();
    level.world.map = ['WWWWWW', 'WGGGGW', 'WGGGGW', 'WWWWWW'];
    level.world.start = { x: 1, z: 2, yawDeg: 90 };
    level.world.goal = { x: 4, z: 2 };
    level.world.collectibles = [];
    // Cão em (3,1) olhando Sul (180) cobrindo (3,2)
    level.world.guardDogs = [
      {
        id: 'dog-1',
        visionRange: 2,
        distractTurns: 2,
        path: [{ x: 3, z: 1, yawDeg: 180 }],
      },
    ];

    const sim = new WorldSimulation(level);
    // Miado em (1,2): cão em (3,1) dx=-2, dz=+1 -> vira Oeste (270), olhando (2,1),(1,1) e liberando (3,2)!
    const meow = sim.applyAction({ type: 'MEOW', blockId: 'm1' });
    expect(meow.status).toBe('MEOWED');
    expect(meow.worldSnapshot?.guardDogs[0].yawDeg).toBe(270);
    expect(meow.worldSnapshot?.guardDogs[0].distracted).toBe(true);

    // 2 turnos após o miado passando atrás/embaixo do cão sem ser visto
    const s1 = sim.applyAction({ type: 'MOVE_FORWARD', blockId: 'f1' }); // (2,2)
    expect(s1.fatal).toBe(false);
    const s2 = sim.applyAction({ type: 'MOVE_FORWARD', blockId: 'f2' }); // (3,2) — ainda distraído!
    expect(s2.fatal).toBe(false);
    expect(s2.worldSnapshot?.guardDogs[0].distracted).toBe(true);
    const s3 = sim.applyAction({ type: 'MOVE_FORWARD', blockId: 'f3' }); // (4,2) — cão volta para 180 em (3,2), já passou!
    expect(s3.fatal).toBe(false);
    expect(s3.worldSnapshot?.guardDogs[0].distracted).toBe(false);
    expect(sim.isGoalReached().reached).toBe(true);
  });

  it('empurra/puxa caixa para bloquear visão do cão e acionar botão de pressão que abre portão', () => {
    const level = createTestLevel();
    level.world.map = ['WWWWWWWW', 'WGGGGGGW', 'WGGGGGGW', 'WWWWWWWW'];
    level.world.start = { x: 1, z: 2, yawDeg: 90 };
    level.world.goal = { x: 6, z: 1 };
    level.world.collectibles = [];
    level.world.movableBoxes = [{ id: 'box-1', x: 2, z: 2 }];
    level.world.pressurePlates = [{ id: 'plate-1', x: 3, z: 2, gateId: 'gate-1' }];
    level.world.gates = [{ id: 'gate-1', x: 5, z: 1, visual: 'gate' }];
    // Cão em (3,1) olhando Sul (180) por 2 casas: inicialmente vê (3,2) -> empurrar caixa para (3,2) bloqueia o cone e abre gate-1!
    level.world.guardDogs = [
      {
        id: 'dog-1',
        visionRange: 2,
        path: [{ x: 3, z: 1, yawDeg: 180 }],
      },
    ];

    const sim = new WorldSimulation(level);
    // Inicialmente portão fechado e cone do cão cobre (3,2)
    expect(sim.getInitialWorldSnapshot()?.gates[0].open).toBe(false);
    expect(sim.getInitialWorldSnapshot()?.guardDogs[0].visionCells).toEqual([
      { x: 3, z: 2 },
      { x: 3, z: 3 },
    ]);

    // Empurrar caixa de (2,2) para (3,2) -> ativa plate-1, abre gate-1 e bloqueia cone do cão!
    const pushed = sim.applyAction({ type: 'PUSH', blockId: 'p1' });
    expect(pushed.status).toBe('PUSHED_BOX');
    expect(pushed.worldSnapshot?.boxes[0]).toEqual({ id: 'box-1', x: 3, z: 2 });
    expect(pushed.worldSnapshot?.gates[0].open).toBe(true);
    expect(pushed.worldSnapshot?.guardDogs[0].visionCells).toEqual([]);

    // Puxar caixa de volta para (2,2) fecha o portão de novo
    const pulled = sim.applyAction({ type: 'PULL', blockId: 'pl1' });
    expect(pulled.status).toBe('PULLED_BOX');
    expect(pulled.worldSnapshot?.boxes[0]).toEqual({ id: 'box-1', x: 2, z: 2 });
    expect(pulled.worldSnapshot?.gates[0].open).toBe(false);
  });

  it('avalia sensores PATH_CLEAR, HAS_ITEM_HERE, DOG_WATCHING e AT_GOAL corretamente', () => {
    const level = createTestLevel();
    level.world.map = ['TTTTTT', 'TGGGGGT', 'TTTGTT', 'TTTTTT'];
    level.world.start = { x: 1, z: 1, yawDeg: 90 };
    level.world.goal = { x: 4, z: 1 };
    level.world.collectibles = [{ id: 'fish-s1', x: 2, z: 1, visual: 'fish' }];
    level.world.guardDogs = [
      {
        id: 'dog-s1',
        visionRange: 1,
        path: [
          { x: 3, z: 2, yawDeg: 180 },
          { x: 3, z: 2, yawDeg: 0 },
        ],
      },
    ];

    const sim = new WorldSimulation(level);
    expect(sim.checkSensor('PATH_CLEAR')).toBe(true);
    expect(sim.checkSensor('HAS_ITEM_HERE')).toBe(false);
    expect(sim.checkSensor('DOG_WATCHING')).toBe(false);
    expect(sim.checkSensor('AT_GOAL')).toBe(false);

    // Anda para (2,1): tem peixinho e cão agora olha Norte (3,1) à frente!
    sim.applyAction({ type: 'MOVE_FORWARD', blockId: 'm1' });
    expect(sim.checkSensor('HAS_ITEM_HERE')).toBe(true);
    expect(sim.checkSensor('DOG_WATCHING')).toBe(true);

    sim.applyAction({ type: 'PICK_ITEM', blockId: 'p1' });
    expect(sim.checkSensor('HAS_ITEM_HERE')).toBe(false);
    expect(sim.checkSensor('DOG_WATCHING')).toBe(false); // cão voltou a 180

    sim.applyAction({ type: 'MOVE_FORWARD', blockId: 'm2' }); // (3,1)
    sim.applyAction({ type: 'HIDE', blockId: 'h1' }); // passa turno
    sim.applyAction({ type: 'MOVE_FORWARD', blockId: 'm3' }); // (4,1) = goal
    expect(sim.checkSensor('AT_GOAL')).toBe(true);
    expect(sim.checkSensor('PATH_CLEAR')).toBe(true); // (5,1) é G
    sim.applyAction({ type: 'TURN_LEFT', blockId: 'tl' }); // olha Norte para (4,0)=T
    expect(sim.checkSensor('PATH_CLEAR')).toBe(false);
  });

  it('reporta apenas o cão que avistou o gatinho em spottedDogIds e bloqueia pulo em cão ou queda alta (Etapa 10.5.1)', () => {
    const level = createTestLevel();
    level.world.legend['H2'] = { type: 'ground', height: 2, visual: 'grass' };
    level.world.map = ['WWWWWWW', 'WGGGGGW', 'WGGGGGW', 'WWWWWWW'];
    level.world.start = { x: 1, z: 1, yawDeg: 90 };
    level.world.goal = { x: 5, z: 1 };
    level.world.collectibles = [];
    level.world.guardDogs = [
      { id: 'dog-far', visionRange: 1, path: [{ x: 5, z: 2, yawDeg: 180 }] },
      { id: 'dog-spotter', visionRange: 2, path: [{ x: 2, z: 2, yawDeg: 0 }] },
    ];

    const sim = new WorldSimulation(level);
    const spotted = sim.applyAction({ type: 'MOVE_FORWARD', blockId: 'm1' }); // entra em (2,1), visto por dog-spotter
    expect(spotted.status).toBe('SPOTTED_BY_DOG');
    expect(spotted.spottedDogIds).toEqual(['dog-spotter']);

    // Bloqueia pulo diretamente sobre um cão em +1
    const jumpDogLevel = createTestLevel();
    jumpDogLevel.world.map = ['WWWWW', 'WGGGW', 'WWWWW'];
    jumpDogLevel.world.start = { x: 1, z: 1, yawDeg: 90 };
    jumpDogLevel.world.goal = { x: 3, z: 1 };
    jumpDogLevel.world.collectibles = [];
    jumpDogLevel.world.guardDogs = [
      { id: 'dog-block', visionRange: 1, path: [{ x: 2, z: 1, yawDeg: 180 }] },
    ];
    const simDog = new WorldSimulation(jumpDogLevel);
    const jumpDog = simDog.applyAction({ type: 'JUMP', blockId: 'j1' });
    expect(jumpDog.status).toBe('SPOTTED_BY_DOG');
    expect(jumpDog.fatal).toBe(true);
    expect(jumpDog.spottedDogIds).toEqual(['dog-block']);

    // Bloqueia pulo para baixo de altura >= 2 e puxar caixa em outro nível
    const heightLevel = createTestLevel();
    heightLevel.world.legend['U'] = { type: 'ground', height: 2, visual: 'grass' };
    heightLevel.world.map = ['WWWWW', 'WGUGW', 'WWWWW'];
    heightLevel.world.start = { x: 2, z: 1, yawDeg: 90 };
    heightLevel.world.goal = { x: 3, z: 1 };
    heightLevel.world.collectibles = [];
    const simCliff = new WorldSimulation(heightLevel);
    const cliffJump = simCliff.applyAction({ type: 'JUMP', blockId: 'jc' });
    expect(cliffJump.status).toBe('BUMP_OBSTACLE');
    expect(cliffJump.fatal).toBe(true);

    const pullLevel = createTestLevel();
    pullLevel.world.map = ['WWWWWW', 'WGGHGW', 'WWWWWW'];
    pullLevel.world.start = { x: 2, z: 1, yawDeg: 90 };
    pullLevel.world.goal = { x: 4, z: 1 };
    pullLevel.world.collectibles = [];
    pullLevel.world.movableBoxes = [{ id: 'box-high', x: 3, z: 1 }];
    const simPull = new WorldSimulation(pullLevel);
    const pullHigh = simPull.applyAction({ type: 'PULL', blockId: 'pl' });
    expect(pullHigh.status).toBe('BUMP_OBSTACLE');
    expect(pullHigh.fatal).toBe(true);
    expect(pullHigh.messagePtBr).toContain('outro nível');
  });

  it('exige coletáveis extras mesmo em fases que possuem dropZones (Etapa 10.5.1)', () => {
    const level = createTestLevel();
    level.world.map = ['WWWWWW', 'WGGGGW', 'WWWWWW'];
    level.world.start = { x: 1, z: 1, yawDeg: 90 };
    level.world.goal = { x: 4, z: 1 };
    level.pedagogy.requireAllCollectibles = true;
    level.world.collectibles = [
      { id: 'yarn-1', x: 2, z: 1, visual: 'yarn', color: 'blue' },
      { id: 'bonus-fish', x: 4, z: 1, visual: 'fish' },
    ];
    level.world.dropZones = [{ id: 'zone-1', x: 3, z: 1, acceptedColor: 'blue', visual: 'basket' }];

    const sim = new WorldSimulation(level);
    sim.applyAction({ type: 'MOVE_FORWARD', blockId: 'm1' });
    sim.applyAction({ type: 'PICK_ITEM', blockId: 'p1' });
    sim.applyAction({ type: 'MOVE_FORWARD', blockId: 'm2' });
    sim.applyAction({ type: 'DROP_ITEM', blockId: 'd1' });
    sim.applyAction({ type: 'MOVE_FORWARD', blockId: 'm3' }); // chegou em (4,1) sem pegar bonus-fish

    expect(sim.isGoalReached().reached).toBe(false);
    sim.applyAction({ type: 'PICK_ITEM', blockId: 'p2' });
    expect(sim.isGoalReached().reached).toBe(false); // ainda carregando na mochila
  });
});
