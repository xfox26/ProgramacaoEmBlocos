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
import { MVP_LEVELS, getLevelById, validateGridLevel } from './index';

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

describe('Validação e Solubilidade das Missões (Blocos A, B e C)', () => {
  it('carrega as missões em ordem e valida integridade dos mapas JSON', () => {
    expect(MVP_LEVELS).toHaveLength(19);
    expect(MVP_LEVELS.map((l) => l.order)).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19,
    ]);
    expect(MVP_LEVELS.map((l) => l.missionCode)).toEqual([
      'A.1',
      'A.2',
      'A.3',
      'A.4',
      'A.5',
      'B.1',
      'B.2',
      'B.3',
      'B.4',
      'B.5',
      'B.6',
      'B.7',
      'C.1',
      'C.2',
      'C.3',
      'C.4',
      'C.5',
      'C.6',
      'C.7',
    ]);
    for (const level of MVP_LEVELS) {
      if (level.movementMode === 'grid') {
        expect(() => validateGridLevel(level)).not.toThrow();
      }
    }
  });

  it('A.1 (Primeiros Passos): solução ideal atinge 3 estrelas', async () => {
    const level = getLevelById('level-01') as GridLevelDefinition;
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

  it('A.2 (A Curva do Caminho): solução ideal atinge 3 estrelas', async () => {
    const level = getLevelById('level-02') as GridLevelDefinition;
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

  it('A.3 (Labirinto do Jardim): curvas complexas atingem 3 estrelas', async () => {
    const level = getLevelById('level-a3') as GridLevelDefinition;
    const result = await runWorkspaceAgainstLevel(level, (ws, start) => {
      chainBlocks([
        start,
        ws.newBlock('andar'),
        ws.newBlock('andar'),
        ws.newBlock('virar_direita'),
        ws.newBlock('andar'),
        ws.newBlock('andar'),
        ws.newBlock('virar_esquerda'),
        ws.newBlock('andar'),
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

  it('A.4 (Pulo e Tesouro!): solução ideal atinge 3 estrelas', async () => {
    const level = getLevelById('level-03') as GridLevelDefinition;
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

  it('A.5 (Saltos na Trilha): poças múltiplas, coleta e escada atingem 3 estrelas', async () => {
    const level = getLevelById('level-a5') as GridLevelDefinition;
    const result = await runWorkspaceAgainstLevel(level, (ws, start) => {
      chainBlocks([
        start,
        ws.newBlock('pular'),
        ws.newBlock('virar_direita'),
        ws.newBlock('pular'),
        ws.newBlock('pegar'),
        ws.newBlock('virar_esquerda'),
        ws.newBlock('pular'),
        ws.newBlock('pular'),
      ]);
    });

    expect(result.passed).toBe(true);
    expect(result.stars).toBe(3);
    expect(result.blocksUsed).toBe(level.pedagogy.idealBlockCount);
    expect(result.collectedIds).toEqual(['fish-1']);
  });

  it('B.1 (A Ponte Comprida): laço atinge 3★ e solução manual atinge 2★', async () => {
    const level = getLevelById('level-04') as GridLevelDefinition;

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

  it('B.2 (Volta na Praça): laço composto atinge 3 estrelas coletando os 3 novelos', async () => {
    const level = getLevelById('level-05') as GridLevelDefinition;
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

  it('B.3 (Saltos em Série): loop + pulo + coleta atinge 3 estrelas', async () => {
    const level = getLevelById('level-b3') as GridLevelDefinition;
    const result = await runWorkspaceAgainstLevel(level, (ws, start) => {
      const loop = ws.newBlock('repita');
      loop.setFieldValue(3, 'TIMES');
      const move = ws.newBlock('andar');
      const jump = ws.newBlock('pular');
      const pick = ws.newBlock('pegar');

      start.nextConnection!.connect(loop.previousConnection!);
      loop.getInput('DO')!.connection!.connect(move.previousConnection!);
      chainBlocks([move, jump, pick]);
    });

    expect(result.passed).toBe(true);
    expect(result.stars).toBe(3);
    expect(result.blocksUsed).toBe(level.pedagogy.idealBlockCount);
    expect(result.collectedIds).toEqual(['fish-1', 'fish-2', 'fish-3']);
  });

  it('B.4 (Entregas Coloridas): pegar e soltar por cor com mochila 1 item atinge 3 estrelas', async () => {
    const level = getLevelById('level-b4') as GridLevelDefinition;
    const result = await runWorkspaceAgainstLevel(level, (ws, start) => {
      chainBlocks([
        start,
        ws.newBlock('andar'),
        ws.newBlock('pegar'),
        ws.newBlock('andar'),
        ws.newBlock('soltar'),
        ws.newBlock('andar'),
        ws.newBlock('virar_direita'),
        ws.newBlock('andar'),
        ws.newBlock('pegar'),
        ws.newBlock('andar'),
        ws.newBlock('soltar'),
        ws.newBlock('virar_direita'),
        ws.newBlock('andar'),
      ]);
    });

    expect(result.passed).toBe(true);
    expect(result.stars).toBe(3);
    expect(result.blocksUsed).toBe(level.pedagogy.idealBlockCount);
  });

  it('B.5 (Expressinho dos Novelos): loop + pegar/soltar atinge 3 estrelas', async () => {
    const level = getLevelById('level-b5') as GridLevelDefinition;
    const result = await runWorkspaceAgainstLevel(level, (ws, start) => {
      const loop = ws.newBlock('repita');
      loop.setFieldValue(3, 'TIMES');
      const m1 = ws.newBlock('andar');
      const pick = ws.newBlock('pegar');
      const m2 = ws.newBlock('andar');
      const drop = ws.newBlock('soltar');
      const finalMove = ws.newBlock('andar');

      start.nextConnection!.connect(loop.previousConnection!);
      loop.getInput('DO')!.connection!.connect(m1.previousConnection!);
      chainBlocks([m1, pick, m2, drop]);
      loop.nextConnection!.connect(finalMove.previousConnection!);
    });

    expect(result.passed).toBe(true);
    expect(result.stars).toBe(3);
    expect(result.blocksUsed).toBe(level.pedagogy.idealBlockCount);
  });

  it('B.6 (Escada Repetida): loop aninhado atinge 3 estrelas', async () => {
    const level = getLevelById('level-b6') as GridLevelDefinition;
    const result = await runWorkspaceAgainstLevel(level, (ws, start) => {
      const outer = ws.newBlock('repita');
      outer.setFieldValue(3, 'TIMES');
      const inner = ws.newBlock('repita');
      inner.setFieldValue(4, 'TIMES');
      const move = ws.newBlock('andar');
      const turn = ws.newBlock('virar_direita');

      start.nextConnection!.connect(outer.previousConnection!);
      outer.getInput('DO')!.connection!.connect(inner.previousConnection!);
      inner.getInput('DO')!.connection!.connect(move.previousConnection!);
      inner.nextConnection!.connect(turn.previousConnection!);
    });

    expect(result.passed).toBe(true);
    expect(result.stars).toBe(3);
    expect(result.blocksUsed).toBe(level.pedagogy.idealBlockCount);
  });

  it('B.7 (Fábrica de Carinho): loop aninhado + entregas por cor atinge 3 estrelas', async () => {
    const level = getLevelById('level-b7') as GridLevelDefinition;
    const result = await runWorkspaceAgainstLevel(level, (ws, start) => {
      const outer = ws.newBlock('repita');
      outer.setFieldValue(3, 'TIMES');
      const inner = ws.newBlock('repita');
      inner.setFieldValue(3, 'TIMES');
      const walk = ws.newBlock('andar');
      const pick = ws.newBlock('pegar');
      const stepToBasket = ws.newBlock('andar');
      const drop = ws.newBlock('soltar');
      const turn = ws.newBlock('virar_direita');
      const finalStep = ws.newBlock('andar');

      start.nextConnection!.connect(outer.previousConnection!);
      outer.getInput('DO')!.connection!.connect(inner.previousConnection!);
      inner.getInput('DO')!.connection!.connect(walk.previousConnection!);
      chainBlocks([inner, pick, stepToBasket, drop, turn]);
      outer.nextConnection!.connect(finalStep.previousConnection!);
    });

    expect(result.passed).toBe(true);
    expect(result.stars).toBe(3);
    expect(result.blocksUsed).toBe(level.pedagogy.idealBlockCount);
  });

  it('C.1 (Silêncio na Grama Alta): esperar e esconder permitem passar 1 cão com 3 estrelas e detecta falha sem esconder', async () => {
    const level = getLevelById('level-c1') as GridLevelDefinition;

    // Tentativa ingênua sem esperar no turno 1 é vista pelo cão
    const caught = await runWorkspaceAgainstLevel(level, (ws, start) => {
      chainBlocks([start, ws.newBlock('andar')]);
    });
    expect(caught.passed).toBe(false);
    expect(caught.failureReason).toContain('cão');

    const result = await runWorkspaceAgainstLevel(level, (ws, start) => {
      chainBlocks([
        start,
        ws.newBlock('esperar'),
        ws.newBlock('andar'),
        ws.newBlock('andar'),
        ws.newBlock('esconder'),
        ws.newBlock('esconder'),
        ws.newBlock('andar'),
        ws.newBlock('virar_direita'),
        ws.newBlock('andar'),
      ]);
    });

    expect(result.passed).toBe(true);
    expect(result.stars).toBe(3);
    expect(result.blocksUsed).toBe(level.pedagogy.idealBlockCount);
  });

  it('C.2 (Olhos por Todo Lado): sincroniza 3 cães de guarda atingindo 3 estrelas', async () => {
    const level = getLevelById('level-c2') as GridLevelDefinition;
    const result = await runWorkspaceAgainstLevel(level, (ws, start) => {
      chainBlocks([
        start,
        ws.newBlock('esperar'),
        ws.newBlock('andar'),
        ws.newBlock('andar'),
        ws.newBlock('andar'),
        ws.newBlock('andar'),
        ws.newBlock('virar_direita'),
        ws.newBlock('andar'),
        ws.newBlock('esconder'),
        ws.newBlock('andar'),
        ws.newBlock('andar'),
        ws.newBlock('virar_direita'),
        ws.newBlock('andar'),
        ws.newBlock('andar'),
        ws.newBlock('andar'),
      ]);
    });

    expect(result.passed).toBe(true);
    expect(result.stars).toBe(3);
    expect(result.blocksUsed).toBe(level.pedagogy.idealBlockCount);
  });

  it('C.3 (No Ritmo da Patrulha): laço com esconder na grama alta atinge 3 estrelas', async () => {
    const level = getLevelById('level-c3') as GridLevelDefinition;
    const result = await runWorkspaceAgainstLevel(level, (ws, start) => {
      const loop = ws.newBlock('repita');
      loop.setFieldValue(3, 'TIMES');
      const m1 = ws.newBlock('andar');
      const hide = ws.newBlock('esconder');
      const m2 = ws.newBlock('andar');

      start.nextConnection!.connect(loop.previousConnection!);
      loop.getInput('DO')!.connection!.connect(m1.previousConnection!);
      chainBlocks([m1, hide, m2]);
    });

    expect(result.passed).toBe(true);
    expect(result.stars).toBe(3);
    expect(result.blocksUsed).toBe(level.pedagogy.idealBlockCount);
  });

  it('C.4 (Miau Misterioso): miar distrai o cão por 2 turnos para passar atrás dele com 3 estrelas', async () => {
    const level = getLevelById('level-c4') as GridLevelDefinition;
    const result = await runWorkspaceAgainstLevel(level, (ws, start) => {
      chainBlocks([
        start,
        ws.newBlock('miar'),
        ws.newBlock('andar'),
        ws.newBlock('andar'),
        ws.newBlock('andar'),
        ws.newBlock('andar'),
      ]);
    });

    expect(result.passed).toBe(true);
    expect(result.stars).toBe(3);
    expect(result.blocksUsed).toBe(level.pedagogy.idealBlockCount);
  });

  it('C.5 (Esconde-Esconde com Caixa): empurra caixa para bloquear cone de visão atingindo 3 estrelas', async () => {
    const level = getLevelById('level-c5') as GridLevelDefinition;
    const result = await runWorkspaceAgainstLevel(level, (ws, start) => {
      chainBlocks([
        start,
        ws.newBlock('empurrar'),
        ws.newBlock('empurrar'),
        ws.newBlock('virar_direita'),
        ws.newBlock('andar'),
        ws.newBlock('virar_esquerda'),
        ws.newBlock('andar'),
        ws.newBlock('andar'),
        ws.newBlock('andar'),
      ]);
    });

    expect(result.passed).toBe(true);
    expect(result.stars).toBe(3);
    expect(result.blocksUsed).toBe(level.pedagogy.idealBlockCount);
  });

  it('C.6 (Armazém dos Cães): combina empurrar e puxar com 2 caixas e 2 cães atingindo 3 estrelas', async () => {
    const level = getLevelById('level-c6') as GridLevelDefinition;
    const result = await runWorkspaceAgainstLevel(level, (ws, start) => {
      chainBlocks([
        start,
        ws.newBlock('andar'),
        ws.newBlock('virar_esquerda'),
        ws.newBlock('empurrar'),
        ws.newBlock('virar_direita'),
        ws.newBlock('andar'),
        ws.newBlock('virar_esquerda'),
        ws.newBlock('andar'),
        ws.newBlock('andar'),
        ws.newBlock('virar_direita'),
        ws.newBlock('andar'),
        ws.newBlock('virar_esquerda'),
        ws.newBlock('andar'),
        ws.newBlock('puxar'),
        ws.newBlock('puxar'),
        ws.newBlock('virar_direita'),
        ws.newBlock('andar'),
        ws.newBlock('virar_esquerda'),
        ws.newBlock('andar'),
        ws.newBlock('andar'),
        ws.newBlock('virar_esquerda'),
        ws.newBlock('andar'),
        ws.newBlock('virar_direita'),
        ws.newBlock('andar'),
        ws.newBlock('andar'),
      ]);
    });

    expect(result.passed).toBe(true);
    expect(result.stars).toBe(3);
    expect(result.blocksUsed).toBe(level.pedagogy.idealBlockCount);
  });

  it('C.7 (A Ponte do Botão): empurra caixa no botão de pressão para abrir ponte e distrai o cão com miar', async () => {
    const level = getLevelById('level-c7') as GridLevelDefinition;
    const result = await runWorkspaceAgainstLevel(level, (ws, start) => {
      chainBlocks([
        start,
        ws.newBlock('empurrar'),
        ws.newBlock('empurrar'),
        ws.newBlock('virar_esquerda'),
        ws.newBlock('andar'),
        ws.newBlock('virar_direita'),
        ws.newBlock('andar'),
        ws.newBlock('miar'),
        ws.newBlock('andar'),
        ws.newBlock('andar'),
        ws.newBlock('andar'),
      ]);
    });

    expect(result.passed).toBe(true);
    expect(result.stars).toBe(3);
    expect(result.blocksUsed).toBe(level.pedagogy.idealBlockCount);
  });
});
