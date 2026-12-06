import {
  PYTHON_FUNCTION_NAMES,
  PYTHON_SENSOR_NAMES,
  type ActionType,
  type BlockTypeId,
  type LevelDefinition,
  type SensorType,
} from '../types';

export interface PythonApiDocItem {
  name: string;
  signature: string;
  descriptionPtBr: string;
  kind: 'action' | 'sensor' | 'syntax';
  actionType?: ActionType;
  sensorType?: SensorType;
  acceptsArg?: boolean;
  paramKind?: 'amount' | 'angleDeg';
}

export interface AllowedPythonApi {
  actions: Map<string, PythonApiDocItem>;
  sensors: Map<string, PythonApiDocItem>;
  docs: PythonApiDocItem[];
}

const ACTION_SPECS: Record<
  ActionType,
  {
    gridDesc: string;
    free360Sig?: string;
    free360Desc?: string;
    paramKind?: 'amount' | 'angleDeg';
  }
> = {
  MOVE_FORWARD: {
    gridDesc: 'Anda 1 passo para frente.',
    free360Sig: 'move_forward(passos)',
    free360Desc: 'Anda N passos para frente (ex.: move_forward(3)).',
    paramKind: 'amount',
  },
  MOVE_BACKWARD: {
    gridDesc: 'Recua 1 passo.',
    free360Sig: 'move_backward(passos)',
    free360Desc: 'Recua N passos sem girar (ex.: move_backward(2)).',
    paramKind: 'amount',
  },
  STRAFE_LEFT: {
    gridDesc: 'Dá 1 passo lateral à esquerda.',
    free360Sig: 'strafe_left(passos)',
    free360Desc: 'Passo lateral à esquerda mantendo o ângulo (strafing).',
    paramKind: 'amount',
  },
  STRAFE_RIGHT: {
    gridDesc: 'Dá 1 passo lateral à direita.',
    free360Sig: 'strafe_right(passos)',
    free360Desc: 'Passo lateral à direita mantendo o ângulo (strafing).',
    paramKind: 'amount',
  },
  TURN_LEFT: {
    gridDesc: 'Vira 90° para a esquerda.',
    free360Sig: 'turn_left(graus)',
    free360Desc: 'Gira para a esquerda no ângulo em graus (ex.: turn_left(45)).',
    paramKind: 'angleDeg',
  },
  TURN_RIGHT: {
    gridDesc: 'Vira 90° para a direita.',
    free360Sig: 'turn_right(graus)',
    free360Desc: 'Gira para a direita no ângulo em graus (ex.: turn_right(120)).',
    paramKind: 'angleDeg',
  },
  JUMP: {
    gridDesc: 'Pula 2 casas por cima de obstáculos baixos.',
    free360Sig: 'jump()',
    free360Desc: 'Pula por cima de troncos ou poças baixas.',
  },
  PICK_ITEM: { gridDesc: 'Pega um peixinho ou novelo nesta posição.' },
  DROP_ITEM: { gridDesc: 'Solta o novelo da mochila no cesto.' },
  HIDE: { gridDesc: 'Esconde na grama alta para evitar o cão.' },
  WAIT: { gridDesc: 'Espera 1 turno parado.' },
  MEOW: { gridDesc: 'Mia para distrair cães próximos.' },
  PUSH: { gridDesc: 'Empurra uma caixa à frente.' },
  PULL: { gridDesc: 'Puxa uma caixa junto ao recuar.' },
};

const SENSOR_SPECS: Record<SensorType, string> = {
  PATH_CLEAR: 'Verdadeiro se o caminho à frente estiver livre.',
  HAS_ITEM_HERE: 'Verdadeiro se houver item para pegar aqui.',
  DOG_WATCHING: 'Verdadeiro se um cão estiver vigiando aqui ou à frente.',
  AT_GOAL: 'Verdadeiro se o gatinho alcançou a caminha/portal.',
  OBSTACLE_AHEAD: 'Verdadeiro se houver obstáculo ou cerca logo à frente.',
};

const BLOCK_TO_ACTIONS: Partial<Record<BlockTypeId, ActionType>> = {
  andar: 'MOVE_FORWARD',
  andar_passos: 'MOVE_FORWARD',
  andar_passos_expr: 'MOVE_FORWARD',
  recuar_passos: 'MOVE_BACKWARD',
  passo_lateral_esq: 'STRAFE_LEFT',
  passo_lateral_dir: 'STRAFE_RIGHT',
  virar_esquerda: 'TURN_LEFT',
  virar_esquerda_graus: 'TURN_LEFT',
  virar_esquerda_expr: 'TURN_LEFT',
  virar_direita: 'TURN_RIGHT',
  virar_direita_graus: 'TURN_RIGHT',
  virar_direita_expr: 'TURN_RIGHT',
  pular: 'JUMP',
  pegar: 'PICK_ITEM',
  soltar: 'DROP_ITEM',
  esconder: 'HIDE',
  esperar: 'WAIT',
  miar: 'MEOW',
  empurrar: 'PUSH',
  puxar: 'PULL',
};

const BLOCK_TO_SENSORS: Partial<Record<BlockTypeId, SensorType>> = {
  sensor_caminho_livre: 'PATH_CLEAR',
  sensor_tem_item: 'HAS_ITEM_HERE',
  sensor_cao_olhando: 'DOG_WATCHING',
  enquanto_nao_meta: 'AT_GOAL',
  sensor_obstaculo_frente: 'OBSTACLE_AHEAD',
};

/**
 * Deriva a lista exata de funções Python, sensores e estruturas de sintaxe permitidas
 * na missão atual (usada tanto pelo compilador Hardcore quanto pelo guia rápido do editor).
 */
export function getAllowedPythonApiForLevel(level: LevelDefinition): AllowedPythonApi {
  const isFree360 = level.movementMode === 'free360';
  const allowedSet = new Set<BlockTypeId>(level.pedagogy.allowedBlocks);
  const actions = new Map<string, PythonApiDocItem>();
  const sensors = new Map<string, PythonApiDocItem>();
  const docs: PythonApiDocItem[] = [];

  for (const blockId of level.pedagogy.allowedBlocks) {
    const actionType = BLOCK_TO_ACTIONS[blockId];
    if (actionType) {
      const fnName = PYTHON_FUNCTION_NAMES[actionType];
      if (!actions.has(fnName)) {
        const spec = ACTION_SPECS[actionType];
        const parameterized =
          isFree360 && Boolean(spec.paramKind);
        const item: PythonApiDocItem = {
          name: fnName,
          signature: parameterized && spec.free360Sig ? spec.free360Sig : `${fnName}()`,
          descriptionPtBr:
            parameterized && spec.free360Desc ? spec.free360Desc : spec.gridDesc,
          kind: 'action',
          actionType,
          acceptsArg: parameterized,
          paramKind: parameterized ? spec.paramKind : undefined,
        };
        actions.set(fnName, item);
        docs.push(item);
      }
    }

    const sensorType = BLOCK_TO_SENSORS[blockId];
    if (sensorType) {
      const sensorName = PYTHON_SENSOR_NAMES[sensorType];
      if (!sensors.has(sensorName)) {
        const item: PythonApiDocItem = {
          name: sensorName,
          signature: `${sensorName}()`,
          descriptionPtBr: SENSOR_SPECS[sensorType],
          kind: 'sensor',
          sensorType,
        };
        sensors.set(sensorName, item);
        docs.push(item);
      }
    }
  }

  // Dicas rápidas de sintaxe Python relevantes aos conceitos da fase
  if (allowedSet.has('repita') || allowedSet.has('repita_expr')) {
    docs.push({
      name: 'for',
      signature: 'for i in range(N):',
      descriptionPtBr: 'Repete o bloco indentado N vezes.',
      kind: 'syntax',
    });
  }
  if (allowedSet.has('enquanto_nao_meta')) {
    docs.push({
      name: 'while',
      signature: 'while not at_goal():',
      descriptionPtBr: 'Repete até o gatinho alcançar a caminha/portal.',
      kind: 'syntax',
    });
  }
  if (allowedSet.has('se_faca') || allowedSet.has('se_senao')) {
    docs.push({
      name: 'if',
      signature: allowedSet.has('se_senao') ? 'if condicao: ... else:' : 'if condicao:',
      descriptionPtBr: 'Executa comandos de acordo com um sensor.',
      kind: 'syntax',
    });
  }
  if (
    allowedSet.has('definir_rotina') ||
    allowedSet.has('definir_funcao_1') ||
    allowedSet.has('definir_funcao_2')
  ) {
    docs.push({
      name: 'def',
      signature: allowedSet.has('definir_funcao_2')
        ? 'def nome(a, b):'
        : allowedSet.has('definir_funcao_1')
          ? 'def nome(x):'
          : 'def nome():',
      descriptionPtBr: 'Define uma rotina ou função reutilizável.',
      kind: 'syntax',
    });
  }
  if (allowedSet.has('definir_variavel')) {
    docs.push({
      name: 'var',
      signature: 'passos = 3',
      descriptionPtBr: 'Guarda um valor numérico em uma variável.',
      kind: 'syntax',
    });
  }

  return { actions, sensors, docs };
}
