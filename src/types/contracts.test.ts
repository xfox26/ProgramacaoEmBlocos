import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import * as BlocklyCore from 'blockly/core';
import {
  PYTHON_FUNCTION_NAMES,
  PYTHON_SENSOR_NAMES,
  SPEED_MULTIPLIERS,
  type LevelDefinition,
  type Pose3D,
} from './index';

describe('Contratos base e carregamento de dependências (Etapa 0)', () => {
  it('define multiplicadores de velocidade corretos', () => {
    expect(SPEED_MULTIPLIERS).toEqual({
      slow: 0.25,
      normal: 0.5,
      fast: 1,
    });
  });

  it('mapeia ações para funções Python em inglês conforme ADR-005', () => {
    expect(PYTHON_FUNCTION_NAMES).toEqual({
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
    });

    expect(PYTHON_SENSOR_NAMES).toEqual({
      PATH_CLEAR: 'path_clear',
      HAS_ITEM_HERE: 'has_item_here',
      DOG_WATCHING: 'dog_watching',
      AT_GOAL: 'at_goal',
      OBSTACLE_AHEAD: 'obstacle_ahead',
    });
  });

  it('carrega Three.js corretamente no ambiente de testes', () => {
    const vector = new THREE.Vector3(1, 2, 3);
    expect(vector.x).toBe(1);
    expect(vector.y).toBe(2);
    expect(vector.z).toBe(3);
  });

  it('carrega blockly/core corretamente no ambiente de testes', () => {
    const resolved =
      (BlocklyCore as unknown as { Workspace?: unknown; default?: { Workspace?: unknown } });
    const WorkspaceCtor = resolved.Workspace ?? resolved.default?.Workspace;
    expect(typeof WorkspaceCtor).toBe('function');
  });

  it('suporta estrutura básica de Pose3D e LevelDefinition em grade', () => {
    const startPose: Pose3D = { x: 1, y: 0, z: 2, yawDeg: 90 };
    const sampleLevel: LevelDefinition = {
      id: 'level-sample',
      order: 1,
      title: 'Exemplo',
      subtitle: 'Teste de contrato',
      hint: 'Ande para frente.',
      movementMode: 'grid',
      theme: 'meadow',
      pedagogy: {
        concept: 'sequencia',
        allowedBlocks: ['andar'],
        idealBlockCount: 3,
        requireAllCollectibles: false,
      },
      world: {
        tileSize: 1,
        elevationStep: 0.5,
        legend: {
          G: { type: 'ground', height: 0, visual: 'grass' },
        },
        map: ['GGG'],
        start: { x: 0, z: 0, yawDeg: 90 },
        goal: { x: 2, z: 0 },
        collectibles: [],
      },
      camera: {
        offset: [0, 7, 7],
        lookAtOffset: [0, 0, 0],
      },
    };

    expect(startPose.yawDeg).toBe(90);
    expect(sampleLevel.movementMode).toBe('grid');
  });
});
