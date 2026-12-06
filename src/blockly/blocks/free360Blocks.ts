/**
 * Presets amigáveis de rotação em graus para os Atos 1–3 do Grupo 2 (ADR-018).
 * Evita atrito de digitação inicial enquanto constrói intuição geométrica (45°, 90°, 120°, 144°, 180°).
 */
export const ANGLE_PRESET_OPTIONS: Array<[string, string]> = [
  ['90°', '90'],
  ['45°', '45'],
  ['60°', '60'],
  ['120°', '120'],
  ['135°', '135'],
  ['144°', '144'],
  ['180°', '180'],
];

/**
 * Blocos pedagógicos do Grupo 2 — Modo 360° em 3ª Pessoa (Etapa 11.2 / ADR-018).
 * Inclui passos parametrizados, ré, passos laterais (strafing), giros com presets e expressões,
 * e o sensor contínuo de obstáculo à frente.
 */
export const free360BlockDefinitions = [
  {
    type: 'andar_passos',
    message0: '🐾 andar %1 passos',
    args0: [
      {
        type: 'field_number',
        name: 'STEPS',
        value: 2,
        min: 1,
        max: 15,
        precision: 1,
      },
    ],
    previousStatement: null,
    nextStatement: null,
    colour: '#4C97FF',
    tooltip: 'Faz o gatinho avançar a quantidade escolhida de passos para frente.',
    helpUrl: '',
  },
  {
    type: 'recuar_passos',
    message0: '⬅️ recuar %1 passos',
    args0: [
      {
        type: 'field_number',
        name: 'STEPS',
        value: 1,
        min: 1,
        max: 15,
        precision: 1,
      },
    ],
    previousStatement: null,
    nextStatement: null,
    colour: '#4C97FF',
    tooltip: 'Faz o gatinho dar passos para trás sem virar de costas.',
    helpUrl: '',
  },
  {
    type: 'passo_lateral_esq',
    message0: '🦀 passo à esquerda %1',
    args0: [
      {
        type: 'field_number',
        name: 'STEPS',
        value: 1,
        min: 1,
        max: 10,
        precision: 1,
      },
    ],
    previousStatement: null,
    nextStatement: null,
    colour: '#4C97FF',
    tooltip: 'Desloca o gatinho para a esquerda (strafing) mantendo o olhar para a mesma direção.',
    helpUrl: '',
  },
  {
    type: 'passo_lateral_dir',
    message0: '🦀 passo à direita %1',
    args0: [
      {
        type: 'field_number',
        name: 'STEPS',
        value: 1,
        min: 1,
        max: 10,
        precision: 1,
      },
    ],
    previousStatement: null,
    nextStatement: null,
    colour: '#4C97FF',
    tooltip: 'Desloca o gatinho para a direita (strafing) mantendo o olhar para a mesma direção.',
    helpUrl: '',
  },
  {
    type: 'virar_esquerda_graus',
    message0: '↺ virar à esquerda %1',
    args0: [
      {
        type: 'field_dropdown',
        name: 'ANGLE',
        options: ANGLE_PRESET_OPTIONS,
      },
    ],
    previousStatement: null,
    nextStatement: null,
    colour: '#4C97FF',
    tooltip: 'Gira o gatinho para a esquerda no ângulo em graus escolhido.',
    helpUrl: '',
  },
  {
    type: 'virar_direita_graus',
    message0: '↻ virar à direita %1',
    args0: [
      {
        type: 'field_dropdown',
        name: 'ANGLE',
        options: ANGLE_PRESET_OPTIONS,
      },
    ],
    previousStatement: null,
    nextStatement: null,
    colour: '#4C97FF',
    tooltip: 'Gira o gatinho para a direita no ângulo em graus escolhido.',
    helpUrl: '',
  },
  {
    type: 'andar_passos_expr',
    message0: '🐾 andar %1 passos',
    args0: [
      {
        type: 'input_value',
        name: 'STEPS',
        check: 'Number',
      },
    ],
    inputsInline: true,
    previousStatement: null,
    nextStatement: null,
    colour: '#4C97FF',
    tooltip: 'Faz o gatinho andar um número de passos calculado por variável, parâmetro ou conta.',
    helpUrl: '',
  },
  {
    type: 'virar_esquerda_expr',
    message0: '↺ virar à esquerda %1°',
    args0: [
      {
        type: 'input_value',
        name: 'ANGLE',
        check: 'Number',
      },
    ],
    inputsInline: true,
    previousStatement: null,
    nextStatement: null,
    colour: '#4C97FF',
    tooltip: 'Gira o gatinho para a esquerda usando um ângulo livre, variável ou parâmetro.',
    helpUrl: '',
  },
  {
    type: 'virar_direita_expr',
    message0: '↻ virar à direita %1°',
    args0: [
      {
        type: 'input_value',
        name: 'ANGLE',
        check: 'Number',
      },
    ],
    inputsInline: true,
    previousStatement: null,
    nextStatement: null,
    colour: '#4C97FF',
    tooltip: 'Gira o gatinho para a direita usando um ângulo livre, variável ou parâmetro.',
    helpUrl: '',
  },
  {
    type: 'sensor_obstaculo_frente',
    message0: '🚧 obstáculo à frente?',
    output: 'Boolean',
    colour: '#5CB1D6',
    tooltip: 'Verdadeiro se houver uma pedra, árvore, cerca ou obstáculo logo à frente do gatinho.',
    helpUrl: '',
  },
];
