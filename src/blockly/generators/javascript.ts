import type * as Blockly from 'blockly';
import { Order as JavascriptOrder, javascriptGenerator } from 'blockly/javascript';
import { START_BLOCK_TYPE } from '../blocks';
import {
  sanitizeAngleDeg,
  sanitizeRepeatCount,
  sanitizeRoutineName,
  sanitizeStepAmount,
} from './pythonMapper';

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

  javascriptGenerator.forBlock['nao_logico'] = (block: Blockly.Block, generator) => {
    const value = generator.valueToCode(block, 'VALUE', JavascriptOrder.NONE) || 'false';
    return [`!(${value})`, JavascriptOrder.LOGICAL_NOT];
  };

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

  javascriptGenerator.forBlock['valor_numero'] = (block: Blockly.Block) => {
    const raw = Number(block.getFieldValue('VALUE') ?? 0);
    const num = Number.isFinite(raw) ? Math.trunc(raw) : 0;
    return [String(num), num < 0 ? JavascriptOrder.UNARY_NEGATION : JavascriptOrder.ATOMIC];
  };

  javascriptGenerator.forBlock['ler_variavel'] = (block: Blockly.Block) => {
    const varName = sanitizeRoutineName(block.getFieldValue('VAR'));
    return [`(__vars[${JSON.stringify(varName)}] ?? 0)`, JavascriptOrder.ATOMIC];
  };

  javascriptGenerator.forBlock['soma_num'] = (block: Blockly.Block, generator) => {
    const rawOp = block.getFieldValue('OP');
    const op = rawOp === '-' ? '-' : rawOp === '*' ? '*' : '+';
    const order =
      op === '*'
        ? JavascriptOrder.MULTIPLICATION
        : op === '-'
          ? JavascriptOrder.SUBTRACTION
          : JavascriptOrder.ADDITION;
    const left = generator.valueToCode(block, 'A', order) || '0';
    const right = generator.valueToCode(block, 'B', order) || '0';
    return [`${left} ${op} ${right}`, order];
  };

  javascriptGenerator.forBlock['definir_variavel'] = (block: Blockly.Block, generator) => {
    const varName = sanitizeRoutineName(block.getFieldValue('VAR'));
    const value = generator.valueToCode(block, 'VALUE', JavascriptOrder.NONE) || '0';
    return `__vars[${JSON.stringify(varName)}] = Number(${value}) || 0;\n`;
  };

  javascriptGenerator.forBlock['mudar_variavel'] = (block: Blockly.Block, generator) => {
    const varName = sanitizeRoutineName(block.getFieldValue('VAR'));
    const delta = generator.valueToCode(block, 'DELTA', JavascriptOrder.NONE) || '0';
    return `__vars[${JSON.stringify(varName)}] = (__vars[${JSON.stringify(varName)}] ?? 0) + (Number(${delta}) || 0);\n`;
  };

  javascriptGenerator.forBlock['repita_expr'] = (block: Blockly.Block, generator) => {
    const loopVar = buildSafeLoopVar(block.id);
    const countVar = `__n_${block.id.replace(/[^a-zA-Z0-9_]/g, '_')}`;
    const timesExpr = generator.valueToCode(block, 'TIMES', JavascriptOrder.NONE) || '0';
    const branch = generator.statementToCode(block, 'DO');
    return (
      `const ${countVar} = Math.max(0, Math.min(50, Math.trunc(Number(${timesExpr}) || 0)));\n` +
      `for (let ${loopVar} = 0; ${loopVar} < ${countVar}; ${loopVar}++) {\n` +
      `  await api.loopTick(${JSON.stringify(block.id)}, ${loopVar} + 1, ${countVar});\n` +
      `${branch}` +
      `}\n`
    );
  };

  javascriptGenerator.forBlock['definir_funcao_1'] = (block: Blockly.Block, generator) => {
    const name = sanitizeRoutineName(block.getFieldValue('NAME'));
    const param = sanitizeRoutineName(block.getFieldValue('PARAM'));
    const branch = generator.statementToCode(block, 'BODY');
    return (
      `async function __fn_${name}(__arg0 = 0) {\n` +
      `  const __hasPrev = Object.prototype.hasOwnProperty.call(__vars, ${JSON.stringify(param)});\n` +
      `  const __prevVal = __vars[${JSON.stringify(param)}];\n` +
      `  __vars[${JSON.stringify(param)}] = Number(__arg0) || 0;\n` +
      `  try {\n` +
      `${branch}` +
      `  } finally {\n` +
      `    if (__hasPrev) {\n` +
      `      __vars[${JSON.stringify(param)}] = __prevVal;\n` +
      `    } else {\n` +
      `      delete __vars[${JSON.stringify(param)}];\n` +
      `    }\n` +
      `  }\n` +
      `}\n`
    );
  };

  javascriptGenerator.forBlock['definir_funcao_2'] = (block: Blockly.Block, generator) => {
    const name = sanitizeRoutineName(block.getFieldValue('NAME'));
    const param1 = sanitizeRoutineName(block.getFieldValue('PARAM1'));
    const rawParam2 = sanitizeRoutineName(block.getFieldValue('PARAM2'));
    const param2 = rawParam2 === param1 ? `${rawParam2}_2` : rawParam2;
    const branch = generator.statementToCode(block, 'BODY');
    return (
      `async function __fn_${name}(__arg0 = 0, __arg1 = 0) {\n` +
      `  const __hasPrev0 = Object.prototype.hasOwnProperty.call(__vars, ${JSON.stringify(param1)});\n` +
      `  const __prevVal0 = __vars[${JSON.stringify(param1)}];\n` +
      `  __vars[${JSON.stringify(param1)}] = Number(__arg0) || 0;\n` +
      `  const __hasPrev1 = Object.prototype.hasOwnProperty.call(__vars, ${JSON.stringify(param2)});\n` +
      `  const __prevVal1 = __vars[${JSON.stringify(param2)}];\n` +
      `  __vars[${JSON.stringify(param2)}] = Number(__arg1) || 0;\n` +
      `  try {\n` +
      `${branch}` +
      `  } finally {\n` +
      `    if (__hasPrev1) {\n` +
      `      __vars[${JSON.stringify(param2)}] = __prevVal1;\n` +
      `    } else {\n` +
      `      delete __vars[${JSON.stringify(param2)}];\n` +
      `    }\n` +
      `    if (__hasPrev0) {\n` +
      `      __vars[${JSON.stringify(param1)}] = __prevVal0;\n` +
      `    } else {\n` +
      `      delete __vars[${JSON.stringify(param1)}];\n` +
      `    }\n` +
      `  }\n` +
      `}\n`
    );
  };

  javascriptGenerator.forBlock['chamar_funcao_1'] = (block: Blockly.Block, generator) => {
    const name = sanitizeRoutineName(block.getFieldValue('NAME'));
    const arg = generator.valueToCode(block, 'ARG', JavascriptOrder.NONE) || '0';
    return (
      `await api.callRoutine(${JSON.stringify(block.id)});\n` +
      `if (typeof __fn_${name} === 'function') await __fn_${name}(${arg});\n`
    );
  };

  javascriptGenerator.forBlock['chamar_funcao_2'] = (block: Blockly.Block, generator) => {
    const name = sanitizeRoutineName(block.getFieldValue('NAME'));
    const arg1 = generator.valueToCode(block, 'ARG1', JavascriptOrder.NONE) || '0';
    const arg2 = generator.valueToCode(block, 'ARG2', JavascriptOrder.NONE) || '0';
    return (
      `await api.callRoutine(${JSON.stringify(block.id)});\n` +
      `if (typeof __fn_${name} === 'function') await __fn_${name}(${arg1}, ${arg2});\n`
    );
  };

  javascriptGenerator.forBlock['chamar_funcao_ret'] = (block: Blockly.Block, generator) => {
    const name = sanitizeRoutineName(block.getFieldValue('NAME'));
    const arg = generator.valueToCode(block, 'ARG', JavascriptOrder.NONE) || '0';
    return [
      `(await api.callRoutine(${JSON.stringify(block.id)}), typeof __fn_${name} === 'function' ? (await __fn_${name}(${arg})) : 0)`,
      JavascriptOrder.ATOMIC,
    ];
  };

  javascriptGenerator.forBlock['retornar_valor'] = (block: Blockly.Block, generator) => {
    let parent = block.getSurroundParent();
    let insideFn = false;
    while (parent) {
      if (
        parent.type === 'definir_rotina' ||
        parent.type === 'definir_funcao_1' ||
        parent.type === 'definir_funcao_2'
      ) {
        insideFn = true;
        break;
      }
      parent = parent.getSurroundParent();
    }
    if (!insideFn) {
      return `/* return fora de função ignorado */\n`;
    }
    const value = generator.valueToCode(block, 'VALUE', JavascriptOrder.NONE) || '0';
    return `return (Number(${value}) || 0);\n`;
  };

  // --- Grupo 2: Blocos 360° Parametrizados (Etapa 11.2 / ADR-018) ---

  javascriptGenerator.forBlock['andar_passos'] = (block: Blockly.Block) => {
    const steps = sanitizeStepAmount(block.getFieldValue('STEPS'), 15);
    return `await api.exec('MOVE_FORWARD', ${JSON.stringify(block.id)}, { amount: ${steps} });\n`;
  };

  javascriptGenerator.forBlock['recuar_passos'] = (block: Blockly.Block) => {
    const steps = sanitizeStepAmount(block.getFieldValue('STEPS'), 15);
    return `await api.exec('MOVE_BACKWARD', ${JSON.stringify(block.id)}, { amount: ${steps} });\n`;
  };

  javascriptGenerator.forBlock['passo_lateral_esq'] = (block: Blockly.Block) => {
    const steps = sanitizeStepAmount(block.getFieldValue('STEPS'), 10);
    return `await api.exec('STRAFE_LEFT', ${JSON.stringify(block.id)}, { amount: ${steps} });\n`;
  };

  javascriptGenerator.forBlock['passo_lateral_dir'] = (block: Blockly.Block) => {
    const steps = sanitizeStepAmount(block.getFieldValue('STEPS'), 10);
    return `await api.exec('STRAFE_RIGHT', ${JSON.stringify(block.id)}, { amount: ${steps} });\n`;
  };

  javascriptGenerator.forBlock['virar_esquerda_graus'] = (block: Blockly.Block) => {
    const angle = sanitizeAngleDeg(block.getFieldValue('ANGLE'));
    return `await api.exec('TURN_LEFT', ${JSON.stringify(block.id)}, { angleDeg: ${angle} });\n`;
  };

  javascriptGenerator.forBlock['virar_direita_graus'] = (block: Blockly.Block) => {
    const angle = sanitizeAngleDeg(block.getFieldValue('ANGLE'));
    return `await api.exec('TURN_RIGHT', ${JSON.stringify(block.id)}, { angleDeg: ${angle} });\n`;
  };

  javascriptGenerator.forBlock['andar_passos_expr'] = (block: Blockly.Block, generator) => {
    const stepsExpr = generator.valueToCode(block, 'STEPS', JavascriptOrder.NONE) || '1';
    return `await api.exec('MOVE_FORWARD', ${JSON.stringify(block.id)}, { amount: Number(${stepsExpr}) || 1 });\n`;
  };

  javascriptGenerator.forBlock['virar_esquerda_expr'] = (block: Blockly.Block, generator) => {
    const angleExpr = generator.valueToCode(block, 'ANGLE', JavascriptOrder.NONE) || '90';
    return `await api.exec('TURN_LEFT', ${JSON.stringify(block.id)}, { angleDeg: Number(${angleExpr}) || 0 });\n`;
  };

  javascriptGenerator.forBlock['virar_direita_expr'] = (block: Blockly.Block, generator) => {
    const angleExpr = generator.valueToCode(block, 'ANGLE', JavascriptOrder.NONE) || '90';
    return `await api.exec('TURN_RIGHT', ${JSON.stringify(block.id)}, { angleDeg: Number(${angleExpr}) || 0 });\n`;
  };

  javascriptGenerator.forBlock['sensor_obstaculo_frente'] = (block: Blockly.Block) => [
    `await api.sensor('OBSTACLE_AHEAD', ${JSON.stringify(block.id)})`,
    JavascriptOrder.AWAIT,
  ];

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
    .filter(
      (block) =>
        block.type === 'definir_rotina' ||
        block.type === 'definir_funcao_1' ||
        block.type === 'definir_funcao_2',
    );

  javascriptGenerator.init(workspace);
  try {
    const parts: string[] = ['const __vars = Object.create(null);'];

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
