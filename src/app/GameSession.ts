import { BlocklyController } from '../blockly';
import { ExecutionEngine } from '../engine';
import {
  PythonCompileError,
  buildPythonProjectionFromSource,
  compilePythonForLevel,
  countExecutableSourceLines,
} from '../pythonRuntime';
import { WorldSimulation } from '../simulation';
import type {
  CameraElevationPreset,
  CameraViewMode,
  CarriedItemInfo,
  CodingMode,
  ExecutionSpeed,
  ExecutionStatus,
  GraphicsQuality,
  LevelDefinition,
  LevelResult,
  LoopIterationInfo,
  PythonProjection,
  SimulationOutcome,
} from '../types';
import { Scene3DController, type SceneAudioEvent } from '../world3d';

export interface GameSessionState {
  level: LevelDefinition;
  codingMode: CodingMode;
  toolboxGrouped: boolean;
  pythonSource: string;
  pythonErrorLine: number | null;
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
  cameraElevation: CameraElevationPreset;
  graphicsQuality: GraphicsQuality;
  catYawDeg: number;
  hoveredBlockId: string | null;
}

export interface GameSessionOptions {
  blocklyContainer: HTMLElement;
  sceneContainer: HTMLElement;
  initialLevel: LevelDefinition;
  initialCodingMode?: CodingMode;
  initialToolboxGrouped?: boolean;
  initialGraphicsQuality?: GraphicsQuality;
  initialSpeed?: ExecutionSpeed;
  initialWorkspaceState?: Record<string, unknown>;
  initialPythonSource?: string;
  onStateChange: (state: GameSessionState) => void;
  onComplete?: (result: LevelResult, level: LevelDefinition, codingMode: CodingMode) => void;
  onOutcome?: (outcome: SimulationOutcome) => void;
  onSceneAudioEvent?: (event: SceneAudioEvent) => void;
  onBlockEdit?: (
    levelId: string,
    workspaceJson: Record<string, unknown>,
    playSnap: boolean,
  ) => void;
  onPythonEdit?: (levelId: string, code: string) => void;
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
 * Fachada TypeScript pura que conecta BlocklyController, pythonRuntime (Modo Hardcore),
 * ExecutionEngine, WorldSimulation e Scene3DController (Etapa 3.3 / 12.2).
 */
export class GameSession {
  private readonly blockly: BlocklyController;
  private readonly scene: Scene3DController;
  private readonly onStateChange: (state: GameSessionState) => void;
  private readonly onCompleteCallback?: (
    result: LevelResult,
    level: LevelDefinition,
    codingMode: CodingMode,
  ) => void;
  private readonly onOutcomeCallback?: (outcome: SimulationOutcome) => void;
  private readonly onBlockEditCallback?: (
    levelId: string,
    workspaceJson: Record<string, unknown>,
    playSnap: boolean,
  ) => void;
  private readonly onPythonEditCallback?: (levelId: string, code: string) => void;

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
    this.onPythonEditCallback = options.onPythonEdit;

    const initialToolboxGrouped = Boolean(options.initialToolboxGrouped);
    const initialGraphicsQuality: GraphicsQuality = options.initialGraphicsQuality ?? 'high';
    const initialSpeed: ExecutionSpeed = options.initialSpeed ?? 'normal';

    this.scene = new Scene3DController(options.sceneContainer, {
      initialQuality: initialGraphicsQuality,
      onAudioEvent: options.onSceneAudioEvent,
      onCameraElevationChange: (preset) => {
        if (!this.isDisposed && this.state) {
          this.updateState({ cameraElevation: preset });
        }
      },
    });
    this.blockly = new BlocklyController(options.blocklyContainer, {
      allowedBlocks: options.initialLevel.pedagogy.allowedBlocks,
      toolboxGrouped: initialToolboxGrouped,
      initialTheme: options.initialLevel.theme,
      onWorkspaceChange: (meta) => {
        this.handleWorkspaceChanged(meta.playSnap);
      },
      onBlockHover: (blockId) => {
        if (!this.isDisposed && this.state && this.state.hoveredBlockId !== blockId) {
          this.updateState({ hoveredBlockId: blockId });
        }
      },
    });

    this.simulation = new WorldSimulation(options.initialLevel);
    this.engine = this.createEngine(this.simulation);

    const initialCodingMode = options.initialCodingMode ?? 'blocks';
    const initialPythonSource = options.initialPythonSource ?? '';

    this.state = {
      level: options.initialLevel,
      codingMode: initialCodingMode,
      toolboxGrouped: initialToolboxGrouped,
      pythonSource: initialPythonSource,
      pythonErrorLine: null,
      status: 'IDLE',
      speed: initialSpeed,
      blocksUsed:
        initialCodingMode === 'python_hardcore'
          ? countExecutableSourceLines(initialPythonSource)
          : this.blockly.getConnectedBlockCount(),
      pythonProjection:
        initialCodingMode === 'python_hardcore'
          ? buildPythonProjectionFromSource(initialPythonSource)
          : this.blockly.getPythonProjection(),
      activeLines: [],
      loopInfo: undefined,
      lastResult: null,
      errorMessage: null,
      cameraElevation: 'normal',
      graphicsQuality: initialGraphicsQuality,
      hoveredBlockId: null,
      ...getInitialHudCounts(options.initialLevel),
    };

    this.loadLevel(
      options.initialLevel,
      options.initialWorkspaceState,
      options.initialPythonSource,
    );
  }

  public getState(): GameSessionState {
    return this.state;
  }

  public loadLevel(
    level: LevelDefinition,
    savedWorkspaceState?: Record<string, unknown>,
    savedPythonCode?: string,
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
      this.blockly.setThemeMode(level.theme);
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

    const nextPythonSource = savedPythonCode ?? '';
    const isHardcore = this.state.codingMode === 'python_hardcore';

    this.updateState({
      level,
      pythonSource: nextPythonSource,
      pythonErrorLine: null,
      status: 'IDLE',
      blocksUsed: isHardcore
        ? countExecutableSourceLines(nextPythonSource)
        : this.blockly.getConnectedBlockCount(),
      pythonProjection: isHardcore
        ? buildPythonProjectionFromSource(nextPythonSource)
        : this.blockly.getPythonProjection(),
      activeLines: [],
      loopInfo: undefined,
      lastResult: null,
      errorMessage: null,
      ...getInitialHudCounts(level),
      cameraViewMode: this.scene.getCameraViewMode(),
    });
  }

  public setCodingMode(mode: CodingMode, savedPythonCode?: string): void {
    if (this.isDisposed || this.state.codingMode === mode) return;

    this.engine.reset();
    this.blockly.setLocked(false);
    this.blockly.highlightBlock(null);

    const nextPythonSource =
      savedPythonCode !== undefined ? savedPythonCode : this.state.pythonSource;
    const isHardcore = mode === 'python_hardcore';

    this.updateState({
      codingMode: mode,
      pythonSource: nextPythonSource,
      pythonErrorLine: null,
      status: 'IDLE',
      blocksUsed: isHardcore
        ? countExecutableSourceLines(nextPythonSource)
        : this.blockly.getConnectedBlockCount(),
      pythonProjection: isHardcore
        ? buildPythonProjectionFromSource(nextPythonSource)
        : this.blockly.getPythonProjection(),
      activeLines: [],
      loopInfo: undefined,
      lastResult: null,
      errorMessage: null,
      ...getInitialHudCounts(this.state.level),
      cameraViewMode: this.scene.getCameraViewMode(),
    });
  }

  public setToolboxGrouped(grouped: boolean): void {
    if (this.isDisposed || this.state.toolboxGrouped === grouped) return;
    if (this.state.status === 'RUNNING' || this.state.status === 'STEP_PAUSED') {
      return;
    }

    this.isApplyingWorkspaceLoad = true;
    try {
      this.blockly.setToolboxGrouped(grouped);
    } finally {
      this.isApplyingWorkspaceLoad = false;
    }

    this.updateState({ toolboxGrouped: grouped });
  }

  public setPythonSource(code: string): void {
    if (this.isDisposed) return;
    if (this.state.status === 'RUNNING' || this.state.status === 'STEP_PAUSED') {
      return;
    }

    const shouldResetHud = this.state.status === 'COMPLETED' || this.state.status === 'FAILED';
    if (shouldResetHud) {
      this.engine.reset();
    }

    this.onPythonEditCallback?.(this.state.level.id, code);

    this.updateState({
      pythonSource: code,
      pythonErrorLine: null,
      blocksUsed:
        this.state.codingMode === 'python_hardcore'
          ? countExecutableSourceLines(code)
          : this.state.blocksUsed,
      pythonProjection:
        this.state.codingMode === 'python_hardcore'
          ? buildPythonProjectionFromSource(code)
          : this.state.pythonProjection,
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

    await this.startExecution('RUN');
  }

  public async step(): Promise<void> {
    if (this.isDisposed) return;

    if (this.state.status === 'STEP_PAUSED') {
      this.engine.stepNext();
      return;
    }

    await this.startExecution('STEP');
  }

  private async startExecution(mode: 'RUN' | 'STEP'): Promise<void> {
    this.updateState({
      lastResult: null,
      errorMessage: null,
      pythonErrorLine: null,
      ...getInitialHudCounts(this.state.level),
      cameraViewMode: this.scene.getCameraViewMode(),
    });

    if (this.state.codingMode === 'python_hardcore') {
      try {
        const compiled = compilePythonForLevel(this.state.pythonSource, this.state.level);
        this.updateState({
          blocksUsed: compiled.statementCount,
          pythonProjection: compiled.pythonProjection,
          pythonErrorLine: null,
        });
        await this.engine.run({
          jsCode: compiled.jsCode,
          pythonProjection: compiled.pythonProjection,
          blocksUsed: compiled.statementCount,
          usedBlockTypes: compiled.usedBlockTypes,
          mode,
        });
      } catch (err) {
        if (err instanceof PythonCompileError) {
          this.updateState({
            errorMessage: err.messagePtBr,
            pythonErrorLine: err.line,
          });
          return;
        }
        this.updateState({
          errorMessage: 'Não foi possível ler o código Python. Confira a sintaxe e tente novamente.',
        });
      }
      return;
    }

    await this.engine.run({
      jsCode: this.blockly.getExecutableJs(),
      pythonProjection: this.state.pythonProjection,
      blocksUsed: this.state.blocksUsed,
      usedBlockTypes: this.blockly.getConnectedBlockTypes(),
      mode,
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
      pythonErrorLine: null,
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

    if (this.state.codingMode === 'python_hardcore') {
      this.onPythonEditCallback?.(this.state.level.id, '');
      this.updateState({
        pythonSource: '',
        pythonErrorLine: null,
        status: 'IDLE',
        blocksUsed: 0,
        pythonProjection: { lines: [], blockToLines: new Map() },
        activeLines: [],
        loopInfo: undefined,
        lastResult: null,
        errorMessage: null,
        ...getInitialHudCounts(this.state.level),
        cameraViewMode: this.scene.getCameraViewMode(),
      });
      return;
    }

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
    if (
      this.state.codingMode === 'python_hardcore' ||
      this.state.status === 'RUNNING' ||
      this.state.status === 'STEP_PAUSED'
    ) {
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

  public cycleCameraElevation(): CameraElevationPreset {
    if (this.isDisposed) return this.state.cameraElevation;
    const next = this.scene.cycleCameraElevation();
    this.updateState({ cameraElevation: next });
    return next;
  }

  public setGraphicsQuality(quality: GraphicsQuality): void {
    if (this.isDisposed) return;
    this.scene.setQuality(quality);
    this.updateState({ graphicsQuality: quality });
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
          if (this.state.codingMode === 'blocks') {
            this.blockly.highlightBlock(event.blockId);
          }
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
          if (!result.passed && !this.state.errorMessage) {
            this.scene.playDisappointed();
          }
          this.updateState({
            lastResult: result,
            loopInfo: undefined,
          });
          this.onCompleteCallback?.(result, this.state.level, this.state.codingMode);
        },
        onError: (messagePtBr) => {
          this.updateState({ errorMessage: messagePtBr });
        },
      },
    });
  }

  private handleWorkspaceChanged(playSnap: boolean): void {
    if (this.isDisposed || this.isApplyingWorkspaceLoad) return;

    const shouldResetHud = this.state.status === 'COMPLETED' || this.state.status === 'FAILED';
    if (shouldResetHud) {
      this.engine.reset();
    }

    if (playSnap) {
      this.scene.nudgeCatHappy();
    }

    this.onBlockEditCallback?.(this.state.level.id, this.blockly.getStateJson(), playSnap);

    if (this.state.codingMode === 'python_hardcore') {
      return;
    }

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
