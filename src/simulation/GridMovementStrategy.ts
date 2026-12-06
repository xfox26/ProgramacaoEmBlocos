import type {
  ActionCommand,
  CollectibleDefinition,
  DynamicWorldSnapshot,
  GateState,
  GridLevelDefinition,
  GuardDogDefinition,
  GuardDogState,
  MovableBoxState,
  Pose3D,
  SensorType,
  SimulationOutcome,
  TileDefinition,
} from '../types';
import type { GoalCheckResult, MovementStrategy } from './MovementStrategy';

interface InternalDogState {
  def: GuardDogDefinition;
  stepIndex: number;
  x: number;
  z: number;
  yawDeg: number;
  distractedRemaining: number;
  overrideYawDeg: number | null;
}

function normalizeYawDeg(yawDeg: number): number {
  return ((yawDeg % 360) + 360) % 360;
}

function yawDegToGridDelta(yawDeg: number): { dx: number; dz: number } {
  const normalized = normalizeYawDeg(yawDeg);
  if (normalized === 0) return { dx: 0, dz: -1 }; // Norte (-Z)
  if (normalized === 90) return { dx: 1, dz: 0 }; // Leste (+X)
  if (normalized === 180) return { dx: 0, dz: 1 }; // Sul (+Z)
  if (normalized === 270) return { dx: -1, dz: 0 }; // Oeste (-X)

  const rad = (normalized * Math.PI) / 180;
  return {
    dx: Math.round(Math.sin(rad)),
    dz: Math.round(-Math.cos(rad)),
  };
}

function gridDeltaToYawDeg(dx: number, dz: number): number {
  if (Math.abs(dx) >= Math.abs(dz)) {
    return dx >= 0 ? 90 : 270;
  }
  return dz >= 0 ? 180 : 0;
}

/**
 * Implementação de movimentação em grade 3D para o MVP e Blocos A–F (regras em docs/LEVEL_SCHEMA.md).
 */
export class GridMovementStrategy implements MovementStrategy {
  private readonly level: GridLevelDefinition;
  private gx = 0;
  private gz = 0;
  private height = 0;
  private yawDeg = 0;
  private readonly collectedIds = new Set<string>();
  private carriedItem: CollectibleDefinition | null = null;
  private readonly deliveredZoneIds = new Map<string, string>();
  private isHiding = false;
  private boxes: MovableBoxState[] = [];
  private dogs: InternalDogState[] = [];
  private gateStates: GateState[] = [];

  constructor(level: GridLevelDefinition) {
    this.level = level;
    this.reset();
  }

  public getInitialPose(): Pose3D {
    const start = this.level.world.start;
    const tile = this.getTileAt(start.x, start.z);
    return this.toPose(start.x, start.z, tile?.height ?? 0, start.yawDeg);
  }

  public getInitialCollectibleIds(): string[] {
    return this.level.world.collectibles.map((item) => item.id);
  }

  public getInitialWorldSnapshot(): DynamicWorldSnapshot | undefined {
    if (!this.hasDynamicElements()) {
      return undefined;
    }

    const initialBoxes: MovableBoxState[] = (this.level.world.movableBoxes ?? []).map((b) => ({
      id: b.id,
      x: b.x,
      z: b.z,
    }));
    const initialGates = this.computeGateStatesForBoxes(initialBoxes);
    const initialDogs: GuardDogState[] = (this.level.world.guardDogs ?? []).map((def) => {
      const step = def.path[0] ?? { x: 0, z: 0, yawDeg: 0 };
      const nextStep = def.path[1 % Math.max(1, def.path.length)] ?? step;
      const yaw = normalizeYawDeg(step.yawDeg);
      const nextYaw = normalizeYawDeg(nextStep.yawDeg);
      const range = def.visionRange ?? 3;
      return {
        id: def.id,
        x: step.x,
        z: step.z,
        yawDeg: yaw,
        nextYawDeg: nextYaw,
        visionRange: range,
        visionCells: this.computeVisionCells(step.x, step.z, yaw, range, initialBoxes, initialGates),
        distracted: false,
      };
    });

    return {
      isHiding: false,
      guardDogs: initialDogs,
      boxes: initialBoxes,
      gates: initialGates,
    };
  }

  public getCurrentPose(): Pose3D {
    return this.toPose(this.gx, this.gz, this.height, this.yawDeg);
  }

  public getCollectedIds(): string[] {
    return Array.from(this.collectedIds);
  }

  public reset(): void {
    const start = this.level.world.start;
    const tile = this.getTileAt(start.x, start.z);
    this.gx = start.x;
    this.gz = start.z;
    this.height = tile?.height ?? 0;
    this.yawDeg = normalizeYawDeg(start.yawDeg);
    this.collectedIds.clear();
    this.carriedItem = null;
    this.deliveredZoneIds.clear();
    this.isHiding = false;
    this.boxes = (this.level.world.movableBoxes ?? []).map((b) => ({
      id: b.id,
      x: b.x,
      z: b.z,
    }));
    this.dogs = (this.level.world.guardDogs ?? []).map((def) => {
      const step = def.path[0] ?? { x: 0, z: 0, yawDeg: 0 };
      return {
        def,
        stepIndex: 0,
        x: step.x,
        z: step.z,
        yawDeg: normalizeYawDeg(step.yawDeg),
        distractedRemaining: 0,
        overrideYawDeg: null,
      };
    });
    this.gateStates = this.computeGateStatesForBoxes(this.boxes);
  }

  public applyAction(command: ActionCommand): SimulationOutcome {
    const fromPose = this.getCurrentPose();
    if (command.type !== 'HIDE') {
      this.isHiding = false;
    }

    let outcome: SimulationOutcome;

    switch (command.type) {
      case 'TURN_LEFT': {
        this.yawDeg = normalizeYawDeg(this.yawDeg - 90);
        outcome = {
          action: command.type,
          blockId: command.blockId,
          fromPose,
          toPose: this.getCurrentPose(),
          status: 'SUCCESS',
          fatal: false,
        };
        break;
      }

      case 'TURN_RIGHT': {
        this.yawDeg = normalizeYawDeg(this.yawDeg + 90);
        outcome = {
          action: command.type,
          blockId: command.blockId,
          fromPose,
          toPose: this.getCurrentPose(),
          status: 'SUCCESS',
          fatal: false,
        };
        break;
      }

      case 'MOVE_FORWARD':
        outcome = this.handleMoveForward(command.blockId, fromPose);
        break;

      case 'JUMP':
        outcome = this.handleJump(command.blockId, fromPose);
        break;

      case 'PICK_ITEM':
        outcome = this.handlePickItem(command.blockId, fromPose);
        break;

      case 'DROP_ITEM':
        outcome = this.handleDropItem(command.blockId, fromPose);
        break;

      case 'HIDE':
        outcome = this.handleHide(command.blockId, fromPose);
        break;

      case 'WAIT':
        outcome = this.handleWait(command.blockId, fromPose);
        break;

      case 'MEOW':
        outcome = this.handleMeow(command.blockId, fromPose);
        break;

      case 'PUSH':
        outcome = this.handlePush(command.blockId, fromPose);
        break;

      case 'PULL':
        outcome = this.handlePull(command.blockId, fromPose);
        break;

      case 'MOVE_BACKWARD':
      case 'STRAFE_LEFT':
      case 'STRAFE_RIGHT':
        outcome = {
          action: command.type,
          blockId: command.blockId,
          fromPose,
          toPose: fromPose,
          status: 'SUCCESS',
          fatal: false,
        };
        break;
    }

    if (!this.hasDynamicElements()) {
      return outcome;
    }

    if (outcome.fatal) {
      return {
        ...outcome,
        worldSnapshot: this.buildWorldSnapshot(),
      };
    }

    this.gateStates = this.computeGateStatesForBoxes(this.boxes);
    this.advanceGuardDogs(outcome.action === 'MEOW');
    const worldSnapshot = this.buildWorldSnapshot();

    const spottedDogIds = this.getSpottingDogIds(worldSnapshot.guardDogs);
    if (spottedDogIds.length > 0) {
      return {
        ...outcome,
        status: 'SPOTTED_BY_DOG',
        fatal: true,
        worldSnapshot,
        spottedDogIds,
        messagePtBr: 'Au au! O cão de guarda viu o gatinho!',
      };
    }

    return {
      ...outcome,
      worldSnapshot,
    };
  }

  public checkSensor(sensor: SensorType): boolean {
    switch (sensor) {
      case 'AT_GOAL':
        return (
          this.gx === this.level.world.goal.x && this.gz === this.level.world.goal.z
        );

      case 'HAS_ITEM_HERE':
        return this.level.world.collectibles.some(
          (c) => c.x === this.gx && c.z === this.gz && !this.collectedIds.has(c.id),
        );

      case 'PATH_CLEAR': {
        const { dx, dz } = yawDegToGridDelta(this.yawDeg);
        const nx = this.gx + dx;
        const nz = this.gz + dz;
        const nextTile = this.getTileAt(nx, nz);
        const nextGate = this.getGateAt(nx, nz);

        if (!this.isTileWalkable(nextTile, nextGate)) {
          return false;
        }
        if (this.getBoxAt(nx, nz) || this.getDogAt(nx, nz)) {
          return false;
        }
        const nextHeight = this.getEffectiveHeight(nextTile, nextGate);
        return nextHeight <= this.height && nextHeight >= this.height - 1;
      }

      case 'OBSTACLE_AHEAD':
        return !this.checkSensor('PATH_CLEAR');

      case 'DOG_WATCHING': {
        const { dx, dz } = yawDegToGridDelta(this.yawDeg);
        const fx = this.gx + dx;
        const fz = this.gz + dz;
        for (const dog of this.dogs) {
          if (
            (dog.x === this.gx && dog.z === this.gz) ||
            (dog.x === fx && dog.z === fz)
          ) {
            return true;
          }
          const range = dog.def.visionRange ?? 3;
          const cells = this.computeVisionCells(
            dog.x,
            dog.z,
            dog.yawDeg,
            range,
            this.boxes,
            this.gateStates,
          );
          if (
            cells.some(
              (c) => (c.x === this.gx && c.z === this.gz) || (c.x === fx && c.z === fz),
            )
          ) {
            return true;
          }
        }
        return false;
      }
    }
  }

  public isGoalReached(requireAllCollectibles: boolean): GoalCheckResult {
    const { goal, collectibles, dropZones } = this.level.world;
    if (this.gx !== goal.x || this.gz !== goal.z) {
      return {
        reached: false,
        reasonPtBr: 'Quase lá! O gatinho ainda não chegou na caminha.',
      };
    }

    const hasDropZones = (dropZones?.length ?? 0) > 0;
    if (hasDropZones && dropZones) {
      if (this.carriedItem !== null) {
        return {
          reached: false,
          reasonPtBr: 'O gatinho ainda está carregando um item na mochila! Solte-o no cesto da cor certa.',
        };
      }
      if (this.deliveredZoneIds.size < dropZones.length) {
        return {
          reached: false,
          reasonPtBr: 'Falta entregar todos os novelos nos cestos da cor certa!',
        };
      }
    }

    if (requireAllCollectibles && this.collectedIds.size < collectibles.length) {
      return {
        reached: false,
        reasonPtBr: 'O gatinho chegou na caminha, mas faltou pegar todos os itens pelo caminho!',
      };
    }

    return { reached: true };
  }

  private handleMoveForward(blockId: string, fromPose: Pose3D): SimulationOutcome {
    const { dx, dz } = yawDegToGridDelta(this.yawDeg);
    const nx = this.gx + dx;
    const nz = this.gz + dz;
    const nextTile = this.getTileAt(nx, nz);
    const nextGate = this.getGateAt(nx, nz);

    if (nextGate && !nextGate.open) {
      return {
        action: 'MOVE_FORWARD',
        blockId,
        fromPose,
        toPose: fromPose,
        status: 'BUMP_OBSTACLE',
        fatal: true,
        messagePtBr: 'A passagem está fechada! Coloque uma caixa no botão de pressão para abrir.',
      };
    }

    if (!nextTile || (nextTile.type === 'void' && !nextGate?.open)) {
      return {
        action: 'MOVE_FORWARD',
        blockId,
        fromPose,
        toPose: this.toPose(nx, nz, this.height, this.yawDeg),
        status: 'FALL_VOID',
        fatal: true,
        messagePtBr: 'Ops! O gatinho saiu do caminho!',
      };
    }

    if (nextTile.type === 'water' && !nextGate?.open) {
      return {
        action: 'MOVE_FORWARD',
        blockId,
        fromPose,
        toPose: this.toPose(nx, nz, 0, this.yawDeg),
        status: 'FALL_WATER',
        fatal: true,
        messagePtBr: 'Splash! O gatinho caiu na água! Tente virar ou pular antes.',
      };
    }

    if (nextTile.type === 'obstacle') {
      return {
        action: 'MOVE_FORWARD',
        blockId,
        fromPose,
        toPose: fromPose,
        status: 'BUMP_OBSTACLE',
        fatal: true,
        messagePtBr: 'Bateu! Tem um obstáculo na frente do gatinho.',
      };
    }

    if (nextTile.type === 'low_obstacle') {
      return {
        action: 'MOVE_FORWARD',
        blockId,
        fromPose,
        toPose: fromPose,
        status: 'BUMP_OBSTACLE',
        fatal: true,
        messagePtBr: 'Tem uma poça ou tronco na frente! Use o bloco Pular para passar por cima.',
      };
    }

    if (this.getBoxAt(nx, nz)) {
      return {
        action: 'MOVE_FORWARD',
        blockId,
        fromPose,
        toPose: fromPose,
        status: 'BUMP_OBSTACLE',
        fatal: true,
        messagePtBr: 'Tem uma caixa na frente! Use empurrar ou puxar para movê-la.',
      };
    }

    const dogAhead = this.getDogAt(nx, nz);
    if (dogAhead) {
      return {
        action: 'MOVE_FORWARD',
        blockId,
        fromPose,
        toPose: fromPose,
        status: 'SPOTTED_BY_DOG',
        fatal: true,
        spottedDogIds: [dogAhead.def.id],
        messagePtBr: 'Au au! O gatinho esbarrou no cão de guarda!',
      };
    }

    const nextHeight = this.getEffectiveHeight(nextTile, nextGate);
    if (nextHeight > this.height) {
      return {
        action: 'MOVE_FORWARD',
        blockId,
        fromPose,
        toPose: fromPose,
        status: 'BUMP_OBSTACLE',
        fatal: true,
        messagePtBr: 'Tem um degrau alto na frente! Use o bloco Pular para subir.',
      };
    }

    if (nextHeight < this.height - 1) {
      return {
        action: 'MOVE_FORWARD',
        blockId,
        fromPose,
        toPose: fromPose,
        status: 'BUMP_OBSTACLE',
        fatal: true,
        messagePtBr: 'Esse degrau é alto demais para descer andando!',
      };
    }

    this.gx = nx;
    this.gz = nz;
    this.height = nextHeight;

    return {
      action: 'MOVE_FORWARD',
      blockId,
      fromPose,
      toPose: this.getCurrentPose(),
      status: 'SUCCESS',
      fatal: false,
    };
  }

  private handleJump(blockId: string, fromPose: Pose3D): SimulationOutcome {
    const { dx, dz } = yawDegToGridDelta(this.yawDeg);
    const x1 = this.gx + dx;
    const z1 = this.gz + dz;
    const tile1 = this.getTileAt(x1, z1);
    const gate1 = this.getGateAt(x1, z1);

    if (gate1 && !gate1.open) {
      return {
        action: 'JUMP',
        blockId,
        fromPose,
        toPose: fromPose,
        status: 'BUMP_OBSTACLE',
        fatal: true,
        messagePtBr: 'A passagem está fechada! Coloque uma caixa no botão de pressão para abrir.',
      };
    }

    if (this.getBoxAt(x1, z1)) {
      return {
        action: 'JUMP',
        blockId,
        fromPose,
        toPose: fromPose,
        status: 'BUMP_OBSTACLE',
        fatal: true,
        messagePtBr: 'Tem uma caixa na frente! Use empurrar ou puxar em vez de pular.',
      };
    }

    const dogAt1 = this.getDogAt(x1, z1);
    if (dogAt1) {
      return {
        action: 'JUMP',
        blockId,
        fromPose,
        toPose: fromPose,
        status: 'SPOTTED_BY_DOG',
        fatal: true,
        spottedDogIds: [dogAt1.def.id],
        messagePtBr: 'Au au! Não dá para pular em cima do cão de guarda!',
      };
    }

    // Obstáculo alto bloqueia o pulo
    if (tile1?.type === 'obstacle') {
      return {
        action: 'JUMP',
        blockId,
        fromPose,
        toPose: fromPose,
        status: 'BUMP_OBSTACLE',
        fatal: true,
        messagePtBr: 'Esse obstáculo é alto demais para pular!',
      };
    }

    // Caso 1: pular por cima de poça/tronco, água ou vão até +2 se +2 for chão acessível
    const isGapOrLowObstacle =
      !gate1?.open &&
      (!tile1 ||
        tile1.type === 'void' ||
        tile1.type === 'water' ||
        (tile1.type === 'low_obstacle' && tile1.jumpable !== false));

    if (isGapOrLowObstacle) {
      const x2 = this.gx + dx * 2;
      const z2 = this.gz + dz * 2;
      const tile2 = this.getTileAt(x2, z2);
      const gate2 = this.getGateAt(x2, z2);
      const height2 = this.getEffectiveHeight(tile2, gate2);

      const dogAt2 = this.getDogAt(x2, z2);
      if (dogAt2) {
        return {
          action: 'JUMP',
          blockId,
          fromPose,
          toPose: fromPose,
          status: 'SPOTTED_BY_DOG',
          fatal: true,
          spottedDogIds: [dogAt2.def.id],
          messagePtBr: 'Au au! Tem um cão de guarda do outro lado do pulo!',
        };
      }

      if (
        this.isTileWalkable(tile2, gate2) &&
        !this.getBoxAt(x2, z2) &&
        height2 <= this.height &&
        height2 >= this.height - 1
      ) {
        this.gx = x2;
        this.gz = z2;
        this.height = height2;
        return {
          action: 'JUMP',
          blockId,
          fromPose,
          toPose: this.getCurrentPose(),
          status: 'SUCCESS',
          fatal: false,
        };
      }

      if (tile1?.type === 'water') {
        return {
          action: 'JUMP',
          blockId,
          fromPose,
          toPose: this.toPose(x1, z1, 0, this.yawDeg),
          status: 'FALL_WATER',
          fatal: true,
          messagePtBr: 'Splash! Não havia chão do outro lado para o gatinho pousar.',
        };
      }

      if (!tile1 || tile1.type === 'void') {
        return {
          action: 'JUMP',
          blockId,
          fromPose,
          toPose: this.toPose(x1, z1, this.height, this.yawDeg),
          status: 'FALL_VOID',
          fatal: true,
          messagePtBr: 'Ops! Não havia chão do outro lado para o gatinho pousar.',
        };
      }

      return {
        action: 'JUMP',
        blockId,
        fromPose,
        toPose: fromPose,
        status: 'BUMP_OBSTACLE',
        fatal: true,
        messagePtBr: 'O gatinho não tem espaço seguro do outro lado para pular!',
      };
    }

    // Caso 2 e 3: +1 é chão — permite subir 1 degrau ou dar um pulo alegre no plano/descida segura (até -1)
    const height1 = this.getEffectiveHeight(tile1, gate1);
    if (height1 > this.height + 1) {
      return {
        action: 'JUMP',
        blockId,
        fromPose,
        toPose: fromPose,
        status: 'BUMP_OBSTACLE',
        fatal: true,
        messagePtBr: 'Esse degrau é alto demais até para um pulo!',
      };
    }

    if (height1 < this.height - 1) {
      return {
        action: 'JUMP',
        blockId,
        fromPose,
        toPose: fromPose,
        status: 'BUMP_OBSTACLE',
        fatal: true,
        messagePtBr: 'Esse degrau é alto demais para pular para baixo!',
      };
    }

    this.gx = x1;
    this.gz = z1;
    this.height = height1;

    return {
      action: 'JUMP',
      blockId,
      fromPose,
      toPose: this.getCurrentPose(),
      status: 'SUCCESS',
      fatal: false,
    };
  }

  private handlePickItem(blockId: string, fromPose: Pose3D): SimulationOutcome {
    const hasDropZones = (this.level.world.dropZones?.length ?? 0) > 0;
    if (hasDropZones && this.carriedItem !== null) {
      return {
        action: 'PICK_ITEM',
        blockId,
        fromPose,
        toPose: fromPose,
        status: 'BAG_FULL',
        fatal: false,
        messagePtBr: 'A mochila já está cheia! Solte o item no cesto da mesma cor primeiro.',
      };
    }

    const item = this.level.world.collectibles.find(
      (c) => c.x === this.gx && c.z === this.gz && !this.collectedIds.has(c.id),
    );

    if (!item) {
      return {
        action: 'PICK_ITEM',
        blockId,
        fromPose,
        toPose: fromPose,
        status: 'NOTHING_TO_PICK',
        fatal: false,
        messagePtBr: 'Não havia nenhum item aqui para pegar.',
      };
    }

    this.collectedIds.add(item.id);
    if (hasDropZones) {
      this.carriedItem = item;
    }

    return {
      action: 'PICK_ITEM',
      blockId,
      fromPose,
      toPose: fromPose,
      status: 'COLLECTED',
      fatal: false,
      collectedItemId: item.id,
      carriedItem: hasDropZones
        ? { id: item.id, visual: item.visual, color: item.color }
        : undefined,
    };
  }

  private handleDropItem(blockId: string, fromPose: Pose3D): SimulationOutcome {
    if (!this.carriedItem) {
      return {
        action: 'DROP_ITEM',
        blockId,
        fromPose,
        toPose: fromPose,
        status: 'NOTHING_TO_DROP',
        fatal: false,
        messagePtBr: 'A mochila está vazia! Pegue um item primeiro.',
      };
    }

    const zone = this.level.world.dropZones?.find(
      (z) => z.x === this.gx && z.z === this.gz,
    );

    if (!zone) {
      return {
        action: 'DROP_ITEM',
        blockId,
        fromPose,
        toPose: fromPose,
        status: 'WRONG_DROP_TARGET',
        fatal: false,
        messagePtBr: 'Aqui não tem cesto! Vá até o cesto da cor certa para soltar.',
      };
    }

    if (this.deliveredZoneIds.has(zone.id)) {
      return {
        action: 'DROP_ITEM',
        blockId,
        fromPose,
        toPose: fromPose,
        status: 'WRONG_DROP_TARGET',
        fatal: false,
        messagePtBr: 'Esse cesto já recebeu um item!',
      };
    }

    if (this.carriedItem.color && zone.acceptedColor !== this.carriedItem.color) {
      return {
        action: 'DROP_ITEM',
        blockId,
        fromPose,
        toPose: fromPose,
        status: 'WRONG_DROP_TARGET',
        fatal: false,
        messagePtBr: 'Ops! Esse cesto é de outra cor. Procure o cesto da mesma cor do novelo!',
      };
    }

    const dropped = this.carriedItem;
    this.carriedItem = null;
    this.deliveredZoneIds.set(zone.id, dropped.id);

    return {
      action: 'DROP_ITEM',
      blockId,
      fromPose,
      toPose: fromPose,
      status: 'DROPPED',
      fatal: false,
      droppedItemId: dropped.id,
      dropZoneId: zone.id,
      carriedItem: null,
    };
  }

  private handleHide(blockId: string, fromPose: Pose3D): SimulationOutcome {
    const tile = this.getTileAt(this.gx, this.gz);
    if (tile?.type === 'tall_grass') {
      this.isHiding = true;
      return {
        action: 'HIDE',
        blockId,
        fromPose,
        toPose: fromPose,
        status: 'HIDING',
        fatal: false,
      };
    }

    this.isHiding = false;
    return {
      action: 'HIDE',
      blockId,
      fromPose,
      toPose: fromPose,
      status: 'SUCCESS',
      fatal: false,
      messagePtBr: 'Aqui não tem grama alta para se esconder!',
    };
  }

  private handleWait(blockId: string, fromPose: Pose3D): SimulationOutcome {
    this.isHiding = false;
    return {
      action: 'WAIT',
      blockId,
      fromPose,
      toPose: fromPose,
      status: 'WAITED',
      fatal: false,
    };
  }

  private handleMeow(blockId: string, fromPose: Pose3D): SimulationOutcome {
    this.isHiding = false;
    return {
      action: 'MEOW',
      blockId,
      fromPose,
      toPose: fromPose,
      status: 'MEOWED',
      fatal: false,
    };
  }

  private handlePush(blockId: string, fromPose: Pose3D): SimulationOutcome {
    const { dx, dz } = yawDegToGridDelta(this.yawDeg);
    const bx = this.gx + dx;
    const bz = this.gz + dz;
    const box = this.getBoxAt(bx, bz);

    if (!box) {
      return {
        action: 'PUSH',
        blockId,
        fromPose,
        toPose: fromPose,
        status: 'BUMP_OBSTACLE',
        fatal: true,
        messagePtBr: 'Não há nenhuma caixa na frente para empurrar!',
      };
    }

    const tx = this.gx + dx * 2;
    const tz = this.gz + dz * 2;
    const boxTile = this.getTileAt(bx, bz);
    const boxGate = this.getGateAt(bx, bz);
    if (this.getEffectiveHeight(boxTile, boxGate) !== this.height) {
      return {
        action: 'PUSH',
        blockId,
        fromPose,
        toPose: fromPose,
        status: 'BUMP_OBSTACLE',
        fatal: true,
        messagePtBr: 'A caixa está em outro nível e não pode ser empurrada daqui!',
      };
    }

    if (!this.canBoxMoveTo(tx, tz, this.height)) {
      return {
        action: 'PUSH',
        blockId,
        fromPose,
        toPose: fromPose,
        status: 'BUMP_OBSTACLE',
        fatal: true,
        messagePtBr: 'Não há espaço livre para empurrar a caixa!',
      };
    }

    box.x = tx;
    box.z = tz;
    this.gx = bx;
    this.gz = bz;

    return {
      action: 'PUSH',
      blockId,
      fromPose,
      toPose: this.getCurrentPose(),
      status: 'PUSHED_BOX',
      fatal: false,
    };
  }

  private handlePull(blockId: string, fromPose: Pose3D): SimulationOutcome {
    const { dx, dz } = yawDegToGridDelta(this.yawDeg);
    const bx = this.gx + dx;
    const bz = this.gz + dz;
    const box = this.getBoxAt(bx, bz);

    if (!box) {
      return {
        action: 'PULL',
        blockId,
        fromPose,
        toPose: fromPose,
        status: 'BUMP_OBSTACLE',
        fatal: true,
        messagePtBr: 'Não há nenhuma caixa na frente para puxar!',
      };
    }

    const boxTile = this.getTileAt(bx, bz);
    const boxGate = this.getGateAt(bx, bz);
    if (this.getEffectiveHeight(boxTile, boxGate) !== this.height) {
      return {
        action: 'PULL',
        blockId,
        fromPose,
        toPose: fromPose,
        status: 'BUMP_OBSTACLE',
        fatal: true,
        messagePtBr: 'A caixa está em outro nível e não pode ser puxada daqui!',
      };
    }

    const rx = this.gx - dx;
    const rz = this.gz - dz;
    const retreatTile = this.getTileAt(rx, rz);
    const retreatGate = this.getGateAt(rx, rz);

    if (
      !this.isTileWalkable(retreatTile, retreatGate) ||
      this.getEffectiveHeight(retreatTile, retreatGate) !== this.height ||
      this.getBoxAt(rx, rz) ||
      this.getDogAt(rx, rz)
    ) {
      return {
        action: 'PULL',
        blockId,
        fromPose,
        toPose: fromPose,
        status: 'BUMP_OBSTACLE',
        fatal: true,
        messagePtBr: 'Não há espaço atrás do gatinho para puxar a caixa!',
      };
    }

    box.x = this.gx;
    box.z = this.gz;
    this.gx = rx;
    this.gz = rz;

    return {
      action: 'PULL',
      blockId,
      fromPose,
      toPose: this.getCurrentPose(),
      status: 'PULLED_BOX',
      fatal: false,
    };
  }

  private hasDynamicElements(): boolean {
    const w = this.level.world;
    return Boolean(
      w.guardDogs?.length ||
        w.movableBoxes?.length ||
        w.pressurePlates?.length ||
        w.gates?.length,
    );
  }

  private isTileWalkable(tile: TileDefinition | null, gate?: GateState): boolean {
    if (gate) {
      return gate.open;
    }
    return tile?.type === 'ground' || tile?.type === 'tall_grass';
  }

  private getEffectiveHeight(tile: TileDefinition | null, gate?: GateState): number {
    if (gate?.open && tile?.type !== 'ground' && tile?.type !== 'tall_grass') {
      return 0;
    }
    return tile?.height ?? 0;
  }

  private canBoxMoveTo(gx: number, gz: number, requiredHeight: number): boolean {
    const tile = this.getTileAt(gx, gz);
    const gate = this.getGateAt(gx, gz);
    if (!this.isTileWalkable(tile, gate)) {
      return false;
    }
    if (this.getEffectiveHeight(tile, gate) !== requiredHeight) {
      return false;
    }
    if (this.getBoxAt(gx, gz) || this.getDogAt(gx, gz)) {
      return false;
    }
    const { goal } = this.level.world;
    if (goal.x === gx && goal.z === gz) {
      return false;
    }
    return true;
  }

  private getBoxAt(gx: number, gz: number): MovableBoxState | undefined {
    return this.boxes.find((b) => b.x === gx && b.z === gz);
  }

  private getDogAt(gx: number, gz: number): InternalDogState | undefined {
    return this.dogs.find((d) => d.x === gx && d.z === gz);
  }

  private getGateAt(gx: number, gz: number): GateState | undefined {
    return this.gateStates.find((g) => g.x === gx && g.z === gz);
  }

  private computeGateStatesForBoxes(boxes: MovableBoxState[]): GateState[] {
    const plates = this.level.world.pressurePlates ?? [];
    const gates = this.level.world.gates ?? [];
    return gates.map((gate) => {
      const matchingPlates = plates.filter((p) => p.gateId === gate.id);
      const open = matchingPlates.some((plate) =>
        boxes.some((box) => box.x === plate.x && box.z === plate.z),
      );
      return {
        id: gate.id,
        x: gate.x,
        z: gate.z,
        open,
      };
    });
  }

  private advanceGuardDogs(isMeowTurn: boolean): void {
    for (const dog of this.dogs) {
      const distToKitty = Math.abs(this.gx - dog.x) + Math.abs(this.gz - dog.z);
      if (isMeowTurn && distToKitty <= 5) {
        // `distractTurns` indica quantos turnos completos APÓS o miado o cão permanece distraído.
        const distractTurns = dog.def.distractTurns ?? 2;
        const targetYaw = gridDeltaToYawDeg(this.gx - dog.x, this.gz - dog.z);
        dog.distractedRemaining = distractTurns;
        dog.overrideYawDeg = targetYaw;
        dog.yawDeg = targetYaw;
        continue;
      }

      if (dog.distractedRemaining > 0 && dog.overrideYawDeg !== null) {
        dog.distractedRemaining -= 1;
        dog.yawDeg = dog.overrideYawDeg;
        continue;
      }

      dog.overrideYawDeg = null;
      if (dog.def.path.length > 0) {
        dog.stepIndex = (dog.stepIndex + 1) % dog.def.path.length;
        const step = dog.def.path[dog.stepIndex];
        dog.x = step.x;
        dog.z = step.z;
        dog.yawDeg = normalizeYawDeg(step.yawDeg);
      }
    }
  }

  private computeVisionCells(
    dogX: number,
    dogZ: number,
    yawDeg: number,
    visionRange: number,
    boxes: MovableBoxState[],
    gates: GateState[],
  ): Array<{ x: number; z: number }> {
    const { dx, dz } = yawDegToGridDelta(yawDeg);
    const cells: Array<{ x: number; z: number }> = [];

    for (let step = 1; step <= visionRange; step += 1) {
      const cx = dogX + dx * step;
      const cz = dogZ + dz * step;
      const tile = this.getTileAt(cx, cz);
      const gate = gates.find((g) => g.x === cx && g.z === cz);

      if (!tile || tile.type === 'obstacle' || (gate && !gate.open)) {
        break;
      }
      if (boxes.some((b) => b.x === cx && b.z === cz)) {
        break;
      }
      cells.push({ x: cx, z: cz });
    }

    return cells;
  }

  private buildWorldSnapshot(): DynamicWorldSnapshot {
    const guardDogs: GuardDogState[] = this.dogs.map((dog) => {
      const range = dog.def.visionRange ?? 3;
      let nextYawDeg = dog.yawDeg;
      if (dog.distractedRemaining > 1 && dog.overrideYawDeg !== null) {
        nextYawDeg = dog.overrideYawDeg;
      } else if (dog.def.path.length > 0) {
        const nextStep = dog.def.path[(dog.stepIndex + 1) % dog.def.path.length];
        if (nextStep) {
          nextYawDeg = normalizeYawDeg(nextStep.yawDeg);
        }
      }
      return {
        id: dog.def.id,
        x: dog.x,
        z: dog.z,
        yawDeg: dog.yawDeg,
        nextYawDeg,
        visionRange: range,
        visionCells: this.computeVisionCells(
          dog.x,
          dog.z,
          dog.yawDeg,
          range,
          this.boxes,
          this.gateStates,
        ),
        distracted: dog.overrideYawDeg !== null,
      };
    });

    return {
      isHiding: this.isHiding,
      guardDogs,
      boxes: this.boxes.map((b) => ({ id: b.id, x: b.x, z: b.z })),
      gates: this.gateStates.map((g) => ({ id: g.id, x: g.x, z: g.z, open: g.open })),
    };
  }

  private getSpottingDogIds(dogs: GuardDogState[]): string[] {
    const currentTile = this.getTileAt(this.gx, this.gz);
    const hiddenInGrass = this.isHiding && currentTile?.type === 'tall_grass';
    const spottingIds: string[] = [];

    for (const dog of dogs) {
      if (dog.x === this.gx && dog.z === this.gz) {
        spottingIds.push(dog.id);
        continue;
      }
      if (!hiddenInGrass && dog.visionCells.some((c) => c.x === this.gx && c.z === this.gz)) {
        spottingIds.push(dog.id);
      }
    }
    return spottingIds;
  }

  private getTileAt(gx: number, gz: number): TileDefinition | null {
    const row = this.level.world.map[gz];
    if (!row) return null;
    const symbol = row[gx];
    if (!symbol) return null;
    return this.level.world.legend[symbol] ?? null;
  }

  private toPose(gx: number, gz: number, height: number, yawDeg: number): Pose3D {
    const { tileSize, elevationStep } = this.level.world;
    return {
      x: gx * tileSize,
      y: height * elevationStep,
      z: gz * tileSize,
      yawDeg: normalizeYawDeg(yawDeg),
    };
  }
}
