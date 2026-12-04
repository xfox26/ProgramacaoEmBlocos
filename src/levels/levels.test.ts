import * as Blockly from 'blockly';
import { describe, expect, it } from 'vitest';
import {
  START_BLOCK_TYPE,
  generateExecutableJsFromWorkspace,
  generatePythonFromWorkspace,
  registerMvpBlocks,
} from '../blockly';
import { ExecutionEngine } from '../engine';
import { WorldSimulation } from '../simulation';
import type {
  GridLevelDefinition,
  IAnimationPlayer,
  LevelResult,
  Pose3D,
} from '../types';
import { MVP_LEVELS, validateGridLevel } from './index';

const NOOP_PLAYER: IAnimationPlayer = {
  playAction: () => Promise.resolve(),
  playVictory: () => Promise.resolve(),
  resetToPose: (_pose: Pose3D) => undefined,
};

function countConnectedBlocks(workspace: Blockly.Workspace): number {
  const start = workspace.getBlocksByType(START_BLOCK_TYPE, false)[0];
  const first = start?.getNextBlock();
  return first ? first.getDescendants(false).length : 0;
}

async function runWorkspaceAgainstLevel(
  level: GridLevelDefinition,
  buildChain: (workspace: Blockly.Workspace, start: Blockly.Block) => void,
): Promise<LevelResult> {
  registerMvpBlocks();
  const workspace = new Blockly.Workspace();

  try {
    const start = workspace.newBlock(START_BLOCK_TYPE);
    buildChain(workspace, start);

    const blocksUsed = countConnectedBlocks(workspace);
    const jsCode = generateExecutableJsFromWorkspace(workspace);
    const pythonProjection = generatePythonFromWorkspace(workspace);

    const sim = new WorldSimulation(level);
    const results: LevelResult[] = [];
    const engine = new ExecutionEngine({
      simulation: sim,
      player: NOOP_PLAYER,
      callbacks: {
        onComplete: (res) => results.push(res),
      },
    });

    await engine.run({
      jsCode,
      pythonProjection,
      blocksUsed,
      mode: 'RUN',
    });

    if (!results[0]) {
      throw new Error(`Nenhum resultado retornado para ${level.id}`);
    }
    return results[0];
  } finally {
    workspace.dispose();
  }
}

function chainBlocks(blocks: Blockly.Block[]): void {
  for (let i = 0; i < blocks.length - 1; i++) {
    blocks[i]!.nextConnection!.connect(blocks[i + 1]!.previousConnection!);
  }
}

describe('Validação e Solubilidade das 5 Fases do MVP (Etapa 4.1 / M7)', () => {
  it('carrega as 5 fases em ordem e valida integridade dos mapas JSON', () => {
    expect(MVP_LEVELS).toHaveLength(5);
    expect(MVP_LEVELS.map((l) => l.order)).toEqual([1, 2, 3, 4, 5]);
    for (const level of MVP_LEVELS) {
      if (level.movementMode === 'grid') {
        expect(() => validateGridLevel(level)).not.toThrow();
      }
    }
  });

  it('Fase 1 (Primeiros Passos): solução ideal atinge 3 estrelas', async () => {
    const level = MVP_LEVELS[0] as GridLevelDefinition;
    const result = await runWorkspaceAgainstLevel(level, (ws, start) => {
      chainBlocks([
        start,
        ws.newBlock('andar'),
        ws.newBlock('andar'),
        ws.newBlock('andar'),
      ]);
    });

    expect(result.passed).toBe(true);
    expect(result.stars).toBe(3);
    expect(result.blocksUsed).toBe(level.pedagogy.idealBlockCount);
  });

  it('Fase 2 (A Curva do Caminho): solução ideal atinge 3 estrelas', async () => {
    const level = MVP_LEVELS[1] as GridLevelDefinition;
    const result = await runWorkspaceAgainstLevel(level, (ws, start) => {
      chainBlocks([
        start,
        ws.newBlock('andar'),
        ws.newBlock('andar'),
        ws.newBlock('virar_direita'),
        ws.newBlock('andar'),
        ws.newBlock('virar_esquerda'),
        ws.newBlock('andar'),
        ws.newBlock('andar'),
      ]);
    });

    expect(result.passed).toBe(true);
    expect(result.stars).toBe(3);
    expect(result.blocksUsed).toBe(level.pedagogy.idealBlockCount);
  });

  it('Fase 3 (Pulo e Tesouro!): solução ideal atinge 3 estrelas', async () => {
    const level = MVP_LEVELS[2] as GridLevelDefinition;
    const result = await runWorkspaceAgainstLevel(level, (ws, start) => {
      chainBlocks([
        start,
        ws.newBlock('andar'),
        ws.newBlock('pular'),
        ws.newBlock('pegar'),
        ws.newBlock('pular'),
      ]);
    });

    expect(result.passed).toBe(true);
    expect(result.stars).toBe(3);
    expect(result.blocksUsed).toBe(level.pedagogy.idealBlockCount);
  });

  it('Fase 4 (A Ponte Comprida): laço atinge 3★ e solução manual atinge 2★', async () => {
    const level = MVP_LEVELS[3] as GridLevelDefinition;

    const loopResult = await runWorkspaceAgainstLevel(level, (ws, start) => {
      const loop = ws.newBlock('repita');
      loop.setFieldValue(5, 'TIMES');
      const move = ws.newBlock('andar');
      start.nextConnection!.connect(loop.previousConnection!);
      loop.getInput('DO')!.connection!.connect(move.previousConnection!);
    });

    expect(loopResult.passed).toBe(true);
    expect(loopResult.stars).toBe(3);
    expect(loopResult.blocksUsed).toBe(2);

    const manualResult = await runWorkspaceAgainstLevel(level, (ws, start) => {
      chainBlocks([
        start,
        ws.newBlock('andar'),
        ws.newBlock('andar'),
        ws.newBlock('andar'),
        ws.newBlock('andar'),
        ws.newBlock('andar'),
      ]);
    });

    expect(manualResult.passed).toBe(true);
    expect(manualResult.stars).toBe(2);
    expect(manualResult.blocksUsed).toBe(5);
  });

  it('Fase 5 (Volta na Praça): laço composto atinge 3 estrelas coletando os 3 novelos', async () => {
    const level = MVP_LEVELS[4] as GridLevelDefinition;
    const result = await runWorkspaceAgainstLevel(level, (ws, start) => {
      const loop = ws.newBlock('repita');
      loop.setFieldValue(3, 'TIMES');
      const m1 = ws.newBlock('andar');
      const m2 = ws.newBlock('andar');
      const pick = ws.newBlock('pegar');
      const turn = ws.newBlock('virar_direita');

      start.nextConnection!.connect(loop.previousConnection!);
      loop.getInput('DO')!.connection!.connect(m1.previousConnection!);
      chainBlocks([m1, m2, pick, turn]);
    });

    expect(result.passed).toBe(true);
    expect(result.stars).toBe(3);
    expect(result.blocksUsed).toBe(level.pedagogy.idealBlockCount);
    expect(result.collectedIds).toEqual(['yarn-1', 'yarn-2', 'yarn-3']);
  });
});
