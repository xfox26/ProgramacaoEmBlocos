import * as Blockly from 'blockly';
import { actionBlockDefinitions } from './actionBlocks';
import { controlBlockDefinitions } from './controlBlocks';
import { motionBlockDefinitions } from './motionBlocks';
import { routineBlockDefinitions } from './routineBlocks';
import { startBlockDefinition } from './startBlock';
import { stealthBlockDefinitions } from './stealthBlocks';

let blocksRegistered = false;

export const ALL_BLOCK_DEFINITIONS = [
  startBlockDefinition,
  ...motionBlockDefinitions,
  ...actionBlockDefinitions,
  ...stealthBlockDefinitions,
  ...controlBlockDefinitions,
  ...routineBlockDefinitions,
];

/**
 * Registra de forma idempotente os blocos pedagógicos do MVP no Blockly.
 */
export function registerMvpBlocks(): void {
  if (blocksRegistered) return;
  Blockly.common.defineBlocksWithJsonArray(ALL_BLOCK_DEFINITIONS);
  blocksRegistered = true;
}
