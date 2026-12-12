import * as THREE from 'three';
import type { CarriedItemInfo, CatMood, Pose3D } from '../types';
import { yawDegToThreeRotationY } from './gridCoordinates';
import { createCollectibleVisualGroup } from './itemMeshes';

/** Altura base do pivô de ombro/quadril das patinhas (com geometria transladada em -0.06). */
export const CAT_PAW_BASE_Y = 0.12;

interface MoodRestPose {
  eyeScaleX: number;
  eyeScaleY: number;
  headRotZ: number;
  leftEarRotX: number;
  leftEarRotZ: number;
  rightEarRotX: number;
  rightEarRotZ: number;
  tailScaleXZ: number;
}

const MOOD_REST_POSES: Record<CatMood, MoodRestPose> = {
  neutral: {
    eyeScaleX: 1,
    eyeScaleY: 1,
    headRotZ: 0,
    leftEarRotX: 0,
    leftEarRotZ: 0,
    rightEarRotX: 0,
    rightEarRotZ: 0,
    tailScaleXZ: 1,
  },
  curious: {
    eyeScaleX: 1.06,
    eyeScaleY: 1.06,
    headRotZ: 0.16,
    leftEarRotX: -0.18,
    leftEarRotZ: 0.12,
    rightEarRotX: 0.04,
    rightEarRotZ: -0.06,
    tailScaleXZ: 1,
  },
  determined: {
    eyeScaleX: 1,
    eyeScaleY: 0.88,
    headRotZ: 0,
    leftEarRotX: -0.12,
    leftEarRotZ: -0.04,
    rightEarRotX: -0.12,
    rightEarRotZ: 0.04,
    tailScaleXZ: 1,
  },
  scared: {
    eyeScaleX: 1.32,
    eyeScaleY: 1.32,
    headRotZ: 0,
    leftEarRotX: 0.48,
    leftEarRotZ: 0.28,
    rightEarRotX: 0.48,
    rightEarRotZ: -0.28,
    tailScaleXZ: 1.45,
  },
  dizzy: {
    eyeScaleX: 1,
    eyeScaleY: 1,
    headRotZ: 0.08,
    leftEarRotX: 0.16,
    leftEarRotZ: 0.36,
    rightEarRotX: -0.2,
    rightEarRotZ: 0.24,
    tailScaleXZ: 1,
  },
  happy: {
    eyeScaleX: 1,
    eyeScaleY: 1,
    headRotZ: 0,
    leftEarRotX: -0.1,
    leftEarRotZ: 0.06,
    rightEarRotX: -0.1,
    rightEarRotZ: -0.06,
    tailScaleXZ: 1,
  },
  hint: {
    eyeScaleX: 1.1,
    eyeScaleY: 1.1,
    headRotZ: 0.12,
    leftEarRotX: -0.16,
    leftEarRotZ: 0.1,
    rightEarRotX: -0.06,
    rightEarRotZ: -0.06,
    tailScaleXZ: 1,
  },
};

const HAPPY_NUDGE_DURATION = 0.42;

/**
 * Rig procedural low-poly/voxel do Gatinho Aventureiro (V-06 / ADR-001 / ADR-008 / Onda 2).
 * Convenção ADR-008: a frente local do gatinho aponta para -Z.
 */
export class CharacterRig {
  public readonly root: THREE.Group;
  public readonly bodyGroup: THREE.Group;
  public readonly headGroup: THREE.Group;
  public readonly leftEyeGroup: THREE.Group;
  public readonly rightEyeGroup: THREE.Group;
  public readonly dizzyEyesGroup: THREE.Group;
  public readonly happyEyesGroup: THREE.Group;
  public readonly cheeksGroup: THREE.Group;
  public readonly leftBrow: THREE.Mesh;
  public readonly rightBrow: THREE.Mesh;
  public readonly leftEarGroup: THREE.Group;
  public readonly rightEarGroup: THREE.Group;
  public readonly tailGroup: THREE.Group;
  public readonly tailMidGroup: THREE.Group;
  public readonly tailTipGroup: THREE.Group;
  public readonly scarfTailGroup: THREE.Group;
  public readonly guideArrow: THREE.Group;
  public readonly carriedSlot: THREE.Group;
  public readonly paws: {
    frontLeft: THREE.Mesh;
    frontRight: THREE.Mesh;
    backLeft: THREE.Mesh;
    backRight: THREE.Mesh;
  };

  private readonly torsoGroup: THREE.Group;
  private readonly guideMat: THREE.MeshStandardMaterial;
  private hiding = false;
  private crouchProgress = 0;
  private mood: CatMood = 'neutral';

  // Estado de piscar automático natural e micro-mexida de orelha no idle (Onda 1)
  private blinkCooldown = 3.0;
  private blinkTimer = 0;
  private blinkPendingDouble = false;
  private earFlickCooldown = 3.6;
  private earFlickTimer = 0;
  private earFlickSide: -1 | 1 = 1;

  // Timer da reação feliz ao encaixar bloco (Onda 2)
  private happyNudgeTimer = 0;

  constructor() {
    this.root = new THREE.Group();
    this.bodyGroup = new THREE.Group();
    this.torsoGroup = new THREE.Group();
    this.headGroup = new THREE.Group();
    this.leftEyeGroup = new THREE.Group();
    this.rightEyeGroup = new THREE.Group();
    this.dizzyEyesGroup = new THREE.Group();
    this.happyEyesGroup = new THREE.Group();
    this.cheeksGroup = new THREE.Group();
    this.leftEarGroup = new THREE.Group();
    this.rightEarGroup = new THREE.Group();
    this.tailGroup = new THREE.Group();
    this.tailMidGroup = new THREE.Group();
    this.tailTipGroup = new THREE.Group();
    this.scarfTailGroup = new THREE.Group();
    this.guideArrow = new THREE.Group();
    this.carriedSlot = new THREE.Group();
    this.carriedSlot.position.set(0, 0.56, 0.14);
    this.bodyGroup.add(this.carriedSlot);

    const furMat = new THREE.MeshStandardMaterial({ color: '#f28c38', roughness: 0.65 });
    const creamMat = new THREE.MeshStandardMaterial({ color: '#fff3dc', roughness: 0.7 });
    const innerEarMat = new THREE.MeshStandardMaterial({ color: '#ffa6b8', roughness: 0.7 });
    const noseMat = new THREE.MeshStandardMaterial({ color: '#ff758f', roughness: 0.45 });
    const eyeMat = new THREE.MeshStandardMaterial({ color: '#1f1d1c', roughness: 0.25 });
    const browMat = new THREE.MeshStandardMaterial({ color: '#6b3b16', roughness: 0.55 });
    const whiskerMat = new THREE.MeshStandardMaterial({ color: '#4a3a30', roughness: 0.5 });
    const scarfMat = new THREE.MeshStandardMaterial({ color: '#e85d75', roughness: 0.55 });
    const scarfTailMat = new THREE.MeshStandardMaterial({ color: '#d64560', roughness: 0.58 });
    const eyeSparkleMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      emissive: '#ffffff',
      emissiveIntensity: 0.4,
    });
    const cheekMat = new THREE.MeshStandardMaterial({
      color: '#ff7aa2',
      emissive: '#ff4d84',
      emissiveIntensity: 0.55,
      roughness: 0.5,
    });
    const packMat = new THREE.MeshStandardMaterial({ color: '#4fb477', roughness: 0.65 });
    const buckleMat = new THREE.MeshStandardMaterial({ color: '#f5b700', roughness: 0.35 });

    // Corpinho alongado ao longo do eixo Z
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.24, 0.42), furMat);
    torso.position.set(0, 0.22, 0.02);
    torso.castShadow = true;
    torso.receiveShadow = true;
    this.torsoGroup.add(torso);

    // Barriguinha creme
    const belly = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 0.34), creamMat);
    belly.position.set(0, 0.16, 0.01);
    this.torsoGroup.add(belly);

    // Lenço / coleira de aventureiro ao redor do pescoço
    const scarfBand = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.06, 0.14), scarfMat);
    scarfBand.position.set(0, 0.31, -0.14);
    this.torsoGroup.add(scarfBand);

    const scarfKnot = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 0.05), scarfMat);
    scarfKnot.position.set(0, 0.27, -0.21);
    scarfKnot.rotation.z = Math.PI / 4;
    this.torsoGroup.add(scarfKnot);

    // Pontinha articulada do lenço atrás do pescoço (Onda 2)
    this.scarfTailGroup.position.set(0.09, 0.32, -0.07);
    const scarfRibbonMainGeo = new THREE.BoxGeometry(0.058, 0.022, 0.15);
    scarfRibbonMainGeo.translate(0, -0.015, 0.075);
    const scarfRibbonMain = new THREE.Mesh(scarfRibbonMainGeo, scarfMat);
    scarfRibbonMain.rotation.y = 0.24;
    scarfRibbonMain.castShadow = true;

    const scarfRibbonSubGeo = new THREE.BoxGeometry(0.044, 0.018, 0.11);
    scarfRibbonSubGeo.translate(-0.02, -0.038, 0.055);
    const scarfRibbonSub = new THREE.Mesh(scarfRibbonSubGeo, scarfTailMat);
    scarfRibbonSub.rotation.y = 0.06;
    scarfRibbonSub.castShadow = true;

    this.scarfTailGroup.add(scarfRibbonMain, scarfRibbonSub);
    this.torsoGroup.add(this.scarfTailGroup);

    // Mochilinha de aventureiro nas costas (+Z)
    const backpack = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.18, 0.14), packMat);
    backpack.position.set(0, 0.34, 0.12);
    backpack.castShadow = true;
    this.torsoGroup.add(backpack);

    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, 0.03), buckleMat);
    buckle.position.set(0, 0.34, 0.195);
    this.torsoGroup.add(buckle);

    this.bodyGroup.add(this.torsoGroup);

    // Quatro patinhas com pivô no ombro/quadril (y = 0.12, geometria transladada em -0.06)
    const pawGeo = new THREE.BoxGeometry(0.1, 0.12, 0.1);
    pawGeo.translate(0, -0.06, 0);

    const frontLeft = new THREE.Mesh(pawGeo, creamMat);
    frontLeft.position.set(-0.1, CAT_PAW_BASE_Y, -0.12);
    frontLeft.castShadow = true;

    const frontRight = new THREE.Mesh(pawGeo, creamMat);
    frontRight.position.set(0.1, CAT_PAW_BASE_Y, -0.12);
    frontRight.castShadow = true;

    const backLeft = new THREE.Mesh(pawGeo, creamMat);
    backLeft.position.set(-0.1, CAT_PAW_BASE_Y, 0.14);
    backLeft.castShadow = true;

    const backRight = new THREE.Mesh(pawGeo, creamMat);
    backRight.position.set(0.1, CAT_PAW_BASE_Y, 0.14);
    backRight.castShadow = true;

    this.paws = { frontLeft, frontRight, backLeft, backRight };
    this.bodyGroup.add(frontLeft, frontRight, backLeft, backRight);

    // Cabeça voltada para -Z
    this.headGroup.position.set(0, 0.44, -0.15);

    const head = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.28, 0.3), furMat);
    head.castShadow = true;
    this.headGroup.add(head);

    // Orelhas pontudas com pivô na base (leftEarGroup / rightEarGroup)
    const earGeo = new THREE.ConeGeometry(0.075, 0.14, 4);
    const innerEarGeo = new THREE.ConeGeometry(0.042, 0.09, 4);

    this.leftEarGroup.position.set(-0.11, 0.13, -0.02);
    const leftEar = new THREE.Mesh(earGeo, furMat);
    leftEar.position.set(0, 0.07, 0);
    leftEar.rotation.y = Math.PI / 4;
    leftEar.rotation.z = 0.12;
    leftEar.castShadow = true;

    const leftInner = new THREE.Mesh(innerEarGeo, innerEarMat);
    leftInner.position.set(0, 0.06, -0.02);
    leftInner.rotation.y = Math.PI / 4;
    leftInner.rotation.z = 0.12;
    this.leftEarGroup.add(leftEar, leftInner);

    this.rightEarGroup.position.set(0.11, 0.13, -0.02);
    const rightEar = new THREE.Mesh(earGeo, furMat);
    rightEar.position.set(0, 0.07, 0);
    rightEar.rotation.y = Math.PI / 4;
    rightEar.rotation.z = -0.12;
    rightEar.castShadow = true;

    const rightInner = new THREE.Mesh(innerEarGeo, innerEarMat);
    rightInner.position.set(0, 0.06, -0.02);
    rightInner.rotation.y = Math.PI / 4;
    rightInner.rotation.z = -0.12;
    this.rightEarGroup.add(rightEar, rightInner);

    this.headGroup.add(this.leftEarGroup, this.rightEarGroup);

    // Focinho, narizinho e bigodes fofos (ADR-001 / V-06)
    const muzzle = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.1, 0.06), creamMat);
    muzzle.position.set(0, -0.05, -0.16);
    this.headGroup.add(muzzle);

    const nose = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.04, 0.03), noseMat);
    nose.position.set(0, -0.02, -0.19);
    this.headGroup.add(nose);

    const whiskerGeo = new THREE.BoxGeometry(0.11, 0.012, 0.012);
    const whiskerAngles = [-0.16, 0, 0.16];
    for (const side of [-1, 1] as const) {
      whiskerAngles.forEach((angle, idx) => {
        const whisker = new THREE.Mesh(whiskerGeo, whiskerMat);
        whisker.position.set(side * 0.145, -0.032 - (idx - 1) * 0.022, -0.165);
        whisker.rotation.z = side * angle;
        whisker.rotation.y = -side * 0.18;
        this.headGroup.add(whisker);
      });
    }

    // Olhos normais com brilho agrupados no centro de cada olho (leftEyeGroup / rightEyeGroup)
    const eyeGeo = new THREE.BoxGeometry(0.055, 0.065, 0.03);
    const sparkleGeo = new THREE.BoxGeometry(0.02, 0.02, 0.015);

    this.leftEyeGroup.position.set(-0.085, 0.03, -0.155);
    const leftEye = new THREE.Mesh(eyeGeo, eyeMat);
    const leftSparkle = new THREE.Mesh(sparkleGeo, eyeSparkleMat);
    leftSparkle.position.set(0.01, 0.018, -0.013);
    this.leftEyeGroup.add(leftEye, leftSparkle);

    this.rightEyeGroup.position.set(0.085, 0.03, -0.155);
    const rightEye = new THREE.Mesh(eyeGeo, eyeMat);
    const rightSparkle = new THREE.Mesh(sparkleGeo, eyeSparkleMat);
    rightSparkle.position.set(0.01, 0.018, -0.013);
    this.rightEyeGroup.add(rightEye, rightSparkle);

    // Sobrancelhas expressivas (visíveis no mood `determined`)
    const browGeo = new THREE.BoxGeometry(0.072, 0.018, 0.024);
    this.leftBrow = new THREE.Mesh(browGeo, browMat);
    this.leftBrow.position.set(-0.085, 0.084, -0.16);
    this.leftBrow.rotation.z = -0.32;
    this.leftBrow.visible = false;

    this.rightBrow = new THREE.Mesh(browGeo, browMat);
    this.rightBrow.position.set(0.085, 0.084, -0.16);
    this.rightBrow.rotation.z = 0.32;
    this.rightBrow.visible = false;

    // Olhos tontos em "X" cruzado (visíveis no mood `dizzy`)
    const crossBarGeo = new THREE.BoxGeometry(0.068, 0.016, 0.024);
    for (const side of [-1, 1] as const) {
      const eyeX = new THREE.Group();
      eyeX.position.set(side * 0.085, 0.03, -0.158);
      const barA = new THREE.Mesh(crossBarGeo, eyeMat);
      barA.rotation.z = Math.PI / 4;
      const barB = new THREE.Mesh(crossBarGeo, eyeMat);
      barB.rotation.z = -Math.PI / 4;
      eyeX.add(barA, barB);
      this.dizzyEyesGroup.add(eyeX);
    }
    this.dizzyEyesGroup.visible = false;

    // Olhos felizes em arco sorridente "^ ^" (visíveis no mood `happy`)
    const happyArcGeo = new THREE.TorusGeometry(0.03, 0.0095, 6, 10, Math.PI);
    for (const side of [-1, 1] as const) {
      const happyArc = new THREE.Mesh(happyArcGeo, eyeMat);
      happyArc.position.set(side * 0.085, 0.02, -0.158);
      this.happyEyesGroup.add(happyArc);
    }
    this.happyEyesGroup.visible = false;

    // Bochechas rosadas emissivas (visíveis em `happy` e `hint`)
    const cheekGeo = new THREE.BoxGeometry(0.052, 0.026, 0.018);
    const leftCheek = new THREE.Mesh(cheekGeo, cheekMat);
    leftCheek.position.set(-0.125, -0.026, -0.152);
    const rightCheek = new THREE.Mesh(cheekGeo, cheekMat);
    rightCheek.position.set(0.125, -0.026, -0.152);
    this.cheeksGroup.add(leftCheek, rightCheek);
    this.cheeksGroup.visible = false;

    this.headGroup.add(
      this.leftEyeGroup,
      this.rightEyeGroup,
      this.leftBrow,
      this.rightBrow,
      this.dizzyEyesGroup,
      this.happyEyesGroup,
      this.cheeksGroup,
    );
    this.bodyGroup.add(this.headGroup);

    // Rabinho multi-segmento (3 elos encadeados: tailGroup -> tailMidGroup -> tailTipGroup)
    this.tailGroup.position.set(0, 0.26, 0.22);
    const tailBase = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.046, 0.13, 6), furMat);
    tailBase.position.set(0, 0.05, 0.045);
    tailBase.rotation.x = Math.PI / 4;
    tailBase.castShadow = true;
    this.tailGroup.add(tailBase);

    this.tailMidGroup.position.set(0, 0.095, 0.09);
    const tailMid = new THREE.Mesh(new THREE.CylinderGeometry(0.031, 0.038, 0.12, 6), furMat);
    tailMid.position.set(0, 0.052, 0.032);
    tailMid.rotation.x = Math.PI / 5;
    tailMid.castShadow = true;
    this.tailMidGroup.add(tailMid);

    this.tailTipGroup.position.set(0, 0.102, 0.062);
    const tailTip = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.031, 0.1, 6), creamMat);
    tailTip.position.set(0, 0.046, 0.016);
    tailTip.rotation.x = Math.PI / 8;
    tailTip.castShadow = true;
    const tailCap = new THREE.Mesh(new THREE.SphereGeometry(0.024, 6, 6), creamMat);
    tailCap.position.set(0, 0.092, 0.034);
    this.tailTipGroup.add(tailTip, tailCap);

    this.tailMidGroup.add(this.tailTipGroup);
    this.tailGroup.add(this.tailMidGroup);
    this.bodyGroup.add(this.tailGroup);

    this.root.add(this.bodyGroup);

    // Seta guia brilhante com contorno escuro de alto contraste (V-06 — legível até sobre areia)
    const outlineMat = new THREE.MeshBasicMaterial({ color: '#2b2520' });
    const arrowOutlineHead = new THREE.Mesh(new THREE.ConeGeometry(0.145, 0.22, 4), outlineMat);
    arrowOutlineHead.rotation.x = -Math.PI / 2;
    arrowOutlineHead.rotation.z = Math.PI / 4;
    arrowOutlineHead.scale.set(1, 1, 0.35);
    arrowOutlineHead.position.set(0, 0.018, -0.425);

    const arrowOutlineShaft = new THREE.Mesh(
      new THREE.BoxGeometry(0.11, 0.018, 0.15),
      outlineMat,
    );
    arrowOutlineShaft.position.set(0, 0.016, -0.315);

    this.guideMat = new THREE.MeshStandardMaterial({
      color: '#ffd43b',
      emissive: '#f59f00',
      emissiveIntensity: 0.5,
      roughness: 0.28,
    });
    const arrowHead = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.18, 4), this.guideMat);
    arrowHead.rotation.x = -Math.PI / 2;
    arrowHead.rotation.z = Math.PI / 4;
    arrowHead.scale.set(1, 1, 0.55);
    arrowHead.position.set(0, 0.038, -0.42);

    const arrowShaft = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.026, 0.125), this.guideMat);
    arrowShaft.position.set(0, 0.032, -0.32);

    this.guideArrow.add(arrowOutlineHead, arrowOutlineShaft, arrowHead, arrowShaft);
    this.root.add(this.guideArrow);
  }

  /**
   * Posiciona o gatinho no espaço 3D usando a convenção unificada Pose3D (ADR-008).
   */
  public setPose(pose: Pose3D): void {
    this.root.position.set(pose.x, pose.y, pose.z);
    this.root.rotation.y = yawDegToThreeRotationY(pose.yawDeg);
  }

  /**
   * Retorna a expressão facial atual do gatinho (Onda 2).
   */
  public getMood(): CatMood {
    return this.mood;
  }

  /**
   * Aplica uma expressão facial reativa (olhos, sobrancelhas, bochechas, orelhas e rabo eriçado).
   */
  public setMood(mood: CatMood): void {
    this.mood = mood;
    const cfg = MOOD_REST_POSES[mood];

    const showNormalEyes = mood !== 'dizzy' && mood !== 'happy';
    this.leftEyeGroup.visible = showNormalEyes;
    this.rightEyeGroup.visible = showNormalEyes;
    this.dizzyEyesGroup.visible = mood === 'dizzy';
    this.happyEyesGroup.visible = mood === 'happy';
    this.cheeksGroup.visible = mood === 'happy' || mood === 'hint';

    const showBrows = mood === 'determined';
    this.leftBrow.visible = showBrows;
    this.rightBrow.visible = showBrows;
    if (showBrows) {
      this.leftBrow.rotation.z = -0.32;
      this.rightBrow.rotation.z = 0.32;
    }

    this.leftEyeGroup.scale.set(cfg.eyeScaleX, cfg.eyeScaleY, 1);
    this.rightEyeGroup.scale.set(cfg.eyeScaleX, cfg.eyeScaleY, 1);
    this.tailGroup.scale.set(cfg.tailScaleXZ, 1, cfg.tailScaleXZ);

    this.leftEarGroup.rotation.set(cfg.leftEarRotX, 0, cfg.leftEarRotZ);
    this.rightEarGroup.rotation.set(cfg.rightEarRotX, 0, cfg.rightEarRotZ);
    this.headGroup.rotation.z = cfg.headRotZ;
  }

  /**
   * Dispara uma reação curta e alegre (0.42s) ao encaixar um bloco no workspace (Onda 2).
   */
  public nudgeHappy(): void {
    this.happyNudgeTimer = HAPPY_NUDGE_DURATION;
  }

  /**
   * Indica se a reação alegre de encaixe de bloco ainda está ativa.
   */
  public isNudgingHappy(): boolean {
    return this.happyNudgeTimer > 0;
  }

  /**
   * Aplica onda senoidal defasada nos 3 elos do rabo (tailGroup -> tailMidGroup -> tailTipGroup).
   */
  public applyTailWave(phase: number, amplitude = 0.28): void {
    this.tailGroup.rotation.z = Math.sin(phase) * amplitude;
    this.tailMidGroup.rotation.z = Math.sin(phase - 0.7) * (amplitude * 0.95);
    this.tailTipGroup.rotation.z = Math.sin(phase - 1.4) * (amplitude * 0.9);
  }

  /**
   * Retorna o progresso contínuo atual de agachamento (0 = em pé, 1 = escondido).
   */
  public getCrouchProgress(): number {
    return this.crouchProgress;
  }

  /**
   * Indica se o gatinho está logicamente no estado escondido.
   */
  public isHiding(): boolean {
    return this.hiding;
  }

  /**
   * Aplica squash & stretch no corpo preservando volume (sx = sz = 1 / sqrt(sy)).
   */
  public applyVolumeScale(sy: number): void {
    const safeSy = Math.max(0.4, sy);
    const sxz = 1 / Math.sqrt(safeSy);
    this.bodyGroup.scale.set(sxz, safeSy, sxz);
  }

  /**
   * Aplica interpolação contínua de agachamento (0 = em pé, 1 = escondido na grama alta)
   * preservando a proporção fofa da cabeça espiando entre as folhas (V-06 / Obs. A).
   */
  public applyCrouchProgress(t: number): void {
    const clamped = Math.max(0, Math.min(1, t));
    this.crouchProgress = clamped;
    this.bodyGroup.position.set(0, -0.05 * clamped, 0);
    this.torsoGroup.scale.set(1 + 0.08 * clamped, 1 - 0.34 * clamped, 1 + 0.06 * clamped);
    this.torsoGroup.position.y = -0.03 * clamped;
    this.headGroup.position.set(0, 0.44 - 0.13 * clamped, -0.15 - 0.03 * clamped);
    this.headGroup.rotation.set(0.14 * clamped, 0, MOOD_REST_POSES[this.mood].headRotZ);
    this.tailGroup.position.y = 0.26 - 0.08 * clamped;
    const pawY = CAT_PAW_BASE_Y - 0.025 * clamped;
    this.paws.frontLeft.position.y = pawY;
    this.paws.frontRight.position.y = pawY;
    this.paws.backLeft.position.y = pawY;
    this.paws.backRight.position.y = pawY;
  }

  /**
   * Restaura instantaneamente o corpo, membros e expressão para postura neutra (ou agachada se escondido).
   * Usado em resets completos (`resetToPose`) — evite chamar em transições entre blocos.
   */
  public resetPoseTransforms(): void {
    this.happyNudgeTimer = 0;
    this.bodyGroup.rotation.set(0, 0, 0);
    this.bodyGroup.scale.set(1, 1, 1);
    this.paws.frontLeft.rotation.set(0, 0, 0);
    this.paws.frontRight.rotation.set(0, 0, 0);
    this.paws.backLeft.rotation.set(0, 0, 0);
    this.paws.backRight.rotation.set(0, 0, 0);
    this.tailGroup.rotation.set(0, 0, 0);
    this.tailMidGroup.rotation.set(0, 0, 0);
    this.tailTipGroup.rotation.set(0, 0, 0);
    this.scarfTailGroup.rotation.set(0, 0, 0);
    this.setMood('neutral');
    this.applyCrouchProgress(this.hiding ? 1 : 0);
  }

  /**
   * Alterna o estado escondido na grama alta (Bloco C / Obs. A).
   * Quando `immediate === false`, apenas atualiza o estado lógico sem dar snap visual.
   */
  public setHiding(hiding: boolean, immediate = true): void {
    this.hiding = hiding;
    if (immediate) {
      this.resetPoseTransforms();
    }
  }

  /**
   * Retorno amortecido suave das transformações para o repouso respeitando `crouchProgress` e `mood`.
   */
  public dampToRest(dt: number): void {
    const safeDt = Math.max(0.001, Math.min(0.1, dt));
    const factor = 1 - Math.exp(-12 * safeDt);
    const c = this.crouchProgress;
    const moodCfg = MOOD_REST_POSES[this.mood];

    this.bodyGroup.scale.x += (1 - this.bodyGroup.scale.x) * factor;
    this.bodyGroup.scale.y += (1 - this.bodyGroup.scale.y) * factor;
    this.bodyGroup.scale.z += (1 - this.bodyGroup.scale.z) * factor;

    this.bodyGroup.rotation.x += (0 - this.bodyGroup.rotation.x) * factor;
    this.bodyGroup.rotation.y += (0 - this.bodyGroup.rotation.y) * factor;
    this.bodyGroup.rotation.z += (0 - this.bodyGroup.rotation.z) * factor;

    const targetHeadRotX = 0.14 * c;
    this.headGroup.rotation.x += (targetHeadRotX - this.headGroup.rotation.x) * factor;
    this.headGroup.rotation.y += (0 - this.headGroup.rotation.y) * factor;
    this.headGroup.rotation.z += (moodCfg.headRotZ - this.headGroup.rotation.z) * factor;

    this.headGroup.position.x += (0 - this.headGroup.position.x) * factor;
    this.headGroup.position.y += (0.44 - 0.13 * c - this.headGroup.position.y) * factor;
    this.headGroup.position.z += (-0.15 - 0.03 * c - this.headGroup.position.z) * factor;

    this.torsoGroup.scale.x += (1 + 0.08 * c - this.torsoGroup.scale.x) * factor;
    this.torsoGroup.scale.y += (1 - 0.34 * c - this.torsoGroup.scale.y) * factor;
    this.torsoGroup.scale.z += (1 + 0.06 * c - this.torsoGroup.scale.z) * factor;
    this.torsoGroup.position.y += (-0.03 * c - this.torsoGroup.position.y) * factor;

    this.tailGroup.position.y += (0.26 - 0.08 * c - this.tailGroup.position.y) * factor;
    this.tailGroup.scale.x += (moodCfg.tailScaleXZ - this.tailGroup.scale.x) * factor;
    this.tailGroup.scale.z += (moodCfg.tailScaleXZ - this.tailGroup.scale.z) * factor;

    const targetPawY = CAT_PAW_BASE_Y - 0.025 * c;
    const allPaws = [
      this.paws.frontLeft,
      this.paws.frontRight,
      this.paws.backLeft,
      this.paws.backRight,
    ];
    for (const paw of allPaws) {
      paw.position.y += (targetPawY - paw.position.y) * factor;
      paw.rotation.x += (0 - paw.rotation.x) * factor;
      paw.rotation.z += (0 - paw.rotation.z) * factor;
    }

    if (this.earFlickTimer <= 0 || this.earFlickSide !== -1) {
      this.leftEarGroup.rotation.x += (moodCfg.leftEarRotX - this.leftEarGroup.rotation.x) * factor;
      this.leftEarGroup.rotation.z += (moodCfg.leftEarRotZ - this.leftEarGroup.rotation.z) * factor;
    }
    if (this.earFlickTimer <= 0 || this.earFlickSide !== 1) {
      this.rightEarGroup.rotation.x += (moodCfg.rightEarRotX - this.rightEarGroup.rotation.x) * factor;
      this.rightEarGroup.rotation.z += (moodCfg.rightEarRotZ - this.rightEarGroup.rotation.z) * factor;
    }
  }

  /**
   * Exibe ou remove o item carregado sobre a mochilinha do gatinho (Etapa 6.2).
   */
  public setCarriedItem(item: Omit<CarriedItemInfo, 'id'> | null): void {
    while (this.carriedSlot.children.length > 0) {
      const child = this.carriedSlot.children[0];
      if (!child) break;
      this.carriedSlot.remove(child);
      child.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          mats.forEach((m) => m.dispose());
        }
      });
    }

    if (!item) return;
    const mesh = createCollectibleVisualGroup(item.visual, item.color, 0.72);
    this.carriedSlot.add(mesh);
  }

  /**
   * Animação suave de espera: retorno amortecido, respiração leve, rabo multi-segmento em onda,
   * lenço ao vento, piscar natural, micro-mexida de orelha, reação `nudgeHappy` e seta guia pulsando.
   */
  public updateIdle(elapsedSeconds: number, dt = 0.016): void {
    const safeDt = Math.max(0.001, Math.min(0.1, dt));
    this.dampToRest(safeDt);

    const c = this.crouchProgress;
    const baseY = -0.05 * c;
    const breathAmp = 0.015 - 0.007 * c;
    const targetY = baseY + Math.sin(elapsedSeconds * 2.8) * breathAmp;
    const yFactor = 1 - Math.exp(-12 * safeDt);
    this.bodyGroup.position.y += (targetY - this.bodyGroup.position.y) * yFactor;

    let tailFreq = 4.2 - 1.8 * c;
    let tailAmp = 0.28 - 0.14 * c;
    if (this.mood === 'happy') {
      tailAmp += 0.1;
    } else if (this.mood === 'scared') {
      tailAmp = 0.12;
    }

    // Reação feliz ao encaixar bloco (0.42s)
    if (this.happyNudgeTimer > 0) {
      this.happyNudgeTimer = Math.max(0, this.happyNudgeTimer - safeDt);
      const p = 1 - this.happyNudgeTimer / HAPPY_NUDGE_DURATION;
      const envelope = Math.sin(p * Math.PI);

      this.bodyGroup.position.y += envelope * 0.065;
      this.headGroup.rotation.x -= Math.sin(p * Math.PI * 2) * 0.14 * envelope;
      this.headGroup.rotation.z += Math.sin(p * Math.PI * 2) * 0.12 * envelope;
      this.leftEarGroup.rotation.z += Math.sin(p * Math.PI * 4) * 0.22 * envelope;
      this.rightEarGroup.rotation.z -= Math.sin(p * Math.PI * 4) * 0.22 * envelope;
      this.paws.frontRight.rotation.x = -0.62 * envelope;
      tailAmp += 0.22 * envelope;
      tailFreq += 2.2 * envelope;
    }

    this.applyTailWave(elapsedSeconds * tailFreq, tailAmp);

    // Balanço suave da pontinha do lenço ao vento
    this.scarfTailGroup.rotation.x = 0.12 + Math.sin(elapsedSeconds * 3.2) * 0.09;
    this.scarfTailGroup.rotation.y = Math.cos(elapsedSeconds * 2.4) * 0.11;

    this.guideMat.emissiveIntensity = 0.4 + (Math.sin(elapsedSeconds * 3.5) + 1) * 0.2;
    if (this.carriedSlot.children.length > 0) {
      this.carriedSlot.rotation.y = elapsedSeconds * 1.8;
    }

    this.updateBlink(safeDt);
    this.updateEarFlick(safeDt);
  }

  private updateBlink(dt: number): void {
    const moodCfg = MOOD_REST_POSES[this.mood];
    if (!this.leftEyeGroup.visible || this.mood === 'scared') {
      return;
    }

    const blinkDuration = 0.11;

    if (this.blinkTimer > 0) {
      this.blinkTimer = Math.max(0, this.blinkTimer - dt);
      const progress = 1 - this.blinkTimer / blinkDuration;
      const closedAmount = Math.sin(progress * Math.PI);
      const scaleY = Math.max(0.08, moodCfg.eyeScaleY * (1 - closedAmount * 0.92));
      this.leftEyeGroup.scale.y = scaleY;
      this.rightEyeGroup.scale.y = scaleY;

      if (this.blinkTimer === 0) {
        this.leftEyeGroup.scale.y = moodCfg.eyeScaleY;
        this.rightEyeGroup.scale.y = moodCfg.eyeScaleY;
        if (this.blinkPendingDouble) {
          this.blinkPendingDouble = false;
          this.blinkCooldown = 0.13;
        } else {
          this.blinkCooldown = 2.6 + Math.random() * 2.6;
        }
      }
      return;
    }

    this.blinkCooldown -= dt;
    if (this.blinkCooldown <= 0) {
      this.blinkTimer = blinkDuration;
      if (!this.blinkPendingDouble && Math.random() < 0.22) {
        this.blinkPendingDouble = true;
      }
    }
  }

  private updateEarFlick(dt: number): void {
    const moodCfg = MOOD_REST_POSES[this.mood];
    const flickDuration = 0.22;

    if (this.earFlickTimer > 0) {
      this.earFlickTimer = Math.max(0, this.earFlickTimer - dt);
      const progress = 1 - this.earFlickTimer / flickDuration;
      const targetEar = this.earFlickSide === -1 ? this.leftEarGroup : this.rightEarGroup;
      const baseRotX = this.earFlickSide === -1 ? moodCfg.leftEarRotX : moodCfg.rightEarRotX;
      const baseRotZ = this.earFlickSide === -1 ? moodCfg.leftEarRotZ : moodCfg.rightEarRotZ;
      targetEar.rotation.z = baseRotZ + this.earFlickSide * Math.sin(progress * Math.PI * 2) * 0.22;
      targetEar.rotation.x = baseRotX + Math.sin(progress * Math.PI) * 0.16;

      if (this.earFlickTimer === 0) {
        targetEar.rotation.x = baseRotX;
        targetEar.rotation.z = baseRotZ;
        this.earFlickCooldown = 3.2 + Math.random() * 3.4;
      }
      return;
    }

    this.earFlickCooldown -= dt;
    if (this.earFlickCooldown <= 0) {
      this.earFlickSide = Math.random() < 0.5 ? -1 : 1;
      this.earFlickTimer = flickDuration;
    }
  }
}
