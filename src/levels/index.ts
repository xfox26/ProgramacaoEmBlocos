import type {
  Free360LevelDefinition,
  GridLevelDefinition,
  LevelDefinition,
} from '../types';
import level01 from './level-01.json';
import level02 from './level-02.json';
import levelA3 from './level-a3.json';
import level03 from './level-03.json';
import levelA5 from './level-a5.json';
import level04 from './level-04.json';
import level05 from './level-05.json';
import levelB3 from './level-b3.json';
import levelB4 from './level-b4.json';
import levelB5 from './level-b5.json';
import levelB6 from './level-b6.json';
import levelB7 from './level-b7.json';
import levelC1 from './level-c1.json';
import levelC2 from './level-c2.json';
import levelC3 from './level-c3.json';
import levelC4 from './level-c4.json';
import levelC5 from './level-c5.json';
import levelC6 from './level-c6.json';
import levelC7 from './level-c7.json';
import levelD1 from './level-d1.json';
import levelD2 from './level-d2.json';
import levelD3 from './level-d3.json';
import levelD4 from './level-d4.json';
import levelD5 from './level-d5.json';
import levelE1 from './level-e1.json';
import levelE2 from './level-e2.json';
import levelE3 from './level-e3.json';
import levelE4 from './level-e4.json';
import levelE5 from './level-e5.json';
import levelE6 from './level-e6.json';
import levelF1 from './level-f1.json';
import levelF2 from './level-f2.json';
import levelF3 from './level-f3.json';
import levelF4 from './level-f4.json';
import levelF5 from './level-f5.json';
import levelG1 from './level-g1.json';
import levelG2 from './level-g2.json';
import levelG3 from './level-g3.json';
import levelG4 from './level-g4.json';
import levelG5 from './level-g5.json';
import levelG6 from './level-g6.json';
import levelG7 from './level-g7.json';
import levelG8 from './level-g8.json';
import levelG9 from './level-g9.json';
import levelG10 from './level-g10.json';
import levelG11 from './level-g11.json';
import levelG12 from './level-g12.json';
import levelGSandbox from './level-g-sandbox.json';

/**
 * Valida invariantes estruturais de uma fase em grade (para evitar mapas quebrados).
 */
export function validateGridLevel(level: GridLevelDefinition): void {
  if (!level.id || level.world.map.length === 0) {
    throw new Error(`Fase "${level.id}" possui mapa vazio.`);
  }

  const getTile = (x: number, z: number) => {
    const row = level.world.map[z];
    if (!row) return null;
    const ch = row[x];
    if (!ch) return null;
    return level.world.legend[ch] ?? null;
  };

  for (let z = 0; z < level.world.map.length; z++) {
    const row = level.world.map[z] ?? '';
    for (let x = 0; x < row.length; x++) {
      const ch = row[x];
      if (!ch || !level.world.legend[ch]) {
        throw new Error(
          `Fase "${level.id}": caractere "${ch}" na posição (${x}, ${z}) não existe em world.legend.`,
        );
      }
    }
  }

  const startTile = getTile(level.world.start.x, level.world.start.z);
  if (!startTile || startTile.type !== 'ground') {
    throw new Error(`Fase "${level.id}": posição inicial deve ser um tile "ground".`);
  }

  const goalTile = getTile(level.world.goal.x, level.world.goal.z);
  if (!goalTile || goalTile.type !== 'ground') {
    throw new Error(`Fase "${level.id}": posição de objetivo deve ser um tile "ground".`);
  }

  for (const item of level.world.collectibles) {
    const itemTile = getTile(item.x, item.z);
    if (!itemTile || (itemTile.type !== 'ground' && itemTile.type !== 'tall_grass')) {
      throw new Error(
        `Fase "${level.id}": coletável "${item.id}" deve estar em um tile "ground" ou "tall_grass".`,
      );
    }
  }

  for (const zone of level.world.dropZones ?? []) {
    const zoneTile = getTile(zone.x, zone.z);
    if (!zoneTile || zoneTile.type !== 'ground') {
      throw new Error(
        `Fase "${level.id}": zona de depósito "${zone.id}" deve estar em um tile "ground".`,
      );
    }
  }

  for (const dog of level.world.guardDogs ?? []) {
    if (dog.path.length === 0) {
      throw new Error(`Fase "${level.id}": cão "${dog.id}" deve ter ao menos 1 passo em path.`);
    }
    for (const step of dog.path) {
      const stepTile = getTile(step.x, step.z);
      if (!stepTile || (stepTile.type !== 'ground' && stepTile.type !== 'tall_grass')) {
        throw new Error(
          `Fase "${level.id}": posição (${step.x}, ${step.z}) do cão "${dog.id}" deve ser caminhável.`,
        );
      }
    }
  }

  for (const box of level.world.movableBoxes ?? []) {
    const boxTile = getTile(box.x, box.z);
    if (!boxTile || (boxTile.type !== 'ground' && boxTile.type !== 'tall_grass')) {
      throw new Error(
        `Fase "${level.id}": caixa "${box.id}" deve iniciar em um tile caminhável.`,
      );
    }
  }

  for (const plate of level.world.pressurePlates ?? []) {
    const plateTile = getTile(plate.x, plate.z);
    if (!plateTile || plateTile.type !== 'ground') {
      throw new Error(
        `Fase "${level.id}": botão de pressão "${plate.id}" deve estar em um tile "ground".`,
      );
    }
  }

  if (level.pedagogy.idealBlockCount <= 0) {
    throw new Error(`Fase "${level.id}": idealBlockCount deve ser maior que zero.`);
  }

  for (const required of level.pedagogy.requiredBlocks ?? []) {
    if (!level.pedagogy.allowedBlocks.includes(required)) {
      throw new Error(
        `Fase "${level.id}": bloco obrigatório "${required}" precisa estar em pedagogy.allowedBlocks.`,
      );
    }
  }

  if (level.camera.offset.length !== 3 || level.camera.lookAtOffset.length !== 3) {
    throw new Error(`Fase "${level.id}": camera.offset e lookAtOffset devem ter 3 números.`);
  }
}

/**
 * Valida invariantes estruturais de uma fase contínua 360° (Grupo 2 / Etapa 11.1).
 */
export function validateFree360Level(level: Free360LevelDefinition): void {
  if (!level.id) {
    throw new Error('Fase 360° sem id.');
  }

  const { bounds, start, goal, obstacles, collectibles } = level.world;
  if (bounds.width <= 0 || bounds.depth <= 0) {
    throw new Error(`Fase "${level.id}": world.bounds deve ter width e depth maiores que zero.`);
  }

  const halfW = bounds.width / 2;
  const halfD = bounds.depth / 2;
  if (
    start.x < -halfW ||
    start.x > halfW ||
    start.z < -halfD ||
    start.z > halfD
  ) {
    throw new Error(
      `Fase "${level.id}": posição inicial (${start.x}, ${start.z}) está fora de bounds (${bounds.width}×${bounds.depth}).`,
    );
  }

  if (goal.radius <= 0) {
    throw new Error(`Fase "${level.id}": world.goal.radius deve ser maior que zero.`);
  }

  for (const obs of obstacles) {
    if (obs.radius <= 0) {
      throw new Error(`Fase "${level.id}": obstáculo "${obs.id}" deve ter radius > 0.`);
    }
  }

  for (const item of collectibles) {
    if (item.radius <= 0) {
      throw new Error(`Fase "${level.id}": coletável "${item.id}" deve ter radius > 0.`);
    }
  }

  if (level.pedagogy.idealBlockCount <= 0) {
    throw new Error(`Fase "${level.id}": idealBlockCount deve ser maior que zero.`);
  }

  for (const required of level.pedagogy.requiredBlocks ?? []) {
    if (!level.pedagogy.allowedBlocks.includes(required)) {
      throw new Error(
        `Fase "${level.id}": bloco obrigatório "${required}" precisa estar em pedagogy.allowedBlocks.`,
      );
    }
  }

  if (level.camera.offset.length !== 3 || level.camera.lookAtOffset.length !== 3) {
    throw new Error(`Fase "${level.id}": camera.offset e lookAtOffset devem ter 3 números.`);
  }
}

const rawLevels: GridLevelDefinition[] = [
  level01 as unknown as GridLevelDefinition,
  level02 as unknown as GridLevelDefinition,
  levelA3 as unknown as GridLevelDefinition,
  level03 as unknown as GridLevelDefinition,
  levelA5 as unknown as GridLevelDefinition,
  level04 as unknown as GridLevelDefinition,
  level05 as unknown as GridLevelDefinition,
  levelB3 as unknown as GridLevelDefinition,
  levelB4 as unknown as GridLevelDefinition,
  levelB5 as unknown as GridLevelDefinition,
  levelB6 as unknown as GridLevelDefinition,
  levelB7 as unknown as GridLevelDefinition,
  levelC1 as unknown as GridLevelDefinition,
  levelC2 as unknown as GridLevelDefinition,
  levelC3 as unknown as GridLevelDefinition,
  levelC4 as unknown as GridLevelDefinition,
  levelC5 as unknown as GridLevelDefinition,
  levelC6 as unknown as GridLevelDefinition,
  levelC7 as unknown as GridLevelDefinition,
  levelD1 as unknown as GridLevelDefinition,
  levelD2 as unknown as GridLevelDefinition,
  levelD3 as unknown as GridLevelDefinition,
  levelD4 as unknown as GridLevelDefinition,
  levelD5 as unknown as GridLevelDefinition,
  levelE3 as unknown as GridLevelDefinition,
  levelE1 as unknown as GridLevelDefinition,
  levelE2 as unknown as GridLevelDefinition,
  levelE4 as unknown as GridLevelDefinition,
  levelE5 as unknown as GridLevelDefinition,
  levelE6 as unknown as GridLevelDefinition,
  levelF1 as unknown as GridLevelDefinition,
  levelF2 as unknown as GridLevelDefinition,
  levelF3 as unknown as GridLevelDefinition,
  levelF4 as unknown as GridLevelDefinition,
  levelF5 as unknown as GridLevelDefinition,
];

const rawFree360Levels: Free360LevelDefinition[] = [
  levelG1 as unknown as Free360LevelDefinition,
  levelG2 as unknown as Free360LevelDefinition,
  levelG3 as unknown as Free360LevelDefinition,
  levelG4 as unknown as Free360LevelDefinition,
  levelG5 as unknown as Free360LevelDefinition,
  levelG6 as unknown as Free360LevelDefinition,
  levelG7 as unknown as Free360LevelDefinition,
  levelG8 as unknown as Free360LevelDefinition,
  levelG9 as unknown as Free360LevelDefinition,
  levelG10 as unknown as Free360LevelDefinition,
  levelG11 as unknown as Free360LevelDefinition,
  levelG12 as unknown as Free360LevelDefinition,
  levelGSandbox as unknown as Free360LevelDefinition,
];

rawLevels.forEach(validateGridLevel);
rawFree360Levels.forEach(validateFree360Level);

export const GRID_LEVELS: readonly LevelDefinition[] = [...rawLevels].sort(
  (a, b) => a.order - b.order,
);

export const FREE360_LEVELS: readonly Free360LevelDefinition[] = [...rawFree360Levels].sort(
  (a, b) => a.order - b.order,
);

export const ALL_LEVELS: readonly LevelDefinition[] = [
  ...GRID_LEVELS,
  ...FREE360_LEVELS,
].sort((a, b) => a.order - b.order);

/** Alias retrocompatível para GRID_LEVELS (todas as missões em grade dos Blocos A–F). */
export const MVP_LEVELS: readonly LevelDefinition[] = GRID_LEVELS;

export function getLevelById(id: string): LevelDefinition | undefined {
  return ALL_LEVELS.find((level) => level.id === id);
}

export {
  BLOCK_GROUP_META,
  groupLevelsByBlock,
  type BlockGroupMeta,
  type GroupedMissions,
} from './missionGroups';
