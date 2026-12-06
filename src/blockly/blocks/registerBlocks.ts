import * as Blockly from 'blockly';
import { actionBlockDefinitions } from './actionBlocks';
import { controlBlockDefinitions } from './controlBlocks';
import { free360BlockDefinitions } from './free360Blocks';
import { logicBlockDefinitions } from './logicBlocks';
import { motionBlockDefinitions } from './motionBlocks';
import { routineBlockDefinitions } from './routineBlocks';
import { startBlockDefinition } from './startBlock';
import { stealthBlockDefinitions } from './stealthBlocks';
import { variableFunctionBlockDefinitions } from './variableFunctionBlocks';

let blocksRegistered = false;

export const ALL_BLOCK_DEFINITIONS = [
  startBlockDefinition,
  ...motionBlockDefinitions,
  ...actionBlockDefinitions,
  ...stealthBlockDefinitions,
  ...controlBlockDefinitions,
  ...routineBlockDefinitions,
  ...logicBlockDefinitions,
  ...variableFunctionBlockDefinitions,
  ...free360BlockDefinitions,
];

/**
 * Registra de forma idempotente os blocos pedagógicos do MVP no Blockly.
 */
export function registerMvpBlocks(): void {
  if (blocksRegistered) return;
  Blockly.common.defineBlocksWithJsonArray(ALL_BLOCK_DEFINITIONS);
  blocksRegistered = true;
}
