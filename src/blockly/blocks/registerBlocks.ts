import * as Blockly from 'blockly';
import { actionBlockDefinitions } from './actionBlocks';
import { controlBlockDefinitions } from './controlBlocks';
import { motionBlockDefinitions } from './motionBlocks';
import { startBlockDefinition } from './startBlock';

let blocksRegistered = false;

export const ALL_BLOCK_DEFINITIONS = [
  startBlockDefinition,
  ...motionBlockDefinitions,
  ...actionBlockDefinitions,
  ...controlBlockDefinitions,
];

/**
 * Registra de forma idempotente os blocos pedagógicos do MVP no Blockly.
 */
export function registerMvpBlocks(): void {
  if (blocksRegistered) return;
  Blockly.common.defineBlocksWithJsonArray(ALL_BLOCK_DEFINITIONS);
  blocksRegistered = true;
}
