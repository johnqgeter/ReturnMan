import type RAPIER from '@dimforge/rapier3d-compat';
import { CHARACTER_GROUPS } from './collision-groups';
import type { MovingBody } from './moving-body';
import { CHARACTER_HALF_HEIGHT, CHARACTER_RADIUS } from './returner';
import type { Tuning } from './tuning';
import type { Vec3 } from './types';
import { YARD } from './field';

type Rapier = typeof RAPIER;

const CONTROLLER_OFFSET = 0.02;
const DEGREES = Math.PI / 180;

/** What a Defender steers for: the landing spot, the ball carrier or the Loose Ball. */
export interface PursuitTarget {
  readonly position: Vec3;
  readonly velocity: Vec3;
}

/** A player's Ratings, drawn from his Team Profile: multipliers around 1. */
export interface Ratings {
  readonly speed: number;
  readonly strength: number;
}

export interface DefenderSetup {
  readonly id: string;
  /** His spot on the kick line (the kicker's behind the tee). */
  readonly start: { readonly x: number; readonly z: number };
  readonly ratings: Ratings;
  /** True for the kicker, who trails the play instead of running a Lane. */
  readonly kicker: boolean;
}

export interface Defender {
  /**
   * Moves the capsule one step at top speed. His aim blends from his Lane (straight upfield; the
   * kicker's is a spot `tuning.kickerTrailYards` behind the target) toward where the target will
   * be (pursuit), more strongly the closer he is (see `tuning.convergeDistanceYards`). Recovering
   * from a Bump, he stands. His direction of travel turns toward the aim no faster than
   * `tuning.defenderTurnRateDegreesPerSecond`, so a sharp cut makes him overrun. Call before the
   * world steps.
   */
  pursue(target: PursuitTarget, stepSeconds: number, gravity: number): void;
  /** Stands still for one step (before the kick and after the Return ends). */
  stand(stepSeconds: number, gravity: number): void;
  /** Starts the recovery after a Bump: the Defender stands for `tuning.defenderBumpRecoverySeconds`. */
  recoverFromBump(stepSeconds: number): void;
  /** True while recovering from a Bump; a recovering Defender's contact counts for nothing. */
  recovering(): boolean;
  /** Puts the Defender back at the start spot on the kick line, standing still. */
  reset(): void;
  /** Capsule centre after the most recent world step. */
  position(): Vec3;
  /** Velocity over the most recent step, in metres per second. */
  velocity(): Vec3;
  readonly movingBody: MovingBody;
  readonly ratings: Ratings;
}

/**
 * A Defender: a capsule moved by its own character controller (like the Returner, ADR 0003),
 * steered by the computer. He starts at `setup.start` and faces upfield (-z).
 */
export function createDefender(rapier: Rapier, world: RAPIER.World, tuning: Tuning, setup: DefenderSetup): Defender {
  const { start, ratings } = setup;
  // Standing the controller offset clear of the ground, like the Returner's start spot.
  const home = { x: start.x, y: CHARACTER_HALF_HEIGHT + CHARACTER_RADIUS + CONTROLLER_OFFSET, z: start.z };
  const upfield = Math.PI;
  const body = world.createRigidBody(
    rapier.RigidBodyDesc.kinematicPositionBased()
      .setTranslation(home.x, home.y, home.z)
      .setRotation(yawRotation(upfield)),
  );
  const collider = world.createCollider(
    rapier.ColliderDesc.capsule(CHARACTER_HALF_HEIGHT, CHARACTER_RADIUS).setCollisionGroups(
      CHARACTER_GROUPS,
    ),
    body,
  );
  const controller = world.createCharacterController(CONTROLLER_OFFSET);
  // No snap-to-ground: it parks the capsule right at the controller offset, where every step's
  // cast grazes the flat ground and trims the move; gravity brings the capsule down instead.
  controller.enableAutostep(tuning.maxStepHeight, CHARACTER_RADIUS / 2, false);

  const topSpeed = Math.max(0, tuning.sprintSpeed - tuning.defenderSpeedBelowSprint) * ratings.speed;
  const converge = tuning.convergeDistanceYards * YARD;
  const trail = tuning.kickerTrailYards * YARD;
  let verticalSpeed = 0;
  let grounded = false;
  let heading = upfield;
  let velocity: Vec3 = { x: 0, y: 0, z: 0 };
  let recoveryStepsLeft = 0;

  function move(horizontal: { x: number; z: number }, stepSeconds: number, gravity: number) {
    // Gravity only while airborne. Pushing a grounded capsule down into flat ground makes Rapier's
    // slope handling drop the whole step's movement now and then (a one-step stall).
    verticalSpeed = grounded ? 0 : verticalSpeed + gravity * stepSeconds;
    controller.computeColliderMovement(
      collider,
      { x: horizontal.x * stepSeconds, y: verticalSpeed * stepSeconds, z: horizontal.z * stepSeconds },
      undefined,
      CHARACTER_GROUPS,
    );
    const moved = controller.computedMovement();
    grounded = controller.computedGrounded();
    const at = body.translation();
    if (Math.hypot(horizontal.x, horizontal.z) > 0) heading = Math.atan2(horizontal.x, horizontal.z);
    // Moved now rather than at the world step, so the next character's controller sees him here.
    body.setTranslation({ x: at.x + moved.x, y: at.y + moved.y, z: at.z + moved.z }, true);
    body.setRotation(yawRotation(heading), true);
    world.propagateModifiedBodyPositionsToColliders();
    velocity = { x: moved.x / stepSeconds, y: moved.y / stepSeconds, z: moved.z / stepSeconds };
  }

  return {
    pursue(target, stepSeconds, gravity) {
      if (recoveryStepsLeft > 0) {
        recoveryStepsLeft--;
        move({ x: 0, z: 0 }, stepSeconds, gravity);
        return;
      }
      const at = body.translation();
      // Pursuit: aim at where the target will be when the Defender can get there.
      const lead = Math.min(tuning.defenderMaxLeadSeconds, interceptSeconds(target, at, topSpeed));
      const aim = {
        x: target.position.x + target.velocity.x * lead - at.x,
        z: target.position.z + target.velocity.z * lead - at.z,
      };
      const length = Math.hypot(aim.x, aim.z);
      if (length < 1e-6) {
        move({ x: 0, z: 0 }, stepSeconds, gravity);
        return;
      }
      // Far from the target he keeps to his Lane; the pull toward it grows as he closes in.
      const pull = Math.min(1, (converge / Math.hypot(target.position.x - at.x, target.position.z - at.z)) ** 2);
      const lane = setup.kicker ? toward(at, { x: target.position.x, z: target.position.z + trail }) : UPFIELD;
      const steer = {
        x: (1 - pull) * lane.x + (pull * aim.x) / length,
        z: (1 - pull) * lane.z + (pull * aim.z) / length,
      };
      // Turn toward the aim, but no faster than the turn rate allows.
      const maxTurn = tuning.defenderTurnRateDegreesPerSecond * DEGREES * stepSeconds;
      const wanted = angleDifference(Math.atan2(steer.x, steer.z), heading);
      const travel = heading + Math.max(-maxTurn, Math.min(maxTurn, wanted));
      // Never overshoot the aim point within one step.
      const speed = Math.min(topSpeed, length / stepSeconds);
      move({ x: Math.sin(travel) * speed, z: Math.cos(travel) * speed }, stepSeconds, gravity);
    },
    stand(stepSeconds, gravity) {
      move({ x: 0, z: 0 }, stepSeconds, gravity);
    },
    recoverFromBump(stepSeconds) {
      recoveryStepsLeft = Math.round(tuning.defenderBumpRecoverySeconds / stepSeconds);
    },
    recovering: () => recoveryStepsLeft > 0,
    reset() {
      body.setTranslation(home, true);
      body.setRotation(yawRotation(upfield), true);
      verticalSpeed = 0;
      grounded = false;
      heading = upfield;
      velocity = { x: 0, y: 0, z: 0 };
      recoveryStepsLeft = 0;
    },
    position: () => ({ ...body.translation() }),
    velocity: () => velocity,
    movingBody: { id: setup.id, body },
    ratings,
  };
}

const UPFIELD = { x: 0, z: -1 };

/** Unit direction on the field plane from `from` to `to` (upfield if they coincide). */
function toward(from: Vec3, to: { x: number; z: number }) {
  const length = Math.hypot(to.x - from.x, to.z - from.z);
  return length < 1e-6 ? UPFIELD : { x: (to.x - from.x) / length, z: (to.z - from.z) / length };
}

/**
 * Seconds until a pursuer at `from` running at `speed` can meet the target if the target keeps
 * its velocity (on the field plane): the smallest positive t with |p + v t| = speed t, where p is
 * the target's offset. When the target outruns the pursuer and no meeting exists, the time to
 * cover today's distance, so the pursuer still leads a fleeing target.
 */
function interceptSeconds(target: PursuitTarget, from: Vec3, speed: number): number {
  const p = { x: target.position.x - from.x, z: target.position.z - from.z };
  const v = { x: target.velocity.x, z: target.velocity.z };
  const distance = Math.hypot(p.x, p.z);
  if (speed <= 0) return 0;
  const a = v.x * v.x + v.z * v.z - speed * speed;
  const b = 2 * (p.x * v.x + p.z * v.z);
  const c = distance * distance;
  const fallback = distance / speed;
  if (Math.abs(a) < 1e-9) return b < 0 ? -c / b : fallback;
  const discriminant = b * b - 4 * a * c;
  if (discriminant < 0) return fallback;
  const root = Math.sqrt(discriminant);
  const times = [(-b - root) / (2 * a), (-b + root) / (2 * a)].filter((t) => t > 0);
  return times.length > 0 ? Math.min(...times) : fallback;
}

/** `a - b` wrapped into [-pi, pi). */
function angleDifference(a: number, b: number): number {
  const d = (a - b) % (2 * Math.PI);
  return d >= Math.PI ? d - 2 * Math.PI : d < -Math.PI ? d + 2 * Math.PI : d;
}

function yawRotation(yaw: number) {
  return { x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) };
}
