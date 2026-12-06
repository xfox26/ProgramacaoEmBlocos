import * as THREE from 'three';
import type { Pose3D } from '../types';

/**
 * Renderizador de rastro luminoso 3D no piso para o modo 360° (Logo Turtle 3D — ADR-018).
 * Usa geometrias unitárias compartilhadas e descarte limpo em dispose().
 */
export class TrailRenderer3D {
  private readonly root: THREE.Group;
  private readonly segmentGeo = new THREE.BoxGeometry(0.11, 0.026, 1);
  private readonly nodeGeo = new THREE.CylinderGeometry(0.072, 0.072, 0.032, 10);
  private readonly materials = new Map<string, THREE.MeshStandardMaterial>();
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

  public clear(): void {
    while (this.root.children.length > 0) {
      const child = this.root.children[0];
      if (!child) break;
      this.root.remove(child);
    }
    this.segmentCount = 0;
  }

  public dispose(): void {
    this.clear();
    this.segmentGeo.dispose();
    this.nodeGeo.dispose();
    for (const mat of this.materials.values()) {
      mat.dispose();
    }
    this.materials.clear();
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
}
