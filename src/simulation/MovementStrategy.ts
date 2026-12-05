import type {
  ActionCommand,
  DynamicWorldSnapshot,
  Pose3D,
  SimulationOutcome,
} from '../types';

export interface GoalCheckResult {
  reached: boolean;
  reasonPtBr?: string;
}

/**
 * Estratégia polimórfica de movimentação e colisão do mundo (ADR-002 / Etapa 5).
 */
export interface MovementStrategy {
  getInitialPose(): Pose3D;
  getInitialCollectibleIds(): string[];
  getInitialWorldSnapshot?(): DynamicWorldSnapshot | undefined;
  getCurrentPose(): Pose3D;
  getCollectedIds(): string[];
  reset(): void;
  applyAction(command: ActionCommand): SimulationOutcome;
  isGoalReached(requireAllCollectibles: boolean): GoalCheckResult;
}
