import { describe, expect, it } from 'vitest';
import { createSimulation, DEFAULT_TUNING, FIELD, IDLE_INTENT, STEP_SECONDS, type ControlIntent, type ReturnEndedEvent, type SimulationEvent, type Tuning, type WorldSnapshot } from '../src/simulation';
import {
  chaseTheLooseBall,
  ignoreTheBall,
  muffed,
  returnEnded,
  returnerOf,
  runToward,
  runUntil,
  throughTheSidelineAt,
} from './support/catching';
import { createInMemoryBestReturnStore } from './support/in-memory-best-return-store';

// The Loose Ball scramble between the Returner and the Defenders; Blockers have their own test.
async function newSimulation(seed: number, options: { tuning?: Partial<Tuning> } = {}) {
  return createSimulation({ seed, storage: createInMemoryBestReturnStore(), tuning: { blockerCount: 0, ...options.tuning } });
}

describe('Loose Ball', () => {
  it('a Muff leaves the ball loose instead of ending the Return', async () => {
    const sim = await newSimulation(1, { tuning: { kickingTeamSize: 0 } });

    const events = runUntil(sim, ignoreTheBall, muffed);

    expect(events.map((e) => e.type)).toEqual(['kick-launched', 'muff']);
    expect(sim.snapshot().phase).toBe('loose-ball');
    expect(sim.snapshot().result).toBeNull();
  });

  it('a Loose Ball nobody recovers ends the Return as a Muff with zero Return Yards after looseBallSeconds', async () => {
    for (const seed of [1, 2, 3]) {
      const sim = await newSimulation(seed, { tuning: { kickingTeamSize: 0, looseBallSeconds: 2 } });
      runUntil(sim, ignoreTheBall, muffed);
      const muffStep = sim.snapshot().step;

      const events = runUntil(sim, ignoreTheBall, (s) => s.phase === 'ended');

      expect(events.map((e) => e.type)).toEqual(['return-ended']);
      expect(events[0]).toMatchObject({ reason: 'muff', returnYards: 0, endSpot: null });
      expect(sim.snapshot().step - muffStep).toBe(Math.round(2 / STEP_SECONDS));
    }
  });

  it('a Loose Ball bounces and rolls, but soon comes to rest within reach of the scramble', async () => {
    for (const seed of [1, 2, 3]) {
      const sim = await newSimulation(seed, { tuning: { kickingTeamSize: 0, looseBallSeconds: 10 } });
      runUntil(sim, ignoreTheBall, muffed);
      const landed = sim.snapshot().ball.position;

      for (let i = 0; i < 3 / STEP_SECONDS; i++) sim.step(IDLE_INTENT);

      const { position, velocity } = sim.snapshot().ball;
      expect(Math.hypot(position.x - landed.x, position.z - landed.z)).toBeLessThan(15);
      expect(Math.hypot(velocity.x, velocity.z)).toBeLessThan(1);
    }
  });

  it('the Returner who reaches the Loose Ball first recovers it: carrying, from the Possession Spot', async () => {
    for (const seed of [1, 2, 3]) {
      const sim = await newSimulation(seed, { tuning: { kickingTeamSize: 0 } });

      const events = runUntil(sim, chaseTheLooseBall(), (s) => s.phase === 'carrying' || s.phase === 'ended');

      expect(events.map((e) => e.type)).toEqual(['kick-launched', 'muff', 'recovery']);
      const snapshot = sim.snapshot();
      const me = returnerOf(snapshot).position;
      expect(events[2]).toEqual({ type: 'recovery', character: 'returner', spot: { x: me.x, y: 0, z: me.z } });
      expect(snapshot.phase).toBe('carrying');
      expect(snapshot.possessionSpot).toEqual({ x: me.x, y: 0, z: me.z });
      expect(snapshot.ball.state).toBe('held');
    }
  });

  it('a Return after a Recovery is scored from the Possession Spot', async () => {
    const sim = await newSimulation(2, { tuning: { kickingTeamSize: 0 } });
    runUntil(sim, chaseTheLooseBall(), (s) => s.phase === 'carrying');
    const { target } = throughTheSidelineAt(sim.snapshot().possessionSpot!, 12);

    const events = runUntil(sim, runToward(target), returnEnded);

    expect(events.at(-1)).toMatchObject({ type: 'return-ended', reason: 'out-of-bounds', returnYards: 12 });
  });

  it('a Defender who reaches the Loose Ball first makes it a Turnover: zero Return Yards', async () => {
    for (const seed of [1, 2, 3]) {
      // A long window, so the Defender always gets there while the Returner walks away; a short
      // kick, so the ball does not roll out of the end zone first.
      const sim = await newSimulation(seed, { tuning: { looseBallSeconds: 10, kickDistanceYards: { min: 55, max: 55 } } });

      const events = runUntil(sim, ignoreTheBall, returnEnded, 20);

      expect(events.map((e) => e.type)).toEqual(['kick-launched', 'muff', 'recovery', 'return-ended']);
      const recovery = events[2] as Extract<SimulationEvent, { type: 'recovery' }>;
      expect(recovery.character).toMatch(/^(defender-\d+|kicker)$/);
      const defender = sim.snapshot().bodies.find((b) => b.id === recovery.character)!.position;
      expect(recovery.spot).toEqual({ x: defender.x, y: 0, z: defender.z });
      expect(events[3]).toMatchObject({ reason: 'turnover', returnYards: 0, endSpot: null });
      expect(sim.snapshot().possessionSpot).toBeNull();
    }
  });

  it('contact with a Returner who has not recovered the Loose Ball is a Bump, never a Tackle', async () => {
    const sim = await newSimulation(1, { tuning: { looseBallSeconds: 10, kickingTeamSize: 1 } });
    runUntil(sim, chaseTheLooseBall(), muffed);
    // Stand in the Defender's path, a few metres short of the ball: he runs into the Returner at
    // full speed, well above a Tackle's closing speed.
    const inTheDefendersPath = (s: WorldSnapshot): ControlIntent => {
      const d = s.bodies.find((b) => b.id === 'defender-1')!.position;
      const b = s.ball.position;
      const length = Math.hypot(d.x - b.x, d.z - b.z);
      const spot = { x: b.x + ((d.x - b.x) / length) * 3, z: b.z + ((d.z - b.z) / length) * 3 };
      const me = returnerOf(s).position;
      return Math.hypot(spot.x - me.x, spot.z - me.z) < 0.3 ? IDLE_INTENT : runToward(spot)(s);
    };

    const events = runUntil(sim, inTheDefendersPath, (_, e) => e.some((x) => x.type === 'bump' || x.type === 'tackle'));

    const contact = events.find((e) => e.type === 'bump' || e.type === 'tackle')!;
    expect(contact).toMatchObject({ type: 'bump', contactSpeed: expect.toSatisfy((v: number) => v >= DEFAULT_TUNING.tackleThreshold) });
    expect(sim.snapshot().phase).toBe('loose-ball');
  });

  it('the same seed and inputs give the same Loose Ball scramble', async () => {
    async function scramble() {
      const sim = await newSimulation(4);
      return runUntil(sim, chaseTheLooseBall(), returnEnded, 30);
    }

    expect(await scramble()).toEqual(await scramble());
  });

  // Seed 7 with a wide kick lands the ball near the right sideline; a low roll damping lets it roll out.
  const rollingOut = (kickYards: number): Partial<Tuning> => ({
    kickingTeamSize: 0,
    looseBallSeconds: 10,
    looseBallRollDamping: 0.05,
    kickLateralSpreadYards: 26,
    kickDistanceYards: { min: kickYards, max: kickYards },
  });

  it('a Loose Ball rolling over a sideline on the field of play ends the Return out of bounds: zero Return Yards', async () => {
    const sim = await newSimulation(7, { tuning: rollingOut(45) });

    const events = runUntil(sim, ignoreTheBall, returnEnded);

    expect(events.map((e) => e.type)).toEqual(['kick-launched', 'muff', 'return-ended']);
    expect(events[2]).toMatchObject({ reason: 'out-of-bounds', returnYards: 0, endSpot: { x: FIELD.width / 2, y: 0 } });
    expect((events[2] as ReturnEndedEvent).endSpot!.z).toBeGreaterThan(FIELD.ownGoalLineZ);
  });

  it('a Loose Ball rolling over the end line out of the own end zone is a Touchback: zero Return Yards', async () => {
    for (const seed of [1, 2, 3]) {
      const sim = await newSimulation(seed, { tuning: { ...rollingOut(74), kickLateralSpreadYards: 0 } });

      const events = runUntil(sim, ignoreTheBall, returnEnded);

      expect(events.map((e) => e.type)).toEqual(['kick-launched', 'muff', 'return-ended']);
      expect(events[2]).toMatchObject({ reason: 'touchback', returnYards: 0, endSpot: { y: 0, z: FIELD.ownGoalLineZ - FIELD.endZoneDepth } });
    }
  });

  it('a Loose Ball rolling over a sideline inside the own end zone is a Touchback too', async () => {
    const sim = await newSimulation(7, { tuning: rollingOut(66) });

    const events = runUntil(sim, ignoreTheBall, returnEnded);

    expect(events.map((e) => e.type)).toEqual(['kick-launched', 'muff', 'return-ended']);
    expect(events[2]).toMatchObject({ reason: 'touchback', returnYards: 0, endSpot: { x: FIELD.width / 2, y: 0 } });
    expect((events[2] as ReturnEndedEvent).endSpot!.z).toBeLessThan(FIELD.ownGoalLineZ);
  });

  it('the same seed and inputs give the same Loose Ball out of bounds', async () => {
    async function rollOut() {
      const sim = await newSimulation(7, { tuning: rollingOut(66) });
      return runUntil(sim, ignoreTheBall, returnEnded);
    }

    expect(await rollOut()).toEqual(await rollOut());
  });

  it('the next Return clears the Possession Spot from a Recovery', async () => {
    const sim = await newSimulation(1, { tuning: { kickingTeamSize: 0 } });
    runUntil(sim, chaseTheLooseBall(), (s) => s.phase === 'carrying');

    sim.startNextReturn();

    expect(sim.snapshot().possessionSpot).toBeNull();
    expect(sim.snapshot().phase).toBe('waiting-for-kick');
  });
});
