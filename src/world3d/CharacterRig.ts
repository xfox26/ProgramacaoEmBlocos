import * as THREE from 'three';
import type { CarriedItemInfo, Pose3D } from '../types';
import { yawDegToThreeRotationY } from './gridCoordinates';
import { createCollectibleVisualGroup } from './itemMeshes';

/**
 * Rig procedural low-poly/voxel do Gatinho Aventureiro (V-06 / ADR-001 / ADR-008).
 * Convenção ADR-008: a frente local do gatinho aponta para -Z.
 */
export class CharacterRig {
  public readonly root: THREE.Group;
  public readonly bodyGroup: THREE.Group;
  public readonly headGroup: THREE.Group;
  public readonly tailGroup: THREE.Group;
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

  constructor() {
    this.root = new THREE.Group();
    this.bodyGroup = new THREE.Group();
    this.torsoGroup = new THREE.Group();
    this.headGroup = new THREE.Group();
    this.tailGroup = new THREE.Group();
    this.guideArrow = new THREE.Group();
    this.carriedSlot = new THREE.Group();
    this.carriedSlot.position.set(0, 0.56, 0.14);
    this.bodyGroup.add(this.carriedSlot);

    const furMat = new THREE.MeshStandardMaterial({ color: '#f28c38', roughness: 0.65 });
    const creamMat = new THREE.MeshStandardMaterial({ color: '#fff3dc', roughness: 0.7 });
    const innerEarMat = new THREE.MeshStandardMaterial({ color: '#ffa6b8', roughness: 0.7 });
    const noseMat = new THREE.MeshStandardMaterial({ color: '#ff758f', roughness: 0.45 });
    const eyeMat = new THREE.MeshStandardMaterial({ color: '#1f1d1c', roughness: 0.25 });
    const whiskerMat = new THREE.MeshStandardMaterial({ color: '#4a3a30', roughness: 0.5 });
    const scarfMat = new THREE.MeshStandardMaterial({ color: '#e85d75', roughness: 0.55 });
    const eyeSparkleMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      emissive: '#ffffff',
      emissiveIntensity: 0.4,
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

    // Mochilinha de aventureiro nas costas (+Z)
    const backpack = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.18, 0.14), packMat);
    backpack.position.set(0, 0.34, 0.12);
    backpack.castShadow = true;
    this.torsoGroup.add(backpack);

    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, 0.03), buckleMat);
    buckle.position.set(0, 0.34, 0.195);
    this.torsoGroup.add(buckle);

    this.bodyGroup.add(this.torsoGroup);

    // Quatro patinhas com meias brancas
    const pawGeo = new THREE.BoxGeometry(0.1, 0.12, 0.1);
    const frontLeft = new THREE.Mesh(pawGeo, creamMat);
    frontLeft.position.set(-0.1, 0.06, -0.12);
    frontLeft.castShadow = true;

    const frontRight = new THREE.Mesh(pawGeo, creamMat);
    frontRight.position.set(0.1, 0.06, -0.12);
    frontRight.castShadow = true;

    const backLeft = new THREE.Mesh(pawGeo, creamMat);
    backLeft.position.set(-0.1, 0.06, 0.14);
    backLeft.castShadow = true;

    const backRight = new THREE.Mesh(pawGeo, creamMat);
    backRight.position.set(0.1, 0.06, 0.14);
    backRight.castShadow = true;

    this.paws = { frontLeft, frontRight, backLeft, backRight };
    this.bodyGroup.add(frontLeft, frontRight, backLeft, backRight);

    // Cabeça voltada para -Z
    this.headGroup.position.set(0, 0.44, -0.15);

    const head = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.28, 0.3), furMat);
    head.castShadow = true;
    this.headGroup.add(head);

    // Orelhas pontudas
    const earGeo = new THREE.ConeGeometry(0.075, 0.14, 4);
    const leftEar = new THREE.Mesh(earGeo, furMat);
    leftEar.position.set(-0.11, 0.2, -0.02);
    leftEar.rotation.y = Math.PI / 4;
    leftEar.rotation.z = 0.12;
    leftEar.castShadow = true;

    const rightEar = new THREE.Mesh(earGeo, furMat);
    rightEar.position.set(0.11, 0.2, -0.02);
    rightEar.rotation.y = Math.PI / 4;
    rightEar.rotation.z = -0.12;
    rightEar.castShadow = true;

    const innerEarGeo = new THREE.ConeGeometry(0.042, 0.09, 4);
    const leftInner = new THREE.Mesh(innerEarGeo, innerEarMat);
    leftInner.position.set(-0.11, 0.19, -0.04);
    leftInner.rotation.y = Math.PI / 4;
    leftInner.rotation.z = 0.12;

    const rightInner = new THREE.Mesh(innerEarGeo, innerEarMat);
    rightInner.position.set(0.11, 0.19, -0.04);
    rightInner.rotation.y = Math.PI / 4;
    rightInner.rotation.z = -0.12;

    this.headGroup.add(leftEar, rightEar, leftInner, rightInner);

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

    // Olhos expressivos com brilho
    const eyeGeo = new THREE.BoxGeometry(0.055, 0.065, 0.03);
    const leftEye = new THREE.Mesh(eyeGeo, eyeMat);
    leftEye.position.set(-0.085, 0.03, -0.155);

    const rightEye = new THREE.Mesh(eyeGeo, eyeMat);
    rightEye.position.set(0.085, 0.03, -0.155);

    const sparkleGeo = new THREE.BoxGeometry(0.02, 0.02, 0.015);
    const leftSparkle = new THREE.Mesh(sparkleGeo, eyeSparkleMat);
    leftSparkle.position.set(-0.075, 0.048, -0.168);

    const rightSparkle = new THREE.Mesh(sparkleGeo, eyeSparkleMat);
    rightSparkle.position.set(0.095, 0.048, -0.168);

    this.headGroup.add(leftEye, rightEye, leftSparkle, rightSparkle);
    this.bodyGroup.add(this.headGroup);

    // Rabinho articulado atrás (+Z)
    this.tailGroup.position.set(0, 0.26, 0.22);
    const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.28, 6), furMat);
    tail.position.set(0, 0.11, 0.08);
    tail.rotation.x = Math.PI / 4;
    tail.castShadow = true;
    this.tailGroup.add(tail);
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
   * Aplica interpolação de agachamento (0 = em pé, 1 = escondido na grama alta)
   * preservando a proporção fofa da cabeça espiando entre as folhas (V-06).
   */
  public applyCrouchProgress(t: number): void {
    const clamped = Math.max(0, Math.min(1, t));
    this.bodyGroup.position.set(0, -0.05 * clamped, 0);
    this.bodyGroup.scale.set(1, 1, 1);
    this.torsoGroup.scale.set(1 + 0.08 * clamped, 1 - 0.34 * clamped, 1 + 0.06 * clamped);
    this.torsoGroup.position.y = -0.03 * clamped;
    this.headGroup.position.set(0, 0.44 - 0.13 * clamped, -0.15 - 0.03 * clamped);
    this.headGroup.rotation.set(0.14 * clamped, 0, 0);
    this.tailGroup.position.y = 0.26 - 0.08 * clamped;
    const pawY = 0.06 - 0.025 * clamped;
    this.paws.frontLeft.position.y = pawY;
    this.paws.frontRight.position.y = pawY;
    this.paws.backLeft.position.y = pawY;
    this.paws.backRight.position.y = pawY;
  }

  /**
   * Restaura o corpo e membros para postura neutra (ou agachada se escondido) após animações de ação.
   */
  public resetPoseTransforms(): void {
    this.bodyGroup.rotation.set(0, 0, 0);
    this.applyCrouchProgress(this.hiding ? 1 : 0);
  }

  /**
   * Alterna a postura agachada na grama alta (Bloco C).
   */
  public setHiding(hiding: boolean): void {
    this.hiding = hiding;
    this.resetPoseTransforms();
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
   * Animação suave de espera: respiração leve, rabo balançando e seta guia pulsando.
   */
  public updateIdle(elapsedSeconds: number): void {
    const baseY = this.hiding ? -0.05 : 0;
    this.bodyGroup.position.y =
      baseY + Math.sin(elapsedSeconds * 2.8) * (this.hiding ? 0.008 : 0.015);
    this.tailGroup.rotation.z =
      Math.sin(elapsedSeconds * (this.hiding ? 2.4 : 4.2)) * (this.hiding ? 0.14 : 0.28);
    this.guideMat.emissiveIntensity = 0.4 + (Math.sin(elapsedSeconds * 3.5) + 1) * 0.2;
    if (this.carriedSlot.children.length > 0) {
      this.carriedSlot.rotation.y = elapsedSeconds * 1.8;
    }
  }
}
