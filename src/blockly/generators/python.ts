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
  sanitizeRepeatCount,
  sanitizeRoutineName,
} from './pythonMapper';

let pythonRegistered = false;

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
    const branch = generator.statementToCode(block, 'DO');
    const body = branch.trim().length > 0 ? branch : `${generator.INDENT}pass\n`;
    return `for i in range(${times}):${formatBlockMarker(block.id)}\n${body}`;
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
    .filter((block) => block.type === 'definir_rotina');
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
