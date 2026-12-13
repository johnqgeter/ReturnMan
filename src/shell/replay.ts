import type * as THREE from 'three';
import { STEP_SECONDS, type RecordedFrame, type Vec3 } from '../simulation';
import { interpolateBodies, interpolateTruckProgress, type InterpolatedBody } from './interpolate';

/** How much of the recording a Tackle replay shows before and after the hit, in seconds. */
const SECONDS_BEFORE_HIT = 3;
export const SECONDS_AFTER_HIT = 2;
/** Playback runs at SLOW_MOTION_RATE within SLOW_MOTION_SECONDS of the hit (in recorded time). */
const SLOW_MOTION_SECONDS = 0.5;
const SLOW_MOTION_RATE = 0.25;
/** The replay camera circles the contact point at this radius and height (m) and rate (rad/s). */
const ORBIT_RADIUS = 5;
const ORBIT_HEIGHT = 2;
const ORBIT_RATE = 0.3;

/** A Tackle's stretch of the recording, copied out of the recorder's reused frames (ADR 0002). */
export interface TackleClip {
  readonly frames: readonly RecordedFrame[];
  /** Simulation time of the step the Tackle happened in, in seconds. */
  readonly hitTime: number;
  /** The Tackle spot, which the replay camera orbits. */
  readonly spot: Vec3;
}

/** Copies the recorded frames around the Tackle at `hitStep` (the recorder reuses its frames). */
export function clipTackle(recording: readonly RecordedFrame[], hitStep: number, spot: Vec3): TackleClip {
  const first = hitStep - Math.round(SECONDS_BEFORE_HIT / STEP_SECONDS);
  const last = hitStep + Math.round(SECONDS_AFTER_HIT / STEP_SECONDS);
  const frames = recording
    .filter((f) => f.step >= first && f.step <= last)
    .map((f) => ({
      step: f.step,
      time: f.time,
      truckProgress: f.truckProgress,
      bodies: f.bodies.map((b) => ({ id: b.id, position: { ...b.position }, rotation: { ...b.rotation } })),
    }));
  return { frames, hitTime: hitStep * STEP_SECONDS, spot };
}

export interface Replay {
  /**
   * Advances playback by `seconds` of real time and returns the bodies, their recorded time and
   * the Returner's Truck progress to draw, or null once the clip has played out.
   */
  advance(seconds: number): { bodies: InterpolatedBody[]; time: number; truckProgress: number } | null;
  /** Places the replay camera, orbiting the contact point. */
  placeCamera(camera: THREE.PerspectiveCamera): void;
}

/** Plays a clip back by interpolating its frames; it never touches the simulation (ADR 0002). */
export function createReplay(clip: TackleClip): Replay {
  const { frames, hitTime, spot } = clip;
  const start = frames[0]?.time ?? 0;
  let time = start;
  let elapsed = 0;

  return {
    advance(seconds) {
      elapsed += seconds;
      const rate = Math.abs(time - hitTime) <= SLOW_MOTION_SECONDS ? SLOW_MOTION_RATE : 1;
      time += seconds * rate;
      // Frames are consecutive steps, so the index follows from the time.
      const at = (time - start) / STEP_SECONDS;
      const i = Math.floor(at);
      if (i + 1 >= frames.length) return null;
      const [from, to] = [frames[i]!, frames[i + 1]!];
      return {
        bodies: interpolateBodies(from, to, at - i),
        time,
        truckProgress: interpolateTruckProgress(from, to, at - i),
      };
    },
    placeCamera(camera) {
      const angle = elapsed * ORBIT_RATE;
      camera.position.set(
        spot.x + Math.sin(angle) * ORBIT_RADIUS,
        ORBIT_HEIGHT,
        spot.z + Math.cos(angle) * ORBIT_RADIUS,
      );
      camera.lookAt(spot.x, 0.8, spot.z);
    },
  };
}
