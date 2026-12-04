import { describe, expect, it } from 'vitest';
import type { GridWorldDefinition } from '../types';
import {
  computeGridMapCenter,
  getStartPoseFromGrid,
  gridToWorldPosition,
  yawDegToThreeRotationY,
} from './gridCoordinates';

const SAMPLE_WORLD: GridWorldDefinition = {
  tileSize: 1,
  elevationStep: 0.5,
  legend: {
    W: { type: 'water', visual: 'water' },
    G: { type: 'ground', height: 0, visual: 'grass' },
    H: { type: 'ground', height: 2, visual: 'grass' },
  },
  map: ['WWWWW', 'WGGHW', 'WWWWW'],
  start: { x: 1, z: 1, yawDeg: 90 },
  goal: { x: 3, z: 1 },
  collectibles: [],
};

describe('gridCoordinates (Etapa 2.2)', () => {
  it('converte grade (gx, gz, height) para coordenadas 3D contínuas', () => {
    expect(gridToWorldPosition(SAMPLE_WORLD, 3, 1, 2)).toEqual({
      x: 3,
      y: 1,
      z: 1,
    });
  });

  it('calcula pose inicial respeitando elevação da casa de partida', () => {
    expect(getStartPoseFromGrid(SAMPLE_WORLD)).toEqual({
      x: 1,
      y: 0,
      z: 1,
      yawDeg: 90,
    });
  });

  it('calcula o centro do mapa para foco da câmera', () => {
    expect(computeGridMapCenter(SAMPLE_WORLD)).toEqual([2, 0, 1]);
  });

  it('converte yawDeg horário para rotação Y do Three.js conforme ADR-008', () => {
    expect(yawDegToThreeRotationY(0)).toBeCloseTo(0);
    expect(yawDegToThreeRotationY(90)).toBeCloseTo(-Math.PI / 2);
    expect(yawDegToThreeRotationY(180)).toBeCloseTo(-Math.PI);
  });
});
