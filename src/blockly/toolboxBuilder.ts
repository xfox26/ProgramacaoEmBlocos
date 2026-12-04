import type * as Blockly from 'blockly';
import type { BlockTypeId } from '../types';

/**
 * Monta a toolbox dinâmica do Blockly exibindo apenas os blocos liberados na fase atual.
 */
export function buildToolboxConfig(
  allowedBlocks: readonly BlockTypeId[],
): Blockly.utils.toolbox.ToolboxInfo {
  const uniqueBlocks: BlockTypeId[] = [];
  const seen = new Set<BlockTypeId>();

  for (const blockType of allowedBlocks) {
    if (!seen.has(blockType)) {
      seen.add(blockType);
      uniqueBlocks.push(blockType);
    }
  }

  return {
    kind: 'flyoutToolbox',
    contents: uniqueBlocks.map((type) => ({
      kind: 'block',
      type,
    })),
  };
}
