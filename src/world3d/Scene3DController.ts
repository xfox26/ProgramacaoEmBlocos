import * as THREE from 'three';
import type {
  CameraConfig,
  DynamicWorldSnapshot,
  GridLevelDefinition,
  IAnimationPlayer,
  LevelTheme,
  Pose3D,
  SimulationOutcome,
} from '../types';
import { Animator3D, shortestAngleDeltaDeg } from './Animator3D';
import { CharacterRig } from './CharacterRig';
import { type BuiltGridLevel, buildGridLevel3D } from './LevelBuilder3D';
import { ParticleEffects } from './ParticleEffects';
import {
  type CameraOrbitState,
  computeAspectDistanceScale,
  computeOrbitCameraPosition,
  createOrbitState,
  quarterTurnsToRadians,
} from './cameraRig';
import {
  getStartPoseFromGrid,
  getTileHeightAt,
  gridToWorldPosition,
} from './gridCoordinates';
import { getSceneThemePreset } from './themePresets';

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

/**
 * Controlador puro Three.js (zero dependência de React).
 * Implementa IAnimationPlayer para ser conduzido pelo ExecutionEngine (Etapa 3).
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
  private hemiLight!: THREE.HemisphereLight;
  private sunLight!: THREE.DirectionalLight;
  private nightStars!: THREE.Points;

  private orbitState: CameraOrbitState;
  private currentOrbitRad = 0;
  private targetOrbitRad = 0;
  private rafId: number | null = null;
  private lastFrameTime = 0;
  private elapsedSeconds = 0;
  private isDisposed = false;
  private builtLevel: BuiltGridLevel | null = null;
  private currentGridLevel: GridLevelDefinition | null = null;
  private characterRig: CharacterRig | null = null;

  constructor(container: HTMLElement) {
    this.container = container;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#dff2ff');
    this.scene.fog = new THREE.Fog('#dff2ff', 22, 55);

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);

    this.camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 120);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';

    container.appendChild(this.renderer.domElement);

    this.setupLights();

    this.levelRoot = new THREE.Group();
    this.scene.add(this.levelRoot);

    this.animator = new Animator3D();
    this.particles = new ParticleEffects(this.scene);

    this.orbitState = createOrbitState([0, 0, 0]);
    this.applyCameraTransform();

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
    const built = buildGridLevel3D(level);
    this.builtLevel = built;
    this.levelRoot.add(built.root);

    const rig = new CharacterRig();
    rig.setPose(getStartPoseFromGrid(level.world));
    this.characterRig = rig;
    this.levelRoot.add(rig.root);

    if (initialSnapshot) {
      this.applyDynamicSnapshot(initialSnapshot);
    }

    this.applyThemeAtmosphere(level.theme, built.center);
    this.updateSunShadowBounds(built.center, level);
    this.setCameraFocus(built.center, level.camera);
  }

  public setCollectibleVisible(id: string, visible: boolean): void {
    const mesh = this.builtLevel?.collectibles.get(id);
    if (mesh) {
      mesh.visible = visible;
    }
  }

  public resetCollectibles(visibleIds: string[]): void {
    if (!this.builtLevel) return;
    const allowed = new Set(visibleIds);
    for (const [id, mesh] of this.builtLevel.collectibles.entries()) {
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
    this.applyCameraTransform();
  }

  /**
   * Gira a câmera 90° no sentido anti-horário ao redor do centro da fase (ADR-004).
   */
  public rotateCameraLeft(): void {
    if (this.isDisposed) return;
    this.orbitState.quarterTurns -= 1;
    this.targetOrbitRad = quarterTurnsToRadians(this.orbitState.quarterTurns);
  }

  /**
   * Gira a câmera 90° no sentido horário ao redor do centro da fase (ADR-004).
   */
  public rotateCameraRight(): void {
    if (this.isDisposed) return;
    this.orbitState.quarterTurns += 1;
    this.targetOrbitRad = quarterTurnsToRadians(this.orbitState.quarterTurns);
  }

  /**
   * Restaura suavemente a câmera para o ângulo isométrico inicial da fase.
   */
  public resetCameraOrbit(): void {
    if (this.isDisposed) return;
    this.orbitState.quarterTurns = 0;
    this.targetOrbitRad = 0;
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

    return this.animator.playAction(
      this.characterRig,
      outcome,
      speedMultiplier,
      signal,
      this.particles,
      {
        onCollectItem: (itemId) => {
          this.setCollectibleVisible(itemId, false);
        },
        onDropItem: (zoneId) => {
          this.setDropZoneFilled(zoneId, true);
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
          );
        },
      },
    );
  }

  /**
   * Reproduz a animação de vitória com confetes (IAnimationPlayer).
   */
  public playVictory(signal: AbortSignal): Promise<void> {
    if (this.isDisposed || !this.characterRig) {
      return Promise.resolve();
    }
    return this.animator.playVictory(this.characterRig, signal, this.particles);
  }

  /**
   * Restaura instantaneamente o personagem, partículas e coletáveis ao estado inicial (IAnimationPlayer).
   */
  public resetToPose(
    pose: Pose3D,
    collectibleIds: string[],
    snapshot?: DynamicWorldSnapshot,
  ): void {
    if (this.isDisposed) return;
    this.animator.cancelActive();
    this.particles.clear();
    if (this.characterRig) {
      this.characterRig.setCarriedItem(null);
      this.characterRig.setHiding(Boolean(snapshot?.isHiding));
      this.characterRig.resetPoseTransforms();
      this.characterRig.setPose(pose);
    }
    this.resetCollectibles(collectibleIds);
    this.resetDropZones();
    if (snapshot) {
      this.applyDynamicSnapshot(snapshot);
    }
    this.renderer.render(this.scene, this.camera);
  }

  public clearLevelRoot(): void {
    this.animator.cancelActive();
    this.particles.clear();
    this.builtLevel = null;
    this.currentGridLevel = null;
    this.characterRig = null;
    while (this.levelRoot.children.length > 0) {
      const child = this.levelRoot.children[0];
      if (!child) break;
      this.levelRoot.remove(child);
      disposeObjectTree(child);
    }
  }

  private applyDynamicWorldStep(
    snapshot: DynamicWorldSnapshot,
    progress: number,
    spottedDogIds: readonly string[],
    isEnd: boolean,
    startBoxPositions: Map<string, THREE.Vector3>,
    startDogPoses: Map<string, Pose3D>,
    startGateOpen: Map<string, boolean>,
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
      const openProgress = wasOpen === gateState.open ? (gateState.open ? 1 : 0) : gateState.open ? progress : 1 - progress;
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

    this.animator.cancelActive();
    this.particles.dispose();
    this.resizeObserver.disconnect();
    this.builtLevel = null;
    this.characterRig = null;
    disposeObjectTree(this.scene);
    this.renderer.dispose();

    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }

  private setupLights(): void {
    const hemiLight = new THREE.HemisphereLight('#ffffff', '#9dc88d', 0.96);
    hemiLight.position.set(0, 14, 0);
    this.scene.add(hemiLight);
    this.hemiLight = hemiLight;

    const sunLight = new THREE.DirectionalLight('#fff6e0', 1.35);
    sunLight.position.set(8, 14, 7);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.set(1024, 1024);
    sunLight.shadow.camera.near = 1;
    sunLight.shadow.camera.far = 45;
    const frustum = 10;
    sunLight.shadow.camera.left = -frustum;
    sunLight.shadow.camera.right = frustum;
    sunLight.shadow.camera.top = frustum;
    sunLight.shadow.camera.bottom = -frustum;
    sunLight.shadow.bias = -0.0005;
    this.scene.add(sunLight);
    this.scene.add(sunLight.target);
    this.sunLight = sunLight;

    // Estrelinhas discretas no céu para fases com tema `night` (V-01 / ADR-017)
    const starCount = 90;
    const positions = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const theta = ((i * 2.39996) % (Math.PI * 2));
      const radius = 16 + (i % 7) * 2.2;
      const height = 4 + ((i * 1.618) % 1) * 14;
      positions[i * 3] = Math.cos(theta) * radius;
      positions[i * 3 + 1] = height;
      positions[i * 3 + 2] = Math.sin(theta) * radius;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const starMat = new THREE.PointsMaterial({
      color: '#f1f5ff',
      size: 0.24,
      transparent: true,
      opacity: 0.85,
      fog: false,
    });
    this.nightStars = new THREE.Points(starGeo, starMat);
    this.nightStars.visible = false;
    this.scene.add(this.nightStars);
  }

  private applyThemeAtmosphere(
    theme: LevelTheme,
    center: readonly [number, number, number],
  ): void {
    const preset = getSceneThemePreset(theme);
    this.scene.background = new THREE.Color(preset.skyColor);
    this.scene.fog = new THREE.Fog(preset.fogColor, preset.fogNear, preset.fogFar);

    this.hemiLight.color.set(preset.hemiSkyColor);
    this.hemiLight.groundColor.set(preset.hemiGroundColor);
    this.hemiLight.intensity = preset.hemiIntensity;

    this.sunLight.color.set(preset.sunColor);
    this.sunLight.intensity = preset.sunIntensity;

    this.nightStars.visible = preset.showStars;
    this.nightStars.position.set(center[0], 0, center[2]);
  }

  private updateSunShadowBounds(
    center: readonly [number, number, number],
    level: GridLevelDefinition,
  ): void {
    const rows = level.world.map.length;
    const cols = level.world.map.reduce((max, row) => Math.max(max, row.length), 0);
    const span = Math.max(rows, cols) * level.world.tileSize;
    const frustum = Math.max(8, span * 0.78);

    this.sunLight.target.position.set(center[0], center[1], center[2]);
    this.sunLight.position.set(center[0] + 8, center[1] + 14, center[2] + 7);
    this.sunLight.shadow.camera.left = -frustum;
    this.sunLight.shadow.camera.right = frustum;
    this.sunLight.shadow.camera.top = frustum;
    this.sunLight.shadow.camera.bottom = -frustum;
    this.sunLight.shadow.camera.updateProjectionMatrix();
    this.sunLight.target.updateMatrixWorld();
  }

  private applyCameraTransform(): void {
    const distanceScale = computeAspectDistanceScale(this.camera.aspect);
    const [cx, cy, cz] = computeOrbitCameraPosition(
      this.orbitState.target,
      this.orbitState.baseOffset,
      this.currentOrbitRad,
      distanceScale,
    );
    this.camera.position.set(cx, cy, cz);
    this.camera.lookAt(
      this.orbitState.target[0],
      this.orbitState.target[1],
      this.orbitState.target[2],
    );
  }

  private startLoop(): void {
    const tick = (now: number) => {
      if (this.isDisposed) return;
      const dt = Math.min(0.05, (now - this.lastFrameTime) / 1000);
      this.lastFrameTime = now;
      this.elapsedSeconds += dt;

      const diff = this.targetOrbitRad - this.currentOrbitRad;
      if (Math.abs(diff) > 0.001) {
        const lerpFactor = 1 - Math.exp(-10 * dt);
        this.currentOrbitRad += diff * lerpFactor;
        this.applyCameraTransform();
      } else if (this.currentOrbitRad !== this.targetOrbitRad) {
        this.currentOrbitRad = this.targetOrbitRad;
        this.applyCameraTransform();
      }

      this.animator.update(dt);
      this.particles.update(dt);

      if (this.characterRig && !this.animator.isAnimating()) {
        this.characterRig.updateIdle(this.elapsedSeconds);
      }

      if (this.nightStars.visible) {
        this.nightStars.rotation.y = this.elapsedSeconds * 0.015;
      }

      if (this.builtLevel) {
        const t = this.elapsedSeconds;

        for (const item of this.builtLevel.collectibles.values()) {
          if (!item.visible) continue;
          const baseY = typeof item.userData.baseY === 'number' ? item.userData.baseY : 0.34;
          item.position.y = baseY + Math.sin(t * 2.6) * 0.06;
          item.rotation.y += dt * 1.6;
        }

        // 1. Ondulação suave e contínua nos blocos de água (sem abrir frestas — V-02)
        for (const water of this.builtLevel.waterMeshes) {
          const baseY = typeof water.userData.baseY === 'number' ? water.userData.baseY : -0.22;
          const phase =
            typeof water.userData.phaseOffset === 'number' ? water.userData.phaseOffset : 0;
          water.position.y = baseY + Math.sin(t * 2.1 + phase) * 0.024;
          water.rotation.x = Math.sin(t * 1.7 + phase) * 0.011;
          water.rotation.z = Math.cos(t * 1.5 + phase) * 0.011;
        }

        // 2. Gotas caindo e ondas expansivas leves nas poças
        for (const ripple of this.builtLevel.puddleRipples) {
          const cycle = (t * 0.75 + ripple.phaseOffset) % 1;
          const ringMat = ripple.ring.material as THREE.MeshBasicMaterial;
          if (cycle < 0.25) {
            const dropProgress = cycle / 0.25;
            ripple.droplet.visible = true;
            ripple.droplet.position.y = 0.46 - dropProgress * dropProgress * 0.41;
            ripple.ring.visible = false;
          } else {
            const waveProgress = (cycle - 0.25) / 0.75;
            ripple.droplet.visible = false;
            ripple.ring.visible = true;
            const scale = 0.15 + waveProgress * 0.85;
            ripple.ring.scale.set(scale, scale, 1);
            ringMat.opacity = (1 - waveProgress) * 0.65;
          }
        }

        // 3. Grama pequena ondulando ao vento nos blocos de grama
        for (const tuft of this.builtLevel.grassTufts) {
          tuft.group.rotation.z = Math.sin(t * 2.3 + tuft.phaseOffset) * 0.14;
          tuft.group.rotation.x = Math.cos(t * 1.7 + tuft.phaseOffset) * 0.06;
        }

        // 4. Respiração e rabinho dos cães de guarda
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
