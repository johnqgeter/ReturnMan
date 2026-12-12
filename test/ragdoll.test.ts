import { describe, expect, it } from 'vitest';
import {
  createSimulation,
  type ControlIntent,
  type SimulationEvent,
  type Tuning,
  type WorldSnapshot,
} from '../src/simulation';
import { approachTheBall, returnEnded, runUntil } from './support/catching';
import { createInMemoryBestReturnStore } from './support/in-memory-best-return-store';

/** The proxy ragdoll's parts (ADR 0003); each part's stable ID is `<character>/<part>`. */
const PARTS = [
  'head',
  'torso',
  'pelvis',
  'upper-arm-left',
  'lower-arm-left',
  'upper-arm-right',
  'lower-arm-right',
  'upper-leg-left',
  'lower-leg-left',
  'upper-leg-right',
  'lower-leg-right',
  'hand-left',
  'hand-right',
  'foot-left',
  'foot-right',
];
const partIds = (character: string) => PARTS.map((part) => `${character}/${part}`).sort();
const RAGDOLL_IDS = [...partIds('returner'), ...partIds('defender-1')].sort();

// A single Defender, so the Tackle comes head-on from a known character.
const ONE_DEFENDER: Partial<Tuning> = { kickingTeamSize: 1, blockerCount: 0 };

const runDownfield = (): ControlIntent => ({ heading: 0, move: 1, sprint: false, juke: 'none' });

/** Catches the seeded kick cleanly, then runs straight downfield into the oncoming Defender. */
async function tackled(seed = 1, tuning: Partial<Tuning> = {}) {
  const sim = await createSimulation({ seed, storage: createInMemoryBestReturnStore(), tuning: { ...ONE_DEFENDER, ...tuning } });
  runUntil(sim, approachTheBall(), (s) => s.phase === 'carrying');
  const events = runUntil(sim, runDownfield, returnEnded);
  const tackle = events.find((e) => e.type === 'tackle') as Extract<SimulationEvent, { type: 'tackle' }>;
  if (!tackle) throw new Error('the Return did not end in a Tackle');
  return { sim, tackle };
}

function ragdollIds(bodies: WorldSnapshot['bodies']) {
  return bodies.map((b) => b.id).filter((id) => id.includes('/')).sort();
}

function part(snapshot: WorldSnapshot, id: string) {
  const body = snapshot.bodies.find((b) => b.id === id);
  if (!body) throw new Error(`no ${id} in snapshot`);
  return body;
}

describe('Ragdolls on Tackle', () => {
  it('before any Tackle there are no ragdoll parts', async () => {
    const sim = await createSimulation({ seed: 1, storage: createInMemoryBestReturnStore(), tuning: ONE_DEFENDER });
    runUntil(sim, approachTheBall(), (s) => s.phase === 'carrying');

    expect(ragdollIds(sim.snapshot().bodies)).toEqual([]);
  });

  it('after a Tackle the snapshot and the recorded buffer hold every ragdoll part of both characters by stable ID', async () => {
    const { sim } = await tackled();

    expect(PARTS.length).toBeGreaterThanOrEqual(12);
    expect(PARTS.length).toBeLessThanOrEqual(15);
    const snapshot = sim.snapshot();
    expect(ragdollIds(snapshot.bodies)).toEqual(RAGDOLL_IDS);
    const latest = sim.recording().at(-1)!;
    expect(latest.step).toBe(snapshot.step);
    expect(ragdollIds(latest.bodies)).toEqual(RAGDOLL_IDS);
    expect(latest.bodies).toEqual(snapshot.bodies);
  });

  it('the ragdolls fall under physics and settle on the ground without flying apart', async () => {
    for (const seed of [1, 2, 3]) {
      const { sim, tackle } = await tackled(seed);
      const atTackle = sim.snapshot();

      for (let i = 0; i < 300; i++) sim.step(runDownfield());

      const settled = sim.snapshot();
      for (const character of ['returner', 'defender-1']) {
        // Standing at the Tackle, lying down five seconds later.
        expect(part(atTackle, `${character}/torso`).position.y).toBeGreaterThan(1.1);
        expect(part(settled, `${character}/torso`).position.y).toBeLessThan(0.45);
        expect(part(settled, `${character}/head`).position.y).toBeLessThan(0.45);
      }
      for (const id of RAGDOLL_IDS) {
        const before = part(atTackle, id).position;
        const after = part(settled, id).position;
        expect(Math.hypot(after.x - before.x, after.y - before.y, after.z - before.z)).toBeGreaterThan(0.01);
        // Every part stays in one piece near the Tackle spot, on (not through) the ground.
        expect(Number.isFinite(after.x + after.y + after.z)).toBe(true);
        expect(Math.hypot(after.x - tackle.spot.x, after.z - tackle.spot.z)).toBeLessThan(5);
        expect(after.y).toBeGreaterThan(-0.05);
        expect(after.y).toBeLessThan(1);
      }
      // The ragdolls lie still once settled.
      const before = sim.snapshot();
      sim.step(runDownfield());
      for (const id of RAGDOLL_IDS) {
        const a = part(before, id).position;
        const b = part(sim.snapshot(), id).position;
        expect(Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z)).toBeLessThan(0.01);
      }
    }
  });

  it('the next Return takes the ragdolls away and gives both characters their capsules back', async () => {
    const { sim } = await tackled();
    for (let i = 0; i < 60; i++) sim.step(runDownfield());

    sim.startNextReturn();
    sim.step(runDownfield());

    expect(ragdollIds(sim.snapshot().bodies)).toEqual([]);
    expect(ragdollIds(sim.recording().at(-1)!.bodies)).toEqual([]);
    expect(sim.snapshot().bodies.map((b) => b.id).sort()).toEqual(['ball', 'defender-1', 'returner']);
    // The next Return plays out as usual, down to another Tackle and fresh ragdolls.
    runUntil(sim, approachTheBall(), (s) => s.phase === 'carrying');
    const events = runUntil(sim, runDownfield, returnEnded);
    expect(events.map((e) => e.type)).toEqual(['tackle', 'big-hit', 'return-ended']);
    expect(ragdollIds(sim.snapshot().bodies)).toEqual(RAGDOLL_IDS);
  });

  it('the recorder stays bounded with the ragdolls in it, each part under its ID from the Tackle on', async () => {
    const { sim } = await tackled(2, { recorderSeconds: 0.5 });
    const tackleStep = sim.snapshot().step;

    for (let i = 0; i < 15; i++) sim.step(runDownfield());

    const frames = sim.recording();
    expect(frames).toHaveLength(30);
    expect(frames.at(-1)!.step).toBe(tackleStep + 15);
    for (const frame of frames) {
      const ids = ragdollIds(frame.bodies);
      expect(ids).toEqual(frame.step >= tackleStep ? RAGDOLL_IDS : []);
    }
    expect(frames.at(-1)!.bodies).toEqual(sim.snapshot().bodies);
  });

  it('the same seed and inputs give the same Tackle and the same fall', async () => {
    const play = async () => {
      const { sim } = await tackled(3);
      const snapshots = [];
      for (let i = 0; i < 90; i++) {
        sim.step(runDownfield());
        snapshots.push(sim.snapshot());
      }
      return snapshots;
    };

    expect(await play()).toEqual(await play());
  });

  it('the tackled Returner keeps the ball and takes it down with them', async () => {
    const { sim } = await tackled();

    for (let i = 0; i < 180; i++) sim.step(runDownfield());

    const { ball } = sim.snapshot();
    expect(ball.state).toBe('held');
    const torso = part(sim.snapshot(), 'returner/torso').position;
    expect(Math.hypot(ball.position.x - torso.x, ball.position.y - torso.y, ball.position.z - torso.z)).toBeLessThan(0.5);
    expect(ball.position.y).toBeLessThan(0.6);
  });

  it('the Returner is knocked back along the hit and the Defender carries forward onto them', async () => {
    for (const seed of [1, 2, 3]) {
      const { sim } = await tackled(seed);
      const start = sim.snapshot();
      // The Defender came from downfield (+z) at the Returner running downfield.
      const returnerStart = part(start, 'returner/torso').position;
      const defenderStart = part(start, 'defender-1/torso').position;

      for (let i = 0; i < 60; i++) sim.step(runDownfield());

      const end = sim.snapshot();
      expect(part(end, 'returner/torso').position.z).toBeLessThan(returnerStart.z);
      expect(part(end, 'defender-1/torso').position.z).toBeLessThan(defenderStart.z);
    }
  });
});
