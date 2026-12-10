import type { Tuning } from './tuning';
import type { Quat, Vec3 } from './types';

const DEGREES = Math.PI / 180;

/** Centre of the catch zone for a Returner whose capsule centre is `at`, facing `heading`. */
export function catchZoneCentre(at: Vec3, heading: number, tuning: Tuning): Vec3 {
  const { forward, up } = tuning.catchZone;
  return { x: at.x + Math.sin(heading) * forward, y: at.y + up, z: at.z + Math.cos(heading) * forward };
}

/**
 * Whether a ball moving from `from` to `to` during one step passed into the sphere. Testing the
 * swept segment (not only the end point) means a fast ball cannot skip through the zone.
 */
export function sweptIntoSphere(from: Vec3, to: Vec3, centre: Vec3, radius: number): boolean {
  const d = { x: to.x - from.x, y: to.y - from.y, z: to.z - from.z };
  const f = { x: from.x - centre.x, y: from.y - centre.y, z: from.z - centre.z };
  const lengthSq = d.x * d.x + d.y * d.y + d.z * d.z;
  const t = lengthSq === 0 ? 0 : clamp01(-(f.x * d.x + f.y * d.y + f.z * d.z) / lengthSq);
  const closest = { x: f.x + d.x * t, y: f.y + d.y * t, z: f.z + d.z * t };
  return closest.x * closest.x + closest.y * closest.y + closest.z * closest.z <= radius * radius;
}

export interface CatchContact {
  readonly ballVelocity: Vec3;
  /** Velocity of the Returner (and so the hands). */
  readonly handsVelocity: Vec3;
  /** The Returner's facing as a yaw (0 faces +z, positive toward +x). */
  readonly heading: number;
  /** The Returner's forward run speed, which counts as a full-speed approach. */
  readonly runSpeed: number;
}

/**
 * The Catch Score, from 0 to 1: a weighted sum of how slowly the ball meets the hands, how
 * squarely the Returner faces the direction the ball comes from (on the field, ignoring its
 * drop), and how much the Returner was moving toward the ball.
 */
export function catchScore(contact: CatchContact, tuning: Tuning): number {
  const { ballVelocity: ball, handsVelocity: hands } = contact;
  const relativeSpeed = Math.hypot(ball.x - hands.x, ball.y - hands.y, ball.z - hands.z);
  const { min, max } = tuning.catchRelativeSpeed;
  const speedPart = clamp01((max - relativeSpeed) / (max - min));

  // Unit direction on the field from the Returner back toward where the ball comes from.
  const flat = Math.hypot(ball.x, ball.z);
  const fromBall = flat > 0 ? { x: -ball.x / flat, z: -ball.z / flat } : { x: 0, z: 0 };
  const facing = { x: Math.sin(contact.heading), z: Math.cos(contact.heading) };
  const cosAngle = Math.max(-1, Math.min(1, facing.x * fromBall.x + facing.z * fromBall.z));
  const angle = Math.acos(cosAngle);
  const anglePart = clamp01(1 - angle / (tuning.catchMaxContactAngleDegrees * DEGREES));

  const towardBall = (hands.x * fromBall.x + hands.z * fromBall.z) / contact.runSpeed;
  const approachPart = clamp01(0.5 + 0.5 * towardBall);

  const w = tuning.catchScoreWeights;
  return w.relativeSpeed * speedPart + w.contactAngle * anglePart + w.approach * approachPart;
}

/** Where a held ball sits: tucked in front of the chest, its long axis along the facing. */
export function carryPose(at: Vec3, heading: number): { position: Vec3; rotation: Quat } {
  const forward = 0.3;
  const up = 0.25;
  return {
    position: { x: at.x + Math.sin(heading) * forward, y: at.y + up, z: at.z + Math.cos(heading) * forward },
    rotation: { x: 0, y: Math.sin(heading / 2), z: 0, w: Math.cos(heading / 2) },
  };
}

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}
