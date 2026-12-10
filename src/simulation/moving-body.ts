import type RAPIER from '@dimforge/rapier3d-compat';
import type { BodyId, BodySnapshot } from './types';

/**
 * A moving body as the world snapshot and the snapshot recorder see it: a stable ID paired with
 * a Rapier rigid body. Everything that moves (Returner, ball, later Defenders and each ragdoll
 * part) registers one of these with the simulation so it is snapshotted and recorded.
 */
export interface MovingBody {
  readonly id: BodyId;
  readonly body: RAPIER.RigidBody;
}

export function snapshotBody({ id, body }: MovingBody): BodySnapshot {
  return { id, position: { ...body.translation() }, rotation: { ...body.rotation() } };
}
