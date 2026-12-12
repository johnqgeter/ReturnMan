import type RAPIER from '@dimforge/rapier3d-compat';
import { BALL_GROUPS } from './collision-groups';
import type { MovingBody } from './moving-body';
import type { BallSnapshot, BallState, Quat, Vec3 } from './types';

type Rapier = typeof RAPIER;

/** Placeholder football: a sphere roughly the size of a real ball's short axis. */
export const BALL_RADIUS = 0.11;
const FLIGHT_ANGULAR_DAMPING = 0.5;

export interface Ball {
  /** Puts the ball in flight with the given launch velocity. */
  launch(velocity: Vec3): void;
  /**
   * Updates the ball's state after the world has stepped, draining the world's collision events.
   * Returns true on the step the ball in flight first touches the ground.
   */
  afterStep(events: RAPIER.EventQueue): boolean;
  /** The Returner has caught the ball: it stops flying and moves only with carry(). */
  hold(): void;
  /** Places a held ball in the Returner's hands, after the world has stepped. */
  carry(position: Vec3, rotation: Quat): void;
  /** Puts the ball back on the tee, at rest, for the next Return. */
  reset(): void;
  snapshot(): BallSnapshot;
  readonly movingBody: MovingBody;
}

/**
 * `rollDamping` slows the ball once it has landed: a rolling sphere has no rolling resistance, so
 * a Loose Ball would otherwise roll on for tens of metres.
 */
export function createBall(rapier: Rapier, world: RAPIER.World, tee: Vec3, rollDamping: number): Ball {
  const body = world.createRigidBody(
    rapier.RigidBodyDesc.dynamic()
      .setTranslation(tee.x, tee.y, tee.z)
      .setLinearDamping(0)
      .setAngularDamping(FLIGHT_ANGULAR_DAMPING)
      .setCcdEnabled(true),
  );
  // The ball interacts only with the ground and terrain, so any contact it starts is ground
  // contact.
  const collider = world.createCollider(
    rapier.ColliderDesc.ball(BALL_RADIUS)
      .setRestitution(0.4)
      .setFriction(0.8)
      .setCollisionGroups(BALL_GROUPS)
      .setActiveEvents(rapier.ActiveEvents.COLLISION_EVENTS),
    body,
  );
  let state: BallState = 'on-tee';

  return {
    launch(velocity) {
      body.setLinvel(velocity, true);
      state = 'in-flight';
    },
    afterStep(events) {
      let touched = false;
      events.drainCollisionEvents((a, b, started) => {
        if (started && (a === collider.handle || b === collider.handle)) touched = true;
      });
      if (touched && state === 'in-flight') {
        state = 'landed';
        body.setLinearDamping(rollDamping);
        body.setAngularDamping(rollDamping);
        return true;
      }
      return false;
    },
    hold() {
      state = 'held';
      body.setBodyType(rapier.RigidBodyType.KinematicPositionBased, true);
      body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    },
    carry(position, rotation) {
      body.setTranslation(position, true);
      body.setRotation(rotation, true);
    },
    reset() {
      state = 'on-tee';
      body.setLinearDamping(0);
      body.setAngularDamping(FLIGHT_ANGULAR_DAMPING);
      body.setBodyType(rapier.RigidBodyType.Dynamic, true);
      body.setTranslation(tee, true);
      body.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
      body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    },
    snapshot() {
      return { state, position: { ...body.translation() }, velocity: { ...body.linvel() } };
    },
    movingBody: { id: 'ball', body },
  };
}
