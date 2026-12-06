export const VAR_NAME_OPTIONS: Array<[string, string]> = [
  ['passos', 'passos'],
  ['largura', 'largura'],
  ['ida', 'ida'],
  ['volta', 'volta'],
  ['n', 'n'],
  ['total', 'total'],
  ['contador', 'contador'],
  ['lados', 'lados'],
  ['angulo', 'angulo'],
];

export const FUNCTION_NAME_OPTIONS: Array<[string, string]> = [
  ['atravessar', 'atravessar'],
  ['entregar', 'entregar'],
  ['calcular', 'calcular'],
  ['poligono', 'poligono'],
  ['minha_funcao', 'minha_funcao'],
];

export const PARAM_NAME_OPTIONS: Array<[string, string]> = [
  ['largura', 'largura'],
  ['passos', 'passos'],
  ['n', 'n'],
  ['ida', 'ida'],
  ['volta', 'volta'],
  ['lados', 'lados'],
  ['angulo', 'angulo'],
];

export const FUNCTION2_NAME_OPTIONS: Array<[string, string]> = [
  ['entregar', 'entregar'],
  ['atravessar', 'atravessar'],
  ['calcular', 'calcular'],
  ['poligono', 'poligono'],
  ['minha_funcao', 'minha_funcao'],
];

export const PARAM1_TWO_ARG_OPTIONS: Array<[string, string]> = [
  ['ida', 'ida'],
  ['volta', 'volta'],
  ['largura', 'largura'],
  ['passos', 'passos'],
  ['n', 'n'],
  ['lados', 'lados'],
  ['angulo', 'angulo'],
];

export const PARAM2_TWO_ARG_OPTIONS: Array<[string, string]> = [
  ['volta', 'volta'],
  ['ida', 'ida'],
  ['largura', 'largura'],
  ['passos', 'passos'],
  ['n', 'n'],
  ['angulo', 'angulo'],
  ['lados', 'lados'],
];

/**
 * Blocos simplificados de Variáveis, Expressões Numéricas e Funções com Argumentos/Retorno
 * para crianças de 8 anos (ADR-012 / Etapa 10.1).
 */
export const variableFunctionBlockDefinitions = [
  {
    type: 'valor_numero',
    message0: '%1',
    args0: [
      {
        type: 'field_number',
        name: 'VALUE',
        value: 1,
        min: -360,
        max: 360,
        precision: 1,
      },
    ],
    output: 'Number',
    colour: '#59C059',
    tooltip: 'Um número inteiro para usar em variáveis, ângulos, laços ou funções.',
    helpUrl: '',
  },
  {
    type: 'ler_variavel',
    message0: '📦 %1',
    args0: [
      {
        type: 'field_dropdown',
        name: 'VAR',
        options: VAR_NAME_OPTIONS,
      },
    ],
    output: 'Number',
    colour: '#FF8C1A',
    tooltip: 'Lê o valor guardado na variável ou parâmetro escolhido.',
    helpUrl: '',
  },
  {
    type: 'soma_num',
    message0: '%1 %2 %3',
    args0: [
      {
        type: 'input_value',
        name: 'A',
        check: 'Number',
      },
      {
        type: 'field_dropdown',
        name: 'OP',
        options: [
          ['+', '+'],
          ['-', '-'],
          ['×', '*'],
        ],
      },
      {
        type: 'input_value',
        name: 'B',
        check: 'Number',
      },
    ],
    inputsInline: true,
    output: 'Number',
    colour: '#59C059',
    tooltip: 'Calcula uma conta numérica (+, - ou ×).',
    helpUrl: '',
  },
  {
    type: 'definir_variavel',
    message0: '📦 definir %1 = %2',
    args0: [
      {
        type: 'field_dropdown',
        name: 'VAR',
        options: VAR_NAME_OPTIONS,
      },
      {
        type: 'input_value',
        name: 'VALUE',
        check: 'Number',
      },
    ],
    inputsInline: true,
    previousStatement: null,
    nextStatement: null,
    colour: '#FF8C1A',
    tooltip: 'Guarda um número dentro da variável escolhida.',
    helpUrl: '',
  },
  {
    type: 'mudar_variavel',
    message0: '➕ somar %1 em %2',
    args0: [
      {
        type: 'input_value',
        name: 'DELTA',
        check: 'Number',
      },
      {
        type: 'field_dropdown',
        name: 'VAR',
        options: VAR_NAME_OPTIONS,
      },
    ],
    inputsInline: true,
    previousStatement: null,
    nextStatement: null,
    colour: '#FF8C1A',
    tooltip: 'Aumenta (ou diminui) o valor atual da variável escolhida.',
    helpUrl: '',
  },
  {
    type: 'repita_expr',
    message0: '🔁 repita %1 vezes',
    args0: [
      {
        type: 'input_value',
        name: 'TIMES',
        check: 'Number',
      },
    ],
    message1: '%1',
    args1: [
      {
        type: 'input_statement',
        name: 'DO',
      },
    ],
    inputsInline: true,
    previousStatement: null,
    nextStatement: null,
    colour: '#FFAB19',
    tooltip: 'Repete os blocos de dentro a quantidade de vezes indicada pela variável ou função.',
    helpUrl: '',
  },
  {
    type: 'definir_funcao_1',
    message0: '📘 função %1(%2)',
    args0: [
      {
        type: 'field_dropdown',
        name: 'NAME',
        options: FUNCTION_NAME_OPTIONS,
      },
      {
        type: 'field_dropdown',
        name: 'PARAM',
        options: PARAM_NAME_OPTIONS,
      },
    ],
    message1: '%1',
    args1: [
      {
        type: 'input_statement',
        name: 'BODY',
      },
    ],
    colour: '#9966FF',
    tooltip: 'Cria uma função reutilizável que recebe 1 argumento.',
    helpUrl: '',
  },
  {
    type: 'definir_funcao_2',
    message0: '📘 função %1(%2, %3)',
    args0: [
      {
        type: 'field_dropdown',
        name: 'NAME',
        options: FUNCTION2_NAME_OPTIONS,
      },
      {
        type: 'field_dropdown',
        name: 'PARAM1',
        options: PARAM1_TWO_ARG_OPTIONS,
      },
      {
        type: 'field_dropdown',
        name: 'PARAM2',
        options: PARAM2_TWO_ARG_OPTIONS,
      },
    ],
    message1: '%1',
    args1: [
      {
        type: 'input_statement',
        name: 'BODY',
      },
    ],
    colour: '#9966FF',
    tooltip: 'Cria uma função reutilizável que recebe 2 argumentos.',
    helpUrl: '',
  },
  {
    type: 'chamar_funcao_1',
    message0: '▶️ chamar %1(%2)',
    args0: [
      {
        type: 'field_dropdown',
        name: 'NAME',
        options: FUNCTION_NAME_OPTIONS,
      },
      {
        type: 'input_value',
        name: 'ARG',
        check: 'Number',
      },
    ],
    inputsInline: true,
    previousStatement: null,
    nextStatement: null,
    colour: '#9966FF',
    tooltip: 'Executa a função escolhida enviando 1 valor.',
    helpUrl: '',
  },
  {
    type: 'chamar_funcao_2',
    message0: '▶️ chamar %1(%2, %3)',
    args0: [
      {
        type: 'field_dropdown',
        name: 'NAME',
        options: FUNCTION2_NAME_OPTIONS,
      },
      {
        type: 'input_value',
        name: 'ARG1',
        check: 'Number',
      },
      {
        type: 'input_value',
        name: 'ARG2',
        check: 'Number',
      },
    ],
    inputsInline: true,
    previousStatement: null,
    nextStatement: null,
    colour: '#9966FF',
    tooltip: 'Executa a função escolhida enviando 2 valores.',
    helpUrl: '',
  },
  {
    type: 'chamar_funcao_ret',
    message0: '🔮 resultado de %1(%2)',
    args0: [
      {
        type: 'field_dropdown',
        name: 'NAME',
        options: FUNCTION_NAME_OPTIONS,
      },
      {
        type: 'input_value',
        name: 'ARG',
        check: 'Number',
      },
    ],
    inputsInline: true,
    output: 'Number',
    colour: '#9966FF',
    tooltip: 'Chama uma função que devolve um número (com retornar) para usar em contas ou repita.',
    helpUrl: '',
  },
  {
    type: 'retornar_valor',
    message0: '↩️ retornar %1',
    args0: [
      {
        type: 'input_value',
        name: 'VALUE',
        check: 'Number',
      },
    ],
    inputsInline: true,
    previousStatement: null,
    nextStatement: null,
    colour: '#9966FF',
    tooltip: 'Devolve um valor numérico calculado pela função.',
    helpUrl: '',
  },
];
