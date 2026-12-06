import { describe, expect, it } from 'vitest';
import { buildToolboxConfig } from './toolboxBuilder';

describe('buildToolboxConfig', () => {
  it('gera flyoutToolbox apenas com os blocos permitidos na fase', () => {
    const toolbox = buildToolboxConfig(['andar', 'virar_esquerda', 'virar_direita']);

    expect(toolbox.kind).toBe('flyoutToolbox');
    expect(toolbox.contents).toEqual([
      { kind: 'block', type: 'andar' },
      { kind: 'block', type: 'virar_esquerda' },
      { kind: 'block', type: 'virar_direita' },
    ]);
  });

  it('remove duplicatas preservando a ordem original', () => {
    const toolbox = buildToolboxConfig(['andar', 'pular', 'andar', 'pegar']);

    expect(toolbox.contents).toEqual([
      { kind: 'block', type: 'andar' },
      { kind: 'block', type: 'pular' },
      { kind: 'block', type: 'pegar' },
    ]);
  });

  it('usa categoryToolbox recolhível com shadow blocks numéricos em fases avançadas (ADR-015)', () => {
    const toolbox = buildToolboxConfig([
      'andar',
      'virar_esquerda',
      'virar_direita',
      'pegar',
      'soltar',
      'definir_funcao_2',
      'chamar_funcao_2',
      'ler_variavel',
      'valor_numero',
      'repita_expr',
    ]);

    expect(toolbox.kind).toBe('categoryToolbox');
    const categories = toolbox.contents as Array<{
      kind: string;
      name: string;
      contents: Array<{ type: string; inputs?: Record<string, unknown> }>;
    }>;
    const names = categories.map((c) => c.name);
    expect(names).toEqual([
      '🐾 Movimento',
      '✨ Ações',
      '🔁 Controle',
      '📦 Variáveis',
      '📘 Funções',
    ]);

    const fnCat = categories.find((c) => c.name === '📘 Funções')!;
    const call2 = fnCat.contents.find((b) => b.type === 'chamar_funcao_2');
    expect(call2?.inputs).toEqual({
      ARG1: { shadow: { type: 'valor_numero', fields: { VALUE: 2 } } },
      ARG2: { shadow: { type: 'valor_numero', fields: { VALUE: 2 } } },
    });
  });

  it('mantém flyout direto em fases 360° iniciais e anexa shadow blocks em blocos 360° por expressão (Etapa 11.2)', () => {
    const simple360 = buildToolboxConfig([
      'andar_passos',
      'virar_esquerda_graus',
      'virar_direita_graus',
      'pular',
    ]);
    expect(simple360.kind).toBe('flyoutToolbox');

    const advanced360 = buildToolboxConfig([
      'andar_passos_expr',
      'virar_esquerda_expr',
      'virar_direita_expr',
      'sensor_obstaculo_frente',
      'valor_numero',
      'ler_variavel',
      'definir_funcao_2',
      'chamar_funcao_2',
    ]);
    expect(advanced360.kind).toBe('categoryToolbox');

    const categories = advanced360.contents as Array<{
      name: string;
      contents: Array<{ type: string; inputs?: Record<string, unknown> }>;
    }>;

    const motionCat = categories.find((c) => c.name === '🐾 Movimento')!;
    const moveExpr = motionCat.contents.find((b) => b.type === 'andar_passos_expr');
    const turnRightExpr = motionCat.contents.find((b) => b.type === 'virar_direita_expr');
    expect(moveExpr?.inputs).toEqual({
      STEPS: { shadow: { type: 'valor_numero', fields: { VALUE: 3 } } },
    });
    expect(turnRightExpr?.inputs).toEqual({
      ANGLE: { shadow: { type: 'valor_numero', fields: { VALUE: 90 } } },
    });

    const sensorCat = categories.find((c) => c.name === '👀 Sensores')!;
    expect(sensorCat.contents.map((b) => b.type)).toEqual(['sensor_obstaculo_frente']);
  });
});
