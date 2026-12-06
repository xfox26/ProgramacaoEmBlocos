export const ROUTINE_NAME_OPTIONS: Array<[string, string]> = [
  ['atravessar_poca', 'atravessar_poca'],
  ['entregar_novelo', 'entregar_novelo'],
  ['subir_escada', 'subir_escada'],
  ['tapar_vigia', 'tapar_vigia'],
  ['passar_escondido', 'passar_escondido'],
  ['minha_rotina', 'minha_rotina'],
  ['rotina_extra', 'rotina_extra'],
  ['desviar_e_pular', 'desviar_e_pular'],
  ['desenhar_forma', 'desenhar_forma'],
];

/**
 * Blocos simplificados de Rotinas / Funções para crianças (ADR-012 / Etapa 8.1).
 * `definir_rotina` é um bloco chapéu secundário sem conectores vertical anterior/próximo.
 */
export const routineBlockDefinitions = [
  {
    type: 'definir_rotina',
    message0: '📘 definir rotina %1',
    args0: [
      {
        type: 'field_dropdown',
        name: 'NAME',
        options: ROUTINE_NAME_OPTIONS,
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
    tooltip: 'Cria uma rotina reutilizável com uma sequência de blocos.',
    helpUrl: '',
  },
  {
    type: 'chamar_rotina',
    message0: '▶️ chamar %1',
    args0: [
      {
        type: 'field_dropdown',
        name: 'NAME',
        options: ROUTINE_NAME_OPTIONS,
      },
    ],
    previousStatement: null,
    nextStatement: null,
    colour: '#9966FF',
    tooltip: 'Executa os blocos guardados dentro da rotina selecionada.',
    helpUrl: '',
  },
];
