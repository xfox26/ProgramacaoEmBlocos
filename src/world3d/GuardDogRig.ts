import * as THREE from 'three';
import type { GuardDogState, Pose3D } from '../types';
import { yawDegToThreeRotationY } from './gridCoordinates';

const MAX_VISION_QUADS = 10;

/**
 * Rig procedural low-poly de um Cão de Guarda + tiles luminosos do cone de visão (Etapa 7.2).
 * Convenção ADR-008: a frente local aponta para -Z.
 */
export class GuardDogRig {
  public readonly id: string;
  public readonly root: THREE.Group;
  public readonly bodyGroup: THREE.Group;
  public readonly headGroup: THREE.Group;
  public readonly tailGroup: THREE.Group;
  public readonly visionGroup: THREE.Group;

  private readonly alertBadge: THREE.Group;
  private readonly distractedBadge: THREE.Group;
  private readonly visionQuads: THREE.Mesh[] = [];
  private readonly visionMat: THREE.MeshBasicMaterial;
  private currentGridPose: { x: number; z: number; yawDeg: number } = { x: 0, z: 0, yawDeg: 0 };
  private isDistracted = false;

  constructor(id: string, tileSize = 1) {
    this.id = id;
    this.root = new THREE.Group();
    this.bodyGroup = new THREE.Group();
    this.headGroup = new THREE.Group();
    this.tailGroup = new THREE.Group();
    this.visionGroup = new THREE.Group();
    this.alertBadge = new THREE.Group();
    this.distractedBadge = new THREE.Group();

    const coatMat = new THREE.MeshStandardMaterial({ color: '#9c6644', roughness: 0.72 });
    const muzzleMat = new THREE.MeshStandardMaterial({ color: '#ede0d4', roughness: 0.75 });
    const earMat = new THREE.MeshStandardMaterial({ color: '#5c3a21', roughness: 0.78 });
    const noseMat = new THREE.MeshStandardMaterial({ color: '#1f1d1c', roughness: 0.35 });
    const collarMat = new THREE.MeshStandardMaterial({ color: '#e63946', roughness: 0.45 });
    const tagMat = new THREE.MeshStandardMaterial({
      color: '#ffd43b',
      metalness: 0.3,
      roughness: 0.3,
    });

    // Corpo robusto
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.28, 0.52), coatMat);
    torso.position.set(0, 0.26, 0.02);
    torso.castShadow = true;
    torso.receiveShadow = true;
    this.bodyGroup.add(torso);

    // Coleira vermelha com medalha dourada
    const collar = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.08, 0.12), collarMat);
    collar.position.set(0, 0.34, -0.2);
    this.bodyGroup.add(collar);

    const tag = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.02, 8), tagMat);
    tag.rotation.x = Math.PI / 2;
    tag.position.set(0, 0.28, -0.27);
    this.bodyGroup.add(tag);

    // Quatro patas
    const legGeo = new THREE.BoxGeometry(0.11, 0.16, 0.11);
    const legOffsets: Array<[number, number]> = [
      [-0.12, -0.15],
      [0.12, -0.15],
      [-0.12, 0.18],
      [0.12, 0.18],
    ];
    for (const [lx, lz] of legOffsets) {
      const leg = new THREE.Mesh(legGeo, muzzleMat);
      leg.position.set(lx, 0.08, lz);
      leg.castShadow = true;
      this.bodyGroup.add(leg);
    }

    // Cabeça apontando para -Z
    this.headGroup.position.set(0, 0.44, -0.24);
    const cranium = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.26, 0.28), coatMat);
    cranium.castShadow = true;
    this.headGroup.add(cranium);

    const snout = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.13, 0.16), muzzleMat);
    snout.position.set(0, -0.04, -0.18);
    snout.castShadow = true;
    this.headGroup.add(snout);

    const nose = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, 0.05), noseMat);
    nose.position.set(0, 0.0, -0.26);
    this.headGroup.add(nose);

    const eyeGeo = new THREE.BoxGeometry(0.05, 0.05, 0.03);
    const leftEye = new THREE.Mesh(eyeGeo, noseMat);
    leftEye.position.set(-0.08, 0.04, -0.14);
    const rightEye = new THREE.Mesh(eyeGeo, noseMat);
    rightEye.position.set(0.08, 0.04, -0.14);
    this.headGroup.add(leftEye, rightEye);

    // Orelhas caídas
    const earGeo = new THREE.BoxGeometry(0.08, 0.16, 0.1);
    const leftEar = new THREE.Mesh(earGeo, earMat);
    leftEar.position.set(-0.17, 0.02, -0.02);
    leftEar.rotation.z = 0.22;
    const rightEar = new THREE.Mesh(earGeo, earMat);
    rightEar.position.set(0.17, 0.02, -0.02);
    rightEar.rotation.z = -0.22;
    this.headGroup.add(leftEar, rightEar);

    // Emblema "!" vermelho (alerta)
    const alertMat = new THREE.MeshBasicMaterial({ color: '#ff4d4f' });
    const alertBar = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.22, 0.07), alertMat);
    alertBar.position.set(0, 0.36, 0);
    const alertDot = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, 0.07), alertMat);
    alertDot.position.set(0, 0.19, 0);
    this.alertBadge.add(alertBar, alertDot);
    this.alertBadge.visible = false;
    this.headGroup.add(this.alertBadge);

    // Emblema "?" amarelo/ciano (distraído pelo miado)
    const qMat = new THREE.MeshBasicMaterial({ color: '#ffd43b' });
    const qTop = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.026, 6, 12, Math.PI * 1.4), qMat);
    qTop.position.set(0, 0.34, 0);
    qTop.rotation.z = -0.3;
    const qDot = new THREE.Mesh(new THREE.SphereGeometry(0.032, 6, 6), qMat);
    qDot.position.set(0, 0.2, 0);
    this.distractedBadge.add(qTop, qDot);
    this.distractedBadge.visible = false;
    this.headGroup.add(this.distractedBadge);

    this.bodyGroup.add(this.headGroup);

    // Rabinho em +Z
    this.tailGroup.position.set(0, 0.32, 0.26);
    const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 0.2, 6), coatMat);
    tail.position.set(0, 0.08, 0.06);
    tail.rotation.x = Math.PI / 4;
    this.tailGroup.add(tail);
    this.bodyGroup.add(this.tailGroup);

    this.root.add(this.bodyGroup);

    // Pool de quadrantes do cone de visão no chão
    this.visionMat = new THREE.MeshBasicMaterial({
      color: '#ff922b',
      transparent: true,
      opacity: 0.34,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const quadGeo = new THREE.PlaneGeometry(tileSize * 0.86, tileSize * 0.86);
    for (let i = 0; i < MAX_VISION_QUADS; i++) {
      const quad = new THREE.Mesh(quadGeo, this.visionMat);
      quad.rotation.x = -Math.PI / 2;
      quad.visible = false;
      this.visionQuads.push(quad);
      this.visionGroup.add(quad);
    }
  }

  public getGridPose(): { x: number; z: number; yawDeg: number } {
    return this.currentGridPose;
  }

  public setWorldPose(pose: Pose3D): void {
    this.root.position.set(pose.x, pose.y, pose.z);
    this.root.rotation.y = yawDegToThreeRotationY(pose.yawDeg);
  }

  public setGridPose(
    gx: number,
    gz: number,
    yawDeg: number,
    heightY: number,
    tileSize: number,
  ): void {
    this.currentGridPose = { x: gx, z: gz, yawDeg };
    this.setWorldPose({
      x: gx * tileSize,
      y: heightY,
      z: gz * tileSize,
      yawDeg,
    });
  }

  public setDistracted(distracted: boolean): void {
    this.isDistracted = distracted;
    this.distractedBadge.visible = distracted;
    this.visionMat.color.set(distracted ? '#74c0fc' : '#ff922b');
    this.visionMat.opacity = distracted ? 0.25 : 0.34;
  }

  public setSpotted(spotted: boolean): void {
    this.alertBadge.visible = spotted;
    if (spotted) {
      this.distractedBadge.visible = false;
      this.visionMat.color.set('#ff4d4f');
      this.visionMat.opacity = 0.52;
    } else {
      this.setDistracted(this.isDistracted);
    }
  }

  public updateVisionCells(
    state: Pick<GuardDogState, 'visionCells'>,
    getTileY: (gx: number, gz: number) => number,
    tileSize: number,
  ): void {
    for (let i = 0; i < this.visionQuads.length; i++) {
      const quad = this.visionQuads[i];
      if (!quad) continue;
      const cell = state.visionCells[i];
      if (!cell) {
        quad.visible = false;
        continue;
      }
      quad.visible = true;
      quad.position.set(cell.x * tileSize, getTileY(cell.x, cell.z) + 0.03, cell.z * tileSize);
    }
  }

  public updateIdle(elapsedSeconds: number): void {
    this.bodyGroup.position.y = Math.sin(elapsedSeconds * 3.1 + this.currentGridPose.x) * 0.012;
    this.tailGroup.rotation.z = Math.sin(elapsedSeconds * 5.0) * 0.25;
    this.headGroup.rotation.z = this.isDistracted ? Math.sin(elapsedSeconds * 4) * 0.12 + 0.14 : 0;
    if (this.distractedBadge.visible) {
      this.distractedBadge.position.y = Math.sin(elapsedSeconds * 4.5) * 0.03;
    }
    if (this.alertBadge.visible) {
      this.alertBadge.position.y = Math.abs(Math.sin(elapsedSeconds * 8)) * 0.05;
    }
  }
}
