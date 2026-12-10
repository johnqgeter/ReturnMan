import type RAPIER from '@dimforge/rapier3d-compat';
import { CHARACTER_GROUPS } from './collision-groups';
import { yardLineZ } from './field';
import type { Tuning } from './tuning';
import type { MovingBody } from './moving-body';
import type { ControlIntent, JukedEvent, Vec3 } from './types';

type Rapier = typeof RAPIER;

const RADIUS = 0.35;
const HALF_HEIGHT = 0.55;
/** Capsule centre at the start of every Return: standing on the Returner's own 5-yard line. */
const START = { x: 0, y: HALF_HEIGHT + RADIUS, z: yardLineZ(5) };
const CONTROLLER_OFFSET = 0.02;
const DEGREES = Math.PI / 180;

export interface Returner {
  /**
   * Moves the capsule for one step according to the intent. Call before the world steps.
   * Returns the Juke started this step, if any.
   */
  applyIntent(intent: ControlIntent, stepSeconds: number, gravity: number): JukedEvent | null;
  /** Puts the Returner back at the start spot, standing still, facing downfield, no Juke pending. */
  reset(): void;
  /** Capsule centre after the most recent world step. */
  position(): Vec3;
  /** Facing (yaw) set by the most recent intent; 0 faces downfield (+z). */
  heading(): number;
  /** Velocity over the most recent step, in metres per second. */
  velocity(): Vec3;
  readonly movingBody: MovingBody;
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
  controller.enableSnapToGround(tuning.maxStepHeight);
  controller.enableAutostep(tuning.maxStepHeight, RADIUS / 2, false);
  controller.setMaxSlopeClimbAngle(tuning.maxSlopeDegrees * DEGREES);
  controller.setMinSlopeSlideAngle(tuning.maxSlopeDegrees * DEGREES);

  let verticalSpeed = 0;
  let heading = 0;
  let velocity: Vec3 = { x: 0, y: 0, z: 0 };
  // An active Juke: the sideways direction (+1 right, -1 left) and the steps it still applies.
  let jukeSide = 0;
  let jukeStepsLeft = 0;
  // Steps until another Juke is accepted; a Juke requested before then is ignored.
  let jukeCooldownStepsLeft = 0;

  return {
    applyIntent(intent, stepSeconds, gravity) {
      const move = Math.max(-1, Math.min(1, intent.move));
      const forwardSpeed = intent.sprint ? tuning.sprintSpeed : tuning.runSpeed;
      const speed = move >= 0 ? move * forwardSpeed : move * tuning.backpedalSpeed;
      verticalSpeed += gravity * stepSeconds;
      let juked: JukedEvent | null = null;
      const jukeSteps = Math.max(1, Math.round(tuning.jukeSeconds / stepSeconds));
      if (jukeCooldownStepsLeft > 0) jukeCooldownStepsLeft--;
      if (intent.juke !== 'none' && jukeCooldownStepsLeft === 0) {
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
      // The Returner's right is the heading turned a quarter turn clockwise seen from above.
      const right = { x: -Math.cos(intent.heading), z: Math.sin(intent.heading) };
      controller.computeColliderMovement(
        collider,
        {
          x: Math.sin(intent.heading) * speed * stepSeconds + right.x * cut,
          y: verticalSpeed * stepSeconds,
          z: Math.cos(intent.heading) * speed * stepSeconds + right.z * cut,
        },
        undefined,
        CHARACTER_GROUPS,
      );
      const moved = controller.computedMovement();
      if (controller.computedGrounded()) verticalSpeed = 0;
      const at = body.translation();
      body.setNextKinematicTranslation({ x: at.x + moved.x, y: at.y + moved.y, z: at.z + moved.z });
      heading = intent.heading;
      velocity = { x: moved.x / stepSeconds, y: moved.y / stepSeconds, z: moved.z / stepSeconds };
      body.setNextKinematicRotation(yawRotation(intent.heading));
      return juked;
    },
    reset() {
      body.setTranslation(START, true);
      body.setNextKinematicTranslation(START);
      body.setRotation(yawRotation(0), true);
      body.setNextKinematicRotation(yawRotation(0));
      verticalSpeed = 0;
      heading = 0;
      velocity = { x: 0, y: 0, z: 0 };
      jukeStepsLeft = 0;
      jukeCooldownStepsLeft = 0;
    },
    position: () => ({ ...body.translation() }),
    heading: () => heading,
    velocity: () => velocity,
    movingBody: { id: 'returner', body },
  };
}

function yawRotation(yaw: number) {
  return { x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) };
}
