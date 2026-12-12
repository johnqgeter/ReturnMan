import { describe, expect, it } from 'vitest';
import {
  type ControlIntent,
  createSimulation,
  IDLE_INTENT,
  type Simulation,
  type SimulationEvent,
  type Tuning,
} from '../src/simulation';
import { createInMemoryBestReturnStore } from './support/in-memory-best-return-store';

const BODY_IDS = [
  'ball',
  'returner',
  'kicker',
  ...Array.from({ length: 10 }, (_, i) => `defender-${i + 1}`),
  ...Array.from({ length: 10 }, (_, i) => `blocker-${i + 1}`),
].sort();

async function newSimulation(seed = 1, tuning: Partial<Tuning> = {}) {
  return createSimulation({ seed, storage: createInMemoryBestReturnStore(), tuning });
}

function run(sim: Simulation, steps: number) {
  for (let i = 0; i < steps; i++) sim.step(IDLE_INTENT);
}

describe('Snapshot recorder', () => {
  it('records every moving body by stable ID once per step, matching the world snapshot', async () => {
    const sim = await newSimulation();

    run(sim, 5);

    const frames = sim.recording();
    expect(frames.map((f) => f.step)).toEqual([1, 2, 3, 4, 5]);
    const latest = frames.at(-1)!;
    expect(latest.bodies.map((b) => b.id).sort()).toEqual(BODY_IDS);
    expect(latest.bodies).toEqual(sim.snapshot().bodies);
  });

  it('keeps only the most recent configured duration, oldest frame first', async () => {
    const sim = await newSimulation(1, { recorderSeconds: 0.5 });

    run(sim, 100);

    const frames = sim.recording();
    // 0.5 s at 60 Hz is 30 steps: the frames after steps 71 to 100.
    expect(frames).toHaveLength(30);
    expect(frames[0]!.step).toBe(71);
    expect(frames.at(-1)!.step).toBe(100);
    expect(frames.at(-1)!.time).toBeCloseTo(100 / 60, 9);
    expect(frames.at(-1)!.bodies).toEqual(sim.snapshot().bodies);
  });

  it('holds about 6 seconds by default', async () => {
    const sim = await newSimulation();

    run(sim, 600);

    expect(sim.recording()).toHaveLength(360);
  });

  it('keeps each body under the same ID in every frame of the Return', async () => {
    const sim = await newSimulation(3);

    run(sim, 240);

    for (const frame of sim.recording()) {
      expect(frame.bodies.map((b) => b.id).sort()).toEqual(BODY_IDS);
    }
  });

  it('gives the same events and world whether or not the buffer is read', async () => {
    const script = (i: number): ControlIntent => ({
      heading: Math.sin(i / 40),
      move: i % 200 < 150 ? 1 : -0.5,
      sprint: i % 90 < 45,
      juke: i % 75 === 0 ? 'left' : i % 75 === 37 ? 'right' : 'none',
    });
    const play = async (readBuffer: boolean) => {
      const sim = await newSimulation(7, { recorderSeconds: 1 });
      const events: SimulationEvent[] = [];
      const snapshots = [];
      for (let i = 0; i < 400; i++) {
        events.push(...sim.step(script(i)));
        if (readBuffer) {
          // Read every recorded value, as a replay would.
          for (const frame of sim.recording()) {
            for (const body of frame.bodies) void (body.position.x + body.rotation.w);
          }
        }
        snapshots.push(sim.snapshot());
      }
      return { events, snapshots };
    };

    const withoutReading = await play(false);
    const withReading = await play(true);

    expect(withReading.events).toEqual(withoutReading.events);
    expect(withReading.events.map((e) => e.type)).toContain('juked');
    expect(withReading.snapshots).toEqual(withoutReading.snapshots);
  });
});
