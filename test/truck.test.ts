import { describe, expect, it } from 'vitest';
import {
  createSimulation,
  DEFAULT_TUNING,
  IDLE_INTENT,
  STEP_SECONDS,
  type ControlIntent,
  type Simulation,
  type SimulationEvent,
  type Tuning,
  type WorldSnapshot,
} from '../src/simulation';
import { approachTheBall, chaseTheLooseBall, returnerOf, runUntil } from './support/catching';
import { createInMemoryBestReturnStore } from './support/in-memory-best-return-store';

const RUN: ControlIntent = { heading: 0, move: 1, sprint: false, juke: 'none' };
const TRUCK: ControlIntent = { ...RUN, truck: true };

async function newSimulation(tuning: Partial<Tuning> = {}, seed = 1) {
  return createSimulation({ seed, storage: createInMemoryBestReturnStore(), tuning });
}

/** A ball carrier on an empty field (no Kicking Team, no Blockers). */
async function carryingAlone(tuning: Partial<Tuning> = {}) {
  const sim = await newSimulation({ kickingTeamSize: 0, blockerCount: 0, ...tuning });
  runUntil(sim, approachTheBall(), (s) => s.phase === 'carrying');
  return sim;
}

/** The Returner's speed on the field plane over one step taken with `intent`, in m/s. */
function speedOver(sim: Simulation, intent: ControlIntent): number {
  const before = returnerOf(sim.snapshot()).position;
  sim.step(intent);
  const after = returnerOf(sim.snapshot()).position;
  return Math.hypot(after.x - before.x, after.z - before.z) / STEP_SECONDS;
}

describe('Truck window', () => {
  it('runs at the Truck speed for the window, then at full speed again', async () => {
    const sim = await carryingAlone();
    for (let i = 0; i < 10; i++) sim.step(RUN);

    // The spec's window: 0.4 s (24 steps) at 85% of run speed (6.5 m/s).
    const speeds = [speedOver(sim, TRUCK)];
    for (let i = 1; i < 30; i++) speeds.push(speedOver(sim, RUN));

    expect(speeds.slice(0, 24).every((v) => Math.abs(v - 0.85 * 6.5) < 0.05)).toBe(true);
    expect(speeds.slice(24).every((v) => Math.abs(v - 6.5) < 0.05)).toBe(true);
  });

  it('allows no strafe and no Juke during the window', async () => {
    const sim = await carryingAlone();
    sim.step({ ...IDLE_INTENT, truck: true });

    expect(speedOver(sim, { ...IDLE_INTENT, strafe: 1 })).toBeLessThan(0.01);
    expect(sim.step({ ...IDLE_INTENT, juke: 'right' })).toEqual([]);
    expect(speedOver(sim, IDLE_INTENT)).toBeLessThan(0.01);
  });

  it('a held request does not extend the window', async () => {
    const sim = await carryingAlone();
    for (let i = 0; i < 10; i++) sim.step(RUN);

    const speeds = Array.from({ length: 40 }, () => speedOver(sim, TRUCK));

    expect(speeds.slice(0, 24).every((v) => Math.abs(v - 0.85 * 6.5) < 0.05)).toBe(true);
    expect(speeds.slice(24).every((v) => Math.abs(v - 6.5) < 0.05)).toBe(true);
  });

  it('ignores a request during the cooldown and accepts one after it', async () => {
    const sim = await carryingAlone();
    for (let i = 0; i < 10; i++) sim.step(RUN);
    sim.step(TRUCK);
    expect(sim.snapshot().truck).toBe('trucking');
    for (let i = 0; i < 23 + 30; i++) sim.step(RUN);
    expect(sim.snapshot().truck).toBe('cooling-down');

    // Half a second into the 1 s cooldown.
    expect(speedOver(sim, TRUCK)).toBeCloseTo(6.5, 1);
    for (let i = 0; i < 31; i++) sim.step(RUN);
    expect(sim.snapshot().truck).toBe('ready');
    expect(speedOver(sim, TRUCK)).toBeCloseTo(0.85 * 6.5, 1);
  });

  it('is ignored before the catch', async () => {
    const sim = await newSimulation({ kickingTeamSize: 0, blockerCount: 0 });

    for (let i = 0; i < 10; i++) expect(speedOver(sim, TRUCK)).toBeCloseTo(6.5, 1);
    expect(sim.snapshot().truck).toBe('ready');
  });

  it('is ignored during a Loose Ball', async () => {
    const sim = await newSimulation({ kickingTeamSize: 0, blockerCount: 0 });
    runUntil(sim, chaseTheLooseBall(), (s) => s.phase === 'loose-ball');
    const chase = chaseTheLooseBall();

    const speeds: number[] = [];
    while (sim.snapshot().phase === 'loose-ball') {
      speeds.push(speedOver(sim, { ...chase(sim.snapshot()), truck: true }));
      expect(sim.snapshot().truck).toBe('ready');
    }
    expect(Math.max(...speeds)).toBeCloseTo(9.5, 1);
  });
});

const positionOf = (snapshot: WorldSnapshot, id: string) => snapshot.bodies.find((b) => b.id === id)!.position;

/**
 * A ball carrier and one Defender of Ratings 1 (hit power 1, the same as the Returner's Truck
 * power), who closes at about 7.5 m/s on a standing Returner: between Tackle and Big Hit strength.
 * The carrier moves with `carry` and requests a Truck once the Defender is within 2.5 m.
 */
async function truckingInto(tuning: Partial<Tuning> = {}, carry: ControlIntent = IDLE_INTENT) {
  const sim = await newSimulation({
    kickingTeamSize: 1,
    blockerCount: 0,
    kickingTeamProfile: { speed: { mean: 1, spread: 0 }, strength: { mean: 1, spread: 0 } },
    ...tuning,
  });
  runUntil(sim, approachTheBall(), (s) => s.phase === 'carrying');
  const control = (s: WorldSnapshot) => {
    const r = returnerOf(s).position;
    const d = positionOf(s, 'defender-1');
    return { ...carry, truck: Math.hypot(d.x - r.x, d.z - r.z) < 2.5 };
  };
  const events = runUntil(sim, control, (_, e) => e.some((x) => x.type === 'truck' || x.type === 'bump' || x.type === 'tackle'));
  return { sim, events };
}

const truckIn = (events: readonly SimulationEvent[]) =>
  events.find((e) => e.type === 'truck') as Extract<SimulationEvent, { type: 'truck' }> | undefined;

describe('Truck contest', () => {
  it('a Truck that wins knocks the Defender down and the Return goes on', async () => {
    const { sim, events } = await truckingInto({ truckBaseOdds: 1 });

    expect(events.map((e) => e.type)).toEqual(['truck']);
    expect(truckIn(events)).toMatchObject({ outcome: 'won', defender: 'defender-1' });
    expect(sim.snapshot().phase).toBe('carrying');
    expect(sim.snapshot().bodies.some((b) => b.id === 'defender-1/torso')).toBe(true);
  });

  it('a Truck that loses is a Tackle', async () => {
    const { sim, events } = await truckingInto({ truckBaseOdds: 0 });

    expect(events.map((e) => e.type)).toEqual(['truck', 'tackle', 'return-ended']);
    expect(truckIn(events)).toMatchObject({ outcome: 'lost', defender: 'defender-1' });
    expect(sim.snapshot().result).toMatchObject({ reason: 'tackle', bigHit: false });
  });

  it('contact of Big Hit strength always beats the Truck', async () => {
    // Head-on: the carrier's 6.5 × 0.85 m/s plus the Defender's 7.5 m/s is over the 12 m/s threshold.
    const { sim, events } = await truckingInto({ truckBaseOdds: 1 }, RUN);

    expect(events.map((e) => e.type)).toEqual(['truck', 'tackle', 'big-hit', 'return-ended']);
    expect(truckIn(events)!.outcome).toBe('lost');
    expect(sim.snapshot().result).toMatchObject({ reason: 'tackle', bigHit: true });
  });

  it('contact below Tackle strength always loses to the Truck', async () => {
    // A threshold above the Defender's 7.5 m/s: without the Truck this contact would be a Bump.
    const { events } = await truckingInto({ truckBaseOdds: 0, tackleThreshold: 8 });

    expect(events.map((e) => e.type)).toEqual(['truck']);
    expect(truckIn(events)!.outcome).toBe('won');
  });

  it('a Defender touched outside the window is a normal contact', async () => {
    const { events } = await truckingInto({ truckBaseOdds: 1, truckSeconds: 0.02 });

    expect(events.map((e) => e.type)).toEqual(['tackle', 'return-ended']);
  });
});

describe('After a winning Truck', () => {
  it('the Returner stumbles at reduced speed, then carries on', async () => {
    // Easing forward into the Defender: about 9 m/s of contact, between Tackle and Big Hit strength.
    const ease = { ...RUN, move: 0.3 };
    const { sim } = await truckingInto({ truckBaseOdds: 1 }, ease);

    const speeds = Array.from({ length: 24 }, () => speedOver(sim, ease));

    // The spec's stumble: 0.3 s (18 steps) at the stumble factor of 0.3 × 6.5 m/s, then full speed.
    const stumbling = DEFAULT_TUNING.truckStumbleSpeedFactor * 0.3 * 6.5;
    expect(stumbling).toBeLessThan(0.3 * 6.5);
    // The first step still meets the Defender's capsule: a disabled capsule leaves Rapier's scene
    // queries only at the next world step.
    expect(speeds.slice(1, 18).every((v) => Math.abs(v - stumbling) < 0.05)).toBe(true);
    expect(speeds.slice(18).every((v) => Math.abs(v - 0.3 * 6.5) < 0.05)).toBe(true);
  });

  it('the Defender stays down for the rest of the Return and never pursues or wraps up', async () => {
    const { sim } = await truckingInto({ truckBaseOdds: 1 });
    const downAt = positionOf(sim.snapshot(), 'defender-1');

    // Standing right by him, then running on downfield past him.
    const events = [];
    for (let i = 0; i < 60; i++) events.push(...sim.step(IDLE_INTENT));
    for (let i = 0; i < 120; i++) events.push(...sim.step(RUN));

    expect(events).toEqual([]);
    expect(sim.snapshot().phase).toBe('carrying');
    expect(positionOf(sim.snapshot(), 'defender-1')).toEqual(downAt);
    expect(sim.snapshot().bodies.some((b) => b.id === 'defender-1/torso')).toBe(true);
  });
});

/**
 * The Truck contests decided by odds (contact between Tackle and Big Hit strength) over `returns`
 * seeded Returns against a full Kicking Team of Ratings 1 (hit power 1). The Returner stands and
 * keeps Trucking: the window outlasts the Return and there is no cooldown, so every Defender who
 * reaches him is contested until one wins.
 */
async function contestedTrucks(tuning: Partial<Tuning>, returns: number) {
  const sim = await newSimulation({
    blockerCount: 0,
    kickingTeamProfile: { speed: { mean: 1, spread: 0 }, strength: { mean: 1, spread: 0 } },
    truckSeconds: 60,
    truckCooldownSeconds: 0,
    ...tuning,
  });
  const outcomes: string[] = [];
  for (let r = 0; r < returns; r++) {
    const approach = approachTheBall();
    // Capped, since a Returner who Trucks the whole Kicking Team would stand there for good.
    for (let i = 0; i < 20 / STEP_SECONDS && sim.snapshot().phase !== 'ended'; i++) {
      const s = sim.snapshot();
      for (const e of sim.step(s.phase === 'carrying' ? { ...IDLE_INTENT, truck: true } : approach(s))) {
        if (e.type === 'truck' && e.contactSpeed >= DEFAULT_TUNING.tackleThreshold && e.contactSpeed < DEFAULT_TUNING.bigHitThreshold) {
          outcomes.push(e.outcome);
        }
      }
    }
    sim.startNextReturn();
  }
  return { contests: outcomes.length, won: outcomes.filter((o) => o === 'won').length / outcomes.length };
}

describe('Truck odds', () => {
  it('at equal power a contested Truck wins at about the base odds', async () => {
    const f = await contestedTrucks({}, 50);
    console.log(`equal power: ${f.contests} contests, won ${f.won.toFixed(3)}`);

    expect(f.contests).toBeGreaterThan(50);
    // Within about three standard deviations of the binomial count.
    expect(Math.abs(f.won - 0.5)).toBeLessThan(3 * Math.sqrt(0.25 / f.contests));
  }, 30_000);

  it('a Returner with more Truck power wins more often, by (Truck power / hit power)^weight', async () => {
    // Strength 1.5: Truck power 0.7 × 1.5 + 0.3 = 1.35, so the odds are 0.5 × 1.35² (about 0.91).
    const f = await contestedTrucks({ returnerRatings: { speed: 1, strength: 1.5 } }, 15);
    console.log(`stronger Returner: ${f.contests} contests, won ${f.won.toFixed(3)}`);

    const odds = 0.5 * 1.35 ** 2;
    expect(f.contests).toBeGreaterThan(50);
    expect(Math.abs(f.won - odds)).toBeLessThan(3 * Math.sqrt((odds * (1 - odds)) / f.contests));
  }, 30_000);
});

describe('Truck progress', () => {
  it('rises from 0 to 1 across the window and is 0 before and after it', async () => {
    const sim = await carryingAlone();
    for (let i = 0; i < 10; i++) sim.step(RUN);
    expect(sim.snapshot().truckProgress).toBe(0);

    // The 0.4 s window is 24 steps: 1/24 after the first, 1 after the last.
    const progress = [TRUCK, ...Array.from({ length: 24 }, () => RUN)].map((intent) => {
      sim.step(intent);
      return sim.snapshot().truckProgress;
    });

    expect(progress[0]).toBeCloseTo(1 / 24, 9);
    expect(progress[11]).toBeCloseTo(0.5, 9);
    expect(progress[23]).toBe(1);
    expect(progress.slice(1, 24).every((p, i) => p > progress[i]!)).toBe(true);
    expect(progress[24]).toBe(0);
  });

  it('drops to 0 when a winning Truck ends the window early', async () => {
    const { sim } = await truckingInto({ truckBaseOdds: 1 });

    expect(sim.snapshot().truckProgress).toBe(0);
  });

  it('is recorded with each frame for replays', async () => {
    const sim = await carryingAlone();
    sim.step(TRUCK);
    for (let i = 0; i < 5; i++) sim.step(RUN);

    expect(sim.recording().at(-1)!.truckProgress).toBe(sim.snapshot().truckProgress);
    expect(sim.recording().at(-1)!.truckProgress).toBeCloseTo(6 / 24, 9);
    expect(sim.recording().at(-7)!.truckProgress).toBe(0);
  });
});
