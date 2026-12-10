import type RAPIER from '@dimforge/rapier3d-compat';
import { yardLineZ } from './field';
import type { Tuning } from './tuning';
import type { BodySnapshot, ControlIntent } from './types';

type Rapier = typeof RAPIER;

const RADIUS = 0.35;
const HALF_HEIGHT = 0.55;
const START_YARD_LINE = 5;
const CONTROLLER_OFFSET = 0.02;
const DEGREES = Math.PI / 180;

export interface Returner {
  /** Moves the capsule for one step according to the intent. Call before the world steps. */
  applyIntent(intent: ControlIntent, stepSeconds: number, gravity: number): void;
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

  return {
    applyIntent(intent, stepSeconds, gravity) {
      const move = Math.max(-1, Math.min(1, intent.move));
      const forwardSpeed = intent.sprint ? tuning.sprintSpeed : tuning.runSpeed;
      const speed = move >= 0 ? move * forwardSpeed : move * tuning.backpedalSpeed;
      verticalSpeed += gravity * stepSeconds;
      controller.computeColliderMovement(collider, {
        x: Math.sin(intent.heading) * speed * stepSeconds,
        y: verticalSpeed * stepSeconds,
        z: Math.cos(intent.heading) * speed * stepSeconds,
      });
      const moved = controller.computedMovement();
      if (controller.computedGrounded()) verticalSpeed = 0;
      const at = body.translation();
      body.setNextKinematicTranslation({ x: at.x + moved.x, y: at.y + moved.y, z: at.z + moved.z });
      body.setNextKinematicRotation(yawRotation(intent.heading));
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
