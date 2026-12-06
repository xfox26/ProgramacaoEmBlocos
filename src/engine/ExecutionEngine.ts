import {
  SPEED_MULTIPLIERS,
  type ActionType,
  type BlockTypeId,
  type ExecutionMode,
  type ExecutionSpeed,
  type ExecutionStatus,
  type HighlightEvent,
  type IAnimationPlayer,
  type LevelResult,
  type LoopIterationInfo,
  type PythonProjection,
  type SensorType,
  type SimulationOutcome,
} from '../types';
import type { WorldSimulation } from '../simulation';
import {
  ActionFailedError,
  ExecutionCancelledError,
  InfiniteLoopError,
  isAbortLikeError,
} from './ExecutionErrors';
import { StepGate } from './StepGate';

const DEFAULT_MAX_STEPS = 500;

interface RuntimeApi {
  exec(
    action: ActionType,
    blockId: string,
    actionParams?: { amount?: number; angleDeg?: number },
  ): Promise<void>;
  loopTick(blockId: string, current: number, total?: number): Promise<void>;
  callRoutine(blockId: string): Promise<void>;
  sensor(type: SensorType, blockId: string): Promise<boolean>;
}

type CompiledAsyncRunner = (api: RuntimeApi) => Promise<void>;

const AsyncFunctionCtor = Object.getPrototypeOf(async function () {})
  .constructor as new (argName: string, body: string) => CompiledAsyncRunner;

export interface ExecutionCallbacks {
  onStatusChange?: (status: ExecutionStatus) => void;
  onHighlight?: (event: HighlightEvent) => void;
  onOutcome?: (outcome: SimulationOutcome) => void;
  onComplete?: (result: LevelResult) => void;
  onError?: (messagePtBr: string) => void;
}

export interface ExecutionEngineOptions {
  simulation: WorldSimulation;
  player: IAnimationPlayer;
  callbacks?: ExecutionCallbacks;
  maxSteps?: number;
}

export interface RunExecutionParams {
  jsCode: string;
  pythonProjection: PythonProjection;
  blocksUsed: number;
  usedBlockTypes?: BlockTypeId[];
  mode: ExecutionMode;
}

/**
 * Motor de execução assíncrona sincronizado (ADR-006).
 * Coordena Blockly (destaque), PythonPanel (linhas), WorldSimulation (regras) e Scene3D (animações).
 */
export class ExecutionEngine {
  private readonly simulation: WorldSimulation;
  private readonly player: IAnimationPlayer;
  private readonly callbacks: ExecutionCallbacks;
  private readonly maxSteps: number;
  private readonly stepGate = new StepGate();

  private status: ExecutionStatus = 'IDLE';
  private speed: ExecutionSpeed = 'normal';
  private mode: ExecutionMode = 'RUN';
  private activeRunId = 0;
  private abortController: AbortController | null = null;

  constructor(options: ExecutionEngineOptions) {
    this.simulation = options.simulation;
    this.player = options.player;
    this.callbacks = options.callbacks ?? {};
    this.maxSteps = options.maxSteps ?? DEFAULT_MAX_STEPS;
  }

  public getStatus(): ExecutionStatus {
    return this.status;
  }

  public getSpeed(): ExecutionSpeed {
    return this.speed;
  }

  public setSpeed(speed: ExecutionSpeed): void {
    this.speed = speed;
  }

  public stepNext(): void {
    if (this.status === 'STEP_PAUSED') {
      this.stepGate.advance();
    }
  }

  public async run(params: RunExecutionParams): Promise<void> {
    // Se já está pausado no Passo a Passo e o usuário clicou em Continuar (RUN):
    if (this.status === 'STEP_PAUSED') {
      if (params.mode === 'RUN') {
        this.mode = 'RUN';
      }
      this.stepGate.advance();
      return;
    }

    if (this.status === 'RUNNING') {
      return;
    }

    if (params.jsCode.trim().length === 0) {
      this.callbacks.onError?.(
        'Encaixe pelo menos um bloco abaixo de "Quando clicar em Executar"!',
      );
      return;
    }

    this.activeRunId += 1;
    const myRunId = this.activeRunId;
    const controller = new AbortController();
    this.abortController = controller;
    this.mode = params.mode;

    this.simulation.reset();
    this.player.resetToPose(
      this.simulation.getInitialPose(),
      this.simulation.getInitialCollectibleIds(),
      this.simulation.getInitialWorldSnapshot(),
    );
    this.callbacks.onHighlight?.({ blockId: null, pythonLines: [] });
    this.setStatus('RUNNING');

    let stepCount = 0;
    let currentLoopInfo: LoopIterationInfo | undefined;
    const { blockToLines } = params.pythonProjection;

    const assertActive = () => {
      if (myRunId !== this.activeRunId || controller.signal.aborted) {
        throw new ExecutionCancelledError();
      }
    };

    const api: RuntimeApi = {
      loopTick: async (blockId: string, current: number, total?: number) => {
        assertActive();
        stepCount += 1;
        if (stepCount > this.maxSteps) {
          throw new InfiniteLoopError();
        }
        currentLoopInfo = { blockId, current, total };
        this.callbacks.onHighlight?.({
          blockId,
          pythonLines: blockToLines.get(blockId) ?? [],
          loopInfo: currentLoopInfo,
        });
      },

      callRoutine: async (blockId: string) => {
        assertActive();
        stepCount += 1;
        if (stepCount > this.maxSteps) {
          throw new InfiniteLoopError();
        }
        this.callbacks.onHighlight?.({
          blockId,
          pythonLines: blockToLines.get(blockId) ?? [],
          loopInfo: currentLoopInfo,
        });
      },

      sensor: async (type: SensorType, _blockId: string) => {
        assertActive();
        stepCount += 1;
        if (stepCount > this.maxSteps) {
          throw new InfiniteLoopError();
        }
        return this.simulation.checkSensor(type);
      },

      exec: async (
        action: ActionType,
        blockId: string,
        actionParams?: { amount?: number; angleDeg?: number },
      ) => {
        assertActive();
        stepCount += 1;
        if (stepCount > this.maxSteps) {
          throw new InfiniteLoopError();
        }

        const pythonLines = blockToLines.get(blockId) ?? [];

        if (this.mode === 'STEP') {
          this.setStatus('STEP_PAUSED');
          this.callbacks.onHighlight?.({
            blockId,
            pythonLines,
            loopInfo: currentLoopInfo,
          });
          await this.stepGate.waitNext();
          assertActive();
          this.setStatus('RUNNING');
        }

        this.callbacks.onHighlight?.({
          blockId,
          pythonLines,
          loopInfo: currentLoopInfo,
        });

        const outcome = this.simulation.applyAction({
          type: action,
          blockId,
          ...(actionParams?.amount !== undefined ? { amount: actionParams.amount } : {}),
          ...(actionParams?.angleDeg !== undefined ? { angleDeg: actionParams.angleDeg } : {}),
        });
        this.callbacks.onOutcome?.(outcome);

        await this.player.playAction(
          outcome,
          SPEED_MULTIPLIERS[this.speed],
          controller.signal,
        );
        assertActive();

        if (outcome.fatal) {
          throw new ActionFailedError(outcome);
        }
      },
    };

    try {
      const compiledRunner = new AsyncFunctionCtor('api', params.jsCode);
      await compiledRunner(api);
      assertActive();

      this.callbacks.onHighlight?.({ blockId: null, pythonLines: [] });
      const goalCheck = this.simulation.isGoalReached();
      const level = this.simulation.getLevel();

      if (goalCheck.reached) {
        this.setStatus('COMPLETED');
        try {
          await this.player.playVictory(controller.signal);
        } catch (victoryErr) {
          if (!isAbortLikeError(victoryErr)) {
            throw victoryErr;
          }
        }
        if (myRunId !== this.activeRunId) return;

        const missingRequiredBlocks = this.simulation.getMissingRequiredBlocks(
          params.usedBlockTypes,
        );
        this.callbacks.onComplete?.({
          levelId: level.id,
          passed: true,
          stars: this.simulation.evaluateStarRating(params.blocksUsed, params.usedBlockTypes),
          blocksUsed: params.blocksUsed,
          idealBlockCount: level.pedagogy.idealBlockCount,
          collectedIds: this.simulation.getCollectedIds(),
          ...(missingRequiredBlocks.length > 0 ? { missingRequiredBlocks } : {}),
        });
      } else {
        this.setStatus('FAILED');
        this.callbacks.onComplete?.({
          levelId: level.id,
          passed: false,
          stars: 0,
          blocksUsed: params.blocksUsed,
          idealBlockCount: level.pedagogy.idealBlockCount,
          collectedIds: this.simulation.getCollectedIds(),
          failureReason: goalCheck.reasonPtBr,
        });
      }
    } catch (error) {
      if (isAbortLikeError(error) || myRunId !== this.activeRunId) {
        return;
      }

      this.callbacks.onHighlight?.({ blockId: null, pythonLines: [] });
      const level = this.simulation.getLevel();

      if (error instanceof ActionFailedError) {
        this.setStatus('FAILED');
        this.callbacks.onComplete?.({
          levelId: level.id,
          passed: false,
          stars: 0,
          blocksUsed: params.blocksUsed,
          idealBlockCount: level.pedagogy.idealBlockCount,
          collectedIds: this.simulation.getCollectedIds(),
          failureReason: error.outcome.messagePtBr,
        });
        return;
      }

      const message =
        error instanceof InfiniteLoopError
          ? error.message
          : 'Ocorreu um erro inesperado ao executar os blocos.';

      this.setStatus('FAILED');
      this.callbacks.onError?.(message);
      this.callbacks.onComplete?.({
        levelId: level.id,
        passed: false,
        stars: 0,
        blocksUsed: params.blocksUsed,
        idealBlockCount: level.pedagogy.idealBlockCount,
        collectedIds: this.simulation.getCollectedIds(),
        failureReason: message,
      });
    } finally {
      if (this.abortController === controller) {
        this.abortController = null;
      }
    }
  }

  /**
   * Interrompe imediatamente qualquer execução/animação/pausa e restaura o estado IDLE.
   */
  public reset(): void {
    this.activeRunId += 1;
    if (this.abortController) {
      this.abortController.abort();
      this.abortController = null;
    }
    this.stepGate.cancel();
    this.simulation.reset();
    this.player.resetToPose(
      this.simulation.getInitialPose(),
      this.simulation.getInitialCollectibleIds(),
      this.simulation.getInitialWorldSnapshot(),
    );
    this.callbacks.onHighlight?.({ blockId: null, pythonLines: [] });
    this.setStatus('IDLE');
  }

  private setStatus(nextStatus: ExecutionStatus): void {
    if (this.status === nextStatus) return;
    this.status = nextStatus;
    this.callbacks.onStatusChange?.(nextStatus);
  }
}
