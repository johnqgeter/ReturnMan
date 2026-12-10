import { between, type Random } from './random';
import type { Tuning } from './tuning';
import { FIELD, YARD } from './field';
import type { Vec3 } from './types';

/** Launch velocity that carries the ball from `from` to `to` (same height) in `hangSeconds`. */
export function launchVelocity(from: Vec3, to: Vec3, hangSeconds: number, gravity: number): Vec3 {
  return {
    x: (to.x - from.x) / hangSeconds,
    y: (to.y - from.y) / hangSeconds - (gravity * hangSeconds) / 2,
    z: (to.z - from.z) / hangSeconds,
  };
}

/**
 * Predicts where a ball launched from `from` with `velocity` first comes back down to its launch
 * height on the flat field. It replays the physics engine's semi-implicit Euler integration step
 * by step, so the prediction matches the simulated flight rather than the ideal parabola.
 * Terrain is ignored. Returns the spot on the ground (y = 0).
 */
export function predictLanding(from: Vec3, velocity: Vec3, gravity: number, stepSeconds: number): Vec3 {
  let { x, y, z } = from;
  let vy = velocity.y;
  do {
    vy += gravity * stepSeconds;
    x += velocity.x * stepSeconds;
    y += vy * stepSeconds;
    z += velocity.z * stepSeconds;
  } while (y > from.y);
  return { x, y: 0, z };
}

export interface Kick {
  /** Where the kick is aimed to land, at tee height. */
  readonly target: Vec3;
  readonly hangSeconds: number;
}

/** How far inside the sidelines and the end line every kick lands, whatever the tuning says. */
const IN_BOUNDS_MARGIN = 2 * YARD;
/** Shortest kick allowed, whatever the tuning says, so there are never onside kicks. */
const MIN_KICK_DISTANCE = 30 * YARD;

/**
 * Draws the next kick from the seeded sequence. Kicks travel toward -z, the Returner's goal.
 * The landing target is clamped so it is always in bounds (inside the sidelines and short of the
 * Returner's end line) and always far beyond the kick line.
 */
export function drawKick(random: Random, tuning: Tuning, tee: Vec3): Kick {
  const distance = between(random, tuning.kickDistanceYards) * YARD;
  const hangSeconds = between(random, tuning.kickHangTimeSeconds);
  const spread = tuning.kickLateralSpreadYards * YARD;
  const lateral = between(random, { min: -spread, max: spread });

  const maxX = FIELD.width / 2 - IN_BOUNDS_MARGIN;
  const minZ = FIELD.ownGoalLineZ - FIELD.endZoneDepth + IN_BOUNDS_MARGIN;
  const maxZ = tee.z - MIN_KICK_DISTANCE;
  return {
    target: {
      x: clamp(tee.x + lateral, -maxX, maxX),
      y: tee.y,
      z: clamp(tee.z - distance, minZ, maxZ),
    },
    hangSeconds,
  };
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}
