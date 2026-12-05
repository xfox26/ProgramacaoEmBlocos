import type * as Blockly from 'blockly';
import { pythonGenerator } from 'blockly/python';
import { PYTHON_FUNCTION_NAMES, type PythonProjection } from '../../types';
import { START_BLOCK_TYPE } from '../blocks';
import {
  formatBlockMarker,
  parseInstrumentedPython,
  sanitizeRepeatCount,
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

  pythonRegistered = true;
}

/**
 * Gera a projeção Python limpa e o mapa blockId -> linhas somente a partir
 * do bloco chapéu inicial ("Quando clicar em Executar"), ignorando blocos órfãos.
 */
export function generatePythonFromWorkspace(workspace: Blockly.Workspace): PythonProjection {
  registerPythonGenerators();

  const startBlock = workspace.getBlocksByType(START_BLOCK_TYPE, false)[0];
  const firstBlock = startBlock?.getNextBlock();
  if (!firstBlock) {
    return {
      lines: [],
      blockToLines: new Map(),
    };
  }

  pythonGenerator.init(workspace);
  try {
    const raw = pythonGenerator.blockToCode(firstBlock);
    const code = typeof raw === 'string' ? raw : raw[0];
    return parseInstrumentedPython(code);
  } finally {
    pythonGenerator.nameDB_?.reset();
  }
}
