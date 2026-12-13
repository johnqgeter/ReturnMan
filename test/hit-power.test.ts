import { describe, expect, it } from 'vitest';
import { createSimulation, IDLE_INTENT, type SimulationEvent, type Tuning } from '../src/simulation';
import { approachTheBall, runUntil } from './support/catching';
import { createInMemoryBestReturnStore } from './support/in-memory-best-return-store';

/**
 * One Defender of exact Ratings: speed 1 (so he always closes at the same speed, about 7.5 m/s
 * into a standing Returner) and the given strength, which only his hit power uses here.
 */
async function standingCarrierAgainst(strength: number, tuning: Partial<Tuning> = {}) {
  const sim = await createSimulation({
    seed: 1,
    storage: createInMemoryBestReturnStore(),
    tuning: {
      kickingTeamSize: 1,
      blockerCount: 0,
      kickingTeamProfile: { speed: { mean: 1, spread: 0 }, strength: { mean: strength, spread: 0 } },
      ...tuning,
    },
  });
  runUntil(sim, approachTheBall(), (s) => s.phase === 'carrying');
  return runUntil(sim, () => IDLE_INTENT, (_, events) => events.some((e) => e.type === 'bump' || e.type === 'tackle'));
}

const contact = (events: readonly SimulationEvent[]) =>
  events.find((e) => e.type === 'bump' || e.type === 'tackle') as Extract<SimulationEvent, { type: 'bump' | 'tackle' }>;

describe('Hit power', () => {
  it('a strong Defender Tackles at a closing speed where a weak one only Bumps', async () => {
    // Hit power 0.7 × 1.5 + 0.3 = 1.35 against 0.7 × 0.5 + 0.3 = 0.65; a threshold of 8 lies between.
    const tuning = { tackleThreshold: 8 };

    expect(contact(await standingCarrierAgainst(1.5, tuning)).type).toBe('tackle');
    expect(contact(await standingCarrierAgainst(0.5, tuning)).type).toBe('bump');
  });

  it('the contact strength a Tackle reports is the closing speed scaled by hit power', async () => {
    const tuning = { tackleThreshold: 0 };

    const strong = contact(await standingCarrierAgainst(1.5, tuning)).contactSpeed;
    const weak = contact(await standingCarrierAgainst(0.5, tuning)).contactSpeed;

    expect(strong / weak).toBeCloseTo(1.35 / 0.65, 2);
  });
});
