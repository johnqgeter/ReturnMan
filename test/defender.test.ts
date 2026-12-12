import { describe, expect, it } from 'vitest';
import {
  createSimulation,
  DEFAULT_TUNING,
  IDLE_INTENT,
  STEP_SECONDS,
  yardLineZ,
  YARD,
  type ControlIntent,
  type SimulationEvent,
  type Tuning,
  type WorldSnapshot,
} from '../src/simulation';
import { approachTheBall, headingToward, returnEnded, returnerOf, runUntil } from './support/catching';
import { createInMemoryBestReturnStore } from './support/in-memory-best-return-store';

const KICK_LINE_Z = yardLineZ(65);
const ONE_DEFENDER: Partial<Tuning> = {
  kickingTeamSize: 1,
  blockerCount: 0,
  kickingTeamProfile: { speed: { mean: 1, spread: 0 }, strength: { mean: 1, spread: 0 } },
};

async function newSimulation(seed = 1, tuning: Partial<Tuning> = {}) {
  // A single Defender with an exact top speed, so each test follows one known pursuer.
  return createSimulation({ seed, storage: createInMemoryBestReturnStore(), tuning: { ...ONE_DEFENDER, ...tuning } });
}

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

/** Sprints to a spot and stops there, facing downfield. */
function goTo(spot: { x: number; z: number }) {
  return (snapshot: WorldSnapshot): ControlIntent => {
    const me = returnerOf(snapshot).position;
    const left = Math.hypot(spot.x - me.x, spot.z - me.z);
    if (left < 0.05) return IDLE_INTENT;
    const sprintStep = DEFAULT_TUNING.sprintSpeed * STEP_SECONDS;
    return { heading: headingToward(me, spot), move: Math.min(1, left / sprintStep), sprint: true, juke: 'none' };
  };
}

const kicked = (_s: WorldSnapshot, events: readonly SimulationEvent[]) => events.some((e) => e.type === 'kick-launched');

/**
 * A chase of the ball carrier: a short kick down the middle, caught cleanly, leaves the Defender
 * coming at the Returner from well over 10 m away, with room behind the Returner to run.
 */
async function chaseAfterCatch(tuning: Partial<Tuning> = {}) {
  const sim = await newSimulation(1, {
    kickDistanceYards: { min: 40, max: 40 },
    kickHangTimeSeconds: { min: 3.5, max: 3.5 },
    kickLateralSpreadYards: 0,
    ...tuning,
  });
  runUntil(sim, approachTheBall(), (s) => s.phase === 'carrying');
  return sim;
}

/** Runs straight upfield, away from the oncoming Defender, at the given fraction of run speed. */
function straightUpfield(move: number, sprint: boolean) {
  return (): ControlIntent => ({ heading: Math.PI, move, sprint, juke: 'none' });
}

/** Runs straight downfield, into the oncoming Defender, at run speed. */
const straightDownfield = (): ControlIntent => ({ heading: 0, move: 1, sprint: false, juke: 'none' });

describe('Defender pursuit', () => {
  it('closes on a ball carrier who runs straight away at walking speed', async () => {
    const sim = await chaseAfterCatch();
    const headStart = separation(sim.snapshot());
    expect(headStart).toBeGreaterThan(10);

    // Walking: half run speed.
    runUntil(sim, straightUpfield(0.5, false), (s) => separation(s) < 1, 6);
  });

  it('cannot catch a ball carrier sprinting away with a head start', async () => {
    const sim = await chaseAfterCatch();
    const headStart = separation(sim.snapshot());

    let closest = headStart;
    // Three seconds: any longer and the Returner runs out the back of his end zone.
    for (let i = 0; i < 3 / STEP_SECONDS; i++) {
      sim.step(straightUpfield(1, true)());
      closest = Math.min(closest, separation(sim.snapshot()));
    }

    expect(closest).toBeGreaterThan(headStart - 0.5);
    // The gap grows by about the speed difference (2 m/s) every second.
    expect(separation(sim.snapshot())).toBeGreaterThan(headStart + 2);
  });
});

/**
 * The Defender's slowest and fastest single steps, in m/s, over the first 4 s of covering a kick
 * on the flat field: the landing spot stays out of his reach, so he runs flat out the whole time.
 */
async function defenderStepSpeeds(tuning: Partial<Tuning> = {}) {
  const sim = await newSimulation(1, tuning);
  runUntil(sim, () => IDLE_INTENT, kicked);
  const speeds: number[] = [];
  let from = defenderOf(sim.snapshot()).position;
  for (let i = 0; i < 4 / STEP_SECONDS; i++) {
    sim.step(IDLE_INTENT);
    const to = defenderOf(sim.snapshot()).position;
    speeds.push(Math.hypot(to.x - from.x, to.z - from.z) / STEP_SECONDS);
    from = to;
  }
  return { slowest: Math.min(...speeds), fastest: Math.max(...speeds) };
}

describe('Defender speed', () => {
  it("runs at 7.5 m/s, two below the Returner's sprint, on every step", async () => {
    const speeds = await defenderStepSpeeds();
    expect(speeds.slowest).toBeGreaterThan(7.45);
    expect(speeds.fastest).toBeLessThan(7.55);
  });

  it('runs at the tuned top speed on every step', async () => {
    const speeds = await defenderStepSpeeds({ defenderSpeedBelowSprint: 4 });
    // Within 1%: the controller's offset correction can trim a single step by a hair.
    expect(speeds.slowest).toBeGreaterThan(5.5 * 0.99);
    expect(speeds.fastest).toBeLessThan(5.5 * 1.01);
  });
});

/** Yaw about +y, with 0 facing downfield (+z) and positive turning toward +x. */
function yawOf(q: { x: number; y: number; z: number; w: number }): number {
  return Math.atan2(2 * (q.w * q.y + q.x * q.z), 1 - 2 * (q.y * q.y + q.x * q.x));
}

/** Smallest angle between two yaws, in degrees. */
function degreesBetween(a: number, b: number): number {
  const d = Math.abs(a - b) % (2 * Math.PI);
  return ((d > Math.PI ? 2 * Math.PI - d : d) * 180) / Math.PI;
}

/**
 * The fastest the Defender's facing and direction of travel change in one step, in degrees per
 * second, while chasing a Returner who cuts left and right every half second just ahead of him.
 */
async function defenderFastestTurn(tuning: Partial<Tuning> = {}) {
  const sim = await chaseAfterCatch(tuning);
  // Let the Defender close in, then cut back and forth across his path.
  runUntil(sim, () => IDLE_INTENT, (s) => separation(s) < 4, 6);
  let facing = yawOf(defenderOf(sim.snapshot()).rotation);
  let at = defenderOf(sim.snapshot()).position;
  let travel: number | null = null;
  let fastestFacing = 0;
  let fastestTravel = 0;
  for (let i = 0; i < 90; i++) {
    const cut = Math.floor(i / 30) % 2 === 0 ? Math.PI / 2 : -Math.PI / 2;
    sim.step({ heading: cut, move: 1, sprint: true, juke: 'none' });
    const now = defenderOf(sim.snapshot());
    const nowFacing = yawOf(now.rotation);
    fastestFacing = Math.max(fastestFacing, degreesBetween(facing, nowFacing) / STEP_SECONDS);
    facing = nowFacing;
    const moved = Math.hypot(now.position.x - at.x, now.position.z - at.z);
    if (moved > 0.05) {
      const nowTravel = Math.atan2(now.position.x - at.x, now.position.z - at.z);
      if (travel !== null) fastestTravel = Math.max(fastestTravel, degreesBetween(travel, nowTravel) / STEP_SECONDS);
      travel = nowTravel;
    } else {
      // A step without movement has no direction; compare only consecutive moving steps.
      travel = null;
    }
    at = now.position;
  }
  return { facing: fastestFacing, travel: fastestTravel };
}

describe('Defender turning', () => {
  it('turns no faster than 240 degrees a second when the Returner cuts', async () => {
    const turn = await defenderFastestTurn();
    expect(turn.facing).toBeLessThanOrEqual(240 + 1);
    expect(turn.travel).toBeLessThanOrEqual(240 + 1);
    // He does turn, at full rate, to follow the cuts.
    expect(turn.facing).toBeGreaterThan(200);
  });

  it('turns at the tuned rate', async () => {
    const turn = await defenderFastestTurn({ defenderTurnRateDegreesPerSecond: 90 });
    expect(turn.facing).toBeLessThanOrEqual(90 + 1);
    expect(turn.travel).toBeLessThanOrEqual(90 + 1);
    expect(turn.facing).toBeGreaterThan(80);
  });
});

describe('Defender release', () => {
  it('starts on the kick line and holds there until the ball is kicked, then runs at the Returner', async () => {
    const sim = await newSimulation();
    const start = defenderOf(sim.snapshot()).position;
    expect(start.z).toBeCloseTo(KICK_LINE_Z, 5);

    const beforeKick: { x: number; z: number }[] = [];
    runUntil(
      sim,
      (s) => {
        beforeKick.push(defenderOf(s).position);
        return IDLE_INTENT;
      },
      (_s, events) => events.some((e) => e.type === 'kick-launched'),
    );
    // Every step up to the kick began with the Defender still on its spot.
    expect(beforeKick.length).toBeGreaterThan(60);
    for (const at of beforeKick) {
      expect(at.x).toBeCloseTo(start.x, 5);
      expect(at.z).toBeCloseTo(start.z, 5);
    }

    for (let i = 0; i < 60; i++) sim.step(IDLE_INTENT);
    // One second after the kick it has run several metres toward the Returner (upfield, -z).
    expect(defenderOf(sim.snapshot()).position.z).toBeLessThan(KICK_LINE_Z - 5);
  });
});

async function caughtCleanly(seed: number, tuning: Partial<Tuning> = {}) {
  const sim = await newSimulation(seed, tuning);
  runUntil(sim, approachTheBall(), (s) => s.phase === 'carrying');
  return sim;
}

const contactWith = (type: 'bump' | 'tackle') => (_s: WorldSnapshot, events: readonly SimulationEvent[]) =>
  events.some((e) => e.type === type);

describe('Defender contact', () => {
  // A Defender jogging at 2 m/s into a Returner standing still: a light contact.
  const slowDefender: Partial<Tuning> = { defenderSpeedBelowSprint: DEFAULT_TUNING.sprintSpeed - 2 };

  it('light contact is a Bump: the Returner is pushed and the Return continues', async () => {
    for (const seed of [1, 2, 3]) {
      const sim = await caughtCleanly(seed, slowDefender);
      let beforeContact = returnerOf(sim.snapshot()).position;

      const events = runUntil(
        sim,
        (s) => {
          beforeContact = returnerOf(s).position;
          return IDLE_INTENT;
        },
        contactWith('bump'),
        40,
      );

      expect(events.map((e) => e.type)).toEqual(['bump']);
      expect(sim.snapshot().phase).toBe('carrying');
      // The Returner stood still, yet over the next moments the Bump shoves them away from the
      // Defender, which came from downfield.
      const defenderAtContact = defenderOf(sim.snapshot()).position;
      for (let i = 0; i < 30; i++) sim.step(IDLE_INTENT);
      const after = returnerOf(sim.snapshot()).position;
      const shove = Math.hypot(after.x - beforeContact.x, after.z - beforeContact.z);
      expect(shove).toBeGreaterThan(0.4);
      const away = (after.x - beforeContact.x) * (beforeContact.x - defenderAtContact.x) +
        (after.z - beforeContact.z) * (beforeContact.z - defenderAtContact.z);
      expect(away).toBeGreaterThan(0);
      expect(sim.snapshot().phase).toBe('carrying');
    }
  });

  it('after a Bump the Defender recovers briefly, then comes back for another contact', async () => {
    const sim = await caughtCleanly(1, slowDefender);
    runUntil(sim, () => IDLE_INTENT, contactWith('bump'), 40);
    const firstBumpStep = sim.snapshot().step;

    const events = runUntil(sim, () => IDLE_INTENT, contactWith('bump'), 10);

    expect(events.map((e) => e.type)).toEqual(['bump']);
    const secondsBetween = (sim.snapshot().step - firstBumpStep) * STEP_SECONDS;
    expect(secondsBetween).toBeGreaterThanOrEqual(DEFAULT_TUNING.defenderBumpRecoverySeconds);
    expect(sim.snapshot().phase).toBe('carrying');
  });
});

describe('Tackle', () => {
  it('strong contact with the ball carrier is a Tackle: the Return ends at that spot', async () => {
    for (const seed of [1, 2, 3]) {
      const sim = await caughtCleanly(seed);
      const possessionSpot = sim.snapshot().possessionSpot!;

      // Run straight downfield into the oncoming Defender: head-on, hard enough for a Big Hit.
      const events = runUntil(sim, straightDownfield, returnEnded);

      expect(events.map((e) => e.type)).toEqual(['tackle', 'big-hit', 'return-ended']);
      const tackle = events[0] as Extract<SimulationEvent, { type: 'tackle' }>;
      expect(tackle.contactSpeed).toBeGreaterThanOrEqual(DEFAULT_TUNING.tackleThreshold);
      const at = returnerOf(sim.snapshot()).position;
      expect(tackle.spot).toEqual({ x: expect.closeTo(at.x, 1), y: 0, z: expect.closeTo(at.z, 1) });
      const result = sim.snapshot().result!;
      expect(result.reason).toBe('tackle');
      expect(result.endSpot).toEqual(tackle.spot);
      // Return Yards measured from the catch spot to the Tackle spot.
      expect(result.returnYards).toBe(Math.round((tackle.spot.z - possessionSpot.z) / YARD));
      expect(result.returnYards).toBeGreaterThan(5);
      expect(sim.snapshot().phase).toBe('ended');
    }
  });

  it('before the catch even strong contact is only a Bump: only the ball carrier can be tackled', async () => {
    // A kick down the middle, so the Defender covers it straight down his Lane, into the
    // Returner standing there before the kick.
    const sim = await newSimulation(1, { kickDelaySeconds: 6, kickLateralSpreadYards: 0 });
    runUntil(sim, goTo({ x: 0, z: KICK_LINE_Z - 12 }), kicked);

    const events = runUntil(sim, () => IDLE_INTENT, contactWith('bump'), 6);

    const bump = events.find((e) => e.type === 'bump') as Extract<SimulationEvent, { type: 'bump' }>;
    expect(bump.contactSpeed).toBeGreaterThanOrEqual(DEFAULT_TUNING.tackleThreshold);
    expect(sim.snapshot().phase).toBe('ball-in-flight');
  });
});

describe('Next Return', () => {
  it('puts the Defender back on the kick line, waiting for the next kick', async () => {
    const sim = await caughtCleanly(1);
    const start = (await newSimulation(1)).snapshot().bodies.find((b) => b.id === 'defender-1')!.position;
    runUntil(sim, straightDownfield, returnEnded);

    sim.startNextReturn();
    sim.step(IDLE_INTENT);

    const at = defenderOf(sim.snapshot()).position;
    expect(at.x).toBeCloseTo(start.x, 5);
    expect(at.z).toBeCloseTo(start.z, 5);
    // No contact is left over from the last Return: the next one plays out as usual.
    const events = runUntil(sim, approachTheBall(), (s) => s.phase !== 'waiting-for-kick' && s.phase !== 'ball-in-flight');
    expect(events.map((e) => e.type)).toEqual(['kick-launched', 'caught']);
  });
});
