import { describe, expect, it } from 'vitest';
import {
  createSimulation,
  DEFAULT_TUNING,
  IDLE_INTENT,
  STEP_SECONDS,
  YARD,
  yardLineZ,
  type ControlIntent,
  type SimulationEvent,
  type Tuning,
  type WorldSnapshot,
} from '../src/simulation';
import { approachTheBall, ignoreTheBall, returnerOf, runToward, runUntil } from './support/catching';
import { createInMemoryBestReturnStore } from './support/in-memory-best-return-store';

const BLOCKERS = Array.from({ length: 10 }, (_, i) => `blocker-${i + 1}`);
/** Every Block a Hold. */
const ONLY_HOLDS: Partial<Tuning> = { blockShedOdds: 0, blockPancakeOdds: 0 };
const RUN_DOWNFIELD: ControlIntent = { heading: 0, move: 1, sprint: false, juke: 'none' };

async function newSimulation(seed = 1, tuning: Partial<Tuning> = {}) {
  return createSimulation({ seed, storage: createInMemoryBestReturnStore(), tuning });
}

function at(snapshot: WorldSnapshot, id: string) {
  const body = snapshot.bodies.find((b) => b.id === id);
  if (!body) throw new Error(`no ${id} in snapshot`);
  return body.position;
}

describe('Blocker formation', () => {
  it('is 10 Blockers: a front row of 6 on the 45 and a back row of 4 on the 30, left to right', async () => {
    const snapshot = (await newSimulation()).snapshot();
    const spacing = DEFAULT_TUNING.blockerSpacingYards * YARD;

    const rows = [BLOCKERS.slice(0, 6), BLOCKERS.slice(6)].map((row) => row.map((id) => at(snapshot, id)));
    for (const [row, yardLine] of [[rows[0]!, 45], [rows[1]!, 30]] as const) {
      for (const p of row) expect(p.z).toBeCloseTo(yardLineZ(yardLine), 5);
      for (let i = 1; i < row.length; i++) expect(row[i]!.x - row[i - 1]!.x).toBeCloseTo(spacing, 5);
      expect(row[0]!.x + row.at(-1)!.x).toBeCloseTo(0, 5);
    }
  });

  it('takes its size from tuning, and 0 Blockers leaves them all out', async () => {
    const none = (await newSimulation(1, { blockerCount: 0 })).snapshot();
    expect(none.bodies.some((b) => b.id.startsWith('blocker-'))).toBe(false);

    const sim = await newSimulation(1, { blockerCount: 8 });
    sim.step(IDLE_INTENT);
    const ids = sim.snapshot().bodies.map((b) => b.id).filter((id) => id.startsWith('blocker-'));
    expect(ids).toEqual(BLOCKERS.slice(0, 8));
    expect(sim.recording().at(-1)!.bodies.map((b) => b.id)).toEqual(expect.arrayContaining(BLOCKERS.slice(0, 8)));
  });
});

describe('Drop-back', () => {
  it('Blockers hold their spots until the kick, then drop straight back toward their own goal and set up', async () => {
    const sim = await newSimulation(1, { kickingTeamSize: 0 });
    const start = sim.snapshot();
    let previous = start;
    while (!sim.step(IDLE_INTENT).some((e) => e.type === 'kick-launched')) previous = sim.snapshot();
    for (const id of BLOCKERS) {
      expect(at(previous, id).x).toBeCloseTo(at(start, id).x, 5);
      expect(at(previous, id).z).toBeCloseTo(at(start, id).z, 5);
    }

    for (let i = 0; i < 4 / STEP_SECONDS; i++) {
      sim.step(IDLE_INTENT);
      const now = sim.snapshot();
      for (const id of BLOCKERS) expect(at(now, id).z).toBeLessThanOrEqual(at(previous, id).z + 1e-6);
      previous = now;
    }
    for (const id of BLOCKERS) {
      const set = at(previous, id);
      expect(set.x).toBeCloseTo(at(start, id).x, 3);
      expect(at(start, id).z - set.z).toBeCloseTo(DEFAULT_TUNING.blockerDropBackYards * YARD, 2);
    }
  });
});

type BlockEvent = Extract<SimulationEvent, { type: 'block' }>;
const blocksIn = (events: readonly SimulationEvent[]) => events.filter((e): e is BlockEvent => e.type === 'block');
const catchThenStand = () => {
  const approach = approachTheBall();
  return (s: WorldSnapshot) => (s.phase === 'carrying' ? IDLE_INTENT : approach(s));
};

describe('Blocker assignment', () => {
  it('each Blocker takes the nearest Defender nobody is blocking', async () => {
    // Defenders on three Lanes (-5, 0 and +5 yards) and the kicker; Blockers at -4 and +4 yards.
    const sim = await newSimulation(1, { ...ONLY_HOLDS, kickingTeamSize: 4, blockerCount: 2, kickLateralSpreadYards: 0 });

    const events = runUntil(sim, catchThenStand(), (_s, e) => blocksIn(e).length >= 2);

    expect(blocksIn(events).map(({ blocker, defender, outcome }) => [blocker, defender, outcome]).sort()).toEqual([
      ['blocker-1', 'defender-1', 'hold'],
      ['blocker-2', 'defender-3', 'hold'],
    ]);
  });

  it('never puts two Blockers on one Defender, nor one Blocker on two', async () => {
    for (const seed of [1, 2, 3]) {
      const sim = await newSimulation(seed);
      const approach = approachTheBall();
      const events: SimulationEvent[] = [];
      for (let i = 0; i < 20 / STEP_SECONDS && sim.snapshot().phase !== 'ended'; i++) {
        const s = sim.snapshot();
        events.push(...sim.step(s.phase === 'carrying' ? RUN_DOWNFIELD : approach(s)));
        const { blocks } = sim.snapshot();
        expect(new Set(blocks.map((b) => b.blocker)).size).toBe(blocks.length);
        expect(new Set(blocks.map((b) => b.defender)).size).toBe(blocks.length);
      }
      expect(blocksIn(events).length).toBeGreaterThan(3);
    }
  });
});

describe('Hold', () => {
  it('locks a Defender with his Blocker for the Hold, out of the chase, then he resumes pursuit', async () => {
    const sim = await newSimulation(1, { ...ONLY_HOLDS, kickingTeamSize: 1, blockerCount: 1 });
    const control = catchThenStand();
    runUntil(sim, control, (_s, e) => blocksIn(e).length > 0);
    const locked = sim.snapshot();
    expect(locked.blocks).toEqual([{ blocker: 'blocker-1', defender: 'defender-1', outcome: 'hold' }]);

    const holdSteps = Math.round(DEFAULT_TUNING.blockHoldSeconds / STEP_SECONDS);
    const during: SimulationEvent[] = [];
    for (let i = 0; i < holdSteps - 1; i++) during.push(...sim.step(control(sim.snapshot())));
    const held = sim.snapshot();
    for (const id of ['defender-1', 'blocker-1']) {
      expect(Math.hypot(at(held, id).x - at(locked, id).x, at(held, id).z - at(locked, id).z)).toBeLessThan(0.05);
    }
    expect(held.blocks).toHaveLength(1);
    expect(held.phase).toBe('carrying');
    expect(during.filter((e) => e.type !== 'caught')).toEqual([]);

    sim.step(IDLE_INTENT);
    const released = sim.snapshot();
    expect(released.blocks).toEqual([]);
    // Freed, he closes on the Returner; his Blocker can't take him again until his Hold recovery ends.
    const recovery: SimulationEvent[] = [];
    for (let i = 0; i < Math.round(DEFAULT_TUNING.blockerHoldRecoverySeconds / STEP_SECONDS) - 1; i++) {
      recovery.push(...sim.step(IDLE_INTENT));
    }
    const gap = (s: WorldSnapshot) => Math.hypot(at(s, 'defender-1').x - at(s, 'returner').x, at(s, 'defender-1').z - at(s, 'returner').z);
    expect(gap(sim.snapshot())).toBeLessThan(gap(released) - 1);
    expect(blocksIn(recovery)).toEqual([]);
  });
});

describe('Shed', () => {
  it('a Shed Defender struggles briefly, breaks free and resumes pursuit', async () => {
    const sim = await newSimulation(1, { kickingTeamSize: 1, blockerCount: 1, blockShedOdds: 1, blockPancakeOdds: 0 });
    const control = catchThenStand();
    runUntil(sim, control, (_s, e) => blocksIn(e).length > 0);
    expect(sim.snapshot().blocks).toEqual([{ blocker: 'blocker-1', defender: 'defender-1', outcome: 'shed' }]);

    const struggle: SimulationEvent[] = [];
    for (let i = 0; i < Math.round(DEFAULT_TUNING.blockShedSeconds / STEP_SECONDS); i++) {
      struggle.push(...sim.step(control(sim.snapshot())));
    }
    expect(struggle.filter((e) => e.type === 'shed')).toEqual([{ type: 'shed', blocker: 'blocker-1', defender: 'defender-1' }]);
    expect(sim.snapshot().blocks).toEqual([]);
    expect(DEFAULT_TUNING.blockShedSeconds).toBeLessThan(DEFAULT_TUNING.blockHoldSeconds);

    const after = runUntil(sim, control, (s) => s.phase === 'ended', 20);
    expect(after.some((e) => e.type === 'tackle')).toBe(true);
  });
});

describe('Re-blocking', () => {
  it('a Defender who Sheds the front-row Blocker is picked up by the back-row Blocker', async () => {
    // One Blocker in each row, both in the middle of the field; every Block a Shed.
    const sim = await newSimulation(1, { kickingTeamSize: 1, blockerCount: 2, blockerFrontRowSize: 1, blockShedOdds: 1, blockPancakeOdds: 0 });

    const events = runUntil(sim, catchThenStand(), (_s, e) => blocksIn(e).length >= 2);

    expect(blocksIn(events).map(({ blocker, defender }) => [blocker, defender])).toEqual([
      ['blocker-1', 'defender-1'],
      ['blocker-2', 'defender-1'],
    ]);
  });

  it('a Shed Blocker cannot Block anyone for the recovery, then can again', async () => {
    // A slow Defender, so his Blocker can catch him again once recovered.
    const slow = { speed: { mean: 0.5, spread: 0 }, strength: { mean: 1, spread: 0 } };
    const sim = await newSimulation(1, { kickingTeamSize: 1, blockerCount: 1, blockShedOdds: 1, blockPancakeOdds: 0, kickingTeamProfile: slow });
    const control = catchThenStand();
    // Each Block and Shed with the step it came on, up to his second Block.
    const timeline: { type: string; step: number }[] = [];
    while (timeline.filter((e) => e.type === 'block').length < 2 && sim.snapshot().phase !== 'ended') {
      for (const { type } of sim.step(control(sim.snapshot()))) {
        if (type === 'block' || type === 'shed') timeline.push({ type, step: sim.snapshot().step });
      }
    }

    expect(timeline.map((e) => e.type)).toEqual(['block', 'shed', 'block']);
    // The ticket's 1.5 s recovery.
    expect(timeline[2]!.step - timeline[1]!.step).toBeGreaterThanOrEqual(1.5 / STEP_SECONDS);
  });
});

const PARTS = ['head', 'torso', 'pelvis', 'upper-arm-left', 'lower-arm-left', 'hand-left', 'upper-arm-right', 'lower-arm-right',
  'hand-right', 'upper-leg-left', 'lower-leg-left', 'foot-left', 'upper-leg-right', 'lower-leg-right', 'foot-right'];
const ragdollIds = (ids: readonly string[]) => ids.filter((id) => id.includes('/')).sort();

describe('Pancake', () => {
  it('knocks the Defender flat as a ragdoll, out of the Return, never a Big Hit, until the next Return', async () => {
    const sim = await newSimulation(1, { kickingTeamSize: 1, blockerCount: 1, blockPancakeOdds: 1 });
    const control = catchThenStand();
    const events = runUntil(sim, control, (_s, e) => blocksIn(e).length > 0);
    expect(events.slice(-2)).toEqual([
      { type: 'block', blocker: 'blocker-1', defender: 'defender-1', outcome: 'pancake' },
      { type: 'pancake', blocker: 'blocker-1', defender: 'defender-1' },
    ]);
    const parts = PARTS.map((part) => `defender-1/${part}`).sort();
    expect(ragdollIds(sim.snapshot().bodies.map((b) => b.id))).toEqual(parts);
    expect(sim.snapshot().blocks).toEqual([]);

    // He never gets up: his capsule stays where he went down and the Return plays on without him.
    const down = at(sim.snapshot(), 'defender-1');
    const until = sim.snapshot().step + 5 / STEP_SECONDS;
    const later = runUntil(sim, control, (s) => s.phase === 'ended' || s.step >= until);
    expect(at(sim.snapshot(), 'defender-1')).toEqual(down);
    expect(later.filter((e) => ['tackle', 'big-hit', 'bump', 'block', 'recovery'].includes(e.type))).toEqual([]);
    expect(sim.snapshot().result).toBeNull();
    expect(ragdollIds(sim.recording().at(-1)!.bodies.map((b) => b.id))).toEqual(parts);

    sim.startNextReturn();
    sim.step(IDLE_INTENT);
    expect(ragdollIds(sim.snapshot().bodies.map((b) => b.id))).toEqual([]);
    // Back on his feet, he covers the next kick.
    const next = runUntil(sim, () => IDLE_INTENT, (s) => s.landingMarker !== null);
    const start = at(sim.snapshot(), 'defender-1');
    sim.step(IDLE_INTENT);
    expect(at(sim.snapshot(), 'defender-1').z).toBeLessThan(start.z);
    expect(next.some((e) => e.type === 'pancake')).toBe(false);
  });
});

/** How the Blocks of `returns` seeded 11-on-11 Returns ended, as fractions of all Blocks. */
async function outcomeFrequencies(tuning: Partial<Tuning>, returns: number) {
  const sim = await newSimulation(1, tuning);
  const outcomes: string[] = [];
  for (let r = 0; r < returns; r++) {
    const approach = approachTheBall();
    while (sim.snapshot().phase !== 'ended') {
      const s = sim.snapshot();
      outcomes.push(...blocksIn(sim.step(s.phase === 'carrying' ? RUN_DOWNFIELD : approach(s))).map((b) => b.outcome));
    }
    sim.startNextReturn();
  }
  const share = (outcome: string) => outcomes.filter((o) => o === outcome).length / outcomes.length;
  return { blocks: outcomes.length, hold: share('hold'), shed: share('shed'), pancake: share('pancake') };
}

/** Every player equally strong, so each Block's odds are the base odds. */
const EVEN = { speed: { mean: 1, spread: 0.05 }, strength: { mean: 1, spread: 0 } };

describe('Block outcomes', () => {
  it('over many seeded Blocks, Holds, Sheds and Pancakes come up at the tuned odds', async () => {
    const f = await outcomeFrequencies({ kickingTeamProfile: EVEN, returnTeamProfile: EVEN }, 40);
    const { blockShedOdds, blockPancakeOdds } = DEFAULT_TUNING;
    // Within about three standard deviations of the binomial count.
    const within = (share: number, odds: number) => expect(Math.abs(share - odds)).toBeLessThan(3 * Math.sqrt((odds * (1 - odds)) / f.blocks));
    expect(f.blocks).toBeGreaterThan(250);
    within(f.shed, blockShedOdds);
    within(f.pancake, blockPancakeOdds);
    within(f.hold, 1 - blockShedOdds - blockPancakeOdds);
  }, 30_000);

  it('stronger Defenders Shed more and are Pancaked less', async () => {
    const against = (strength: number) =>
      outcomeFrequencies({ kickingTeamProfile: { ...EVEN, strength: { mean: strength, spread: 0 } }, returnTeamProfile: EVEN }, 20);
    const strong = await against(1.4);
    const weak = await against(0.7);

    expect(strong.shed).toBeGreaterThan(weak.shed + 0.2);
    expect(strong.pancake).toBeLessThan(weak.pancake);
  }, 30_000);
});

describe('Blockers and the Returner', () => {
  it('the Returner cannot run through his own Blocker, and touching him is no contact', async () => {
    // One Blocker in the middle of the 45; the kick is still far off.
    const sim = await newSimulation(1, { kickingTeamSize: 0, blockerCount: 1, kickDelaySeconds: 20 });
    const blocker = at(sim.snapshot(), 'blocker-1');
    const run = runToward(blocker);
    const gap = () => Math.hypot(returnerOf(sim.snapshot()).position.x - blocker.x, returnerOf(sim.snapshot()).position.z - blocker.z);

    const events = runUntil(sim, run, () => gap() < 2 * 0.35 + 0.1);
    // Then keep sprinting straight into him for a third of a second.
    for (let i = 0; i < 20; i++) {
      events.push(...sim.step(run(sim.snapshot())));
      expect(gap()).toBeGreaterThan(2 * 0.35 - 0.02);
    }

    expect(returnerOf(sim.snapshot()).position.z).toBeLessThan(blocker.z);
    expect(gap()).toBeLessThan(2 * 0.35 + 0.1);
    expect(events).toEqual([]);
  });

  it('a Blocker never recovers a Loose Ball, even one at his feet', async () => {
    // The kick comes down on the 10, mid-field: right where the lone Blocker sets up.
    const sim = await newSimulation(1, {
      kickingTeamSize: 0,
      blockerCount: 1,
      blockerFrontRowYardLine: 25,
      kickDistanceYards: { min: 55, max: 55 },
      kickLateralSpreadYards: 0,
    });

    const events = runUntil(sim, ignoreTheBall, (s) => s.phase === 'ended');

    const landing = sim.snapshot().landingMarker!;
    const blocker = at(sim.snapshot(), 'blocker-1');
    expect(Math.hypot(landing.x - blocker.x, landing.z - blocker.z)).toBeLessThan(1);
    expect(events.filter((e) => e.type === 'recovery')).toEqual([]);
    expect(sim.snapshot().result!.reason).toBe('muff');
  });
});

describe('Lead Block', () => {
  const catchThenRun = () => {
    const approach = approachTheBall();
    return (s: WorldSnapshot) => (s.phase === 'carrying' ? RUN_DOWNFIELD : approach(s));
  };

  it('with nobody to Block, a Blocker runs ahead of the Returner once he has the ball', async () => {
    const sim = await newSimulation(1, { kickingTeamSize: 0, blockerCount: 1 });
    const control = catchThenRun();
    runUntil(sim, control, (s) => s.phase === 'carrying');
    for (let i = 0; i < 4 / STEP_SECONDS; i++) sim.step(control(sim.snapshot()));

    const returner = returnerOf(sim.snapshot()).position;
    const blocker = at(sim.snapshot(), 'blocker-1');
    expect(blocker.z).toBeGreaterThan(returner.z);
    expect(Math.hypot(blocker.x - returner.x, blocker.z - returner.z)).toBeLessThanOrEqual(DEFAULT_TUNING.blockerLeadYards * YARD + 0.1);
  });

  it('a Blocker with nobody in range meets the Defender coming at the Returner ahead of him and Blocks him', async () => {
    // Two Blockers set up 4 yards either side of the middle, off the lone Defender's line to the
    // Returner, and never in range on their own.
    const sim = await newSimulation(1, { ...ONLY_HOLDS, kickingTeamSize: 1, blockerCount: 2, blockerEngageYards: 0, kickLateralSpreadYards: 0 });

    const events = runUntil(sim, catchThenStand(), (_s, e) => blocksIn(e).length > 0 || e.some((x) => x.type === 'tackle'));

    expect(blocksIn(events)).toHaveLength(1);
    const { blocker, defender } = blocksIn(events)[0]!;
    expect(defender).toBe('defender-1');
    const returner = returnerOf(sim.snapshot()).position;
    const blockedAt = at(sim.snapshot(), blocker);
    expect(blockedAt.z).toBeGreaterThan(returner.z);
    expect(Math.hypot(blockedAt.x - returner.x, blockedAt.z - returner.z)).toBeLessThanOrEqual(DEFAULT_TUNING.blockerLeadYards * YARD + 1);
  });

  it('a Returner running straight downfield is not held up by his own lead Blockers', async () => {
    const sim = await newSimulation(1, { kickingTeamSize: 0 });
    const control = catchThenRun();
    runUntil(sim, control, (s) => s.phase === 'carrying');
    const start = returnerOf(sim.snapshot()).position.z;
    const seconds = 4;
    for (let i = 0; i < seconds / STEP_SECONDS; i++) sim.step(control(sim.snapshot()));

    expect(returnerOf(sim.snapshot()).position.z - start).toBeGreaterThan(0.9 * DEFAULT_TUNING.runSpeed * seconds);
  });
});

describe('Determinism', () => {
  it('the same seed and inputs give the same 11-on-11 Return, Blocks included', async () => {
    const play = async () => {
      const sim = await newSimulation(4);
      const approach = approachTheBall();
      const events = runUntil(sim, (s) => (s.phase === 'carrying' ? RUN_DOWNFIELD : approach(s)), (s) => s.phase === 'ended', 30);
      return { events, snapshot: sim.snapshot() };
    };

    const first = await play();
    expect(blocksIn(first.events).length).toBeGreaterThan(0);
    expect(await play()).toEqual(first);
  });

  it('adding Blockers changes neither a seed’s kick nor its Defenders’ Ratings', async () => {
    const kickAndDefenders = async (blockerCount: number) => {
      const sim = await newSimulation(7, { blockerCount, kickingTeamSize: 1 });
      runUntil(sim, () => IDLE_INTENT, (s) => s.landingMarker !== null);
      // Before any Blocker reaches him, the lone Defender runs at his Rating's top speed.
      const before = at(sim.snapshot(), 'defender-1');
      sim.step(IDLE_INTENT);
      sim.step(IDLE_INTENT);
      return { landing: sim.snapshot().landingMarker, run: at(sim.snapshot(), 'defender-1').z - before.z };
    };

    expect(await kickAndDefenders(10)).toEqual(await kickAndDefenders(0));
  });
});
