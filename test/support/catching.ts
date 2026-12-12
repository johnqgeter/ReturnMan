import {
  DEFAULT_TUNING,
  FIELD,
  YARD,
  IDLE_INTENT,
  STEP_SECONDS,
  type ControlIntent,
  type Simulation,
  type SimulationEvent,
  type Vec3,
  type WorldSnapshot,
} from '../../src/simulation';

/** Heading (yaw) that faces from `from` toward `to` on the field; 0 faces +z, positive toward +x. */
export function headingToward(from: { x: number; z: number }, to: { x: number; z: number }): number {
  return Math.atan2(to.x - from.x, to.z - from.z);
}

export function returnerOf(snapshot: WorldSnapshot) {
  const body = snapshot.bodies.find((b) => b.id === 'returner');
  if (!body) throw new Error('no Returner in snapshot');
  return body;
}

/** Steps with intents from `control` until `done` holds (checked after each step); returns all events. */
export function runUntil(
  sim: Simulation,
  control: (snapshot: WorldSnapshot) => ControlIntent,
  done: (snapshot: WorldSnapshot, events: readonly SimulationEvent[]) => boolean,
  maxSeconds = 15,
): SimulationEvent[] {
  const events: SimulationEvent[] = [];
  for (let i = 0; i < maxSeconds / STEP_SECONDS; i++) {
    events.push(...sim.step(control(sim.snapshot())));
    if (done(sim.snapshot(), events)) return events;
  }
  throw new Error(`condition not met within ${maxSeconds} s`);
}

export const returnEnded = (snapshot: WorldSnapshot) => snapshot.phase === 'ended';

export const muffed = (_: WorldSnapshot, events: readonly SimulationEvent[]) => events.some((e) => e.type === 'muff');

export interface ApproachOptions {
  /**
   * Direction the Returner travels (and faces) on the final run-in, relative to the direction the
   * ball is coming from, in degrees: 0 runs at the ball, 90 runs across its path, 180 runs away.
   */
  readonly travelDegrees?: number;
  /** Length of the final run-in in metres; 0 stands still at the catch spot facing the ball. */
  readonly runUpMetres?: number;
}

const GRAVITY = 9.81;
/** Roughly where a standing Returner's hands meet the ball. */
const CHEST_HEIGHT = 1.25;
/** How far in front of the Returner's body the hands meet the ball. */
const HANDS_REACH = 0.4;

/**
 * A scripted Returner who reads the flight of the kick: once it is up, sprints to a spot
 * `runUpMetres` short of the catch spot, waits there, and times a run-in at run speed so they
 * reach the catch spot as the ball does. The catch spot is just short of where the descending
 * ball passes chest height (near the Landing Marker for a high kick).
 */
export function approachTheBall(options: ApproachOptions = {}) {
  const travel = ((options.travelDegrees ?? 0) * Math.PI) / 180;
  const runUp = options.runUpMetres ?? 3;
  const speed = DEFAULT_TUNING.runSpeed;

  return (snapshot: WorldSnapshot): ControlIntent => {
    const ball = snapshot.ball;
    if (ball.state !== 'in-flight') return IDLE_INTENT;

    // Unit direction (on the field) from the marker back toward where the ball is coming from.
    const horizontalSpeed = Math.hypot(ball.velocity.x, ball.velocity.z);
    const fromBall = { x: -ball.velocity.x / horizontalSpeed, z: -ball.velocity.z / horizontalSpeed };
    const towardBall = Math.atan2(fromBall.x, fromBall.z);
    const runHeading = towardBall + travel;
    const runDir = { x: Math.sin(runHeading), z: Math.cos(runHeading) };
    // Seconds until the falling ball passes chest height, and where it will be then.
    const { position: p, velocity: v } = ball;
    const secondsToArrival = (v.y + Math.sqrt(Math.max(0, v.y * v.y + 2 * GRAVITY * (p.y - CHEST_HEIGHT)))) / GRAVITY;
    const meetsHands = { x: p.x + v.x * secondsToArrival, z: p.z + v.z * secondsToArrival };
    const catchSpot = { x: meetsHands.x - Math.sin(runHeading) * HANDS_REACH, z: meetsHands.z - Math.cos(runHeading) * HANDS_REACH };
    const waitSpot = { x: catchSpot.x - runDir.x * runUp, z: catchSpot.z - runDir.z * runUp };

    const me = returnerOf(snapshot).position;
    const runInSeconds = runUp / speed;

    if (runUp > 0 && secondsToArrival <= runInSeconds + STEP_SECONDS / 2) {
      return { heading: runHeading, move: 1, sprint: false, juke: 'none' };
    }
    const toWait = Math.hypot(waitSpot.x - me.x, waitSpot.z - me.z);
    if (toWait > 0.05) {
      const sprintStep = DEFAULT_TUNING.sprintSpeed * STEP_SECONDS;
      return {
        heading: headingToward(me, waitSpot),
        move: Math.min(1, toWait / sprintStep),
        sprint: true,
        juke: 'none',
      };
    }
    return { heading: runHeading, move: 0, sprint: false, juke: 'none' };
  };
}

/** A Returner who ignores the kick and walks off toward the sideline away from the marker. */
export function ignoreTheBall(snapshot: WorldSnapshot): ControlIntent {
  const marker = snapshot.landingMarker;
  if (!marker) return IDLE_INTENT;
  const me = returnerOf(snapshot).position;
  return { heading: marker.x > me.x ? -Math.PI / 2 : Math.PI / 2, move: 1, sprint: false, juke: 'none' };
}

/** Runs (sprinting) straight at a point on the field, re-aiming every step. */
export function runToward(target: { x: number; z: number }) {
  return (snapshot: WorldSnapshot): ControlIntent => ({
    heading: headingToward(returnerOf(snapshot).position, target),
    move: 1,
    sprint: true,
    juke: 'none',
  });
}

/**
 * The spot on the right sideline (+x) `yards` downfield of `from`, and a point 2 m beyond it on
 * the straight line from `from`: running at that point crosses the sideline there.
 */
export function throughTheSidelineAt(from: Vec3, yards: number) {
  const sidelineX = FIELD.width / 2;
  const crossing = { x: sidelineX, z: from.z + yards * YARD };
  const slope = (crossing.z - from.z) / (crossing.x - from.x);
  return { crossing, target: { x: crossing.x + 2, z: crossing.z + 2 * slope } };
}

/**
 * A Returner who Muffs the kick by approaching across its path, then sprints after the Loose Ball.
 */
export function chaseTheLooseBall() {
  const muff = approachTheBall({ travelDegrees: 90 });
  return (snapshot: WorldSnapshot): ControlIntent =>
    snapshot.phase === 'loose-ball' ? runToward(snapshot.ball.position)(snapshot) : muff(snapshot);
}
