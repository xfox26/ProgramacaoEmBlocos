import type { CameraConfig } from '../types';

export interface CameraOrbitState {
  target: [number, number, number];
  baseOffset: [number, number, number];
  quarterTurns: number;
}

const MIN_SAFE_CAMERA_HEIGHT = 3;

/**
 * Garante que a altura da câmera nunca fique baixa demais ou abaixo do chão (ADR-004).
 */
export function clampCameraOffset(
  offset: [number, number, number],
): [number, number, number] {
  return [offset[0], Math.max(MIN_SAFE_CAMERA_HEIGHT, offset[1]), offset[2]];
}

/**
 * Calcula a posição da câmera em torno do alvo para um ângulo orbital contínuo (em radianos).
 * `orbitRad = 0` mantém o offset original; múltiplos de ±π/2 giram exatamente 90°.
 */
export function computeOrbitCameraPosition(
  target: readonly [number, number, number],
  baseOffset: readonly [number, number, number],
  orbitRad: number,
): [number, number, number] {
  const safeOffset = clampCameraOffset([baseOffset[0], baseOffset[1], baseOffset[2]]);
  const cos = Math.cos(orbitRad);
  const sin = Math.sin(orbitRad);

  const rotatedX = safeOffset[0] * cos - safeOffset[2] * sin;
  const rotatedZ = safeOffset[0] * sin + safeOffset[2] * cos;

  return [
    target[0] + rotatedX,
    target[1] + safeOffset[1],
    target[2] + rotatedZ,
  ];
}

/**
 * Converte giros de 90° (quarterTurns) em radianos.
 */
export function quarterTurnsToRadians(quarterTurns: number): number {
  return quarterTurns * (Math.PI / 2);
}

/**
 * Cria a configuração padrão de órbita a partir de um CameraConfig e centro do mapa.
 */
export function createOrbitState(
  center: [number, number, number],
  cameraConfig?: CameraConfig,
): CameraOrbitState {
  const lookAtOffset = cameraConfig?.lookAtOffset ?? [0, 0, 0];
  const rawOffset = cameraConfig?.offset ?? [0, 7.5, 7.5];

  return {
    target: [
      center[0] + lookAtOffset[0],
      center[1] + lookAtOffset[1],
      center[2] + lookAtOffset[2],
    ],
    baseOffset: clampCameraOffset(rawOffset),
    quarterTurns: 0,
  };
}
