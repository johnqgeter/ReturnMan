import type * as THREE from 'three';
import { STEP_SECONDS, type WorldSnapshot } from '../simulation';
import type { InterpolatedBody } from './interpolate';

interface CameraPose {
  /** Distance behind the Returner. */
  readonly distance: number;
  /** Height above the Returner's centre. */
  readonly height: number;
  /** Offset to the Returner's right (positive) for an over-the-shoulder view. */
  readonly side: number;
  /** How far ahead of the Returner the camera looks. */
  readonly lookAhead: number;
}

const THIRD_PERSON: CameraPose = { distance: 6, height: 1.6, side: 0, lookAhead: 4 };
// Far enough back that the Returner's whole body, feet included, stays in frame.
const OVER_THE_SHOULDER: CameraPose = { distance: 3.2, height: 0.9, side: 0.65, lookAhead: 6 };
const MIN_CAMERA_Y = 0.4;
/** How long the camera's look swings toward a Loose Ball and back, in seconds. */
const NUDGE_SECONDS = 1.2;
/** At the nudge's peak, the fraction of the way from the usual look point to the Loose Ball. */
const NUDGE_STRENGTH = 0.35;

export interface CameraRig {
  /**
   * Places the camera behind the Returner, oriented by the input heading and pitch. It starts in
   * third person and blends to over the shoulder as the kick comes down, then stays there. Just
   * after a Muff its look swings briefly toward the Loose Ball and back.
   */
  place(
    camera: THREE.PerspectiveCamera,
    returner: InterpolatedBody,
    heading: number,
    pitch: number,
    snapshot: WorldSnapshot,
  ): void;
}

export function createCameraRig(): CameraRig {
  // 0 is third person, 1 is over the shoulder. It only ever rises during a Return.
  let blend = 0;
  let apexY = 0;
  // The step the current Loose Ball was first seen; null while the ball is not loose.
  let looseSinceStep: number | null = null;

  /** How far the look swings toward the Loose Ball: up and back down over NUDGE_SECONDS. */
  function nudge(snapshot: WorldSnapshot): number {
    if (snapshot.phase !== 'loose-ball') {
      looseSinceStep = null;
      return 0;
    }
    looseSinceStep ??= snapshot.step;
    const progress = ((snapshot.step - looseSinceStep) * STEP_SECONDS) / NUDGE_SECONDS;
    return progress >= 1 ? 0 : NUDGE_STRENGTH * Math.sin(Math.PI * progress);
  }

  function updateBlend(snapshot: WorldSnapshot) {
    const ball = snapshot.ball;
    if (snapshot.phase === 'waiting-for-kick') {
      blend = 0;
      apexY = 0;
      return;
    }
    if (ball.state !== 'in-flight') {
      blend = 1;
      return;
    }
    apexY = Math.max(apexY, ball.position.y);
    if (ball.velocity.y >= 0 || apexY <= 0) return;
    // Fraction of the drop from the apex to the ground covered so far.
    const descended = (apexY - ball.position.y) / apexY;
    blend = Math.max(blend, Math.min(1, descended));
  }

  return {
    place(camera, returner, heading, pitch, snapshot) {
      updateBlend(snapshot);
      const t = blend * blend * (3 - 2 * blend);
      const pose: CameraPose = {
        distance: mix(THIRD_PERSON.distance, OVER_THE_SHOULDER.distance, t),
        height: mix(THIRD_PERSON.height, OVER_THE_SHOULDER.height, t),
        side: mix(THIRD_PERSON.side, OVER_THE_SHOULDER.side, t),
        lookAhead: mix(THIRD_PERSON.lookAhead, OVER_THE_SHOULDER.lookAhead, t),
      };

      const fx = Math.sin(heading);
      const fz = Math.cos(heading);
      // The Returner's right when facing the heading (heading 0 faces +z, so right is -x).
      const rx = -fz;
      const rz = fx;
      const back = pose.distance * Math.cos(pitch);
      const up = pose.height + pose.distance * Math.sin(pitch);
      const p = returner.position;
      camera.position.set(
        p.x - fx * back + rx * pose.side,
        Math.max(MIN_CAMERA_Y, p.y + up),
        p.z - fz * back + rz * pose.side,
      );
      const w = nudge(snapshot);
      const ball = snapshot.ball.position;
      camera.lookAt(
        mix(p.x + fx * pose.lookAhead + rx * pose.side, ball.x, w),
        mix(p.y + 0.8, ball.y, w),
        mix(p.z + fz * pose.lookAhead + rz * pose.side, ball.z, w),
      );
    },
  };
}

function mix(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}
