import type {
  ActionCommand,
  CollectibleDefinition,
  GridLevelDefinition,
  Pose3D,
  SimulationOutcome,
  TileDefinition,
} from '../types';
import type { GoalCheckResult, MovementStrategy } from './MovementStrategy';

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
  }

  public applyAction(command: ActionCommand): SimulationOutcome {
    const fromPose = this.getCurrentPose();

    switch (command.type) {
      case 'TURN_LEFT': {
        this.yawDeg = normalizeYawDeg(this.yawDeg - 90);
        return {
          action: command.type,
          blockId: command.blockId,
          fromPose,
          toPose: this.getCurrentPose(),
          status: 'SUCCESS',
          fatal: false,
        };
      }

      case 'TURN_RIGHT': {
        this.yawDeg = normalizeYawDeg(this.yawDeg + 90);
        return {
          action: command.type,
          blockId: command.blockId,
          fromPose,
          toPose: this.getCurrentPose(),
          status: 'SUCCESS',
          fatal: false,
        };
      }

      case 'MOVE_FORWARD':
        return this.handleMoveForward(command.blockId, fromPose);

      case 'JUMP':
        return this.handleJump(command.blockId, fromPose);

      case 'PICK_ITEM':
        return this.handlePickItem(command.blockId, fromPose);

      case 'DROP_ITEM':
        return this.handleDropItem(command.blockId, fromPose);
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
      return { reached: true };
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

    if (!nextTile || nextTile.type === 'void') {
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

    if (nextTile.type === 'water') {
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

    const nextHeight = nextTile.height ?? 0;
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
      !tile1 ||
      tile1.type === 'void' ||
      tile1.type === 'water' ||
      (tile1.type === 'low_obstacle' && tile1.jumpable !== false);

    if (isGapOrLowObstacle) {
      const x2 = this.gx + dx * 2;
      const z2 = this.gz + dz * 2;
      const tile2 = this.getTileAt(x2, z2);
      const height2 = tile2?.height ?? 0;

      if (tile2?.type === 'ground' && height2 <= this.height) {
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

    // Caso 2 e 3: +1 é chão — permite subir 1 degrau ou dar um pulo alegre no plano/descida
    const height1 = tile1.height ?? 0;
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
