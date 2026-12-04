export const controlBlockDefinitions = [
  {
    type: 'repita',
    message0: '🔁 repita %1 vezes',
    args0: [
      {
        type: 'field_number',
        name: 'TIMES',
        value: 3,
        min: 1,
        max: 20,
        precision: 1,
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
    tooltip: 'Repete os blocos de dentro várias vezes.',
    helpUrl: '',
  },
];
