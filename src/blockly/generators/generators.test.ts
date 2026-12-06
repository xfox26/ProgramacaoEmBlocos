import * as Blockly from 'blockly';
import { describe, expect, it } from 'vitest';
import { ExecutionEngine } from '../../engine';
import { WorldSimulation } from '../../simulation';
import type { Free360LevelDefinition, IAnimationPlayer } from '../../types';
import { START_BLOCK_TYPE, registerMvpBlocks } from '../blocks';
import {
  generateExecutableJsFromWorkspace,
  generatePythonFromWorkspace,
  parseInstrumentedPython,
  sanitizeAngleDeg,
  sanitizeRepeatCount,
  sanitizeRoutineName,
  sanitizeStepAmount,
} from './index';

describe('pythonMapper e sanitização', () => {
  it('remove marcadores #@@BID:<id>@@ e mapeia blocos repetidos com precisão', () => {
    const raw = [
      'move_forward() #@@BID:b1@@',
      'move_forward() #@@BID:b2@@',
      'for i in range(3): #@@BID:loop1@@',
      '    turn_right() #@@BID:b3@@',
      '    move_forward() #@@BID:b4@@',
    ].join('\n');

    const projection = parseInstrumentedPython(raw);

    expect(projection.lines).toEqual([
      { lineNumber: 1, code: 'move_forward()', blockId: 'b1' },
      { lineNumber: 2, code: 'move_forward()', blockId: 'b2' },
      { lineNumber: 3, code: 'for i in range(3):', blockId: 'loop1' },
      { lineNumber: 4, code: '    turn_right()', blockId: 'b3' },
      { lineNumber: 5, code: '    move_forward()', blockId: 'b4' },
    ]);

    expect(projection.blockToLines.get('b1')).toEqual([1]);
    expect(projection.blockToLines.get('b2')).toEqual([2]);
    expect(projection.blockToLines.get('loop1')).toEqual([3]);
    expect(projection.blockToLines.get('b3')).toEqual([4]);
    expect(projection.blockToLines.get('b4')).toEqual([5]);
  });

  it('retorna projeção vazia quando o código é vazio', () => {
    const projection = parseInstrumentedPython('   \n\n');
    expect(projection.lines).toEqual([]);
    expect(projection.blockToLines.size).toBe(0);
  });

  it('sanitiza valores numéricos inválidos ou fora do limite', () => {
    expect(sanitizeRepeatCount(5, 20)).toBe(5);
    expect(sanitizeRepeatCount('3.9', 20)).toBe(3);
    expect(sanitizeRepeatCount(-4, 20)).toBe(0);
    expect(sanitizeRepeatCount(999, 20)).toBe(20);
    expect(sanitizeRepeatCount('alert(1)', 20)).toBe(1);
  });
  it('sanitiza nomes com acentos PT-BR e palavras reservadas do Python (Etapa 10.5.1)', () => {
    expect(sanitizeRoutineName('pular_poça')).toBe('pular_poca');
    expect(sanitizeRoutineName('Ação Rápida!')).toBe('Acao_Rapida');
    expect(sanitizeRoutineName('for')).toBe('rotina_for');
    expect(sanitizeRoutineName('return')).toBe('rotina_return');
    expect(sanitizeRoutineName('123teste')).toBe('rotina_123teste');
    expect(sanitizeRoutineName('   ')).toBe('minha_rotina');
  });
});

describe('Geradores Python e JS a partir de workspace headless', () => {
  it('gera Python com funções em inglês, JS async e ignora blocos órfãos', () => {
    registerMvpBlocks();
    const workspace = new Blockly.Workspace();

    try {
      const start = workspace.newBlock(START_BLOCK_TYPE);
      const move1 = workspace.newBlock('andar');
      const loop = workspace.newBlock('repita');
      loop.setFieldValue(3, 'TIMES');
      const jump = workspace.newBlock('pular');
      const pick = workspace.newBlock('pegar');
      const drop = workspace.newBlock('soltar');
      const turnLeft = workspace.newBlock('virar_esquerda');

      // Conecta: start -> move1 -> loop { jump -> pick -> drop } -> turnLeft
      start.nextConnection!.connect(move1.previousConnection!);
      move1.nextConnection!.connect(loop.previousConnection!);
      loop.getInput('DO')!.connection!.connect(jump.previousConnection!);
      jump.nextConnection!.connect(pick.previousConnection!);
      pick.nextConnection!.connect(drop.previousConnection!);
      loop.nextConnection!.connect(turnLeft.previousConnection!);

      // Bloco órfão que NÃO deve aparecer no código gerado
      workspace.newBlock('virar_direita');

      const projection = generatePythonFromWorkspace(workspace);
      expect(projection.lines.map((l) => l.code)).toEqual([
        'move_forward()',
        'for i in range(3):',
        '    jump()',
        '    pick_item()',
        '    drop_item()',
        'turn_left()',
      ]);
      expect(projection.blockToLines.get(move1.id)).toEqual([1]);
      expect(projection.blockToLines.get(loop.id)).toEqual([2]);
      expect(projection.blockToLines.get(jump.id)).toEqual([3]);
      expect(projection.blockToLines.get(pick.id)).toEqual([4]);
      expect(projection.blockToLines.get(drop.id)).toEqual([5]);
      expect(projection.blockToLines.get(turnLeft.id)).toEqual([6]);

      const js = generateExecutableJsFromWorkspace(workspace);
      expect(js).toContain(`await api.exec('MOVE_FORWARD', ${JSON.stringify(move1.id)});`);
      expect(js).toContain(`await api.loopTick(${JSON.stringify(loop.id)},`);
      expect(js).toContain(`await api.exec('JUMP', ${JSON.stringify(jump.id)});`);
      expect(js).toContain(`await api.exec('PICK_ITEM', ${JSON.stringify(pick.id)});`);
      expect(js).toContain(`await api.exec('DROP_ITEM', ${JSON.stringify(drop.id)});`);
      expect(js).toContain(`await api.exec('TURN_LEFT', ${JSON.stringify(turnLeft.id)});`);
      expect(js).not.toContain('TURN_RIGHT');
    } finally {
      workspace.dispose();
    }
  });

  it('suporta laços aninhados sem colisão de variáveis no JS e com i/j distintos no Python', () => {
    registerMvpBlocks();
    const workspace = new Blockly.Workspace();

    try {
      const start = workspace.newBlock(START_BLOCK_TYPE);
      const outer = workspace.newBlock('repita');
      outer.setFieldValue(2, 'TIMES');
      const inner = workspace.newBlock('repita');
      inner.setFieldValue(4, 'TIMES');
      const move = workspace.newBlock('andar');

      start.nextConnection!.connect(outer.previousConnection!);
      outer.getInput('DO')!.connection!.connect(inner.previousConnection!);
      inner.getInput('DO')!.connection!.connect(move.previousConnection!);

      const projection = generatePythonFromWorkspace(workspace);
      expect(projection.lines.map((l) => l.code)).toEqual([
        'for i in range(2):',
        '    for j in range(4):',
        '        move_forward()',
      ]);

      const js = generateExecutableJsFromWorkspace(workspace);
      const outerVar = `__i_${outer.id.replace(/[^a-zA-Z0-9_]/g, '_')}`;
      const innerVar = `__i_${inner.id.replace(/[^a-zA-Z0-9_]/g, '_')}`;
      expect(outerVar).not.toBe(innerVar);
      expect(js).toContain(`for (let ${outerVar} = 0; ${outerVar} < 2; ${outerVar}++)`);
      expect(js).toContain(`for (let ${innerVar} = 0; ${innerVar} < 4; ${innerVar}++)`);
    } finally {
      workspace.dispose();
    }
  });

  it('gera Python em inglês e JS executável para os blocos de furtividade e caixas (Bloco C)', () => {
    registerMvpBlocks();
    const workspace = new Blockly.Workspace();

    try {
      const start = workspace.newBlock(START_BLOCK_TYPE);
      const hide = workspace.newBlock('esconder');
      const wait = workspace.newBlock('esperar');
      const meow = workspace.newBlock('miar');
      const push = workspace.newBlock('empurrar');
      const pull = workspace.newBlock('puxar');

      start.nextConnection!.connect(hide.previousConnection!);
      hide.nextConnection!.connect(wait.previousConnection!);
      wait.nextConnection!.connect(meow.previousConnection!);
      meow.nextConnection!.connect(push.previousConnection!);
      push.nextConnection!.connect(pull.previousConnection!);

      const projection = generatePythonFromWorkspace(workspace);
      expect(projection.lines.map((l) => l.code)).toEqual([
        'hide()',
        'wait()',
        'meow()',
        'push()',
        'pull()',
      ]);

      const js = generateExecutableJsFromWorkspace(workspace);
      expect(js).toContain(`await api.exec('HIDE', ${JSON.stringify(hide.id)});`);
      expect(js).toContain(`await api.exec('WAIT', ${JSON.stringify(wait.id)});`);
      expect(js).toContain(`await api.exec('MEOW', ${JSON.stringify(meow.id)});`);
      expect(js).toContain(`await api.exec('PUSH', ${JSON.stringify(push.id)});`);
      expect(js).toContain(`await api.exec('PULL', ${JSON.stringify(pull.id)});`);
    } finally {
      workspace.dispose();
    }
  });

  it('gera def nome(): e nome() no Python com mapa de linhas e async function __fn_nome() no JS (Etapa 8.1)', () => {
    registerMvpBlocks();
    const workspace = new Blockly.Workspace();

    try {
      const defBlock = workspace.newBlock('definir_rotina');
      defBlock.setFieldValue('atravessar_poca', 'NAME');
      const rMove = workspace.newBlock('andar');
      const rJump = workspace.newBlock('pular');
      defBlock.getInput('BODY')!.connection!.connect(rMove.previousConnection!);
      rMove.nextConnection!.connect(rJump.previousConnection!);

      const start = workspace.newBlock(START_BLOCK_TYPE);
      const call1 = workspace.newBlock('chamar_rotina');
      call1.setFieldValue('atravessar_poca', 'NAME');
      const turn = workspace.newBlock('virar_direita');
      const call2 = workspace.newBlock('chamar_rotina');
      call2.setFieldValue('atravessar_poca', 'NAME');

      start.nextConnection!.connect(call1.previousConnection!);
      call1.nextConnection!.connect(turn.previousConnection!);
      turn.nextConnection!.connect(call2.previousConnection!);

      const projection = generatePythonFromWorkspace(workspace);
      expect(projection.lines.map((l) => l.code)).toEqual([
        'def atravessar_poca():',
        '    move_forward()',
        '    jump()',
        '',
        'atravessar_poca()',
        'turn_right()',
        'atravessar_poca()',
      ]);
      expect(projection.blockToLines.get(defBlock.id)).toEqual([1]);
      expect(projection.blockToLines.get(rMove.id)).toEqual([2]);
      expect(projection.blockToLines.get(rJump.id)).toEqual([3]);
      expect(projection.blockToLines.get(call1.id)).toEqual([5]);
      expect(projection.blockToLines.get(turn.id)).toEqual([6]);
      expect(projection.blockToLines.get(call2.id)).toEqual([7]);

      const js = generateExecutableJsFromWorkspace(workspace);
      expect(js).toContain('async function __fn_atravessar_poca() {');
      expect(js).toContain(`await api.callRoutine(${JSON.stringify(call1.id)});`);
      expect(js).toContain(`await api.callRoutine(${JSON.stringify(call2.id)});`);
      expect(js).toContain('await __fn_atravessar_poca();');
    } finally {
      workspace.dispose();
    }
  });

  it('gera while not at_goal(), if/else e sensores no Python e no JS (Etapa 9.1)', () => {
    registerMvpBlocks();
    const workspace = new Blockly.Workspace();

    try {
      const start = workspace.newBlock(START_BLOCK_TYPE);
      const whileBlock = workspace.newBlock('enquanto_nao_meta');
      const ifItem = workspace.newBlock('se_faca');
      const sensorItem = workspace.newBlock('sensor_tem_item');
      const pick = workspace.newBlock('pegar');
      const ifElse = workspace.newBlock('se_senao');
      const sensorDog = workspace.newBlock('sensor_cao_olhando');
      const hide = workspace.newBlock('esconder');
      const move = workspace.newBlock('andar');

      start.nextConnection!.connect(whileBlock.previousConnection!);
      whileBlock.getInput('DO')!.connection!.connect(ifItem.previousConnection!);
      ifItem.getInput('COND')!.connection!.connect(sensorItem.outputConnection!);
      ifItem.getInput('DO')!.connection!.connect(pick.previousConnection!);
      ifItem.nextConnection!.connect(ifElse.previousConnection!);
      ifElse.getInput('COND')!.connection!.connect(sensorDog.outputConnection!);
      ifElse.getInput('DO')!.connection!.connect(hide.previousConnection!);
      ifElse.getInput('ELSE')!.connection!.connect(move.previousConnection!);

      const projection = generatePythonFromWorkspace(workspace);
      expect(projection.lines.map((l) => l.code)).toEqual([
        'while not at_goal():',
        '    if has_item_here():',
        '        pick_item()',
        '    if dog_watching():',
        '        hide()',
        '    else:',
        '        move_forward()',
      ]);
      expect(projection.blockToLines.get(whileBlock.id)).toEqual([1]);
      expect(projection.blockToLines.get(ifItem.id)).toEqual([2]);
      expect(projection.blockToLines.get(ifElse.id)).toEqual([4, 6]);

      const js = generateExecutableJsFromWorkspace(workspace);
      expect(js).toContain(`while (!(await api.sensor('AT_GOAL', ${JSON.stringify(whileBlock.id)})))`);
      expect(js).toContain(`if (await api.sensor('HAS_ITEM_HERE', ${JSON.stringify(sensorItem.id)}))`);
      expect(js).toContain(`if (await api.sensor('DOG_WATCHING', ${JSON.stringify(sensorDog.id)}))`);
    } finally {
      workspace.dispose();
    }
  });

  it('gera Python e JS com variáveis numéricas, soma, funções com parâmetros e retorno (Bloco F)', () => {
    registerMvpBlocks();
    const workspace = new Blockly.Workspace();

    try {
      const defFn2 = workspace.newBlock('definir_funcao_2');
      defFn2.setFieldValue('entregar', 'NAME');
      defFn2.setFieldValue('ida', 'PARAM1');
      defFn2.setFieldValue('volta', 'PARAM2');
      const repIda = workspace.newBlock('repita_expr');
      const readIda = workspace.newBlock('ler_variavel');
      readIda.setFieldValue('ida', 'VAR');
      const move1 = workspace.newBlock('andar');
      repIda.getInput('TIMES')!.connection!.connect(readIda.outputConnection!);
      repIda.getInput('DO')!.connection!.connect(move1.previousConnection!);
      defFn2.getInput('BODY')!.connection!.connect(repIda.previousConnection!);

      const defFnRet = workspace.newBlock('definir_funcao_1');
      defFnRet.setFieldValue('calcular', 'NAME');
      defFnRet.setFieldValue('n', 'PARAM');
      const retBlock = workspace.newBlock('retornar_valor');
      const mulBlock = workspace.newBlock('soma_num');
      mulBlock.setFieldValue('*', 'OP');
      const readN = workspace.newBlock('ler_variavel');
      readN.setFieldValue('n', 'VAR');
      const three = workspace.newBlock('valor_numero');
      three.setFieldValue(3, 'VALUE');
      mulBlock.getInput('A')!.connection!.connect(readN.outputConnection!);
      mulBlock.getInput('B')!.connection!.connect(three.outputConnection!);
      retBlock.getInput('VALUE')!.connection!.connect(mulBlock.outputConnection!);
      defFnRet.getInput('BODY')!.connection!.connect(retBlock.previousConnection!);

      const start = workspace.newBlock(START_BLOCK_TYPE);
      const setVar = workspace.newBlock('definir_variavel');
      setVar.setFieldValue('passos', 'VAR');
      const four = workspace.newBlock('valor_numero');
      four.setFieldValue(4, 'VALUE');
      setVar.getInput('VALUE')!.connection!.connect(four.outputConnection!);

      const addVar = workspace.newBlock('mudar_variavel');
      addVar.setFieldValue('passos', 'VAR');
      const one = workspace.newBlock('valor_numero');
      one.setFieldValue(1, 'VALUE');
      addVar.getInput('DELTA')!.connection!.connect(one.outputConnection!);

      const callFn2 = workspace.newBlock('chamar_funcao_2');
      callFn2.setFieldValue('entregar', 'NAME');
      const arg1 = workspace.newBlock('valor_numero');
      arg1.setFieldValue(2, 'VALUE');
      const arg2 = workspace.newBlock('valor_numero');
      arg2.setFieldValue(3, 'VALUE');
      callFn2.getInput('ARG1')!.connection!.connect(arg1.outputConnection!);
      callFn2.getInput('ARG2')!.connection!.connect(arg2.outputConnection!);

      const repCalc = workspace.newBlock('repita_expr');
      const callRet = workspace.newBlock('chamar_funcao_ret');
      callRet.setFieldValue('calcular', 'NAME');
      const argN = workspace.newBlock('ler_variavel');
      argN.setFieldValue('passos', 'VAR');
      callRet.getInput('ARG')!.connection!.connect(argN.outputConnection!);
      const move2 = workspace.newBlock('andar');
      repCalc.getInput('TIMES')!.connection!.connect(callRet.outputConnection!);
      repCalc.getInput('DO')!.connection!.connect(move2.previousConnection!);

      start.nextConnection!.connect(setVar.previousConnection!);
      setVar.nextConnection!.connect(addVar.previousConnection!);
      addVar.nextConnection!.connect(callFn2.previousConnection!);
      callFn2.nextConnection!.connect(repCalc.previousConnection!);

      const projection = generatePythonFromWorkspace(workspace);
      expect(projection.lines.map((l) => l.code)).toEqual([
        'def entregar(ida, volta):',
        '    for i in range(ida):',
        '        move_forward()',
        '',
        'def calcular(n):',
        '    return n * 3',
        '',
        'passos = 4',
        'passos = passos + 1',
        'entregar(2, 3)',
        'for i in range(calcular(passos)):',
        '    move_forward()',
      ]);

      const js = generateExecutableJsFromWorkspace(workspace);
      expect(js).toContain('const __vars = Object.create(null);');
      expect(js).toContain('async function __fn_entregar(__arg0 = 0, __arg1 = 0)');
      expect(js).toContain('async function __fn_calcular(__arg0 = 0)');
      expect(js).toContain('return (Number((__vars["n"] ?? 0) * 3) || 0);');
      expect(js).toContain('__vars["passos"] = Number(4) || 0;');
      expect(js).toContain('__vars["passos"] = (__vars["passos"] ?? 0) + (Number(1) || 0);');
      expect(js).toContain('await __fn_entregar(2, 3);');
      expect(js).toContain('(await __fn_calcular((__vars["passos"] ?? 0)))');
      expect(js).toContain(`await api.callRoutine(${JSON.stringify(callRet.id)})`);
    } finally {
      workspace.dispose();
    }
  });

  it('usa padrões distintos em definir_funcao_2, desduplica parâmetros iguais e ignora return fora de função (Etapa 10.5.1)', () => {
    registerMvpBlocks();
    const workspace = new Blockly.Workspace();

    try {
      const defDefault = workspace.newBlock('definir_funcao_2');
      expect(defDefault.getFieldValue('NAME')).toBe('entregar');
      expect(defDefault.getFieldValue('PARAM1')).toBe('ida');
      expect(defDefault.getFieldValue('PARAM2')).toBe('volta');

      // Força colisão manual de parâmetros para testar desduplicação
      defDefault.setFieldValue('n', 'PARAM1');
      defDefault.setFieldValue('n', 'PARAM2');

      const start = workspace.newBlock(START_BLOCK_TYPE);
      const strayReturn = workspace.newBlock('retornar_valor');
      const num = workspace.newBlock('valor_numero');
      num.setFieldValue(5, 'VALUE');
      strayReturn.getInput('VALUE')!.connection!.connect(num.outputConnection!);
      start.nextConnection!.connect(strayReturn.previousConnection!);

      const projection = generatePythonFromWorkspace(workspace);
      expect(projection.lines.map((l) => l.code)).toEqual([
        'def entregar(n, n_2):',
        '    pass',
        '',
        '# return fora de funcao (ignorado)',
      ]);

      const js = generateExecutableJsFromWorkspace(workspace);
      expect(js).toContain('__vars["n_2"] = Number(__arg1) || 0;');
      expect(js).toContain('return fora de função ignorado');
      expect(js).not.toContain('return (Number(5)');
    } finally {
      workspace.dispose();
    }
  });

  it('gera negação lógica (not / !) para o bloco nao_logico (Etapa 10.5.3)', () => {
    registerMvpBlocks();
    const workspace = new Blockly.Workspace();

    try {
      const start = workspace.newBlock(START_BLOCK_TYPE);
      const ifBlock = workspace.newBlock('se_faca');
      const notBlock = workspace.newBlock('nao_logico');
      const sensor = workspace.newBlock('sensor_caminho_livre');
      const turn = workspace.newBlock('virar_direita');

      start.nextConnection!.connect(ifBlock.previousConnection!);
      ifBlock.getInput('COND')!.connection!.connect(notBlock.outputConnection!);
      notBlock.getInput('VALUE')!.connection!.connect(sensor.outputConnection!);
      ifBlock.getInput('DO')!.connection!.connect(turn.previousConnection!);

      const projection = generatePythonFromWorkspace(workspace);
      expect(projection.lines.map((l) => l.code)).toEqual([
        'if not path_clear():',
        '    turn_right()',
      ]);

      const js = generateExecutableJsFromWorkspace(workspace);
      expect(js).toContain(`if (!(await api.sensor('PATH_CLEAR',`);
      expect(js).toContain(`await api.exec('TURN_RIGHT',`);
    } finally {
      workspace.dispose();
    }
  });

  it('sanitiza passos e ângulos em graus com limites seguros (Etapa 11.2)', () => {
    expect(sanitizeStepAmount(4, 15)).toBe(4);
    expect(sanitizeStepAmount(0, 15)).toBe(1);
    expect(sanitizeStepAmount(99, 15)).toBe(15);
    expect(sanitizeStepAmount('alert(1)', 15)).toBe(1);

    expect(sanitizeAngleDeg('120')).toBe(120);
    expect(sanitizeAngleDeg(-144)).toBe(-144);
    expect(sanitizeAngleDeg(9999)).toBe(720);
    expect(sanitizeAngleDeg('bad')).toBe(90);
  });

  it('gera Python e JS parametrizados para todos os blocos 360° de movimento, strafe, graus e sensor (Etapa 11.2)', () => {
    registerMvpBlocks();
    const workspace = new Blockly.Workspace();

    try {
      const start = workspace.newBlock(START_BLOCK_TYPE);
      const fwd = workspace.newBlock('andar_passos');
      fwd.setFieldValue(4, 'STEPS');
      const back = workspace.newBlock('recuar_passos');
      back.setFieldValue(2, 'STEPS');
      const leftStrafe = workspace.newBlock('passo_lateral_esq');
      leftStrafe.setFieldValue(3, 'STEPS');
      const rightStrafe = workspace.newBlock('passo_lateral_dir');
      rightStrafe.setFieldValue(2, 'STEPS');
      const turnL = workspace.newBlock('virar_esquerda_graus');
      turnL.setFieldValue('45', 'ANGLE');
      const turnR = workspace.newBlock('virar_direita_graus');
      turnR.setFieldValue('144', 'ANGLE');

      const ifObs = workspace.newBlock('se_faca');
      const obsSensor = workspace.newBlock('sensor_obstaculo_frente');
      const dodge = workspace.newBlock('passo_lateral_dir');
      dodge.setFieldValue(2, 'STEPS');

      start.nextConnection!.connect(fwd.previousConnection!);
      fwd.nextConnection!.connect(back.previousConnection!);
      back.nextConnection!.connect(leftStrafe.previousConnection!);
      leftStrafe.nextConnection!.connect(rightStrafe.previousConnection!);
      rightStrafe.nextConnection!.connect(turnL.previousConnection!);
      turnL.nextConnection!.connect(turnR.previousConnection!);
      turnR.nextConnection!.connect(ifObs.previousConnection!);
      ifObs.getInput('COND')!.connection!.connect(obsSensor.outputConnection!);
      ifObs.getInput('DO')!.connection!.connect(dodge.previousConnection!);

      const projection = generatePythonFromWorkspace(workspace);
      expect(projection.lines.map((l) => l.code)).toEqual([
        'move_forward(4)',
        'move_backward(2)',
        'strafe_left(3)',
        'strafe_right(2)',
        'turn_left(45)',
        'turn_right(144)',
        'if obstacle_ahead():',
        '    strafe_right(2)',
      ]);

      const js = generateExecutableJsFromWorkspace(workspace);
      expect(js).toContain(`await api.exec('MOVE_FORWARD', ${JSON.stringify(fwd.id)}, { amount: 4 });`);
      expect(js).toContain(`await api.exec('MOVE_BACKWARD', ${JSON.stringify(back.id)}, { amount: 2 });`);
      expect(js).toContain(`await api.exec('STRAFE_LEFT', ${JSON.stringify(leftStrafe.id)}, { amount: 3 });`);
      expect(js).toContain(`await api.exec('STRAFE_RIGHT', ${JSON.stringify(rightStrafe.id)}, { amount: 2 });`);
      expect(js).toContain(`await api.exec('TURN_LEFT', ${JSON.stringify(turnL.id)}, { angleDeg: 45 });`);
      expect(js).toContain(`await api.exec('TURN_RIGHT', ${JSON.stringify(turnR.id)}, { angleDeg: 144 });`);
      expect(js).toContain(`if (await api.sensor('OBSTACLE_AHEAD', ${JSON.stringify(obsSensor.id)}))`);
    } finally {
      workspace.dispose();
    }
  });

  it('gera e executa ponta a ponta poligono(lados, angulo) com blocos 360° por expressão no Free360 (Etapa 11.2)', async () => {
    registerMvpBlocks();
    const workspace = new Blockly.Workspace();

    try {
      // def poligono(lados, angulo):
      //     for i in range(lados):
      //         move_forward(3)
      //         turn_right(angulo)
      const defPoly = workspace.newBlock('definir_funcao_2');
      defPoly.setFieldValue('poligono', 'NAME');
      defPoly.setFieldValue('lados', 'PARAM1');
      defPoly.setFieldValue('angulo', 'PARAM2');

      const rep = workspace.newBlock('repita_expr');
      const readLados = workspace.newBlock('ler_variavel');
      readLados.setFieldValue('lados', 'VAR');
      rep.getInput('TIMES')!.connection!.connect(readLados.outputConnection!);

      const moveExpr = workspace.newBlock('andar_passos_expr');
      const numSide = workspace.newBlock('valor_numero');
      numSide.setFieldValue(3, 'VALUE');
      moveExpr.getInput('STEPS')!.connection!.connect(numSide.outputConnection!);

      const turnExpr = workspace.newBlock('virar_direita_expr');
      const readAngulo = workspace.newBlock('ler_variavel');
      readAngulo.setFieldValue('angulo', 'VAR');
      turnExpr.getInput('ANGLE')!.connection!.connect(readAngulo.outputConnection!);

      moveExpr.nextConnection!.connect(turnExpr.previousConnection!);
      rep.getInput('DO')!.connection!.connect(moveExpr.previousConnection!);
      defPoly.getInput('BODY')!.connection!.connect(rep.previousConnection!);

      // poligono(3, 120)
      const start = workspace.newBlock(START_BLOCK_TYPE);
      const callPoly = workspace.newBlock('chamar_funcao_2');
      callPoly.setFieldValue('poligono', 'NAME');
      const argLados = workspace.newBlock('valor_numero');
      argLados.setFieldValue(3, 'VALUE');
      const argAngulo = workspace.newBlock('valor_numero');
      argAngulo.setFieldValue(120, 'VALUE');
      callPoly.getInput('ARG1')!.connection!.connect(argLados.outputConnection!);
      callPoly.getInput('ARG2')!.connection!.connect(argAngulo.outputConnection!);
      start.nextConnection!.connect(callPoly.previousConnection!);

      const projection = generatePythonFromWorkspace(workspace);
      expect(projection.lines.map((l) => l.code)).toEqual([
        'def poligono(lados, angulo):',
        '    for i in range(lados):',
        '        move_forward(3)',
        '        turn_right(angulo)',
        '',
        'poligono(3, 120)',
      ]);

      const jsCode = generateExecutableJsFromWorkspace(workspace);
      const level: Free360LevelDefinition = {
        id: 'g-poly-test',
        order: 111,
        blockGroup: 'G',
        missionCode: 'G.11',
        title: 'Fábrica de Polígonos',
        subtitle: 'Teste ponta a ponta.',
        hint: 'Use poligono(3, 120).',
        movementMode: 'free360',
        theme: 'night',
        cameraMode: 'third_person',
        world: {
          bounds: { width: 16, depth: 16 },
          start: { x: 0, y: 0, z: 0, yawDeg: 0 },
          goal: { x: 0, z: 0, radius: 0.8 },
          obstacles: [],
          collectibles: [
            { id: 'v1', x: 0, z: -3, radius: 0.6, visual: 'star' },
            { id: 'v2', x: 3 * Math.sin((120 * Math.PI) / 180), z: -3 - 3 * Math.cos((120 * Math.PI) / 180), radius: 0.6, visual: 'star' },
          ],
          drawTrail: true,
          autoCollect: true,
        },
        pedagogy: {
          concept: 'funcao_parametrizada_poligono',
          allowedBlocks: [
            'definir_funcao_2',
            'chamar_funcao_2',
            'repita_expr',
            'andar_passos_expr',
            'virar_direita_expr',
            'ler_variavel',
            'valor_numero',
          ],
          idealBlockCount: 9,
          requireAllCollectibles: true,
        },
        camera: { offset: [0, 8, 8], lookAtOffset: [0, 0.5, 0] },
      };

      const sim = new WorldSimulation(level);
      const noopPlayer: IAnimationPlayer = {
        resetToPose: () => {},
        playAction: async () => {},
        playVictory: async () => {},
      };
      let passed = false;
      const engine = new ExecutionEngine({
        simulation: sim,
        player: noopPlayer,
        callbacks: {
          onStatusChange: () => {},
          onHighlight: () => {},
          onOutcome: () => {},
          onComplete: (res) => {
            passed = res.passed;
          },
          onError: () => {},
        },
      });

      await engine.run({
        jsCode,
        pythonProjection: projection,
        blocksUsed: 9,
        mode: 'RUN',
      });

      expect(passed).toBe(true);
      expect(sim.getCollectedIds()).toEqual(['v1', 'v2']);
      expect(sim.getCurrentPose().x).toBeCloseTo(0, 4);
      expect(sim.getCurrentPose().z).toBeCloseTo(0, 4);
      expect(sim.getCurrentPose().yawDeg).toBeCloseTo(0, 4);
    } finally {
      workspace.dispose();
    }
  });
});
