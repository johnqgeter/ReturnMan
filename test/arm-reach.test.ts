import { describe, expect, it } from 'vitest';
import { createSimulation, DEFAULT_TUNING, type Tuning, type WorldSnapshot } from '../src/simulation';
import { approachTheBall, ignoreTheBall, returnEnded, returnerOf, runUntil } from './support/catching';
import { createInMemoryBestReturnStore } from './support/in-memory-best-return-store';

async function newSimulation(seed: number, tuning: Partial<Tuning> = {}) {
  return createSimulation({ seed, storage: createInMemoryBestReturnStore(), tuning });
}

function ballDistanceFromReturner(snapshot: WorldSnapshot): number {
  const r = returnerOf(snapshot).position;
  const b = snapshot.ball.position;
  return Math.hypot(b.x - r.x, b.y - r.y, b.z - r.z);
}

describe('Arm reach (pre-catch zone)', () => {
  it('is zero before the kick and while the kick is outside the pre-catch zone', async () => {
    const sim = await newSimulation(1);
    expect(sim.snapshot().armReach).toBe(0);

    const seen: WorldSnapshot[] = [];
    runUntil(sim, approachTheBall(), (s) => {
      seen.push(s);
      return s.phase !== 'waiting-for-kick' && s.phase !== 'ball-in-flight';
    });

    const outside = seen.filter(
      (s) => s.ball.state === 'in-flight' && ballDistanceFromReturner(s) > DEFAULT_TUNING.preCatchZoneRadius + 0.01,
    );
    expect(outside.length).toBeGreaterThan(0);
    for (const s of outside) expect(s.armReach).toBe(0);
  });

  it('grows from 0 toward 1 as the kick comes in to a clean catch', async () => {
    for (let seed = 1; seed <= 5; seed++) {
      const sim = await newSimulation(seed);
      const reaches: number[] = [];

      runUntil(sim, approachTheBall(), (s) => {
        if (s.ball.state === 'in-flight') reaches.push(s.armReach);
        return s.phase === 'carrying' || s.phase === 'ended';
      });

      expect(sim.snapshot().phase).toBe('carrying');
      const reaching = reaches.filter((r) => r > 0);
      expect(reaching.length).toBeGreaterThan(1);
      for (let i = 1; i < reaching.length; i++) expect(reaching[i]).toBeGreaterThanOrEqual(reaching[i - 1]!);
      expect(reaching.at(-1)!).toBeGreaterThan(0.5);
      for (const r of reaches) expect(r).toBeLessThanOrEqual(1);
    }
  });

  it('follows the configured pre-catch zone radius', async () => {
    const sim = await newSimulation(2, { preCatchZoneRadius: 6 });
    const seen: WorldSnapshot[] = [];

    runUntil(sim, approachTheBall(), (s) => {
      seen.push(s);
      return s.phase === 'carrying' || s.phase === 'ended';
    });

    const inFlight = seen.filter((s) => s.ball.state === 'in-flight');
    const inside = inFlight.filter((s) => ballDistanceFromReturner(s) < 5.9);
    const outside = inFlight.filter((s) => ballDistanceFromReturner(s) > 6.1);
    expect(inside.length).toBeGreaterThan(0);
    for (const s of inside) expect(s.armReach).toBeGreaterThan(0);
    for (const s of outside) expect(s.armReach).toBe(0);
  });

  it('drops to zero once the ball is on the ground or held', async () => {
    const muffed = await newSimulation(3);
    runUntil(muffed, ignoreTheBall, returnEnded);
    expect(muffed.snapshot().armReach).toBe(0);

    const caught = await newSimulation(3);
    runUntil(caught, approachTheBall(), (s) => s.phase === 'carrying');
    expect(caught.snapshot().armReach).toBe(0);
  });
});
