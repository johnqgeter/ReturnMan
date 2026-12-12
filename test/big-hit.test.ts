import { describe, expect, it } from 'vitest';
import {
  createSimulation,
  DEFAULT_TUNING,
  IDLE_INTENT,
  type ControlIntent,
  type SimulationEvent,
} from '../src/simulation';
import { approachTheBall, returnEnded, runUntil } from './support/catching';
import { createInMemoryBestReturnStore } from './support/in-memory-best-return-store';

const runDownfield = (): ControlIntent => ({ heading: 0, move: 1, sprint: false, juke: 'none' });

async function carrying(seed: number) {
  const sim = await createSimulation({ seed, storage: createInMemoryBestReturnStore(), tuning: { kickingTeamSize: 1, blockerCount: 0 } });
  runUntil(sim, approachTheBall(), (s) => s.phase === 'carrying');
  return sim;
}

const tackleIn = (events: readonly SimulationEvent[]) =>
  events.find((e) => e.type === 'tackle') as Extract<SimulationEvent, { type: 'tackle' }>;

describe('Big Hit', () => {
  it('a head-on Tackle at or above the Big Hit threshold is also a Big Hit', async () => {
    for (const seed of [1, 2, 3]) {
      const sim = await carrying(seed);

      // Running downfield at 6.5 m/s into the Defender coming upfield at 7.5 m/s.
      const events = runUntil(sim, runDownfield, returnEnded);

      expect(events.map((e) => e.type)).toEqual(['tackle', 'big-hit', 'return-ended']);
      const tackle = tackleIn(events);
      expect(tackle.contactSpeed).toBeGreaterThanOrEqual(DEFAULT_TUNING.bigHitThreshold);
      expect(events[1]).toEqual({ type: 'big-hit', contactSpeed: tackle.contactSpeed, spot: tackle.spot });
      expect(sim.snapshot().result).toMatchObject({ reason: 'tackle', bigHit: true });
    }
  });

  it('a Tackle between the Tackle and Big Hit thresholds is not a Big Hit', async () => {
    for (const seed of [1, 2, 3]) {
      const sim = await carrying(seed);

      // Standing still: only the Defender's own speed (7.5 m/s) closes the gap.
      const events = runUntil(sim, () => IDLE_INTENT, returnEnded);

      expect(events.map((e) => e.type)).toEqual(['tackle', 'return-ended']);
      const { contactSpeed } = tackleIn(events);
      expect(contactSpeed).toBeGreaterThanOrEqual(DEFAULT_TUNING.tackleThreshold);
      expect(contactSpeed).toBeLessThan(DEFAULT_TUNING.bigHitThreshold);
      expect(sim.snapshot().result).toMatchObject({ reason: 'tackle', bigHit: false });
    }
  });

  it('two seconds after a Big Hit the recording still covers the three seconds before it', async () => {
    const sim = await carrying(1);
    runUntil(sim, runDownfield, returnEnded);
    const hitStep = sim.snapshot().step;

    // The simulation keeps stepping after the Tackle while the ragdolls settle.
    for (let i = 0; i < 120; i++) sim.step(IDLE_INTENT);

    const frames = sim.recording();
    expect(frames[0]!.step).toBeLessThanOrEqual(hitStep - 180);
    expect(frames.at(-1)!.step).toBeGreaterThanOrEqual(hitStep + 120);
  });
});
