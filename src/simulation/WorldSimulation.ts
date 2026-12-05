import type {
  ActionCommand,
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
   * Calcula estrelas conforme ADR/LEVEL_SCHEMA:
   * - 0★ se não concluiu
   * - 3★ se concluiu com `blocksUsed <= idealBlockCount`
   * - 2★ se concluiu com mais blocos que o ideal
   */
  public evaluateStarRating(blocksUsed: number): StarRating {
    if (!this.isGoalReached().reached) {
      return 0;
    }
    return blocksUsed <= this.level.pedagogy.idealBlockCount ? 3 : 2;
  }
}
