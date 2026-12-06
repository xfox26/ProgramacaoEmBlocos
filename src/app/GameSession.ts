import { BlocklyController } from '../blockly';
import { ExecutionEngine } from '../engine';
import { WorldSimulation } from '../simulation';
import type {
  CameraViewMode,
  CarriedItemInfo,
  ExecutionSpeed,
  ExecutionStatus,
  LevelDefinition,
  LevelResult,
  LoopIterationInfo,
  PythonProjection,
  SimulationOutcome,
} from '../types';
import { Scene3DController } from '../world3d';

export interface GameSessionState {
  level: LevelDefinition;
  status: ExecutionStatus;
  speed: ExecutionSpeed;
  blocksUsed: number;
  pythonProjection: PythonProjection;
  activeLines: number[];
  loopInfo?: LoopIterationInfo;
  lastResult: LevelResult | null;
  errorMessage: string | null;
  collectedCount: number;
  totalCollectibles: number;
  deliveredCount: number;
  totalDropZones: number;
  carriedItem: CarriedItemInfo | null;
  turnCount: number;
  hasGuardDogs: boolean;
  cameraViewMode: CameraViewMode;
  catYawDeg: number;
}

export interface GameSessionOptions {
  blocklyContainer: HTMLElement;
  sceneContainer: HTMLElement;
  initialLevel: LevelDefinition;
  initialWorkspaceState?: Record<string, unknown>;
  onStateChange: (state: GameSessionState) => void;
  onComplete?: (result: LevelResult, level: LevelDefinition) => void;
  onOutcome?: (outcome: SimulationOutcome) => void;
  onBlockEdit?: (
    levelId: string,
    workspaceJson: Record<string, unknown>,
    playSnap: boolean,
  ) => void;
}

function getInitialHudCounts(level: LevelDefinition) {
  const initialYawDeg = ((level.world.start.yawDeg % 360) + 360) % 360;
  if (level.movementMode === 'grid') {
    return {
      collectedCount: 0,
      totalCollectibles: level.world.collectibles.length,
      deliveredCount: 0,
      totalDropZones: level.world.dropZones?.length ?? 0,
      carriedItem: null as CarriedItemInfo | null,
      turnCount: 0,
      hasGuardDogs: (level.world.guardDogs?.length ?? 0) > 0,
      cameraViewMode: 'isometric' as CameraViewMode,
      catYawDeg: initialYawDeg,
    };
  }
  return {
    collectedCount: 0,
    totalCollectibles: level.world.collectibles.length,
    deliveredCount: 0,
    totalDropZones: 0,
    carriedItem: null as CarriedItemInfo | null,
    turnCount: 0,
    hasGuardDogs: false,
    cameraViewMode: (level.cameraMode ?? 'third_person') as CameraViewMode,
    catYawDeg: initialYawDeg,
  };
}

/**
 * Fachada TypeScript pura que conecta BlocklyController, ExecutionEngine,
 * WorldSimulation e Scene3DController (Etapa 3.3).
 */
export class GameSession {
  private readonly blockly: BlocklyController;
  private readonly scene: Scene3DController;
  private readonly onStateChange: (state: GameSessionState) => void;
  private readonly onCompleteCallback?: (result: LevelResult, level: LevelDefinition) => void;
  private readonly onOutcomeCallback?: (outcome: SimulationOutcome) => void;
  private readonly onBlockEditCallback?: (
    levelId: string,
    workspaceJson: Record<string, unknown>,
    playSnap: boolean,
  ) => void;

  private simulation: WorldSimulation;
  private engine: ExecutionEngine;
  private state: GameSessionState;
  private isDisposed = false;
  private isApplyingWorkspaceLoad = false;

  constructor(options: GameSessionOptions) {
    this.onStateChange = options.onStateChange;
    this.onCompleteCallback = options.onComplete;
    this.onOutcomeCallback = options.onOutcome;
    this.onBlockEditCallback = options.onBlockEdit;

    this.scene = new Scene3DController(options.sceneContainer);
    this.blockly = new BlocklyController(options.blocklyContainer, {
      allowedBlocks: options.initialLevel.pedagogy.allowedBlocks,
      onWorkspaceChange: (meta) => {
        this.handleWorkspaceChanged(meta.playSnap);
      },
    });

    this.simulation = new WorldSimulation(options.initialLevel);
    this.engine = this.createEngine(this.simulation);

    this.state = {
      level: options.initialLevel,
      status: 'IDLE',
      speed: 'normal',
      blocksUsed: this.blockly.getConnectedBlockCount(),
      pythonProjection: this.blockly.getPythonProjection(),
      activeLines: [],
      loopInfo: undefined,
      lastResult: null,
      errorMessage: null,
      ...getInitialHudCounts(options.initialLevel),
    };

    this.loadLevel(options.initialLevel, options.initialWorkspaceState);
  }

  public getState(): GameSessionState {
    return this.state;
  }

  public loadLevel(
    level: LevelDefinition,
    savedWorkspaceState?: Record<string, unknown>,
  ): void {
    if (this.isDisposed) return;

    this.engine.reset();
    this.simulation = new WorldSimulation(level);
    this.engine = this.createEngine(this.simulation);
    this.engine.setSpeed(this.state.speed);

    if (level.movementMode === 'grid') {
      this.scene.loadGridLevel(level, this.simulation.getInitialWorldSnapshot());
    } else {
      this.scene.loadFree360Level(level);
    }

    this.isApplyingWorkspaceLoad = true;
    try {
      this.blockly.setAllowedBlocks(level.pedagogy.allowedBlocks);
      if (savedWorkspaceState) {
        this.blockly.loadStateJson(savedWorkspaceState);
      } else {
        this.blockly.resetToStartBlock();
      }
      this.blockly.setLocked(false);
      this.blockly.highlightBlock(null);
    } finally {
      this.isApplyingWorkspaceLoad = false;
    }

    this.updateState({
      level,
      status: 'IDLE',
      blocksUsed: this.blockly.getConnectedBlockCount(),
      pythonProjection: this.blockly.getPythonProjection(),
      activeLines: [],
      loopInfo: undefined,
      lastResult: null,
      errorMessage: null,
      ...getInitialHudCounts(level),
      cameraViewMode: this.scene.getCameraViewMode(),
    });
  }

  public async run(): Promise<void> {
    if (this.isDisposed) return;

    if (this.state.status === 'STEP_PAUSED') {
      await this.engine.run({
        jsCode: '',
        pythonProjection: this.state.pythonProjection,
        blocksUsed: this.state.blocksUsed,
        mode: 'RUN',
      });
      return;
    }

    this.updateState({
      lastResult: null,
      errorMessage: null,
      ...getInitialHudCounts(this.state.level),
      cameraViewMode: this.scene.getCameraViewMode(),
    });
    await this.engine.run({
      jsCode: this.blockly.getExecutableJs(),
      pythonProjection: this.state.pythonProjection,
      blocksUsed: this.state.blocksUsed,
      usedBlockTypes: this.blockly.getConnectedBlockTypes(),
      mode: 'RUN',
    });
  }

  public async step(): Promise<void> {
    if (this.isDisposed) return;

    if (this.state.status === 'STEP_PAUSED') {
      this.engine.stepNext();
      return;
    }

    this.updateState({
      lastResult: null,
      errorMessage: null,
      ...getInitialHudCounts(this.state.level),
      cameraViewMode: this.scene.getCameraViewMode(),
    });
    await this.engine.run({
      jsCode: this.blockly.getExecutableJs(),
      pythonProjection: this.state.pythonProjection,
      blocksUsed: this.state.blocksUsed,
      usedBlockTypes: this.blockly.getConnectedBlockTypes(),
      mode: 'STEP',
    });
  }

  public reset(): void {
    if (this.isDisposed) return;
    this.engine.reset();
    this.blockly.setLocked(false);
    this.blockly.highlightBlock(null);
    this.updateState({
      status: 'IDLE',
      activeLines: [],
      loopInfo: undefined,
      lastResult: null,
      errorMessage: null,
      ...getInitialHudCounts(this.state.level),
      cameraViewMode: this.scene.getCameraViewMode(),
    });
  }

  public clearWorkspace(): void {
    if (this.isDisposed) return;
    if (this.state.status === 'RUNNING' || this.state.status === 'STEP_PAUSED') {
      return;
    }

    this.engine.reset();
    this.isApplyingWorkspaceLoad = true;
    try {
      this.blockly.resetToStartBlock();
      this.blockly.highlightBlock(null);
    } finally {
      this.isApplyingWorkspaceLoad = false;
    }

    this.onBlockEditCallback?.(this.state.level.id, this.blockly.getStateJson(), false);

    this.updateState({
      status: 'IDLE',
      blocksUsed: this.blockly.getConnectedBlockCount(),
      pythonProjection: this.blockly.getPythonProjection(),
      activeLines: [],
      loopInfo: undefined,
      lastResult: null,
      errorMessage: null,
      ...getInitialHudCounts(this.state.level),
      cameraViewMode: this.scene.getCameraViewMode(),
    });
  }

  public setSpeed(speed: ExecutionSpeed): void {
    if (this.isDisposed) return;
    this.engine.setSpeed(speed);
    this.updateState({ speed });
  }

  public hoverBlockFromPython(blockId: string | null): void {
    if (this.isDisposed) return;
    if (this.state.status === 'RUNNING' || this.state.status === 'STEP_PAUSED') {
      return;
    }
    this.blockly.highlightBlock(blockId);
  }

  public rotateCameraLeft(): void {
    this.scene.rotateCameraLeft();
  }

  public rotateCameraRight(): void {
    this.scene.rotateCameraRight();
  }

  public resetCameraOrbit(): void {
    this.scene.resetCameraOrbit();
  }

  public toggleCameraViewMode(): void {
    if (this.isDisposed) return;
    const nextMode = this.scene.toggleCameraViewMode();
    this.updateState({ cameraViewMode: nextMode });
  }

  public getWorkspaceStateJson(): Record<string, unknown> {
    return this.blockly.getStateJson();
  }

  public resize(): void {
    if (this.isDisposed) return;
    this.blockly.resize();
    this.scene.resize();
  }

  public dispose(): void {
    if (this.isDisposed) return;
    this.isDisposed = true;
    this.engine.reset();
    this.blockly.dispose();
    this.scene.dispose();
  }

  private createEngine(simulation: WorldSimulation): ExecutionEngine {
    return new ExecutionEngine({
      simulation,
      player: this.scene,
      callbacks: {
        onStatusChange: (status) => {
          const locked = status === 'RUNNING' || status === 'STEP_PAUSED';
          this.blockly.setLocked(locked);
          this.updateState({ status });
        },
        onHighlight: (event) => {
          this.blockly.highlightBlock(event.blockId);
          this.updateState({
            activeLines: event.pythonLines,
            loopInfo: event.loopInfo,
          });
        },
        onOutcome: (outcome) => {
          const nextCarried =
            outcome.carriedItem !== undefined ? outcome.carriedItem : this.state.carriedItem;
          const nextDelivered =
            outcome.status === 'DROPPED' ? this.state.deliveredCount + 1 : this.state.deliveredCount;
          const nextYawDeg = ((outcome.toPose.yawDeg % 360) + 360) % 360;
          this.updateState({
            collectedCount: simulation.getCollectedIds().length,
            deliveredCount: nextDelivered,
            carriedItem: nextCarried,
            turnCount: this.state.turnCount + 1,
            catYawDeg: nextYawDeg,
          });
          this.onOutcomeCallback?.(outcome);
        },
        onComplete: (result) => {
          this.updateState({
            lastResult: result,
            loopInfo: undefined,
          });
          this.onCompleteCallback?.(result, this.state.level);
        },
        onError: (messagePtBr) => {
          this.updateState({ errorMessage: messagePtBr });
        },
      },
    });
  }

  private handleWorkspaceChanged(playSnap: boolean): void {
    if (this.isDisposed || this.isApplyingWorkspaceLoad) return;

    // ADR-003: editar após concluir ou falhar reseta automaticamente o personagem ao início
    const shouldResetHud = this.state.status === 'COMPLETED' || this.state.status === 'FAILED';
    if (shouldResetHud) {
      this.engine.reset();
    }

    this.onBlockEditCallback?.(this.state.level.id, this.blockly.getStateJson(), playSnap);

    this.updateState({
      blocksUsed: this.blockly.getConnectedBlockCount(),
      pythonProjection: this.blockly.getPythonProjection(),
      lastResult: null,
      errorMessage: null,
      ...(shouldResetHud
        ? {
            ...getInitialHudCounts(this.state.level),
            cameraViewMode: this.scene.getCameraViewMode(),
          }
        : {}),
    });
  }

  private updateState(patch: Partial<GameSessionState>): void {
    this.state = {
      ...this.state,
      ...patch,
    };
    this.onStateChange(this.state);
  }
}
