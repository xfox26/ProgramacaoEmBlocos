/**
 * Blocos de Sensores Booleanos e Controle Condicional (Bloco E / Etapa 9.1).
 */
export const logicBlockDefinitions = [
  {
    type: 'se_faca',
    message0: '🔀 se %1 faça',
    args0: [
      {
        type: 'input_value',
        name: 'COND',
        check: 'Boolean',
      },
    ],
    message1: '%1',
    args1: [
      {
        type: 'input_statement',
        name: 'DO',
      },
    ],
    previousStatement: null,
    nextStatement: null,
    colour: '#FFAB19',
    tooltip: 'Executa os blocos de dentro somente se a condição for verdadeira.',
    helpUrl: '',
  },
  {
    type: 'se_senao',
    message0: '🔀 se %1 faça',
    args0: [
      {
        type: 'input_value',
        name: 'COND',
        check: 'Boolean',
      },
    ],
    message1: '%1',
    args1: [
      {
        type: 'input_statement',
        name: 'DO',
      },
    ],
    message2: 'senão %1',
    args2: [
      {
        type: 'input_statement',
        name: 'ELSE',
      },
    ],
    previousStatement: null,
    nextStatement: null,
    colour: '#FFAB19',
    tooltip: 'Escolhe um caminho quando a condição for verdadeira e outro quando for falsa.',
    helpUrl: '',
  },
  {
    type: 'enquanto_nao_meta',
    message0: '🎯 repita até chegar na caminha %1',
    args0: [
      {
        type: 'input_statement',
        name: 'DO',
      },
    ],
    previousStatement: null,
    nextStatement: null,
    colour: '#FFAB19',
    tooltip: 'Repete os blocos de dentro automaticamente até o gatinho alcançar a caminha.',
    helpUrl: '',
  },
  {
    type: 'sensor_caminho_livre',
    message0: '👀 caminho livre à frente?',
    output: 'Boolean',
    colour: '#5CB1D6',
    tooltip: 'Verdadeiro se a próxima casa à frente estiver livre para andar.',
    helpUrl: '',
  },
  {
    type: 'sensor_tem_item',
    message0: '🐟 tem item aqui?',
    output: 'Boolean',
    colour: '#5CB1D6',
    tooltip: 'Verdadeiro se houver um peixinho ou novelo na casa onde o gatinho está.',
    helpUrl: '',
  },
  {
    type: 'sensor_cao_olhando',
    message0: '🐕 cão olhando?',
    output: 'Boolean',
    colour: '#5CB1D6',
    tooltip: 'Verdadeiro se algum cão de guarda estiver vigiando aqui ou a casa à frente.',
    helpUrl: '',
  },
  {
    type: 'nao_logico',
    message0: '🚫 não %1',
    args0: [
      {
        type: 'input_value',
        name: 'VALUE',
        check: 'Boolean',
      },
    ],
    output: 'Boolean',
    colour: '#5CB1D6',
    tooltip: 'Inverte uma condição: verdadeiro vira falso e falso vira verdadeiro.',
    helpUrl: '',
  },
];
