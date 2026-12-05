import type * as Blockly from 'blockly';
import { javascriptGenerator } from 'blockly/javascript';
import { START_BLOCK_TYPE } from '../blocks';
import { sanitizeRepeatCount } from './pythonMapper';

let javascriptRegistered = false;

function buildSafeLoopVar(blockId: string): string {
  const sanitized = blockId.replace(/[^a-zA-Z0-9_]/g, '_');
  return `__i_${sanitized}`;
}

/**
 * Registra os geradores JavaScript assíncronos controlados para o ExecutionEngine (ADR-006).
 */
export function registerJavascriptGenerators(): void {
  if (javascriptRegistered) return;

  javascriptGenerator.INDENT = '  ';

  javascriptGenerator.forBlock[START_BLOCK_TYPE] = () => '';

  javascriptGenerator.forBlock['andar'] = (block: Blockly.Block) =>
    `await api.exec('MOVE_FORWARD', ${JSON.stringify(block.id)});\n`;

  javascriptGenerator.forBlock['virar_esquerda'] = (block: Blockly.Block) =>
    `await api.exec('TURN_LEFT', ${JSON.stringify(block.id)});\n`;

  javascriptGenerator.forBlock['virar_direita'] = (block: Blockly.Block) =>
    `await api.exec('TURN_RIGHT', ${JSON.stringify(block.id)});\n`;

  javascriptGenerator.forBlock['pular'] = (block: Blockly.Block) =>
    `await api.exec('JUMP', ${JSON.stringify(block.id)});\n`;

  javascriptGenerator.forBlock['pegar'] = (block: Blockly.Block) =>
    `await api.exec('PICK_ITEM', ${JSON.stringify(block.id)});\n`;

  javascriptGenerator.forBlock['soltar'] = (block: Blockly.Block) =>
    `await api.exec('DROP_ITEM', ${JSON.stringify(block.id)});\n`;

  javascriptGenerator.forBlock['esconder'] = (block: Blockly.Block) =>
    `await api.exec('HIDE', ${JSON.stringify(block.id)});\n`;

  javascriptGenerator.forBlock['esperar'] = (block: Blockly.Block) =>
    `await api.exec('WAIT', ${JSON.stringify(block.id)});\n`;

  javascriptGenerator.forBlock['miar'] = (block: Blockly.Block) =>
    `await api.exec('MEOW', ${JSON.stringify(block.id)});\n`;

  javascriptGenerator.forBlock['empurrar'] = (block: Blockly.Block) =>
    `await api.exec('PUSH', ${JSON.stringify(block.id)});\n`;

  javascriptGenerator.forBlock['puxar'] = (block: Blockly.Block) =>
    `await api.exec('PULL', ${JSON.stringify(block.id)});\n`;

  javascriptGenerator.forBlock['repita'] = (block: Blockly.Block, generator) => {
    const times = sanitizeRepeatCount(block.getFieldValue('TIMES'), 20);
    const loopVar = buildSafeLoopVar(block.id);
    const branch = generator.statementToCode(block, 'DO');
    return (
      `for (let ${loopVar} = 0; ${loopVar} < ${times}; ${loopVar}++) {\n` +
      `  await api.loopTick(${JSON.stringify(block.id)}, ${loopVar} + 1, ${times});\n` +
      `${branch}` +
      `}\n`
    );
  };

  javascriptRegistered = true;
}

/**
 * Gera o corpo async JavaScript executável apenas a partir do bloco chapéu inicial,
 * ignorando blocos soltos no workspace.
 */
export function generateExecutableJsFromWorkspace(workspace: Blockly.Workspace): string {
  registerJavascriptGenerators();

  const startBlock = workspace.getBlocksByType(START_BLOCK_TYPE, false)[0];
  const firstBlock = startBlock?.getNextBlock();
  if (!firstBlock) {
    return '';
  }

  javascriptGenerator.init(workspace);
  try {
    const raw = javascriptGenerator.blockToCode(firstBlock);
    const code = typeof raw === 'string' ? raw : raw[0];
    return code.trim();
  } finally {
    javascriptGenerator.nameDB_?.reset();
  }
}
