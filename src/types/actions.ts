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
  | 'chamar_rotina';

/**
 * Ações semânticas enviadas do código gerado para o motor de execução e simulação.
 */
export type ActionType =
  | 'MOVE_FORWARD'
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
  slow: 0.5,
  normal: 1,
  fast: 2,
};

/**
 * Nomes de funções exibidos no painel Python (Decisão ADR-005: funções em inglês).
 */
export const PYTHON_FUNCTION_NAMES: Record<ActionType, string> = {
  MOVE_FORWARD: 'move_forward',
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
