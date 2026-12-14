import { describe, expect, it } from 'vitest';
import {
  createSimulation,
  DEFAULT_TUNING,
  DIFFICULTIES,
  IDLE_INTENT,
  STEP_SECONDS,
  type ControlIntent,
  type Difficulty,
  type SimulationEvent,
} from '../src/simulation';
import { approachTheBall, runUntil } from './support/catching';
import { createInMemoryBestReturnStore } from './support/in-memory-best-return-store';

const RUN_DOWNFIELD: ControlIntent = { heading: 0, move: 1, sprint: true, juke: 'none' };

// One Defender of exact Ratings (speed 1, strength 1), so the preset's factors show undiluted.
const ONE_EXACT_DEFENDER = {
  kickingTeamSize: 1,
  blockerCount: 0,
  kickingTeamProfile: { speed: { mean: 1, spread: 0 }, strength: { mean: 1, spread: 0 } },
};

async function newSimulation(difficulty?: Difficulty) {
  return createSimulation({ seed: 1, storage: createInMemoryBestReturnStore(), tuning: ONE_EXACT_DEFENDER, difficulty });
}

async function topSpeed(difficulty?: Difficulty) {
  const sim = await newSimulation(difficulty);
  const defender = () => sim.snapshot().bodies.find((b) => b.id === 'defender-1')!.position;
  runUntil(sim, () => IDLE_INTENT, (_s, events) => events.some((e) => e.type === 'kick-launched'));
  let fastest = 0;
  for (let i = 0; i < 3 / STEP_SECONDS; i++) {
    const from = defender();
    sim.step(IDLE_INTENT);
    const to = defender();
    fastest = Math.max(fastest, Math.hypot(to.x - from.x, to.z - from.z) / STEP_SECONDS);
  }
  return fastest;
}

/** The strength of the Defender's first contact with a Returner standing still with the ball. */
async function contactStrength(difficulty?: Difficulty) {
  const sim = await createSimulation({
    seed: 1,
    storage: createInMemoryBestReturnStore(),
    tuning: { ...ONE_EXACT_DEFENDER, tackleThreshold: 0 },
    difficulty,
  });
  runUntil(sim, approachTheBall(), (s) => s.phase === 'carrying');
  const events = runUntil(sim, () => IDLE_INTENT, (_s, e) => e.some((x) => x.type === 'tackle'));
  return (events.find((e) => e.type === 'tackle') as Extract<SimulationEvent, { type: 'tackle' }>).contactSpeed;
}

describe('Difficulty', () => {
  it('Hall of Fame is the tuning as it stands, and the default', async () => {
    expect(DIFFICULTIES['hall-of-fame']).toEqual({ speed: 1, strength: 1, turnRate: 1, pancakeOdds: 1 });
    expect(await topSpeed('hall-of-fame')).toBeCloseTo(await topSpeed(), 5);
  });

  it('each easier preset makes the Defenders slower', async () => {
    const hallOfFame = await topSpeed('hall-of-fame');
    const veteran = await topSpeed('veteran');
    const rookie = await topSpeed('rookie');

    expect(veteran / hallOfFame).toBeCloseTo(DIFFICULTIES.veteran.speed, 2);
    expect(rookie / hallOfFame).toBeCloseTo(DIFFICULTIES.rookie.speed, 2);
    expect(rookie).toBeLessThan(veteran);
  });

  it('a Rookie Defender hits softer: slower, and weaker, so less hit power', async () => {
    const { speed, strength } = DIFFICULTIES.rookie;
    // Hit power is 0.7 × strength + 0.3 × speed; the closing speed into a standing Returner is his own speed.
    const expected = speed * (0.7 * strength + 0.3 * speed);

    expect((await contactStrength('rookie')) / (await contactStrength('hall-of-fame'))).toBeCloseTo(expected, 1);
  });

  it('Blockers Pancake Rookie Defenders far more often: the preset scales the odds on top of strength', async () => {
    // Every Blocker of strength 1 and every Defender exactly the preset's strength, so each Block's
    // Pancake odds are blockPancakeOdds × pancakeOdds ÷ strength^blockStrengthWeight.
    const sim = await createSimulation({
      seed: 1,
      storage: createInMemoryBestReturnStore(),
      difficulty: 'rookie',
      tuning: {
        kickingTeamProfile: { speed: { mean: 1, spread: 0.05 }, strength: { mean: 1, spread: 0 } },
        returnTeamProfile: { speed: { mean: 1, spread: 0.05 }, strength: { mean: 1, spread: 0 } },
      },
    });
    const outcomes: string[] = [];
    for (let r = 0; r < 20; r++) {
      const approach = approachTheBall();
      while (sim.snapshot().phase !== 'ended') {
        const s = sim.snapshot();
        for (const e of sim.step(s.phase === 'carrying' ? RUN_DOWNFIELD : approach(s))) if (e.type === 'block') outcomes.push(e.outcome);
      }
      sim.startNextReturn();
    }
    const { strength, pancakeOdds } = DIFFICULTIES.rookie;
    const odds = (DEFAULT_TUNING.blockPancakeOdds * pancakeOdds) / strength ** DEFAULT_TUNING.blockStrengthWeight;
    const share = outcomes.filter((o) => o === 'pancake').length / outcomes.length;

    expect(outcomes.length).toBeGreaterThan(100);
    expect(Math.abs(share - odds)).toBeLessThan(3 * Math.sqrt((odds * (1 - odds)) / outcomes.length));
  });
});
