import type {
  ActionCommand,
  BlockTypeId,
  DynamicWorldSnapshot,
  LevelDefinition,
  Pose3D,
  SensorType,
  SimulationOutcome,
  StarRating,
} from '../types';
import { GridMovementStrategy } from './GridMovementStrategy';
import type { GoalCheckResult, MovementStrategy } from './MovementStrategy';

function createStrategy(level: LevelDefinition): MovementStrategy {
  if (level.movementMode === 'grid') {
    return new GridMovementStrategy(level);
  }
  throw new Error(
    `Modo de movimentação "${level.movementMode}" será implementado na Etapa 11 (Grupo 2 — 360°).`,
  );
}

/**
 * Estado puro e resetável da simulação do mundo para uma fase (sem Three.js/Blockly/React).
 */
export class WorldSimulation {
  private readonly level: LevelDefinition;
  private readonly strategy: MovementStrategy;

  constructor(level: LevelDefinition) {
    this.level = level;
    this.strategy = createStrategy(level);
  }

  public getLevel(): LevelDefinition {
    return this.level;
  }

  public getInitialPose(): Pose3D {
    return this.strategy.getInitialPose();
  }

  public getInitialCollectibleIds(): string[] {
    return this.strategy.getInitialCollectibleIds();
  }

  public getInitialWorldSnapshot(): DynamicWorldSnapshot | undefined {
    return this.strategy.getInitialWorldSnapshot?.();
  }

  public getCurrentPose(): Pose3D {
    return this.strategy.getCurrentPose();
  }

  public getCollectedIds(): string[] {
    return this.strategy.getCollectedIds();
  }

  public reset(): void {
    this.strategy.reset();
  }

  public applyAction(command: ActionCommand): SimulationOutcome {
    return this.strategy.applyAction(command);
  }

  public checkSensor(sensor: SensorType): boolean {
    return this.strategy.checkSensor?.(sensor) ?? false;
  }

  public isGoalReached(): GoalCheckResult {
    return this.strategy.isGoalReached(this.level.pedagogy.requireAllCollectibles);
  }

  /**
   * Retorna os blocos obrigatórios da fase que não foram usados na solução atual.
   */
  public getMissingRequiredBlocks(usedBlockTypes?: readonly BlockTypeId[]): BlockTypeId[] {
    const required = this.level.pedagogy.requiredBlocks;
    if (!required || required.length === 0 || !usedBlockTypes) {
      return [];
    }
    const used = new Set<BlockTypeId>(usedBlockTypes);
    return required.filter((blockType) => !used.has(blockType));
  }

  /**
   * Calcula estrelas conforme ADR/LEVEL_SCHEMA:
   * - 0★ se não concluiu
   * - 3★ se concluiu com `blocksUsed <= idealBlockCount` e usou todos os `requiredBlocks` (quando definidos)
   * - 2★ se concluiu com mais blocos que o ideal ou sem usar o conceito obrigatório da fase
   */
  public evaluateStarRating(
    blocksUsed: number,
    usedBlockTypes?: readonly BlockTypeId[],
  ): StarRating {
    if (!this.isGoalReached().reached) {
      return 0;
    }
    if (this.getMissingRequiredBlocks(usedBlockTypes).length > 0) {
      return 2;
    }
    return blocksUsed <= this.level.pedagogy.idealBlockCount ? 3 : 2;
  }
}
