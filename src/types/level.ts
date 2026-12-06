import type { BlockTypeId } from './actions';

export type MovementMode = 'grid' | 'free360';

export type BlockGroupId = 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'G';

export type LevelTheme = 'meadow' | 'park' | 'beach' | 'night';

export type TileType = 'void' | 'water' | 'ground' | 'tall_grass' | 'low_obstacle' | 'obstacle';

export type TileVisual =
  | 'grass'
  | 'tall_grass'
  | 'stone'
  | 'wood'
  | 'water'
  | 'puddle'
  | 'log'
  | 'tree'
  | 'rock'
  | 'bush'
  | 'pressure_plate'
  | 'gate';

export type CollectibleVisual = 'fish' | 'yarn' | 'star';

export type ItemColor = 'blue' | 'yellow' | 'pink' | 'green';

export interface TileDefinition {
  type: TileType;
  height?: number;
  visual?: TileVisual;
  jumpable?: boolean;
}

export interface GridCoord {
  x: number;
  z: number;
}

export interface StartPose {
  x: number;
  z: number;
  /**
   * Orientação inicial em graus no sentido horário:
   * 0 = Norte (-Z), 90 = Leste (+X), 180 = Sul (+Z), 270 = Oeste (-X).
   */
  yawDeg: number;
}

export interface CollectibleDefinition {
  id: string;
  x: number;
  z: number;
  visual: CollectibleVisual;
  color?: ItemColor;
}

export interface DropZoneDefinition {
  id: string;
  x: number;
  z: number;
  acceptedColor: ItemColor;
  visual?: 'basket' | 'bed';
}

export interface GuardDogStep {
  x: number;
  z: number;
  yawDeg: number;
}

export interface GuardDogDefinition {
  id: string;
  path: GuardDogStep[];
  visionRange?: number;
  distractTurns?: number;
}

export interface MovableBoxDefinition {
  id: string;
  x: number;
  z: number;
}

export interface PressurePlateDefinition {
  id: string;
  x: number;
  z: number;
  gateId: string;
}

export interface GateDefinition {
  id: string;
  x: number;
  z: number;
  visual?: 'gate' | 'bridge';
  axis?: 'x' | 'z';
}

export interface LevelPedagogy {
  concept: string;
  allowedBlocks: BlockTypeId[];
  idealBlockCount: number;
  requireAllCollectibles: boolean;
  /** Blocos conceituais exigidos para conquistar 3★ (sem impedir 2★). */
  requiredBlocks?: BlockTypeId[];
}

export interface CameraConfig {
  offset: [number, number, number];
  lookAtOffset: [number, number, number];
}

export interface GridWorldDefinition {
  tileSize: number;
  elevationStep: number;
  legend: Record<string, TileDefinition>;
  map: string[];
  start: StartPose;
  goal: GridCoord;
  collectibles: CollectibleDefinition[];
  dropZones?: DropZoneDefinition[];
  guardDogs?: GuardDogDefinition[];
  movableBoxes?: MovableBoxDefinition[];
  pressurePlates?: PressurePlateDefinition[];
  gates?: GateDefinition[];
}

export type CameraViewMode = 'isometric' | 'third_person' | 'top_down';

export interface Free360ObstacleDefinition {
  id: string;
  x: number;
  z: number;
  radius: number;
  visual: TileVisual;
  jumpable?: boolean;
  height?: number;
}

export interface Free360CollectibleDefinition {
  id: string;
  x: number;
  y?: number;
  z: number;
  radius: number;
  visual: CollectibleVisual;
  color?: ItemColor;
}

export interface Free360GoalDefinition {
  x: number;
  y?: number;
  z: number;
  radius: number;
}

export interface Free360WorldDefinition {
  bounds: {
    width: number;
    depth: number;
  };
  start: {
    x: number;
    y: number;
    z: number;
    yawDeg: number;
  };
  goal: Free360GoalDefinition;
  obstacles: Free360ObstacleDefinition[];
  collectibles: Free360CollectibleDefinition[];
  /** Desenha rastro luminoso contínuo no piso conforme o gatinho se desloca (ADR-018). */
  drawTrail?: boolean;
  trailColor?: string;
  /** Coleta itens automaticamente ao passar pelo raio de proximidade (padrão true no 360°). */
  autoCollect?: boolean;
  /** Modo criação livre (Caixa de Areia 360°): qualquer trajeto sem colisão conclui com celebração. */
  sandbox?: boolean;
}

interface BaseLevelDefinition {
  id: string;
  order: number;
  blockGroup?: BlockGroupId;
  missionCode?: string;
  storyChapter?: string;
  title: string;
  subtitle: string;
  hint: string;
  progressiveHints?: string[];
  theme: LevelTheme;
  pedagogy: LevelPedagogy;
  camera: CameraConfig;
}

export interface GridLevelDefinition extends BaseLevelDefinition {
  movementMode: 'grid';
  world: GridWorldDefinition;
}

export interface Free360LevelDefinition extends BaseLevelDefinition {
  movementMode: 'free360';
  cameraMode?: 'isometric' | 'third_person';
  world: Free360WorldDefinition;
}

export type LevelDefinition = GridLevelDefinition | Free360LevelDefinition;
