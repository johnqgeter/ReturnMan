import { describe, expect, it } from 'vitest';
import { createSimulation, DEFAULT_TUNING, FIELD, STEP_SECONDS, yardLineZ, type ControlIntent, type Quat } from '../src/simulation';
import { createInMemoryBestReturnStore } from './support/in-memory-best-return-store';

const DOWNFIELD: ControlIntent = { heading: 0, move: 1, sprint: false, juke: 'none' };

async function newSimulation() {
  return createSimulation({ seed: 1, storage: createInMemoryBestReturnStore() });
}

function returnerOf(sim: Awaited<ReturnType<typeof newSimulation>>) {
  const body = sim.snapshot().bodies.find((b) => b.id === 'returner');
  if (!body) throw new Error('no Returner in snapshot');
  return body;
}

function run(sim: Awaited<ReturnType<typeof newSimulation>>, intent: ControlIntent, steps: number) {
  for (let i = 0; i < steps; i++) sim.step(intent);
}

/** Yaw about +y, with 0 facing downfield (+z) and positive turning toward +x. */
function yawOf(q: Quat): number {
  return Math.atan2(2 * (q.w * q.y + q.x * q.z), 1 - 2 * (q.y * q.y + q.x * q.x));
}

describe('Returner movement', () => {
  it('runs downfield when the intent is forward toward the opponent goal', async () => {
    const sim = await newSimulation();
    const start = returnerOf(sim).position;

    run(sim, DOWNFIELD, 120);

    const end = returnerOf(sim).position;
    expect(end.z - start.z).toBeGreaterThan(5);
    expect(Math.abs(end.x - start.x)).toBeLessThan(0.1);
  });

  it('starts near their own 5-yard line, standing on the field, before the kick', async () => {
    const sim = await newSimulation();
    const snapshot = sim.snapshot();

    expect(snapshot.phase).toBe('waiting-for-kick');
    expect(returnerOf(sim).position.z).toBeCloseTo(yardLineZ(5), 1);
    expect(Math.abs(returnerOf(sim).position.x)).toBeLessThan(FIELD.width / 2);
  });

  it('backpedals toward their own goal more slowly than running forward', async () => {
    const backpedalling = await newSimulation();
    const running = await newSimulation();
    const start = returnerOf(backpedalling).position.z;

    run(backpedalling, { ...DOWNFIELD, move: -1 }, 60);
    run(running, DOWNFIELD, 60);

    const backpedalled = start - returnerOf(backpedalling).position.z;
    const ran = returnerOf(running).position.z - start;
    expect(backpedalled).toBeGreaterThan(0.5);
    expect(backpedalled).toBeLessThan(ran);
  });

  it('runs at roughly the tuned run speed', async () => {
    const sim = await createSimulation({
      seed: 1,
      storage: createInMemoryBestReturnStore(),
      tuning: { runSpeed: 5 },
    });
    const start = returnerOf(sim).position.z;

    run(sim, DOWNFIELD, 120);

    expect(returnerOf(sim).position.z - start).toBeGreaterThan(9.5);
    expect(returnerOf(sim).position.z - start).toBeLessThan(10.5);
  });

  it('turns to face the intent heading and runs that way', async () => {
    const sim = await newSimulation();
    const start = returnerOf(sim).position;
    const towardPositiveX = Math.PI / 2;

    run(sim, { ...DOWNFIELD, heading: towardPositiveX }, 60);

    const returner = returnerOf(sim);
    expect(returner.position.x - start.x).toBeGreaterThan(3);
    expect(Math.abs(returner.position.z - start.z)).toBeLessThan(0.1);
    expect(yawOf(returner.rotation)).toBeCloseTo(towardPositiveX, 2);
  });

  it('covers more ground sprinting than running for the same number of steps', async () => {
    const running = await newSimulation();
    const sprinting = await newSimulation();

    run(running, DOWNFIELD, 120);
    run(sprinting, { ...DOWNFIELD, sprint: true }, 120);

    expect(returnerOf(sprinting).position.z).toBeGreaterThan(returnerOf(running).position.z + 3);
  });

  it('sprints at the tuned sprint speed on every step on the flat field', async () => {
    const sim = await createSimulation({ seed: 1, storage: createInMemoryBestReturnStore(), tuning: { kickingTeamSize: 0 } });
    // A weave, so the run covers many headings and ground spots.
    const speeds: number[] = [];
    let from = returnerOf(sim).position;
    for (let i = 0; i < 300; i++) {
      sim.step({ ...DOWNFIELD, sprint: true, heading: Math.sin(i / 20) });
      const to = returnerOf(sim).position;
      speeds.push(Math.hypot(to.x - from.x, to.z - from.z) / STEP_SECONDS);
      from = to;
    }

    expect(Math.min(...speeds)).toBeGreaterThan(DEFAULT_TUNING.sprintSpeed - 0.05);
    expect(Math.max(...speeds)).toBeLessThan(DEFAULT_TUNING.sprintSpeed + 0.05);
  });
});
