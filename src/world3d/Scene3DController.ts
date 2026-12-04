import * as THREE from 'three';
import type { CameraConfig, GridLevelDefinition } from '../types';
import { type BuiltGridLevel, buildGridLevel3D } from './LevelBuilder3D';
import {
  type CameraOrbitState,
  computeOrbitCameraPosition,
  createOrbitState,
  quarterTurnsToRadians,
} from './cameraRig';

function disposeObjectTree(root: THREE.Object3D): void {
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.geometry.dispose();
      const materials = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const material of materials) {
        material.dispose();
      }
    }
  });
}

/**
 * Controlador puro Three.js (zero dependência de React).
 * Gerencia renderer, luzes, sombras, câmera isométrica com giro de 90°, ResizeObserver e dispose().
 */
export class Scene3DController {
  private readonly container: HTMLElement;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly levelRoot: THREE.Group;
  private readonly resizeObserver: ResizeObserver;

  private orbitState: CameraOrbitState;
  private currentOrbitRad = 0;
  private targetOrbitRad = 0;
  private rafId: number | null = null;
  private lastFrameTime = 0;
  private elapsedSeconds = 0;
  private isDisposed = false;
  private builtLevel: BuiltGridLevel | null = null;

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

  /**
   * Constrói e carrega uma fase em grade a partir do JSON (LevelDefinition).
   */
  public loadGridLevel(level: GridLevelDefinition): void {
    if (this.isDisposed) return;
    this.clearLevelRoot();
    const built = buildGridLevel3D(level);
    this.builtLevel = built;
    this.levelRoot.add(built.root);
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

  public clearLevelRoot(): void {
    this.builtLevel = null;
    while (this.levelRoot.children.length > 0) {
      const child = this.levelRoot.children[0];
      if (!child) break;
      this.levelRoot.remove(child);
      disposeObjectTree(child);
    }
  }

  public resize(): void {
    if (this.isDisposed) return;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  }

  public dispose(): void {
    if (this.isDisposed) return;
    this.isDisposed = true;

    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }

    this.resizeObserver.disconnect();
    this.builtLevel = null;
    disposeObjectTree(this.scene);
    this.renderer.dispose();

    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }

  private setupLights(): void {
    const hemiLight = new THREE.HemisphereLight('#ffffff', '#9dc88d', 0.95);
    hemiLight.position.set(0, 14, 0);
    this.scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight('#fff6e0', 1.35);
    sunLight.position.set(8, 14, 7);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.set(1024, 1024);
    sunLight.shadow.camera.near = 1;
    sunLight.shadow.camera.far = 40;
    const frustum = 10;
    sunLight.shadow.camera.left = -frustum;
    sunLight.shadow.camera.right = frustum;
    sunLight.shadow.camera.top = frustum;
    sunLight.shadow.camera.bottom = -frustum;
    sunLight.shadow.bias = -0.0005;
    this.scene.add(sunLight);
  }

  private applyCameraTransform(): void {
    const [cx, cy, cz] = computeOrbitCameraPosition(
      this.orbitState.target,
      this.orbitState.baseOffset,
      this.currentOrbitRad,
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

      if (this.builtLevel) {
        for (const item of this.builtLevel.collectibles.values()) {
          if (!item.visible) continue;
          const baseY = typeof item.userData.baseY === 'number' ? item.userData.baseY : 0.34;
          item.position.y = baseY + Math.sin(this.elapsedSeconds * 2.6) * 0.06;
          item.rotation.y += dt * 1.6;
        }

        const beacon = this.builtLevel.goalBeacon;
        const beaconBaseY =
          typeof beacon.userData.baseY === 'number' ? beacon.userData.baseY : 0.55;
        beacon.position.y = beaconBaseY + Math.sin(this.elapsedSeconds * 3.1) * 0.07;
        beacon.rotation.y += dt * 1.4;
      }

      this.renderer.render(this.scene, this.camera);
      this.rafId = requestAnimationFrame(tick);
    };

    this.rafId = requestAnimationFrame(tick);
  }
}
