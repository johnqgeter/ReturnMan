import type RAPIER from '@dimforge/rapier3d-compat';
import { createCharacter } from './character';
import type { MovingBody } from './moving-body';
import { hitPower, type Ratings, type Tuning } from './tuning';
import type { Vec3 } from './types';
import { YARD } from './field';

type Rapier = typeof RAPIER;

const DEGREES = Math.PI / 180;

/** What a Defender steers for: the landing spot, the ball carrier or the Loose Ball. */
export interface PursuitTarget {
  readonly position: Vec3;
  readonly velocity: Vec3;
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
  /** His force in contact, derived from his Ratings: the closing speed is scaled by it. */
  readonly hitPower: number;
}

/** A Defender: a computer-steered character who starts at `setup.start` facing upfield (-z). */
export function createDefender(rapier: Rapier, world: RAPIER.World, tuning: Tuning, setup: DefenderSetup): Defender {
  const { ratings } = setup;
  const character = createCharacter(rapier, world, tuning, setup.id, setup.start, Math.PI);
  const { move } = character;
  const topSpeed = Math.max(0, tuning.sprintSpeed - tuning.defenderSpeedBelowSprint) * ratings.speed;
  const converge = tuning.convergeDistanceYards * YARD;
  const trail = tuning.kickerTrailYards * YARD;
  let recoveryStepsLeft = 0;

  return {
    pursue(target, stepSeconds, gravity) {
      if (recoveryStepsLeft > 0) {
        recoveryStepsLeft--;
        move(STILL, stepSeconds, gravity);
        return;
      }
      const at = character.position();
      // Pursuit: aim at where the target will be when the Defender can get there.
      const lead = Math.min(tuning.defenderMaxLeadSeconds, interceptSeconds(target, at, topSpeed));
      const aim = {
        x: target.position.x + target.velocity.x * lead - at.x,
        z: target.position.z + target.velocity.z * lead - at.z,
      };
      const length = Math.hypot(aim.x, aim.z);
      if (length < 1e-6) {
        move(STILL, stepSeconds, gravity);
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
      const heading = character.heading();
      const maxTurn = tuning.defenderTurnRateDegreesPerSecond * DEGREES * stepSeconds;
      const wanted = angleDifference(Math.atan2(steer.x, steer.z), heading);
      const travel = heading + Math.max(-maxTurn, Math.min(maxTurn, wanted));
      // Never overshoot the aim point within one step.
      const speed = Math.min(topSpeed, length / stepSeconds);
      move({ x: Math.sin(travel) * speed, z: Math.cos(travel) * speed }, stepSeconds, gravity);
    },
    stand(stepSeconds, gravity) {
      move(STILL, stepSeconds, gravity);
    },
    recoverFromBump(stepSeconds) {
      recoveryStepsLeft = Math.round(tuning.defenderBumpRecoverySeconds / stepSeconds);
    },
    recovering: () => recoveryStepsLeft > 0,
    reset() {
      character.reset();
      recoveryStepsLeft = 0;
    },
    position: character.position,
    velocity: character.velocity,
    movingBody: character.movingBody,
    ratings,
    hitPower: hitPower(ratings, tuning),
  };
}

const STILL = { x: 0, z: 0 };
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
