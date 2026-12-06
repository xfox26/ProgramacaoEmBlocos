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
  BlockTypeId,
  Free360LevelDefinition,
  IAnimationPlayer,
  LevelResult,
  Pose3D,
} from '../types';
import { FREE360_LEVELS, getLevelById, validateFree360Level } from './index';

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

function collectConnectedBlockTypes(workspace: Blockly.Workspace): BlockTypeId[] {
  const types = new Set<BlockTypeId>();
  const start = workspace.getBlocksByType(START_BLOCK_TYPE, false)[0];
  const first = start?.getNextBlock();
  if (first) {
    for (const block of first.getDescendants(false)) {
      types.add(block.type as BlockTypeId);
    }
  }
  const functionBlockTypes = ['definir_rotina', 'definir_funcao_1', 'definir_funcao_2'] as const;
  for (const blockType of functionBlockTypes) {
    for (const fnBlock of workspace.getBlocksByType(blockType, false)) {
      for (const block of fnBlock.getDescendants(false)) {
        types.add(block.type as BlockTypeId);
      }
    }
  }
  return Array.from(types);
}

function chainBlocks(blocks: Blockly.Block[]): void {
  for (let i = 0; i < blocks.length - 1; i++) {
    blocks[i]!.nextConnection!.connect(blocks[i + 1]!.previousConnection!);
  }
}

async function runFree360Workspace(
  level: Free360LevelDefinition,
  buildChain: (workspace: Blockly.Workspace, start: Blockly.Block) => void,
): Promise<LevelResult> {
  registerMvpBlocks();
  const workspace = new Blockly.Workspace();

  try {
    const start = workspace.newBlock(START_BLOCK_TYPE);
    buildChain(workspace, start);

    const blocksUsed = countConnectedBlocks(workspace);
    const usedBlockTypes = collectConnectedBlockTypes(workspace);

    // Garante que a solução de teste só utiliza blocos liberados na missão
    for (const blockType of usedBlockTypes) {
      expect(level.pedagogy.allowedBlocks).toContain(blockType);
    }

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
      usedBlockTypes,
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

describe('Missões 360° — Bloco G Completo (Atos 1–4 + Caixa de Areia — Etapas 11.3 e 11.4)', () => {
  it('valida estrutura, ordem, capítulos, progressiveHints e conceitos snake_case de G.1–G.★', () => {
    expect(FREE360_LEVELS).toHaveLength(13);
    expect(FREE360_LEVELS.map((l) => l.missionCode)).toEqual([
      'G.1',
      'G.2',
      'G.3',
      'G.4',
      'G.5',
      'G.6',
      'G.7',
      'G.8',
      'G.9',
      'G.10',
      'G.11',
      'G.12',
      'G.★',
    ]);
    expect(FREE360_LEVELS.map((l) => l.order)).toEqual(
      Array.from({ length: 13 }, (_, idx) => 36 + idx),
    );

    for (const level of FREE360_LEVELS) {
      validateFree360Level(level);
      expect(getLevelById(level.id)).toBe(level);
      expect(level.storyChapter).toBeTruthy();
      expect(level.cameraMode).toBe('third_person');
      expect(level.progressiveHints).toHaveLength(3);
      expect(level.pedagogy.concept).toMatch(/^[a-z0-9_]+$/);
    }
  });

  it('G.1 (Primeiro Passo em 3ª Pessoa) resolve com 3★ em 3 blocos e bloqueia se não pular o tronco', async () => {
    const level = getLevelById('level-g1') as Free360LevelDefinition;

    const ok = await runFree360Workspace(level, (ws, start) => {
      const m1 = ws.newBlock('andar_passos');
      m1.setFieldValue(3, 'STEPS');
      const jump = ws.newBlock('pular');
      const m2 = ws.newBlock('andar_passos');
      m2.setFieldValue(3, 'STEPS');
      chainBlocks([start, m1, jump, m2]);
    });
    expect(ok.passed).toBe(true);
    expect(ok.stars).toBe(3);
    expect(ok.blocksUsed).toBe(3);

    // Andar 8 passos direto bate no tronco caído
    const hitLog = await runFree360Workspace(level, (ws, start) => {
      const m = ws.newBlock('andar_passos');
      m.setFieldValue(8, 'STEPS');
      chainBlocks([start, m]);
    });
    expect(hitLog.passed).toBe(false);
    expect(hitLog.failureReason).toContain('Pular');
  });

  it('G.2 (Curvas de 90 Graus) resolve com 3★ em 5 blocos usando giros de 90°', async () => {
    const level = getLevelById('level-g2') as Free360LevelDefinition;

    const res = await runFree360Workspace(level, (ws, start) => {
      const m1 = ws.newBlock('andar_passos');
      m1.setFieldValue(3, 'STEPS');
      const tr = ws.newBlock('virar_direita_graus');
      tr.setFieldValue('90', 'ANGLE');
      const m2 = ws.newBlock('andar_passos');
      m2.setFieldValue(6, 'STEPS');
      const tl = ws.newBlock('virar_esquerda_graus');
      tl.setFieldValue('90', 'ANGLE');
      const m3 = ws.newBlock('andar_passos');
      m3.setFieldValue(5, 'STEPS');
      chainBlocks([start, m1, tr, m2, tl, m3]);
    });

    expect(res.passed).toBe(true);
    expect(res.stars).toBe(3);
    expect(res.blocksUsed).toBe(5);
  });

  it('G.3 (Passo de Caranguejo!) resolve com 3★ em 4 blocos usando strafing lateral', async () => {
    const level = getLevelById('level-g3') as Free360LevelDefinition;

    const res = await runFree360Workspace(level, (ws, start) => {
      const sr = ws.newBlock('passo_lateral_dir');
      sr.setFieldValue(2, 'STEPS');
      const m1 = ws.newBlock('andar_passos');
      m1.setFieldValue(4, 'STEPS');
      const sl = ws.newBlock('passo_lateral_esq');
      sl.setFieldValue(2, 'STEPS');
      const m2 = ws.newBlock('andar_passos');
      m2.setFieldValue(4, 'STEPS');
      chainBlocks([start, sr, m1, sl, m2]);
    });

    expect(res.passed).toBe(true);
    expect(res.stars).toBe(3);
    expect(res.blocksUsed).toBe(4);
  });

  it('G.4 (Atalho em 45°) resolve com 3★ em 4 blocos cortando pela diagonal', async () => {
    const level = getLevelById('level-g4') as Free360LevelDefinition;

    const res = await runFree360Workspace(level, (ws, start) => {
      const tr = ws.newBlock('virar_direita_graus');
      tr.setFieldValue('45', 'ANGLE');
      const m1 = ws.newBlock('andar_passos');
      m1.setFieldValue(6, 'STEPS');
      const tl = ws.newBlock('virar_esquerda_graus');
      tl.setFieldValue('45', 'ANGLE');
      const m2 = ws.newBlock('andar_passos');
      m2.setFieldValue(4, 'STEPS');
      chainBlocks([start, tr, m1, tl, m2]);
    });

    expect(res.passed).toBe(true);
    expect(res.stars).toBe(3);
    expect(res.blocksUsed).toBe(4);
  });

  it('G.5 (O Portal Quadrado) resolve com 3★ em 3 blocos usando repita 4 + 90°', async () => {
    const level = getLevelById('level-g5') as Free360LevelDefinition;

    const res = await runFree360Workspace(level, (ws, start) => {
      const rep = ws.newBlock('repita');
      rep.setFieldValue(4, 'TIMES');
      const m = ws.newBlock('andar_passos');
      m.setFieldValue(5, 'STEPS');
      const tr = ws.newBlock('virar_direita_graus');
      tr.setFieldValue('90', 'ANGLE');
      chainBlocks([m, tr]);
      rep.getInput('DO')!.connection!.connect(m.previousConnection!);
      chainBlocks([start, rep]);
    });

    expect(res.passed).toBe(true);
    expect(res.stars).toBe(3);
    expect(res.blocksUsed).toBe(3);
  });

  it('G.6 (O Segredo do Triângulo) resolve com 3★ com 120° e falha com 60° (ângulo interno vs externo)', async () => {
    const level = getLevelById('level-g6') as Free360LevelDefinition;

    const ok = await runFree360Workspace(level, (ws, start) => {
      const rep = ws.newBlock('repita');
      rep.setFieldValue(3, 'TIMES');
      const m = ws.newBlock('andar_passos');
      m.setFieldValue(6, 'STEPS');
      const tr = ws.newBlock('virar_direita_graus');
      tr.setFieldValue('120', 'ANGLE');
      chainBlocks([m, tr]);
      rep.getInput('DO')!.connection!.connect(m.previousConnection!);
      chainBlocks([start, rep]);
    });

    expect(ok.passed).toBe(true);
    expect(ok.stars).toBe(3);
    expect(ok.blocksUsed).toBe(3);

    // Tentar 60° não fecha o triângulo!
    const wrong60 = await runFree360Workspace(level, (ws, start) => {
      const rep = ws.newBlock('repita');
      rep.setFieldValue(3, 'TIMES');
      const m = ws.newBlock('andar_passos');
      m.setFieldValue(6, 'STEPS');
      const tr = ws.newBlock('virar_direita_graus');
      tr.setFieldValue('60', 'ANGLE');
      chainBlocks([m, tr]);
      rep.getInput('DO')!.connection!.connect(m.previousConnection!);
      chainBlocks([start, rep]);
    });
    expect(wrong60.passed).toBe(false);
  });

  it('G.7 (Radar Felino) resolve com 3★ em 5 blocos usando while + obstáculo à frente + strafe', async () => {
    const level = getLevelById('level-g7') as Free360LevelDefinition;

    const res = await runFree360Workspace(level, (ws, start) => {
      const loop = ws.newBlock('enquanto_nao_meta');
      const ifElse = ws.newBlock('se_senao');
      const obs = ws.newBlock('sensor_obstaculo_frente');
      const strafe = ws.newBlock('passo_lateral_dir');
      strafe.setFieldValue(2, 'STEPS');
      const step = ws.newBlock('andar_passos');
      step.setFieldValue(1, 'STEPS');

      ifElse.getInput('COND')!.connection!.connect(obs.outputConnection!);
      ifElse.getInput('DO')!.connection!.connect(strafe.previousConnection!);
      ifElse.getInput('ELSE')!.connection!.connect(step.previousConnection!);
      loop.getInput('DO')!.connection!.connect(ifElse.previousConnection!);
      chainBlocks([start, loop]);
    });

    expect(res.passed).toBe(true);
    expect(res.stars).toBe(3);
    expect(res.blocksUsed).toBe(5);
  });

  it('G.8 (Trilha das Curvas Livres) resolve com 3★ usando coleta explícita (autoCollect=false) e curva de 45°', async () => {
    const level = getLevelById('level-g8') as Free360LevelDefinition;

    const ok = await runFree360Workspace(level, (ws, start) => {
      const loop = ws.newBlock('enquanto_nao_meta');
      const ifItem = ws.newBlock('se_faca');
      const hasItem = ws.newBlock('sensor_tem_item');
      const pick = ws.newBlock('pegar');
      ifItem.getInput('COND')!.connection!.connect(hasItem.outputConnection!);
      ifItem.getInput('DO')!.connection!.connect(pick.previousConnection!);

      const ifObs = ws.newBlock('se_senao');
      const obs = ws.newBlock('sensor_obstaculo_frente');
      const turn = ws.newBlock('virar_direita_graus');
      turn.setFieldValue('45', 'ANGLE');
      const step = ws.newBlock('andar_passos');
      step.setFieldValue(1, 'STEPS');
      ifObs.getInput('COND')!.connection!.connect(obs.outputConnection!);
      ifObs.getInput('DO')!.connection!.connect(turn.previousConnection!);
      ifObs.getInput('ELSE')!.connection!.connect(step.previousConnection!);

      chainBlocks([ifItem, ifObs]);
      loop.getInput('DO')!.connection!.connect(ifItem.previousConnection!);
      chainBlocks([start, loop]);
    });

    expect(ok.passed).toBe(true);
    expect(ok.stars).toBe(3);
    expect(ok.blocksUsed).toBe(8);
    expect(ok.collectedIds).toHaveLength(3);

    // Sem o bloco 'pegar', chega no portal mas falha por não coletar os peixinhos
    const noPick = await runFree360Workspace(level, (ws, start) => {
      const loop = ws.newBlock('enquanto_nao_meta');
      const ifObs = ws.newBlock('se_senao');
      const obs = ws.newBlock('sensor_obstaculo_frente');
      const turn = ws.newBlock('virar_direita_graus');
      turn.setFieldValue('45', 'ANGLE');
      const step = ws.newBlock('andar_passos');
      step.setFieldValue(1, 'STEPS');
      ifObs.getInput('COND')!.connection!.connect(obs.outputConnection!);
      ifObs.getInput('DO')!.connection!.connect(turn.previousConnection!);
      ifObs.getInput('ELSE')!.connection!.connect(step.previousConnection!);
      loop.getInput('DO')!.connection!.connect(ifObs.previousConnection!);
      chainBlocks([start, loop]);
    });
    expect(noPick.passed).toBe(false);
  });

  it('G.9 (Manobra Reutilizável) resolve com 3★ em 7 blocos encapsulando rotina 3D', async () => {
    const level = getLevelById('level-g9') as Free360LevelDefinition;

    const res = await runFree360Workspace(level, (ws, start) => {
      const def = ws.newBlock('definir_rotina');
      def.setFieldValue('desviar_e_pular', 'NAME');
      const sr = ws.newBlock('passo_lateral_dir');
      sr.setFieldValue(2, 'STEPS');
      const jump = ws.newBlock('pular');
      const sl = ws.newBlock('passo_lateral_esq');
      sl.setFieldValue(2, 'STEPS');
      const fwd = ws.newBlock('andar_passos');
      fwd.setFieldValue(2, 'STEPS');
      chainBlocks([sr, jump, sl, fwd]);
      def.getInput('BODY')!.connection!.connect(sr.previousConnection!);

      const rep = ws.newBlock('repita');
      rep.setFieldValue(3, 'TIMES');
      const call = ws.newBlock('chamar_rotina');
      call.setFieldValue('desviar_e_pular', 'NAME');
      rep.getInput('DO')!.connection!.connect(call.previousConnection!);
      chainBlocks([start, rep]);
    });

    expect(res.passed).toBe(true);
    expect(res.stars).toBe(3);
    expect(res.blocksUsed).toBe(7);
  });

  it('G.10 (Estrela Cadente 144°) resolve com 3★ em 3 blocos desenhando estrela de 5 pontas', async () => {
    const level = getLevelById('level-g10') as Free360LevelDefinition;

    const res = await runFree360Workspace(level, (ws, start) => {
      const rep = ws.newBlock('repita');
      rep.setFieldValue(5, 'TIMES');
      const fwd = ws.newBlock('andar_passos');
      fwd.setFieldValue(6, 'STEPS');
      const turn = ws.newBlock('virar_direita_graus');
      turn.setFieldValue('144', 'ANGLE');
      chainBlocks([fwd, turn]);
      rep.getInput('DO')!.connection!.connect(fwd.previousConnection!);
      chainBlocks([start, rep]);
    });

    expect(res.passed).toBe(true);
    expect(res.stars).toBe(3);
    expect(res.blocksUsed).toBe(3);
  });

  it('G.11 (Fábrica de Polígonos) resolve com 3★ em 13 blocos usando poligono(lados, angulo)', async () => {
    const level = getLevelById('level-g11') as Free360LevelDefinition;

    const res = await runFree360Workspace(level, (ws, start) => {
      const def = ws.newBlock('definir_funcao_2');
      def.setFieldValue('poligono', 'NAME');
      def.setFieldValue('lados', 'PARAM1');
      def.setFieldValue('angulo', 'PARAM2');

      const rep = ws.newBlock('repita_expr');
      const readLados = ws.newBlock('ler_variavel');
      readLados.setFieldValue('lados', 'VAR');
      rep.getInput('TIMES')!.connection!.connect(readLados.outputConnection!);

      const fwd = ws.newBlock('andar_passos');
      fwd.setFieldValue(4, 'STEPS');
      const turn = ws.newBlock('virar_direita_expr');
      const readAngulo = ws.newBlock('ler_variavel');
      readAngulo.setFieldValue('angulo', 'VAR');
      turn.getInput('ANGLE')!.connection!.connect(readAngulo.outputConnection!);
      chainBlocks([fwd, turn]);
      rep.getInput('DO')!.connection!.connect(fwd.previousConnection!);
      def.getInput('BODY')!.connection!.connect(rep.previousConnection!);

      const callSq = ws.newBlock('chamar_funcao_2');
      callSq.setFieldValue('poligono', 'NAME');
      const n4 = ws.newBlock('valor_numero');
      n4.setFieldValue(4, 'VALUE');
      const n90 = ws.newBlock('valor_numero');
      n90.setFieldValue(90, 'VALUE');
      callSq.getInput('ARG1')!.connection!.connect(n4.outputConnection!);
      callSq.getInput('ARG2')!.connection!.connect(n90.outputConnection!);

      const shift = ws.newBlock('passo_lateral_dir');
      shift.setFieldValue(7, 'STEPS');

      const callTri = ws.newBlock('chamar_funcao_2');
      callTri.setFieldValue('poligono', 'NAME');
      const n3 = ws.newBlock('valor_numero');
      n3.setFieldValue(3, 'VALUE');
      const n120 = ws.newBlock('valor_numero');
      n120.setFieldValue(120, 'VALUE');
      callTri.getInput('ARG1')!.connection!.connect(n3.outputConnection!);
      callTri.getInput('ARG2')!.connection!.connect(n120.outputConnection!);

      chainBlocks([start, callSq, shift, callTri]);
    });

    expect(res.passed).toBe(true);
    expect(res.stars).toBe(3);
    expect(res.blocksUsed).toBe(13);
  });

  it('G.12 (A Travessia 360° — Grande Final) resolve com 3★ em 9 blocos unindo todas as habilidades', async () => {
    const level = getLevelById('level-g12') as Free360LevelDefinition;

    const res = await runFree360Workspace(level, (ws, start) => {
      const m1 = ws.newBlock('andar_passos');
      m1.setFieldValue(1, 'STEPS');
      const jump = ws.newBlock('pular');
      const strafe = ws.newBlock('passo_lateral_dir');
      strafe.setFieldValue(2, 'STEPS');
      const tr45 = ws.newBlock('virar_direita_graus');
      tr45.setFieldValue('45', 'ANGLE');
      const diag = ws.newBlock('andar_passos');
      diag.setFieldValue(4, 'STEPS');
      const tl45 = ws.newBlock('virar_esquerda_graus');
      tl45.setFieldValue('45', 'ANGLE');

      const rep = ws.newBlock('repita');
      rep.setFieldValue(3, 'TIMES');
      const side = ws.newBlock('andar_passos');
      side.setFieldValue(4, 'STEPS');
      const tr120 = ws.newBlock('virar_direita_graus');
      tr120.setFieldValue('120', 'ANGLE');
      chainBlocks([side, tr120]);
      rep.getInput('DO')!.connection!.connect(side.previousConnection!);

      chainBlocks([start, m1, jump, strafe, tr45, diag, tl45, rep]);
    });

    expect(res.passed).toBe(true);
    expect(res.stars).toBe(3);
    expect(res.blocksUsed).toBe(9);
  });

  it('G.★ (Caixa de Areia 360°) permite criação livre de formas geométricas sem falha de meta', async () => {
    const level = getLevelById('level-g-sandbox') as Free360LevelDefinition;

    // Desenha um hexágono livre com 6 × 60°
    const res = await runFree360Workspace(level, (ws, start) => {
      const rep = ws.newBlock('repita');
      rep.setFieldValue(6, 'TIMES');
      const side = ws.newBlock('andar_passos');
      side.setFieldValue(3, 'STEPS');
      const turn = ws.newBlock('virar_direita_graus');
      turn.setFieldValue('60', 'ANGLE');
      chainBlocks([side, turn]);
      rep.getInput('DO')!.connection!.connect(side.previousConnection!);
      chainBlocks([start, rep]);
    });

    expect(res.passed).toBe(true);
    expect(res.stars).toBe(3);
  });
});
