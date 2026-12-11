import { describe, expect, it } from 'vitest';
import { createSimulation, DEFAULT_TUNING, type ControlIntent } from '../src/simulation';
import { createInMemoryBestReturnStore } from './support/in-memory-best-return-store';

/** Standing still, facing downfield (+z). The Returner's right is then toward -x. */
const STANDING: ControlIntent = { heading: 0, move: 0, sprint: false, juke: 'none' };

async function newSimulation() {
  return createSimulation({ seed: 1, storage: createInMemoryBestReturnStore() });
}

type Sim = Awaited<ReturnType<typeof newSimulation>>;

function positionOf(sim: Sim) {
  const body = sim.snapshot().bodies.find((b) => b.id === 'returner');
  if (!body) throw new Error('no Returner in snapshot');
  return body.position;
}

function run(sim: Sim, intent: ControlIntent, steps: number) {
  for (let i = 0; i < steps; i++) sim.step(intent);
}

describe('Strafing', () => {
  it("moves sideways to the Returner's right at strafe speed", async () => {
    const sim = await newSimulation();
    const start = positionOf(sim);

    run(sim, { ...STANDING, strafe: 1 }, 60);

    const end = positionOf(sim);
    // One second at 5 m/s toward the Returner's right (-x when facing downfield).
    expect(start.x - end.x).toBeCloseTo(5, 0);
    expect(Math.abs(end.z - start.z)).toBeLessThan(0.1);
  });

  it('is no faster on a diagonal than running straight forward', async () => {
    const diagonal = await newSimulation();
    const straight = await newSimulation();
    const start = positionOf(diagonal);

    run(diagonal, { ...STANDING, move: 1, strafe: -1 }, 60);
    run(straight, { ...STANDING, move: 1 }, 60);

    const across = positionOf(diagonal);
    const ahead = positionOf(straight);
    const diagonalDistance = Math.hypot(across.x - start.x, across.z - start.z);
    const straightDistance = Math.hypot(ahead.x - start.x, ahead.z - start.z);
    // Run speed (6.5 m/s) is the faster part, so a diagonal covers about 6.5 m in a second.
    expect(diagonalDistance).toBeLessThanOrEqual(straightDistance + 0.05);
    expect(diagonalDistance).toBeCloseTo(DEFAULT_TUNING.runSpeed, 0);
    // It still went both forward and to the Returner's left (+x when facing downfield).
    expect(across.x - start.x).toBeGreaterThan(2);
    expect(across.z - start.z).toBeGreaterThan(2);
  });

  it('is no faster on a backpedalling diagonal than strafing alone', async () => {
    const sim = await newSimulation();
    const start = positionOf(sim);

    run(sim, { ...STANDING, move: -1, strafe: 1 }, 60);

    const end = positionOf(sim);
    expect(Math.hypot(end.x - start.x, end.z - start.z)).toBeCloseTo(DEFAULT_TUNING.strafeSpeed, 0);
  });

  it('a Juke still cuts on top of strafing', async () => {
    const jukes = await newSimulation();
    const strafes = await newSimulation();
    const strafingRight = { ...STANDING, strafe: 1 };
    const start = positionOf(jukes);

    const events = jukes.step({ ...strafingRight, juke: 'right' });
    run(jukes, strafingRight, 29);
    run(strafes, strafingRight, 30);

    expect(events).toEqual([{ type: 'juked', direction: 'right' }]);
    // The Juke adds its full distance to the Returner's right (-x) beyond plain strafing.
    const extra = positionOf(strafes).x - positionOf(jukes).x;
    expect(extra).toBeCloseTo(DEFAULT_TUNING.jukeDistance, 1);
    expect(start.x - positionOf(jukes).x).toBeGreaterThan(DEFAULT_TUNING.jukeDistance + 2);
  });
});
