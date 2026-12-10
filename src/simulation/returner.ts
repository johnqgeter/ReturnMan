import type RAPIER from '@dimforge/rapier3d-compat';
import { yardLineZ } from './field';
import type { Tuning } from './tuning';
import type { BodySnapshot, ControlIntent, JukedEvent } from './types';

type Rapier = typeof RAPIER;

const RADIUS = 0.35;
const HALF_HEIGHT = 0.55;
const START_YARD_LINE = 5;
const CONTROLLER_OFFSET = 0.02;
const DEGREES = Math.PI / 180;

export interface Returner {
  /**
   * Moves the capsule for one step according to the intent. Call before the world steps.
   * Returns the Juke started this step, if any.
   */
  applyIntent(intent: ControlIntent, stepSeconds: number, gravity: number): JukedEvent | null;
  snapshot(): BodySnapshot;
}

/** The player's capsule character controller: ground detection, slopes and stair stepping. */
export function createReturner(rapier: Rapier, world: RAPIER.World, tuning: Tuning): Returner {
  const body = world.createRigidBody(
    rapier.RigidBodyDesc.kinematicPositionBased().setTranslation(
      0,
      HALF_HEIGHT + RADIUS,
      yardLineZ(START_YARD_LINE),
    ),
  );
  const collider = world.createCollider(rapier.ColliderDesc.capsule(HALF_HEIGHT, RADIUS), body);
  const controller = world.createCharacterController(CONTROLLER_OFFSET);
  controller.enableSnapToGround(tuning.maxStepHeight);
  controller.enableAutostep(tuning.maxStepHeight, RADIUS / 2, false);
  controller.setMaxSlopeClimbAngle(tuning.maxSlopeDegrees * DEGREES);
  controller.setMinSlopeSlideAngle(tuning.maxSlopeDegrees * DEGREES);

  let verticalSpeed = 0;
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
      controller.computeColliderMovement(collider, {
        x: Math.sin(intent.heading) * speed * stepSeconds + right.x * cut,
        y: verticalSpeed * stepSeconds,
        z: Math.cos(intent.heading) * speed * stepSeconds + right.z * cut,
      });
      const moved = controller.computedMovement();
      if (controller.computedGrounded()) verticalSpeed = 0;
      const at = body.translation();
      body.setNextKinematicTranslation({ x: at.x + moved.x, y: at.y + moved.y, z: at.z + moved.z });
      body.setNextKinematicRotation(yawRotation(intent.heading));
      return juked;
    },
    snapshot() {
      return {
        id: 'returner',
        position: { ...body.translation() },
        rotation: { ...body.rotation() },
      };
    },
  };
}

function yawRotation(yaw: number) {
  return { x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) };
}
