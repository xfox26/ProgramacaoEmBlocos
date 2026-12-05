import type * as Blockly from 'blockly';
import { Order as JavascriptOrder, javascriptGenerator } from 'blockly/javascript';
import { START_BLOCK_TYPE } from '../blocks';
import { sanitizeRepeatCount, sanitizeRoutineName } from './pythonMapper';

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

  javascriptGenerator.forBlock['definir_rotina'] = (block: Blockly.Block, generator) => {
    const name = sanitizeRoutineName(block.getFieldValue('NAME'));
    const branch = generator.statementToCode(block, 'BODY');
    return `async function __fn_${name}() {\n${branch}}\n`;
  };

  javascriptGenerator.forBlock['chamar_rotina'] = (block: Blockly.Block) => {
    const name = sanitizeRoutineName(block.getFieldValue('NAME'));
    return (
      `await api.callRoutine(${JSON.stringify(block.id)});\n` +
      `if (typeof __fn_${name} === 'function') await __fn_${name}();\n`
    );
  };

  javascriptGenerator.forBlock['sensor_caminho_livre'] = (block: Blockly.Block) => [
    `await api.sensor('PATH_CLEAR', ${JSON.stringify(block.id)})`,
    JavascriptOrder.AWAIT,
  ];

  javascriptGenerator.forBlock['sensor_tem_item'] = (block: Blockly.Block) => [
    `await api.sensor('HAS_ITEM_HERE', ${JSON.stringify(block.id)})`,
    JavascriptOrder.AWAIT,
  ];

  javascriptGenerator.forBlock['sensor_cao_olhando'] = (block: Blockly.Block) => [
    `await api.sensor('DOG_WATCHING', ${JSON.stringify(block.id)})`,
    JavascriptOrder.AWAIT,
  ];

  javascriptGenerator.forBlock['se_faca'] = (block: Blockly.Block, generator) => {
    const cond = generator.valueToCode(block, 'COND', JavascriptOrder.NONE) || 'false';
    const branch = generator.statementToCode(block, 'DO');
    return `if (${cond}) {\n${branch}}\n`;
  };

  javascriptGenerator.forBlock['se_senao'] = (block: Blockly.Block, generator) => {
    const cond = generator.valueToCode(block, 'COND', JavascriptOrder.NONE) || 'false';
    const doBranch = generator.statementToCode(block, 'DO');
    const elseBranch = generator.statementToCode(block, 'ELSE');
    return `if (${cond}) {\n${doBranch}} else {\n${elseBranch}}\n`;
  };

  javascriptGenerator.forBlock['enquanto_nao_meta'] = (block: Blockly.Block, generator) => {
    const loopVar = buildSafeLoopVar(block.id);
    const branch = generator.statementToCode(block, 'DO');
    return (
      `let ${loopVar} = 0;\n` +
      `while (!(await api.sensor('AT_GOAL', ${JSON.stringify(block.id)}))) {\n` +
      `  ${loopVar} += 1;\n` +
      `  await api.loopTick(${JSON.stringify(block.id)}, ${loopVar});\n` +
      `${branch}` +
      `}\n`
    );
  };

  javascriptRegistered = true;
}

/**
 * Gera o corpo async JavaScript executável a partir das rotinas definidas
 * e do bloco chapéu inicial, ignorando outros blocos soltos no workspace.
 */
export function generateExecutableJsFromWorkspace(workspace: Blockly.Workspace): string {
  registerJavascriptGenerators();

  const startBlock = workspace.getBlocksByType(START_BLOCK_TYPE, false)[0];
  const firstBlock = startBlock?.getNextBlock();
  if (!firstBlock) {
    return '';
  }

  const routineBlocks = workspace
    .getTopBlocks(true)
    .filter((block) => block.type === 'definir_rotina');

  javascriptGenerator.init(workspace);
  try {
    const parts: string[] = [];

    for (const routineBlock of routineBlocks) {
      const rawDef = javascriptGenerator.blockToCode(routineBlock);
      const defCode = typeof rawDef === 'string' ? rawDef : rawDef[0];
      if (defCode.trim().length > 0) {
        parts.push(defCode.trim());
      }
    }

    const rawMain = javascriptGenerator.blockToCode(firstBlock);
    const mainCode = typeof rawMain === 'string' ? rawMain : rawMain[0];
    if (mainCode.trim().length > 0) {
      parts.push(mainCode.trim());
    }

    return parts.join('\n');
  } finally {
    javascriptGenerator.nameDB_?.reset();
  }
}
