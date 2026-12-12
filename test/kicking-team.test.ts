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
import { approachTheBall, returnEnded, returnerOf, runUntil } from './support/catching';
import { createInMemoryBestReturnStore } from './support/in-memory-best-return-store';

const KICK_LINE_Z = yardLineZ(65);
const LANE_DEFENDERS = Array.from({ length: 10 }, (_, i) => `defender-${i + 1}`);
const KICKING_TEAM = [...LANE_DEFENDERS, 'kicker'];
const runDownfield = (): ControlIntent => ({ heading: 0, move: 1, sprint: false, juke: 'none' });
const kicked = (_s: WorldSnapshot, events: readonly SimulationEvent[]) => events.some((e) => e.type === 'kick-launched');

// The Kicking Team's own behaviour, with no Blockers in its way.
async function newSimulation(seed = 1, tuning: Partial<Tuning> = {}) {
  return createSimulation({ seed, storage: createInMemoryBestReturnStore(), tuning: { blockerCount: 0, ...tuning } });
}

function at(snapshot: WorldSnapshot, id: string) {
  const body = snapshot.bodies.find((b) => b.id === id);
  if (!body) throw new Error(`no ${id} in snapshot`);
  return body.position;
}

/** Each Defender's position every step, from the kick for `seconds`, with the Returner standing still. */
function trackAfterKick(sim: Awaited<ReturnType<typeof newSimulation>>, seconds: number) {
  runUntil(sim, () => IDLE_INTENT, kicked);
  const tracks = new Map(KICKING_TEAM.map((id) => [id, [at(sim.snapshot(), id)]]));
  for (let i = 0; i < seconds / STEP_SECONDS; i++) {
    sim.step(IDLE_INTENT);
    for (const id of KICKING_TEAM) tracks.get(id)!.push(at(sim.snapshot(), id));
  }
  return tracks;
}

describe('Kicking Team roster', () => {
  it('is 10 Defenders on their Lanes across the kick line, left to right, and the kicker behind the tee', async () => {
    const sim = await newSimulation();
    const snapshot = sim.snapshot();

    expect(snapshot.bodies.map((b) => b.id).sort()).toEqual(['ball', 'returner', ...KICKING_TEAM].sort());
    const lanes = LANE_DEFENDERS.map((id) => at(snapshot, id));
    for (const p of lanes) expect(p.z).toBeCloseTo(KICK_LINE_Z, 5);
    for (let i = 1; i < lanes.length; i++) {
      expect(lanes[i]!.x - lanes[i - 1]!.x).toBeCloseTo(DEFAULT_TUNING.laneSpacingYards * YARD, 5);
    }
    expect(lanes[0]!.x + lanes[9]!.x).toBeCloseTo(0, 5);
    const kicker = at(snapshot, 'kicker');
    expect(kicker.x).toBeCloseTo(0, 5);
    expect(kicker.z).toBeGreaterThan(KICK_LINE_Z);
  });

  it('takes its size from tuning, and a Kicking Team of 0 leaves every Defender out', async () => {
    const one = await newSimulation(1, { kickingTeamSize: 1 });
    expect(one.snapshot().bodies.map((b) => b.id).sort()).toEqual(['ball', 'defender-1', 'returner']);

    const none = await newSimulation(1, { kickingTeamSize: 0 });
    expect(none.snapshot().bodies.map((b) => b.id).sort()).toEqual(['ball', 'returner']);
  });
});

describe('Lanes', () => {
  it('far from the landing spot a Defender runs down his Lane, drifting toward it more and more', async () => {
    for (const seed of [1, 2, 3]) {
      const sim = await newSimulation(seed);
      const tracks = trackAfterKick(sim, 3);
      const landing = sim.snapshot().landingMarker!;

      for (const id of LANE_DEFENDERS) {
        const track = tracks.get(id)!;
        const start = track[0]!;
        // A second in: well down the field, still within a metre of his Lane.
        const oneSecond = track[60]!;
        expect(start.z - oneSecond.z).toBeGreaterThan(5);
        expect(Math.abs(oneSecond.x - start.x)).toBeLessThan(1);
        // Sideways drift, when there is any to make, is toward the landing spot and speeds up.
        const drift = (from: number, to: number) => (track[to]!.x - track[from]!.x) * Math.sign(landing.x - start.x);
        if (Math.abs(landing.x - start.x) > 5) {
          expect(drift(60, 120)).toBeGreaterThan(drift(0, 60));
          expect(drift(120, 180)).toBeGreaterThan(drift(60, 120));
          expect(drift(0, 60)).toBeGreaterThanOrEqual(0);
        }
      }
    }
  });

  it('within the convergence distance a Defender pursues the ball carrier head-on', async () => {
    const sim = await newSimulation(1);
    runUntil(sim, approachTheBall(), (s) => s.phase === 'carrying');
    const near = DEFAULT_TUNING.convergeDistanceYards * YARD;

    let checked = 0;
    for (let i = 0; i < 300 && sim.snapshot().phase === 'carrying'; i++) {
      const before = sim.snapshot();
      sim.step(IDLE_INTENT);
      const after = sim.snapshot();
      if (after.phase !== 'carrying') break;
      const r = returnerOf(before).position;
      for (const id of LANE_DEFENDERS) {
        const from = at(before, id);
        const to = at(after, id);
        const distance = Math.hypot(r.x - from.x, r.z - from.z);
        const moved = Math.hypot(to.x - from.x, to.z - from.z);
        // Well inside the convergence distance, past the turn, and running freely.
        if (distance > near / 2 || distance < 3 || moved < 0.1) continue;
        const cos = ((to.x - from.x) * (r.x - from.x) + (to.z - from.z) * (r.z - from.z)) / (moved * distance);
        expect(cos).toBeGreaterThan(Math.cos((20 * Math.PI) / 180));
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(20);
  });
});

describe('Kicker', () => {
  it('trails every other Defender while the kick is in the air, then still comes upfield', async () => {
    for (const seed of [1, 2, 3]) {
      const sim = await newSimulation(seed);
      const tracks = trackAfterKick(sim, 3.5);
      const kicker = tracks.get('kicker')!;

      for (let step = 30; step < kicker.length; step += 30) {
        for (const id of LANE_DEFENDERS) expect(kicker[step]!.z).toBeGreaterThan(tracks.get(id)![step]!.z + 2);
      }
      expect(kicker[0]!.z - kicker.at(-1)!.z).toBeGreaterThan(10);
    }
  });
});

describe('Tackle by a Kicking Team', () => {
  it('the first Tackle ends the Return: only the tackler and the Returner go limp, and the rest stop', async () => {
    for (const seed of [1, 2, 3]) {
      const sim = await newSimulation(seed);
      runUntil(sim, approachTheBall(), (s) => s.phase === 'carrying');

      const events = runUntil(sim, runDownfield, returnEnded);

      expect(events.filter((e) => e.type === 'tackle')).toHaveLength(1);
      const limp = new Set(sim.snapshot().bodies.filter((b) => b.id.includes('/')).map((b) => b.id.split('/')[0]));
      expect(limp.size).toBe(2);
      expect(limp.has('returner')).toBe(true);
      const tackler = [...limp].find((id) => id !== 'returner')!;
      expect(KICKING_TEAM).toContain(tackler);

      const standing = KICKING_TEAM.filter((id) => id !== tackler);
      const before = sim.snapshot();
      const later: SimulationEvent[] = [];
      for (let i = 0; i < 60; i++) later.push(...sim.step(runDownfield()));
      expect(later.filter((e) => e.type === 'tackle' || e.type === 'bump')).toEqual([]);
      for (const id of standing) {
        const a = at(before, id);
        const b = at(sim.snapshot(), id);
        // They pull up within a step: no more than a step's run from where the Tackle found them.
        expect(Math.hypot(b.x - a.x, b.z - a.z)).toBeLessThan(0.2);
      }
    }
  });
});

/** The fastest each Defender runs on any step in the first 3 s after the kick. */
async function topSpeeds(seed: number, tuning: Partial<Tuning> = {}) {
  const tracks = trackAfterKick(await newSimulation(seed, tuning), 3);
  return LANE_DEFENDERS.map((id) => {
    const track = tracks.get(id)!;
    let fastest = 0;
    for (let i = 1; i < track.length; i++) {
      fastest = Math.max(fastest, Math.hypot(track[i]!.x - track[i - 1]!.x, track[i]!.z - track[i - 1]!.z) / STEP_SECONDS);
    }
    return fastest;
  });
}

describe('Ratings', () => {
  // Top speed before Ratings, as a Rating of exactly 1 would give it.
  const baseSpeed = DEFAULT_TUNING.sprintSpeed - DEFAULT_TUNING.defenderSpeedBelowSprint;
  const profileMean = DEFAULT_TUNING.kickingTeamProfile.speed.mean;

  it('a speed Rating scales a Defender’s top speed', async () => {
    const profile = { speed: { mean: 1.2, spread: 0 }, strength: { mean: 1, spread: 0 } };
    for (const speed of await topSpeeds(1, { kickingTeamProfile: profile })) {
      expect(speed).toBeCloseTo(baseSpeed * 1.2, 1);
    }
  });

  it('the default Team Profile gives every Defender a slightly different, seeded top speed', async () => {
    const speeds = await topSpeeds(1);
    const spread = DEFAULT_TUNING.kickingTeamProfile.speed.spread;
    for (const speed of speeds) {
      expect(speed).toBeGreaterThan(baseSpeed * (profileMean - spread) - 0.05);
      expect(speed).toBeLessThan(baseSpeed * (profileMean + spread) + 0.05);
    }
    expect(new Set(speeds.map((s) => s.toFixed(2))).size).toBeGreaterThan(5);
    expect(await topSpeeds(1)).toEqual(speeds);
    expect(await topSpeeds(2)).not.toEqual(speeds);
  });
});

describe('Determinism', () => {
  it('the same seed and inputs give the same Return with a full Kicking Team', async () => {
    const play = async () => {
      const sim = await newSimulation(4);
      const events = runUntil(sim, (s) => (s.phase === 'carrying' ? runDownfield() : approachTheBall()(s)), returnEnded);
      return { events, snapshot: sim.snapshot() };
    };

    expect(await play()).toEqual(await play());
  });
});
