import { describe, expect, it } from 'vitest';
import { createSimulation, type ControlIntent } from '../src/simulation';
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

describe('Juke', () => {
  it("cuts sharply to the Returner's right", async () => {
    const sim = await newSimulation();
    const start = positionOf(sim);

    sim.step({ ...STANDING, juke: 'right' });
    run(sim, STANDING, 30);

    const end = positionOf(sim);
    expect(start.x - end.x).toBeGreaterThan(1);
    expect(Math.abs(end.z - start.z)).toBeLessThan(0.1);
  });

  it("cuts to the left relative to the Returner's heading, not the field", async () => {
    const sim = await newSimulation();
    // Facing +x, the Returner's left is toward -z (back toward their own goal).
    const facingPositiveX = { ...STANDING, heading: Math.PI / 2 };
    const start = positionOf(sim);

    sim.step({ ...facingPositiveX, juke: 'left' });
    run(sim, facingPositiveX, 30);

    const end = positionOf(sim);
    expect(start.z - end.z).toBeGreaterThan(1);
    expect(Math.abs(end.x - start.x)).toBeLessThan(0.1);
  });

  it('ignores a second Juke requested during the cooldown', async () => {
    const sim = await createSimulation({
      seed: 1,
      storage: createInMemoryBestReturnStore(),
      tuning: { jukeCooldownSeconds: 1 },
    });
    sim.step({ ...STANDING, juke: 'right' });
    run(sim, STANDING, 30);
    const afterFirst = positionOf(sim);

    // Half a second after the first Juke: still cooling down.
    sim.step({ ...STANDING, juke: 'left' });
    run(sim, STANDING, 30);

    const end = positionOf(sim);
    expect(Math.abs(end.x - afterFirst.x)).toBeLessThan(0.05);
    expect(Math.abs(end.z - afterFirst.z)).toBeLessThan(0.05);
  });

  it('accepts another Juke once the cooldown has passed', async () => {
    const sim = await createSimulation({
      seed: 1,
      storage: createInMemoryBestReturnStore(),
      tuning: { jukeCooldownSeconds: 1 },
    });
    sim.step({ ...STANDING, juke: 'right' });
    run(sim, STANDING, 65);
    const afterFirst = positionOf(sim);

    sim.step({ ...STANDING, juke: 'left' });
    run(sim, STANDING, 30);

    expect(positionOf(sim).x - afterFirst.x).toBeGreaterThan(1);
  });

  it('uses the tuned cooldown length', async () => {
    const sim = await createSimulation({
      seed: 1,
      storage: createInMemoryBestReturnStore(),
      tuning: { jukeCooldownSeconds: 3 },
    });
    sim.step({ ...STANDING, juke: 'right' });
    run(sim, STANDING, 120);
    const afterFirst = positionOf(sim);

    // Two seconds after the first Juke: past a one-second cooldown but not this three-second one.
    sim.step({ ...STANDING, juke: 'left' });
    run(sim, STANDING, 30);

    expect(Math.abs(positionOf(sim).x - afterFirst.x)).toBeLessThan(0.05);
  });

  it('cuts sideways while running downfield with the ball in flight', async () => {
    const sim = await newSimulation();
    const running = { ...STANDING, move: 1 };
    run(sim, running, 120);
    expect(sim.snapshot().phase).toBe('ball-in-flight');
    const start = positionOf(sim);

    sim.step({ ...running, juke: 'left' });
    run(sim, running, 30);

    const end = positionOf(sim);
    expect(end.x - start.x).toBeGreaterThan(1);
    expect(end.z - start.z).toBeGreaterThan(2);
  });

  it('reports each accepted Juke and its direction, but not an ignored one', async () => {
    const sim = await newSimulation();

    const first = sim.step({ ...STANDING, juke: 'right' });
    run(sim, STANDING, 10);
    const ignored = sim.step({ ...STANDING, juke: 'left' });

    expect(first).toEqual([{ type: 'juked', direction: 'right' }]);
    expect(ignored).toEqual([]);
  });
});
