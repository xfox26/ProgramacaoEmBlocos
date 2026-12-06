import { describe, expect, it } from 'vitest';
import { ExecutionEngine } from '../engine';
import { getLevelById } from '../levels';
import { WorldSimulation } from '../simulation';
import type { IAnimationPlayer, LevelDefinition, LevelResult, Pose3D } from '../types';
import {
  PythonCompileError,
  compilePythonForLevel,
  getAllowedPythonApiForLevel,
} from './index';

const NOOP_PLAYER: IAnimationPlayer = {
  playAction: () => Promise.resolve(),
  playVictory: () => Promise.resolve(),
  resetToPose: (_pose: Pose3D) => undefined,
};

async function runPythonOnLevel(
  level: LevelDefinition,
  source: string,
): Promise<{ result: LevelResult; highlightedLines: number[] }> {
  const compiled = compilePythonForLevel(source, level);
  const sim = new WorldSimulation(level);
  const highlightedLines: number[] = [];
  const results: LevelResult[] = [];

  const engine = new ExecutionEngine({
    simulation: sim,
    player: NOOP_PLAYER,
    callbacks: {
      onHighlight: (ev) => {
        if (ev.pythonLines.length > 0) {
          highlightedLines.push(...ev.pythonLines);
        }
      },
      onComplete: (res) => results.push(res),
    },
  });

  await engine.run({
    jsCode: compiled.jsCode,
    pythonProjection: compiled.pythonProjection,
    blocksUsed: compiled.statementCount,
    usedBlockTypes: compiled.usedBlockTypes,
    mode: 'RUN',
  });

  if (!results[0]) {
    throw new Error(`Nenhum resultado retornado para ${level.id}`);
  }
  return { result: results[0], highlightedLines };
}

describe('pythonRuntime — Interpretador/Transpilador AST Python (Etapa 12.1)', () => {
  it('emite erros didáticos em PT-BR com número exato de linha para sintaxe e indentação', () => {
    const levelA1 = getLevelById('level-01')!;
    const levelG6 = getLevelById('level-g6')!;

    // Falta ":"
    expect(() =>
      compilePythonForLevel('for i in range(3)\n    move_forward(6)', levelG6),
    ).toThrowError(/Linha 1:.*:/);

    // Falta bloco indentado
    expect(() =>
      compilePythonForLevel('for i in range(3):\nmove_forward(6)', levelG6),
    ).toThrowError(/Linha 2:.*indentado/i);

    // Indentação desalinhada
    expect(() =>
      compilePythonForLevel(
        'for i in range(3):\n    move_forward(6)\n  turn_right(120)',
        levelG6,
      ),
    ).toThrowError(/Linha 3:.*Indentação desalinhada/);

    // Chaves estilo JS/C
    expect(() => compilePythonForLevel('if True {\n    move_forward()\n}', levelA1)).toThrowError(
      /Linha 1:.*não usamos "\{"/,
    );

    // Ponto e vírgula
    expect(() => compilePythonForLevel('move_forward();', levelA1)).toThrowError(/Linha 1:.*;/);

    // return fora de função
    expect(() => compilePythonForLevel('return 5', levelG6)).toThrowError(/Linha 1:.*"return"/);

    // break fora de laço
    expect(() => compilePythonForLevel('break', levelG6)).toThrowError(/Linha 1:.*"break"/);

    // Comando inexistente
    expect(() => compilePythonForLevel('move_foward()', levelA1)).toThrowError(
      /Linha 1:.*move_foward\(\).*não reconhecido/,
    );

    // Comando válido mas bloqueado na fase atual (jump não existe em A.1)
    expect(() => compilePythonForLevel('jump()', levelA1)).toThrowError(
      /Linha 1:.*"jump\(\)" não está liberado/,
    );

    // Segurança: bloqueia nomes reservados JS
    expect(() => compilePythonForLevel('window = 1\nmove_forward()', levelA1)).toThrowError(
      PythonCompileError,
    );

    // Argumento em fase Grid (move_forward() sem argumento)
    expect(() => compilePythonForLevel('move_forward(3)', levelA1)).toThrowError(
      /não recebe argumentos/,
    );
  });

  it('deriva a lista correta de comandos e sensores por fase via getAllowedPythonApiForLevel', () => {
    const levelA1 = getLevelById('level-01')!;
    const apiA1 = getAllowedPythonApiForLevel(levelA1);
    expect(Array.from(apiA1.actions.keys())).toEqual(['move_forward']);
    expect(apiA1.actions.get('move_forward')?.acceptsArg).toBe(false);

    const levelG8 = getLevelById('level-g8')!;
    const apiG8 = getAllowedPythonApiForLevel(levelG8);
    expect(apiG8.actions.has('move_forward')).toBe(true);
    expect(apiG8.actions.get('move_forward')?.acceptsArg).toBe(true);
    expect(apiG8.actions.has('pick_item')).toBe(true);
    expect(apiG8.sensors.has('obstacle_ahead')).toBe(true);
    expect(apiG8.sensors.has('has_item_here')).toBe(true);
    expect(apiG8.sensors.has('at_goal')).toBe(true);
  });

  it('resolve A.1 em Python puro com destaque exato de linhas no modo STEP', async () => {
    const levelA1 = getLevelById('level-01')!;
    const source = [
      '# Minha primeira solução Hardcore',
      'move_forward()',
      'move_forward()',
      'move_forward()',
    ].join('\n');

    const compiled = compilePythonForLevel(source, levelA1);
    expect(compiled.statementCount).toBe(3);

    const sim = new WorldSimulation(levelA1);
    const pausedLines: number[] = [];
    let finalResult: LevelResult | null = null;

    const engine = new ExecutionEngine({
      simulation: sim,
      player: NOOP_PLAYER,
      callbacks: {
        onStatusChange: (status) => {
          if (status === 'STEP_PAUSED') {
            queueMicrotask(() => engine.stepNext());
          }
        },
        onHighlight: (ev) => {
          if (ev.pythonLines.length > 0 && engine.getStatus() === 'STEP_PAUSED') {
            pausedLines.push(ev.pythonLines[0]!);
          }
        },
        onComplete: (res) => {
          finalResult = res;
        },
      },
    });

    await engine.run({
      jsCode: compiled.jsCode,
      pythonProjection: compiled.pythonProjection,
      blocksUsed: compiled.statementCount,
      usedBlockTypes: compiled.usedBlockTypes,
      mode: 'STEP',
    });

    expect(finalResult).not.toBeNull();
    expect(finalResult!.passed).toBe(true);
    expect(finalResult!.stars).toBe(3);
    expect(pausedLines).toEqual([2, 3, 4]);
  });

  it('resolve E.6 (operador not + sensores) e F.5 (def + return + expressão) com 3★', async () => {
    const levelE6 = getLevelById('level-e6')!;
    const resE6 = await runPythonOnLevel(
      levelE6,
      [
        'while not at_goal():',
        '    if not path_clear():',
        '        turn_right()',
        '    if dog_watching():',
        '        hide()',
        '    else:',
        '        move_forward()',
      ].join('\n'),
    );
    expect(resE6.result.passed).toBe(true);
    expect(resE6.result.stars).toBe(3);

    const levelF5 = getLevelById('level-f5')!;
    const resF5 = await runPythonOnLevel(
      levelF5,
      [
        'def calcular(n):',
        '    return n * 2',
        '',
        'for i in range(calcular(1)):',
        '    move_forward()',
        'turn_right()',
        'for i in range(calcular(2)):',
        '    move_forward()',
        'turn_right()',
        'for i in range(calcular(3)):',
        '    move_forward()',
      ].join('\n'),
    );
    expect(resF5.result.passed).toBe(true);
    expect(resF5.result.stars).toBe(3);
  });

  it('resolve missões 360° (G.6, G.8 e G.11 com def poligono(lados, angulo)) com 3★ em Python puro', async () => {
    const levelG6 = getLevelById('level-g6')!;
    const resG6 = await runPythonOnLevel(
      levelG6,
      ['for i in range(3):', '    move_forward(6)', '    turn_right(120)'].join('\n'),
    );
    expect(resG6.result.passed).toBe(true);
    expect(resG6.result.stars).toBe(3);

    const levelG8 = getLevelById('level-g8')!;
    const resG8 = await runPythonOnLevel(
      levelG8,
      [
        'while not at_goal():',
        '    if has_item_here():',
        '        pick_item()',
        '    if obstacle_ahead():',
        '        turn_right(45)',
        '    else:',
        '        move_forward(1)',
      ].join('\n'),
    );
    expect(resG8.result.passed).toBe(true);
    expect(resG8.result.stars).toBe(3);

    const levelG11 = getLevelById('level-g11')!;
    const resG11 = await runPythonOnLevel(
      levelG11,
      [
        'def poligono(lados, angulo):',
        '    for i in range(lados):',
        '        move_forward(4)',
        '        turn_right(angulo)',
        '',
        'poligono(4, 90)',
        'strafe_right(7)',
        'poligono(3, 120)',
      ].join('\n'),
    );
    expect(resG11.result.passed).toBe(true);
    expect(resG11.result.stars).toBe(3);
  });

  it('suporta elif, +=, range(start, stop, step), break/continue e protege contra loop infinito', async () => {
    const sandbox = getLevelById('level-g-sandbox')!;
    const res = await runPythonOnLevel(
      sandbox,
      [
        'passo = 1',
        'for i in range(1, 7, 2):',
        '    if i == 3:',
        '        passo += 1',
        '    elif i == 5:',
        '        break',
        '    else:',
        '        passo = abs(-2)',
        '    move_forward(min(passo, 3))',
        '    turn_right(90)',
      ].join('\n'),
    );
    expect(res.result.passed).toBe(true);

    // Loop infinito é interrompido pelo guarda MAX_STEPS do ExecutionEngine
    const inf = await runPythonOnLevel(sandbox, 'while True:\n    meow()');
    expect(inf.result.passed).toBe(false);
    expect(inf.result.failureReason).toMatch(/loop|muitos passos|infinito/i);
  });
});
