import { describe, expect, it } from 'vitest';
import { WorldSimulation } from '../simulation';
import type {
  GridLevelDefinition,
  HighlightEvent,
  IAnimationPlayer,
  LevelResult,
  Pose3D,
  PythonProjection,
  SimulationOutcome,
} from '../types';
import { ExecutionEngine } from './ExecutionEngine';

function createLevel(): GridLevelDefinition {
  return {
    id: 'engine-test-level',
    order: 1,
    title: 'Teste do Motor',
    subtitle: 'Subtítulo',
    hint: 'Dica',
    movementMode: 'grid',
    theme: 'meadow',
    pedagogy: {
      concept: 'laco',
      allowedBlocks: ['andar', 'repita'],
      idealBlockCount: 2,
      requireAllCollectibles: false,
    },
    world: {
      tileSize: 1,
      elevationStep: 0.5,
      legend: {
        G: { type: 'ground', height: 0, visual: 'grass' },
        T: { type: 'obstacle', height: 0, visual: 'tree' },
      },
      map: ['GGGGG', 'GGTGG'],
      start: { x: 0, z: 0, yawDeg: 90 },
      goal: { x: 3, z: 0 },
      collectibles: [],
    },
    camera: { offset: [0, 7, 7], lookAtOffset: [0, 0, 0] },
  };
}

class MockAnimationPlayer implements IAnimationPlayer {
  public playedOutcomes: SimulationOutcome[] = [];
  public victoryPlayed = false;
  public resetCalls = 0;
  public lastResetPose: Pose3D | null = null;
  public lastSpeedMultiplier = 1;
  private pendingReject: ((err: unknown) => void) | null = null;
  private pendingResolve: (() => void) | null = null;
  public holdAction = false;

  public playAction(
    outcome: SimulationOutcome,
    speedMultiplier: number,
    signal: AbortSignal,
  ): Promise<void> {
    this.playedOutcomes.push(outcome);
    this.lastSpeedMultiplier = speedMultiplier;

    if (signal.aborted) {
      const err = new Error('Aborted');
      err.name = 'AbortError';
      return Promise.reject(err);
    }

    if (!this.holdAction) {
      return Promise.resolve();
    }

    return new Promise<void>((resolve, reject) => {
      this.pendingResolve = resolve;
      this.pendingReject = reject;
      signal.addEventListener(
        'abort',
        () => {
          const err = new Error('Aborted');
          err.name = 'AbortError';
          this.pendingReject?.(err);
          this.pendingReject = null;
          this.pendingResolve = null;
        },
        { once: true },
      );
    });
  }

  public releaseHeldAction(): void {
    this.pendingResolve?.();
    this.pendingResolve = null;
    this.pendingReject = null;
  }

  public playVictory(): Promise<void> {
    this.victoryPlayed = true;
    return Promise.resolve();
  }

  public resetToPose(pose: Pose3D): void {
    this.resetCalls += 1;
    this.lastResetPose = pose;
  }
}

describe('ExecutionEngine (Etapa 3.2)', () => {
  it('executa laço com destaque sincronizado, selo Volta X de Y e 3 estrelas', async () => {
    const sim = new WorldSimulation(createLevel());
    const player = new MockAnimationPlayer();
    const highlights: HighlightEvent[] = [];
    let finalResult: LevelResult | null = null;

    const engine = new ExecutionEngine({
      simulation: sim,
      player,
      callbacks: {
        onHighlight: (ev) => highlights.push(ev),
        onComplete: (res) => {
          finalResult = res;
        },
      },
    });

    const projection: PythonProjection = {
      lines: [
        { lineNumber: 1, code: 'for i in range(3):', blockId: 'loop_1' },
        { lineNumber: 2, code: '    move_forward()', blockId: 'move_1' },
      ],
      blockToLines: new Map([
        ['loop_1', [1]],
        ['move_1', [2]],
      ]),
    };

    const jsCode = `
      for (let __i = 0; __i < 3; __i++) {
        await api.loopTick("loop_1", __i + 1, 3);
        await api.exec("MOVE_FORWARD", "move_1");
      }
    `;

    engine.setSpeed('fast');
    await engine.run({
      jsCode,
      pythonProjection: projection,
      blocksUsed: 2,
      mode: 'RUN',
    });

    expect(engine.getStatus()).toBe('COMPLETED');
    expect(player.victoryPlayed).toBe(true);
    expect(player.lastSpeedMultiplier).toBe(2);
    expect(player.playedOutcomes).toHaveLength(3);
    expect(finalResult).toMatchObject({
      passed: true,
      stars: 3,
      blocksUsed: 2,
    });

    const loopTicks = highlights.filter((h) => h.blockId === 'loop_1');
    expect(loopTicks.map((l) => l.loopInfo)).toEqual([
      { blockId: 'loop_1', current: 1, total: 3 },
      { blockId: 'loop_1', current: 2, total: 3 },
      { blockId: 'loop_1', current: 3, total: 3 },
    ]);
  });

  it('suporta modo Passo a Passo (STEP_PAUSED -> stepNext -> Continuar)', async () => {
    const sim = new WorldSimulation(createLevel());
    const player = new MockAnimationPlayer();
    const statuses: string[] = [];

    const engine = new ExecutionEngine({
      simulation: sim,
      player,
      callbacks: {
        onStatusChange: (s) => statuses.push(s),
      },
    });

    const projection: PythonProjection = {
      lines: [
        { lineNumber: 1, code: 'move_forward()', blockId: 'b1' },
        { lineNumber: 2, code: 'move_forward()', blockId: 'b2' },
        { lineNumber: 3, code: 'move_forward()', blockId: 'b3' },
      ],
      blockToLines: new Map([
        ['b1', [1]],
        ['b2', [2]],
        ['b3', [3]],
      ]),
    };

    const jsCode = `
      await api.exec("MOVE_FORWARD", "b1");
      await api.exec("MOVE_FORWARD", "b2");
      await api.exec("MOVE_FORWARD", "b3");
    `;

    const runPromise = engine.run({
      jsCode,
      pythonProjection: projection,
      blocksUsed: 3,
      mode: 'STEP',
    });

    await Promise.resolve();
    expect(engine.getStatus()).toBe('STEP_PAUSED');
    expect(player.playedOutcomes).toHaveLength(0);

    // Avança primeiro passo
    engine.stepNext();
    await new Promise((r) => setTimeout(r, 10));
    expect(player.playedOutcomes).toHaveLength(1);
    expect(engine.getStatus()).toBe('STEP_PAUSED');

    // Retoma continuamente clicando em Executar (mode: 'RUN')
    await engine.run({
      jsCode,
      pythonProjection: projection,
      blocksUsed: 3,
      mode: 'RUN',
    });
    await runPromise;

    expect(player.playedOutcomes).toHaveLength(3);
    expect(engine.getStatus()).toBe('COMPLETED');
    expect(statuses).toContain('STEP_PAUSED');
  });

  it('interrompe execução imediatamente ao chamar reset() durante animação em andamento', async () => {
    const sim = new WorldSimulation(createLevel());
    const player = new MockAnimationPlayer();
    player.holdAction = true;

    let completedCount = 0;
    const engine = new ExecutionEngine({
      simulation: sim,
      player,
      callbacks: {
        onComplete: () => {
          completedCount += 1;
        },
      },
    });

    const projection: PythonProjection = {
      lines: [{ lineNumber: 1, code: 'move_forward()', blockId: 'b1' }],
      blockToLines: new Map([['b1', [1]]]),
    };

    const runPromise = engine.run({
      jsCode: `await api.exec("MOVE_FORWARD", "b1"); await api.exec("MOVE_FORWARD", "b1");`,
      pythonProjection: projection,
      blocksUsed: 2,
      mode: 'RUN',
    });

    await Promise.resolve();
    expect(engine.getStatus()).toBe('RUNNING');

    engine.reset();
    await runPromise;

    expect(engine.getStatus()).toBe('IDLE');
    expect(completedCount).toBe(0);
    expect(player.playedOutcomes).toHaveLength(1);
    expect(sim.getCurrentPose()).toEqual({ x: 0, y: 0, z: 0, yawDeg: 90 });
  });

  it('dispara InfiniteLoopError quando ultrapassa maxSteps', async () => {
    const sim = new WorldSimulation(createLevel());
    const player = new MockAnimationPlayer();
    let capturedError: string | null = null;
    const results: LevelResult[] = [];

    const engine = new ExecutionEngine({
      simulation: sim,
      player,
      maxSteps: 5,
      callbacks: {
        onError: (msg) => {
          capturedError = msg;
        },
        onComplete: (res) => {
          results.push(res);
        },
      },
    });

    const projection: PythonProjection = {
      lines: [],
      blockToLines: new Map(),
    };

    await engine.run({
      jsCode: `for (let i = 0; i < 10; i++) { await api.exec("TURN_LEFT", "b1"); }`,
      pythonProjection: projection,
      blocksUsed: 2,
      mode: 'RUN',
    });

    expect(engine.getStatus()).toBe('FAILED');
    expect(capturedError).toContain('Muitos passos seguidos');
    expect(results[0]?.passed).toBe(false);
    expect(player.playedOutcomes).toHaveLength(5);
  });

  it('para execução imediatamente quando ocorre colisão fatal (BUMP_OBSTACLE)', async () => {
    const sim = new WorldSimulation(createLevel());
    const player = new MockAnimationPlayer();
    const results: LevelResult[] = [];

    const engine = new ExecutionEngine({
      simulation: sim,
      player,
      callbacks: {
        onComplete: (res) => {
          results.push(res);
        },
      },
    });

    const projection: PythonProjection = {
      lines: [],
      blockToLines: new Map(),
    };

    await engine.run({
      jsCode: `
        await api.exec("MOVE_FORWARD", "b1");
        await api.exec("MOVE_FORWARD", "b2");
        await api.exec("TURN_RIGHT", "b3");
        await api.exec("MOVE_FORWARD", "b4");
        await api.exec("MOVE_FORWARD", "b5");
      `,
      pythonProjection: projection,
      blocksUsed: 5,
      mode: 'RUN',
    });

    // Bateu na árvore em (2,1) no 4º comando, então o 5º não roda!
    expect(player.playedOutcomes).toHaveLength(4);
    expect(engine.getStatus()).toBe('FAILED');
    expect(results[0]?.passed).toBe(false);
    expect(results[0]?.failureReason).toContain('obstáculo');
  });

  it('executa rotinas (incluindo rotina chamando rotina) e interrompe recursão infinita', async () => {
    const sim = new WorldSimulation(createLevel());
    const player = new MockAnimationPlayer();
    const results: LevelResult[] = [];
    const highlights: HighlightEvent[] = [];

    const engine = new ExecutionEngine({
      simulation: sim,
      player,
      maxSteps: 10,
      callbacks: {
        onHighlight: (ev) => highlights.push(ev),
        onComplete: (res) => results.push(res),
      },
    });

    const projection: PythonProjection = {
      lines: [],
      blockToLines: new Map([
        ['call-1', [4]],
        ['m1', [2]],
      ]),
    };

    await engine.run({
      jsCode: `
        async function __fn_um_passo() {
          await api.exec("MOVE_FORWARD", "m1");
        }
        async function __fn_tres_passos() {
          await api.callRoutine("call-inner");
          await __fn_um_passo();
          await __fn_um_passo();
          await __fn_um_passo();
        }
        await api.callRoutine("call-1");
        await __fn_tres_passos();
      `,
      pythonProjection: projection,
      blocksUsed: 4,
      mode: 'RUN',
    });

    expect(engine.getStatus()).toBe('COMPLETED');
    expect(results[0]?.passed).toBe(true);
    expect(highlights.some((h) => h.blockId === 'call-1')).toBe(true);

    // Recursão infinita deve parar com InfiniteLoopError sem estourar pilha
    const infiniteResults: LevelResult[] = [];
    let infiniteErr = '';
    const guardedEngine = new ExecutionEngine({
      simulation: new WorldSimulation(createLevel()),
      player: new MockAnimationPlayer(),
      maxSteps: 6,
      callbacks: {
        onError: (msg) => {
          infiniteErr = msg;
        },
        onComplete: (res) => infiniteResults.push(res),
      },
    });

    await guardedEngine.run({
      jsCode: `
        async function __fn_loop() {
          await api.callRoutine("rec-call");
          await __fn_loop();
        }
        await api.callRoutine("start-call");
        await __fn_loop();
      `,
      pythonProjection: projection,
      blocksUsed: 2,
      mode: 'RUN',
    });

    expect(guardedEngine.getStatus()).toBe('FAILED');
    expect(infiniteErr).toContain('Muitos passos seguidos');
    expect(infiniteResults[0]?.passed).toBe(false);
  });

  it('interrompe laços vazios com loopTick e recursão via expressão de retorno (Etapa 10.5.1)', async () => {
    const emptyLoopErrs: string[] = [];
    const engine1 = new ExecutionEngine({
      simulation: new WorldSimulation(createLevel()),
      player: new MockAnimationPlayer(),
      maxSteps: 8,
      callbacks: {
        onError: (msg) => emptyLoopErrs.push(msg),
      },
    });

    await engine1.run({
      jsCode: `
        for (let a = 0; a < 20; a++) {
          await api.loopTick("outer", a + 1, 20);
        }
      `,
      pythonProjection: { lines: [], blockToLines: new Map() },
      blocksUsed: 1,
      mode: 'RUN',
    });

    expect(engine1.getStatus()).toBe('FAILED');
    expect(emptyLoopErrs[0]).toContain('Muitos passos seguidos');

    const retRecErrs: string[] = [];
    const engine2 = new ExecutionEngine({
      simulation: new WorldSimulation(createLevel()),
      player: new MockAnimationPlayer(),
      maxSteps: 6,
      callbacks: {
        onError: (msg) => retRecErrs.push(msg),
      },
    });

    await engine2.run({
      jsCode: `
        async function __fn_calcular(__arg0 = 0) {
          return (await api.callRoutine("ret-call"), await __fn_calcular(__arg0));
        }
        const __n = (await api.callRoutine("root-call"), await __fn_calcular(2));
        if (__n > 0) await api.exec("MOVE_FORWARD", "m1");
      `,
      pythonProjection: { lines: [], blockToLines: new Map() },
      blocksUsed: 3,
      mode: 'RUN',
    });

    expect(engine2.getStatus()).toBe('FAILED');
    expect(retRecErrs[0]).toContain('Muitos passos seguidos');
  });
});
