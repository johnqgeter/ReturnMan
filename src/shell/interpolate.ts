import type { BodySnapshot } from '../simulation';

/** Anything with bodies by stable ID: a world snapshot or a recorded frame. */
interface Bodies {
  readonly bodies: readonly BodySnapshot[];
}

export interface InterpolatedBody {
  readonly id: string;
  readonly position: { x: number; y: number; z: number };
  readonly rotation: { x: number; y: number; z: number; w: number };
}

/**
 * Blends two consecutive world snapshots (or recorded frames) for rendering between fixed steps.
 * `alpha` is 0 at `previous` and 1 at `current`. Bodies new in `current` are not blended.
 */
export function interpolateBodies(
  previous: Bodies,
  current: Bodies,
  alpha: number,
): InterpolatedBody[] {
  const before = new Map(previous.bodies.map((b) => [b.id, b]));
  return current.bodies.map((now) => {
    const then = before.get(now.id) ?? now;
    return { id: now.id, position: lerp(then, now, alpha), rotation: nlerp(then, now, alpha) };
  });
}

function lerp(a: BodySnapshot, b: BodySnapshot, t: number) {
  return {
    x: a.position.x + (b.position.x - a.position.x) * t,
    y: a.position.y + (b.position.y - a.position.y) * t,
    z: a.position.z + (b.position.z - a.position.z) * t,
  };
}

function nlerp(a: BodySnapshot, b: BodySnapshot, t: number) {
  const p = a.rotation;
  let q = b.rotation;
  if (p.x * q.x + p.y * q.y + p.z * q.z + p.w * q.w < 0) q = { x: -q.x, y: -q.y, z: -q.z, w: -q.w };
  const x = p.x + (q.x - p.x) * t;
  const y = p.y + (q.y - p.y) * t;
  const z = p.z + (q.z - p.z) * t;
  const w = p.w + (q.w - p.w) * t;
  const len = Math.hypot(x, y, z, w) || 1;
  return { x: x / len, y: y / len, z: z / len, w: w / len };
}
