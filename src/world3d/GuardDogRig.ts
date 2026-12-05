import * as THREE from 'three';
import type { GuardDogState, Pose3D } from '../types';
import { yawDegToThreeRotationY } from './gridCoordinates';

const MAX_VISION_QUADS = 10;

interface VisionCellVisual {
  group: THREE.Group;
  fill: THREE.Mesh;
  border: THREE.Group;
}

/**
 * Rig procedural low-poly de um Cão de Guarda + cone de visão legível sobre grama alta,
 * cor lilás na distração e indicador de próximo turno (V-04 / Etapa 10.5.4).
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
  private readonly visionCellsVisuals: VisionCellVisual[] = [];
  private readonly visionBeam: THREE.Mesh;
  private readonly nextTurnIndicator: THREE.Group;
  private readonly visionMat: THREE.MeshBasicMaterial;
  private readonly visionBorderMat: THREE.MeshBasicMaterial;
  private readonly visionBeamMat: THREE.MeshBasicMaterial;
  private readonly nextTurnMat: THREE.MeshBasicMaterial;
  private currentGridPose: { x: number; z: number; yawDeg: number } = { x: 0, z: 0, yawDeg: 0 };
  private isDistracted = false;
  private isSpotted = false;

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

    // Emblema "?" lilás/amarelo (distraído pelo miado)
    const qMat = new THREE.MeshBasicMaterial({ color: '#d0bfff' });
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

    // Materiais do cone de visão (preenchimento + borda luminosa + feixe elevado visível sobre grama alta)
    this.visionMat = new THREE.MeshBasicMaterial({
      color: '#ff922b',
      transparent: true,
      opacity: 0.34,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.visionBorderMat = new THREE.MeshBasicMaterial({
      color: '#ffd8a8',
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.visionBeamMat = new THREE.MeshBasicMaterial({
      color: '#ff922b',
      transparent: true,
      opacity: 0.18,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    // Feixe de visão suave na altura dos olhos (permanece legível mesmo sobre grama alta)
    const beamGeo = new THREE.PlaneGeometry(tileSize * 0.54, 1);
    beamGeo.rotateX(-Math.PI / 2);
    beamGeo.translate(0, 0, -0.5);
    this.visionBeam = new THREE.Mesh(beamGeo, this.visionBeamMat);
    this.visionBeam.position.set(0, 0.45, -0.34);
    this.visionBeam.visible = false;
    this.root.add(this.visionBeam);

    // Pool de quadrantes do cone de visão + bordas luminosas
    const quadGeo = new THREE.PlaneGeometry(tileSize * 0.86, tileSize * 0.86);
    const barThickness = 0.055;
    const span = tileSize * 0.86;
    const hBarGeo = new THREE.PlaneGeometry(span, barThickness);
    const vBarGeo = new THREE.PlaneGeometry(barThickness, span);
    const half = span / 2 - barThickness / 2;

    for (let i = 0; i < MAX_VISION_QUADS; i++) {
      const cellGroup = new THREE.Group();

      const fill = new THREE.Mesh(quadGeo, this.visionMat);
      fill.rotation.x = -Math.PI / 2;
      fill.position.y = 0.032;
      cellGroup.add(fill);

      const border = new THREE.Group();
      border.position.y = 0.048;

      const topBar = new THREE.Mesh(hBarGeo, this.visionBorderMat);
      topBar.rotation.x = -Math.PI / 2;
      topBar.position.z = -half;

      const bottomBar = new THREE.Mesh(hBarGeo, this.visionBorderMat);
      bottomBar.rotation.x = -Math.PI / 2;
      bottomBar.position.z = half;

      const leftBar = new THREE.Mesh(vBarGeo, this.visionBorderMat);
      leftBar.rotation.x = -Math.PI / 2;
      leftBar.position.x = -half;

      const rightBar = new THREE.Mesh(vBarGeo, this.visionBorderMat);
      rightBar.rotation.x = -Math.PI / 2;
      rightBar.position.x = half;

      border.add(topBar, bottomBar, leftBar, rightBar);
      cellGroup.add(border);
      cellGroup.visible = false;

      this.visionCellsVisuals.push({ group: cellGroup, fill, border });
      this.visionGroup.add(cellGroup);
    }

    // Indicador discreto da próxima direção do cão (V-04c)
    this.nextTurnIndicator = new THREE.Group();
    this.nextTurnMat = new THREE.MeshBasicMaterial({
      color: '#ffe066',
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const nextArc = new THREE.Mesh(
      new THREE.RingGeometry(0.32, 0.37, 16, 1, Math.PI * 0.28, Math.PI * 0.44),
      this.nextTurnMat,
    );
    nextArc.rotation.x = -Math.PI / 2;
    this.nextTurnIndicator.add(nextArc);

    const nextChevron = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.14, 3), this.nextTurnMat);
    nextChevron.rotation.x = -Math.PI / 2;
    nextChevron.position.set(0, 0.01, -0.44);
    this.nextTurnIndicator.add(nextChevron);

    this.nextTurnIndicator.visible = false;
    this.visionGroup.add(this.nextTurnIndicator);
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
    this.distractedBadge.visible = distracted && !this.isSpotted;
    if (!this.isSpotted) {
      this.applyVisionColors();
    }
  }

  public setSpotted(spotted: boolean): void {
    this.isSpotted = spotted;
    this.alertBadge.visible = spotted;
    if (spotted) {
      this.distractedBadge.visible = false;
      this.nextTurnIndicator.visible = false;
      this.visionMat.color.set('#ff4d4f');
      this.visionMat.opacity = 0.54;
      this.visionBorderMat.color.set('#ffc9c9');
      this.visionBorderMat.opacity = 0.96;
      this.visionBeamMat.color.set('#ff4d4f');
      this.visionBeamMat.opacity = 0.28;
    } else {
      this.distractedBadge.visible = this.isDistracted;
      this.applyVisionColors();
    }
  }

  private applyVisionColors(): void {
    if (this.isDistracted) {
      // Lilás combinando com o bloco e as ondas sonoras de `miar` (V-04)
      this.visionMat.color.set('#b197fc');
      this.visionMat.opacity = 0.28;
      this.visionBorderMat.color.set('#e5dbff');
      this.visionBorderMat.opacity = 0.84;
      this.visionBeamMat.color.set('#b197fc');
      this.visionBeamMat.opacity = 0.16;
    } else {
      this.visionMat.color.set('#ff922b');
      this.visionMat.opacity = 0.36;
      this.visionBorderMat.color.set('#ffe8cc');
      this.visionBorderMat.opacity = 0.88;
      this.visionBeamMat.color.set('#ff922b');
      this.visionBeamMat.opacity = 0.2;
    }
  }

  public updateVisionCells(
    state: Pick<GuardDogState, 'visionCells' | 'nextYawDeg' | 'yawDeg'>,
    getTileY: (gx: number, gz: number) => number,
    tileSize: number,
    isTallGrassTile?: (gx: number, gz: number) => boolean,
  ): void {
    const visibleCount = Math.min(state.visionCells.length, this.visionCellsVisuals.length);
    for (let i = 0; i < this.visionCellsVisuals.length; i++) {
      const visual = this.visionCellsVisuals[i];
      if (!visual) continue;
      const cell = state.visionCells[i];
      if (!cell) {
        visual.group.visible = false;
        continue;
      }
      visual.group.visible = true;
      const baseY = getTileY(cell.x, cell.z);
      visual.group.position.set(cell.x * tileSize, baseY, cell.z * tileSize);
      // Em grama alta, eleva a borda luminosa acima das folhas para leitura imediata (V-04)
      visual.border.position.y = isTallGrassTile?.(cell.x, cell.z) ? 0.42 : 0.048;
    }

    if (visibleCount > 0) {
      this.visionBeam.visible = true;
      this.visionBeam.scale.z = Math.max(0.2, visibleCount * tileSize - 0.18);
    } else {
      this.visionBeam.visible = false;
    }

    const activeYaw = state.yawDeg ?? this.currentGridPose.yawDeg;
    if (
      !this.isSpotted &&
      state.nextYawDeg !== undefined &&
      state.nextYawDeg !== activeYaw
    ) {
      this.nextTurnIndicator.visible = true;
      this.nextTurnIndicator.position.set(
        this.currentGridPose.x * tileSize,
        getTileY(this.currentGridPose.x, this.currentGridPose.z) + 0.055,
        this.currentGridPose.z * tileSize,
      );
      this.nextTurnIndicator.rotation.y = yawDegToThreeRotationY(state.nextYawDeg);
    } else {
      this.nextTurnIndicator.visible = false;
    }
  }

  public updateIdle(elapsedSeconds: number): void {
    this.bodyGroup.position.y = Math.sin(elapsedSeconds * 3.1 + this.currentGridPose.x) * 0.012;
    this.tailGroup.rotation.z = Math.sin(elapsedSeconds * 5.0) * 0.25;
    this.headGroup.rotation.z = this.isDistracted
      ? Math.sin(elapsedSeconds * 4) * 0.12 + 0.14
      : 0;
    if (this.distractedBadge.visible) {
      this.distractedBadge.position.y = Math.sin(elapsedSeconds * 4.5) * 0.03;
    }
    if (this.alertBadge.visible) {
      this.alertBadge.position.y = Math.abs(Math.sin(elapsedSeconds * 8)) * 0.05;
    }
    if (this.nextTurnIndicator.visible) {
      const pulse = 0.94 + Math.sin(elapsedSeconds * 4.5) * 0.08;
      this.nextTurnIndicator.scale.set(pulse, 1, pulse);
      this.nextTurnMat.opacity = 0.65 + (Math.sin(elapsedSeconds * 4.5) + 1) * 0.15;
    }
  }
}
