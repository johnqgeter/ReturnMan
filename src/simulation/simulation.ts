import RAPIER from '@dimforge/rapier3d-compat';
import { FIELD } from './field';
import { createReturner } from './returner';
import { DEFAULT_TUNING, type Tuning } from './tuning';
import type {
  BestReturnStore,
  ControlIntent,
  SimulationEvent,
  TerrainBlock,
  WorldSnapshot,
} from './types';

/** Length of one fixed physics step (60 Hz). */
export const STEP_SECONDS = 1 / 60;

const GRAVITY = -9.81;

export interface SimulationOptions {
  /** Seeds the kick sequence. */
  readonly seed: number;
  /** Persists the best Return. */
  readonly storage: BestReturnStore;
  /** Overrides for the default tuning configuration. */
  readonly tuning?: Partial<Tuning>;
  /** Optional static geometry on top of the flat field. */
  readonly terrain?: readonly TerrainBlock[];
}

/**
 * The headless simulation core: all game rules and physics, with no Three.js, DOM or input
 * dependency. It is the project's single test seam.
 */
export interface Simulation {
  /** Advances exactly one fixed 60 Hz step and returns the domain events it produced, in order. */
  step(intent: ControlIntent): readonly SimulationEvent[];
  /** Read-only view of the world after the most recent step. */
  snapshot(): WorldSnapshot;
}

let rapierReady: Promise<void> | undefined;

export async function createSimulation(options: SimulationOptions): Promise<Simulation> {
  rapierReady ??= RAPIER.init();
  await rapierReady;

  const tuning: Tuning = { ...DEFAULT_TUNING, ...options.tuning };
  const world = new RAPIER.World({ x: 0, y: GRAVITY, z: 0 });
  world.timestep = STEP_SECONDS;

  createGround(world, options.terrain ?? []);
  const returner = createReturner(RAPIER, world, tuning);

  let stepCount = 0;

  return {
    step(intent) {
      returner.applyIntent(intent, STEP_SECONDS, GRAVITY);
      world.step();
      stepCount++;
      return [];
    },
    snapshot() {
      return { step: stepCount, phase: 'waiting-for-kick', bodies: [returner.snapshot()] };
    },
  };
}

function createGround(world: RAPIER.World, terrain: readonly TerrainBlock[]) {
  const margin = 20;
  world.createCollider(
    RAPIER.ColliderDesc.cuboid(
      FIELD.width / 2 + margin,
      0.5,
      FIELD.length / 2 + FIELD.endZoneDepth + margin,
    ).setTranslation(0, -0.5, FIELD.length / 2),
  );
  for (const block of terrain) {
    const pitch = block.pitch ?? 0;
    world.createCollider(
      RAPIER.ColliderDesc.cuboid(block.halfExtents.x, block.halfExtents.y, block.halfExtents.z)
        .setTranslation(block.center.x, block.center.y, block.center.z)
        .setRotation({ x: Math.sin(pitch / 2), y: 0, z: 0, w: Math.cos(pitch / 2) }),
    );
  }
}
