import * as THREE from 'three';
import type {
  CameraConfig,
  CameraElevationPreset,
  CameraViewMode,
  DynamicWorldSnapshot,
  Free360LevelDefinition,
  GraphicsQuality,
  GridLevelDefinition,
  IAnimationPlayer,
  LevelTheme,
  Pose3D,
  SimulationOutcome,
} from '../types';
import { AmbientVfx3D } from './AmbientVfx3D';
import { Animator3D, shortestAngleDeltaDeg } from './Animator3D';
import { CharacterRig } from './CharacterRig';
import { type BuiltFree360Level, buildFree360Level3D } from './Free360Builder3D';
import { type HorizonBackdropHandle, buildHorizonBackdrop } from './HorizonBackdrop3D';
import {
  type BuiltGridLevel,
  type PuddleRippleEffect,
  type TileSurface,
  buildGridLevel3D,
  getTileSurfaceAt,
} from './LevelBuilder3D';
import { ParticleEffects } from './ParticleEffects';
import { TrailRenderer3D } from './TrailRenderer3D';
import {
  type CameraOrbitState,
  ELEVATION_PRESET_RADIANS,
  MAX_PITCH_RAD,
  MAX_ZOOM,
  MIN_PITCH_RAD,
  MIN_ZOOM,
  computeAspectDistanceScale,
  computeSphericalOrbitCameraPosition,
  computeThirdPersonCamera,
  computeTopDownPeekCamera,
  createOrbitState,
  snapOrbitToNearestQuarterTurn,
} from './cameraRig';
import {
  getStartPoseFromGrid,
  getTileHeightAt,
  gridToWorldPosition,
} from './gridCoordinates';
import { getItemPrimaryColorHex } from './itemMeshes';
import { getSceneThemePreset } from './themePresets';

export type AudioSurface = 'grass' | 'tall_grass' | 'stone' | 'wood' | 'beach';

export type SceneAudioEvent =
  | { type: 'footstep'; surface: AudioSurface }
  | { type: 'jump_takeoff' }
  | { type: 'jump_land'; surface: AudioSurface }
  | { type: 'bump' }
  | { type: 'splash' }
  | { type: 'void_fall' }
  | { type: 'spotted' }
  | { type: 'meow' }
  | { type: 'push' }
  | { type: 'gate_open' }
  | { type: 'collect'; visual?: 'fish' | 'yarn' | 'star'; count: number }
  | { type: 'drop' }
  | { type: 'victory_start' };

export interface Scene3DControllerOptions {
  initialQuality?: GraphicsQuality;
  onAudioEvent?: (event: SceneAudioEvent) => void;
  onCameraElevationChange?: (preset: CameraElevationPreset) => void;
}

interface CloudInstance {
  group: THREE.Group;
  speed: number;
  baseY: number;
  phase: number;
  limitX: number;
}

interface OcclusionTrack {
  object: THREE.Object3D;
  materials: Array<{
    material: THREE.MeshStandardMaterial;
    originalOpacity: number;
    originalTransparent: boolean;
    originalDepthWrite: boolean;
  }>;
  currentOpacity: number;
  targetOpacity: number;
  cloned: boolean;
}

const ELEVATION_ORDER: readonly CameraElevationPreset[] = ['normal', 'high', 'top'];

function disposeObjectTree(root: THREE.Object3D): void {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();

  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh || obj instanceof THREE.Points) {
      geometries.add(obj.geometry);
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const material of mats) {
        materials.add(material);
      }
    }
  });

  for (const geometry of geometries) {
    geometry.dispose();
  }
  for (const material of materials) {
    material.dispose();
  }
}

function createSkyDomeMesh(): {
  mesh: THREE.Mesh;
  uniforms: {
    uTopColor: { value: THREE.Color };
    uHorizonColor: { value: THREE.Color };
    uBottomColor: { value: THREE.Color };
  };
} {
  const uniforms = {
    uTopColor: { value: new THREE.Color('#8ed1fc') },
    uHorizonColor: { value: new THREE.Color('#e8f7ff') },
    uBottomColor: { value: new THREE.Color('#c8ecff') },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uTopColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uBottomColor;
      varying vec3 vWorldDir;
      void main() {
        float h = clamp(vWorldDir.y, -1.0, 1.0);
        vec3 col = h >= 0.0
          ? mix(uHorizonColor, uTopColor, pow(h, 0.65))
          : mix(uHorizonColor, uBottomColor, pow(-h, 0.75));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(92, 24, 16), mat);
  mesh.renderOrder = -10;
  return { mesh, uniforms };
}

/**
 * Controlador puro Three.js (zero dependência de React).
 * Implementa IAnimationPlayer para ser conduzido pelo ExecutionEngine (Etapas 3, 11 e Direção de Arte).
 */
export class Scene3DController implements IAnimationPlayer {
  private readonly container: HTMLElement;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly levelRoot: THREE.Group;
  private readonly resizeObserver: ResizeObserver;
  private readonly animator: Animator3D;
  private readonly particles: ParticleEffects;
  private readonly trail: TrailRenderer3D;
  private readonly ambientVfx: AmbientVfx3D;
  private readonly onAudioEvent?: (event: SceneAudioEvent) => void;
  private readonly onCameraElevationChange?: (preset: CameraElevationPreset) => void;

  private hemiLight!: THREE.HemisphereLight;
  private sunLight!: THREE.DirectionalLight;
  private rimLight!: THREE.DirectionalLight;
  private nightStars!: THREE.Points;
  private skyDome!: THREE.Mesh;
  private skyUniforms!: {
    uTopColor: { value: THREE.Color };
    uHorizonColor: { value: THREE.Color };
    uBottomColor: { value: THREE.Color };
  };
  private cloudsGroup!: THREE.Group;
  private cloudMat!: THREE.MeshStandardMaterial;
  private clouds: CloudInstance[] = [];
  private horizonBackdrop: HorizonBackdropHandle | null = null;
  private pmremGenerator: THREE.PMREMGenerator | null = null;
  private envRenderTarget: THREE.WebGLRenderTarget | null = null;

  private quality: GraphicsQuality;
  private currentTheme: LevelTheme = 'meadow';
  private horizonCenter: [number, number, number] = [0, 0, 0];
  private horizonSpan = 10;
  private turboSparkCooldown = 0;
  private currentSpeedMultiplier = 1;

  // Câmera orbital livre + elevação + zoom (Observação B)
  private orbitState: CameraOrbitState;
  private cameraViewMode: CameraViewMode = 'isometric';
  private elevationPreset: CameraElevationPreset = 'normal';
  private readonly followLookAt = new THREE.Vector3();
  private readonly tmpCamTarget = new THREE.Vector3();
  private readonly tmpLookTarget = new THREE.Vector3();
  private readonly tmpShakeOffset = new THREE.Vector3();
  private currentOrbitRad = 0;
  private targetOrbitRad = 0;
  private currentPitchRad = ELEVATION_PRESET_RADIANS.normal;
  private targetPitchRad = ELEVATION_PRESET_RADIANS.normal;
  private currentZoomScale = 1;
  private targetZoomScale = 1;

  // Arraste livre (mouse / touch) no canvas 3D
  private isPointerDragging = false;
  private activePointerId: number | null = null;
  private lastPointerX = 0;
  private lastPointerY = 0;

  // Camera shake
  private shakeIntensity = 0;
  private shakeTimeLeft = 0;
  private shakeDuration = 0.18;

  // Smart Auto-Occlusion X-Ray Fade (Observação B)
  private readonly raycaster = new THREE.Raycaster();
  private readonly tmpRayOrigin = new THREE.Vector3();
  private readonly tmpCatCenter = new THREE.Vector3();
  private readonly tmpRayDir = new THREE.Vector3();
  private occlusionTracks = new Map<THREE.Object3D, OcclusionTrack>();
  private occlusionFrameCounter = 0;

  private rafId: number | null = null;
  private lastFrameTime = 0;
  private elapsedSeconds = 0;
  private isDisposed = false;
  private builtLevel: BuiltGridLevel | null = null;
  private builtFree360Level: BuiltFree360Level | null = null;
  private currentGridLevel: GridLevelDefinition | null = null;
  private currentFree360Level: Free360LevelDefinition | null = null;
  private characterRig: CharacterRig | null = null;

  constructor(container: HTMLElement, options: Scene3DControllerOptions = {}) {
    this.container = container;
    this.quality = options.initialQuality ?? 'high';
    this.onAudioEvent = options.onAudioEvent;
    this.onCameraElevationChange = options.onCameraElevationChange;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#dff2ff');
    this.scene.fog = new THREE.Fog('#dff2ff', 24, 62);

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);

    this.camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 140);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(
      this.quality === 'high' ? Math.min(window.devicePixelRatio || 1, 2) : 1,
    );
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.95;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.touchAction = 'none';

    container.appendChild(this.renderer.domElement);

    try {
      this.pmremGenerator = new THREE.PMREMGenerator(this.renderer);
      this.pmremGenerator.compileEquirectangularShader();
    } catch {
      this.pmremGenerator = null;
    }

    this.setupLights();
    this.setupSkyAndClouds();

    this.levelRoot = new THREE.Group();
    this.scene.add(this.levelRoot);

    this.animator = new Animator3D();
    this.particles = new ParticleEffects(this.scene);
    this.trail = new TrailRenderer3D(this.scene);
    this.ambientVfx = new AmbientVfx3D(this.scene, this.quality);

    this.orbitState = createOrbitState([0, 0, 0]);
    this.applyCameraTransform();
    this.bindPointerOrbitControls();

    this.resizeObserver = new ResizeObserver(() => {
      this.resize();
    });
    this.resizeObserver.observe(container);

    this.lastFrameTime = performance.now();
    this.startLoop();
  }

  public getScene(): THREE.Scene {
    return this.scene;
  }

  public getLevelRoot(): THREE.Group {
    return this.levelRoot;
  }

  public getCharacterRig(): CharacterRig | null {
    return this.characterRig;
  }

  public getQuality(): GraphicsQuality {
    return this.quality;
  }

  public setQuality(quality: GraphicsQuality): void {
    if (this.isDisposed || this.quality === quality) return;
    this.quality = quality;

    this.renderer.setPixelRatio(
      quality === 'high' ? Math.min(window.devicePixelRatio || 1, 2) : 1,
    );
    const shadowSize = quality === 'high' ? 1024 : 512;
    this.sunLight.shadow.mapSize.set(shadowSize, shadowSize);
    if (this.sunLight.shadow.map) {
      this.sunLight.shadow.map.dispose();
      this.sunLight.shadow.map = null;
    }
    this.cloudsGroup.visible = quality === 'high' && this.currentTheme !== 'night';
    this.ambientVfx.setQuality(quality);
    this.rebuildHorizonBackdrop(this.currentTheme, this.horizonCenter, this.horizonSpan);
    this.rebuildEnvironmentMap(this.currentTheme);
    this.renderer.render(this.scene, this.camera);
  }

  public triggerCameraShake(intensity: number, duration = 0.18): void {
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
    this.shakeDuration = Math.max(0.08, duration);
    this.shakeTimeLeft = this.shakeDuration;
  }

  /**
   * Constrói e carrega uma fase em grade a partir do JSON (LevelDefinition).
   */
  public loadGridLevel(
    level: GridLevelDefinition,
    initialSnapshot?: DynamicWorldSnapshot,
  ): void {
    if (this.isDisposed) return;
    this.clearLevelRoot();

    this.currentGridLevel = level;
    this.currentTheme = level.theme;
    this.cameraViewMode = 'isometric';
    const built = buildGridLevel3D(level);
    this.builtLevel = built;
    this.levelRoot.add(built.root);
    this.registerOccludables(built.occludables);

    const rig = new CharacterRig();
    rig.setPose(getStartPoseFromGrid(level.world));
    this.characterRig = rig;
    this.levelRoot.add(rig.root);

    if (initialSnapshot) {
      this.applyDynamicSnapshot(initialSnapshot);
    }

    const rows = level.world.map.length;
    const cols = level.world.map.reduce((max, row) => Math.max(max, row.length), 0);
    const span = Math.max(rows, cols) * level.world.tileSize;
    this.horizonCenter = [built.center[0], built.center[1], built.center[2]];
    this.horizonSpan = span;

    this.applyThemeAtmosphere(level.theme, built.center);
    this.rebuildHorizonBackdrop(level.theme, built.center, span);
    this.ambientVfx.configureForLevel(level.theme, built.center, span);
    this.updateSunShadowBounds(built.center, span);
    this.setCameraFocus(built.center, level.camera);
  }

  /**
   * Constrói e carrega uma fase contínua 360° em 3ª pessoa (Grupo 2 / Etapa 11.1).
   */
  public loadFree360Level(level: Free360LevelDefinition): void {
    if (this.isDisposed) return;
    this.clearLevelRoot();

    this.currentFree360Level = level;
    this.currentTheme = level.theme;
    this.cameraViewMode = level.cameraMode ?? 'third_person';
    const built = buildFree360Level3D(level);
    this.builtFree360Level = built;
    this.levelRoot.add(built.root);
    this.registerOccludables(built.occludables);

    const rig = new CharacterRig();
    const start = level.world.start;
    rig.setPose({ x: start.x, y: start.y, z: start.z, yawDeg: start.yawDeg });
    this.characterRig = rig;
    this.levelRoot.add(rig.root);

    this.horizonCenter = [built.center[0], built.center[1], built.center[2]];
    this.horizonSpan = built.span;

    this.applyThemeAtmosphere(level.theme, built.center);
    this.rebuildHorizonBackdrop(level.theme, built.center, built.span);
    this.ambientVfx.configureForLevel(level.theme, built.center, built.span);
    this.updateSunShadowBounds(built.center, built.span);
    this.orbitState = createOrbitState(built.center, level.camera);
    this.currentOrbitRad = 0;
    this.targetOrbitRad = 0;
    this.elevationPreset = 'normal';
    this.currentPitchRad = ELEVATION_PRESET_RADIANS.normal;
    this.targetPitchRad = ELEVATION_PRESET_RADIANS.normal;
    this.currentZoomScale = 1;
    this.targetZoomScale = 1;
    this.snapThirdPersonCamera();
    this.applyCameraTransform();
  }

  public getCameraViewMode(): CameraViewMode {
    return this.cameraViewMode;
  }

  public setCameraViewMode(mode: CameraViewMode): void {
    if (this.isDisposed || this.cameraViewMode === mode) return;
    this.cameraViewMode = mode;
    if (mode === 'third_person') {
      this.snapThirdPersonCamera();
    } else {
      this.applyCameraTransform();
    }
  }

  /**
   * Alterna entre câmera em 3ª pessoa e Vista de Cima nas fases 360° (ADR-013).
   */
  public toggleCameraViewMode(): CameraViewMode {
    if (this.currentFree360Level) {
      const next: CameraViewMode =
        this.cameraViewMode === 'third_person' ? 'top_down' : 'third_person';
      this.setCameraViewMode(next);
      return next;
    }
    return this.cameraViewMode;
  }

  public getCameraElevation(): CameraElevationPreset {
    return this.elevationPreset;
  }

  public setCameraElevation(preset: CameraElevationPreset): void {
    if (this.isDisposed) return;
    this.elevationPreset = preset;
    this.targetPitchRad = ELEVATION_PRESET_RADIANS[preset];
    this.onCameraElevationChange?.(preset);
  }

  /**
   * Alterna elevação da câmera entre Normal (39°), Alto (58°) e Topo (78°) — Observação B.
   */
  public cycleCameraElevation(): CameraElevationPreset {
    const idx = ELEVATION_ORDER.indexOf(this.elevationPreset);
    const next = ELEVATION_ORDER[(idx + 1) % ELEVATION_ORDER.length] ?? 'normal';
    this.setCameraElevation(next);
    return next;
  }

  public setCollectibleVisible(id: string, visible: boolean): void {
    const mesh =
      this.builtLevel?.collectibles.get(id) ?? this.builtFree360Level?.collectibles.get(id);
    if (mesh) {
      mesh.visible = visible;
    }
  }

  public resetCollectibles(visibleIds: string[]): void {
    const map = this.builtLevel?.collectibles ?? this.builtFree360Level?.collectibles;
    if (!map) return;
    const allowed = new Set(visibleIds);
    for (const [id, mesh] of map.entries()) {
      mesh.visible = allowed.has(id);
    }
  }

  public setDropZoneFilled(zoneId: string, filled: boolean): void {
    const builtZone = this.builtLevel?.dropZones.get(zoneId);
    if (builtZone) {
      builtZone.depositedMesh.visible = filled;
    }
  }

  public resetDropZones(): void {
    if (!this.builtLevel) return;
    for (const builtZone of this.builtLevel.dropZones.values()) {
      builtZone.depositedMesh.visible = false;
    }
  }

  public setCameraFocus(center: [number, number, number], config?: CameraConfig): void {
    this.orbitState = createOrbitState(center, config);
    this.currentOrbitRad = 0;
    this.targetOrbitRad = 0;
    this.elevationPreset = 'normal';
    const baseHoriz = Math.hypot(this.orbitState.baseOffset[0], this.orbitState.baseOffset[2]);
    const defaultPitch = Math.max(
      MIN_PITCH_RAD,
      Math.min(MAX_PITCH_RAD, Math.atan2(this.orbitState.baseOffset[1], Math.max(0.001, baseHoriz))),
    );
    this.currentPitchRad = defaultPitch;
    this.targetPitchRad = defaultPitch;
    this.currentZoomScale = 1;
    this.targetZoomScale = 1;
    this.onCameraElevationChange?.('normal');
    this.applyCameraTransform();
  }

  /**
   * Gira a câmera 90° no sentido anti-horário alinhando ao próximo múltiplo cardinal.
   */
  public rotateCameraLeft(): void {
    if (this.isDisposed) return;
    this.targetOrbitRad = snapOrbitToNearestQuarterTurn(this.targetOrbitRad, -1);
    this.orbitState.quarterTurns = Math.round(this.targetOrbitRad / (Math.PI / 2));
  }

  /**
   * Gira a câmera 90° no sentido horário alinhando ao próximo múltiplo cardinal.
   */
  public rotateCameraRight(): void {
    if (this.isDisposed) return;
    this.targetOrbitRad = snapOrbitToNearestQuarterTurn(this.targetOrbitRad, 1);
    this.orbitState.quarterTurns = Math.round(this.targetOrbitRad / (Math.PI / 2));
  }

  /**
   * Restaura suavemente a câmera para o ângulo, elevação e zoom iniciais da fase.
   */
  public resetCameraOrbit(): void {
    if (this.isDisposed) return;
    this.orbitState.quarterTurns = 0;
    this.targetOrbitRad = 0;
    this.elevationPreset = 'normal';
    const baseHoriz = Math.hypot(this.orbitState.baseOffset[0], this.orbitState.baseOffset[2]);
    this.targetPitchRad = Math.max(
      MIN_PITCH_RAD,
      Math.min(MAX_PITCH_RAD, Math.atan2(this.orbitState.baseOffset[1], Math.max(0.001, baseHoriz))),
    );
    this.targetZoomScale = 1;
    this.onCameraElevationChange?.('normal');
    if (this.currentFree360Level) {
      this.setCameraViewMode(this.currentFree360Level.cameraMode ?? 'third_person');
    }
  }

  /**
   * Reproduz a animação 3D correspondente a um SimulationOutcome (IAnimationPlayer).
   */
  public playAction(
    outcome: SimulationOutcome,
    speedMultiplier: number,
    signal: AbortSignal,
  ): Promise<void> {
    if (this.isDisposed || !this.characterRig) {
      return Promise.resolve();
    }

    const startBoxPositions = new Map<string, THREE.Vector3>();
    const startDogPoses = new Map<string, Pose3D>();
    const startGateOpen = new Map<string, boolean>();
    const gateOpenedEmitted = new Set<string>();

    if (this.builtLevel && outcome.worldSnapshot) {
      for (const [id, boxGroup] of this.builtLevel.boxes.entries()) {
        startBoxPositions.set(id, boxGroup.position.clone());
      }
      for (const [id, dogRig] of this.builtLevel.guardDogs.entries()) {
        const g = dogRig.getGridPose();
        startDogPoses.set(id, {
          x: dogRig.root.position.x,
          y: dogRig.root.position.y,
          z: dogRig.root.position.z,
          yawDeg: g.yawDeg,
        });
      }
      for (const [id, gate] of this.builtLevel.gates.entries()) {
        startGateOpen.set(id, Boolean(gate.barrier.userData.isOpen));
      }
    }

    const trailKey = `${outcome.blockId}_${Math.round(outcome.fromPose.x * 100)}_${Math.round(outcome.fromPose.z * 100)}_${Math.round(outcome.toPose.x * 100)}_${Math.round(outcome.toPose.z * 100)}`;
    const surfaceAtDest = this.resolveSurfaceAtPose(outcome.toPose);
    const dustColor = getSceneThemePreset(this.currentTheme).dustColor;
    this.currentSpeedMultiplier = speedMultiplier;

    return this.animator.playAction(
      this.characterRig,
      outcome,
      speedMultiplier,
      signal,
      this.particles,
      {
        getDustColor: () => dustColor,
        getCollectColor: (itemId) => this.resolveCollectibleColorHex(itemId),
        onCameraShake: (intensity) => {
          this.triggerCameraShake(intensity);
        },
        onJumpTakeoff: () => {
          this.onAudioEvent?.({ type: 'jump_takeoff' });
        },
        onJumpLand: () => {
          this.onAudioEvent?.({ type: 'jump_land', surface: surfaceAtDest });
          if (this.characterRig) {
            const p = this.getCurrentRigPose();
            this.ambientVfx.spawnPawPrint(p.x, outcome.toPose.y, p.z, p.yawDeg, dustColor);
          }
        },
        onFootstep: () => {
          this.onAudioEvent?.({ type: 'footstep', surface: surfaceAtDest });
          if (this.characterRig) {
            const p = this.getCurrentRigPose();
            this.ambientVfx.spawnPawPrint(p.x, outcome.fromPose.y, p.z, p.yawDeg, dustColor);
          }
        },
        onActionImpact: (kind) => {
          if (kind === 'bump') {
            this.onAudioEvent?.({ type: 'bump' });
          } else if (kind === 'spotted') {
            this.onAudioEvent?.({ type: 'spotted' });
          } else if (kind === 'splash') {
            this.onAudioEvent?.({
              type: outcome.status === 'FALL_VOID' ? 'void_fall' : 'splash',
            });
          } else if (kind === 'meow') {
            this.onAudioEvent?.({ type: 'meow' });
          } else if (kind === 'push') {
            this.onAudioEvent?.({ type: 'push' });
          }
        },
        onCollectItem: (itemId) => {
          this.setCollectibleVisible(itemId, false);
          const visual = this.resolveCollectibleVisual(itemId);
          const totalCollected =
            outcome.collectedItemIds?.length ?? (outcome.collectedItemId ? 1 : 1);
          this.onAudioEvent?.({ type: 'collect', visual, count: totalCollected });
        },
        onDropItem: (zoneId) => {
          this.setDropZoneFilled(zoneId, true);
          this.onAudioEvent?.({ type: 'drop' });
        },
        onTrailProgress: (from, to, progress) => {
          if (this.currentFree360Level?.world.drawTrail) {
            this.trail.updateLiveSegment(
              trailKey,
              from,
              to,
              progress,
              this.currentFree360Level.world.trailColor ?? '#ffd43b',
            );
          }
        },
        onTrailSegment: (from, to) => {
          if (this.currentFree360Level?.world.drawTrail) {
            this.trail.updateLiveSegment(
              trailKey,
              from,
              to,
              1,
              this.currentFree360Level.world.trailColor ?? '#ffd43b',
            );
          }
        },
        onDynamicWorldStep: (snapshot, progress, spottedDogIds, isEnd) => {
          this.applyDynamicWorldStep(
            snapshot,
            progress,
            spottedDogIds,
            isEnd,
            startBoxPositions,
            startDogPoses,
            startGateOpen,
            gateOpenedEmitted,
          );
        },
      },
    );
  }

  /**
   * Reproduz a animação de vitória com confetes e fogos (IAnimationPlayer).
   */
  public playVictory(signal: AbortSignal): Promise<void> {
    if (this.isDisposed || !this.characterRig) {
      return Promise.resolve();
    }
    this.onAudioEvent?.({ type: 'victory_start' });
    const basePos = this.characterRig.root.position.clone();
    setTimeout(() => {
      if (!this.isDisposed && !signal.aborted) {
        this.particles.spawnFireworkBurst(
          new THREE.Vector3(basePos.x - 0.6, basePos.y + 0.9, basePos.z - 0.3),
        );
        this.particles.spawnFireworkBurst(
          new THREE.Vector3(basePos.x + 0.6, basePos.y + 1.0, basePos.z + 0.2),
        );
      }
    }, 360);
    return this.animator.playVictory(this.characterRig, signal, this.particles);
  }

  /**
   * Reproduz reação simpática "quase lá!" quando o programa termina sem alcançar a meta.
   */
  public playDisappointed(): void {
    if (this.isDisposed || !this.characterRig) return;
    const controller = new AbortController();
    void this.animator.playDisappointed(this.characterRig, controller.signal).catch(() => undefined);
  }

  /**
   * Aceno alegre discreto do gatinho quando a criança encaixa um bloco no Blockly.
   */
  public nudgeCatHappy(): void {
    if (this.isDisposed || !this.characterRig || this.animator.isAnimating()) return;
    this.characterRig.nudgeHappy();
  }

  /**
   * Restaura instantaneamente o personagem, partículas, rastro e coletáveis ao estado inicial (IAnimationPlayer).
   */
  public resetToPose(
    pose: Pose3D,
    collectibleIds: string[],
    snapshot?: DynamicWorldSnapshot,
  ): void {
    if (this.isDisposed) return;
    this.animator.cancelActive();
    this.particles.clear();
    this.trail.clear();
    this.ambientVfx.clear();
    this.shakeTimeLeft = 0;
    this.shakeIntensity = 0;
    if (this.characterRig) {
      this.characterRig.setCarriedItem(null);
      this.characterRig.setHiding(Boolean(snapshot?.isHiding), true);
      this.characterRig.resetPoseTransforms();
      this.characterRig.setPose(pose);
    }
    this.resetCollectibles(collectibleIds);
    this.resetDropZones();
    if (snapshot) {
      this.applyDynamicSnapshot(snapshot);
    }
    if (this.cameraViewMode === 'third_person') {
      this.snapThirdPersonCamera();
    }
    this.renderer.render(this.scene, this.camera);
  }

  public clearLevelRoot(): void {
    this.animator.cancelActive();
    this.particles.clear();
    this.trail.clear();
    this.ambientVfx.clear();
    if (this.horizonBackdrop) {
      this.scene.remove(this.horizonBackdrop.group);
      this.horizonBackdrop.dispose();
      this.horizonBackdrop = null;
    }
    this.occlusionTracks.clear();
    this.builtLevel = null;
    this.builtFree360Level = null;
    this.currentGridLevel = null;
    this.currentFree360Level = null;
    this.characterRig = null;
    while (this.levelRoot.children.length > 0) {
      const child = this.levelRoot.children[0];
      if (!child) break;
      this.levelRoot.remove(child);
      disposeObjectTree(child);
    }
  }

  private resolveSurfaceAtPose(pose: Pose3D): AudioSurface {
    if (this.currentGridLevel) {
      const tileSize = this.currentGridLevel.world.tileSize || 1;
      const gx = Math.round(pose.x / tileSize);
      const gz = Math.round(pose.z / tileSize);
      const raw: TileSurface = getTileSurfaceAt(this.currentGridLevel.world, gx, gz);
      if (raw === 'tall_grass' || raw === 'stone' || raw === 'wood') {
        return raw;
      }
      if (raw === 'log') {
        return 'wood';
      }
      return this.currentTheme === 'beach' ? 'beach' : 'grass';
    }
    return this.currentTheme === 'beach' ? 'beach' : 'grass';
  }

  private resolveCollectibleVisual(itemId: string): 'fish' | 'yarn' | 'star' | undefined {
    const gridItem = this.currentGridLevel?.world.collectibles.find((c) => c.id === itemId);
    if (gridItem) return gridItem.visual;
    const freeItem = this.currentFree360Level?.world.collectibles.find((c) => c.id === itemId);
    return freeItem?.visual;
  }

  private resolveCollectibleColorHex(itemId?: string): string {
    if (!itemId) return '#ffd43b';
    const gridItem = this.currentGridLevel?.world.collectibles.find((c) => c.id === itemId);
    if (gridItem) return getItemPrimaryColorHex(gridItem.visual, gridItem.color);
    const freeItem = this.currentFree360Level?.world.collectibles.find((c) => c.id === itemId);
    if (freeItem) return getItemPrimaryColorHex(freeItem.visual, freeItem.color);
    return '#ffd43b';
  }

  private applyDynamicWorldStep(
    snapshot: DynamicWorldSnapshot,
    progress: number,
    spottedDogIds: readonly string[],
    isEnd: boolean,
    startBoxPositions: Map<string, THREE.Vector3>,
    startDogPoses: Map<string, Pose3D>,
    startGateOpen: Map<string, boolean>,
    gateOpenedEmitted: Set<string>,
  ): void {
    if (!this.builtLevel || !this.currentGridLevel) return;
    const { world } = this.currentGridLevel;
    const spottedSet = new Set(spottedDogIds);

    // 1. Caixas em movimento suave
    for (const boxState of snapshot.boxes) {
      const mesh = this.builtLevel.boxes.get(boxState.id);
      if (!mesh) continue;
      const startPos = startBoxPositions.get(boxState.id) ?? mesh.position;
      const h = getTileHeightAt(world, boxState.x, boxState.z);
      const targetPos = gridToWorldPosition(world, boxState.x, boxState.z, h);
      mesh.position.set(
        startPos.x + (targetPos.x - startPos.x) * progress,
        startPos.y + (targetPos.y - startPos.y) * progress,
        startPos.z + (targetPos.z - startPos.z) * progress,
      );
    }

    // 2. Botões de pressão
    for (const plate of this.builtLevel.pressurePlates.values()) {
      const pressed = snapshot.boxes.some((b) => b.x === plate.x && b.z === plate.z);
      plate.pad.position.y = pressed ? 0.032 : 0.065;
      plate.mat.color.set(pressed ? '#51cf66' : '#ff922b');
      plate.mat.emissive.set(pressed ? '#2b8a3e' : '#e8590c');
    }

    // 3. Portões / pontes retráteis
    for (const gateState of snapshot.gates) {
      const builtGate = this.builtLevel.gates.get(gateState.id);
      if (!builtGate) continue;
      const wasOpen = startGateOpen.get(gateState.id) ?? false;
      if (!wasOpen && gateState.open && progress >= 0.2 && !gateOpenedEmitted.has(gateState.id)) {
        gateOpenedEmitted.add(gateState.id);
        this.onAudioEvent?.({ type: 'gate_open' });
      }
      const openProgress =
        wasOpen === gateState.open ? (gateState.open ? 1 : 0) : gateState.open ? progress : 1 - progress;
      if (builtGate.visual === 'bridge') {
        builtGate.barrier.rotation.x = (-Math.PI / 2.2) * (1 - openProgress);
      } else {
        builtGate.barrier.position.y = -0.68 * openProgress;
        builtGate.barrier.scale.y = Math.max(0.12, 1 - 0.88 * openProgress);
      }
      if (isEnd) {
        builtGate.barrier.userData.isOpen = gateState.open;
      }
    }

    // 4. Cães de guarda + cones de visão
    for (const dogState of snapshot.guardDogs) {
      const dogRig = this.builtLevel.guardDogs.get(dogState.id);
      if (!dogRig) continue;
      const startPose = startDogPoses.get(dogState.id);
      const dogHeight = getTileHeightAt(world, dogState.x, dogState.z);
      const targetWorld = gridToWorldPosition(world, dogState.x, dogState.z, dogHeight);

      if (startPose) {
        const yawDelta = shortestAngleDeltaDeg(startPose.yawDeg, dogState.yawDeg);
        dogRig.setWorldPose({
          x: startPose.x + (targetWorld.x - startPose.x) * progress,
          y: startPose.y + (targetWorld.y - startPose.y) * progress,
          z: startPose.z + (targetWorld.z - startPose.z) * progress,
          yawDeg: startPose.yawDeg + yawDelta * progress,
        });
      }

      if (progress >= 0.45 || isEnd) {
        dogRig.setDistracted(dogState.distracted);
        dogRig.setSpotted(spottedSet.has(dogState.id));
        dogRig.updateVisionCells(
          dogState,
          (cx, cz) => getTileHeightAt(world, cx, cz) * world.elevationStep,
          world.tileSize,
          (cx, cz) => this.isTallGrassCell(cx, cz),
        );
      }

      if (isEnd) {
        dogRig.setGridPose(
          dogState.x,
          dogState.z,
          dogState.yawDeg,
          dogHeight * world.elevationStep,
          world.tileSize,
        );
      }
    }
  }

  private applyDynamicSnapshot(snapshot: DynamicWorldSnapshot): void {
    if (!this.builtLevel || !this.currentGridLevel) return;
    const { world } = this.currentGridLevel;

    for (const boxState of snapshot.boxes) {
      const mesh = this.builtLevel.boxes.get(boxState.id);
      if (!mesh) continue;
      const h = getTileHeightAt(world, boxState.x, boxState.z);
      const pos = gridToWorldPosition(world, boxState.x, boxState.z, h);
      mesh.position.set(pos.x, pos.y, pos.z);
    }

    for (const plate of this.builtLevel.pressurePlates.values()) {
      const pressed = snapshot.boxes.some((b) => b.x === plate.x && b.z === plate.z);
      plate.pad.position.y = pressed ? 0.032 : 0.065;
      plate.mat.color.set(pressed ? '#51cf66' : '#ff922b');
      plate.mat.emissive.set(pressed ? '#2b8a3e' : '#e8590c');
    }

    for (const gateState of snapshot.gates) {
      const builtGate = this.builtLevel.gates.get(gateState.id);
      if (!builtGate) continue;
      const openProgress = gateState.open ? 1 : 0;
      if (builtGate.visual === 'bridge') {
        builtGate.barrier.rotation.x = (-Math.PI / 2.2) * (1 - openProgress);
      } else {
        builtGate.barrier.position.y = -0.68 * openProgress;
        builtGate.barrier.scale.y = Math.max(0.12, 1 - 0.88 * openProgress);
      }
      builtGate.barrier.userData.isOpen = gateState.open;
    }

    for (const dogState of snapshot.guardDogs) {
      const dogRig = this.builtLevel.guardDogs.get(dogState.id);
      if (!dogRig) continue;
      const h = getTileHeightAt(world, dogState.x, dogState.z);
      dogRig.setGridPose(dogState.x, dogState.z, dogState.yawDeg, h * world.elevationStep, world.tileSize);
      dogRig.setSpotted(false);
      dogRig.setDistracted(dogState.distracted);
      dogRig.updateVisionCells(
        dogState,
        (cx, cz) => getTileHeightAt(world, cx, cz) * world.elevationStep,
        world.tileSize,
        (cx, cz) => this.isTallGrassCell(cx, cz),
      );
    }
  }

  private isTallGrassCell(gx: number, gz: number): boolean {
    const world = this.currentGridLevel?.world;
    if (!world) return false;
    const symbol = world.map[gz]?.[gx];
    if (!symbol) return false;
    return world.legend[symbol]?.type === 'tall_grass';
  }

  private lastCanvasWidth = 0;
  private lastCanvasHeight = 0;

  public resize(): void {
    if (this.isDisposed) return;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    if (width !== this.lastCanvasWidth || height !== this.lastCanvasHeight) {
      this.lastCanvasWidth = width;
      this.lastCanvasHeight = height;
      this.camera.aspect = width / height;
      this.camera.updateProjectionMatrix();
      this.applyCameraTransform();
      this.renderer.setSize(width, height);
    }
    this.renderer.render(this.scene, this.camera);
  }

  public dispose(): void {
    if (this.isDisposed) return;
    this.isDisposed = true;

    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }

    this.unbindPointerOrbitControls();
    this.animator.cancelActive();
    this.particles.dispose();
    this.trail.dispose();
    this.ambientVfx.dispose();
    if (this.horizonBackdrop) {
      this.scene.remove(this.horizonBackdrop.group);
      this.horizonBackdrop.dispose();
      this.horizonBackdrop = null;
    }
    this.resizeObserver.disconnect();
    this.occlusionTracks.clear();
    this.builtLevel = null;
    this.builtFree360Level = null;
    this.characterRig = null;

    if (this.envRenderTarget) {
      this.envRenderTarget.dispose();
      this.envRenderTarget = null;
    }
    if (this.pmremGenerator) {
      this.pmremGenerator.dispose();
      this.pmremGenerator = null;
    }

    disposeObjectTree(this.scene);
    this.renderer.dispose();

    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }

  private rebuildHorizonBackdrop(
    theme: LevelTheme,
    center: readonly [number, number, number],
    span: number,
  ): void {
    if (this.horizonBackdrop) {
      this.scene.remove(this.horizonBackdrop.group);
      this.horizonBackdrop.dispose();
      this.horizonBackdrop = null;
    }
    this.horizonBackdrop = buildHorizonBackdrop(theme, center, span, this.quality);
    this.scene.add(this.horizonBackdrop.group);
  }

  // ---------------------------------------------------------------------------
  // Iluminação, Sky Dome, Nuvens e EnvMap Procedural
  // ---------------------------------------------------------------------------

  private setupLights(): void {
    const hemiLight = new THREE.HemisphereLight('#ffffff', '#9dc88d', 0.96);
    hemiLight.position.set(0, 14, 0);
    this.scene.add(hemiLight);
    this.hemiLight = hemiLight;

    const sunLight = new THREE.DirectionalLight('#fff6e0', 1.35);
    sunLight.position.set(8, 14, 7);
    sunLight.castShadow = true;
    const shadowSize = this.quality === 'high' ? 1024 : 512;
    sunLight.shadow.mapSize.set(shadowSize, shadowSize);
    sunLight.shadow.camera.near = 1;
    sunLight.shadow.camera.far = 55;
    const frustum = 10;
    sunLight.shadow.camera.left = -frustum;
    sunLight.shadow.camera.right = frustum;
    sunLight.shadow.camera.top = frustum;
    sunLight.shadow.camera.bottom = -frustum;
    sunLight.shadow.bias = -0.0005;
    sunLight.shadow.normalBias = 0.03;
    this.scene.add(sunLight);
    this.scene.add(sunLight.target);
    this.sunLight = sunLight;

    // Rim Light (luz de recorte sem sombra) destacando silhueta do gatinho e itens
    const rimLight = new THREE.DirectionalLight('#b8e2ff', 0.42);
    rimLight.position.set(-9, 7, -8);
    rimLight.castShadow = false;
    this.scene.add(rimLight);
    this.scene.add(rimLight.target);
    this.rimLight = rimLight;

    // Estrelinhas no céu para fases com tema `night`
    const starCount = 110;
    const positions = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const theta = (i * 2.39996) % (Math.PI * 2);
      const radius = 20 + (i % 8) * 2.5;
      const height = 5 + ((i * 1.618) % 1) * 16;
      positions[i * 3] = Math.cos(theta) * radius;
      positions[i * 3 + 1] = height;
      positions[i * 3 + 2] = Math.sin(theta) * radius;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const starMat = new THREE.PointsMaterial({
      color: '#f1f5ff',
      size: 0.26,
      transparent: true,
      opacity: 0.88,
      fog: false,
    });
    this.nightStars = new THREE.Points(starGeo, starMat);
    this.nightStars.visible = false;
    this.scene.add(this.nightStars);
  }

  private setupSkyAndClouds(): void {
    const { mesh, uniforms } = createSkyDomeMesh();
    this.skyDome = mesh;
    this.skyUniforms = uniforms;
    this.scene.add(this.skyDome);

    this.cloudsGroup = new THREE.Group();
    this.cloudMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.95,
      transparent: true,
      opacity: 0.88,
      fog: false,
    });
    const puffGeo = new THREE.DodecahedronGeometry(1, 1);

    const cloudSeeds = [
      { x: -16, y: 11.5, z: -15, scale: 1.5, speed: 0.32 },
      { x: 4, y: 13.0, z: -19, scale: 1.9, speed: 0.22 },
      { x: 18, y: 10.8, z: -11, scale: 1.35, speed: 0.38 },
      { x: -18, y: 12.2, z: 12, scale: 1.6, speed: 0.26 },
      { x: 12, y: 13.8, z: 16, scale: 1.45, speed: 0.3 },
      { x: -3, y: 14.5, z: -24, scale: 2.1, speed: 0.18 },
    ];

    cloudSeeds.forEach((seed, idx) => {
      const cloud = new THREE.Group();
      const puffs: Array<[number, number, number, number, number, number]> = [
        [0, 0, 0, 1.3, 0.72, 0.95],
        [-0.95, -0.1, 0.12, 0.88, 0.56, 0.76],
        [0.92, -0.12, -0.08, 0.95, 0.58, 0.8],
        [0.18, 0.36, 0.05, 0.8, 0.52, 0.72],
      ];
      for (const [px, py, pz, sx, sy, sz] of puffs) {
        const puff = new THREE.Mesh(puffGeo, this.cloudMat);
        puff.position.set(px, py, pz);
        puff.scale.set(sx, sy, sz);
        cloud.add(puff);
      }
      cloud.position.set(seed.x, seed.y, seed.z);
      cloud.scale.setScalar(seed.scale);
      this.cloudsGroup.add(cloud);
      this.clouds.push({
        group: cloud,
        speed: seed.speed,
        baseY: seed.y,
        phase: idx * 1.15,
        limitX: 28,
      });
    });

    this.cloudsGroup.visible = this.quality === 'high';
    this.scene.add(this.cloudsGroup);
  }

  private rebuildEnvironmentMap(theme: LevelTheme): void {
    const preset = getSceneThemePreset(theme);
    if (this.envRenderTarget) {
      this.envRenderTarget.dispose();
      this.envRenderTarget = null;
    }
    if (this.quality !== 'high' || !this.pmremGenerator) {
      this.scene.environment = null;
      this.scene.environmentIntensity = 0;
      this.hemiLight.intensity = preset.hemiIntensity;
      return;
    }

    try {
      const envScene = new THREE.Scene();
      const envSky = createSkyDomeMesh();
      envSky.uniforms.uTopColor.value.set(preset.skyTopColor);
      envSky.uniforms.uHorizonColor.value.set(preset.skyHorizonColor);
      envSky.uniforms.uBottomColor.value.set(preset.skyBottomColor);
      envScene.add(envSky.mesh);

      const rt = this.pmremGenerator.fromScene(envScene, 0.04);
      this.envRenderTarget = rt;
      this.scene.environment = rt.texture;
      this.scene.environmentIntensity = preset.envIntensity;
      const highHemiScale = theme === 'night' ? 0.85 : 0.72;
      this.hemiLight.intensity = preset.hemiIntensity * highHemiScale;
      disposeObjectTree(envScene);
    } catch {
      this.scene.environment = null;
      this.scene.environmentIntensity = 0;
      this.hemiLight.intensity = preset.hemiIntensity;
    }
  }

  private applyThemeAtmosphere(
    theme: LevelTheme,
    center: readonly [number, number, number],
  ): void {
    const preset = getSceneThemePreset(theme);
    this.scene.background = new THREE.Color(preset.skyColor);
    this.scene.fog = new THREE.Fog(preset.fogColor, preset.fogNear, preset.fogFar);

    this.skyUniforms.uTopColor.value.set(preset.skyTopColor);
    this.skyUniforms.uHorizonColor.value.set(preset.skyHorizonColor);
    this.skyUniforms.uBottomColor.value.set(preset.skyBottomColor);
    this.skyDome.position.set(center[0], center[1], center[2]);

    this.hemiLight.color.set(preset.hemiSkyColor);
    this.hemiLight.groundColor.set(preset.hemiGroundColor);
    this.hemiLight.intensity = preset.hemiIntensity;

    this.sunLight.color.set(preset.sunColor);
    this.sunLight.intensity = preset.sunIntensity;

    this.rimLight.color.set(preset.rimColor);
    this.rimLight.intensity = preset.rimIntensity;

    this.cloudMat.color.set(preset.cloudColor);
    this.cloudMat.opacity = preset.cloudOpacity;
    this.cloudsGroup.visible = this.quality === 'high' && theme !== 'night';
    this.cloudsGroup.position.set(center[0], 0, center[2]);

    this.nightStars.visible = preset.showStars;
    this.nightStars.position.set(center[0], 0, center[2]);

    this.rebuildEnvironmentMap(theme);
  }

  private updateSunShadowBounds(
    center: readonly [number, number, number],
    span: number,
  ): void {
    const preset = getSceneThemePreset(this.currentTheme);
    const frustum = Math.max(8, span * 0.78);
    const distScale = Math.max(1, span / 12);
    const [dx, dy, dz] = preset.sunDirection;

    this.sunLight.target.position.set(center[0], center[1], center[2]);
    this.sunLight.position.set(
      center[0] + dx * distScale,
      center[1] + dy * distScale,
      center[2] + dz * distScale,
    );
    this.sunLight.shadow.camera.near = 1;
    this.sunLight.shadow.camera.far = Math.max(55, span * 4.5);
    this.sunLight.shadow.camera.left = -frustum;
    this.sunLight.shadow.camera.right = frustum;
    this.sunLight.shadow.camera.top = frustum;
    this.sunLight.shadow.camera.bottom = -frustum;
    this.sunLight.shadow.camera.updateProjectionMatrix();
    this.sunLight.target.updateMatrixWorld();

    // Rim Light sempre oposta ao sol para contornar o gatinho
    this.rimLight.target.position.set(center[0], center[1], center[2]);
    this.rimLight.position.set(
      center[0] - dx * distScale * 0.8,
      center[1] + dy * distScale * 0.55,
      center[2] - dz * distScale * 0.8,
    );
    this.rimLight.target.updateMatrixWorld();
  }

  // ---------------------------------------------------------------------------
  // Smart Auto-Occlusion X-Ray Fade (Observação B)
  // ---------------------------------------------------------------------------

  private registerOccludables(occludables: readonly THREE.Object3D[]): void {
    this.occlusionTracks.clear();
    for (const rootObj of occludables) {
      this.occlusionTracks.set(rootObj, {
        object: rootObj,
        materials: [],
        currentOpacity: 1,
        targetOpacity: 1,
        cloned: false,
      });
    }
  }

  private ensureClonedOcclusionMaterials(track: OcclusionTrack): void {
    if (track.cloned) return;
    track.cloned = true;
    track.object.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) return;
      if (child.userData.isContactShadow) return;
      if (Array.isArray(child.material)) {
        const clonedMats = child.material.map((m) => {
          if (m instanceof THREE.MeshStandardMaterial) {
            const c = m.clone();
            track.materials.push({
              material: c,
              originalOpacity: m.opacity,
              originalTransparent: m.transparent,
              originalDepthWrite: m.depthWrite,
            });
            return c;
          }
          return m;
        });
        child.material = clonedMats;
      } else if (child.material instanceof THREE.MeshStandardMaterial) {
        const cloned = child.material.clone();
        track.materials.push({
          material: cloned,
          originalOpacity: child.material.opacity,
          originalTransparent: child.material.transparent,
          originalDepthWrite: child.material.depthWrite,
        });
        child.material = cloned;
      }
    });
  }

  private updateAutoOcclusionFade(dt: number): void {
    if (!this.characterRig || this.occlusionTracks.size === 0) return;

    this.occlusionFrameCounter += 1;
    const checkEvery = this.quality === 'high' ? 1 : 2;
    if (this.occlusionFrameCounter % checkEvery === 0) {
      for (const track of this.occlusionTracks.values()) {
        track.targetOpacity = 1;
      }

      this.tmpRayOrigin.copy(this.camera.position);
      this.tmpCatCenter.set(
        this.characterRig.root.position.x,
        this.characterRig.root.position.y + 0.32,
        this.characterRig.root.position.z,
      );
      this.tmpRayDir.subVectors(this.tmpCatCenter, this.tmpRayOrigin);
      const distToCat = this.tmpRayDir.length();

      if (distToCat > 0.6) {
        this.tmpRayDir.divideScalar(distToCat);
        this.raycaster.set(this.tmpRayOrigin, this.tmpRayDir);
        this.raycaster.near = 0.2;
        this.raycaster.far = Math.max(0.3, distToCat - 0.35);

        const occludableList =
          this.builtLevel?.occludables ?? this.builtFree360Level?.occludables ?? [];
        if (occludableList.length > 0) {
          const hits = this.raycaster.intersectObjects(occludableList, true);
          for (const hit of hits) {
            const root = hit.object.userData.occludableRoot as THREE.Object3D | undefined;
            if (!root) continue;
            const track = this.occlusionTracks.get(root);
            if (track) {
              track.targetOpacity = 0.26;
            }
          }
        }
      }
    }

    const fadeLerp = 1 - Math.exp(-12 * dt);
    for (const track of this.occlusionTracks.values()) {
      if (track.targetOpacity < 0.99 && !track.cloned) {
        this.ensureClonedOcclusionMaterials(track);
      }
      if (!track.cloned) continue;

      const delta = track.targetOpacity - track.currentOpacity;
      if (Math.abs(delta) < 0.005) {
        track.currentOpacity = track.targetOpacity;
      } else {
        track.currentOpacity += delta * fadeLerp;
      }

      const isFaded = track.currentOpacity < 0.98;
      for (const entry of track.materials) {
        entry.material.transparent = isFaded || entry.originalTransparent;
        entry.material.opacity = isFaded
          ? entry.originalOpacity * track.currentOpacity
          : entry.originalOpacity;
        entry.material.depthWrite = isFaded ? false : entry.originalDepthWrite;
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Controles de Arraste Livre + Zoom no Canvas 3D (Observação B)
  // ---------------------------------------------------------------------------

  private readonly onPointerDown = (e: PointerEvent): void => {
    if (this.cameraViewMode !== 'isometric') return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    this.isPointerDragging = true;
    this.activePointerId = e.pointerId;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    this.renderer.domElement.style.cursor = 'grabbing';
    try {
      this.renderer.domElement.setPointerCapture(e.pointerId);
    } catch {
      // Ignora em navegadores/mocks sem pointer capture
    }
  };

  private readonly onPointerMove = (e: PointerEvent): void => {
    if (!this.isPointerDragging || this.activePointerId !== e.pointerId) return;
    const dx = e.clientX - this.lastPointerX;
    const dy = e.clientY - this.lastPointerY;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;

    this.targetOrbitRad += dx * 0.0085;
    this.targetPitchRad = Math.max(
      MIN_PITCH_RAD,
      Math.min(MAX_PITCH_RAD, this.targetPitchRad + dy * 0.0065),
    );
  };

  private readonly onPointerUpOrCancel = (e: PointerEvent): void => {
    if (this.activePointerId !== e.pointerId) return;
    this.isPointerDragging = false;
    this.activePointerId = null;
    this.renderer.domElement.style.cursor = this.cameraViewMode === 'isometric' ? 'grab' : 'default';
    try {
      this.renderer.domElement.releasePointerCapture(e.pointerId);
    } catch {
      // Ignora
    }
  };

  private readonly onWheel = (e: WheelEvent): void => {
    if (this.cameraViewMode !== 'isometric') return;
    e.preventDefault();
    const zoomDelta = Math.sign(e.deltaY) * 0.09;
    this.targetZoomScale = Math.max(
      MIN_ZOOM,
      Math.min(MAX_ZOOM, this.targetZoomScale + zoomDelta),
    );
  };

  private bindPointerOrbitControls(): void {
    const el = this.renderer.domElement;
    el.style.cursor = 'grab';
    el.addEventListener('pointerdown', this.onPointerDown);
    el.addEventListener('pointermove', this.onPointerMove);
    el.addEventListener('pointerup', this.onPointerUpOrCancel);
    el.addEventListener('pointercancel', this.onPointerUpOrCancel);
    el.addEventListener('wheel', this.onWheel, { passive: false });
  }

  private unbindPointerOrbitControls(): void {
    const el = this.renderer.domElement;
    el.removeEventListener('pointerdown', this.onPointerDown);
    el.removeEventListener('pointermove', this.onPointerMove);
    el.removeEventListener('pointerup', this.onPointerUpOrCancel);
    el.removeEventListener('pointercancel', this.onPointerUpOrCancel);
    el.removeEventListener('wheel', this.onWheel);
  }

  // ---------------------------------------------------------------------------
  // Câmera & Loop Principal
  // ---------------------------------------------------------------------------

  private getCurrentRigPose(): Pose3D {
    if (!this.characterRig) {
      return { x: 0, y: 0, z: 0, yawDeg: 0 };
    }
    const { position, rotation } = this.characterRig.root;
    const yawDeg = (((-rotation.y * 180) / Math.PI) % 360 + 360) % 360;
    return { x: position.x, y: position.y, z: position.z, yawDeg };
  }

  private snapThirdPersonCamera(): void {
    if (!this.characterRig) return;
    const tf = computeThirdPersonCamera(this.getCurrentRigPose(), this.camera.aspect);
    this.camera.position.set(tf.position[0], tf.position[1], tf.position[2]);
    this.followLookAt.set(tf.lookAt[0], tf.lookAt[1], tf.lookAt[2]);
    this.camera.lookAt(this.followLookAt);
  }

  private updateThirdPersonFollow(dt: number): void {
    if (!this.characterRig) return;
    const tf = computeThirdPersonCamera(this.getCurrentRigPose(), this.camera.aspect);
    const lerpFactor = 1 - Math.exp(-8 * dt);
    this.tmpCamTarget.set(tf.position[0], tf.position[1], tf.position[2]);
    this.tmpLookTarget.set(tf.lookAt[0], tf.lookAt[1], tf.lookAt[2]);
    this.camera.position.lerp(this.tmpCamTarget, lerpFactor);
    this.followLookAt.lerp(this.tmpLookTarget, lerpFactor);
    this.applyCameraShakeOffset(this.followLookAt);
  }

  private applyCameraShakeOffset(lookAtTarget: THREE.Vector3): void {
    if (this.shakeTimeLeft > 0) {
      const decay = this.shakeTimeLeft / this.shakeDuration;
      const amp = this.shakeIntensity * decay;
      this.tmpShakeOffset.set(
        (Math.sin(this.elapsedSeconds * 65) + Math.cos(this.elapsedSeconds * 43)) * 0.5 * amp,
        Math.sin(this.elapsedSeconds * 57) * 0.4 * amp,
        Math.cos(this.elapsedSeconds * 51) * 0.5 * amp,
      );
      this.camera.position.add(this.tmpShakeOffset);
      this.camera.lookAt(
        lookAtTarget.x + this.tmpShakeOffset.x * 0.35,
        lookAtTarget.y + this.tmpShakeOffset.y * 0.35,
        lookAtTarget.z + this.tmpShakeOffset.z * 0.35,
      );
      return;
    }
    this.camera.lookAt(lookAtTarget);
  }

  private applyCameraTransform(): void {
    if (this.cameraViewMode === 'third_person' && this.characterRig) {
      this.snapThirdPersonCamera();
      return;
    }

    if (this.cameraViewMode === 'top_down' && this.builtFree360Level) {
      const tf = computeTopDownPeekCamera(
        this.builtFree360Level.center,
        this.builtFree360Level.span,
        this.camera.aspect,
      );
      this.camera.position.set(tf.position[0], tf.position[1], tf.position[2]);
      this.tmpLookTarget.set(tf.lookAt[0], tf.lookAt[1], tf.lookAt[2]);
      this.applyCameraShakeOffset(this.tmpLookTarget);
      return;
    }

    const distanceScale = computeAspectDistanceScale(this.camera.aspect);
    const [cx, cy, cz] = computeSphericalOrbitCameraPosition(
      this.orbitState.target,
      this.orbitState.baseOffset,
      this.currentOrbitRad,
      this.currentPitchRad,
      distanceScale,
      this.currentZoomScale,
    );
    this.camera.position.set(cx, cy, cz);
    this.tmpLookTarget.set(
      this.orbitState.target[0],
      this.orbitState.target[1],
      this.orbitState.target[2],
    );
    this.applyCameraShakeOffset(this.tmpLookTarget);
  }

  private animatePuddleRipples(ripples: readonly PuddleRippleEffect[], t: number): void {
    for (const ripple of ripples) {
      const cycle = (t * 0.65 + ripple.phaseOffset) % 1;
      const ringMat = ripple.ring.material as THREE.MeshBasicMaterial;
      ripple.droplet.visible = false;
      ripple.ring.visible = true;
      const scale = 0.18 + cycle * 0.85;
      ripple.ring.scale.set(scale, scale, 1);
      ringMat.opacity = Math.sin(cycle * Math.PI) * 0.55;
    }
  }

  private startLoop(): void {
    const tick = (now: number) => {
      if (this.isDisposed) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - this.lastFrameTime) / 1000));
      this.lastFrameTime = now;
      this.elapsedSeconds += dt;

      if (this.shakeTimeLeft > 0) {
        this.shakeTimeLeft = Math.max(0, this.shakeTimeLeft - dt);
        if (this.shakeTimeLeft === 0) {
          this.shakeIntensity = 0;
        }
      }

      if (this.cameraViewMode === 'third_person') {
        this.updateThirdPersonFollow(dt);
      } else if (this.cameraViewMode === 'isometric') {
        const lerpFactor = 1 - Math.exp(-10 * dt);
        const orbitDiff = this.targetOrbitRad - this.currentOrbitRad;
        const pitchDiff = this.targetPitchRad - this.currentPitchRad;
        const zoomDiff = this.targetZoomScale - this.currentZoomScale;
        const needsUpdate =
          Math.abs(orbitDiff) > 0.0008 ||
          Math.abs(pitchDiff) > 0.0008 ||
          Math.abs(zoomDiff) > 0.0008 ||
          this.shakeTimeLeft > 0;

        if (needsUpdate) {
          this.currentOrbitRad =
            Math.abs(orbitDiff) > 0.0008 ? this.currentOrbitRad + orbitDiff * lerpFactor : this.targetOrbitRad;
          this.currentPitchRad =
            Math.abs(pitchDiff) > 0.0008 ? this.currentPitchRad + pitchDiff * lerpFactor : this.targetPitchRad;
          this.currentZoomScale =
            Math.abs(zoomDiff) > 0.0008 ? this.currentZoomScale + zoomDiff * lerpFactor : this.targetZoomScale;
          this.applyCameraTransform();
        }
      } else if (this.shakeTimeLeft > 0) {
        this.applyCameraTransform();
      }

      this.animator.update(dt);
      this.particles.update(dt);
      this.updateAutoOcclusionFade(dt);

      const t = this.elapsedSeconds;
      this.horizonBackdrop?.update(t, dt);
      this.ambientVfx.update(t, dt);

      if (this.characterRig) {
        if (this.animator.isAnimating()) {
          if (this.currentSpeedMultiplier >= 0.95) {
            this.turboSparkCooldown -= dt;
            if (this.turboSparkCooldown <= 0) {
              this.turboSparkCooldown = 0.06;
              const p = this.getCurrentRigPose();
              this.ambientVfx.spawnTurboSpark(p.x, p.y, p.z, p.yawDeg);
            }
          }
        } else {
          this.characterRig.updateIdle(this.elapsedSeconds, dt);
        }
      }

      if (this.nightStars.visible) {
        this.nightStars.rotation.y = t * 0.015;
      }

      if (this.cloudsGroup.visible) {
        for (const cloud of this.clouds) {
          cloud.group.position.x += cloud.speed * dt;
          if (cloud.group.position.x > cloud.limitX) {
            cloud.group.position.x = -cloud.limitX;
          }
          cloud.group.position.y = cloud.baseY + Math.sin(t * 0.45 + cloud.phase) * 0.25;
        }
      }

      if (this.builtFree360Level) {
        for (const u of this.builtFree360Level.shaderTimeUniforms) {
          u.value = t;
        }
        for (const canopy of this.builtFree360Level.windCanopies) {
          canopy.object.rotation.z = Math.sin(t * 0.95 + canopy.phase) * canopy.strength;
          canopy.object.rotation.x = Math.cos(t * 0.72 + canopy.phase) * canopy.strength * 0.55;
        }
        for (const flag of this.builtFree360Level.windFlags) {
          flag.mesh.rotation.y = Math.sin(t * 3.4 + flag.phase) * 0.18;
          flag.mesh.rotation.z = Math.cos(t * 2.5 + flag.phase) * 0.06;
        }
        for (const item of this.builtFree360Level.collectibles.values()) {
          if (!item.visible) continue;
          const baseY = typeof item.userData.baseY === 'number' ? item.userData.baseY : 0.34;
          const floatPhase = typeof item.userData.floatPhase === 'number' ? item.userData.floatPhase : 0;
          item.position.y = baseY + Math.sin(t * 2.6 + floatPhase) * 0.06;
          item.rotation.y += dt * 1.6;
        }
        this.animatePuddleRipples(this.builtFree360Level.puddleRipples, t);

        const beacon = this.builtFree360Level.goalBeacon;
        const beaconBaseY =
          typeof beacon.userData.baseY === 'number' ? beacon.userData.baseY : 0.65;
        beacon.position.y = beaconBaseY + Math.sin(t * 3.1) * 0.07;
        beacon.rotation.y += dt * 1.4;
      }

      if (this.builtLevel) {
        for (const u of this.builtLevel.shaderTimeUniforms) {
          u.value = t;
        }
        for (const canopy of this.builtLevel.windCanopies) {
          canopy.object.rotation.z = Math.sin(t * 0.95 + canopy.phase) * canopy.strength;
          canopy.object.rotation.x = Math.cos(t * 0.72 + canopy.phase) * canopy.strength * 0.55;
        }
        for (const flag of this.builtLevel.windFlags) {
          flag.mesh.rotation.y = Math.sin(t * 3.4 + flag.phase) * 0.18;
          flag.mesh.rotation.z = Math.cos(t * 2.5 + flag.phase) * 0.06;
        }
        for (let i = 0; i < this.builtLevel.conduitMaterials.length; i++) {
          const mat = this.builtLevel.conduitMaterials[i];
          if (mat) {
            mat.emissiveIntensity = 0.45 + (Math.sin(t * 4.2 + i * 0.9) + 1) * 0.35;
          }
        }

        for (const item of this.builtLevel.collectibles.values()) {
          if (!item.visible) continue;
          const baseY = typeof item.userData.baseY === 'number' ? item.userData.baseY : 0.34;
          const floatPhase = typeof item.userData.floatPhase === 'number' ? item.userData.floatPhase : 0;
          item.position.y = baseY + Math.sin(t * 2.6 + floatPhase) * 0.06;
          item.rotation.y += dt * 1.6;
        }

        // 1. Ondulação fallback apenas para blocos de água legados (água shader anima em GPU)
        for (const water of this.builtLevel.waterMeshes) {
          if (water.userData.isShaderWater) continue;
          const baseY = typeof water.userData.baseY === 'number' ? water.userData.baseY : -0.22;
          const phase =
            typeof water.userData.phaseOffset === 'number' ? water.userData.phaseOffset : 0;
          water.position.y = baseY + Math.sin(t * 2.1 + phase) * 0.024;
          water.rotation.x = Math.sin(t * 1.7 + phase) * 0.011;
          water.rotation.z = Math.cos(t * 1.5 + phase) * 0.011;
        }

        // 2. Ondas expansivas suaves nas poças
        this.animatePuddleRipples(this.builtLevel.puddleRipples, t);

        // 3. Grama legada (se houver)
        for (const tuft of this.builtLevel.grassTufts) {
          tuft.group.rotation.z = Math.sin(t * 2.3 + tuft.phaseOffset) * 0.14;
          tuft.group.rotation.x = Math.cos(t * 1.7 + tuft.phaseOffset) * 0.06;
        }

        // 4. Respiração, latido e rabinho dos cães de guarda
        for (const dogRig of this.builtLevel.guardDogs.values()) {
          dogRig.updateIdle(t);
        }

        const beacon = this.builtLevel.goalBeacon;
        const beaconBaseY =
          typeof beacon.userData.baseY === 'number' ? beacon.userData.baseY : 0.55;
        beacon.position.y = beaconBaseY + Math.sin(t * 3.1) * 0.07;
        beacon.rotation.y += dt * 1.4;
      }

      this.renderer.render(this.scene, this.camera);
      this.rafId = requestAnimationFrame(tick);
    };

    this.rafId = requestAnimationFrame(tick);
  }
}
