import { describe, expect, it } from 'vitest';
import { createSimulation, IDLE_INTENT, yardLineZ, type ControlIntent, type Tuning } from '../src/simulation';
import { approachTheBall, ignoreTheBall, muffed, returnEnded, returnerOf, runUntil } from './support/catching';
import { createInMemoryBestReturnStore } from './support/in-memory-best-return-store';

// Catching is between the Returner and the kick: no Blocks in the events.
async function newSimulation(seed: number, tuning: Partial<Tuning> = {}) {
  return createSimulation({ seed, storage: createInMemoryBestReturnStore(), tuning: { blockerCount: 0, ...tuning } });
}

const DOWNFIELD: ControlIntent = { heading: 0, move: 1, sprint: false, juke: 'none' };

describe('Catching', () => {
  it('a kick the Returner ignores lands untouched: a Muff, and the ball is loose', async () => {
    for (let seed = 1; seed <= 5; seed++) {
      const sim = await newSimulation(seed);

      const events = runUntil(sim, ignoreTheBall, muffed);

      expect(events.map((e) => e.type)).toEqual(['kick-launched', 'muff']);
      expect(events[1]).toEqual({ type: 'muff', cause: 'landed-untouched' });
      expect(sim.snapshot().phase).toBe('loose-ball');
      expect(sim.snapshot().ball.state).toBe('landed');
    }
  });

  it('running to the Landing Marker and facing the ball gives a clean catch: the ball is carried', async () => {
    for (let seed = 1; seed <= 10; seed++) {
      const sim = await newSimulation(seed);

      const events = runUntil(sim, approachTheBall(), (s) => s.phase === 'carrying' || s.phase === 'ended');

      expect(events.map((e) => e.type)).toEqual(['kick-launched', 'caught']);
      const snapshot = sim.snapshot();
      expect(snapshot.phase).toBe('carrying');
      expect(snapshot.ball.state).toBe('held');
      expect(events[1]).toEqual({ type: 'caught', spot: snapshot.possessionSpot });
      // The catch spot is where the Returner stood on the field, at the Landing Marker.
      const marker = snapshot.landingMarker!;
      const spot = snapshot.possessionSpot!;
      expect(Math.hypot(spot.x - marker.x, spot.z - marker.z)).toBeLessThan(1.5);
      expect(spot.y).toBe(0);
    }
  });

  it('standing still under a fast, low kick is a Muff: the ball comes in too fast for the hands', async () => {
    // A line drive aimed straight at the Returner's starting spot, so they can stand there.
    const fastKick: Partial<Tuning> = {
      kickDistanceYards: { min: 59, max: 60 },
      kickHangTimeSeconds: { min: 1.3, max: 1.4 },
      kickLateralSpreadYards: 0.5,
    };
    for (let seed = 1; seed <= 10; seed++) {
      const sim = await newSimulation(seed, fastKick);

      const events = runUntil(sim, approachTheBall({ runUpMetres: 0 }), muffed);

      expect(events.map((e) => e.type)).toEqual(['kick-launched', 'muff']);
      expect(events[1]).toEqual({ type: 'muff', cause: 'bad-catch' });
    }
  });

  it('standing still facing an ordinary kick is still a clean catch', async () => {
    for (let seed = 1; seed <= 10; seed++) {
      const sim = await newSimulation(seed);

      const events = runUntil(sim, approachTheBall({ runUpMetres: 0 }), (s) => s.phase !== 'ball-in-flight' && s.phase !== 'waiting-for-kick');

      expect(events.map((e) => e.type)).toEqual(['kick-launched', 'caught']);
    }
  });

  it('approaching across the path of the ball (a bad contact angle) is a Muff', async () => {
    for (let seed = 1; seed <= 10; seed++) {
      for (const side of [90, -90]) {
        const sim = await newSimulation(seed);

        const events = runUntil(sim, approachTheBall({ travelDegrees: side }), muffed);

        expect(events.map((e) => e.type)).toEqual(['kick-launched', 'muff']);
        expect(events[1]).toEqual({ type: 'muff', cause: 'bad-catch' });
      }
    }
  });

  it('running away from the ball as it arrives is a Muff', async () => {
    for (let seed = 1; seed <= 10; seed++) {
      const sim = await newSimulation(seed);

      const events = runUntil(sim, approachTheBall({ travelDegrees: 180 }), muffed);

      expect(events.map((e) => e.type)).toEqual(['kick-launched', 'muff']);
      expect(events[1]).toEqual({ type: 'muff', cause: 'bad-catch' });
      expect(sim.snapshot().possessionSpot).toBeNull();
    }
  });

  it('a caught ball stays in the Returner\'s hands while they run', async () => {
    const sim = await newSimulation(3);
    runUntil(sim, approachTheBall(), (s) => s.phase === 'carrying');

    for (let i = 0; i < 90; i++) sim.step(DOWNFIELD);
    const snapshot = sim.snapshot();
    const me = returnerOf(snapshot).position;
    expect(snapshot.ball.state).toBe('held');
    expect(snapshot.phase).toBe('carrying');
    expect(Math.hypot(snapshot.ball.position.x - me.x, snapshot.ball.position.z - me.z)).toBeLessThan(0.6);
    expect(snapshot.ball.position.y).toBeGreaterThan(0.6);
  });
});

describe('The next Return', () => {
  async function playOneReturn(seed: number) {
    const sim = await newSimulation(seed);
    runUntil(sim, ignoreTheBall, returnEnded);
    return sim;
  }

  it('resets the phase, the bodies and the result, and waits for a new kick', async () => {
    const sim = await playOneReturn(4);
    const firstMarker = sim.snapshot().landingMarker;

    sim.startNextReturn();

    const fresh = sim.snapshot();
    expect(fresh.phase).toBe('waiting-for-kick');
    expect(fresh.result).toBeNull();
    expect(fresh.possessionSpot).toBeNull();
    expect(fresh.landingMarker).toBeNull();
    expect(fresh.ball.state).toBe('on-tee');
    expect(fresh.ball.position.z).toBeCloseTo(yardLineZ(65), 1);
    expect(returnerOf(fresh).position.z).toBeCloseTo(yardLineZ(5), 1);
    expect(returnerOf(fresh).position.x).toBeCloseTo(0, 1);

    const events = runUntil(sim, () => IDLE_INTENT, (s) => s.phase === 'ball-in-flight');
    expect(events.map((e) => e.type)).toEqual(['kick-launched']);
    expect(sim.snapshot().landingMarker).not.toEqual(firstMarker);
  });

  it('draws the next kick from the seeded sequence, so a seed reproduces every Return', async () => {
    async function secondMarker(seed: number) {
      const sim = await playOneReturn(seed);
      sim.startNextReturn();
      runUntil(sim, () => IDLE_INTENT, (s) => s.phase === 'ball-in-flight');
      return sim.snapshot().landingMarker;
    }

    expect(await secondMarker(9)).toEqual(await secondMarker(9));
  });

  it('can be caught and carried just like the first', async () => {
    const sim = await newSimulation(2);
    runUntil(sim, approachTheBall(), (s) => s.phase === 'carrying');

    sim.startNextReturn();
    expect(sim.snapshot().ball.state).toBe('on-tee');
    const events = runUntil(sim, approachTheBall(), (s) => s.phase === 'carrying' || s.phase === 'ended');

    expect(events.map((e) => e.type)).toEqual(['kick-launched', 'caught']);
  });
});
