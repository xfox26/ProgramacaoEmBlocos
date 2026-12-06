import { describe, expect, it } from 'vitest';
import {
  clampCameraOffset,
  computeAspectDistanceScale,
  computeOrbitCameraPosition,
  computeThirdPersonCamera,
  computeTopDownPeekCamera,
  createOrbitState,
  quarterTurnsToRadians,
} from './cameraRig';

describe('cameraRig (Etapa 2.1)', () => {
  it('limita a altura mínima da câmera para nunca entrar abaixo do chão', () => {
    expect(clampCameraOffset([0, -2, 7])).toEqual([0, 3, 7]);
    expect(clampCameraOffset([2, 8, 6])).toEqual([2, 8, 6]);
  });

  it('gira a posição da câmera em incrementos exatos de 90° ao redor do alvo', () => {
    const target: [number, number, number] = [2, 0, 2];
    const offset: [number, number, number] = [0, 7, 7];

    const pos0 = computeOrbitCameraPosition(target, offset, quarterTurnsToRadians(0));
    expect(pos0[0]).toBeCloseTo(2);
    expect(pos0[1]).toBeCloseTo(7);
    expect(pos0[2]).toBeCloseTo(9);

    const pos1 = computeOrbitCameraPosition(target, offset, quarterTurnsToRadians(1));
    expect(pos1[0]).toBeCloseTo(-5);
    expect(pos1[1]).toBeCloseTo(7);
    expect(pos1[2]).toBeCloseTo(2);

    const pos2 = computeOrbitCameraPosition(target, offset, quarterTurnsToRadians(2));
    expect(pos2[0]).toBeCloseTo(2);
    expect(pos2[1]).toBeCloseTo(7);
    expect(pos2[2]).toBeCloseTo(-5);
  });

  it('cria estado inicial combinando centro da fase e lookAtOffset', () => {
    const state = createOrbitState([3, 0, 3], {
      offset: [0, 7.5, 7.5],
      lookAtOffset: [0, 0.5, 0],
    });
    expect(state.target).toEqual([3, 0.5, 3]);
    expect(state.baseOffset).toEqual([0, 7.5, 7.5]);
    expect(state.quarterTurns).toBe(0);
  });

  it('afasta a câmera proporcionalmente em viewports estreitos/retrato (ADR-016)', () => {
    expect(computeAspectDistanceScale(1.6)).toBe(1);
    expect(computeAspectDistanceScale(1.15)).toBe(1);
    expect(computeAspectDistanceScale(0.6)).toBeCloseTo(1.15 / 0.6, 4);
    expect(computeAspectDistanceScale(0.3)).toBe(2.1);

    const scaled = computeOrbitCameraPosition([0, 0, 0], [0, 8, 8], 0, 1.5);
    expect(scaled[0]).toBeCloseTo(0);
    expect(scaled[1]).toBeCloseTo(12);
    expect(scaled[2]).toBeCloseTo(12);
  });

  it('posiciona a câmera em 3ª pessoa atrás do gatinho e olhando à frente conforme yawDeg (Etapa 11.1)', () => {
    // Olhando para Norte (0° -> dz = -1): câmera fica ao Sul (+z) e lookAt ao Norte (-z)
    const camNorth = computeThirdPersonCamera({ x: 0, y: 0, z: 0, yawDeg: 0 }, 1.6);
    expect(camNorth.position[0]).toBeCloseTo(0, 5);
    expect(camNorth.position[1]).toBeGreaterThanOrEqual(3);
    expect(camNorth.position[2]).toBeGreaterThan(0);
    expect(camNorth.lookAt[2]).toBeLessThan(0);

    // Olhando para Leste (90° -> dx = +1): câmera fica a Oeste (-x) e lookAt a Leste (+x)
    const camEast = computeThirdPersonCamera({ x: 2, y: 0, z: 1, yawDeg: 90 }, 1.6);
    expect(camEast.position[0]).toBeLessThan(2);
    expect(camEast.position[2]).toBeCloseTo(1, 5);
    expect(camEast.lookAt[0]).toBeGreaterThan(2);

    // Olhando para Sul (180° -> dz = +1): câmera fica ao Norte (-z) e lookAt ao Sul (+z)
    const camSouth = computeThirdPersonCamera({ x: 0, y: 0, z: 0, yawDeg: 180 }, 1.6);
    expect(camSouth.position[2]).toBeLessThan(0);
    expect(camSouth.lookAt[2]).toBeGreaterThan(0);
  });

  it('posiciona a câmera Top-Down Peek acima do centro cobrindo o span do campo (Etapa 11.1)', () => {
    const topDown = computeTopDownPeekCamera([0, 0, 0], 14, 1.6);
    expect(topDown.lookAt).toEqual([0, 0, 0]);
    expect(topDown.position[1]).toBeGreaterThan(14);
    expect(topDown.position[2]).toBeGreaterThan(0);
  });
});
