import * as THREE from 'three';
import type { DynamicWorldSnapshot, Pose3D, SimulationOutcome } from '../types';
import type { CharacterRig } from './CharacterRig';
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

interface ActiveTween {
  elapsed: number;
  duration: number;
  onUpdate: (progress: number) => void;
  onComplete: () => void;
  onAbort: () => void;
}

export interface AnimatorHooks {
  onCollectItem?: (itemId: string) => void;
  onDropItem?: (zoneId: string) => void;
  onTrailSegment?: (from: Pose3D, to: Pose3D) => void;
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

    if (outcome.action !== 'HIDE') {
      rig.setHiding(false);
    }

    const from = outcome.fromPose;
    const to = outcome.toPose;
    const yawDelta = shortestAngleDeltaDeg(from.yawDeg, to.yawDeg);
    const spottedIds: readonly string[] =
      outcome.status === 'SPOTTED_BY_DOG'
        ? outcome.spottedDogIds ?? outcome.worldSnapshot?.guardDogs.map((d) => d.id) ?? []
        : [];
    let effectTriggered = false;

    return this.runTween(duration, signal, (rawT) => {
      const t = easeInOutQuad(rawT);

      if (outcome.worldSnapshot) {
        hooks.onDynamicWorldStep?.(
          outcome.worldSnapshot,
          t,
          spottedIds,
          rawT >= 1,
        );
      }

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
          rig.bodyGroup.position.y = Math.abs(Math.sin(alertPhase * Math.PI * 2)) * 0.24;
          rig.bodyGroup.scale.set(0.95, 1.1, 0.95);
          if (!effectTriggered) {
            effectTriggered = true;
            particles.spawnBumpStars(new THREE.Vector3(to.x, to.y, to.z));
          }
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
        rig.bodyGroup.scale.set(
          1 + Math.sin(rawT * Math.PI) * 0.12,
          1 - Math.sin(rawT * Math.PI) * 0.12,
          1,
        );
        if (!effectTriggered && rawT >= 0.35) {
          effectTriggered = true;
          particles.spawnBumpStars(new THREE.Vector3(from.x, from.y, from.z));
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
        if (!effectTriggered && outcome.status === 'FALL_WATER' && rawT >= 0.5) {
          effectTriggered = true;
          particles.spawnWaterSplash(new THREE.Vector3(to.x, to.y, to.z));
        }
        return;
      }

      if (outcome.action === 'HIDE') {
        if (outcome.status === 'HIDING') {
          const crouchT = easeInOutQuad(rawT);
          rig.applyCrouchProgress(crouchT);
          if (rawT >= 1) {
            rig.setHiding(true);
          }
        } else {
          rig.headGroup.rotation.y = Math.sin(rawT * Math.PI * 3) * 0.28;
        }
        return;
      }

      if (outcome.action === 'WAIT') {
        rig.headGroup.rotation.y = Math.sin(rawT * Math.PI * 2) * 0.36;
        rig.bodyGroup.position.y = Math.sin(rawT * Math.PI * 2) * 0.02;
        return;
      }

      if (outcome.action === 'MEOW') {
        rig.headGroup.rotation.x = -Math.sin(rawT * Math.PI) * 0.32;
        rig.tailGroup.rotation.z = Math.sin(rawT * Math.PI * 4) * 0.35;
        rig.bodyGroup.scale.set(
          1 + Math.sin(rawT * Math.PI) * 0.06,
          1 + Math.sin(rawT * Math.PI) * 0.08,
          1,
        );
        if (!effectTriggered && rawT >= 0.25) {
          effectTriggered = true;
          particles.spawnMeowWave(new THREE.Vector3(from.x, from.y, from.z));
        }
        return;
      }

      if (outcome.action === 'JUMP') {
        const arcY = Math.sin(rawT * Math.PI) * 0.62;
        rig.setPose({
          x: from.x + (to.x - from.x) * t,
          y: from.y + (to.y - from.y) * t + arcY,
          z: from.z + (to.z - from.z) * t,
          yawDeg: from.yawDeg + yawDelta * t,
        });
        const stretch = 1 + Math.sin(rawT * Math.PI) * 0.14;
        rig.bodyGroup.scale.set(1 / Math.sqrt(stretch), stretch, 1 / Math.sqrt(stretch));
        if (!effectTriggered && rawT >= 0.88) {
          effectTriggered = true;
          particles.spawnDustPuff(new THREE.Vector3(to.x, to.y, to.z));
          const collectedIds = outcome.collectedItemIds ?? (outcome.collectedItemId ? [outcome.collectedItemId] : []);
          for (const itemId of collectedIds) {
            hooks.onCollectItem?.(itemId);
          }
          if (collectedIds.length > 0) {
            particles.spawnCollectBurst(new THREE.Vector3(to.x, to.y, to.z));
          }
          hooks.onTrailSegment?.(from, to);
        }
        return;
      }

      if (outcome.action === 'PICK_ITEM') {
        if (outcome.status === 'COLLECTED' && (outcome.collectedItemId || outcome.collectedItemIds?.length)) {
          rig.bodyGroup.position.y = Math.sin(rawT * Math.PI) * 0.18;
          rig.headGroup.rotation.x = Math.sin(rawT * Math.PI) * 0.25;
          if (!effectTriggered && rawT >= 0.45) {
            effectTriggered = true;
            const collectedIds = outcome.collectedItemIds ?? (outcome.collectedItemId ? [outcome.collectedItemId] : []);
            for (const itemId of collectedIds) {
              hooks.onCollectItem?.(itemId);
            }
            if (outcome.carriedItem !== undefined) {
              rig.setCarriedItem(outcome.carriedItem);
            }
            particles.spawnCollectBurst(new THREE.Vector3(from.x, from.y, from.z));
          }
        } else {
          // Balançar a cabeça simpático quando não há item ou mochila cheia
          rig.headGroup.rotation.y = Math.sin(rawT * Math.PI * 3) * 0.28;
        }
        return;
      }

      if (outcome.action === 'DROP_ITEM') {
        if (outcome.status === 'DROPPED' && outcome.dropZoneId) {
          rig.bodyGroup.position.y = Math.sin(rawT * Math.PI) * 0.14;
          rig.headGroup.rotation.x = Math.sin(rawT * Math.PI) * 0.3;
          if (!effectTriggered && rawT >= 0.45) {
            effectTriggered = true;
            rig.setCarriedItem(null);
            hooks.onDropItem?.(outcome.dropZoneId);
            particles.spawnCollectBurst(new THREE.Vector3(from.x, from.y, from.z));
          }
        } else {
          // Balançar a cabeça quando cesto errado ou mochila vazia
          rig.headGroup.rotation.y = Math.sin(rawT * Math.PI * 3) * 0.3;
        }
        return;
      }

      // MOVE_FORWARD, MOVE_BACKWARD, STRAFE_LEFT, STRAFE_RIGHT, PUSH, PULL, TURN_LEFT, TURN_RIGHT
      const isPushOrPull = outcome.action === 'PUSH' || outcome.action === 'PULL';
      const isStrafe = outcome.action === 'STRAFE_LEFT' || outcome.action === 'STRAFE_RIGHT';
      const isLinearWalk =
        outcome.action === 'MOVE_FORWARD' ||
        outcome.action === 'MOVE_BACKWARD' ||
        isStrafe;
      const travelDist = Math.hypot(to.x - from.x, to.z - from.z);
      const stepCycles = Math.max(1, Math.round(travelDist));
      const hopY =
        Math.abs(Math.sin(rawT * Math.PI * stepCycles)) *
        (isLinearWalk ? 0.075 : isPushOrPull ? 0.03 : 0.06);

      rig.setPose({
        x: from.x + (to.x - from.x) * t,
        y: from.y + (to.y - from.y) * t + hopY,
        z: from.z + (to.z - from.z) * t,
        yawDeg: from.yawDeg + yawDelta * t,
      });

      if (isStrafe) {
        const leanSign = outcome.action === 'STRAFE_RIGHT' ? -1 : 1;
        rig.bodyGroup.rotation.z = leanSign * Math.sin(rawT * Math.PI) * 0.14;
      }

      if (isPushOrPull) {
        rig.headGroup.rotation.x = outcome.action === 'PUSH' ? 0.18 : -0.08;
        if (
          !effectTriggered &&
          rawT >= 0.35 &&
          (outcome.status === 'PUSHED_BOX' || outcome.status === 'PULLED_BOX')
        ) {
          effectTriggered = true;
          particles.spawnDustPuff(new THREE.Vector3(to.x, to.y, to.z));
        }
      }

      if (isLinearWalk && !effectTriggered && rawT >= 0.85) {
        effectTriggered = true;
        const collectedIds = outcome.collectedItemIds ?? (outcome.collectedItemId ? [outcome.collectedItemId] : []);
        for (const itemId of collectedIds) {
          hooks.onCollectItem?.(itemId);
        }
        if (collectedIds.length > 0) {
          particles.spawnCollectBurst(new THREE.Vector3(to.x, to.y, to.z));
        }
        hooks.onTrailSegment?.(from, to);
      }

      if (isLinearWalk || isPushOrPull) {
        const stride = Math.sin(rawT * Math.PI * 2 * stepCycles) * 0.045;
        rig.paws.frontLeft.position.y = 0.06 + Math.max(0, stride);
        rig.paws.backRight.position.y = 0.06 + Math.max(0, stride);
        rig.paws.frontRight.position.y = 0.06 + Math.max(0, -stride);
        rig.paws.backLeft.position.y = 0.06 + Math.max(0, -stride);
      }
    }).finally(() => {
      rig.resetPoseTransforms();
    });
  }

  public playVictory(
    rig: CharacterRig,
    signal: AbortSignal,
    particles: ParticleEffects,
  ): Promise<void> {
    if (signal.aborted) {
      return Promise.reject(createAbortError());
    }

    const basePos = rig.root.position.clone();
    particles.spawnVictoryConfetti(basePos);

    return this.runTween(0.95, signal, (rawT) => {
      const hops = Math.abs(Math.sin(rawT * Math.PI * 2)) * 0.32;
      rig.bodyGroup.position.y = hops;
      rig.tailGroup.rotation.z = Math.sin(rawT * Math.PI * 6) * 0.45;
    }).finally(() => {
      rig.resetPoseTransforms();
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
