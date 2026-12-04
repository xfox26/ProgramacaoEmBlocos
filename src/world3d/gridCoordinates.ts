import type { GridWorldDefinition, Pose3D } from '../types';

/**
 * Converte coordenadas da grade (gx, gz) e altura (height) para posição contínua 3D.
 */
export function gridToWorldPosition(
  world: Pick<GridWorldDefinition, 'tileSize' | 'elevationStep'>,
  gx: number,
  gz: number,
  height = 0,
): { x: number; y: number; z: number } {
  return {
    x: gx * world.tileSize,
    y: height * world.elevationStep,
    z: gz * world.tileSize,
  };
}

/**
 * Lê o caractere do mapa na posição (gx, gz) e retorna sua altura configurada (0 por padrão).
 */
export function getTileHeightAt(
  world: GridWorldDefinition,
  gx: number,
  gz: number,
): number {
  const row = world.map[gz];
  if (!row) return 0;
  const ch = row[gx];
  if (!ch) return 0;
  return world.legend[ch]?.height ?? 0;
}

/**
 * Calcula a Pose3D inicial do personagem a partir do JSON da fase em grade.
 */
export function getStartPoseFromGrid(world: GridWorldDefinition): Pose3D {
  const height = getTileHeightAt(world, world.start.x, world.start.z);
  const pos = gridToWorldPosition(world, world.start.x, world.start.z, height);
  return {
    x: pos.x,
    y: pos.y,
    z: pos.z,
    yawDeg: world.start.yawDeg,
  };
}

/**
 * Calcula o centro geométrico do mapa para focar a câmera isométrica.
 */
export function computeGridMapCenter(
  world: GridWorldDefinition,
): [number, number, number] {
  const rows = world.map.length;
  const cols = rows > 0 ? Math.max(...world.map.map((r) => r.length)) : 0;
  const centerX = ((Math.max(1, cols) - 1) * world.tileSize) / 2;
  const centerZ = ((Math.max(1, rows) - 1) * world.tileSize) / 2;
  return [centerX, 0, centerZ];
}

/**
 * Converte yawDeg horário (0° = Norte -Z, 90° = Leste +X) para rotação Y do Three.js (ADR-008).
 */
export function yawDegToThreeRotationY(yawDeg: number): number {
  return -(yawDeg * Math.PI) / 180;
}
