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
  let count = 0;
  const start = workspace.getBlocksByType(START_BLOCK_TYPE, false)[0];
  const first = start?.getNextBlock();
  if (first) {
    count += first.getDescendants(false).length;
  }
  const functionBlockTypes = ['definir_rotina', 'definir_funcao_1', 'definir_funcao_2'] as const;
  for (const blockType of functionBlockTypes) {
    for (const fnBlock of workspace.getBlocksByType(blockType, false)) {
      count += fnBlock.getDescendants(false).length;
    }
  }
  return count;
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

describe('Validação e Solubilidade das Missões (Blocos A, B, C, D, E e F)', () => {
  it('carrega as missões em ordem e valida integridade dos mapas JSON', () => {
    expect(MVP_LEVELS).toHaveLength(33);
    expect(MVP_LEVELS.map((l) => l.order)).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25,
      26, 27, 28, 29, 30, 31, 32, 33,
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
      'D.1',
      'D.2',
      'D.3',
      'D.4',
      'D.5',
      'E.1',
      'E.2',
      'E.3',
      'E.4',
      'F.1',
      'F.2',
      'F.3',
      'F.4',
      'F.5',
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

  it('D.1 (Pulo em Dose Dupla): rotina atravessar_poca atinge 3★ (10 blocos vs 14 linear = 2★)', async () => {
    const level = getLevelById('level-d1') as GridLevelDefinition;

    const result = await runWorkspaceAgainstLevel(level, (ws, start) => {
      const def = ws.newBlock('definir_rotina');
      def.setFieldValue('atravessar_poca', 'NAME');
      const r1 = ws.newBlock('andar');
      const r2 = ws.newBlock('pular');
      const r3 = ws.newBlock('andar');
      const r4 = ws.newBlock('andar');
      def.getInput('BODY')!.connection!.connect(r1.previousConnection!);
      chainBlocks([r1, r2, r3, r4]);

      const c1 = ws.newBlock('chamar_rotina');
      c1.setFieldValue('atravessar_poca', 'NAME');
      const t1 = ws.newBlock('virar_direita');
      const c2 = ws.newBlock('chamar_rotina');
      c2.setFieldValue('atravessar_poca', 'NAME');
      const t2 = ws.newBlock('virar_esquerda');
      const c3 = ws.newBlock('chamar_rotina');
      c3.setFieldValue('atravessar_poca', 'NAME');

      chainBlocks([start, c1, t1, c2, t2, c3]);
    });

    expect(result.passed).toBe(true);
    expect(result.stars).toBe(3);
    expect(result.blocksUsed).toBe(level.pedagogy.idealBlockCount);

    // Sem rotina gasta 14 blocos -> apenas 2 estrelas
    const linearResult = await runWorkspaceAgainstLevel(level, (ws, start) => {
      chainBlocks([
        start,
        ws.newBlock('andar'),
        ws.newBlock('pular'),
        ws.newBlock('andar'),
        ws.newBlock('andar'),
        ws.newBlock('virar_direita'),
        ws.newBlock('andar'),
        ws.newBlock('pular'),
        ws.newBlock('andar'),
        ws.newBlock('andar'),
        ws.newBlock('virar_esquerda'),
        ws.newBlock('andar'),
        ws.newBlock('pular'),
        ws.newBlock('andar'),
        ws.newBlock('andar'),
      ]);
    });
    expect(linearResult.passed).toBe(true);
    expect(linearResult.stars).toBe(2);
  });

  it('D.2 (Entregador Organizado): rotina entregar_novelo entrega os 3 novelos com 3★', async () => {
    const level = getLevelById('level-d2') as GridLevelDefinition;
    const result = await runWorkspaceAgainstLevel(level, (ws, start) => {
      const def = ws.newBlock('definir_rotina');
      def.setFieldValue('entregar_novelo', 'NAME');
      const b1 = ws.newBlock('andar');
      const b2 = ws.newBlock('pegar');
      const b3 = ws.newBlock('andar');
      const b4 = ws.newBlock('soltar');
      const b5 = ws.newBlock('andar');
      def.getInput('BODY')!.connection!.connect(b1.previousConnection!);
      chainBlocks([b1, b2, b3, b4, b5]);

      const c1 = ws.newBlock('chamar_rotina');
      c1.setFieldValue('entregar_novelo', 'NAME');
      const t1 = ws.newBlock('virar_direita');
      const c2 = ws.newBlock('chamar_rotina');
      c2.setFieldValue('entregar_novelo', 'NAME');
      const t2 = ws.newBlock('virar_esquerda');
      const c3 = ws.newBlock('chamar_rotina');
      c3.setFieldValue('entregar_novelo', 'NAME');

      chainBlocks([start, c1, t1, c2, t2, c3]);
    });

    expect(result.passed).toBe(true);
    expect(result.stars).toBe(3);
    expect(result.blocksUsed).toBe(level.pedagogy.idealBlockCount);
  });

  it('D.3 (Escadaria no Jardim): rotina com repita dentro coleta os 6 peixinhos com 3★', async () => {
    const level = getLevelById('level-d3') as GridLevelDefinition;
    const result = await runWorkspaceAgainstLevel(level, (ws, start) => {
      const def = ws.newBlock('definir_rotina');
      def.setFieldValue('subir_escada', 'NAME');
      const loop = ws.newBlock('repita');
      loop.setFieldValue(2, 'TIMES');
      const jump = ws.newBlock('pular');
      const pick = ws.newBlock('pegar');
      def.getInput('BODY')!.connection!.connect(loop.previousConnection!);
      loop.getInput('DO')!.connection!.connect(jump.previousConnection!);
      jump.nextConnection!.connect(pick.previousConnection!);

      const c1 = ws.newBlock('chamar_rotina');
      c1.setFieldValue('subir_escada', 'NAME');
      const t1 = ws.newBlock('virar_direita');
      const m1 = ws.newBlock('andar');
      const c2 = ws.newBlock('chamar_rotina');
      c2.setFieldValue('subir_escada', 'NAME');
      const t2 = ws.newBlock('virar_esquerda');
      const m2 = ws.newBlock('andar');
      const c3 = ws.newBlock('chamar_rotina');
      c3.setFieldValue('subir_escada', 'NAME');

      chainBlocks([start, c1, t1, m1, c2, t2, m2, c3]);
    });

    expect(result.passed).toBe(true);
    expect(result.stars).toBe(3);
    expect(result.blocksUsed).toBe(level.pedagogy.idealBlockCount);
    expect(result.collectedIds).toHaveLength(6);
  });

  it('D.4 (Missão Dupla no Quintal): 2 rotinas (tapar_vigia e passar_escondido) atingem 3★', async () => {
    const level = getLevelById('level-d4') as GridLevelDefinition;
    const result = await runWorkspaceAgainstLevel(level, (ws, start) => {
      const defTapar = ws.newBlock('definir_rotina');
      defTapar.setFieldValue('tapar_vigia', 'NAME');
      const p1 = ws.newBlock('empurrar');
      const p2 = ws.newBlock('empurrar');
      const td = ws.newBlock('virar_direita');
      const m1 = ws.newBlock('andar');
      const te = ws.newBlock('virar_esquerda');
      const m2 = ws.newBlock('andar');
      defTapar.getInput('BODY')!.connection!.connect(p1.previousConnection!);
      chainBlocks([p1, p2, td, m1, te, m2]);

      const defPassar = ws.newBlock('definir_rotina');
      defPassar.setFieldValue('passar_escondido', 'NAME');
      const g1 = ws.newBlock('andar');
      const h1 = ws.newBlock('esconder');
      const g2 = ws.newBlock('andar');
      defPassar.getInput('BODY')!.connection!.connect(g1.previousConnection!);
      chainBlocks([g1, h1, g2]);

      const c1 = ws.newBlock('chamar_rotina');
      c1.setFieldValue('tapar_vigia', 'NAME');
      const c2 = ws.newBlock('chamar_rotina');
      c2.setFieldValue('passar_escondido', 'NAME');
      const c3 = ws.newBlock('chamar_rotina');
      c3.setFieldValue('tapar_vigia', 'NAME');
      const c4 = ws.newBlock('chamar_rotina');
      c4.setFieldValue('passar_escondido', 'NAME');

      chainBlocks([start, c1, c2, c3, c4]);
    });

    expect(result.passed).toBe(true);
    expect(result.stars).toBe(3);
    expect(result.blocksUsed).toBe(level.pedagogy.idealBlockCount);
  });

  it('D.5 (O Grande Resgate Felino): integra 2 rotinas aninhadas, entregas por cor, caixa/ponte e miar com 3★', async () => {
    const level = getLevelById('level-d5') as GridLevelDefinition;
    const result = await runWorkspaceAgainstLevel(level, (ws, start) => {
      const defPoca = ws.newBlock('definir_rotina');
      defPoca.setFieldValue('atravessar_poca', 'NAME');
      const a1 = ws.newBlock('andar');
      const j1 = ws.newBlock('pular');
      const a2 = ws.newBlock('andar');
      defPoca.getInput('BODY')!.connection!.connect(a1.previousConnection!);
      chainBlocks([a1, j1, a2]);

      const defEntrega = ws.newBlock('definir_rotina');
      defEntrega.setFieldValue('entregar_novelo', 'NAME');
      const pk = ws.newBlock('pegar');
      const subCall = ws.newBlock('chamar_rotina');
      subCall.setFieldValue('atravessar_poca', 'NAME');
      const dr = ws.newBlock('soltar');
      defEntrega.getInput('BODY')!.connection!.connect(pk.previousConnection!);
      chainBlocks([pk, subCall, dr]);

      const ce1 = ws.newBlock('chamar_rotina');
      ce1.setFieldValue('entregar_novelo', 'NAME');
      const ce2 = ws.newBlock('chamar_rotina');
      ce2.setFieldValue('entregar_novelo', 'NAME');
      const cpFinal = ws.newBlock('chamar_rotina');
      cpFinal.setFieldValue('atravessar_poca', 'NAME');

      chainBlocks([
        start,
        ce1,
        ws.newBlock('virar_direita'),
        ws.newBlock('andar'),
        ws.newBlock('virar_direita'),
        ce2,
        ws.newBlock('virar_esquerda'),
        ws.newBlock('andar'),
        ws.newBlock('virar_esquerda'),
        ws.newBlock('empurrar'),
        ws.newBlock('empurrar'),
        ws.newBlock('virar_direita'),
        ws.newBlock('andar'),
        ws.newBlock('virar_esquerda'),
        ws.newBlock('andar'),
        ws.newBlock('miar'),
        ws.newBlock('andar'),
        ws.newBlock('andar'),
        ws.newBlock('andar'),
        cpFinal,
      ]);
    });

    expect(result.passed).toBe(true);
    expect(result.stars).toBe(3);
    expect(result.blocksUsed).toBe(level.pedagogy.idealBlockCount);
  });

  it('E.1 (Caminho Seguro): repita + se/senão (path_clear) atinge 3★', async () => {
    const level = getLevelById('level-e1') as GridLevelDefinition;
    const result = await runWorkspaceAgainstLevel(level, (ws, start) => {
      const loop = ws.newBlock('repita');
      loop.setFieldValue(9, 'TIMES');
      const ifElse = ws.newBlock('se_senao');
      const sensor = ws.newBlock('sensor_caminho_livre');
      const move = ws.newBlock('andar');
      const turn = ws.newBlock('virar_direita');

      start.nextConnection!.connect(loop.previousConnection!);
      loop.getInput('DO')!.connection!.connect(ifElse.previousConnection!);
      ifElse.getInput('COND')!.connection!.connect(sensor.outputConnection!);
      ifElse.getInput('DO')!.connection!.connect(move.previousConnection!);
      ifElse.getInput('ELSE')!.connection!.connect(turn.previousConnection!);
    });

    expect(result.passed).toBe(true);
    expect(result.stars).toBe(3);
    expect(result.blocksUsed).toBe(level.pedagogy.idealBlockCount);
  });

  it('E.2 (Até a Caminha): while not at_goal() + se/senão (path_clear) atinge 3★', async () => {
    const level = getLevelById('level-e2') as GridLevelDefinition;
    const result = await runWorkspaceAgainstLevel(level, (ws, start) => {
      const whileBlock = ws.newBlock('enquanto_nao_meta');
      const ifElse = ws.newBlock('se_senao');
      const sensor = ws.newBlock('sensor_caminho_livre');
      const move = ws.newBlock('andar');
      const turn = ws.newBlock('virar_direita');

      start.nextConnection!.connect(whileBlock.previousConnection!);
      whileBlock.getInput('DO')!.connection!.connect(ifElse.previousConnection!);
      ifElse.getInput('COND')!.connection!.connect(sensor.outputConnection!);
      ifElse.getInput('DO')!.connection!.connect(move.previousConnection!);
      ifElse.getInput('ELSE')!.connection!.connect(turn.previousConnection!);
    });

    expect(result.passed).toBe(true);
    expect(result.stars).toBe(3);
    expect(result.blocksUsed).toBe(level.pedagogy.idealBlockCount);
  });

  it('E.3 (Colheita Inteligente): while not at_goal() + se tem item aqui? pega todos os 4 peixinhos com 3★', async () => {
    const level = getLevelById('level-e3') as GridLevelDefinition;
    const result = await runWorkspaceAgainstLevel(level, (ws, start) => {
      const whileBlock = ws.newBlock('enquanto_nao_meta');
      const ifBlock = ws.newBlock('se_faca');
      const sensor = ws.newBlock('sensor_tem_item');
      const pick = ws.newBlock('pegar');
      const move = ws.newBlock('andar');

      start.nextConnection!.connect(whileBlock.previousConnection!);
      whileBlock.getInput('DO')!.connection!.connect(ifBlock.previousConnection!);
      ifBlock.getInput('COND')!.connection!.connect(sensor.outputConnection!);
      ifBlock.getInput('DO')!.connection!.connect(pick.previousConnection!);
      ifBlock.nextConnection!.connect(move.previousConnection!);
    });

    expect(result.passed).toBe(true);
    expect(result.stars).toBe(3);
    expect(result.blocksUsed).toBe(level.pedagogy.idealBlockCount);
    expect(result.collectedIds).toEqual([
      'fish-e3-1',
      'fish-e3-2',
      'fish-e3-3',
      'fish-e3-4',
    ]);
  });

  it('E.4 (Patrulha Esperta): while not at_goal() + se cão olhando? esconder senão andar atinge 3★', async () => {
    const level = getLevelById('level-e4') as GridLevelDefinition;

    // Tentativa ingênua andando sem checar o sensor é flagrada pelo primeiro cão
    const caught = await runWorkspaceAgainstLevel(level, (ws, start) => {
      const whileBlock = ws.newBlock('enquanto_nao_meta');
      const move = ws.newBlock('andar');
      start.nextConnection!.connect(whileBlock.previousConnection!);
      whileBlock.getInput('DO')!.connection!.connect(move.previousConnection!);
    });
    expect(caught.passed).toBe(false);
    expect(caught.failureReason).toContain('cão');

    const result = await runWorkspaceAgainstLevel(level, (ws, start) => {
      const whileBlock = ws.newBlock('enquanto_nao_meta');
      const ifElse = ws.newBlock('se_senao');
      const sensor = ws.newBlock('sensor_cao_olhando');
      const hide = ws.newBlock('esconder');
      const move = ws.newBlock('andar');

      start.nextConnection!.connect(whileBlock.previousConnection!);
      whileBlock.getInput('DO')!.connection!.connect(ifElse.previousConnection!);
      ifElse.getInput('COND')!.connection!.connect(sensor.outputConnection!);
      ifElse.getInput('DO')!.connection!.connect(hide.previousConnection!);
      ifElse.getInput('ELSE')!.connection!.connect(move.previousConnection!);
    });

    expect(result.passed).toBe(true);
    expect(result.stars).toBe(3);
    expect(result.blocksUsed).toBe(level.pedagogy.idealBlockCount);
  });

  it('F.1 (Contador de Passos): passos = 4 + repita_expr(passos) atinge 3★', async () => {
    const level = getLevelById('level-f1') as GridLevelDefinition;
    const result = await runWorkspaceAgainstLevel(level, (ws, start) => {
      const setVar = ws.newBlock('definir_variavel');
      setVar.setFieldValue('passos', 'VAR');
      const num4 = ws.newBlock('valor_numero');
      num4.setFieldValue(4, 'VALUE');
      setVar.getInput('VALUE')!.connection!.connect(num4.outputConnection!);

      const rep1 = ws.newBlock('repita_expr');
      const read1 = ws.newBlock('ler_variavel');
      read1.setFieldValue('passos', 'VAR');
      const move1 = ws.newBlock('andar');
      rep1.getInput('TIMES')!.connection!.connect(read1.outputConnection!);
      rep1.getInput('DO')!.connection!.connect(move1.previousConnection!);

      const turn = ws.newBlock('virar_direita');

      const rep2 = ws.newBlock('repita_expr');
      const read2 = ws.newBlock('ler_variavel');
      read2.setFieldValue('passos', 'VAR');
      const move2 = ws.newBlock('andar');
      rep2.getInput('TIMES')!.connection!.connect(read2.outputConnection!);
      rep2.getInput('DO')!.connection!.connect(move2.previousConnection!);

      chainBlocks([start, setVar, rep1, turn, rep2]);
    });

    expect(result.passed).toBe(true);
    expect(result.stars).toBe(3);
    expect(result.blocksUsed).toBe(level.pedagogy.idealBlockCount);
  });

  it('F.2 (Espiral dos Peixinhos): incremento passos = passos + 1 coleta 4 peixinhos com 3★ (melhor que linear)', async () => {
    const level = getLevelById('level-f2') as GridLevelDefinition;

    const linear = await runWorkspaceAgainstLevel(level, (ws, start) => {
      chainBlocks([
        start,
        ws.newBlock('andar'),
        ws.newBlock('pegar'),
        ws.newBlock('virar_direita'),
        ws.newBlock('andar'),
        ws.newBlock('andar'),
        ws.newBlock('pegar'),
        ws.newBlock('virar_direita'),
        ws.newBlock('andar'),
        ws.newBlock('andar'),
        ws.newBlock('andar'),
        ws.newBlock('pegar'),
        ws.newBlock('virar_direita'),
        ws.newBlock('andar'),
        ws.newBlock('andar'),
        ws.newBlock('andar'),
        ws.newBlock('andar'),
        ws.newBlock('pegar'),
      ]);
    });
    expect(linear.passed).toBe(true);
    expect(linear.stars).toBeLessThan(3);

    const result = await runWorkspaceAgainstLevel(level, (ws, start) => {
      const setVar = ws.newBlock('definir_variavel');
      setVar.setFieldValue('passos', 'VAR');
      const num1 = ws.newBlock('valor_numero');
      num1.setFieldValue(1, 'VALUE');
      setVar.getInput('VALUE')!.connection!.connect(num1.outputConnection!);

      const outerRep = ws.newBlock('repita');
      outerRep.setFieldValue(4, 'TIMES');

      const innerRep = ws.newBlock('repita_expr');
      const readPassos = ws.newBlock('ler_variavel');
      readPassos.setFieldValue('passos', 'VAR');
      const move = ws.newBlock('andar');
      innerRep.getInput('TIMES')!.connection!.connect(readPassos.outputConnection!);
      innerRep.getInput('DO')!.connection!.connect(move.previousConnection!);

      const pick = ws.newBlock('pegar');
      const turn = ws.newBlock('virar_direita');
      const inc = ws.newBlock('mudar_variavel');
      inc.setFieldValue('passos', 'VAR');
      const delta1 = ws.newBlock('valor_numero');
      delta1.setFieldValue(1, 'VALUE');
      inc.getInput('DELTA')!.connection!.connect(delta1.outputConnection!);

      chainBlocks([innerRep, pick, turn, inc]);
      outerRep.getInput('DO')!.connection!.connect(innerRep.previousConnection!);
      chainBlocks([start, setVar, outerRep]);
    });

    expect(result.passed).toBe(true);
    expect(result.stars).toBe(3);
    expect(result.blocksUsed).toBe(level.pedagogy.idealBlockCount);
    expect(result.collectedIds).toEqual([
      'fish-f2-1',
      'fish-f2-2',
      'fish-f2-3',
      'fish-f2-4',
    ]);
  });

  it('F.3 (Pontes Sob Medida): def atravessar(largura) com chamadas 2, 4, 3 atinge 3★', async () => {
    const level = getLevelById('level-f3') as GridLevelDefinition;
    const result = await runWorkspaceAgainstLevel(level, (ws, start) => {
      const defFn = ws.newBlock('definir_funcao_1');
      defFn.setFieldValue('atravessar', 'NAME');
      defFn.setFieldValue('largura', 'PARAM');
      const rep = ws.newBlock('repita_expr');
      const readLarg = ws.newBlock('ler_variavel');
      readLarg.setFieldValue('largura', 'VAR');
      const move = ws.newBlock('andar');
      rep.getInput('TIMES')!.connection!.connect(readLarg.outputConnection!);
      rep.getInput('DO')!.connection!.connect(move.previousConnection!);
      defFn.getInput('BODY')!.connection!.connect(rep.previousConnection!);

      const c1 = ws.newBlock('chamar_funcao_1');
      c1.setFieldValue('atravessar', 'NAME');
      const v2 = ws.newBlock('valor_numero');
      v2.setFieldValue(2, 'VALUE');
      c1.getInput('ARG')!.connection!.connect(v2.outputConnection!);

      const right = ws.newBlock('virar_direita');

      const c2 = ws.newBlock('chamar_funcao_1');
      c2.setFieldValue('atravessar', 'NAME');
      const v4 = ws.newBlock('valor_numero');
      v4.setFieldValue(4, 'VALUE');
      c2.getInput('ARG')!.connection!.connect(v4.outputConnection!);

      const left = ws.newBlock('virar_esquerda');

      const c3 = ws.newBlock('chamar_funcao_1');
      c3.setFieldValue('atravessar', 'NAME');
      const v3 = ws.newBlock('valor_numero');
      v3.setFieldValue(3, 'VALUE');
      c3.getInput('ARG')!.connection!.connect(v3.outputConnection!);

      chainBlocks([start, c1, right, c2, left, c3]);
    });

    expect(result.passed).toBe(true);
    expect(result.stars).toBe(3);
    expect(result.blocksUsed).toBe(level.pedagogy.idealBlockCount);
  });

  it('F.4 (Correio Parametrizado): def entregar(ida, volta) entrega 2 novelos assimétricos com 3★', async () => {
    const level = getLevelById('level-f4') as GridLevelDefinition;
    const result = await runWorkspaceAgainstLevel(level, (ws, start) => {
      const defFn = ws.newBlock('definir_funcao_2');
      defFn.setFieldValue('entregar', 'NAME');
      defFn.setFieldValue('ida', 'PARAM1');
      defFn.setFieldValue('volta', 'PARAM2');

      const pick = ws.newBlock('pegar');
      const repIda = ws.newBlock('repita_expr');
      const readIda = ws.newBlock('ler_variavel');
      readIda.setFieldValue('ida', 'VAR');
      const moveIda = ws.newBlock('andar');
      repIda.getInput('TIMES')!.connection!.connect(readIda.outputConnection!);
      repIda.getInput('DO')!.connection!.connect(moveIda.previousConnection!);

      const drop = ws.newBlock('soltar');
      const r1 = ws.newBlock('virar_direita');
      const r2 = ws.newBlock('virar_direita');

      const repVolta = ws.newBlock('repita_expr');
      const readVolta = ws.newBlock('ler_variavel');
      readVolta.setFieldValue('volta', 'VAR');
      const moveVolta = ws.newBlock('andar');
      repVolta.getInput('TIMES')!.connection!.connect(readVolta.outputConnection!);
      repVolta.getInput('DO')!.connection!.connect(moveVolta.previousConnection!);

      chainBlocks([pick, repIda, drop, r1, r2, repVolta]);
      defFn.getInput('BODY')!.connection!.connect(pick.previousConnection!);

      const step1 = ws.newBlock('andar');
      const call1 = ws.newBlock('chamar_funcao_2');
      call1.setFieldValue('entregar', 'NAME');
      const a1 = ws.newBlock('valor_numero');
      a1.setFieldValue(2, 'VALUE');
      const b1 = ws.newBlock('valor_numero');
      b1.setFieldValue(3, 'VALUE');
      call1.getInput('ARG1')!.connection!.connect(a1.outputConnection!);
      call1.getInput('ARG2')!.connection!.connect(b1.outputConnection!);

      const left1 = ws.newBlock('virar_esquerda');
      const step2 = ws.newBlock('andar');
      const step3 = ws.newBlock('andar');
      const left2 = ws.newBlock('virar_esquerda');
      const step4 = ws.newBlock('andar');

      const call2 = ws.newBlock('chamar_funcao_2');
      call2.setFieldValue('entregar', 'NAME');
      const a2 = ws.newBlock('valor_numero');
      a2.setFieldValue(4, 'VALUE');
      const b2 = ws.newBlock('valor_numero');
      b2.setFieldValue(2, 'VALUE');
      call2.getInput('ARG1')!.connection!.connect(a2.outputConnection!);
      call2.getInput('ARG2')!.connection!.connect(b2.outputConnection!);

      chainBlocks([start, step1, call1, left1, step2, step3, left2, step4, call2]);
    });

    expect(result.passed).toBe(true);
    expect(result.stars).toBe(3);
    expect(result.blocksUsed).toBe(level.pedagogy.idealBlockCount);
    expect(result.collectedIds).toEqual(['yarn-f4-blue', 'yarn-f4-yellow']);
  });

  it('F.5 (O Oráculo da Caminha): def calcular(n) com return n * 3 atinge 3★ (melhor que 16 blocos lineares)', async () => {
    const level = getLevelById('level-f5') as GridLevelDefinition;

    const linear = await runWorkspaceAgainstLevel(level, (ws, start) => {
      chainBlocks([
        start,
        ws.newBlock('andar'),
        ws.newBlock('andar'),
        ws.newBlock('andar'),
        ws.newBlock('andar'),
        ws.newBlock('andar'),
        ws.newBlock('andar'),
        ws.newBlock('virar_direita'),
        ws.newBlock('andar'),
        ws.newBlock('andar'),
        ws.newBlock('andar'),
        ws.newBlock('andar'),
        ws.newBlock('andar'),
        ws.newBlock('andar'),
        ws.newBlock('andar'),
        ws.newBlock('andar'),
        ws.newBlock('andar'),
      ]);
    });
    expect(linear.passed).toBe(true);
    expect(linear.stars).toBeLessThan(3);

    const result = await runWorkspaceAgainstLevel(level, (ws, start) => {
      const defFn = ws.newBlock('definir_funcao_1');
      defFn.setFieldValue('calcular', 'NAME');
      defFn.setFieldValue('n', 'PARAM');
      const ret = ws.newBlock('retornar_valor');
      const mul = ws.newBlock('soma_num');
      mul.setFieldValue('*', 'OP');
      const readN = ws.newBlock('ler_variavel');
      readN.setFieldValue('n', 'VAR');
      const num3 = ws.newBlock('valor_numero');
      num3.setFieldValue(3, 'VALUE');
      mul.getInput('A')!.connection!.connect(readN.outputConnection!);
      mul.getInput('B')!.connection!.connect(num3.outputConnection!);
      ret.getInput('VALUE')!.connection!.connect(mul.outputConnection!);
      defFn.getInput('BODY')!.connection!.connect(ret.previousConnection!);

      const rep1 = ws.newBlock('repita_expr');
      const call1 = ws.newBlock('chamar_funcao_ret');
      call1.setFieldValue('calcular', 'NAME');
      const v2 = ws.newBlock('valor_numero');
      v2.setFieldValue(2, 'VALUE');
      call1.getInput('ARG')!.connection!.connect(v2.outputConnection!);
      const move1 = ws.newBlock('andar');
      rep1.getInput('TIMES')!.connection!.connect(call1.outputConnection!);
      rep1.getInput('DO')!.connection!.connect(move1.previousConnection!);

      const right = ws.newBlock('virar_direita');

      const rep2 = ws.newBlock('repita_expr');
      const call2 = ws.newBlock('chamar_funcao_ret');
      call2.setFieldValue('calcular', 'NAME');
      const v3 = ws.newBlock('valor_numero');
      v3.setFieldValue(3, 'VALUE');
      call2.getInput('ARG')!.connection!.connect(v3.outputConnection!);
      const move2 = ws.newBlock('andar');
      rep2.getInput('TIMES')!.connection!.connect(call2.outputConnection!);
      rep2.getInput('DO')!.connection!.connect(move2.previousConnection!);

      chainBlocks([start, rep1, right, rep2]);
    });

    expect(result.passed).toBe(true);
    expect(result.stars).toBe(3);
    expect(result.blocksUsed).toBe(level.pedagogy.idealBlockCount);
  });
});
