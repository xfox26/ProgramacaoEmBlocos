import { describe, expect, it } from 'vitest';
import {
  ALL_BLOCK_DEFINITIONS,
  START_BLOCK_TYPE,
  actionBlockDefinitions,
  controlBlockDefinitions,
  logicBlockDefinitions,
  motionBlockDefinitions,
  routineBlockDefinitions,
  startBlockDefinition,
  stealthBlockDefinitions,
} from './index';

describe('Definições dos blocos Blockly em PT-BR (Etapa 1.2)', () => {
  it('define o bloco chapéu inicial fixo sem conector anterior', () => {
    expect(startBlockDefinition.type).toBe(START_BLOCK_TYPE);
    expect(startBlockDefinition.message0).toContain('Quando clicar em Executar');
    expect('previousStatement' in startBlockDefinition).toBe(false);
    expect(startBlockDefinition.nextStatement).toBeNull();
  });

  it('inclui todos os blocos do MVP com rótulos em PT-BR e ícones visuais', () => {
    const types = ALL_BLOCK_DEFINITIONS.map((block) => block.type);
    expect(types).toEqual([
      'quando_executar',
      'andar',
      'virar_esquerda',
      'virar_direita',
      'pular',
      'pegar',
      'soltar',
      'esconder',
      'esperar',
      'miar',
      'empurrar',
      'puxar',
      'repita',
      'definir_rotina',
      'chamar_rotina',
      'se_faca',
      'se_senao',
      'enquanto_nao_meta',
      'sensor_caminho_livre',
      'sensor_tem_item',
      'sensor_cao_olhando',
    ]);

    const leftTurn = motionBlockDefinitions.find((b) => b.type === 'virar_esquerda');
    const rightTurn = motionBlockDefinitions.find((b) => b.type === 'virar_direita');
    expect(leftTurn?.message0).toContain('↺');
    expect(rightTurn?.message0).toContain('↻');

    const jump = actionBlockDefinitions.find((b) => b.type === 'pular');
    const pick = actionBlockDefinitions.find((b) => b.type === 'pegar');
    const drop = actionBlockDefinitions.find((b) => b.type === 'soltar');
    expect(jump?.message0).toContain('pular');
    expect(pick?.message0).toContain('pegar');
    expect(drop?.message0).toContain('soltar');

    const hide = stealthBlockDefinitions.find((b) => b.type === 'esconder');
    const wait = stealthBlockDefinitions.find((b) => b.type === 'esperar');
    const meow = stealthBlockDefinitions.find((b) => b.type === 'miar');
    const push = stealthBlockDefinitions.find((b) => b.type === 'empurrar');
    const pull = stealthBlockDefinitions.find((b) => b.type === 'puxar');
    expect(hide?.message0).toContain('esconder');
    expect(wait?.message0).toContain('esperar');
    expect(meow?.message0).toContain('miar');
    expect(push?.message0).toContain('empurrar');
    expect(pull?.message0).toContain('puxar');

    const defRoutine = routineBlockDefinitions.find((b) => b.type === 'definir_rotina');
    const callRoutine = routineBlockDefinitions.find((b) => b.type === 'chamar_rotina');
    expect(defRoutine?.message0).toContain('definir rotina');
    expect('previousStatement' in (defRoutine ?? {})).toBe(false);
    expect('nextStatement' in (defRoutine ?? {})).toBe(false);
    expect(callRoutine?.message0).toContain('chamar');
    expect(callRoutine?.previousStatement).toBeNull();

    const ifElse = logicBlockDefinitions.find((b) => b.type === 'se_senao');
    const whileGoal = logicBlockDefinitions.find((b) => b.type === 'enquanto_nao_meta');
    const sensorPath = logicBlockDefinitions.find((b) => b.type === 'sensor_caminho_livre');
    expect(ifElse?.message2).toContain('senão');
    expect(whileGoal?.message0).toContain('caminha');
    expect(sensorPath?.output).toBe('Boolean');
  });

  it('configura o bloco repita com limite numérico seguro para crianças (1..20)', () => {
    const repeatBlock = controlBlockDefinitions[0];
    const numberField = repeatBlock.args0[0];
    expect(repeatBlock.type).toBe('repita');
    expect(numberField.type).toBe('field_number');
    expect(numberField.value).toBe(3);
    expect(numberField.min).toBe(1);
    expect(numberField.max).toBe(20);
  });
});
