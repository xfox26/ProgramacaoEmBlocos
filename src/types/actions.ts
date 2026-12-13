/**
 * Identificadores dos blocos pedagógicos disponíveis no Blockly (em PT-BR).
 * O bloco chapéu inicial ("quando_executar") não entra nesta lista porque não compõe a toolbox.
 */
export type BlockTypeId =
  | 'andar'
  | 'virar_esquerda'
  | 'virar_direita'
  | 'pular'
  | 'pegar'
  | 'soltar'
  | 'esconder'
  | 'esperar'
  | 'miar'
  | 'empurrar'
  | 'puxar'
  | 'repita'
  | 'definir_rotina'
  | 'chamar_rotina'
  | 'se_faca'
  | 'se_senao'
  | 'enquanto_nao_meta'
  | 'sensor_caminho_livre'
  | 'sensor_tem_item'
  | 'sensor_cao_olhando'
  | 'nao_logico'
  | 'definir_variavel'
  | 'mudar_variavel'
  | 'ler_variavel'
  | 'valor_numero'
  | 'soma_num'
  | 'repita_expr'
  | 'definir_funcao_1'
  | 'definir_funcao_2'
  | 'chamar_funcao_1'
  | 'chamar_funcao_2'
  | 'chamar_funcao_ret'
  | 'retornar_valor'
  | 'andar_passos'
  | 'recuar_passos'
  | 'passo_lateral_esq'
  | 'passo_lateral_dir'
  | 'virar_esquerda_graus'
  | 'virar_direita_graus'
  | 'andar_passos_expr'
  | 'virar_esquerda_expr'
  | 'virar_direita_expr'
  | 'sensor_obstaculo_frente';

/**
 * Sensores booleanos de estado do mundo para condicionais e laços (Blocos E e G).
 */
export type SensorType =
  | 'PATH_CLEAR'
  | 'HAS_ITEM_HERE'
  | 'DOG_WATCHING'
  | 'AT_GOAL'
  | 'OBSTACLE_AHEAD';

export const PYTHON_SENSOR_NAMES: Record<SensorType, string> = {
  PATH_CLEAR: 'path_clear',
  HAS_ITEM_HERE: 'has_item_here',
  DOG_WATCHING: 'dog_watching',
  AT_GOAL: 'at_goal',
  OBSTACLE_AHEAD: 'obstacle_ahead',
};

/**
 * Ações semânticas enviadas do código gerado para o motor de execução e simulação.
 */
export type ActionType =
  | 'MOVE_FORWARD'
  | 'MOVE_BACKWARD'
  | 'STRAFE_LEFT'
  | 'STRAFE_RIGHT'
  | 'TURN_LEFT'
  | 'TURN_RIGHT'
  | 'JUMP'
  | 'PICK_ITEM'
  | 'DROP_ITEM'
  | 'HIDE'
  | 'WAIT'
  | 'MEOW'
  | 'PUSH'
  | 'PULL';

/**
 * Velocidades disponíveis para a execução e animações 3D.
 */
export type ExecutionSpeed = 'slow' | 'normal' | 'fast';

/**
 * Multiplicadores de velocidade aplicados às animações 3D.
 */
export const SPEED_MULTIPLIERS: Record<ExecutionSpeed, number> = {
  slow: 0.25,
  normal: 0.5,
  fast: 1,
};

/**
 * Nomes de funções exibidos no painel Python (Decisão ADR-005: funções em inglês).
 */
export const PYTHON_FUNCTION_NAMES: Record<ActionType, string> = {
  MOVE_FORWARD: 'move_forward',
  MOVE_BACKWARD: 'move_backward',
  STRAFE_LEFT: 'strafe_left',
  STRAFE_RIGHT: 'strafe_right',
  TURN_LEFT: 'turn_left',
  TURN_RIGHT: 'turn_right',
  JUMP: 'jump',
  PICK_ITEM: 'pick_item',
  DROP_ITEM: 'drop_item',
  HIDE: 'hide',
  WAIT: 'wait',
  MEOW: 'meow',
  PUSH: 'push',
  PULL: 'pull',
};

/**
 * Comando unitário executado pelo motor e pela estratégia de simulação.
 * Campos opcionais (`amount`, `angleDeg`) preparam o contrato para a futura Etapa 5 (modo 360° livre).
 */
export interface ActionCommand {
  type: ActionType;
  blockId: string;
  amount?: number;
  angleDeg?: number;
}
