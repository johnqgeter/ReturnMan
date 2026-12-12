import type RAPIER from '@dimforge/rapier3d-compat';
import { CHARACTER_GROUPS } from './collision-groups';
import type { MovingBody } from './moving-body';
import { CHARACTER_HALF_HEIGHT, CHARACTER_RADIUS } from './returner';
import type { Tuning } from './tuning';
import type { Vec3 } from './types';

type Rapier = typeof RAPIER;

const CONTROLLER_OFFSET = 0.02;

/** A computer-controlled character's capsule and controller: what Defenders and Blockers share. */
export interface Character {
  /**
   * Moves the capsule one step at `horizontal` (m/s on the field plane) through the controller,
   * facing the direction of travel (or keeping the last facing when standing). Call before the
   * world steps.
   */
  move(horizontal: { x: number; z: number }, stepSeconds: number, gravity: number): void;
  /** Puts the character back at the start spot, standing still, with the starting facing. */
  reset(): void;
  /** Capsule centre after the most recent move. */
  position(): Vec3;
  /** Facing (yaw); 0 faces downfield (+z). */
  heading(): number;
  /** Velocity over the most recent move, in metres per second. */
  velocity(): Vec3;
  readonly movingBody: MovingBody;
}

/** A capsule moved by its own character controller (like the Returner, ADR 0003), at `start` facing `facing`. */
export function createCharacter(
  rapier: Rapier,
  world: RAPIER.World,
  tuning: Tuning,
  id: string,
  start: { readonly x: number; readonly z: number },
  facing: number,
): Character {
  // Standing the controller offset clear of the ground, like the Returner's start spot.
  const home = { x: start.x, y: CHARACTER_HALF_HEIGHT + CHARACTER_RADIUS + CONTROLLER_OFFSET, z: start.z };
  const body = world.createRigidBody(
    rapier.RigidBodyDesc.kinematicPositionBased()
      .setTranslation(home.x, home.y, home.z)
      .setRotation(yawRotation(facing)),
  );
  const collider = world.createCollider(
    rapier.ColliderDesc.capsule(CHARACTER_HALF_HEIGHT, CHARACTER_RADIUS).setCollisionGroups(CHARACTER_GROUPS),
    body,
  );
  const controller = world.createCharacterController(CONTROLLER_OFFSET);
  // No snap-to-ground: it parks the capsule right at the controller offset, where every step's
  // cast grazes the flat ground and trims the move; gravity brings the capsule down instead.
  controller.enableAutostep(tuning.maxStepHeight, CHARACTER_RADIUS / 2, false);

  let verticalSpeed = 0;
  let grounded = false;
  let heading = facing;
  let velocity: Vec3 = { x: 0, y: 0, z: 0 };

  return {
    move(horizontal, stepSeconds, gravity) {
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
    },
    reset() {
      body.setTranslation(home, true);
      body.setRotation(yawRotation(facing), true);
      verticalSpeed = 0;
      grounded = false;
      heading = facing;
      velocity = { x: 0, y: 0, z: 0 };
    },
    position: () => ({ ...body.translation() }),
    heading: () => heading,
    velocity: () => velocity,
    movingBody: { id, body },
  };
}

function yawRotation(yaw: number) {
  return { x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) };
}
