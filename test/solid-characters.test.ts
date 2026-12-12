import { describe, expect, it } from 'vitest';
import {
  createSimulation,
  DEFAULT_TUNING,
  IDLE_INTENT,
  yardLineZ,
  type ControlIntent,
  type Simulation,
  type SimulationEvent,
  type TerrainBlock,
  type Tuning,
  type WorldSnapshot,
} from '../src/simulation';
import { approachTheBall, headingToward, returnerOf, runUntil } from './support/catching';
import { createInMemoryBestReturnStore } from './support/in-memory-best-return-store';

/** Every character's capsule radius, and the height of its centre when standing on the flat field (lifted by the controller offset). */
const RADIUS = 0.35;
const STANDING_Y = 0.92;
/** How far two capsules may sink into each other before they count as overlapping. */
const OVERLAP_TOLERANCE = 0.02;
// A single Defender, on the one Lane down the middle.
const ONE_DEFENDER: Partial<Tuning> = { kickingTeamSize: 1, blockerCount: 0 };
const DEFENDER_START = { x: 0, z: yardLineZ(65) };
const DOWNFIELD: ControlIntent = { heading: 0, move: 1, sprint: false, juke: 'none' };

function defenderOf(snapshot: WorldSnapshot) {
  const body = snapshot.bodies.find((b) => b.id === 'defender-1');
  if (!body) throw new Error('no Defender in snapshot');
  return body;
}

/** Horizontal distance between the Returner's and the Defender's capsule centres. */
function separation(snapshot: WorldSnapshot) {
  const r = returnerOf(snapshot).position;
  const d = defenderOf(snapshot).position;
  return Math.hypot(r.x - d.x, r.z - d.z);
}

/**
 * Steps `steps` times, collecting events, and checks after each step that the capsules don't
 * overlap and both characters stay on the ground.
 */
function runSolid(
  sim: Simulation,
  control: (s: WorldSnapshot) => ControlIntent,
  steps: number,
  events: SimulationEvent[] = [],
) {
  for (let i = 0; i < steps; i++) {
    events.push(...sim.step(control(sim.snapshot())));
    const s = sim.snapshot();
    expect(separation(s)).toBeGreaterThan(2 * RADIUS - OVERLAP_TOLERANCE);
    expect(Math.abs(returnerOf(s).position.y - STANDING_Y)).toBeLessThan(0.03);
    expect(Math.abs(defenderOf(s).position.y - STANDING_Y)).toBeLessThan(0.03);
  }
}

describe('Solid characters', () => {
  it('after a Bump the Returner running at the recovering Defender is stopped by him', async () => {
    // A Defender jogging at 2 m/s into a Returner standing still: a light contact.
    const tuning: Partial<Tuning> = { ...ONE_DEFENDER, defenderSpeedBelowSprint: DEFAULT_TUNING.sprintSpeed - 2 };
    const sim = await createSimulation({ seed: 1, storage: createInMemoryBestReturnStore(), tuning });
    runUntil(sim, approachTheBall(), (s) => s.phase === 'carrying');
    runUntil(sim, () => IDLE_INTENT, (_s, events) => events.some((e) => e.type === 'bump'), 40);
    const r = returnerOf(sim.snapshot()).position;
    const d = defenderOf(sim.snapshot()).position;
    const side = { x: r.x - d.x, z: r.z - d.z };

    // Sprint straight at him for the whole recovery.
    const recoverySteps = Math.round(DEFAULT_TUNING.defenderBumpRecoverySeconds * 60);
    runSolid(
      sim,
      (s) => ({
        heading: headingToward(returnerOf(s).position, defenderOf(s).position),
        move: 1,
        sprint: true,
        juke: 'none',
      }),
      recoverySteps - 2,
    );

    // Still on his own side of the Defender, pressed up against him.
    const now = returnerOf(sim.snapshot()).position;
    const at = defenderOf(sim.snapshot()).position;
    expect((now.x - at.x) * side.x + (now.z - at.z) * side.z).toBeGreaterThan(0);
    expect(separation(sim.snapshot())).toBeLessThan(2 * RADIUS + 0.1);
  });

  it('a head-on Tackle is measured at the full closing speed, and the capsules meet without overlapping', async () => {
    for (const seed of [1, 4, 6]) {
      const sim = await createSimulation({ seed, storage: createInMemoryBestReturnStore(), tuning: ONE_DEFENDER });
      runUntil(sim, approachTheBall(), (s) => s.phase === 'carrying');
      const events: SimulationEvent[] = [];

      for (let i = 0; i < 600 && sim.snapshot().phase !== 'ended'; i++) runSolid(sim, () => DOWNFIELD, 1, events);

      // Running downfield into a Defender coming upfield at his slowest seeded top speed, nearly
      // head-on: at least 90% of the two speeds combined.
      const { runSpeed, sprintSpeed, defenderSpeedBelowSprint, kickingTeamProfile } = DEFAULT_TUNING;
      const slowestDefender = (sprintSpeed - defenderSpeedBelowSprint) * (kickingTeamProfile.speed.mean - kickingTeamProfile.speed.spread);
      const tackle = events.find((e) => e.type === 'tackle') as Extract<SimulationEvent, { type: 'tackle' }>;
      expect(tackle.contactSpeed).toBeGreaterThan(0.9 * (runSpeed + slowestDefender));
    }
  });

  it('the Returner passes between a standing Defender and a wall with a gap slightly wider than a body', async () => {
    const gap = 2 * RADIUS + 0.1;
    // A wall across the field, ending `gap` short of the Defender's capsule on his left (-x).
    const wallEdgeX = DEFENDER_START.x - RADIUS - gap;
    const wall: TerrainBlock = {
      center: { x: wallEdgeX - 5, y: 1, z: DEFENDER_START.z },
      halfExtents: { x: 5, y: 1, z: 0.5 },
    };
    const sim = await createSimulation({
      seed: 1,
      storage: createInMemoryBestReturnStore(),
      terrain: [wall],
      tuning: { ...ONE_DEFENDER, kickDelaySeconds: 20 },
    });
    const lane = { x: wallEdgeX + gap / 2, z: DEFENDER_START.z - 3 };
    // Get in line with the gap, then run straight downfield through it (the kick is still far off).
    runUntil(
      sim,
      (s) => {
        const me = returnerOf(s).position;
        return { heading: headingToward(me, lane), move: 1, sprint: true, juke: 'none' };
      },
      (s) => Math.hypot(returnerOf(s).position.x - lane.x, returnerOf(s).position.z - lane.z) < 0.1,
    );
    runSolid(sim, () => DOWNFIELD, 60);

    expect(returnerOf(sim.snapshot()).position.z).toBeGreaterThan(DEFENDER_START.z + 2);
    expect(sim.snapshot().phase).toBe('waiting-for-kick');
  });
  it('a Defender still pressed against the ball carrier once his Bump recovery ends wraps him up', async () => {
    // No contact is hard enough to Tackle and a Bump shoves nobody apart, so the two stay pressed together.
    const tuning: Partial<Tuning> = { ...ONE_DEFENDER, tackleThreshold: 100, bigHitThreshold: 200, bumpPushDistance: 0 };
    const sim = await createSimulation({ seed: 1, storage: createInMemoryBestReturnStore(), tuning });
    runUntil(sim, approachTheBall(), (s) => s.phase === 'carrying');
    const intoHim = (s: WorldSnapshot): ControlIntent => ({
      heading: headingToward(returnerOf(s).position, defenderOf(s).position),
      move: 0.3,
      sprint: false,
      juke: 'none',
    });
    const events = runUntil(sim, intoHim, (_s, e) => e.some((x) => x.type === 'bump'), 20);
    const bumpedAt = returnerOf(sim.snapshot()).position;

    events.push(...runUntil(sim, intoHim, (s) => s.phase === 'ended', DEFAULT_TUNING.defenderBumpRecoverySeconds + 0.5));

    const tackle = events.find((e) => e.type === 'tackle') as Extract<SimulationEvent, { type: 'tackle' }>;
    expect(tackle.contactSpeed).toBeLessThan(100);
    expect(events.some((e) => e.type === 'big-hit')).toBe(false);
    expect(Math.hypot(tackle.spot.x - bumpedAt.x, tackle.spot.z - bumpedAt.z)).toBeLessThan(1);
  });
});
