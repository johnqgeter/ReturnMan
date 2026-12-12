import type RAPIER from '@dimforge/rapier3d-compat';
import { createCharacter } from './character';
import type { Ratings } from './defender';
import { YARD } from './field';
import type { MovingBody } from './moving-body';
import type { Tuning } from './tuning';
import type { Vec3 } from './types';

type Rapier = typeof RAPIER;

export interface BlockerSetup {
  readonly id: string;
  /** His spot in the formation. */
  readonly start: { readonly x: number; readonly z: number };
  readonly ratings: Ratings;
}

export interface Blocker {
  /** Runs one step toward `spot` at his top speed, stopping on it rather than overshooting. Call before the world steps. */
  runTo(spot: { readonly x: number; readonly z: number }, stepSeconds: number, gravity: number): void;
  /** Stands still for one step. */
  stand(stepSeconds: number, gravity: number): void;
  /** Where he sets up once dropped back: `tuning.blockerDropBackYards` behind his formation spot. */
  readonly setSpot: { readonly x: number; readonly z: number };
  /** Puts the Blocker back on his formation spot, standing still, facing upfield toward the kick. */
  reset(): void;
  position(): Vec3;
  velocity(): Vec3;
  readonly movingBody: MovingBody;
  readonly ratings: Ratings;
}

/** A Blocker: a computer-steered member of the Return Team who starts in formation facing the kick (+z). */
export function createBlocker(rapier: Rapier, world: RAPIER.World, tuning: Tuning, setup: BlockerSetup): Blocker {
  const character = createCharacter(rapier, world, tuning, setup.id, setup.start, 0);
  const topSpeed = tuning.blockerSpeed * setup.ratings.speed;

  return {
    runTo(spot, stepSeconds, gravity) {
      const at = character.position();
      const offset = { x: spot.x - at.x, z: spot.z - at.z };
      const length = Math.hypot(offset.x, offset.z);
      const speed = length < 1e-6 ? 0 : Math.min(topSpeed, length / stepSeconds) / length;
      character.move({ x: offset.x * speed, z: offset.z * speed }, stepSeconds, gravity);
    },
    stand(stepSeconds, gravity) {
      character.move({ x: 0, z: 0 }, stepSeconds, gravity);
    },
    setSpot: { x: setup.start.x, z: setup.start.z - tuning.blockerDropBackYards * YARD },
    reset: character.reset,
    position: character.position,
    velocity: character.velocity,
    movingBody: character.movingBody,
    ratings: setup.ratings,
  };
}
