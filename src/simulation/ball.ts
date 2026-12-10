import type RAPIER from '@dimforge/rapier3d-compat';
import type { BallSnapshot, BallState, BodySnapshot, Vec3 } from './types';

type Rapier = typeof RAPIER;

/** Placeholder football: a sphere roughly the size of a real ball's short axis. */
export const BALL_RADIUS = 0.11;
/** Height of the ball's centre when it is touching the flat field. */
const GROUND_CONTACT_Y = BALL_RADIUS + 0.03;

/**
 * Collision groups: membership in the upper 16 bits, filter in the lower 16. The ball belongs to
 * group 2 and only interacts with group 1 (the ground and terrain, Rapier's default membership
 * includes group 1). It passes through characters until catching arrives (ticket 05).
 */
const BALL_COLLISION_GROUPS = (0x0002 << 16) | 0x0001;

export interface Ball {
  /** Puts the ball in flight with the given launch velocity. */
  launch(velocity: Vec3): void;
  /** Updates the ball's state after the world has stepped. */
  afterStep(): void;
  snapshot(): BallSnapshot;
  bodySnapshot(): BodySnapshot;
}

export function createBall(rapier: Rapier, world: RAPIER.World, tee: Vec3): Ball {
  const body = world.createRigidBody(
    rapier.RigidBodyDesc.dynamic()
      .setTranslation(tee.x, tee.y, tee.z)
      .setLinearDamping(0)
      .setAngularDamping(0.5)
      .setCcdEnabled(true),
  );
  world.createCollider(
    rapier.ColliderDesc.ball(BALL_RADIUS)
      .setRestitution(0.4)
      .setFriction(0.8)
      .setCollisionGroups(BALL_COLLISION_GROUPS),
    body,
  );
  let state: BallState = 'on-tee';

  return {
    launch(velocity) {
      body.setLinvel(velocity, true);
      state = 'in-flight';
    },
    afterStep() {
      if (state === 'in-flight' && body.translation().y <= GROUND_CONTACT_Y) {
        state = 'landed';
      }
    },
    snapshot() {
      return { state, position: { ...body.translation() }, velocity: { ...body.linvel() } };
    },
    bodySnapshot() {
      return { id: 'ball', position: { ...body.translation() }, rotation: { ...body.rotation() } };
    },
  };
}
