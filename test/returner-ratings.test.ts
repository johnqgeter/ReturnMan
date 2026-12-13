import { describe, expect, it } from 'vitest';
import { createSimulation, type ControlIntent, type Tuning } from '../src/simulation';
import { returnerOf } from './support/catching';
import { createInMemoryBestReturnStore } from './support/in-memory-best-return-store';

const STANDING: ControlIntent = { heading: 0, move: 0, sprint: false, juke: 'none' };

/** Where the Returner ends up after holding `intent` for one second from the start spot. */
async function oneSecondOf(intent: ControlIntent, tuning: Partial<Tuning> = {}) {
  const sim = await createSimulation({ seed: 1, storage: createInMemoryBestReturnStore(), tuning: { kickingTeamSize: 0, blockerCount: 0, ...tuning } });
  const start = returnerOf(sim.snapshot()).position;
  sim.step(intent);
  for (let i = 1; i < 60; i++) sim.step({ ...intent, juke: 'none' });
  const end = returnerOf(sim.snapshot()).position;
  return Math.hypot(end.x - start.x, end.z - start.z);
}

const FAST: Partial<Tuning> = { returnerRatings: { speed: 1.2, strength: 1 } };

describe('Returner Ratings', () => {
  it.each([
    ['runs', { ...STANDING, move: 1 }],
    ['sprints', { ...STANDING, move: 1, sprint: true }],
    ['backpedals', { ...STANDING, move: -1 }],
    ['strafes', { ...STANDING, strafe: 1 }],
  ])('with a speed Rating of 1.2 he %s 20% faster', async (_, intent) => {
    const normal = await oneSecondOf(intent);
    const fast = await oneSecondOf(intent, FAST);

    expect(fast / normal).toBeCloseTo(1.2, 2);
  });

  it('a faster Returner Jukes no further: the Juke covers the same distance', async () => {
    const juke: ControlIntent = { ...STANDING, juke: 'right' };

    expect(await oneSecondOf(juke, FAST)).toBeCloseTo(await oneSecondOf(juke), 3);
  });
});
