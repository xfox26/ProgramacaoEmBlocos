import {
  PYTHON_FUNCTION_NAMES,
  PYTHON_SENSOR_NAMES,
  type ActionType,
  type BlockTypeId,
  type LevelDefinition,
  type PythonLine,
  type PythonProjection,
  type SensorType,
} from '../types';
import { getAllowedPythonApiForLevel, type AllowedPythonApi } from './allowedApi';
import type { ExprNode, ProgramNode, StmtNode } from './ast';
import { PythonCompileError } from './errors';
import { parsePythonSource } from './parser';

const FORBIDDEN_IDENTIFIERS = new Set([
  '__proto__',
  'constructor',
  'prototype',
  'window',
  'document',
  'globalThis',
  'eval',
  'Function',
  'api',
]);

const SAFE_MATH_HELPERS = new Set(['abs', 'min', 'max']);

const ALL_KNOWN_ACTIONS = new Set<string>(Object.values(PYTHON_FUNCTION_NAMES));
const ALL_KNOWN_SENSORS = new Set<string>(Object.values(PYTHON_SENSOR_NAMES));

const ACTION_TO_BLOCK_CANDIDATES: Record<ActionType, BlockTypeId[]> = {
  MOVE_FORWARD: ['andar', 'andar_passos', 'andar_passos_expr'],
  MOVE_BACKWARD: ['recuar_passos'],
  STRAFE_LEFT: ['passo_lateral_esq'],
  STRAFE_RIGHT: ['passo_lateral_dir'],
  TURN_LEFT: ['virar_esquerda', 'virar_esquerda_graus', 'virar_esquerda_expr'],
  TURN_RIGHT: ['virar_direita', 'virar_direita_graus', 'virar_direita_expr'],
  JUMP: ['pular'],
  PICK_ITEM: ['pegar'],
  DROP_ITEM: ['soltar'],
  HIDE: ['esconder'],
  WAIT: ['esperar'],
  MEOW: ['miar'],
  PUSH: ['empurrar'],
  PULL: ['puxar'],
};

const SENSOR_TO_BLOCK_CANDIDATES: Record<SensorType, BlockTypeId[]> = {
  PATH_CLEAR: ['sensor_caminho_livre'],
  HAS_ITEM_HERE: ['sensor_tem_item'],
  DOG_WATCHING: ['sensor_cao_olhando'],
  AT_GOAL: ['enquanto_nao_meta'],
  OBSTACLE_AHEAD: ['sensor_obstaculo_frente'],
};

export interface PythonCompileResult {
  jsCode: string;
  pythonProjection: PythonProjection;
  statementCount: number;
  usedBlockTypes: BlockTypeId[];
  ast: ProgramNode;
}

export function buildLineBlockId(line: number): string {
  return `py-line-${line}`;
}

export function buildPythonProjectionFromSource(source: string): PythonProjection {
  const normalized = source.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  if (normalized.trim().length === 0) {
    return { lines: [], blockToLines: new Map() };
  }

  const rawLines = normalized.split('\n');
  const lines: PythonLine[] = [];
  const blockToLines = new Map<string, number[]>();

  rawLines.forEach((code, index) => {
    const lineNumber = index + 1;
    const blockId = buildLineBlockId(lineNumber);
    lines.push({ lineNumber, code, blockId });
    blockToLines.set(blockId, [lineNumber]);
  });

  return { lines, blockToLines };
}

export function countExecutableSourceLines(source: string): number {
  const normalized = source.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  return normalized
    .split('\n')
    .filter((line) => {
      const trimmed = line.trim();
      return trimmed.length > 0 && !trimmed.startsWith('#');
    }).length;
}

class PythonToJsCompiler {
  private readonly api: AllowedPythonApi;
  private readonly level: LevelDefinition;
  private readonly userFunctions = new Map<string, { params: string[]; line: number }>();
  private readonly usedBlockTypes = new Set<BlockTypeId>();
  private loopCounter = 0;

  constructor(level: LevelDefinition) {
    this.level = level;
    this.api = getAllowedPythonApiForLevel(level);
  }

  public compile(ast: ProgramNode): { jsCode: string; usedBlockTypes: BlockTypeId[] } {
    this.collectFunctions(ast.body);

    const defChunks: string[] = [];
    const mainChunks: string[] = [];

    for (const stmt of ast.body) {
      if (stmt.type === 'DefStmt') {
        defChunks.push(this.emitDef(stmt));
      } else {
        mainChunks.push(this.emitStmt(stmt, false, false, ''));
      }
    }

    const parts = [
      'const __vars = Object.create(null);',
      ...defChunks,
      ...mainChunks,
    ];

    return {
      jsCode: parts.join('\n'),
      usedBlockTypes: Array.from(this.usedBlockTypes),
    };
  }

  private assertSafeIdentifier(name: string, line: number): void {
    if (FORBIDDEN_IDENTIFIERS.has(name)) {
      throw new PythonCompileError(
        line,
        `O nome "${name}" é reservado pelo sistema. Escolha outro nome para sua variável ou função.`,
      );
    }
  }

  private markAllowedBlocks(candidates: readonly BlockTypeId[]): void {
    for (const candidate of candidates) {
      if (this.level.pedagogy.allowedBlocks.includes(candidate)) {
        this.usedBlockTypes.add(candidate);
      }
    }
  }

  private collectFunctions(stmts: readonly StmtNode[]): void {
    for (const stmt of stmts) {
      if (stmt.type === 'DefStmt') {
        this.assertSafeIdentifier(stmt.name, stmt.line);
        if (this.api.actions.has(stmt.name) || this.api.sensors.has(stmt.name)) {
          throw new PythonCompileError(
            stmt.line,
            `"${stmt.name}" já é um comando do gatinho. Escolha outro nome para sua função.`,
          );
        }
        for (const p of stmt.params) {
          this.assertSafeIdentifier(p, stmt.line);
        }
        this.userFunctions.set(stmt.name, { params: stmt.params, line: stmt.line });

        if (stmt.params.length === 0) {
          this.markAllowedBlocks(['definir_rotina']);
        } else if (stmt.params.length === 1) {
          this.markAllowedBlocks(['definir_funcao_1']);
        } else {
          this.markAllowedBlocks(['definir_funcao_2']);
        }
      }
    }
  }

  private emitDef(stmt: Extract<StmtNode, { type: 'DefStmt' }>): string {
    const fnName = `__fn_${stmt.name}`;
    const argList = stmt.params.map((_, idx) => `__arg${idx} = 0`).join(', ');
    const saveLines: string[] = [];
    const restoreLines: string[] = [];

    stmt.params.forEach((param, idx) => {
      saveLines.push(
        `  const __hasPrev_${idx} = Object.prototype.hasOwnProperty.call(__vars, ${JSON.stringify(param)});`,
        `  const __prevVal_${idx} = __vars[${JSON.stringify(param)}];`,
        `  __vars[${JSON.stringify(param)}] = Number(__arg${idx}) || 0;`,
      );
      restoreLines.unshift(
        `    if (__hasPrev_${idx}) { __vars[${JSON.stringify(param)}] = __prevVal_${idx}; } else { delete __vars[${JSON.stringify(param)}]; }`,
      );
    });

    const bodyCode = stmt.body
      .map((child) => this.emitStmt(child, true, false, '    '))
      .join('\n');

    return [
      `async function ${fnName}(${argList}) {`,
      ...saveLines,
      '  try {',
      bodyCode,
      '  } finally {',
      ...restoreLines,
      '  }',
      '}',
    ].join('\n');
  }

  private emitStmt(stmt: StmtNode, insideFn: boolean, insideLoop: boolean, indent: string): string {
    switch (stmt.type) {
      case 'DefStmt':
        throw new PythonCompileError(
          stmt.line,
          'Defina suas funções ("def ...") no início do código, fora de laços ou condicionais.',
        );

      case 'PassStmt':
        return `${indent}/* pass */`;

      case 'BreakStmt':
        if (!insideLoop) {
          throw new PythonCompileError(stmt.line, '"break" só pode ser usado dentro de "for" ou "while".');
        }
        return `${indent}break;`;

      case 'ContinueStmt':
        if (!insideLoop) {
          throw new PythonCompileError(stmt.line, '"continue" só pode ser usado dentro de "for" ou "while".');
        }
        return `${indent}continue;`;

      case 'ReturnStmt': {
        if (!insideFn) {
          throw new PythonCompileError(stmt.line, '"return" só pode ser usado dentro de uma função "def".');
        }
        this.markAllowedBlocks(['retornar_valor']);
        if (!stmt.value) {
          return `${indent}return 0;`;
        }
        const valCode = this.emitExpr(stmt.value, true);
        return `${indent}return (Number(${valCode}) || 0);`;
      }

      case 'AssignStmt': {
        this.assertSafeIdentifier(stmt.name, stmt.line);
        const valCode = this.emitExpr(stmt.value, true);
        const key = JSON.stringify(stmt.name);
        if (stmt.op === '=') {
          this.markAllowedBlocks(['definir_variavel']);
          return `${indent}__vars[${key}] = (${valCode});`;
        }
        this.markAllowedBlocks(['mudar_variavel']);
        const jsOp = stmt.op === '+=' ? '+' : stmt.op === '-=' ? '-' : '*';
        return `${indent}__vars[${key}] = (Number(__vars[${key}]) || 0) ${jsOp} (Number(${valCode}) || 0);`;
      }

      case 'ExprStmt': {
        const exprCode = this.emitExpr(stmt.expr, false);
        return `${indent}${exprCode};`;
      }

      case 'IfStmt': {
        if (stmt.elseBody.length > 0 || stmt.branches.length > 1) {
          this.markAllowedBlocks(['se_senao', 'se_faca']);
        } else {
          this.markAllowedBlocks(['se_faca']);
        }
        const chunks: string[] = [];
        stmt.branches.forEach((branch, idx) => {
          const keyword = idx === 0 ? 'if' : 'else if';
          const testCode = this.emitExpr(branch.test, true);
          const bodyCode = branch.body
            .map((child) => this.emitStmt(child, insideFn, insideLoop, `${indent}  `))
            .join('\n');
          chunks.push(`${indent}${keyword} (${testCode}) {\n${bodyCode}\n${indent}}`);
        });
        if (stmt.elseBody.length > 0) {
          const elseCode = stmt.elseBody
            .map((child) => this.emitStmt(child, insideFn, insideLoop, `${indent}  `))
            .join('\n');
          chunks.push(`${indent}else {\n${elseCode}\n${indent}}`);
        }
        return chunks.join('\n');
      }

      case 'WhileStmt': {
        this.markAllowedBlocks(['enquanto_nao_meta']);
        const loopId = ++this.loopCounter;
        const tickVar = `__wt_${loopId}`;
        const testCode = this.emitExpr(stmt.test, true);
        const bid = JSON.stringify(buildLineBlockId(stmt.line));
        const bodyCode = stmt.body
          .map((child) => this.emitStmt(child, insideFn, true, `${indent}  `))
          .join('\n');
        return [
          `${indent}let ${tickVar} = 0;`,
          `${indent}while (${testCode}) {`,
          `${indent}  ${tickVar} += 1;`,
          `${indent}  await api.loopTick(${bid}, ${tickVar});`,
          bodyCode,
          `${indent}}`,
        ].join('\n');
      }

      case 'ForRangeStmt': {
        this.assertSafeIdentifier(stmt.target, stmt.line);
        this.markAllowedBlocks(['repita', 'repita_expr']);
        const loopId = ++this.loopCounter;
        const idxVar = `__fi_${loopId}`;
        const startVar = `__fs_${loopId}`;
        const stopVar = `__fe_${loopId}`;
        const stepVar = `__fp_${loopId}`;
        const totalVar = `__ft_${loopId}`;
        const iterVar = `__fc_${loopId}`;
        const bid = JSON.stringify(buildLineBlockId(stmt.line));
        const targetKey = JSON.stringify(stmt.target);

        let startExpr = '0';
        let stopExpr = '0';
        let stepExpr = '1';
        if (stmt.args.length === 1) {
          stopExpr = this.emitExpr(stmt.args[0]!, true);
        } else if (stmt.args.length === 2) {
          startExpr = this.emitExpr(stmt.args[0]!, true);
          stopExpr = this.emitExpr(stmt.args[1]!, true);
        } else {
          startExpr = this.emitExpr(stmt.args[0]!, true);
          stopExpr = this.emitExpr(stmt.args[1]!, true);
          stepExpr = this.emitExpr(stmt.args[2]!, true);
        }

        const bodyCode = stmt.body
          .map((child) => this.emitStmt(child, insideFn, true, `${indent}  `))
          .join('\n');

        return [
          `${indent}const ${startVar} = Math.trunc(Number(${startExpr}) || 0);`,
          `${indent}const ${stopVar} = Math.trunc(Number(${stopExpr}) || 0);`,
          `${indent}const ${stepVar} = Math.trunc(Number(${stepExpr}) || 1) || 1;`,
          `${indent}const ${totalVar} = ${stepVar} > 0 ? Math.max(0, Math.ceil((${stopVar} - ${startVar}) / ${stepVar})) : Math.max(0, Math.ceil((${startVar} - ${stopVar}) / (-${stepVar})));`,
          `${indent}let ${iterVar} = 0;`,
          `${indent}for (let ${idxVar} = ${startVar}; ${stepVar} > 0 ? ${idxVar} < ${stopVar} : ${idxVar} > ${stopVar}; ${idxVar} += ${stepVar}) {`,
          `${indent}  __vars[${targetKey}] = ${idxVar};`,
          `${indent}  ${iterVar} += 1;`,
          `${indent}  await api.loopTick(${bid}, ${iterVar}, ${totalVar});`,
          bodyCode,
          `${indent}}`,
        ].join('\n');
      }
    }
  }

  private emitExpr(expr: ExprNode, usedAsValue: boolean): string {
    switch (expr.type) {
      case 'NumberLit':
        return String(expr.value);

      case 'BoolLit':
        return expr.value ? 'true' : 'false';

      case 'IdentExpr': {
        this.assertSafeIdentifier(expr.name, expr.line);
        this.markAllowedBlocks(['ler_variavel']);
        return `(__vars[${JSON.stringify(expr.name)}] ?? 0)`;
      }

      case 'UnaryExpr': {
        const argCode = this.emitExpr(expr.arg, true);
        if (expr.op === 'not') {
          this.markAllowedBlocks(['nao_logico']);
          return `(!(${argCode}))`;
        }
        return `(${expr.op}(Number(${argCode}) || 0))`;
      }

      case 'BinaryExpr': {
        const left = this.emitExpr(expr.left, true);
        const right = this.emitExpr(expr.right, true);
        if (expr.op === 'and') return `((${left}) && (${right}))`;
        if (expr.op === 'or') return `((${left}) || (${right}))`;
        if (expr.op === '==') return `((${left}) === (${right}))`;
        if (expr.op === '!=') return `((${left}) !== (${right}))`;
        if (expr.op === '//') {
          return `((Number(${right}) || 0) === 0 ? 0 : Math.floor((Number(${left}) || 0) / (Number(${right}) || 1)))`;
        }
        if (expr.op === '/') {
          return `((Number(${right}) || 0) === 0 ? 0 : ((Number(${left}) || 0) / (Number(${right}) || 1)))`;
        }
        if (expr.op === '+' || expr.op === '-' || expr.op === '*') {
          this.markAllowedBlocks(['soma_num']);
        }
        return `((${left}) ${expr.op} (${right}))`;
      }

      case 'CallExpr':
        return this.emitCall(expr, usedAsValue);
    }
  }

  private emitCall(expr: Extract<ExprNode, { type: 'CallExpr' }>, usedAsValue: boolean): string {
    const { callee, args, line } = expr;
    const bid = JSON.stringify(buildLineBlockId(line));

    // 1. Ações permitidas na missão
    const actionDoc = this.api.actions.get(callee);
    if (actionDoc && actionDoc.actionType) {
      this.markAllowedBlocks(ACTION_TO_BLOCK_CANDIDATES[actionDoc.actionType]);
      if (actionDoc.acceptsArg && actionDoc.paramKind) {
        if (args.length > 1) {
          throw new PythonCompileError(
            line,
            `"${callee}(...)" aceita no máximo 1 número (ex.: ${actionDoc.signature}).`,
          );
        }
        if (args.length === 1) {
          const argCode = this.emitExpr(args[0]!, true);
          return `await api.exec(${JSON.stringify(actionDoc.actionType)}, ${bid}, { ${actionDoc.paramKind}: Number(${argCode}) || 0 })`;
        }
        return `await api.exec(${JSON.stringify(actionDoc.actionType)}, ${bid})`;
      }

      if (args.length > 0) {
        throw new PythonCompileError(
          line,
          `"${callee}()" não recebe argumentos nesta missão — escreva apenas "${callee}()".`,
        );
      }
      return `await api.exec(${JSON.stringify(actionDoc.actionType)}, ${bid})`;
    }

    // 2. Sensores permitidos na missão
    const sensorDoc = this.api.sensors.get(callee);
    if (sensorDoc && sensorDoc.sensorType) {
      if (args.length > 0) {
        throw new PythonCompileError(
          line,
          `O sensor "${callee}()" não recebe argumentos — escreva apenas "${callee}()".`,
        );
      }
      this.markAllowedBlocks(SENSOR_TO_BLOCK_CANDIDATES[sensorDoc.sensorType]);
      return `(await api.sensor(${JSON.stringify(sensorDoc.sensorType)}, ${bid}))`;
    }

    // 3. Funções definidas pelo próprio aluno com `def`
    const userFn = this.userFunctions.get(callee);
    if (userFn) {
      if (args.length !== userFn.params.length) {
        throw new PythonCompileError(
          line,
          `A função "${callee}" espera ${userFn.params.length} argumento(s), mas recebeu ${args.length}.`,
        );
      }
      if (usedAsValue) {
        this.markAllowedBlocks(['chamar_funcao_ret']);
      } else if (args.length === 0) {
        this.markAllowedBlocks(['chamar_rotina']);
      } else if (args.length === 1) {
        this.markAllowedBlocks(['chamar_funcao_1']);
      } else {
        this.markAllowedBlocks(['chamar_funcao_2']);
      }
      const argCodes = args.map((arg) => this.emitExpr(arg, true)).join(', ');
      return `(await api.callRoutine(${bid}), await __fn_${callee}(${argCodes}))`;
    }

    // 4. Helpers matemáticos seguros
    if (SAFE_MATH_HELPERS.has(callee)) {
      if (callee === 'abs' && args.length !== 1) {
        throw new PythonCompileError(line, '"abs(x)" espera exatamente 1 número.');
      }
      if ((callee === 'min' || callee === 'max') && args.length < 2) {
        throw new PythonCompileError(line, `"${callee}(a, b)" espera pelo menos 2 números.`);
      }
      const argCodes = args.map((arg) => `Number(${this.emitExpr(arg, true)}) || 0`).join(', ');
      return `Math.${callee}(${argCodes})`;
    }

    // 5. Comando válido do jogo mas bloqueado nesta missão
    if (ALL_KNOWN_ACTIONS.has(callee) || ALL_KNOWN_SENSORS.has(callee)) {
      throw new PythonCompileError(
        line,
        `O comando "${callee}()" não está liberado nesta missão. Abra o Guia de Comandos para ver os disponíveis.`,
      );
    }

    throw new PythonCompileError(
      line,
      `Comando ou função "${callee}()" não reconhecido. Confira a ortografia no Guia de Comandos!`,
    );
  }
}

/**
 * Compila código Python digitado no Modo Hardcore para JS assíncrono seguro + projeção por linha
 * para execução sincronizada e Passo a Passo no `ExecutionEngine` (Etapa 12.1).
 */
export function compilePythonForLevel(
  source: string,
  level: LevelDefinition,
): PythonCompileResult {
  if (source.trim().length === 0) {
    throw new PythonCompileError(
      1,
      'Digite pelo menos um comando Python antes de executar (ex.: move_forward()).',
    );
  }

  const ast = parsePythonSource(source);
  const statementCount = countExecutableSourceLines(source);
  if (ast.body.length === 0 || statementCount === 0) {
    throw new PythonCompileError(
      1,
      'Seu código tem apenas comentários! Escreva pelo menos um comando para o gatinho.',
    );
  }

  const compiler = new PythonToJsCompiler(level);
  const { jsCode, usedBlockTypes } = compiler.compile(ast);
  const pythonProjection = buildPythonProjectionFromSource(source);

  return {
    jsCode,
    pythonProjection,
    statementCount,
    usedBlockTypes,
    ast,
  };
}
