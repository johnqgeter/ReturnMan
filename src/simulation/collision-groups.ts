/**
 * Rapier collision groups: membership in the upper 16 bits, filter in the lower 16. Two colliders
 * interact only when each one's membership is in the other's filter. The ground and terrain keep
 * Rapier's default (member of and interacting with every group).
 */
const GROUND = 0x0001;
const BALL = 0x0002;
const CHARACTER = 0x0004;

function groups(membership: number, filter: number): number {
  return (membership << 16) | filter;
}

/**
 * The ball touches only the ground and terrain. Characters never collide with it: catching is
 * decided by the catch zone, not by contact with the capsule.
 */
export const BALL_GROUPS = groups(BALL, GROUND);

/** Characters collide with the ground, terrain and each other, never with the ball. */
export const CHARACTER_GROUPS = groups(CHARACTER, 0xffff & ~BALL);

/**
 * Groups for a character controller's movement queries: characters walk on the ground and
 * terrain but pass through each other. Defender–Returner contact is decided by the simulation's
 * contact rule (Bump or Tackle) from the capsules' positions and velocities, not by the
 * controllers blocking each other, so a contact's closing speed is never clipped by a block.
 */
export const CHARACTER_MOVEMENT_GROUPS = groups(CHARACTER, 0xffff & ~BALL & ~CHARACTER);
