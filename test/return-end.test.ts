import { describe, expect, it } from 'vitest';
import {
  createSimulation,
  FIELD,
  YARD,
  type ControlIntent,
  type Tuning,
  type Vec3,
  type WorldSnapshot,
} from '../src/simulation';
import { approachTheBall, headingToward, ignoreTheBall, returnEnded, returnerOf, runUntil } from './support/catching';
import { createInMemoryBestReturnStore } from './support/in-memory-best-return-store';

const SIDELINE_X = FIELD.width / 2;

// These scenarios are about the Returner's own end spots, so no Defender gets in the way.
async function caughtCleanly(seed: number, tuning: Partial<Tuning> = {}) {
  const sim = await createSimulation({ seed, storage: createInMemoryBestReturnStore(), tuning, defender: false });
  runUntil(sim, approachTheBall(), (s) => s.phase === 'carrying');
  return { sim, catchSpot: sim.snapshot().catchSpot! };
}

/** Runs (sprinting) straight at a point on the field, re-aiming every step. */
function runToward(target: { x: number; z: number }) {
  return (snapshot: WorldSnapshot): ControlIntent => ({
    heading: headingToward(returnerOf(snapshot).position, target),
    move: 1,
    sprint: true,
    juke: 'none',
  });
}

/**
 * The spot on the right sideline (+x) `yards` downfield of the catch spot, and a point 2 m beyond
 * it on the straight line from the catch spot: running at that point crosses the sideline there.
 */
function throughTheSidelineAt(catchSpot: Vec3, yards: number) {
  const crossing = { x: SIDELINE_X, z: catchSpot.z + yards * YARD };
  const slope = (crossing.z - catchSpot.z) / (crossing.x - catchSpot.x);
  return { crossing, target: { x: crossing.x + 2, z: crossing.z + 2 * slope } };
}

describe('Out of bounds', () => {
  it('crossing a sideline while carrying ends the Return at the crossing spot', async () => {
    for (const seed of [1, 2, 3]) {
      const { sim, catchSpot } = await caughtCleanly(seed);
      const { crossing, target } = throughTheSidelineAt(catchSpot, 12);

      const events = runUntil(sim, runToward(target), returnEnded);

      const ended = events.at(-1)!;
      expect(ended).toMatchObject({ type: 'return-ended', reason: 'out-of-bounds', returnYards: 12 });
      const endSpot = sim.snapshot().result!.endSpot!;
      expect(endSpot.x).toBeCloseTo(SIDELINE_X, 5);
      expect(endSpot.z).toBeCloseTo(crossing.z, 0);
      expect(endSpot.y).toBe(0);
      // Still on the field until this step: no earlier end, and nothing else after the catch.
      expect(events.map((e) => e.type)).toEqual(['return-ended']);
    }
  });
});

describe('Touchdown', () => {
  it('reaching the opponent goal line ends the Return as a touchdown, measured to the goal line', async () => {
    for (const seed of [1, 2, 3]) {
      const { sim, catchSpot } = await caughtCleanly(seed);
      const catchYardLine = catchSpot.z / YARD;

      const events = runUntil(sim, runToward({ x: catchSpot.x, z: FIELD.opponentGoalLineZ + 20 }), returnEnded);

      expect(events.map((e) => e.type)).toEqual(['return-ended']);
      const result = sim.snapshot().result!;
      expect(result.reason).toBe('touchdown');
      expect(result.endSpot).toEqual({ x: expect.closeTo(catchSpot.x, 1), y: 0, z: FIELD.opponentGoalLineZ });
      // Return Yards: from the catch spot's yard line all the way to the 100-yard line.
      expect(result.returnYards).toBe(Math.round(100 - catchYardLine));
      expect(sim.snapshot().phase).toBe('ended');
    }
  });
});

describe('Return Yards behind the catch spot', () => {
  // Kicks deep into the Returner's own end zone (5 yards deep); there are no touchbacks.
  const intoTheEndZone: Partial<Tuning> = { kickDistanceYards: { min: 70, max: 70 } };

  it('a catch in the own end zone is returned like any other', async () => {
    const { sim, catchSpot } = await caughtCleanly(1, intoTheEndZone);

    expect(sim.snapshot().phase).toBe('carrying');
    expect(catchSpot.z).toBeLessThan(FIELD.ownGoalLineZ);
  });

  it('going out of bounds behind the catch spot scores negative Return Yards', async () => {
    for (const seed of [1, 2, 3]) {
      const { sim, catchSpot } = await caughtCleanly(seed, intoTheEndZone);
      const { target } = throughTheSidelineAt(catchSpot, -3);

      runUntil(sim, runToward(target), returnEnded);

      expect(sim.snapshot().result).toMatchObject({ reason: 'out-of-bounds', returnYards: -3 });
    }
  });
});

describe('Best Return', () => {
  it('is read from the store when the simulation is created', async () => {
    const sim = await createSimulation({ seed: 1, storage: createInMemoryBestReturnStore(25) });

    expect(sim.snapshot().bestReturn).toBe(25);
  });

  it('is null until a Return has ever finished', async () => {
    const sim = await createSimulation({ seed: 1, storage: createInMemoryBestReturnStore() });

    expect(sim.snapshot().bestReturn).toBeNull();
  });

  it('a Return that beats it becomes the best and is saved, so a later session reads it back', async () => {
    const storage = createInMemoryBestReturnStore(10);
    const sim = await createSimulation({ seed: 2, storage, defender: false });
    runUntil(sim, approachTheBall(), (s) => s.phase === 'carrying');
    const { target } = throughTheSidelineAt(sim.snapshot().catchSpot!, 12);

    const events = runUntil(sim, runToward(target), returnEnded);

    expect(events.at(-1)).toMatchObject({ returnYards: 12 });
    expect(sim.snapshot().bestReturn).toBe(12);
    expect(storage.saves).toEqual([12]);
    const nextSession = await createSimulation({ seed: 5, storage });
    expect(nextSession.snapshot().bestReturn).toBe(12);
  });

  it('a Return that does not beat it leaves it alone and saves nothing', async () => {
    const storage = createInMemoryBestReturnStore(20);
    const sim = await createSimulation({ seed: 2, storage, defender: false });
    runUntil(sim, approachTheBall(), (s) => s.phase === 'carrying');
    const { target } = throughTheSidelineAt(sim.snapshot().catchSpot!, 12);

    runUntil(sim, runToward(target), returnEnded);

    expect(sim.snapshot().result).toMatchObject({ returnYards: 12 });
    expect(sim.snapshot().bestReturn).toBe(20);
    expect(storage.saves).toEqual([]);
  });

  it('a Muff is the best while nothing better has finished, and a later Return can beat it', async () => {
    const storage = createInMemoryBestReturnStore();
    const sim = await createSimulation({ seed: 2, storage, defender: false });
    runUntil(sim, ignoreTheBall, returnEnded);
    expect(sim.snapshot().bestReturn).toBe(0);

    sim.startNextReturn();
    runUntil(sim, approachTheBall(), (s) => s.phase === 'carrying');
    const { target } = throughTheSidelineAt(sim.snapshot().catchSpot!, 12);
    runUntil(sim, runToward(target), returnEnded);

    expect(sim.snapshot().bestReturn).toBe(12);
    expect(storage.saves).toEqual([0, 12]);
  });
});
