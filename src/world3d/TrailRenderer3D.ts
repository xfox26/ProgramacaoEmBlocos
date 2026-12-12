import * as THREE from 'three';
import type { Pose3D } from '../types';

interface LiveTrailSegment {
  strip: THREE.Mesh;
  startNode: THREE.Mesh;
  endNode: THREE.Mesh;
  tipGlow: THREE.Mesh;
}

/**
 * Renderizador de rastro luminoso 3D no piso para o modo 360° (Logo Turtle 3D — ADR-018).
 * Suporta tanto segmentos instantâneos (`addSegment`) quanto desenho progressivo em tempo real
 * (`updateLiveSegment`) acompanhando as patinhas do gatinho com pontinha brilhante.
 * Usa geometrias unitárias compartilhadas e descarte limpo em dispose().
 */
export class TrailRenderer3D {
  private readonly root: THREE.Group;
  private readonly segmentGeo = new THREE.BoxGeometry(0.11, 0.026, 1);
  private readonly nodeGeo = new THREE.CylinderGeometry(0.072, 0.072, 0.032, 10);
  private readonly tipGeo = new THREE.SphereGeometry(0.088, 10, 10);
  private readonly materials = new Map<string, THREE.MeshStandardMaterial>();
  private readonly tipMaterials = new Map<string, THREE.MeshStandardMaterial>();
  private readonly liveSegments = new Map<string, LiveTrailSegment>();
  private segmentCount = 0;

  constructor(parent: THREE.Object3D) {
    this.root = new THREE.Group();
    this.root.name = 'free360-trail-root';
    parent.add(this.root);
  }

  public getSegmentCount(): number {
    return this.segmentCount;
  }

  public addSegment(from: Pose3D, to: Pose3D, color = '#ffd43b'): void {
    const dx = to.x - from.x;
    const dz = to.z - from.z;
    const length = Math.hypot(dx, dz);
    if (length < 0.03) {
      return;
    }

    const mat = this.getMaterial(color);
    const y = Math.max(from.y, to.y) + 0.042;

    const strip = new THREE.Mesh(this.segmentGeo, mat);
    strip.scale.z = length;
    strip.position.set((from.x + to.x) / 2, y, (from.z + to.z) / 2);
    strip.rotation.y = Math.atan2(dx, dz);
    this.root.add(strip);

    // Marcadores suaves nas extremidades fecham as quinas de polígonos (90°, 120°, 144°)
    const startNode = new THREE.Mesh(this.nodeGeo, mat);
    startNode.position.set(from.x, y, from.z);
    const endNode = new THREE.Mesh(this.nodeGeo, mat);
    endNode.position.set(to.x, y, to.z);
    this.root.add(startNode, endNode);

    this.segmentCount += 1;
  }

  /**
   * Cria ou atualiza um segmento de rastro progressivo escalando suavemente de `0 → dist`
   * conforme `progress` (`0..1`), com uma pontinha brilhante acompanhando a extremidade.
   */
  public updateLiveSegment(
    key: string,
    from: Pose3D,
    to: Pose3D,
    progress: number,
    colorHex = '#ffd43b',
  ): void {
    const dx = to.x - from.x;
    const dz = to.z - from.z;
    const fullLength = Math.hypot(dx, dz);
    if (fullLength < 0.03) {
      return;
    }

    const clamped = Math.max(0, Math.min(1, progress));
    const currentLength = fullLength * clamped;
    const y = Math.max(from.y, to.y) + 0.042;

    let entry = this.liveSegments.get(key);
    if (!entry) {
      const mat = this.getMaterial(colorHex);
      const tipMat = this.getTipMaterial(colorHex);

      const strip = new THREE.Mesh(this.segmentGeo, mat);
      const startNode = new THREE.Mesh(this.nodeGeo, mat);
      const endNode = new THREE.Mesh(this.nodeGeo, mat);
      const tipGlow = new THREE.Mesh(this.tipGeo, tipMat);

      startNode.position.set(from.x, y, from.z);
      endNode.visible = false;
      this.root.add(strip, startNode, endNode, tipGlow);

      entry = { strip, startNode, endNode, tipGlow };
      this.liveSegments.set(key, entry);
      this.segmentCount += 1;
    }

    const curX = from.x + dx * clamped;
    const curZ = from.z + dz * clamped;

    entry.strip.visible = currentLength >= 0.005;
    entry.strip.scale.z = Math.max(0.005, currentLength);
    entry.strip.position.set((from.x + curX) / 2, y, (from.z + curZ) / 2);
    entry.strip.rotation.y = Math.atan2(dx, dz);

    entry.startNode.position.set(from.x, y, from.z);

    if (clamped >= 0.999) {
      entry.endNode.visible = true;
      entry.endNode.position.set(to.x, y, to.z);
      entry.tipGlow.visible = false;
    } else {
      entry.endNode.visible = false;
      entry.tipGlow.visible = true;
      entry.tipGlow.position.set(curX, y + 0.025, curZ);
      const pulse = 0.92 + Math.sin(clamped * Math.PI * 4) * 0.16;
      entry.tipGlow.scale.setScalar(pulse);
    }
  }

  public clear(): void {
    while (this.root.children.length > 0) {
      const child = this.root.children[0];
      if (!child) break;
      this.root.remove(child);
    }
    this.liveSegments.clear();
    this.segmentCount = 0;
  }

  public dispose(): void {
    this.clear();
    this.segmentGeo.dispose();
    this.nodeGeo.dispose();
    this.tipGeo.dispose();
    for (const mat of this.materials.values()) {
      mat.dispose();
    }
    this.materials.clear();
    for (const mat of this.tipMaterials.values()) {
      mat.dispose();
    }
    this.tipMaterials.clear();
    this.root.parent?.remove(this.root);
  }

  private getMaterial(color: string): THREE.MeshStandardMaterial {
    const existing = this.materials.get(color);
    if (existing) {
      return existing;
    }
    const mat = new THREE.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: 0.45,
      roughness: 0.3,
    });
    this.materials.set(color, mat);
    return mat;
  }

  private getTipMaterial(color: string): THREE.MeshStandardMaterial {
    const existing = this.tipMaterials.get(color);
    if (existing) {
      return existing;
    }
    const brightColor = new THREE.Color(color).lerp(new THREE.Color('#ffffff'), 0.55);
    const mat = new THREE.MeshStandardMaterial({
      color: brightColor,
      emissive: color,
      emissiveIntensity: 1.15,
      roughness: 0.15,
    });
    this.tipMaterials.set(color, mat);
    return mat;
  }
}
