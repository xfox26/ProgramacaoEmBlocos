import type { CameraConfig, Pose3D } from '../types';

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
 * Calcula fator de afastamento da câmera para compensar viewports estreitos ou em modo retrato
 * (onde o FOV horizontal encolhe e poderia cortar colunas laterais do mapa — ADR-016).
 */
export function computeAspectDistanceScale(aspect: number): number {
  if (!Number.isFinite(aspect) || aspect <= 0) return 1;
  if (aspect >= 1.15) return 1;
  return Math.min(2.1, 1.15 / Math.max(0.42, aspect));
}

/**
 * Calcula a posição da câmera em torno do alvo para um ângulo orbital contínuo (em radianos).
 * `orbitRad = 0` mantém o offset original; múltiplos de ±π/2 giram exatamente 90°.
 */
export function computeOrbitCameraPosition(
  target: readonly [number, number, number],
  baseOffset: readonly [number, number, number],
  orbitRad: number,
  distanceScale = 1,
): [number, number, number] {
  const safeScale = Number.isFinite(distanceScale) && distanceScale > 0 ? distanceScale : 1;
  const safeOffset = clampCameraOffset([baseOffset[0], baseOffset[1], baseOffset[2]]);
  const scaledX = safeOffset[0] * safeScale;
  const scaledY = safeOffset[1] * safeScale;
  const scaledZ = safeOffset[2] * safeScale;
  const cos = Math.cos(orbitRad);
  const sin = Math.sin(orbitRad);

  const rotatedX = scaledX * cos - scaledZ * sin;
  const rotatedZ = scaledX * sin + scaledZ * cos;

  return [
    target[0] + rotatedX,
    target[1] + scaledY,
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

export interface CameraTransform {
  position: [number, number, number];
  lookAt: [number, number, number];
}

/**
 * Calcula posição e foco da câmera em 3ª pessoa seguindo atrás e acima do gatinho
 * alinhada à sua orientação `yawDeg` (ADR-013 / ADR-018).
 */
export function computeThirdPersonCamera(
  pose: Pose3D,
  aspect = 1.6,
): CameraTransform {
  const aspectScale = Math.min(1.45, Math.max(1, computeAspectDistanceScale(aspect) * 0.85));
  const rad = (pose.yawDeg * Math.PI) / 180;
  const fx = Math.sin(rad);
  const fz = -Math.cos(rad);

  const backDist = 4.6 * aspectScale;
  const height = Math.max(MIN_SAFE_CAMERA_HEIGHT, 3.35 * aspectScale);
  const lookAhead = 2.2;

  return {
    position: [pose.x - fx * backDist, pose.y + height, pose.z - fz * backDist],
    lookAt: [pose.x + fx * lookAhead, pose.y + 0.52, pose.z + fz * lookAhead],
  };
}

/**
 * Calcula posição e foco da câmera "Espiar de Cima" (Top-Down Peek) para conferir
 * distâncias e formas geométricas desenhadas no modo 360° (ADR-013 / ADR-018).
 */
export function computeTopDownPeekCamera(
  center: readonly [number, number, number],
  span: number,
  aspect = 1.6,
): CameraTransform {
  const safeSpan = Math.max(6, span);
  const scale = computeAspectDistanceScale(aspect);
  const height = Math.max(10, safeSpan * 1.12 * scale);
  const southTilt = safeSpan * 0.24 * scale;

  return {
    position: [center[0], center[1] + height, center[2] + southTilt],
    lookAt: [center[0], center[1], center[2]],
  };
}
