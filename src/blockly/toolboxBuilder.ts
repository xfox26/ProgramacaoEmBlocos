import type * as Blockly from 'blockly';
import type { BlockTypeId } from '../types';

const WIDE_OR_ADVANCED_BLOCKS = new Set<BlockTypeId>([
  'definir_rotina',
  'chamar_rotina',
  'definir_funcao_1',
  'definir_funcao_2',
  'chamar_funcao_1',
  'chamar_funcao_2',
  'chamar_funcao_ret',
  'retornar_valor',
  'definir_variavel',
  'mudar_variavel',
  'ler_variavel',
  'soma_num',
  'repita_expr',
  'se_faca',
  'se_senao',
  'enquanto_nao_meta',
  'andar_passos_expr',
  'virar_esquerda_expr',
  'virar_direita_expr',
]);

interface ToolboxCategorySpec {
  name: string;
  colour: string;
  blocks: readonly BlockTypeId[];
}

const TOOLBOX_CATEGORIES: readonly ToolboxCategorySpec[] = [
  {
    name: '🐾 Movimento',
    colour: '#4C97FF',
    blocks: [
      'andar',
      'virar_esquerda',
      'virar_direita',
      'andar_passos',
      'recuar_passos',
      'passo_lateral_esq',
      'passo_lateral_dir',
      'virar_esquerda_graus',
      'virar_direita_graus',
      'andar_passos_expr',
      'virar_esquerda_expr',
      'virar_direita_expr',
    ],
  },
  {
    name: '✨ Ações',
    colour: '#0FBD8C',
    blocks: ['pular', 'pegar', 'soltar'],
  },
  {
    name: '🕵️ Furtivo',
    colour: '#7C65E3',
    blocks: ['esconder', 'esperar', 'miar', 'empurrar', 'puxar'],
  },
  {
    name: '🔁 Controle',
    colour: '#FFAB19',
    blocks: ['repita', 'repita_expr', 'enquanto_nao_meta', 'se_faca', 'se_senao'],
  },
  {
    name: '👀 Sensores',
    colour: '#5CB1D6',
    blocks: [
      'sensor_caminho_livre',
      'sensor_obstaculo_frente',
      'sensor_tem_item',
      'sensor_cao_olhando',
      'nao_logico',
    ],
  },
  {
    name: '📦 Variáveis',
    colour: '#FF8C1A',
    blocks: ['definir_variavel', 'mudar_variavel', 'ler_variavel', 'valor_numero', 'soma_num'],
  },
  {
    name: '📘 Funções',
    colour: '#9966FF',
    blocks: [
      'definir_rotina',
      'chamar_rotina',
      'definir_funcao_1',
      'definir_funcao_2',
      'chamar_funcao_1',
      'chamar_funcao_2',
      'chamar_funcao_ret',
      'retornar_valor',
    ],
  },
];

function createNumberShadow(value: number) {
  return {
    shadow: {
      type: 'valor_numero',
      fields: { VALUE: value },
    },
  };
}

function buildBlockItem(
  type: BlockTypeId,
  hasNumberBlock: boolean,
): Blockly.utils.toolbox.BlockInfo {
  if (!hasNumberBlock) {
    return { kind: 'block', type };
  }

  switch (type) {
    case 'definir_variavel':
      return { kind: 'block', type, inputs: { VALUE: createNumberShadow(1) } };
    case 'mudar_variavel':
      return { kind: 'block', type, inputs: { DELTA: createNumberShadow(1) } };
    case 'soma_num':
      return {
        kind: 'block',
        type,
        inputs: { A: createNumberShadow(1), B: createNumberShadow(1) },
      };
    case 'repita_expr':
      return { kind: 'block', type, inputs: { TIMES: createNumberShadow(3) } };
    case 'andar_passos_expr':
      return { kind: 'block', type, inputs: { STEPS: createNumberShadow(3) } };
    case 'virar_esquerda_expr':
      return { kind: 'block', type, inputs: { ANGLE: createNumberShadow(90) } };
    case 'virar_direita_expr':
      return { kind: 'block', type, inputs: { ANGLE: createNumberShadow(90) } };
    case 'chamar_funcao_1':
      return { kind: 'block', type, inputs: { ARG: createNumberShadow(2) } };
    case 'chamar_funcao_2':
      return {
        kind: 'block',
        type,
        inputs: { ARG1: createNumberShadow(2), ARG2: createNumberShadow(2) },
      };
    case 'chamar_funcao_ret':
      return { kind: 'block', type, inputs: { ARG: createNumberShadow(2) } };
    case 'retornar_valor':
      return { kind: 'block', type, inputs: { VALUE: createNumberShadow(1) } };
    default:
      return { kind: 'block', type };
  }
}

/**
 * Monta a toolbox dinâmica do Blockly exibindo apenas os blocos liberados na fase atual.
 * ADR-015: fases simples (<= 6 blocos curtos) usam `flyoutToolbox` direto;
 * fases com muitos blocos ou blocos largos/parametrizados usam `categoryToolbox` recolhível
 * com shadow blocks numéricos para manter o workspace livre no desktop e no mobile.
 */
export function buildToolboxConfig(
  allowedBlocks: readonly BlockTypeId[],
): Blockly.utils.toolbox.ToolboxInfo {
  const uniqueBlocks: BlockTypeId[] = [];
  const seen = new Set<BlockTypeId>();

  for (const blockType of allowedBlocks) {
    if (!seen.has(blockType)) {
      seen.add(blockType);
      uniqueBlocks.push(blockType);
    }
  }

  const hasNumberBlock = seen.has('valor_numero');
  const shouldUseCategories =
    uniqueBlocks.length > 6 || uniqueBlocks.some((b) => WIDE_OR_ADVANCED_BLOCKS.has(b));

  if (!shouldUseCategories) {
    return {
      kind: 'flyoutToolbox',
      contents: uniqueBlocks.map((type) => buildBlockItem(type, hasNumberBlock)),
    };
  }

  const categories: Array<{
    kind: 'category';
    name: string;
    colour: string;
    contents: Blockly.utils.toolbox.BlockInfo[];
  }> = [];
  const placed = new Set<BlockTypeId>();

  for (const spec of TOOLBOX_CATEGORIES) {
    const items = spec.blocks
      .filter((b) => seen.has(b))
      .map((b) => {
        placed.add(b);
        return buildBlockItem(b, hasNumberBlock);
      });

    if (items.length > 0) {
      categories.push({
        kind: 'category',
        name: spec.name,
        colour: spec.colour,
        contents: items,
      });
    }
  }

  const remaining = uniqueBlocks.filter((b) => !placed.has(b));
  if (remaining.length > 0) {
    categories.push({
      kind: 'category',
      name: '🧩 Outros',
      colour: '#7C65E3',
      contents: remaining.map((b) => buildBlockItem(b, hasNumberBlock)),
    });
  }

  return {
    kind: 'categoryToolbox',
    contents: categories,
  } as Blockly.utils.toolbox.ToolboxInfo;
}
