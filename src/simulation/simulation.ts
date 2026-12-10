import RAPIER from '@dimforge/rapier3d-compat';
import { BALL_RADIUS, createBall } from './ball';
import { FIELD, yardLineZ } from './field';
import { drawKick, launchVelocity, predictLanding } from './kick';
import { snapshotBody, type MovingBody } from './moving-body';
import { createRandom } from './random';
import { createSnapshotRecorder } from './recorder';
import { createReturner } from './returner';
import { DEFAULT_TUNING, type Tuning } from './tuning';
import type {
  BestReturnStore,
  ControlIntent,
  RecordedFrame,
  ReturnPhase,
  SimulationEvent,
  TerrainBlock,
  Vec3,
  WorldSnapshot,
} from './types';

/** Length of one fixed physics step (60 Hz). */
export const STEP_SECONDS = 1 / 60;

const GRAVITY = -9.81;
/** The kicking team's 35-yard line, measured from the Returner's own goal line. */
const KICK_LINE_Z = yardLineZ(100 - 35);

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
  /**
   * The snapshot recorder's buffer: one frame per step for roughly the last
   * `tuning.recorderSeconds`, oldest first. Reading it never affects the simulation. Frames are
   * reused as the buffer wraps, so copy anything you need to keep across later steps.
   */
  recording(): readonly RecordedFrame[];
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
  const tee = { x: 0, y: BALL_RADIUS, z: KICK_LINE_Z };
  const ball = createBall(RAPIER, world, tee);
  const random = createRandom(options.seed);
  // Every moving body, by stable ID. Later bodies (Defenders, ragdoll parts) join this list.
  const movingBodies: MovingBody[] = [returner.movingBody, ball.movingBody];
  const recorder = createSnapshotRecorder(
    Math.max(1, Math.round(tuning.recorderSeconds / STEP_SECONDS)),
  );

  // The kick launches automatically a fixed delay after the Return starts, so the player has a
  // moment to get set. Step counts (not accumulated seconds) keep the timing exact.
  const kickStep = Math.round(tuning.kickDelaySeconds / STEP_SECONDS);

  let stepCount = 0;
  let phase: ReturnPhase = 'waiting-for-kick';
  let landingMarker: Vec3 | null = null;

  return {
    step(intent) {
      const events: SimulationEvent[] = [];
      if (phase === 'waiting-for-kick' && stepCount + 1 >= kickStep) {
        phase = 'ball-in-flight';
        const kick = drawKick(random, tuning, tee);
        const velocity = launchVelocity(tee, kick.target, kick.hangSeconds, GRAVITY);
        ball.launch(velocity);
        landingMarker = predictLanding(tee, velocity, GRAVITY, STEP_SECONDS);
        events.push({ type: 'kick-launched' });
      }
      const juked = returner.applyIntent(intent, STEP_SECONDS, GRAVITY);
      if (juked) events.push(juked);
      world.step();
      ball.afterStep();
      stepCount++;
      recorder.capture(stepCount, stepCount * STEP_SECONDS, movingBodies);
      return events;
    },
    snapshot() {
      return {
        step: stepCount,
        phase,
        bodies: movingBodies.map(snapshotBody),
        ball: ball.snapshot(),
        landingMarker,
      };
    },
    recording() {
      return recorder.frames();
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

