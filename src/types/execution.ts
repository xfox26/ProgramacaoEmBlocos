import type { ActionType, BlockTypeId } from './actions';
import type { CollectibleVisual, ItemColor } from './level';

/**
 * Pose contínua unificada no espaço 3D (usada tanto no modo grade quanto no futuro modo 360°).
 */
export interface Pose3D {
  x: number;
  y: number;
  z: number;
  yawDeg: number;
}

export type ExecutionStatus =
  | 'IDLE'
  | 'RUNNING'
  | 'STEP_PAUSED'
  | 'COMPLETED'
  | 'FAILED';

export type ExecutionMode = 'RUN' | 'STEP';

export type CodingMode = 'blocks' | 'python_hardcore';

export type GraphicsQuality = 'high' | 'low';

export type CameraElevationPreset = 'normal' | 'high' | 'top';

export type CatMood = 'neutral' | 'curious' | 'determined' | 'scared' | 'dizzy' | 'happy' | 'hint';

export type ActionOutcomeStatus =
  | 'SUCCESS'
  | 'COLLECTED'
  | 'NOTHING_TO_PICK'
  | 'BAG_FULL'
  | 'DROPPED'
  | 'NOTHING_TO_DROP'
  | 'WRONG_DROP_TARGET'
  | 'HIDING'
  | 'WAITED'
  | 'MEOWED'
  | 'PUSHED_BOX'
  | 'PULLED_BOX'
  | 'SPOTTED_BY_DOG'
  | 'BUMP_OBSTACLE'
  | 'FALL_WATER'
  | 'FALL_VOID';

export interface CarriedItemInfo {
  id: string;
  visual: CollectibleVisual;
  color?: ItemColor;
}

export interface GuardDogState {
  id: string;
  x: number;
  z: number;
  yawDeg: number;
  nextYawDeg?: number;
  visionRange: number;
  visionCells: Array<{ x: number; z: number }>;
  distracted: boolean;
}

export interface MovableBoxState {
  id: string;
  x: number;
  z: number;
}

export interface GateState {
  id: string;
  x: number;
  z: number;
  open: boolean;
}

export interface DynamicWorldSnapshot {
  isHiding: boolean;
  guardDogs: GuardDogState[];
  boxes: MovableBoxState[];
  gates: GateState[];
}

export interface SimulationOutcome {
  action: ActionType;
  blockId: string;
  fromPose: Pose3D;
  toPose: Pose3D;
  status: ActionOutcomeStatus;
  fatal: boolean;
  collectedItemId?: string;
  collectedItemIds?: string[];
  droppedItemId?: string;
  dropZoneId?: string;
  carriedItem?: CarriedItemInfo | null;
  worldSnapshot?: DynamicWorldSnapshot;
  spottedDogIds?: string[];
  messagePtBr?: string;
}

export interface PythonLine {
  lineNumber: number;
  code: string;
  blockId: string | null;
}

export interface PythonProjection {
  lines: PythonLine[];
  blockToLines: Map<string, number[]>;
}

export interface LoopIterationInfo {
  blockId: string;
  current: number;
  total?: number;
}

export interface HighlightEvent {
  blockId: string | null;
  pythonLines: number[];
  loopInfo?: LoopIterationInfo;
}

export type StarRating = 0 | 2 | 3;

export interface LevelResult {
  levelId: string;
  passed: boolean;
  stars: StarRating;
  blocksUsed: number;
  idealBlockCount: number;
  collectedIds: string[];
  missingRequiredBlocks?: BlockTypeId[];
  failureReason?: string;
}

/**
 * Contrato agnóstico de animação implementado por Scene3DController (Three.js)
 * ou mocks determinísticos em testes unitários.
 */
export interface IAnimationPlayer {
  playAction(
    outcome: SimulationOutcome,
    speedMultiplier: number,
    signal: AbortSignal,
  ): Promise<void>;
  playVictory(signal: AbortSignal): Promise<void>;
  resetToPose(
    pose: Pose3D,
    collectibleIds: string[],
    snapshot?: DynamicWorldSnapshot,
  ): void;
}
