import type { CameraConfig, Pose3D } from '../types';

export type CameraElevationPreset = 'normal' | 'high' | 'top';

export const ELEVATION_PRESET_RADIANS: Record<CameraElevationPreset, number> = {
  normal: 0.68, // ~39°
  high: 1.02, // ~58°
  top: 1.36, // ~78°
};

export const MIN_PITCH_RAD = 0.38; // ~22°
export const MAX_PITCH_RAD = 1.42; // ~81°
export const MIN_ZOOM = 0.65;
export const MAX_ZOOM = 1.55;

export interface CameraOrbitState {
  target: [number, number, number];
  baseOffset: [number, number, number];
  quarterTurns: number;
}

const MIN_SAFE_CAMERA_HEIGHT = 3;
const QUARTER_TURN_RAD = Math.PI / 2;

function clampNumber(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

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
 * Calcula a posição esférica livre da câmera ao redor do alvo respeitando o raio base de `baseOffset`,
 * com órbita horizontal livre 360°, elevação vertical (`pitchOverrideRad`) e zoom (`zoomScale`) com clamping,
 * garantindo altura mínima segura >= 3.
 */
export function computeSphericalOrbitCameraPosition(
  target: readonly [number, number, number],
  baseOffset: readonly [number, number, number],
  orbitRad: number,
  pitchOverrideRad?: number | null,
  distanceScale = 1,
  zoomScale = 1,
): [number, number, number] {
  const safeDistanceScale =
    Number.isFinite(distanceScale) && distanceScale > 0 ? distanceScale : 1;
  const safeZoomScale = Number.isFinite(zoomScale)
    ? clampNumber(zoomScale, MIN_ZOOM, MAX_ZOOM)
    : 1;
  const safeOrbitRad = Number.isFinite(orbitRad) ? orbitRad : 0;

  const safeOffset = clampCameraOffset([baseOffset[0], baseOffset[1], baseOffset[2]]);
  const baseHoriz = Math.hypot(safeOffset[0], safeOffset[2]);
  const baseRadius = Math.hypot(baseHoriz, safeOffset[1]);
  const basePitch = Math.atan2(safeOffset[1], baseHoriz);

  const rawPitch =
    typeof pitchOverrideRad === 'number' && Number.isFinite(pitchOverrideRad)
      ? pitchOverrideRad
      : basePitch;
  const clampedPitch = clampNumber(rawPitch, MIN_PITCH_RAD, MAX_PITCH_RAD);

  const radius = baseRadius * safeDistanceScale * safeZoomScale;
  const horiz = radius * Math.cos(clampedPitch);
  const yOffset = Math.max(MIN_SAFE_CAMERA_HEIGHT, radius * Math.sin(clampedPitch));

  const ux = baseHoriz > 1e-6 ? safeOffset[0] / baseHoriz : 0;
  const uz = baseHoriz > 1e-6 ? safeOffset[2] / baseHoriz : 1;
  const cos = Math.cos(safeOrbitRad);
  const sin = Math.sin(safeOrbitRad);

  const dirX = ux * cos - uz * sin;
  const dirZ = ux * sin + uz * cos;

  return [
    target[0] + dirX * horiz,
    Math.max(MIN_SAFE_CAMERA_HEIGHT, target[1] + yOffset),
    target[2] + dirZ * horiz,
  ];
}

/**
 * Ajusta qualquer ângulo orbital contínuo para o múltiplo exato de 90° mais próximo,
 * opcionalmente avançando (-1 ou +1) um quarto de volta a partir desse alinhamento.
 */
export function snapOrbitToNearestQuarterTurn(
  orbitRad: number,
  stepDelta: -1 | 0 | 1 = 0,
): number {
  const safeOrbit = Number.isFinite(orbitRad) ? orbitRad : 0;
  const snappedQuarter = Math.round(safeOrbit / QUARTER_TURN_RAD) + stepDelta;
  return snappedQuarter === 0 ? 0 : snappedQuarter * QUARTER_TURN_RAD;
}

/**
 * Converte giros de 90° (quarterTurns) em radianos.
 */
export function quarterTurnsToRadians(quarterTurns: number): number {
  return quarterTurns * QUARTER_TURN_RAD;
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
