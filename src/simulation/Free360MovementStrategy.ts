import type {
  ActionCommand,
  Free360LevelDefinition,
  Pose3D,
  SensorType,
  SimulationOutcome,
} from '../types';
import type { GoalCheckResult, MovementStrategy } from './MovementStrategy';

export const CAT_COLLISION_RADIUS = 0.28;
export const OBSTACLE_SENSOR_RANGE = 1.5;

export function normalizeYawDeg360(yawDeg: number): number {
  const normalized = ((yawDeg % 360) + 360) % 360;
  return Math.abs(normalized - 360) < 1e-9 ? 0 : normalized;
}

/**
 * Vetor unitário frontal segundo ADR-008:
 * 0° = Norte (0, -1), 90° = Leste (+1, 0), 180° = Sul (0, +1), 270° = Oeste (-1, 0).
 */
export function yawDegToForwardVector(yawDeg: number): { dx: number; dz: number } {
  const rad = (normalizeYawDeg360(yawDeg) * Math.PI) / 180;
  return {
    dx: Math.sin(rad),
    dz: -Math.cos(rad),
  };
}

/**
 * Vetor unitário ortogonal à direita (+90° horário) da orientação `yawDeg`, usado em strafing.
 */
export function yawDegToRightVector(yawDeg: number): { dx: number; dz: number } {
  const rad = (normalizeYawDeg360(yawDeg) * Math.PI) / 180;
  return {
    dx: Math.cos(rad),
    dz: Math.sin(rad),
  };
}

/**
 * Distância mínima euclidiana entre o segmento A(ax, az) -> B(bx, bz) e o ponto P(px, pz).
 */
export function segmentDistanceToPoint(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  px: number,
  pz: number,
): number {
  const abx = bx - ax;
  const abz = bz - az;
  const lenSq = abx * abx + abz * abz;
  if (lenSq < 1e-10) {
    return Math.hypot(px - ax, pz - az);
  }
  const t = Math.max(0, Math.min(1, ((px - ax) * abx + (pz - az) * abz) / lenSq));
  const closestX = ax + abx * t;
  const closestZ = az + abz * t;
  return Math.hypot(px - closestX, pz - closestZ);
}

/**
 * Retorna o menor parâmetro t ∈ [0, 1] onde o segmento A->B toca ou entra no círculo (cx, cz, radius),
 * ou null se não houver interseção. Evita atravessar obstáculos ("tunneling") em movimentos longos.
 */
export function segmentCircleIntersectT(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  cx: number,
  cz: number,
  radius: number,
): number | null {
  const dx = bx - ax;
  const dz = bz - az;
  const fx = ax - cx;
  const fz = az - cz;

  const rSq = radius * radius;
  if (fx * fx + fz * fz < rSq) {
    return 0;
  }

  const a = dx * dx + dz * dz;
  if (a < 1e-10) {
    return null;
  }

  const b = 2 * (fx * dx + fz * dz);
  const c = fx * fx + fz * fz - rSq;
  const discriminant = b * b - 4 * a * c;
  if (discriminant < 0) {
    return null;
  }

  const sqrtD = Math.sqrt(discriminant);
  const t1 = (-b - sqrtD) / (2 * a);
  const t2 = (-b + sqrtD) / (2 * a);

  if (t1 >= 0 && t1 <= 1) return t1;
  if (t2 >= 0 && t2 <= 1) return t2;
  return null;
}

/**
 * Estratégia de simulação contínua 360° em campo aberto (Grupo 2 / Bloco G — ADR-018).
 * TypeScript puro sem dependência de Three.js, Blockly ou React.
 */
export class Free360MovementStrategy implements MovementStrategy {
  private readonly level: Free360LevelDefinition;
  private x = 0;
  private y = 0;
  private z = 0;
  private yawDeg = 0;
  private readonly collectedIds = new Set<string>();

  constructor(level: Free360LevelDefinition) {
    this.level = level;
    this.reset();
  }

  public getInitialPose(): Pose3D {
    const { start } = this.level.world;
    return {
      x: start.x,
      y: start.y,
      z: start.z,
      yawDeg: normalizeYawDeg360(start.yawDeg),
    };
  }

  public getInitialCollectibleIds(): string[] {
    return this.level.world.collectibles.map((item) => item.id);
  }

  public getCurrentPose(): Pose3D {
    return {
      x: this.x,
      y: this.y,
      z: this.z,
      yawDeg: this.yawDeg,
    };
  }

  public getCollectedIds(): string[] {
    return Array.from(this.collectedIds);
  }

  public reset(): void {
    const { start } = this.level.world;
    this.x = start.x;
    this.y = start.y;
    this.z = start.z;
    this.yawDeg = normalizeYawDeg360(start.yawDeg);
    this.collectedIds.clear();
  }

  public applyAction(command: ActionCommand): SimulationOutcome {
    const fromPose = this.getCurrentPose();

    switch (command.type) {
      case 'TURN_LEFT': {
        const angle = this.sanitizeAngle(command.angleDeg ?? 90);
        this.yawDeg = normalizeYawDeg360(this.yawDeg - angle);
        return {
          action: command.type,
          blockId: command.blockId,
          fromPose,
          toPose: this.getCurrentPose(),
          status: 'SUCCESS',
          fatal: false,
        };
      }

      case 'TURN_RIGHT': {
        const angle = this.sanitizeAngle(command.angleDeg ?? 90);
        this.yawDeg = normalizeYawDeg360(this.yawDeg + angle);
        return {
          action: command.type,
          blockId: command.blockId,
          fromPose,
          toPose: this.getCurrentPose(),
          status: 'SUCCESS',
          fatal: false,
        };
      }

      case 'MOVE_FORWARD': {
        const { dx, dz } = yawDegToForwardVector(this.yawDeg);
        return this.handleLinearMove(command.type, command.blockId, fromPose, dx, dz, command.amount ?? 1);
      }

      case 'MOVE_BACKWARD': {
        const { dx, dz } = yawDegToForwardVector(this.yawDeg);
        return this.handleLinearMove(command.type, command.blockId, fromPose, -dx, -dz, command.amount ?? 1);
      }

      case 'STRAFE_RIGHT': {
        const { dx, dz } = yawDegToRightVector(this.yawDeg);
        return this.handleLinearMove(command.type, command.blockId, fromPose, dx, dz, command.amount ?? 1);
      }

      case 'STRAFE_LEFT': {
        const { dx, dz } = yawDegToRightVector(this.yawDeg);
        return this.handleLinearMove(command.type, command.blockId, fromPose, -dx, -dz, command.amount ?? 1);
      }

      case 'JUMP':
        return this.handleJump(command.blockId, fromPose, command.amount ?? 2);

      case 'PICK_ITEM':
        return this.handlePickItem(command.blockId, fromPose);

      case 'WAIT':
        return {
          action: command.type,
          blockId: command.blockId,
          fromPose,
          toPose: fromPose,
          status: 'WAITED',
          fatal: false,
        };

      case 'MEOW':
        return {
          action: command.type,
          blockId: command.blockId,
          fromPose,
          toPose: fromPose,
          status: 'MEOWED',
          fatal: false,
        };

      default:
        return {
          action: command.type,
          blockId: command.blockId,
          fromPose,
          toPose: fromPose,
          status: 'SUCCESS',
          fatal: false,
        };
    }
  }

  public checkSensor(sensor: SensorType): boolean {
    switch (sensor) {
      case 'AT_GOAL': {
        const { goal } = this.level.world;
        return Math.hypot(this.x - goal.x, this.z - goal.z) <= goal.radius;
      }

      case 'HAS_ITEM_HERE':
        return this.findNearbyUncollected().length > 0;

      case 'OBSTACLE_AHEAD': {
        const { dx, dz } = yawDegToForwardVector(this.yawDeg);
        const probeX = this.x + dx * OBSTACLE_SENSOR_RANGE;
        const probeZ = this.z + dz * OBSTACLE_SENSOR_RANGE;
        if (this.isOutOfBounds(probeX, probeZ)) {
          return true;
        }
        return this.level.world.obstacles.some(
          (obs) =>
            segmentCircleIntersectT(
              this.x,
              this.z,
              probeX,
              probeZ,
              obs.x,
              obs.z,
              obs.radius + CAT_COLLISION_RADIUS,
            ) !== null,
        );
      }

      case 'PATH_CLEAR':
        return !this.checkSensor('OBSTACLE_AHEAD');

      case 'DOG_WATCHING':
        return false;
    }
  }

  public isGoalReached(requireAllCollectibles: boolean): GoalCheckResult {
    if (this.level.world.sandbox) {
      return { reached: true };
    }

    const { goal, collectibles } = this.level.world;
    const dist = Math.hypot(this.x - goal.x, this.z - goal.z);

    if (dist > goal.radius) {
      return {
        reached: false,
        reasonPtBr: 'Quase lá! O gatinho ainda não alcançou o portal da caminha.',
      };
    }

    if (requireAllCollectibles && this.collectedIds.size < collectibles.length) {
      return {
        reached: false,
        reasonPtBr: 'O gatinho chegou ao portal, mas faltou coletar todas as estrelas/itens do caminho!',
      };
    }

    return { reached: true };
  }

  private handleLinearMove(
    action: ActionCommand['type'],
    blockId: string,
    fromPose: Pose3D,
    dirX: number,
    dirZ: number,
    rawAmount: number,
  ): SimulationOutcome {
    const dist = this.sanitizeDistance(rawAmount);
    const targetX = this.x + dirX * dist;
    const targetZ = this.z + dirZ * dist;

    for (const obs of this.level.world.obstacles) {
      const hitT = segmentCircleIntersectT(
        this.x,
        this.z,
        targetX,
        targetZ,
        obs.x,
        obs.z,
        obs.radius + CAT_COLLISION_RADIUS,
      );
      if (hitT !== null) {
        return {
          action,
          blockId,
          fromPose,
          toPose: fromPose,
          status: 'BUMP_OBSTACLE',
          fatal: true,
          messagePtBr: obs.jumpable
            ? 'Ops! Há um obstáculo baixo no caminho — tente usar Pular ou desviar!'
            : 'Ops! O gatinho encontrou um obstáculo no caminho!',
        };
      }
    }

    if (this.isOutOfBounds(targetX, targetZ)) {
      return {
        action,
        blockId,
        fromPose,
        toPose: fromPose,
        status: 'BUMP_OBSTACLE',
        fatal: true,
        messagePtBr: 'Ops! O gatinho chegou na cerca do campo!',
      };
    }

    const startX = this.x;
    const startZ = this.z;
    this.x = targetX;
    this.z = targetZ;

    const collected =
      this.level.world.autoCollect !== false
        ? this.sweepCollectibles(startX, startZ, targetX, targetZ)
        : [];

    return {
      action,
      blockId,
      fromPose,
      toPose: this.getCurrentPose(),
      status: collected.length > 0 ? 'COLLECTED' : 'SUCCESS',
      fatal: false,
      ...(collected.length > 0
        ? { collectedItemId: collected[0], collectedItemIds: collected }
        : {}),
    };
  }

  private handleJump(blockId: string, fromPose: Pose3D, rawAmount: number): SimulationOutcome {
    const dist = this.sanitizeDistance(rawAmount);
    const { dx, dz } = yawDegToForwardVector(this.yawDeg);
    const targetX = this.x + dx * dist;
    const targetZ = this.z + dz * dist;

    for (const obs of this.level.world.obstacles) {
      const combinedRadius = obs.radius + CAT_COLLISION_RADIUS;
      if (!obs.jumpable) {
        const hitT = segmentCircleIntersectT(
          this.x,
          this.z,
          targetX,
          targetZ,
          obs.x,
          obs.z,
          combinedRadius,
        );
        if (hitT !== null) {
          return {
            action: 'JUMP',
            blockId,
            fromPose,
            toPose: fromPose,
            status: 'BUMP_OBSTACLE',
            fatal: true,
            messagePtBr: 'Boing! Esse obstáculo é alto demais para pular!',
          };
        }
      } else {
        // Obstáculo baixo pulável: só bloqueia se o gatinho pousar exatamente em cima dele
        const landingDist = Math.hypot(targetX - obs.x, targetZ - obs.z);
        if (landingDist < obs.radius * 0.75 + CAT_COLLISION_RADIUS) {
          return {
            action: 'JUMP',
            blockId,
            fromPose,
            toPose: fromPose,
            status: 'BUMP_OBSTACLE',
            fatal: true,
            messagePtBr: 'Quase! Ajuste a posição antes de pular para pousar depois do obstáculo.',
          };
        }
      }
    }

    if (this.isOutOfBounds(targetX, targetZ)) {
      return {
        action: 'JUMP',
        blockId,
        fromPose,
        toPose: fromPose,
        status: 'BUMP_OBSTACLE',
        fatal: true,
        messagePtBr: 'Ops! Esse pulo passa da cerca do campo!',
      };
    }

    const startX = this.x;
    const startZ = this.z;
    this.x = targetX;
    this.z = targetZ;

    const collected =
      this.level.world.autoCollect !== false
        ? this.sweepCollectibles(startX, startZ, targetX, targetZ)
        : [];

    return {
      action: 'JUMP',
      blockId,
      fromPose,
      toPose: this.getCurrentPose(),
      status: collected.length > 0 ? 'COLLECTED' : 'SUCCESS',
      fatal: false,
      ...(collected.length > 0
        ? { collectedItemId: collected[0], collectedItemIds: collected }
        : {}),
    };
  }

  private handlePickItem(blockId: string, fromPose: Pose3D): SimulationOutcome {
    const nearby = this.findNearbyUncollected();
    if (nearby.length === 0) {
      return {
        action: 'PICK_ITEM',
        blockId,
        fromPose,
        toPose: fromPose,
        status: 'NOTHING_TO_PICK',
        fatal: false,
      };
    }

    const pickedIds: string[] = [];
    for (const item of nearby) {
      this.collectedIds.add(item.id);
      pickedIds.push(item.id);
    }

    return {
      action: 'PICK_ITEM',
      blockId,
      fromPose,
      toPose: fromPose,
      status: 'COLLECTED',
      fatal: false,
      collectedItemId: pickedIds[0],
      collectedItemIds: pickedIds,
    };
  }

  private findNearbyUncollected() {
    return this.level.world.collectibles.filter((item) => {
      if (this.collectedIds.has(item.id)) return false;
      const pickupRadius = Math.max(item.radius, 0.85) + CAT_COLLISION_RADIUS;
      return Math.hypot(this.x - item.x, this.z - item.z) <= pickupRadius;
    });
  }

  private sweepCollectibles(ax: number, az: number, bx: number, bz: number): string[] {
    const picked: string[] = [];
    for (const item of this.level.world.collectibles) {
      if (this.collectedIds.has(item.id)) continue;
      const dist = segmentDistanceToPoint(ax, az, bx, bz, item.x, item.z);
      if (dist <= item.radius + CAT_COLLISION_RADIUS) {
        this.collectedIds.add(item.id);
        picked.push(item.id);
      }
    }
    return picked;
  }

  private isOutOfBounds(px: number, pz: number): boolean {
    const halfW = this.level.world.bounds.width / 2 - CAT_COLLISION_RADIUS;
    const halfD = this.level.world.bounds.depth / 2 - CAT_COLLISION_RADIUS;
    return Math.abs(px) > halfW || Math.abs(pz) > halfD;
  }

  private sanitizeDistance(raw: number): number {
    if (!Number.isFinite(raw)) return 1;
    return Math.max(0.1, Math.min(25, raw));
  }

  private sanitizeAngle(raw: number): number {
    if (!Number.isFinite(raw)) return 90;
    return Math.max(-720, Math.min(720, raw));
  }
}
