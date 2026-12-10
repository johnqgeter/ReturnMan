import type * as THREE from 'three';
import type { InterpolatedBody } from './interpolate';

const DISTANCE = 6;
const HEIGHT = 1.6;
const LOOK_AHEAD = 4;
const MIN_CAMERA_Y = 0.4;

/**
 * Basic third-person camera behind the Returner, oriented by the input heading and pitch.
 * (The blend to over-the-shoulder comes with the kick ticket.)
 */
export function placeThirdPersonCamera(
  camera: THREE.PerspectiveCamera,
  returner: InterpolatedBody,
  heading: number,
  pitch: number,
): void {
  const fx = Math.sin(heading);
  const fz = Math.cos(heading);
  const back = DISTANCE * Math.cos(pitch);
  const up = HEIGHT + DISTANCE * Math.sin(pitch);
  const p = returner.position;
  camera.position.set(p.x - fx * back, Math.max(MIN_CAMERA_Y, p.y + up), p.z - fz * back);
  camera.lookAt(p.x + fx * LOOK_AHEAD, p.y + 0.8, p.z + fz * LOOK_AHEAD);
}
