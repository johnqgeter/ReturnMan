import type RAPIER from '@dimforge/rapier3d-compat';
import { CHARACTER_GROUPS } from './collision-groups';
import { yardLineZ } from './field';
import { hitPower, type Tuning } from './tuning';
import type { MovingBody } from './moving-body';
import type { ControlIntent, JukedEvent, Vec3 } from './types';

type Rapier = typeof RAPIER;

/** Capsule radius shared by every character (Returner and Defender). */
export const CHARACTER_RADIUS = 0.35;
/** Half the height of the capsule's cylinder part, shared by every character. */
export const CHARACTER_HALF_HEIGHT = 0.55;
const RADIUS = CHARACTER_RADIUS;
const HALF_HEIGHT = CHARACTER_HALF_HEIGHT;
const CONTROLLER_OFFSET = 0.02;
/**
 * Capsule centre at the start of every Return: standing on the Returner's own 5-yard line, the
 * controller offset clear of the ground, where the controller keeps a grounded capsule. A capsule
 * reset touching the ground can be nudged sideways on its first step.
 */
const START = { x: 0, y: HALF_HEIGHT + RADIUS + CONTROLLER_OFFSET, z: yardLineZ(5) };
const DEGREES = Math.PI / 180;

export interface Returner {
  /**
   * Moves the capsule for one step according to the intent. Call before the world steps.
   * Returns the Juke started this step, if any. A Truck request starts a Truck only while
   * `carrying` and neither Trucking nor cooling down from one.
   */
  applyIntent(intent: ControlIntent, stepSeconds: number, gravity: number, carrying: boolean): JukedEvent | null;
  /** True while the most recent step was in a Truck window. */
  trucking(): boolean;
  /** How far through the Truck window the latest step was: 1/N after the first of its N steps, 1 after the last, 0 outside it. */
  truckProgress(): number;
  /** True after a Truck window until another Truck is accepted. */
  truckCoolingDown(): boolean;
  /** A winning Truck: the window ends and the Returner stumbles for `tuning.truckStumbleSeconds`. */
  stumble(stepSeconds: number): void;
  /**
   * Starts a Bump's shove: over the next `tuning.bumpPushSeconds` the Returner is moved
   * `tuning.bumpPushDistance` along `direction` (a horizontal unit vector), on top of their own
   * movement, through the character controller.
   */
  shove(direction: { x: number; z: number }, stepSeconds: number): void;
  /** Puts the Returner back at the start spot, standing still, facing downfield, no Juke or Truck pending. */
  reset(): void;
  /** Capsule centre after the most recent world step. */
  position(): Vec3;
  /** Facing (yaw) set by the most recent intent; 0 faces downfield (+z). */
  heading(): number;
  /** Velocity over the most recent step, in metres per second. */
  velocity(): Vec3;
  readonly movingBody: MovingBody;
  /** His force in a Truck, from `tuning.returnerRatings` (the same formula as a Defender's hit power). */
  readonly truckPower: number;
}

/** The player's capsule character controller: ground detection, slopes and stair stepping. */
export function createReturner(rapier: Rapier, world: RAPIER.World, tuning: Tuning): Returner {
  const body = world.createRigidBody(
    rapier.RigidBodyDesc.kinematicPositionBased().setTranslation(START.x, START.y, START.z),
  );
  const collider = world.createCollider(
    rapier.ColliderDesc.capsule(HALF_HEIGHT, RADIUS).setCollisionGroups(CHARACTER_GROUPS),
    body,
  );
  const controller = world.createCharacterController(CONTROLLER_OFFSET);
  // No snap-to-ground: it parks the capsule right at the controller offset, where every step's
  // cast grazes the flat ground and trims the move; gravity brings the capsule down instead.
  controller.enableAutostep(tuning.maxStepHeight, RADIUS / 2, false);
  controller.setMaxSlopeClimbAngle(tuning.maxSlopeDegrees * DEGREES);
  controller.setMinSlopeSlideAngle(tuning.maxSlopeDegrees * DEGREES);

  const ratingSpeed = tuning.returnerRatings.speed;
  let verticalSpeed = 0;
  let grounded = false;
  let heading = 0;
  let velocity: Vec3 = { x: 0, y: 0, z: 0 };
  // An active Juke: the sideways direction (+1 right, -1 left) and the steps it still applies.
  let jukeSide = 0;
  let jukeStepsLeft = 0;
  // Steps until another Juke is accepted; a Juke requested before then is ignored.
  let jukeCooldownStepsLeft = 0;
  // An active Bump shove: the per-step displacement and the steps it still applies.
  let shoveStep = { x: 0, z: 0 };
  let shoveStepsLeft = 0;
  // A Truck: whether the latest step was in its window, the window steps still to come, and,
  // once the window is over, the steps until another Truck is accepted.
  let trucking = false;
  let truckStepsLeft = 0;
  let truckWindowSteps = 1;
  let truckCooldownStepsLeft = 0;
  let stumbleStepsLeft = 0;

  return {
    applyIntent(intent, stepSeconds, gravity, carrying) {
      if (truckCooldownStepsLeft > 0) truckCooldownStepsLeft--;
      if (intent.truck && carrying && truckStepsLeft === 0 && truckCooldownStepsLeft === 0) {
        truckStepsLeft = truckWindowSteps = Math.max(1, Math.round(tuning.truckSeconds / stepSeconds));
      }
      trucking = truckStepsLeft > 0;
      if (trucking && --truckStepsLeft === 0) truckCooldownStepsLeft = Math.round(tuning.truckCooldownSeconds / stepSeconds);
      const stumbling = stumbleStepsLeft > 0;
      if (stumbling) stumbleStepsLeft--;
      const pace = ratingSpeed * (trucking ? tuning.truckSpeedFactor : stumbling ? tuning.truckStumbleSpeedFactor : 1);
      const move = Math.max(-1, Math.min(1, intent.move));
      const forwardSpeed = (intent.sprint ? tuning.sprintSpeed : tuning.runSpeed) * pace;
      let speed = move >= 0 ? move * forwardSpeed : move * tuning.backpedalSpeed * pace;
      // Shoulder down, he can't strafe or Juke.
      const strafe = trucking ? 0 : Math.max(-1, Math.min(1, intent.strafe ?? 0));
      let strafeSpeed = strafe * tuning.strafeSpeed * pace;
      // A diagonal is no faster than the faster of its two parts.
      const cap = Math.max(Math.abs(speed), Math.abs(strafeSpeed));
      const combined = Math.hypot(speed, strafeSpeed);
      const scale = combined > cap ? cap / combined : 1;
      speed *= scale;
      strafeSpeed *= scale;
      // Gravity only while airborne. Pushing a grounded capsule down into flat ground makes Rapier's
      // slope handling drop the whole step's movement now and then (a one-step stall).
      verticalSpeed = grounded ? 0 : verticalSpeed + gravity * stepSeconds;
      let juked: JukedEvent | null = null;
      const jukeSteps = Math.max(1, Math.round(tuning.jukeSeconds / stepSeconds));
      if (jukeCooldownStepsLeft > 0) jukeCooldownStepsLeft--;
      if (intent.juke !== 'none' && jukeCooldownStepsLeft === 0 && !trucking) {
        jukeSide = intent.juke === 'right' ? 1 : -1;
        jukeStepsLeft = jukeSteps;
        jukeCooldownStepsLeft = Math.round(tuning.jukeCooldownSeconds / stepSeconds);
        juked = { type: 'juked', direction: intent.juke };
      }
      let cut = 0;
      if (jukeStepsLeft > 0) {
        cut = (jukeSide * tuning.jukeDistance) / jukeSteps;
        jukeStepsLeft--;
      }
      const shoved = shoveStepsLeft > 0 ? shoveStep : { x: 0, z: 0 };
      if (shoveStepsLeft > 0) shoveStepsLeft--;
      // The Returner's right is the heading turned a quarter turn clockwise seen from above.
      const right = { x: -Math.cos(intent.heading), z: Math.sin(intent.heading) };
      controller.computeColliderMovement(
        collider,
        {
          x: (Math.sin(intent.heading) * speed + right.x * strafeSpeed) * stepSeconds + right.x * cut + shoved.x,
          y: verticalSpeed * stepSeconds,
          z: (Math.cos(intent.heading) * speed + right.z * strafeSpeed) * stepSeconds + right.z * cut + shoved.z,
        },
        undefined,
        CHARACTER_GROUPS,
      );
      const moved = controller.computedMovement();
      grounded = controller.computedGrounded();
      const at = body.translation();
      // Moved now rather than at the world step, so the next character's controller sees the
      // Returner here.
      body.setTranslation({ x: at.x + moved.x, y: at.y + moved.y, z: at.z + moved.z }, true);
      body.setRotation(yawRotation(intent.heading), true);
      world.propagateModifiedBodyPositionsToColliders();
      heading = intent.heading;
      velocity = { x: moved.x / stepSeconds, y: moved.y / stepSeconds, z: moved.z / stepSeconds };
      return juked;
    },
    trucking: () => trucking,
    truckProgress: () => (trucking ? 1 - truckStepsLeft / truckWindowSteps : 0),
    truckCoolingDown: () => truckCooldownStepsLeft > 0,
    stumble(stepSeconds) {
      trucking = false;
      truckStepsLeft = 0;
      truckCooldownStepsLeft = Math.round(tuning.truckCooldownSeconds / stepSeconds);
      stumbleStepsLeft = Math.round(tuning.truckStumbleSeconds / stepSeconds);
    },
    shove(direction, stepSeconds) {
      shoveStepsLeft = Math.max(1, Math.round(tuning.bumpPushSeconds / stepSeconds));
      const each = tuning.bumpPushDistance / shoveStepsLeft;
      shoveStep = { x: direction.x * each, z: direction.z * each };
    },
    reset() {
      body.setTranslation(START, true);
      body.setRotation(yawRotation(0), true);
      verticalSpeed = 0;
      grounded = false;
      heading = 0;
      velocity = { x: 0, y: 0, z: 0 };
      jukeStepsLeft = 0;
      jukeCooldownStepsLeft = 0;
      shoveStepsLeft = 0;
      trucking = false;
      truckStepsLeft = 0;
      truckCooldownStepsLeft = 0;
      stumbleStepsLeft = 0;
    },
    position: () => ({ ...body.translation() }),
    heading: () => heading,
    velocity: () => velocity,
    movingBody: { id: 'returner', body },
    truckPower: hitPower(tuning.returnerRatings, tuning),
  };
}

function yawRotation(yaw: number) {
  return { x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) };
}
