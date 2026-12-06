import type * as Blockly from 'blockly';
import { Order as PythonOrder, pythonGenerator } from 'blockly/python';
import {
  PYTHON_FUNCTION_NAMES,
  PYTHON_SENSOR_NAMES,
  type PythonProjection,
} from '../../types';
import { START_BLOCK_TYPE } from '../blocks';
import {
  formatBlockMarker,
  parseInstrumentedPython,
  sanitizeAngleDeg,
  sanitizeRepeatCount,
  sanitizeRoutineName,
  sanitizeStepAmount,
} from './pythonMapper';

let pythonRegistered = false;

const LOOP_VAR_NAMES = ['i', 'j', 'k', 'm', 'n'] as const;

function getPythonLoopVarName(block: Blockly.Block): string {
  let depth = 0;
  let parent = block.getSurroundParent();
  while (parent) {
    if (parent.type === 'repita' || parent.type === 'repita_expr') {
      depth += 1;
    }
    parent = parent.getSurroundParent();
  }
  return LOOP_VAR_NAMES[depth] ?? `i_${depth + 1}`;
}

function isInsideFunctionBlock(block: Blockly.Block): boolean {
  let parent = block.getSurroundParent();
  while (parent) {
    if (
      parent.type === 'definir_rotina' ||
      parent.type === 'definir_funcao_1' ||
      parent.type === 'definir_funcao_2'
    ) {
      return true;
    }
    parent = parent.getSurroundParent();
  }
  return false;
}

/**
 * Registra os geradores Python instrumentados para exibição sincronizada (ADR-005 e ADR-007).
 */
export function registerPythonGenerators(): void {
  if (pythonRegistered) return;

  pythonGenerator.INDENT = '    ';

  pythonGenerator.forBlock[START_BLOCK_TYPE] = () => '';

  pythonGenerator.forBlock['andar'] = (block: Blockly.Block) =>
    `${PYTHON_FUNCTION_NAMES.MOVE_FORWARD}()${formatBlockMarker(block.id)}\n`;

  pythonGenerator.forBlock['virar_esquerda'] = (block: Blockly.Block) =>
    `${PYTHON_FUNCTION_NAMES.TURN_LEFT}()${formatBlockMarker(block.id)}\n`;

  pythonGenerator.forBlock['virar_direita'] = (block: Blockly.Block) =>
    `${PYTHON_FUNCTION_NAMES.TURN_RIGHT}()${formatBlockMarker(block.id)}\n`;

  pythonGenerator.forBlock['pular'] = (block: Blockly.Block) =>
    `${PYTHON_FUNCTION_NAMES.JUMP}()${formatBlockMarker(block.id)}\n`;

  pythonGenerator.forBlock['pegar'] = (block: Blockly.Block) =>
    `${PYTHON_FUNCTION_NAMES.PICK_ITEM}()${formatBlockMarker(block.id)}\n`;

  pythonGenerator.forBlock['soltar'] = (block: Blockly.Block) =>
    `${PYTHON_FUNCTION_NAMES.DROP_ITEM}()${formatBlockMarker(block.id)}\n`;

  pythonGenerator.forBlock['esconder'] = (block: Blockly.Block) =>
    `${PYTHON_FUNCTION_NAMES.HIDE}()${formatBlockMarker(block.id)}\n`;

  pythonGenerator.forBlock['esperar'] = (block: Blockly.Block) =>
    `${PYTHON_FUNCTION_NAMES.WAIT}()${formatBlockMarker(block.id)}\n`;

  pythonGenerator.forBlock['miar'] = (block: Blockly.Block) =>
    `${PYTHON_FUNCTION_NAMES.MEOW}()${formatBlockMarker(block.id)}\n`;

  pythonGenerator.forBlock['empurrar'] = (block: Blockly.Block) =>
    `${PYTHON_FUNCTION_NAMES.PUSH}()${formatBlockMarker(block.id)}\n`;

  pythonGenerator.forBlock['puxar'] = (block: Blockly.Block) =>
    `${PYTHON_FUNCTION_NAMES.PULL}()${formatBlockMarker(block.id)}\n`;

  pythonGenerator.forBlock['repita'] = (block: Blockly.Block, generator) => {
    const times = sanitizeRepeatCount(block.getFieldValue('TIMES'), 20);
    const loopVar = getPythonLoopVarName(block);
    const branch = generator.statementToCode(block, 'DO');
    const body = branch.trim().length > 0 ? branch : `${generator.INDENT}pass\n`;
    return `for ${loopVar} in range(${times}):${formatBlockMarker(block.id)}\n${body}`;
  };

  pythonGenerator.forBlock['definir_rotina'] = (block: Blockly.Block, generator) => {
    const name = sanitizeRoutineName(block.getFieldValue('NAME'));
    const branch = generator.statementToCode(block, 'BODY');
    const body = branch.trim().length > 0 ? branch : `${generator.INDENT}pass\n`;
    return `def ${name}():${formatBlockMarker(block.id)}\n${body}`;
  };

  pythonGenerator.forBlock['chamar_rotina'] = (block: Blockly.Block) => {
    const name = sanitizeRoutineName(block.getFieldValue('NAME'));
    return `${name}()${formatBlockMarker(block.id)}\n`;
  };

  pythonGenerator.forBlock['sensor_caminho_livre'] = () => [
    `${PYTHON_SENSOR_NAMES.PATH_CLEAR}()`,
    PythonOrder.FUNCTION_CALL,
  ];

  pythonGenerator.forBlock['sensor_tem_item'] = () => [
    `${PYTHON_SENSOR_NAMES.HAS_ITEM_HERE}()`,
    PythonOrder.FUNCTION_CALL,
  ];

  pythonGenerator.forBlock['sensor_cao_olhando'] = () => [
    `${PYTHON_SENSOR_NAMES.DOG_WATCHING}()`,
    PythonOrder.FUNCTION_CALL,
  ];

  pythonGenerator.forBlock['nao_logico'] = (block: Blockly.Block, generator) => {
    const value = generator.valueToCode(block, 'VALUE', PythonOrder.LOGICAL_NOT) || 'False';
    return [`not ${value}`, PythonOrder.LOGICAL_NOT];
  };

  pythonGenerator.forBlock['se_faca'] = (block: Blockly.Block, generator) => {
    const cond = generator.valueToCode(block, 'COND', PythonOrder.NONE) || 'False';
    const branch = generator.statementToCode(block, 'DO');
    const body = branch.trim().length > 0 ? branch : `${generator.INDENT}pass\n`;
    return `if ${cond}:${formatBlockMarker(block.id)}\n${body}`;
  };

  pythonGenerator.forBlock['se_senao'] = (block: Blockly.Block, generator) => {
    const cond = generator.valueToCode(block, 'COND', PythonOrder.NONE) || 'False';
    const doBranch = generator.statementToCode(block, 'DO');
    const elseBranch = generator.statementToCode(block, 'ELSE');
    const doBody = doBranch.trim().length > 0 ? doBranch : `${generator.INDENT}pass\n`;
    const elseBody = elseBranch.trim().length > 0 ? elseBranch : `${generator.INDENT}pass\n`;
    return (
      `if ${cond}:${formatBlockMarker(block.id)}\n${doBody}` +
      `else:${formatBlockMarker(block.id)}\n${elseBody}`
    );
  };

  pythonGenerator.forBlock['enquanto_nao_meta'] = (block: Blockly.Block, generator) => {
    const branch = generator.statementToCode(block, 'DO');
    const body = branch.trim().length > 0 ? branch : `${generator.INDENT}pass\n`;
    return `while not ${PYTHON_SENSOR_NAMES.AT_GOAL}():${formatBlockMarker(block.id)}\n${body}`;
  };

  pythonGenerator.forBlock['valor_numero'] = (block: Blockly.Block) => {
    const raw = Number(block.getFieldValue('VALUE') ?? 0);
    const num = Number.isFinite(raw) ? Math.trunc(raw) : 0;
    return [String(num), num < 0 ? PythonOrder.UNARY_SIGN : PythonOrder.ATOMIC];
  };

  pythonGenerator.forBlock['ler_variavel'] = (block: Blockly.Block) => {
    const varName = sanitizeRoutineName(block.getFieldValue('VAR'));
    return [varName, PythonOrder.ATOMIC];
  };

  pythonGenerator.forBlock['soma_num'] = (block: Blockly.Block, generator) => {
    const rawOp = block.getFieldValue('OP');
    const op = rawOp === '-' ? '-' : rawOp === '*' ? '*' : '+';
    const order = op === '*' ? PythonOrder.MULTIPLICATIVE : PythonOrder.ADDITIVE;
    const left = generator.valueToCode(block, 'A', order) || '0';
    const right = generator.valueToCode(block, 'B', order) || '0';
    return [`${left} ${op} ${right}`, order];
  };

  pythonGenerator.forBlock['definir_variavel'] = (block: Blockly.Block, generator) => {
    const varName = sanitizeRoutineName(block.getFieldValue('VAR'));
    const value = generator.valueToCode(block, 'VALUE', PythonOrder.NONE) || '0';
    return `${varName} = ${value}${formatBlockMarker(block.id)}\n`;
  };

  pythonGenerator.forBlock['mudar_variavel'] = (block: Blockly.Block, generator) => {
    const varName = sanitizeRoutineName(block.getFieldValue('VAR'));
    const delta = generator.valueToCode(block, 'DELTA', PythonOrder.NONE) || '0';
    return `${varName} = ${varName} + ${delta}${formatBlockMarker(block.id)}\n`;
  };

  pythonGenerator.forBlock['repita_expr'] = (block: Blockly.Block, generator) => {
    const times = generator.valueToCode(block, 'TIMES', PythonOrder.NONE) || '0';
    const loopVar = getPythonLoopVarName(block);
    const branch = generator.statementToCode(block, 'DO');
    const body = branch.trim().length > 0 ? branch : `${generator.INDENT}pass\n`;
    return `for ${loopVar} in range(${times}):${formatBlockMarker(block.id)}\n${body}`;
  };

  pythonGenerator.forBlock['definir_funcao_1'] = (block: Blockly.Block, generator) => {
    const name = sanitizeRoutineName(block.getFieldValue('NAME'));
    const param = sanitizeRoutineName(block.getFieldValue('PARAM'));
    const branch = generator.statementToCode(block, 'BODY');
    const body = branch.trim().length > 0 ? branch : `${generator.INDENT}pass\n`;
    return `def ${name}(${param}):${formatBlockMarker(block.id)}\n${body}`;
  };

  pythonGenerator.forBlock['definir_funcao_2'] = (block: Blockly.Block, generator) => {
    const name = sanitizeRoutineName(block.getFieldValue('NAME'));
    const param1 = sanitizeRoutineName(block.getFieldValue('PARAM1'));
    const rawParam2 = sanitizeRoutineName(block.getFieldValue('PARAM2'));
    const param2 = rawParam2 === param1 ? `${rawParam2}_2` : rawParam2;
    const branch = generator.statementToCode(block, 'BODY');
    const body = branch.trim().length > 0 ? branch : `${generator.INDENT}pass\n`;
    return `def ${name}(${param1}, ${param2}):${formatBlockMarker(block.id)}\n${body}`;
  };

  pythonGenerator.forBlock['chamar_funcao_1'] = (block: Blockly.Block, generator) => {
    const name = sanitizeRoutineName(block.getFieldValue('NAME'));
    const arg = generator.valueToCode(block, 'ARG', PythonOrder.NONE) || '0';
    return `${name}(${arg})${formatBlockMarker(block.id)}\n`;
  };

  pythonGenerator.forBlock['chamar_funcao_2'] = (block: Blockly.Block, generator) => {
    const name = sanitizeRoutineName(block.getFieldValue('NAME'));
    const arg1 = generator.valueToCode(block, 'ARG1', PythonOrder.NONE) || '0';
    const arg2 = generator.valueToCode(block, 'ARG2', PythonOrder.NONE) || '0';
    return `${name}(${arg1}, ${arg2})${formatBlockMarker(block.id)}\n`;
  };

  pythonGenerator.forBlock['chamar_funcao_ret'] = (block: Blockly.Block, generator) => {
    const name = sanitizeRoutineName(block.getFieldValue('NAME'));
    const arg = generator.valueToCode(block, 'ARG', PythonOrder.NONE) || '0';
    return [`${name}(${arg})`, PythonOrder.FUNCTION_CALL];
  };

  pythonGenerator.forBlock['retornar_valor'] = (block: Blockly.Block, generator) => {
    if (!isInsideFunctionBlock(block)) {
      return `# return fora de funcao (ignorado)${formatBlockMarker(block.id)}\n`;
    }
    const value = generator.valueToCode(block, 'VALUE', PythonOrder.NONE) || '0';
    return `return ${value}${formatBlockMarker(block.id)}\n`;
  };

  // --- Grupo 2: Blocos 360° Parametrizados (Etapa 11.2 / ADR-018) ---

  pythonGenerator.forBlock['andar_passos'] = (block: Blockly.Block) => {
    const steps = sanitizeStepAmount(block.getFieldValue('STEPS'), 15);
    return `${PYTHON_FUNCTION_NAMES.MOVE_FORWARD}(${steps})${formatBlockMarker(block.id)}\n`;
  };

  pythonGenerator.forBlock['recuar_passos'] = (block: Blockly.Block) => {
    const steps = sanitizeStepAmount(block.getFieldValue('STEPS'), 15);
    return `${PYTHON_FUNCTION_NAMES.MOVE_BACKWARD}(${steps})${formatBlockMarker(block.id)}\n`;
  };

  pythonGenerator.forBlock['passo_lateral_esq'] = (block: Blockly.Block) => {
    const steps = sanitizeStepAmount(block.getFieldValue('STEPS'), 10);
    return `${PYTHON_FUNCTION_NAMES.STRAFE_LEFT}(${steps})${formatBlockMarker(block.id)}\n`;
  };

  pythonGenerator.forBlock['passo_lateral_dir'] = (block: Blockly.Block) => {
    const steps = sanitizeStepAmount(block.getFieldValue('STEPS'), 10);
    return `${PYTHON_FUNCTION_NAMES.STRAFE_RIGHT}(${steps})${formatBlockMarker(block.id)}\n`;
  };

  pythonGenerator.forBlock['virar_esquerda_graus'] = (block: Blockly.Block) => {
    const angle = sanitizeAngleDeg(block.getFieldValue('ANGLE'));
    return `${PYTHON_FUNCTION_NAMES.TURN_LEFT}(${angle})${formatBlockMarker(block.id)}\n`;
  };

  pythonGenerator.forBlock['virar_direita_graus'] = (block: Blockly.Block) => {
    const angle = sanitizeAngleDeg(block.getFieldValue('ANGLE'));
    return `${PYTHON_FUNCTION_NAMES.TURN_RIGHT}(${angle})${formatBlockMarker(block.id)}\n`;
  };

  pythonGenerator.forBlock['andar_passos_expr'] = (block: Blockly.Block, generator) => {
    const stepsExpr = generator.valueToCode(block, 'STEPS', PythonOrder.NONE) || '1';
    return `${PYTHON_FUNCTION_NAMES.MOVE_FORWARD}(${stepsExpr})${formatBlockMarker(block.id)}\n`;
  };

  pythonGenerator.forBlock['virar_esquerda_expr'] = (block: Blockly.Block, generator) => {
    const angleExpr = generator.valueToCode(block, 'ANGLE', PythonOrder.NONE) || '90';
    return `${PYTHON_FUNCTION_NAMES.TURN_LEFT}(${angleExpr})${formatBlockMarker(block.id)}\n`;
  };

  pythonGenerator.forBlock['virar_direita_expr'] = (block: Blockly.Block, generator) => {
    const angleExpr = generator.valueToCode(block, 'ANGLE', PythonOrder.NONE) || '90';
    return `${PYTHON_FUNCTION_NAMES.TURN_RIGHT}(${angleExpr})${formatBlockMarker(block.id)}\n`;
  };

  pythonGenerator.forBlock['sensor_obstaculo_frente'] = () => [
    `${PYTHON_SENSOR_NAMES.OBSTACLE_AHEAD}()`,
    PythonOrder.FUNCTION_CALL,
  ];

  pythonRegistered = true;
}

/**
 * Gera a projeção Python limpa e o mapa blockId -> linhas a partir das rotinas definidas
 * e do bloco chapéu inicial ("Quando clicar em Executar"), ignorando outros blocos órfãos.
 */
export function generatePythonFromWorkspace(workspace: Blockly.Workspace): PythonProjection {
  registerPythonGenerators();

  const routineBlocks = workspace
    .getTopBlocks(true)
    .filter(
      (block) =>
        block.type === 'definir_rotina' ||
        block.type === 'definir_funcao_1' ||
        block.type === 'definir_funcao_2',
    );
  const startBlock = workspace.getBlocksByType(START_BLOCK_TYPE, false)[0];
  const firstBlock = startBlock?.getNextBlock();

  if (routineBlocks.length === 0 && !firstBlock) {
    return {
      lines: [],
      blockToLines: new Map(),
    };
  }

  pythonGenerator.init(workspace);
  try {
    const sections: string[] = [];

    for (const routineBlock of routineBlocks) {
      const rawDef = pythonGenerator.blockToCode(routineBlock);
      const defCode = typeof rawDef === 'string' ? rawDef : rawDef[0];
      if (defCode.trim().length > 0) {
        sections.push(defCode.replace(/\n+$/, ''));
      }
    }

    if (firstBlock) {
      const rawMain = pythonGenerator.blockToCode(firstBlock);
      const mainCode = typeof rawMain === 'string' ? rawMain : rawMain[0];
      if (mainCode.trim().length > 0) {
        sections.push(mainCode.replace(/\n+$/, ''));
      }
    }

    return parseInstrumentedPython(sections.join('\n\n'));
  } finally {
    pythonGenerator.nameDB_?.reset();
  }
}
