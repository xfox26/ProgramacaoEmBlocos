export { Scene3DController } from './Scene3DController';
export {
  Animator3D,
  type AnimatorHooks,
  easeInOutQuad,
  normalizePoseYaw,
  shortestAngleDeltaDeg,
} from './Animator3D';
export { CharacterRig } from './CharacterRig';
export { GuardDogRig } from './GuardDogRig';
export { ParticleEffects } from './ParticleEffects';
export {
  buildGridLevel3D,
  deterministicTileHash,
  inferGateAxis,
  type BuiltDropZone,
  type BuiltGate,
  type BuiltGridLevel,
  type BuiltPressurePlate,
  type GrassTuftEffect,
  type PuddleRippleEffect,
} from './LevelBuilder3D';
export {
  buildFree360Level3D,
  type BuiltFree360Level,
} from './Free360Builder3D';
export { TrailRenderer3D } from './TrailRenderer3D';
export {
  SCENE_THEME_PRESETS,
  getSceneThemePreset,
  type SceneThemePreset,
} from './themePresets';
export {
  ITEM_COLOR_PALETTES,
  createCollectibleVisualGroup,
  type ItemColorPalette,
} from './itemMeshes';
export {
  computeGridMapCenter,
  getStartPoseFromGrid,
  getTileHeightAt,
  gridToWorldPosition,
  yawDegToThreeRotationY,
} from './gridCoordinates';
export {
  type CameraOrbitState,
  type CameraTransform,
  clampCameraOffset,
  computeAspectDistanceScale,
  computeOrbitCameraPosition,
  computeThirdPersonCamera,
  computeTopDownPeekCamera,
  createOrbitState,
  quarterTurnsToRadians,
} from './cameraRig';
