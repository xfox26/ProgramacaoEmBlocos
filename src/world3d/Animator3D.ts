import * as THREE from 'three';
import type { CatMood, DynamicWorldSnapshot, Pose3D, SimulationOutcome } from '../types';
import { CAT_PAW_BASE_Y, type CharacterRig } from './CharacterRig';
import type { ParticleEffects } from './ParticleEffects';

export function easeInOutQuad(t: number): number {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}

/**
 * Calcula o menor delta angular (em graus) de `fromDeg` até `toDeg` no intervalo [-180, 180].
 */
export function shortestAngleDeltaDeg(fromDeg: number, toDeg: number): number {
  const diff = ((toDeg - fromDeg + 540) % 360) - 180;
  return diff === -180 ? 180 : diff;
}

function createAbortError(): Error {
  const err = new Error('Animação interrompida.');
  err.name = 'AbortError';
  return err;
}

function resolveActionMood(outcome: SimulationOutcome): CatMood {
  if (
    outcome.status === 'SPOTTED_BY_DOG' ||
    outcome.status === 'FALL_WATER' ||
    outcome.status === 'FALL_VOID'
  ) {
    return 'scared';
  }
  if (outcome.status === 'BUMP_OBSTACLE') {
    return 'dizzy';
  }
  if (
    outcome.status === 'NOTHING_TO_PICK' ||
    outcome.status === 'BAG_FULL' ||
    outcome.status === 'NOTHING_TO_DROP' ||
    outcome.status === 'WRONG_DROP_TARGET'
  ) {
    return 'curious';
  }
  if (outcome.status === 'COLLECTED' || outcome.status === 'DROPPED') {
    return 'happy';
  }

  if (
    outcome.action === 'MOVE_FORWARD' ||
    outcome.action === 'MOVE_BACKWARD' ||
    outcome.action === 'STRAFE_LEFT' ||
    outcome.action === 'STRAFE_RIGHT' ||
    outcome.action === 'JUMP' ||
    outcome.action === 'PUSH' ||
    outcome.action === 'PULL'
  ) {
    return 'determined';
  }
  if (outcome.action === 'WAIT') {
    return 'curious';
  }
  return 'neutral';
}

function resolveEndMood(outcome: SimulationOutcome, collectedDuringMove: boolean): CatMood {
  if (
    outcome.status === 'SPOTTED_BY_DOG' ||
    outcome.status === 'FALL_WATER' ||
    outcome.status === 'FALL_VOID'
  ) {
    return 'scared';
  }
  if (outcome.status === 'BUMP_OBSTACLE') {
    return 'dizzy';
  }
  if (outcome.status === 'COLLECTED' || outcome.status === 'DROPPED' || collectedDuringMove) {
    return 'happy';
  }
  return 'neutral';
}

function resetPawsToRest(rig: CharacterRig): void {
  const pawY = CAT_PAW_BASE_Y - 0.025 * rig.getCrouchProgress();
  rig.paws.frontLeft.position.y = pawY;
  rig.paws.frontRight.position.y = pawY;
  rig.paws.backLeft.position.y = pawY;
  rig.paws.backRight.position.y = pawY;
  rig.paws.frontLeft.rotation.set(0, 0, 0);
  rig.paws.frontRight.rotation.set(0, 0, 0);
  rig.paws.backLeft.rotation.set(0, 0, 0);
  rig.paws.backRight.rotation.set(0, 0, 0);
}

interface ActiveTween {
  elapsed: number;
  duration: number;
  onUpdate: (progress: number) => void;
  onComplete: () => void;
  onAbort: () => void;
}

export type ActionImpactType =
  | 'bump'
  | 'spotted'
  | 'splash'
  | 'collect'
  | 'drop'
  | 'meow'
  | 'push';

export interface AnimatorHooks {
  onCollectItem?: (itemId: string) => void;
  onDropItem?: (zoneId: string) => void;
  onTrailSegment?: (from: Pose3D, to: Pose3D) => void;
  onTrailProgress?: (from: Pose3D, to: Pose3D, progress: number) => void;
  onCameraShake?: (intensity: number) => void;
  onJumpTakeoff?: () => void;
  onJumpLand?: () => void;
  onFootstep?: () => void;
  onActionImpact?: (type: ActionImpactType) => void;
  getDustColor?: () => string | undefined;
  getCollectColor?: (itemId?: string) => string | undefined;
  onDynamicWorldStep?: (
    snapshot: DynamicWorldSnapshot,
    progress: number,
    spottedDogIds: readonly string[],
    isEnd: boolean,
  ) => void;
}

/**
 * Executor de animações interpoladas para o Gatinho Aventureiro.
 * Roda integrado ao loop RAF do Scene3DController e respeita AbortSignal e velocidade.
 */
export class Animator3D {
  private activeTween: ActiveTween | null = null;

  public isAnimating(): boolean {
    return this.activeTween !== null;
  }

  public cancelActive(): void {
    if (!this.activeTween) return;
    const current = this.activeTween;
    this.activeTween = null;
    current.onAbort();
  }

  public update(dt: number): void {
    const tween = this.activeTween;
    if (!tween) return;

    tween.elapsed += dt;
    const progress = Math.min(1, tween.elapsed / tween.duration);
    tween.onUpdate(progress);

    if (progress >= 1) {
      this.activeTween = null;
      tween.onComplete();
    }
  }

  public playAction(
    rig: CharacterRig,
    outcome: SimulationOutcome,
    speedMultiplier: number,
    signal: AbortSignal,
    particles: ParticleEffects,
    hooks: AnimatorHooks = {},
  ): Promise<void> {
    if (signal.aborted) {
      return Promise.reject(createAbortError());
    }

    const safeSpeed = Math.max(0.25, speedMultiplier);
    const baseDuration = this.getBaseDuration(outcome);
    const duration = baseDuration / safeSpeed;

    // Observação A: captura o estado contínuo de agachamento sem nunca dar snap no início
    const startCrouch = rig.getCrouchProgress();
    const isHidingSuccess = outcome.action === 'HIDE' && outcome.status === 'HIDING';
    let stoodUp = isHidingSuccess || startCrouch <= 0.01;

    const from = outcome.fromPose;
    const to = outcome.toPose;
    const yawDelta = shortestAngleDeltaDeg(from.yawDeg, to.yawDeg);
    const spottedIds: readonly string[] =
      outcome.status === 'SPOTTED_BY_DOG'
        ? outcome.spottedDogIds ?? outcome.worldSnapshot?.guardDogs.map((d) => d.id) ?? []
        : [];

    // Aplica expressão facial reativa correspondente à ação/status (Onda 2)
    const initialMood = resolveActionMood(outcome);
    rig.setMood(initialMood);

    let effectTriggered = false;
    let takeoffTriggered = false;
    let landTriggered = false;
    let stepDust1Triggered = false;
    let stepDust2Triggered = false;
    let collectedDuringMove = false;
    let completedNormally = false;

    const updateStandUpTransition = (rawT: number): void => {
      if (isHidingSuccess) return;
      if (!stoodUp) {
        const riseT = Math.min(1, rawT / 0.28);
        const currentCrouch = startCrouch * (1 - easeInOutQuad(riseT));
        rig.applyCrouchProgress(currentCrouch);
        if (riseT >= 1) {
          stoodUp = true;
          rig.setHiding(false, false);
        }
      } else if (rawT >= 1 && rig.isHiding()) {
        rig.setHiding(false, false);
      }
    };

    return this.runTween(
      duration,
      signal,
      (rawT) => {
        const t = easeInOutQuad(rawT);

        if (outcome.worldSnapshot) {
          hooks.onDynamicWorldStep?.(
            outcome.worldSnapshot,
            t,
            spottedIds,
            rawT >= 1,
          );
        }

        // Levanta suavemente nos primeiros 28% caso o gatinho estivesse agachado e mude de ação
        updateStandUpTransition(rawT);

        if (outcome.status === 'SPOTTED_BY_DOG') {
          const moveT = Math.min(1, rawT / 0.55);
          const easedMove = easeInOutQuad(moveT);
          rig.setPose({
            x: from.x + (to.x - from.x) * easedMove,
            y: from.y + (to.y - from.y) * easedMove,
            z: from.z + (to.z - from.z) * easedMove,
            yawDeg: from.yawDeg + yawDelta * easedMove,
          });
          if (rawT >= 0.55) {
            const alertPhase = (rawT - 0.55) / 0.45;
            const hop = Math.abs(Math.sin(alertPhase * Math.PI * 2)) * 0.24;
            rig.bodyGroup.position.y = hop;
            const stretch = 1 + Math.sin(alertPhase * Math.PI) * 0.14;
            rig.applyVolumeScale(stretch);
            rig.leftEarGroup.rotation.x = 0.48 + Math.sin(alertPhase * Math.PI) * 0.18;
            rig.rightEarGroup.rotation.x = 0.48 + Math.sin(alertPhase * Math.PI) * 0.18;
            if (!effectTriggered) {
              effectTriggered = true;
              particles.spawnStartleBurst(new THREE.Vector3(to.x, to.y, to.z));
              hooks.onActionImpact?.('spotted');
            }
          }
          if (rawT >= 1) {
            rig.bodyGroup.position.y = 0;
            rig.bodyGroup.scale.set(1, 1, 1);
            resetPawsToRest(rig);
            rig.setMood('scared');
          }
          return;
        }

        if (outcome.status === 'BUMP_OBSTACLE') {
          const yawRad = (from.yawDeg * Math.PI) / 180;
          const dirX = Math.sin(yawRad);
          const dirZ = -Math.cos(yawRad);
          const lunge = Math.sin(rawT * Math.PI) * 0.24;
          rig.setPose({
            x: from.x + dirX * lunge,
            y: from.y,
            z: from.z + dirZ * lunge,
            yawDeg: from.yawDeg,
          });
          const squashSy = 1 - Math.sin(rawT * Math.PI) * 0.16;
          rig.applyVolumeScale(squashSy);
          rig.headGroup.rotation.z = Math.sin(rawT * Math.PI * 3) * 0.14;
          if (!effectTriggered && rawT >= 0.32) {
            effectTriggered = true;
            particles.spawnBumpStars(new THREE.Vector3(from.x, from.y, from.z));
            hooks.onCameraShake?.(0.16);
            hooks.onActionImpact?.('bump');
          }
          if (rawT >= 1) {
            rig.bodyGroup.scale.set(1, 1, 1);
            resetPawsToRest(rig);
            rig.setMood('dizzy');
          }
          return;
        }

        if (outcome.status === 'FALL_WATER' || outcome.status === 'FALL_VOID') {
          const fallDrop = rawT > 0.45 ? Math.pow((rawT - 0.45) / 0.55, 2) * 1.4 : 0;
          rig.setPose({
            x: from.x + (to.x - from.x) * t,
            y: from.y + (to.y - from.y) * t - fallDrop,
            z: from.z + (to.z - from.z) * t,
            yawDeg: from.yawDeg + rawT * 240,
          });
          // Patinhas agitando assustado durante a queda
          const flail = Math.sin(rawT * Math.PI * 8) * 0.55;
          rig.paws.frontLeft.rotation.x = flail;
          rig.paws.frontRight.rotation.x = -flail;
          rig.paws.backLeft.rotation.x = -flail;
          rig.paws.backRight.rotation.x = flail;

          if (!effectTriggered && outcome.status === 'FALL_WATER' && rawT >= 0.5) {
            effectTriggered = true;
            particles.spawnWaterSplash(new THREE.Vector3(to.x, to.y, to.z));
            hooks.onActionImpact?.('splash');
          }
          if (rawT >= 1) {
            rig.bodyGroup.scale.set(1, 1, 1);
            resetPawsToRest(rig);
            rig.setMood('scared');
          }
          return;
        }

        if (outcome.action === 'HIDE') {
          if (outcome.status === 'HIDING') {
            if (startCrouch < 0.85) {
              const crouchT = startCrouch + (1 - startCrouch) * easeInOutQuad(rawT);
              rig.applyCrouchProgress(crouchT);
              const earBack = Math.sin(rawT * Math.PI) * 0.14;
              rig.leftEarGroup.rotation.x = earBack;
              rig.rightEarGroup.rotation.x = earBack;
            } else {
              // Dois ou mais blocos `esconder` seguidos: mantém crouchProgress = 1 sem pular!
              rig.applyCrouchProgress(1);
              rig.bodyGroup.position.y = -0.05 + Math.sin(rawT * Math.PI * 2) * 0.008;
              rig.headGroup.rotation.y = Math.sin(rawT * Math.PI * 2) * 0.22;
              rig.leftEarGroup.rotation.z = Math.sin(rawT * Math.PI * 4) * 0.14;
              rig.rightEarGroup.rotation.z = -Math.sin(rawT * Math.PI * 4) * 0.14;
            }
            if (rawT >= 1) {
              rig.applyCrouchProgress(1);
              rig.bodyGroup.scale.set(1, 1, 1);
              rig.bodyGroup.rotation.set(0, 0, 0);
              rig.leftEarGroup.rotation.set(0, 0, 0);
              rig.rightEarGroup.rotation.set(0, 0, 0);
              rig.setHiding(true, false);
              rig.setMood('neutral');
            }
          } else {
            rig.headGroup.rotation.y = Math.sin(rawT * Math.PI * 3) * 0.28;
            if (rawT >= 1) {
              rig.headGroup.rotation.y = 0;
              rig.bodyGroup.scale.set(1, 1, 1);
              rig.setMood('neutral');
            }
          }
          return;
        }

        if (outcome.action === 'WAIT') {
          const baseY = -0.05 * rig.getCrouchProgress();
          rig.headGroup.rotation.y = Math.sin(rawT * Math.PI * 2) * 0.36;
          rig.bodyGroup.position.y = baseY + Math.sin(rawT * Math.PI * 2) * 0.02;
          rig.applyTailWave(rawT * Math.PI * 2, 0.24);
          if (rawT >= 1) {
            rig.headGroup.rotation.y = 0;
            rig.bodyGroup.position.y = 0;
            rig.bodyGroup.scale.set(1, 1, 1);
            rig.setMood('neutral');
          }
          return;
        }

        if (outcome.action === 'MEOW') {
          rig.headGroup.rotation.x = 0.14 * rig.getCrouchProgress() - Math.sin(rawT * Math.PI) * 0.32;
          rig.applyTailWave(rawT * Math.PI * 4, 0.35);
          rig.bodyGroup.scale.set(
            1 + Math.sin(rawT * Math.PI) * 0.06,
            1 + Math.sin(rawT * Math.PI) * 0.08,
            1,
          );
          if (!effectTriggered && rawT >= 0.25) {
            effectTriggered = true;
            particles.spawnMeowWave(new THREE.Vector3(from.x, from.y, from.z));
            hooks.onActionImpact?.('meow');
          }
          if (rawT >= 1) {
            rig.headGroup.rotation.x = 0;
            rig.tailGroup.rotation.z = 0;
            rig.tailMidGroup.rotation.z = 0;
            rig.tailTipGroup.rotation.z = 0;
            rig.bodyGroup.scale.set(1, 1, 1);
            rig.setMood('neutral');
          }
          return;
        }

        if (outcome.action === 'JUMP') {
          // Pulo em 3 atos com antecipação + squash & stretch preservando volume
          if (rawT < 0.16) {
            // Ato 1 (0–16%): antecipação agachando + orelhas para trás
            const p = rawT / 0.16;
            const sy = 1 - easeInOutQuad(p) * 0.2; // 1.0 → 0.80
            rig.applyVolumeScale(sy);
            rig.leftEarGroup.rotation.x = 0.32 * p;
            rig.rightEarGroup.rotation.x = 0.32 * p;
            rig.setPose(from);

            if (!takeoffTriggered && rawT >= 0.12) {
              takeoffTriggered = true;
              particles.spawnDustPuff(
                new THREE.Vector3(from.x, from.y, from.z),
                hooks.getDustColor?.(),
                4,
              );
              hooks.onJumpTakeoff?.();
            }
            return;
          }

          if (!takeoffTriggered) {
            takeoffTriggered = true;
            particles.spawnDustPuff(
              new THREE.Vector3(from.x, from.y, from.z),
              hooks.getDustColor?.(),
              4,
            );
            hooks.onJumpTakeoff?.();
          }

          if (rawT < 0.84) {
            // Ato 2 (16–84%): arco parabólico com stretch subindo (1.20 → 1.0 no ápice)
            const flightT = (rawT - 0.16) / (0.84 - 0.16);
            const moveT = easeInOutQuad(flightT);
            const arcY = 4 * flightT * (1 - flightT) * 0.64;

            rig.setPose({
              x: from.x + (to.x - from.x) * moveT,
              y: from.y + (to.y - from.y) * moveT + arcY,
              z: from.z + (to.z - from.z) * moveT,
              yawDeg: from.yawDeg + yawDelta * moveT,
            });

            let sy: number;
            if (flightT < 0.14) {
              const launchT = flightT / 0.14;
              sy = 0.8 + 0.4 * easeInOutQuad(launchT); // 0.80 → 1.20
            } else if (flightT < 0.5) {
              const apexT = (flightT - 0.14) / 0.36;
              sy = 1.2 - 0.2 * easeInOutQuad(apexT); // 1.20 → 1.0 no ápice
            } else {
              const fallT = (flightT - 0.5) / 0.5;
              sy = 1.0 + 0.08 * Math.sin(fallT * Math.PI);
            }
            rig.applyVolumeScale(sy);
            const earTilt = 0.26 * (1 - flightT);
            rig.leftEarGroup.rotation.x = earTilt;
            rig.rightEarGroup.rotation.x = earTilt;

            // Patas encolhidas no ar + lenço e cauda acompanhando o salto
            const airPose = Math.sin(flightT * Math.PI);
            rig.paws.frontLeft.rotation.x = -0.4 * airPose;
            rig.paws.frontRight.rotation.x = -0.4 * airPose;
            rig.paws.backLeft.rotation.x = 0.42 * airPose;
            rig.paws.backRight.rotation.x = 0.42 * airPose;
            rig.scarfTailGroup.rotation.x = 0.42 * airPose;
            rig.applyTailWave(flightT * Math.PI * 2.5, 0.24);

            hooks.onTrailProgress?.(from, to, moveT);
            return;
          }

          // Ato 3 (84–100%): aterrissagem com squash (0.78 → 1.0 suave) + poeira + pouso
          const landT = Math.min(1, (rawT - 0.84) / 0.16);
          rig.setPose(to);
          const sy =
            landT < 0.3
              ? 1 - (landT / 0.3) * 0.22 // 1.0 → 0.78
              : 0.78 + 0.22 * easeInOutQuad((landT - 0.3) / 0.7); // 0.78 → 1.0
          rig.applyVolumeScale(sy);
          rig.leftEarGroup.rotation.x = Math.sin(landT * Math.PI) * 0.14;
          rig.rightEarGroup.rotation.x = Math.sin(landT * Math.PI) * 0.14;
          resetPawsToRest(rig);

          if (!landTriggered) {
            landTriggered = true;
            effectTriggered = true;
            particles.spawnDustPuff(
              new THREE.Vector3(to.x, to.y, to.z),
              hooks.getDustColor?.(),
              6,
            );
            hooks.onJumpLand?.();
            const collectedIds =
              outcome.collectedItemIds ?? (outcome.collectedItemId ? [outcome.collectedItemId] : []);
            for (const itemId of collectedIds) {
              hooks.onCollectItem?.(itemId);
            }
            if (collectedIds.length > 0) {
              collectedDuringMove = true;
              rig.setMood('happy');
              particles.spawnCollectBurst(
                new THREE.Vector3(to.x, to.y, to.z),
                hooks.getCollectColor?.(collectedIds[0]),
              );
              hooks.onActionImpact?.('collect');
            }
            hooks.onTrailProgress?.(from, to, 1);
            hooks.onTrailSegment?.(from, to);
          }

          if (rawT >= 1) {
            rig.bodyGroup.scale.set(1, 1, 1);
            rig.scarfTailGroup.rotation.set(0, 0, 0);
            resetPawsToRest(rig);
            rig.setMood(resolveEndMood(outcome, collectedDuringMove));
          }
          return;
        }

        if (outcome.action === 'PICK_ITEM') {
          const baseY = -0.05 * rig.getCrouchProgress();
          if (outcome.status === 'COLLECTED' && (outcome.collectedItemId || outcome.collectedItemIds?.length)) {
            rig.bodyGroup.position.y = baseY + Math.sin(rawT * Math.PI) * 0.18;
            rig.headGroup.rotation.x = 0.14 * rig.getCrouchProgress() + Math.sin(rawT * Math.PI) * 0.25;
            rig.applyTailWave(rawT * Math.PI * 4, 0.36);
            if (!effectTriggered && rawT >= 0.45) {
              effectTriggered = true;
              const collectedIds =
                outcome.collectedItemIds ?? (outcome.collectedItemId ? [outcome.collectedItemId] : []);
              for (const itemId of collectedIds) {
                hooks.onCollectItem?.(itemId);
              }
              if (outcome.carriedItem !== undefined) {
                rig.setCarriedItem(outcome.carriedItem);
              }
              particles.spawnCollectBurst(
                new THREE.Vector3(from.x, from.y, from.z),
                hooks.getCollectColor?.(collectedIds[0]),
              );
              hooks.onActionImpact?.('collect');
            }
          } else {
            // Balançar a cabeça simpático quando não há item ou mochila cheia
            rig.headGroup.rotation.y = Math.sin(rawT * Math.PI * 3) * 0.28;
          }
          if (rawT >= 1) {
            rig.bodyGroup.position.y = 0;
            rig.headGroup.rotation.set(0, 0, 0);
            rig.bodyGroup.scale.set(1, 1, 1);
            rig.setMood(resolveEndMood(outcome, false));
          }
          return;
        }

        if (outcome.action === 'DROP_ITEM') {
          const baseY = -0.05 * rig.getCrouchProgress();
          if (outcome.status === 'DROPPED' && outcome.dropZoneId) {
            rig.bodyGroup.position.y = baseY + Math.sin(rawT * Math.PI) * 0.14;
            rig.headGroup.rotation.x = 0.14 * rig.getCrouchProgress() + Math.sin(rawT * Math.PI) * 0.3;
            rig.applyTailWave(rawT * Math.PI * 4, 0.36);
            if (!effectTriggered && rawT >= 0.45) {
              effectTriggered = true;
              rig.setCarriedItem(null);
              hooks.onDropItem?.(outcome.dropZoneId);
              particles.spawnCollectBurst(
                new THREE.Vector3(from.x, from.y, from.z),
                hooks.getCollectColor?.(outcome.droppedItemId),
              );
              hooks.onActionImpact?.('drop');
            }
          } else {
            // Balançar a cabeça quando cesto errado ou mochila vazia
            rig.headGroup.rotation.y = Math.sin(rawT * Math.PI * 3) * 0.3;
          }
          if (rawT >= 1) {
            rig.bodyGroup.position.y = 0;
            rig.headGroup.rotation.set(0, 0, 0);
            rig.bodyGroup.scale.set(1, 1, 1);
            rig.setMood(resolveEndMood(outcome, false));
          }
          return;
        }

        // MOVE_FORWARD, MOVE_BACKWARD, STRAFE_LEFT, STRAFE_RIGHT, PUSH, PULL, TURN_LEFT, TURN_RIGHT
        const isPushOrPull = outcome.action === 'PUSH' || outcome.action === 'PULL';
        const isStrafe = outcome.action === 'STRAFE_LEFT' || outcome.action === 'STRAFE_RIGHT';
        const isTurn = outcome.action === 'TURN_LEFT' || outcome.action === 'TURN_RIGHT';
        const isLinearWalk =
          outcome.action === 'MOVE_FORWARD' ||
          outcome.action === 'MOVE_BACKWARD' ||
          isStrafe;
        const travelDist = Math.hypot(to.x - from.x, to.z - from.z);
        const stepCycles = Math.max(1, Math.round(travelDist));
        const hopY =
          Math.abs(Math.sin(rawT * Math.PI * stepCycles)) *
          (isLinearWalk ? 0.075 : isPushOrPull ? 0.03 : 0.055);

        const curX = from.x + (to.x - from.x) * t;
        const curY = from.y + (to.y - from.y) * t;
        const curZ = from.z + (to.z - from.z) * t;

        rig.setPose({
          x: curX,
          y: curY + hopY,
          z: curZ,
          yawDeg: from.yawDeg + yawDelta * t,
        });

        // Poeirinha sutil nas patinhas ao andar / virar / empurrar
        if (!stepDust1Triggered && rawT >= 0.12) {
          stepDust1Triggered = true;
          particles.spawnDustPuff(
            new THREE.Vector3(curX, curY, curZ),
            hooks.getDustColor?.(),
            isTurn ? 2 : 3,
          );
          hooks.onFootstep?.();
        }
        if (!stepDust2Triggered && rawT >= 0.55) {
          stepDust2Triggered = true;
          particles.spawnDustPuff(
            new THREE.Vector3(curX, curY, curZ),
            hooks.getDustColor?.(),
            isTurn ? 2 : 3,
          );
          hooks.onFootstep?.();
        }

        const basePawY = CAT_PAW_BASE_Y - 0.025 * rig.getCrouchProgress();

        if (isLinearWalk) {
          const stridePhase = rawT * Math.PI * 2 * stepCycles;
          const dirSign = outcome.action === 'MOVE_BACKWARD' ? -1 : 1;
          const strideRot = Math.sin(stridePhase) * 0.48 * dirSign;

          // Passo real com rotação no ombro/quadril + leve elevação
          rig.paws.frontLeft.rotation.x = strideRot;
          rig.paws.backRight.rotation.x = strideRot;
          rig.paws.frontRight.rotation.x = -strideRot;
          rig.paws.backLeft.rotation.x = -strideRot;

          const lift = Math.sin(stridePhase) * 0.032;
          rig.paws.frontLeft.position.y = basePawY + Math.max(0, lift);
          rig.paws.backRight.position.y = basePawY + Math.max(0, lift);
          rig.paws.frontRight.position.y = basePawY + Math.max(0, -lift);
          rig.paws.backLeft.position.y = basePawY + Math.max(0, -lift);

          // Gingado suave do corpo + balanço de lenço e rabo multi-segmento
          if (isStrafe) {
            const leanSign = outcome.action === 'STRAFE_RIGHT' ? -1 : 1;
            rig.bodyGroup.rotation.z =
              leanSign * Math.sin(rawT * Math.PI) * 0.14 + Math.sin(stridePhase) * 0.035;
          } else {
            rig.bodyGroup.rotation.z = Math.sin(stridePhase) * 0.065;
          }

          rig.scarfTailGroup.rotation.x = 0.28 + Math.sin(stridePhase * 2) * 0.14;
          rig.scarfTailGroup.rotation.y = Math.sin(stridePhase) * 0.16;
          rig.applyTailWave(stridePhase * 1.15, 0.34);
        }

        if (isTurn) {
          // Cabeça antecipa o olhar nos primeiros 30% + 2 passinhos rápidos nas patas
          const turnSign =
            yawDelta !== 0 ? -Math.sign(yawDelta) : outcome.action === 'TURN_LEFT' ? 1 : -1;
          if (rawT < 0.3) {
            rig.headGroup.rotation.y = turnSign * easeInOutQuad(rawT / 0.3) * 0.38;
          } else {
            rig.headGroup.rotation.y =
              turnSign * (1 - easeInOutQuad((rawT - 0.3) / 0.7)) * 0.38;
          }

          const stepPhase = rawT * Math.PI * 4;
          const turnStride = Math.sin(stepPhase) * 0.34;
          rig.paws.frontLeft.rotation.x = turnStride;
          rig.paws.backRight.rotation.x = turnStride;
          rig.paws.frontRight.rotation.x = -turnStride;
          rig.paws.backLeft.rotation.x = -turnStride;

          const lift = Math.sin(stepPhase) * 0.028;
          rig.paws.frontLeft.position.y = basePawY + Math.max(0, lift);
          rig.paws.backRight.position.y = basePawY + Math.max(0, lift);
          rig.paws.frontRight.position.y = basePawY + Math.max(0, -lift);
          rig.paws.backLeft.position.y = basePawY + Math.max(0, -lift);

          rig.scarfTailGroup.rotation.y = -turnSign * Math.sin(rawT * Math.PI) * 0.26;
          rig.applyTailWave(rawT * Math.PI * 3, 0.26);
        }

        if (isPushOrPull) {
          // Tronco inclinado em esforço + micro tremor rítmico
          const effortEnv = Math.sin(rawT * Math.PI);
          const leanSign = outcome.action === 'PUSH' ? -1 : 1;
          const microTremor = Math.sin(rawT * Math.PI * 14) * 0.025 * effortEnv;

          rig.bodyGroup.rotation.x = leanSign * 0.22 * effortEnv + microTremor;
          rig.bodyGroup.rotation.z = Math.cos(rawT * Math.PI * 10) * 0.03 * effortEnv;
          rig.headGroup.rotation.x =
            0.14 * rig.getCrouchProgress() + (outcome.action === 'PUSH' ? 0.18 : -0.08) * effortEnv;

          const stridePhase = rawT * Math.PI * 2 * stepCycles;
          const pushStride = Math.sin(stridePhase) * 0.38;
          rig.paws.frontLeft.rotation.x = pushStride;
          rig.paws.backRight.rotation.x = pushStride;
          rig.paws.frontRight.rotation.x = -pushStride;
          rig.paws.backLeft.rotation.x = -pushStride;

          const lift = Math.sin(stridePhase) * 0.026;
          rig.paws.frontLeft.position.y = basePawY + Math.max(0, lift);
          rig.paws.backRight.position.y = basePawY + Math.max(0, lift);
          rig.paws.frontRight.position.y = basePawY + Math.max(0, -lift);
          rig.paws.backLeft.position.y = basePawY + Math.max(0, -lift);

          rig.scarfTailGroup.rotation.x = 0.24 * effortEnv;
          rig.applyTailWave(rawT * Math.PI * 4, 0.22);

          if (
            !effectTriggered &&
            rawT >= 0.35 &&
            (outcome.status === 'PUSHED_BOX' || outcome.status === 'PULLED_BOX')
          ) {
            effectTriggered = true;
            particles.spawnDustPuff(
              new THREE.Vector3(to.x, to.y, to.z),
              hooks.getDustColor?.(),
              6,
            );
            hooks.onActionImpact?.('push');
          }
        }

        // Rastro 360° progressivo em tempo real acompanhando o deslocamento
        if (isLinearWalk) {
          hooks.onTrailProgress?.(from, to, rawT >= 1 ? 1 : t);
        }

        if (isLinearWalk && !effectTriggered && rawT >= 0.85) {
          effectTriggered = true;
          const collectedIds =
            outcome.collectedItemIds ?? (outcome.collectedItemId ? [outcome.collectedItemId] : []);
          for (const itemId of collectedIds) {
            hooks.onCollectItem?.(itemId);
          }
          if (collectedIds.length > 0) {
            collectedDuringMove = true;
            rig.setMood('happy');
            particles.spawnCollectBurst(
              new THREE.Vector3(to.x, to.y, to.z),
              hooks.getCollectColor?.(collectedIds[0]),
            );
            hooks.onActionImpact?.('collect');
          }
          hooks.onTrailSegment?.(from, to);
        }

        if (rawT >= 1) {
          rig.bodyGroup.rotation.set(0, 0, 0);
          rig.bodyGroup.scale.set(1, 1, 1);
          rig.headGroup.rotation.set(0, 0, 0);
          rig.scarfTailGroup.rotation.set(0, 0, 0);
          resetPawsToRest(rig);
          rig.setMood(resolveEndMood(outcome, collectedDuringMove));
        }
      },
      () => {
        completedNormally = true;
      },
    ).finally(() => {
      // Só restaura transformações de forma segura se a animação foi abortada no meio (Obs. A)
      if (!completedNormally) {
        rig.bodyGroup.rotation.set(0, 0, 0);
        rig.bodyGroup.scale.set(1, 1, 1);
        rig.leftEarGroup.rotation.set(0, 0, 0);
        rig.rightEarGroup.rotation.set(0, 0, 0);
        resetPawsToRest(rig);
      }
    });
  }

  /**
   * Vitória cinematográfica (Onda 2): pulo alegre com giro 360° no ar, pouso com squash,
   * expressão `happy` (^ ^), patinhas dianteiras levantando comemorando e 2ª onda de confete/estrelas.
   */
  public playVictory(
    rig: CharacterRig,
    signal: AbortSignal,
    particles: ParticleEffects,
  ): Promise<void> {
    if (signal.aborted) {
      return Promise.reject(createAbortError());
    }

    const basePos = rig.root.position.clone();
    const baseY = -0.05 * rig.getCrouchProgress();
    rig.setMood('happy');
    particles.spawnVictoryConfetti(basePos);

    let secondWaveTriggered = false;
    let completedNormally = false;

    return this.runTween(
      1.05,
      signal,
      (rawT) => {
        if (!secondWaveTriggered && rawT >= 0.45) {
          secondWaveTriggered = true;
          particles.spawnVictoryConfetti(basePos);
          particles.spawnCollectBurst(basePos, '#ffd43b');
        }

        rig.applyTailWave(rawT * Math.PI * 7, 0.44);
        rig.scarfTailGroup.rotation.x = 0.35 + Math.sin(rawT * Math.PI * 6) * 0.18;

        if (rawT < 0.14) {
          // Antecipação do pulo alegre
          const p = rawT / 0.14;
          rig.applyVolumeScale(1 - easeInOutQuad(p) * 0.18);
          rig.bodyGroup.position.y = baseY;
          rig.bodyGroup.rotation.y = 0;
          rig.paws.frontLeft.rotation.x = -0.25 * p;
          rig.paws.frontRight.rotation.x = -0.25 * p;
        } else if (rawT < 0.64) {
          // Pulo alto com giro 360° no ar + patinhas dianteiras levantando comemorando
          const airT = (rawT - 0.14) / 0.5;
          const arcY = 4 * airT * (1 - airT) * 0.62;
          rig.bodyGroup.position.y = baseY + arcY;
          rig.bodyGroup.rotation.y = easeInOutQuad(airT) * Math.PI * 2;

          const stretch =
            airT < 0.25
              ? 0.82 + 0.36 * easeInOutQuad(airT / 0.25)
              : 1.18 - 0.18 * easeInOutQuad((airT - 0.25) / 0.75);
          rig.applyVolumeScale(stretch);

          const cheerWave = -1.08 + Math.sin(airT * Math.PI * 4) * 0.18;
          rig.paws.frontLeft.rotation.x = cheerWave;
          rig.paws.frontRight.rotation.x = cheerWave;
          rig.paws.frontLeft.rotation.z = 0.24;
          rig.paws.frontRight.rotation.z = -0.24;
        } else if (rawT < 0.8) {
          // Pouso elástico com squash
          const landT = (rawT - 0.64) / 0.16;
          rig.bodyGroup.position.y = baseY;
          rig.bodyGroup.rotation.y = 0;
          const sy =
            landT < 0.35
              ? 1 - (landT / 0.35) * 0.24
              : 0.76 + 0.24 * easeInOutQuad((landT - 0.35) / 0.65);
          rig.applyVolumeScale(sy);
          rig.paws.frontLeft.rotation.x = -0.85 * (1 - landT * 0.3);
          rig.paws.frontRight.rotation.x = -0.85 * (1 - landT * 0.3);
        } else {
          // Comemoração final com patinhas para o alto
          const endT = (rawT - 0.8) / 0.2;
          rig.bodyGroup.position.y = baseY + Math.sin(endT * Math.PI) * 0.14;
          rig.bodyGroup.rotation.y = 0;
          rig.applyVolumeScale(1 + Math.sin(endT * Math.PI) * 0.06);
          const cheerFade = 1 - endT;
          rig.paws.frontLeft.rotation.x = -0.95 * cheerFade;
          rig.paws.frontRight.rotation.x = -0.95 * cheerFade;
          rig.paws.frontLeft.rotation.z = 0.22 * cheerFade;
          rig.paws.frontRight.rotation.z = -0.22 * cheerFade;
        }

        if (rawT >= 1) {
          rig.bodyGroup.position.y = baseY;
          rig.bodyGroup.rotation.set(0, 0, 0);
          rig.bodyGroup.scale.set(1, 1, 1);
          rig.tailGroup.rotation.z = 0;
          rig.tailMidGroup.rotation.z = 0;
          rig.tailTipGroup.rotation.z = 0;
          rig.scarfTailGroup.rotation.set(0, 0, 0);
          resetPawsToRest(rig);
          rig.setMood('happy');
        }
      },
      () => {
        completedNormally = true;
      },
    ).finally(() => {
      if (!completedNormally) {
        rig.bodyGroup.rotation.set(0, 0, 0);
        rig.bodyGroup.scale.set(1, 1, 1);
        resetPawsToRest(rig);
      }
    });
  }

  /**
   * Animação simpática "Quase lá!" (0.65s): abaixa levemente o corpo e orelhas,
   * inclina a cabeça curiosa (0.22 rad) e adota expressão `curious` encorajando tentar de novo.
   */
  public playDisappointed(rig: CharacterRig, signal: AbortSignal): Promise<void> {
    if (signal.aborted) {
      return Promise.reject(createAbortError());
    }

    const baseY = -0.05 * rig.getCrouchProgress();
    rig.setMood('curious');
    let completedNormally = false;

    return this.runTween(
      0.65,
      signal,
      (rawT) => {
        const dip = Math.sin(rawT * Math.PI);
        const tiltIn = easeInOutQuad(Math.min(1, rawT / 0.45));

        rig.bodyGroup.position.y = baseY - 0.065 * dip;
        rig.applyVolumeScale(1 - 0.08 * dip);

        // Cabeça tombada curiosa (0.22 rad)
        rig.headGroup.rotation.z = 0.22 * tiltIn;
        rig.headGroup.rotation.x = 0.14 * rig.getCrouchProgress() + 0.08 * dip;

        // Orelhas abaixam levemente em gesto simpático
        rig.leftEarGroup.rotation.x = 0.24 * dip;
        rig.leftEarGroup.rotation.z = 0.16 * dip;
        rig.rightEarGroup.rotation.x = 0.24 * dip;
        rig.rightEarGroup.rotation.z = -0.16 * dip;

        rig.applyTailWave(rawT * Math.PI * 1.6, 0.16);

        if (rawT >= 1) {
          rig.bodyGroup.position.y = baseY;
          rig.bodyGroup.scale.set(1, 1, 1);
          rig.bodyGroup.rotation.set(0, 0, 0);
          rig.setMood('curious');
          rig.headGroup.rotation.z = 0.22;
        }
      },
      () => {
        completedNormally = true;
      },
    ).finally(() => {
      if (!completedNormally) {
        rig.bodyGroup.rotation.set(0, 0, 0);
        rig.bodyGroup.scale.set(1, 1, 1);
        rig.leftEarGroup.rotation.set(0, 0, 0);
        rig.rightEarGroup.rotation.set(0, 0, 0);
      }
    });
  }

  private getBaseDuration(outcome: SimulationOutcome): number {
    if (outcome.status === 'SPOTTED_BY_DOG') return 0.58;
    if (outcome.status === 'BUMP_OBSTACLE') return 0.48;
    if (outcome.status === 'FALL_WATER' || outcome.status === 'FALL_VOID') return 0.65;
    if (outcome.action === 'JUMP') return 0.48;
    if (outcome.action === 'PUSH' || outcome.action === 'PULL') return 0.42;
    if (outcome.action === 'PICK_ITEM' || outcome.action === 'DROP_ITEM') return 0.4;
    if (outcome.action === 'MEOW' || outcome.action === 'HIDE' || outcome.action === 'WAIT') {
      return 0.36;
    }
    if (outcome.action === 'TURN_LEFT' || outcome.action === 'TURN_RIGHT') return 0.32;
    const dist = Math.hypot(
      outcome.toPose.x - outcome.fromPose.x,
      outcome.toPose.z - outcome.fromPose.z,
    );
    if (dist > 1.2) {
      return Math.min(1.4, 0.26 + dist * 0.14);
    }
    return 0.38;
  }

  private runTween(
    duration: number,
    signal: AbortSignal,
    onUpdate: (progress: number) => void,
    onFinished?: () => void,
  ): Promise<void> {
    this.cancelActive();

    return new Promise<void>((resolve, reject) => {
      const onAbort = () => {
        if (this.activeTween) {
          this.activeTween = null;
        }
        reject(createAbortError());
      };

      signal.addEventListener('abort', onAbort, { once: true });

      this.activeTween = {
        elapsed: 0,
        duration: Math.max(0.05, duration),
        onUpdate,
        onComplete: () => {
          signal.removeEventListener('abort', onAbort);
          onFinished?.();
          resolve();
        },
        onAbort: () => {
          signal.removeEventListener('abort', onAbort);
          reject(createAbortError());
        },
      };
    });
  }
}

export function normalizePoseYaw(pose: Pose3D): Pose3D {
  const normalized = ((pose.yawDeg % 360) + 360) % 360;
  return { ...pose, yawDeg: normalized };
}
