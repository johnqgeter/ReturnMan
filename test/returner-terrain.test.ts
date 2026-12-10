import { describe, expect, it } from 'vitest';
import {
  createSimulation,
  yardLineZ,
  type ControlIntent,
  type Simulation,
  type TerrainBlock,
} from '../src/simulation';
import { createInMemoryBestReturnStore } from './support/in-memory-best-return-store';

const DOWNFIELD: ControlIntent = { heading: 0, move: 1, sprint: false, juke: 'none' };
const START_Z = yardLineZ(5);

async function simulationOn(terrain: TerrainBlock[]) {
  return createSimulation({ seed: 1, storage: createInMemoryBestReturnStore(), terrain });
}

function returnerPosition(sim: Simulation) {
  const body = sim.snapshot().bodies.find((b) => b.id === 'returner');
  if (!body) throw new Error('no Returner in snapshot');
  return body.position;
}

function run(sim: Simulation, intent: ControlIntent, steps: number) {
  for (let i = 0; i < steps; i++) sim.step(intent);
}

/** A block lying across the Returner's path, starting `ahead` metres downfield of the start. */
function blockAcrossPath(ahead: number, depth: number, height: number): TerrainBlock {
  return {
    center: { x: 0, y: height / 2, z: START_Z + ahead + depth / 2 },
    halfExtents: { x: 5, y: height / 2, z: depth / 2 },
  };
}

describe('Returner on uneven ground', () => {
  it('stays on the ground while running on the flat field', async () => {
    const sim = await simulationOn([]);
    const standingHeight = returnerPosition(sim).y;

    run(sim, DOWNFIELD, 120);

    expect(returnerPosition(sim).y).toBeCloseTo(standingHeight, 1);
  });

  it('steps up onto a small step without snagging', async () => {
    const sim = await simulationOn([blockAcrossPath(2, 20, 0.25)]);
    const standingHeight = returnerPosition(sim).y;

    run(sim, DOWNFIELD, 120);

    const at = returnerPosition(sim);
    expect(at.z - START_Z).toBeGreaterThan(10);
    expect(at.y).toBeGreaterThan(standingHeight + 0.2);
    expect(at.y).toBeLessThan(standingHeight + 0.35);
  });

  it('is stopped by a wall too tall to step over', async () => {
    const sim = await simulationOn([blockAcrossPath(2, 1, 2)]);

    run(sim, DOWNFIELD, 120);

    expect(returnerPosition(sim).z - START_Z).toBeLessThan(2);
  });

  it('runs up a gentle slope', async () => {
    const angle = (15 * Math.PI) / 180;
    const length = 20;
    const ramp: TerrainBlock = {
      center: { x: 0, y: (Math.sin(angle) * length) / 2 - 0.4, z: START_Z + 2 + length / 2 },
      halfExtents: { x: 5, y: 0.5, z: length / 2 },
      pitch: -angle,
    };
    const sim = await simulationOn([ramp]);
    const standingHeight = returnerPosition(sim).y;

    run(sim, DOWNFIELD, 120);

    const at = returnerPosition(sim);
    expect(at.z - START_Z).toBeGreaterThan(9);
    expect(at.y).toBeGreaterThan(standingHeight + 1.5);
  });

  it('drops back down to the field after running off a raised platform', async () => {
    const sim = await simulationOn([
      blockAcrossPath(2, 0.5, 0.25),
      blockAcrossPath(2.5, 0.5, 0.5),
      blockAcrossPath(3, 4, 0.75),
    ]);
    const standingHeight = returnerPosition(sim).y;

    run(sim, DOWNFIELD, 180);

    const at = returnerPosition(sim);
    expect(at.z - START_Z).toBeGreaterThan(10);
    expect(at.y).toBeCloseTo(standingHeight, 1);
  });
});
