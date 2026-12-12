import * as THREE from 'three';
import type { GraphicsQuality, LevelTheme } from '../types';
import { yawDegToThreeRotationY } from './gridCoordinates';

const MAX_AMBIENT_POOL = 22;
const LOW_AMBIENT_POOL = 10;
const PAW_PRINT_POOL_SIZE = 18;
const PAW_PRINT_LIFETIME_SEC = 3.5;
const TURBO_SPARK_POOL_SIZE = 14;
const TURBO_SPARK_LIFETIME_SEC = 0.34;

interface AmbientParticleSlot {
  mesh: THREE.Mesh;
  material: THREE.MeshBasicMaterial;
  seedAngle: number;
  seedRadiusFrac: number;
  baseY: number;
  fallSpeed: number;
  swirlSpeed: number;
  swirlRadius: number;
  phase: number;
  pulseFreq: number;
  baseScale: number;
  spinSpeed: number;
}

interface PawPrintSlot {
  mesh: THREE.Mesh;
  material: THREE.MeshBasicMaterial;
  active: boolean;
  age: number;
  maxAge: number;
  baseOpacity: number;
}

interface TurboSparkSlot {
  mesh: THREE.Mesh;
  material: THREE.MeshBasicMaterial;
  velocity: THREE.Vector3;
  active: boolean;
  age: number;
  maxAge: number;
  baseScale: number;
}

const DEFAULT_PAW_TINT_BY_THEME: Record<LevelTheme, string> = {
  meadow: '#486b3e',
  park: '#6b5537',
  beach: '#a38045',
  night: '#223b4d',
};

const AMBIENT_PALETTES: Record<LevelTheme, readonly string[]> = {
  meadow: ['#7ee072', '#ffe066', '#ffb3c6', '#fff3bf', '#95e06c'],
  park: ['#ffd166', '#f497b6', '#ffad60', '#ffe5b4', '#f7b267'],
  beach: ['#fffbe6', '#a5f3fc', '#fef08a', '#ffffff'],
  night: ['#d9ff66', '#ffe066', '#c4ff4d', '#f4ff80'],
};

const TURBO_SPARK_COLORS: readonly string[] = ['#ffd43b', '#38d9f5', '#ffe066', '#74f0ff'];

function createPawPrintTexture(): THREE.Texture {
  if (typeof document !== 'undefined') {
    try {
      const size = 64;
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.clearRect(0, 0, size, size);
        ctx.fillStyle = '#ffffff';

        // Almofadinha central da patinha (parte inferior central)
        ctx.beginPath();
        ctx.ellipse(32, 41, 14, 11.5, 0, 0, Math.PI * 2);
        ctx.fill();

        // 3 dedinhos fofos em arco voltados para frente (topo do canvas = Norte / direção do gato)
        const toes: Array<[number, number, number, number, number]> = [
          [16, 23, 6.2, 8.2, -0.32],
          [32, 16, 6.5, 8.6, 0],
          [48, 23, 6.2, 8.2, 0.32],
        ];
        for (const [cx, cy, rx, ry, rot] of toes) {
          ctx.beginPath();
          ctx.ellipse(cx, cy, rx, ry, rot, 0, Math.PI * 2);
          ctx.fill();
        }

        const texture = new THREE.CanvasTexture(canvas);
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.wrapS = THREE.ClampToEdgeWrapping;
        texture.wrapT = THREE.ClampToEdgeWrapping;
        texture.needsUpdate = true;
        return texture;
      }
    } catch {
      // Fallback DataTexture abaixo para ambientes Node/Vitest sem Canvas2D
    }
  }

  // Fallback procedural 8×8 RGBA com silhueta de almofadinha + 3 dedinhos
  const size = 8;
  const data = new Uint8Array(size * size * 4);
  const mask = [
    '00011000',
    '01011010',
    '01000010',
    '00011000',
    '00111100',
    '00111100',
    '00011000',
    '00000000',
  ];

  for (let y = 0; y < size; y++) {
    const row = mask[y]!;
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const on = row[x] === '1';
      data[idx] = 255;
      data[idx + 1] = 255;
      data[idx + 2] = 255;
      data[idx + 3] = on ? 235 : 0;
    }
  }

  const fallback = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  fallback.colorSpace = THREE.SRGBColorSpace;
  fallback.wrapS = THREE.ClampToEdgeWrapping;
  fallback.wrapT = THREE.ClampToEdgeWrapping;
  fallback.needsUpdate = true;
  return fallback;
}

function deterministicUnit(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

/**
 * Gerenciador de VFX ambientais com pools fixos (zero alocação de materiais por frame):
 * - Partículas ambientais por bioma (folhas/pétalas, brilhos solares praianos e vagalumes noturnos)
 * - Pool circular de 18 pegadas temporárias de patinha com fade-out em 3.5s
 * - Pool leve de 14 faíscas douradas-ciano para o modo Turbo (2×)
 */
export class AmbientVfx3D {
  private readonly scene: THREE.Scene;
  private readonly root: THREE.Group;
  private readonly ambientGroup: THREE.Group;
  private readonly pawGroup: THREE.Group;
  private readonly turboGroup: THREE.Group;

  private quality: GraphicsQuality;
  private theme: LevelTheme = 'meadow';
  private center = new THREE.Vector3(0, 0, 0);
  private areaRadius = 5.5;
  private configured = false;
  private disposed = false;

  private readonly leafGeo: THREE.BufferGeometry;
  private readonly orbGeo: THREE.BufferGeometry;
  private readonly pawGeo: THREE.PlaneGeometry;
  private readonly turboGeo: THREE.BoxGeometry;
  private readonly pawTexture: THREE.Texture;

  private readonly ambientSlots: AmbientParticleSlot[] = [];
  private readonly pawSlots: PawPrintSlot[] = [];
  private readonly turboSlots: TurboSparkSlot[] = [];

  private pawCursor = 0;
  private pawSideToggle = 1;
  private turboCursor = 0;

  constructor(scene: THREE.Scene, quality: GraphicsQuality = 'high') {
    this.scene = scene;
    this.quality = quality;

    this.root = new THREE.Group();
    this.root.name = 'ambient-vfx-root';
    this.ambientGroup = new THREE.Group();
    this.ambientGroup.name = 'ambient-biome-particles';
    this.pawGroup = new THREE.Group();
    this.pawGroup.name = 'ambient-paw-prints';
    this.turboGroup = new THREE.Group();
    this.turboGroup.name = 'ambient-turbo-sparks';

    this.root.add(this.ambientGroup, this.pawGroup, this.turboGroup);
    this.scene.add(this.root);

    // Geometrias compartilhadas em cache (descartadas apenas em dispose())
    this.leafGeo = new THREE.PlaneGeometry(0.16, 0.11);
    this.orbGeo = new THREE.OctahedronGeometry(0.065, 0);
    this.pawGeo = new THREE.PlaneGeometry(0.18, 0.18);
    this.turboGeo = new THREE.BoxGeometry(0.036, 0.036, 0.28);
    this.pawTexture = createPawPrintTexture();

    this.initAmbientPool();
    this.initPawPool();
    this.initTurboPool();
  }

  private initAmbientPool(): void {
    for (let i = 0; i < MAX_AMBIENT_POOL; i++) {
      const material = new THREE.MeshBasicMaterial({
        color: '#8be072',
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.leafGeo, material);
      mesh.visible = false;
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      this.ambientGroup.add(mesh);

      const u1 = deterministicUnit(i * 3 + 1);
      const u2 = deterministicUnit(i * 3 + 2);
      const u3 = deterministicUnit(i * 3 + 3);
      this.ambientSlots.push({
        mesh,
        material,
        seedAngle: (i / MAX_AMBIENT_POOL) * Math.PI * 2 + u1 * 0.45,
        seedRadiusFrac: 0.22 + u2 * 0.88,
        baseY: 0.4 + u3 * 3.8,
        fallSpeed: 0.34 + u1 * 0.32,
        swirlSpeed: 0.75 + u2 * 0.9,
        swirlRadius: 0.35 + u3 * 0.65,
        phase: i * 1.17 + u1 * Math.PI * 2,
        pulseFreq: 1.5 + u2 * 1.9,
        baseScale: 0.78 + u3 * 0.55,
        spinSpeed: 1.4 + u1 * 2.2,
      });
    }
  }

  private initPawPool(): void {
    for (let i = 0; i < PAW_PRINT_POOL_SIZE; i++) {
      const material = new THREE.MeshBasicMaterial({
        color: '#5c4a38',
        map: this.pawTexture,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      });
      const mesh = new THREE.Mesh(this.pawGeo, material);
      mesh.rotation.order = 'YXZ';
      mesh.rotation.x = -Math.PI / 2;
      mesh.visible = false;
      mesh.renderOrder = 1;
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      this.pawGroup.add(mesh);

      this.pawSlots.push({
        mesh,
        material,
        active: false,
        age: 0,
        maxAge: PAW_PRINT_LIFETIME_SEC,
        baseOpacity: 0.58,
      });
    }
  }

  private initTurboPool(): void {
    for (let i = 0; i < TURBO_SPARK_POOL_SIZE; i++) {
      const material = new THREE.MeshBasicMaterial({
        color: TURBO_SPARK_COLORS[i % TURBO_SPARK_COLORS.length],
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.turboGeo, material);
      mesh.visible = false;
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      this.turboGroup.add(mesh);

      this.turboSlots.push({
        mesh,
        material,
        velocity: new THREE.Vector3(),
        active: false,
        age: 0,
        maxAge: TURBO_SPARK_LIFETIME_SEC,
        baseScale: 1,
      });
    }
  }

  public getRoot(): THREE.Group {
    return this.root;
  }

  public getAmbientActiveCount(): number {
    if (!this.configured || this.disposed) return 0;
    let count = 0;
    for (const slot of this.ambientSlots) {
      if (slot.mesh.visible) count++;
    }
    return count;
  }

  public getActivePawPrintCount(): number {
    let count = 0;
    for (const slot of this.pawSlots) {
      if (slot.active) count++;
    }
    return count;
  }

  public getActiveTurboSparkCount(): number {
    let count = 0;
    for (const slot of this.turboSlots) {
      if (slot.active) count++;
    }
    return count;
  }

  public configureForLevel(
    theme: LevelTheme,
    center: readonly [number, number, number],
    span: number,
  ): void {
    if (this.disposed) return;

    this.theme = theme;
    this.center.set(center[0], center[1], center[2]);
    this.areaRadius = Math.max(4.5, span * 0.65);
    this.configured = true;

    this.applyAmbientStyleAndVisibility();
    this.positionAmbientParticles(0);
  }

  public setQuality(quality: GraphicsQuality): void {
    if (this.disposed) return;
    this.quality = quality;
    if (this.configured) {
      this.applyAmbientStyleAndVisibility();
    }
  }

  private getAmbientTargetCount(): number {
    return this.quality === 'high' ? MAX_AMBIENT_POOL : LOW_AMBIENT_POOL;
  }

  private applyAmbientStyleAndVisibility(): void {
    const activeLimit = this.getAmbientTargetCount();
    const palette = AMBIENT_PALETTES[this.theme] ?? AMBIENT_PALETTES.meadow;
    const isOrbMode = this.theme === 'beach' || this.theme === 'night';

    for (let i = 0; i < this.ambientSlots.length; i++) {
      const slot = this.ambientSlots[i]!;
      const shouldShow = this.configured && i < activeLimit;
      slot.mesh.visible = shouldShow;
      slot.mesh.geometry = isOrbMode ? this.orbGeo : this.leafGeo;
      slot.material.color.set(palette[i % palette.length]!);

      const targetBlending = isOrbMode ? THREE.AdditiveBlending : THREE.NormalBlending;
      if (slot.material.blending !== targetBlending) {
        slot.material.blending = targetBlending;
        slot.material.needsUpdate = true;
      }

      if (this.theme === 'night') {
        slot.mesh.scale.setScalar(slot.baseScale * 1.05);
      } else if (this.theme === 'beach') {
        slot.mesh.scale.setScalar(slot.baseScale * 0.68);
      } else {
        slot.mesh.scale.set(slot.baseScale, slot.baseScale * 0.85, 1);
      }
    }
  }

  private positionAmbientParticles(elapsedSeconds: number): void {
    const activeLimit = this.getAmbientTargetCount();
    const minY = this.center.y + 0.2;
    const ceilingSpan = this.theme === 'night' ? 2.1 : this.theme === 'beach' ? 3.0 : 4.2;

    for (let i = 0; i < activeLimit; i++) {
      const slot = this.ambientSlots[i]!;
      const baseDist = slot.seedRadiusFrac * this.areaRadius;
      const baseX = this.center.x + Math.cos(slot.seedAngle) * baseDist;
      const baseZ = this.center.z + Math.sin(slot.seedAngle) * baseDist;

      if (this.theme === 'meadow' || this.theme === 'park') {
        // Folhas / pétalas caindo em espiral suave com o vento
        const rawY = slot.baseY - elapsedSeconds * slot.fallSpeed;
        const wrappedY = ((rawY % ceilingSpan) + ceilingSpan) % ceilingSpan;
        const y = minY + wrappedY;
        const spiralAngle = elapsedSeconds * slot.swirlSpeed + slot.phase;
        const windDrift = Math.sin(elapsedSeconds * 0.35 + slot.phase) * 0.45;

        slot.mesh.position.set(
          baseX + Math.cos(spiralAngle) * slot.swirlRadius + windDrift,
          y,
          baseZ + Math.sin(spiralAngle) * slot.swirlRadius,
        );
        slot.mesh.rotation.set(
          Math.sin(elapsedSeconds * slot.spinSpeed + slot.phase) * 0.9,
          elapsedSeconds * slot.spinSpeed * 0.7 + slot.phase,
          Math.cos(elapsedSeconds * slot.spinSpeed * 0.8 + slot.phase) * 0.7,
        );

        // Fade suave no topo e perto do chão
        const normH = wrappedY / ceilingSpan;
        const edgeFade = Math.min(normH * 5, (1 - normH) * 5, 1);
        slot.material.opacity = 0.82 * Math.max(0.08, edgeFade);
      } else if (this.theme === 'beach') {
        // Brilhos solares / brisa praiana dançando no ar
        const t = elapsedSeconds * slot.swirlSpeed * 0.7 + slot.phase;
        const y = minY + 0.35 + (slot.baseY % ceilingSpan) * 0.78 + Math.sin(t * 1.2) * 0.28;
        slot.mesh.position.set(
          baseX + Math.cos(t) * slot.swirlRadius * 0.8,
          y,
          baseZ + Math.sin(t * 0.85) * slot.swirlRadius * 0.8,
        );
        slot.mesh.rotation.y = elapsedSeconds * 1.4 + slot.phase;
        const twinkle = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(elapsedSeconds * slot.pulseFreq * 1.4 + slot.phase));
        slot.material.opacity = twinkle * 0.78;
      } else {
        // Noite: vagalumes amarelo-esverdeados pulsando suavemente ao redor do tabuleiro
        const t = elapsedSeconds * (0.45 + slot.swirlSpeed * 0.32) + slot.phase;
        const y = minY + 0.2 + (slot.baseY % ceilingSpan) + Math.sin(t * 1.35) * 0.26;
        slot.mesh.position.set(
          baseX + Math.cos(t) * slot.swirlRadius * 1.15,
          y,
          baseZ + Math.sin(t * 1.25) * slot.swirlRadius * 1.15,
        );
        const pulse = 0.5 + 0.5 * Math.sin(elapsedSeconds * slot.pulseFreq + slot.phase);
        slot.material.opacity = 0.18 + pulse * 0.82;
        const glowScale = slot.baseScale * (0.78 + pulse * 0.52);
        slot.mesh.scale.setScalar(glowScale);
      }
    }
  }

  /**
   * Emite uma pegada temporária de patinha no solo usando o pool circular de 18 decalques,
   * com fade-out suave em 3.5s.
   */
  public spawnPawPrint(
    x: number,
    y: number,
    z: number,
    yawDeg: number,
    tintHex?: string,
  ): void {
    if (this.disposed) return;

    const slot = this.pawSlots[this.pawCursor]!;
    this.pawCursor = (this.pawCursor + 1) % PAW_PRINT_POOL_SIZE;

    const yawRad = (yawDeg * Math.PI) / 180;
    // Vetor lateral (direita do gatinho) para alternar patinha esquerda / direita
    const rightX = Math.cos(yawRad);
    const rightZ = Math.sin(yawRad);
    const lateralOffset = 0.055 * this.pawSideToggle;
    this.pawSideToggle *= -1;

    slot.active = true;
    slot.age = 0;
    slot.maxAge = PAW_PRINT_LIFETIME_SEC;
    slot.baseOpacity = 0.58;

    slot.material.color.set(tintHex ?? DEFAULT_PAW_TINT_BY_THEME[this.theme] ?? '#5c4a38');
    slot.material.opacity = slot.baseOpacity;

    slot.mesh.position.set(x + rightX * lateralOffset, y + 0.015, z + rightZ * lateralOffset);
    slot.mesh.rotation.set(-Math.PI / 2, yawDegToThreeRotationY(yawDeg), 0, 'YXZ');
    slot.mesh.scale.setScalar(1);
    slot.mesh.visible = true;
  }

  /**
   * Emite um risquinho/faísca dourado-ciano atrás do gatinho durante o modo Turbo (`2×`).
   */
  public spawnTurboSpark(x: number, y: number, z: number, yawDeg: number): void {
    if (this.disposed) return;

    const idx = this.turboCursor;
    const slot = this.turboSlots[idx]!;
    this.turboCursor = (this.turboCursor + 1) % TURBO_SPARK_POOL_SIZE;

    const yawRad = (yawDeg * Math.PI) / 180;
    // Frente (yawDeg): (sin, 0, -cos) -> Trás: (-sin, 0, cos)
    const backX = -Math.sin(yawRad);
    const backZ = Math.cos(yawRad);
    const rightX = Math.cos(yawRad);
    const rightZ = Math.sin(yawRad);

    const spread = ((idx % 5) - 2) * 0.065;
    const heightOffset = 0.16 + (idx % 3) * 0.09;
    const backOffset = 0.24;
    const speed = 1.15 + (idx % 4) * 0.22;

    slot.active = true;
    slot.age = 0;
    slot.maxAge = TURBO_SPARK_LIFETIME_SEC;
    slot.baseScale = 0.85 + (idx % 3) * 0.16;

    slot.velocity.set(
      backX * speed + rightX * spread * 0.8,
      0.22 + (idx % 2) * 0.14,
      backZ * speed + rightZ * spread * 0.8,
    );

    slot.mesh.position.set(
      x + backX * backOffset + rightX * spread,
      y + heightOffset,
      z + backZ * backOffset + rightZ * spread,
    );
    slot.mesh.rotation.set(0, yawDegToThreeRotationY(yawDeg), 0);
    slot.mesh.scale.set(slot.baseScale, slot.baseScale, slot.baseScale);
    slot.material.opacity = 0.92;
    slot.mesh.visible = true;
  }

  public update(elapsedSeconds: number, dt: number): void {
    if (this.disposed) return;
    const safeDt = Math.max(0, Math.min(dt, 0.25));

    if (this.configured) {
      this.positionAmbientParticles(elapsedSeconds);
    }

    // Atualiza fade-out suave das pegadas temporárias (3.5s)
    for (const slot of this.pawSlots) {
      if (!slot.active) continue;
      slot.age += safeDt;
      if (slot.age >= slot.maxAge) {
        slot.active = false;
        slot.mesh.visible = false;
        slot.material.opacity = 0;
        continue;
      }
      const progress = slot.age / slot.maxAge;
      const fade = progress < 0.22 ? 1 : 1 - (progress - 0.22) / 0.78;
      slot.material.opacity = Math.max(0, slot.baseOpacity * fade * fade);
    }

    // Atualiza faíscas do Modo Turbo
    for (const slot of this.turboSlots) {
      if (!slot.active) continue;
      slot.age += safeDt;
      if (slot.age >= slot.maxAge) {
        slot.active = false;
        slot.mesh.visible = false;
        slot.material.opacity = 0;
        continue;
      }
      const progress = slot.age / slot.maxAge;
      slot.mesh.position.addScaledVector(slot.velocity, safeDt);
      const damp = Math.exp(-3.2 * safeDt);
      slot.velocity.multiplyScalar(damp);

      const scaleZ = slot.baseScale * (1.15 - progress * 0.55);
      const scaleXY = slot.baseScale * (1 - progress * 0.45);
      slot.mesh.scale.set(scaleXY, scaleXY, scaleZ);
      slot.material.opacity = Math.max(0, 0.92 * (1 - progress));
    }
  }

  /**
   * Limpa efeitos transitórios (pegadas e faíscas turbo) ao reiniciar ou trocar de fase.
   */
  public clear(): void {
    this.pawCursor = 0;
    this.pawSideToggle = 1;
    this.turboCursor = 0;

    for (const slot of this.pawSlots) {
      slot.active = false;
      slot.age = 0;
      slot.mesh.visible = false;
      slot.material.opacity = 0;
    }

    for (const slot of this.turboSlots) {
      slot.active = false;
      slot.age = 0;
      slot.mesh.visible = false;
      slot.material.opacity = 0;
    }
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.configured = false;

    this.clear();

    for (const slot of this.ambientSlots) {
      slot.mesh.visible = false;
      slot.material.dispose();
    }
    for (const slot of this.pawSlots) {
      slot.material.dispose();
    }
    for (const slot of this.turboSlots) {
      slot.material.dispose();
    }

    this.leafGeo.dispose();
    this.orbGeo.dispose();
    this.pawGeo.dispose();
    this.turboGeo.dispose();
    this.pawTexture.dispose();

    this.scene.remove(this.root);
  }
}
