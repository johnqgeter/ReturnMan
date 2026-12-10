import { describe, expect, it } from 'vitest';
import {
  createSimulation,
  FIELD,
  IDLE_INTENT,
  STEP_SECONDS,
  type SimulationEvent,
  type Simulation,
  type Tuning,
  YARD,
  yardLineZ,
} from '../src/simulation';
import { createInMemoryBestReturnStore } from './support/in-memory-best-return-store';

async function newSimulation(seed = 1, tuning: Partial<Tuning> = {}) {
  return createSimulation({ seed, storage: createInMemoryBestReturnStore(), tuning });
}

function run(sim: Simulation, steps: number): SimulationEvent[] {
  const events: SimulationEvent[] = [];
  for (let i = 0; i < steps; i++) events.push(...sim.step(IDLE_INTENT));
  return events;
}

/** Steps until the ball first touches the ground and returns where it came down. */
function runUntilLanded(sim: Simulation) {
  for (let i = 0; i < 20 / STEP_SECONDS; i++) {
    sim.step(IDLE_INTENT);
    const ball = sim.snapshot().ball;
    if (ball.state === 'landed') return ball.position;
  }
  throw new Error('the ball never landed');
}

describe('Kick', () => {
  it('launches once, after the configured delay from the start of the Return', async () => {
    const sim = await newSimulation(1, { kickDelaySeconds: 1 });
    const delaySteps = Math.round(1 / STEP_SECONDS);

    expect(run(sim, delaySteps - 1)).toEqual([]);
    expect(sim.snapshot().phase).toBe('waiting-for-kick');

    const events = run(sim, 120);
    expect(events.map((e) => e.type)).toEqual(['kick-launched']);
    expect(sim.snapshot().phase).toBe('ball-in-flight');
  });

  it("sits on the kicking team's 35-yard line until the kick, then flies toward the Returner", async () => {
    const sim = await newSimulation(1, { kickDelaySeconds: 1 });
    const kickLineZ = yardLineZ(100 - 35);

    run(sim, 30);
    const teed = sim.snapshot().ball;
    expect(teed.state).toBe('on-tee');
    expect(teed.position.z).toBeCloseTo(kickLineZ, 1);
    expect(teed.position.x).toBeCloseTo(0, 1);

    run(sim, 30 + 60);
    const flying = sim.snapshot().ball;
    expect(flying.state).toBe('in-flight');
    expect(flying.position.y).toBeGreaterThan(5);
    expect(flying.position.z).toBeLessThan(kickLineZ - 5);
    expect(flying.velocity.z).toBeLessThan(0);
  });

  it('predicts a Landing Marker at the spot where the ball actually comes down', async () => {
    for (let seed = 1; seed <= 10; seed++) {
      const sim = await newSimulation(seed, { kickDelaySeconds: 1 });
      expect(sim.snapshot().landingMarker).toBeNull();

      run(sim, Math.round(1 / STEP_SECONDS));
      const marker = sim.snapshot().landingMarker;
      if (!marker) throw new Error('no Landing Marker after the kick');

      const landed = runUntilLanded(sim);
      expect(Math.hypot(landed.x - marker.x, landed.z - marker.z)).toBeLessThan(0.5);
      expect(marker.y).toBeCloseTo(0, 5);
    }
  });

  it('draws distance and hang time from the configured ranges', async () => {
    const tuning: Partial<Tuning> = {
      kickDelaySeconds: 0.5,
      kickDistanceYards: { min: 50, max: 60 },
      kickHangTimeSeconds: { min: 3.5, max: 4.5 },
    };
    const kickLineZ = yardLineZ(65);
    const distances: number[] = [];
    const hangTimes: number[] = [];

    for (let seed = 1; seed <= 20; seed++) {
      const sim = await newSimulation(seed, tuning);
      run(sim, Math.round(0.5 / STEP_SECONDS));
      const kickedAt = sim.snapshot().step;
      const landed = runUntilLanded(sim);
      distances.push((kickLineZ - landed.z) / YARD);
      hangTimes.push((sim.snapshot().step - kickedAt) * STEP_SECONDS);
    }

    for (const yards of distances) {
      expect(yards).toBeGreaterThan(50 - 0.5);
      expect(yards).toBeLessThan(60 + 0.5);
    }
    for (const seconds of hangTimes) {
      expect(seconds).toBeGreaterThan(3.5 - 0.1);
      expect(seconds).toBeLessThan(4.5 + 0.1);
    }
    expect(Math.max(...distances) - Math.min(...distances)).toBeGreaterThan(4);
    expect(Math.max(...hangTimes) - Math.min(...hangTimes)).toBeGreaterThan(0.4);
  });

  it('gives the same kick for the same seed and a different kick for a different seed', async () => {
    async function kickFor(seed: number) {
      const sim = await newSimulation(seed, { kickDelaySeconds: 0.5 });
      run(sim, Math.round(0.5 / STEP_SECONDS));
      return { marker: sim.snapshot().landingMarker, velocity: sim.snapshot().ball.velocity };
    }

    const first = await kickFor(42);
    const again = await kickFor(42);
    const other = await kickFor(43);

    expect(again).toEqual(first);
    expect(other.marker).not.toEqual(first.marker);
  });

  describe.each([
    ['default tuning', {}],
    [
      'tuning that aims past the end line and the sidelines',
      { kickDistanceYards: { min: 80, max: 140 }, kickLateralSpreadYards: 60 },
    ],
  ] as [string, Partial<Tuning>][])('with %s', (_name, tuning) => {
    it('always lands in bounds and well beyond the kick line (no onside kicks)', async () => {
      const kickLineZ = yardLineZ(65);
      const xs: number[] = [];
      for (let seed = 1; seed <= 40; seed++) {
        const sim = await newSimulation(seed, { ...tuning, kickDelaySeconds: 0.2 });
        const landed = runUntilLanded(sim);
        xs.push(landed.x);

        expect(Math.abs(landed.x)).toBeLessThan(FIELD.width / 2);
        expect(landed.z).toBeGreaterThan(FIELD.ownGoalLineZ - FIELD.endZoneDepth);
        expect(landed.z).toBeLessThan(kickLineZ - 10 * YARD);
      }
      expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(2);
    });
  });
});
