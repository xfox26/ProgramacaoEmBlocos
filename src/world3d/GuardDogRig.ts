import * as THREE from 'three';
import type { GuardDogState, Pose3D } from '../types';
import { yawDegToThreeRotationY } from './gridCoordinates';

const MAX_VISION_QUADS = 10;
const DOG_LEG_BASE_Y = 0.16;
const DOG_HEAD_BASE_Z = -0.24;
const DOG_HEAD_BASE_Y = 0.44;

interface VisionCellVisual {
  group: THREE.Group;
  fill: THREE.Mesh;
  border: THREE.Group;
}

/**
 * Rig procedural low-poly de um Cão de Guarda + cone de visão legível sobre grama alta,
 * marcha real das 4 patas, latido com anéis sonoros, cor lilás na distração e indicador de próximo turno.
 * Convenção ADR-008: a frente local aponta para -Z.
 */
export class GuardDogRig {
  public readonly id: string;
  public readonly root: THREE.Group;
  public readonly bodyGroup: THREE.Group;
  public readonly headGroup: THREE.Group;
  public readonly tailGroup: THREE.Group;
  public readonly visionGroup: THREE.Group;
  public readonly legs: [THREE.Mesh, THREE.Mesh, THREE.Mesh, THREE.Mesh];
  public readonly leftEar: THREE.Mesh;
  public readonly rightEar: THREE.Mesh;
  public readonly leftBrow: THREE.Mesh;
  public readonly rightBrow: THREE.Mesh;
  public readonly barkRings: [THREE.Mesh, THREE.Mesh];

  public readonly alertBadge: THREE.Group;
  public readonly distractedBadge: THREE.Group;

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

  // Estado de marcha procedural e temporizadores de alerta/distração (Onda 2)
  private hasLastWorldPose = false;
  private lastWorldX = 0;
  private lastWorldZ = 0;
  private lastWorldYaw = 0;
  private walkPhase = 0;
  private isWalking = false;
  private walkDecayTimer = 0;
  private lastIdleTime: number | null = null;
  private spottedElapsed = 0;
  private distractedElapsed = 0;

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

    // Quatro patas com pivô no topo (y = 0.16, geometria transladada em -0.08)
    const legGeo = new THREE.BoxGeometry(0.11, 0.16, 0.11);
    legGeo.translate(0, -0.08, 0);

    const frontLeft = new THREE.Mesh(legGeo, muzzleMat);
    frontLeft.position.set(-0.12, DOG_LEG_BASE_Y, -0.15);
    frontLeft.castShadow = true;

    const frontRight = new THREE.Mesh(legGeo, muzzleMat);
    frontRight.position.set(0.12, DOG_LEG_BASE_Y, -0.15);
    frontRight.castShadow = true;

    const backLeft = new THREE.Mesh(legGeo, muzzleMat);
    backLeft.position.set(-0.12, DOG_LEG_BASE_Y, 0.18);
    backLeft.castShadow = true;

    const backRight = new THREE.Mesh(legGeo, muzzleMat);
    backRight.position.set(0.12, DOG_LEG_BASE_Y, 0.18);
    backRight.castShadow = true;

    this.legs = [frontLeft, frontRight, backLeft, backRight];
    this.bodyGroup.add(frontLeft, frontRight, backLeft, backRight);

    // Cabeça apontando para -Z
    this.headGroup.position.set(0, DOG_HEAD_BASE_Y, DOG_HEAD_BASE_Z);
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

    // Sobrancelhas franzidas de alerta (visíveis quando isSpotted === true)
    const browGeo = new THREE.BoxGeometry(0.075, 0.022, 0.026);
    this.leftBrow = new THREE.Mesh(browGeo, earMat);
    this.leftBrow.position.set(-0.08, 0.084, -0.148);
    this.leftBrow.rotation.z = -0.35;
    this.leftBrow.visible = false;

    this.rightBrow = new THREE.Mesh(browGeo, earMat);
    this.rightBrow.position.set(0.08, 0.084, -0.148);
    this.rightBrow.rotation.z = 0.35;
    this.rightBrow.visible = false;
    this.headGroup.add(this.leftBrow, this.rightBrow);

    // Orelhas articuladas com pivô no topo
    const earGeo = new THREE.BoxGeometry(0.08, 0.16, 0.1);
    earGeo.translate(0, -0.07, 0);
    this.leftEar = new THREE.Mesh(earGeo, earMat);
    this.leftEar.position.set(-0.17, 0.09, -0.02);
    this.leftEar.rotation.z = 0.22;

    this.rightEar = new THREE.Mesh(earGeo, earMat);
    this.rightEar.position.set(0.17, 0.09, -0.02);
    this.rightEar.rotation.z = -0.22;
    this.headGroup.add(this.leftEar, this.rightEar);

    // 2 anéis sonoros vermelhos/laranjas de latido saindo do focinho (Onda 2)
    const barkRingGeo = new THREE.TorusGeometry(0.09, 0.016, 6, 18);
    const barkMat1 = new THREE.MeshBasicMaterial({
      color: '#ff4d4f',
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    });
    const barkMat2 = new THREE.MeshBasicMaterial({
      color: '#ff922b',
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
    });
    const barkRing1 = new THREE.Mesh(barkRingGeo, barkMat1);
    barkRing1.position.set(0, -0.02, -0.29);
    barkRing1.visible = false;

    const barkRing2 = new THREE.Mesh(barkRingGeo, barkMat2);
    barkRing2.position.set(0, -0.02, -0.29);
    barkRing2.visible = false;

    this.barkRings = [barkRing1, barkRing2];
    this.headGroup.add(barkRing1, barkRing2);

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

  /**
   * Controla a marcha das 4 patas + gingado de corpo e orelhas ao patrulhar (Onda 2).
   */
  public setWalkCycle(phase: number, moving: boolean): void {
    this.walkPhase = phase;
    this.isWalking = moving;

    if (!moving) {
      for (const leg of this.legs) {
        leg.rotation.x = 0;
      }
      this.bodyGroup.rotation.z = 0;
      this.bodyGroup.rotation.x = 0;
      if (!this.isSpotted && !this.isDistracted) {
        this.leftEar.rotation.set(0, 0, 0.22);
        this.rightEar.rotation.set(0, 0, -0.22);
      }
      return;
    }

    const swing = Math.sin(phase) * 0.52;
    this.legs[0].rotation.x = swing; // frontLeft
    this.legs[3].rotation.x = swing; // backRight
    this.legs[1].rotation.x = -swing; // frontRight
    this.legs[2].rotation.x = -swing; // backLeft

    this.bodyGroup.position.y = Math.abs(Math.sin(phase)) * 0.036;
    this.bodyGroup.rotation.z = Math.sin(phase) * 0.065;

    if (!this.isSpotted) {
      const earBounce = Math.abs(Math.sin(phase)) * 0.16;
      this.leftEar.rotation.z = 0.22 + earBounce;
      this.rightEar.rotation.z = -0.22 - earBounce;
      this.leftEar.rotation.x = Math.cos(phase) * 0.12;
      this.rightEar.rotation.x = -Math.cos(phase) * 0.12;
    }
  }

  public setWorldPose(pose: Pose3D): void {
    if (this.hasLastWorldPose) {
      const dist = Math.hypot(pose.x - this.lastWorldX, pose.z - this.lastWorldZ);
      const rawYawDiff = ((pose.yawDeg - this.lastWorldYaw + 540) % 360) - 180;
      const yawDiff = Math.abs(rawYawDiff);

      if (dist > 0.002 && dist < 1.5) {
        this.walkPhase += dist * Math.PI * 3.2;
        this.walkDecayTimer = 0.12;
        this.setWalkCycle(this.walkPhase, true);
      } else if (yawDiff > 0.2 && yawDiff < 90) {
        this.walkPhase += ((yawDiff * Math.PI) / 180) * 4.0;
        this.walkDecayTimer = 0.1;
        this.setWalkCycle(this.walkPhase, true);
      } else if (dist >= 1.5) {
        this.walkDecayTimer = 0;
        this.setWalkCycle(0, false);
      }
    }

    this.hasLastWorldPose = true;
    this.lastWorldX = pose.x;
    this.lastWorldZ = pose.z;
    this.lastWorldYaw = pose.yawDeg;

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
    const wx = gx * tileSize;
    const wz = gz * tileSize;
    this.hasLastWorldPose = true;
    this.lastWorldX = wx;
    this.lastWorldZ = wz;
    this.lastWorldYaw = yawDeg;
    this.root.position.set(wx, heightY, wz);
    this.root.rotation.y = yawDegToThreeRotationY(yawDeg);
    this.walkDecayTimer = 0;
    this.setWalkCycle(0, false);
  }

  public setDistracted(distracted: boolean): void {
    if (distracted && !this.isDistracted) {
      this.distractedElapsed = 0;
    }
    this.isDistracted = distracted;
    this.distractedBadge.visible = distracted && !this.isSpotted;
    if (!distracted && !this.isSpotted) {
      this.headGroup.rotation.z = 0;
      this.distractedBadge.scale.setScalar(1);
      this.distractedBadge.rotation.y = 0;
      if (!this.isWalking) {
        this.leftEar.rotation.set(0, 0, 0.22);
        this.rightEar.rotation.set(0, 0, -0.22);
      }
    }
    if (!this.isSpotted) {
      this.applyVisionColors();
    }
  }

  public setSpotted(spotted: boolean): void {
    if (spotted && !this.isSpotted) {
      this.spottedElapsed = 0;
    }
    this.isSpotted = spotted;
    this.alertBadge.visible = spotted;
    this.leftBrow.visible = spotted;
    this.rightBrow.visible = spotted;

    if (spotted) {
      this.distractedBadge.visible = false;
      this.nextTurnIndicator.visible = false;
      this.tailGroup.rotation.set(-0.38, 0, 0);
      this.leftEar.rotation.set(-0.22, 0, 0.14);
      this.rightEar.rotation.set(-0.22, 0, -0.14);
      this.visionMat.color.set('#ff4d4f');
      this.visionMat.opacity = 0.54;
      this.visionBorderMat.color.set('#ffc9c9');
      this.visionBorderMat.opacity = 0.96;
      this.visionBeamMat.color.set('#ff4d4f');
      this.visionBeamMat.opacity = 0.28;
    } else {
      for (const ring of this.barkRings) {
        ring.visible = false;
        ring.scale.setScalar(1);
      }
      this.alertBadge.scale.setScalar(1);
      this.headGroup.position.set(0, DOG_HEAD_BASE_Y, DOG_HEAD_BASE_Z);
      this.headGroup.rotation.set(0, 0, 0);
      this.tailGroup.rotation.set(0, 0, 0);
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
    const dt =
      this.lastIdleTime !== null
        ? Math.max(0.001, Math.min(0.1, elapsedSeconds - this.lastIdleTime))
        : 0.016;
    this.lastIdleTime = elapsedSeconds;

    if (this.isWalking && this.walkDecayTimer > 0) {
      this.walkDecayTimer -= dt;
      if (this.walkDecayTimer <= 0) {
        this.setWalkCycle(this.walkPhase, false);
      }
    }

    if (this.isSpotted) {
      this.spottedElapsed += dt;

      // Cauda rígida e ereta (para de abanar feliz!)
      this.tailGroup.rotation.z = 0;
      this.tailGroup.rotation.x = -0.38;

      this.leftBrow.visible = true;
      this.rightBrow.visible = true;
      this.leftEar.rotation.set(-0.22, 0, 0.14);
      this.rightEar.rotation.set(-0.22, 0, -0.14);

      // Movimento de latido: recua e projeta 2x por ciclo
      const cycle = this.spottedElapsed % 1.05;
      let headZOffset = 0;
      let headRotX = 0;
      let barkP: number | null = null;
      if (cycle < 0.28) {
        barkP = cycle / 0.28;
      } else if (cycle >= 0.32 && cycle < 0.6) {
        barkP = (cycle - 0.32) / 0.28;
      }

      if (barkP !== null) {
        if (barkP < 0.35) {
          const rp = barkP / 0.35;
          headZOffset = 0.045 * rp;
          headRotX = -0.15 * rp;
        } else if (barkP < 0.72) {
          const fp = (barkP - 0.35) / 0.37;
          headZOffset = 0.045 - 0.12 * fp;
          headRotX = -0.15 + 0.33 * fp;
        } else {
          const sp = (barkP - 0.72) / 0.28;
          headZOffset = -0.075 * (1 - sp);
          headRotX = 0.18 * (1 - sp);
        }
      }

      this.headGroup.position.set(0, DOG_HEAD_BASE_Y, DOG_HEAD_BASE_Z + headZOffset);
      this.headGroup.rotation.set(headRotX, 0, 0);

      // Pop-in elástico no emblema "!"
      const popT = Math.min(1, this.spottedElapsed / 0.28);
      const popScale =
        popT < 1
          ? 0.45 + 0.55 * popT + Math.sin(popT * Math.PI) * 0.38
          : 1 + Math.sin(elapsedSeconds * 10) * 0.08;
      this.alertBadge.scale.setScalar(popScale);
      this.alertBadge.position.y = Math.abs(Math.sin(elapsedSeconds * 8)) * 0.05;

      // 2 anéis sonoros vermelhos/laranjas pulsando saindo do focinho
      this.barkRings.forEach((ring, idx) => {
        ring.visible = true;
        const phase = (this.spottedElapsed * 2.2 + idx * 0.5) % 1;
        ring.position.set(0, -0.02, -0.28 - phase * 0.38);
        ring.scale.setScalar(0.55 + phase * 1.45);
        const mat = ring.material as THREE.MeshBasicMaterial;
        mat.opacity = Math.max(0, (1 - phase) * 0.92);
      });

      if (!this.isWalking) {
        this.bodyGroup.position.y = Math.abs(Math.sin(elapsedSeconds * 6)) * 0.018;
      }
    } else if (this.isDistracted) {
      this.distractedElapsed += dt;

      for (const ring of this.barkRings) {
        ring.visible = false;
      }
      this.leftBrow.visible = false;
      this.rightBrow.visible = false;

      // Cabeça tombada curiosa (0.22 rad) + orelha levantada
      this.headGroup.position.set(0, DOG_HEAD_BASE_Y, DOG_HEAD_BASE_Z);
      this.headGroup.rotation.set(0, 0, 0.22 + Math.sin(elapsedSeconds * 3.2) * 0.04);
      if (!this.isWalking) {
        this.leftEar.rotation.set(-0.24, 0, 0.56);
        this.rightEar.rotation.set(0, 0, -0.22);
        this.bodyGroup.position.y = Math.sin(elapsedSeconds * 3.1 + this.currentGridPose.x) * 0.012;
      }

      this.tailGroup.rotation.x = 0;
      this.tailGroup.rotation.z = Math.sin(elapsedSeconds * 3.4) * 0.18;

      // Emblema "?" gira suavemente com pop elástico
      if (this.distractedBadge.visible) {
        const popT = Math.min(1, this.distractedElapsed / 0.28);
        const popScale =
          popT < 1 ? 0.45 + 0.55 * popT + Math.sin(popT * Math.PI) * 0.34 : 1;
        this.distractedBadge.scale.setScalar(popScale);
        this.distractedBadge.rotation.y = elapsedSeconds * 2.2;
        this.distractedBadge.position.y = Math.sin(elapsedSeconds * 4.5) * 0.03;
      }
    } else {
      for (const ring of this.barkRings) {
        ring.visible = false;
      }
      this.leftBrow.visible = false;
      this.rightBrow.visible = false;
      this.headGroup.position.set(0, DOG_HEAD_BASE_Y, DOG_HEAD_BASE_Z);
      this.headGroup.rotation.set(0, 0, 0);
      this.tailGroup.rotation.x = 0;
      this.tailGroup.rotation.z = Math.sin(elapsedSeconds * 5.0) * 0.25;

      if (!this.isWalking) {
        this.bodyGroup.position.y = Math.sin(elapsedSeconds * 3.1 + this.currentGridPose.x) * 0.012;
        this.leftEar.rotation.set(0, 0, 0.22);
        this.rightEar.rotation.set(0, 0, -0.22);
      }
    }

    if (this.nextTurnIndicator.visible) {
      const pulse = 0.94 + Math.sin(elapsedSeconds * 4.5) * 0.08;
      this.nextTurnIndicator.scale.set(pulse, 1, pulse);
      this.nextTurnMat.opacity = 0.65 + (Math.sin(elapsedSeconds * 4.5) + 1) * 0.15;
    }
  }
}
