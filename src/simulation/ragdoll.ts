import type RAPIER from '@dimforge/rapier3d-compat';
import type { MovingBody } from './moving-body';
import type { Quat, Vec3 } from './types';

type Rapier = typeof RAPIER;

/**
 * The proxy ragdoll a character turns into on a Tackle (ADR 0003): 15 dynamic Rapier bodies
 * jointed where a person's joints are. Each part is a moving body with the stable ID
 * `<character>/<part>` (for example 'returner/torso'), so it is snapshotted and recorded.
 *
 * The core keeps no animation, so the ragdoll is built from a fixed standing pose (below), placed
 * at the capsule and turned to its facing, and seeded with the capsule's velocity plus the hit.
 * The browser shell blends the visual skeleton from its last animated pose onto the parts.
 */
export type RagdollPart =
  | 'head'
  | 'torso'
  | 'pelvis'
  | 'upper-arm-left'
  | 'lower-arm-left'
  | 'hand-left'
  | 'upper-arm-right'
  | 'lower-arm-right'
  | 'hand-right'
  | 'upper-leg-left'
  | 'lower-leg-left'
  | 'foot-left'
  | 'upper-leg-right'
  | 'lower-leg-right'
  | 'foot-right';

type Shape =
  | { readonly kind: 'box'; readonly half: Vec3 }
  | { readonly kind: 'capsule'; readonly halfHeight: number; readonly radius: number }
  | { readonly kind: 'ball'; readonly radius: number };

interface PartLayout {
  readonly part: RagdollPart;
  readonly shape: Shape;
  /**
   * Centre in the character's frame: metres above the feet (y), toward the character's left (x)
   * and forward (z), standing upright.
   */
  readonly centre: Vec3;
}

interface JointLayout {
  readonly parent: RagdollPart;
  readonly child: RagdollPart;
  /** The joint's pivot, in the same frame as PartLayout.centre. */
  readonly pivot: Vec3;
  /**
   * 'ball': a spherical joint (shoulders, hips, neck, waist, wrists), unlimited (see
   * ANGULAR_DAMPING). A hinge bends about the character's left-right axis within [min, max]
   * radians (elbows, knees, ankles); positive swings the child's lower end backward.
   */
  readonly kind: 'ball' | { readonly min: number; readonly max: number };
}

/** Each side's parts lie this far left (+) or right (-) of the centre line. */
const SHOULDER_X = 0.24;
const HIP_X = 0.1;

function sided(side: 'left' | 'right'): { parts: PartLayout[]; joints: JointLayout[] } {
  const s = side === 'left' ? 1 : -1;
  const arm = SHOULDER_X * s;
  const leg = HIP_X * s;
  const parts: PartLayout[] = [
    // Shoulder 1.48 m to elbow 1.20 m.
    { part: `upper-arm-${side}`, shape: { kind: 'capsule', halfHeight: 0.09, radius: 0.05 }, centre: { x: arm, y: 1.34, z: 0 } },
    // Elbow 1.20 m to wrist 0.95 m.
    { part: `lower-arm-${side}`, shape: { kind: 'capsule', halfHeight: 0.08, radius: 0.045 }, centre: { x: arm, y: 1.075, z: 0 } },
    { part: `hand-${side}`, shape: { kind: 'box', half: { x: 0.025, y: 0.075, z: 0.045 } }, centre: { x: arm, y: 0.87, z: 0 } },
    // Hip 0.93 m to knee 0.48 m.
    { part: `upper-leg-${side}`, shape: { kind: 'capsule', halfHeight: 0.15, radius: 0.075 }, centre: { x: leg, y: 0.705, z: 0 } },
    // Knee 0.48 m to ankle 0.10 m.
    { part: `lower-leg-${side}`, shape: { kind: 'capsule', halfHeight: 0.13, radius: 0.06 }, centre: { x: leg, y: 0.29, z: 0 } },
    { part: `foot-${side}`, shape: { kind: 'box', half: { x: 0.05, y: 0.04, z: 0.11 } }, centre: { x: leg, y: 0.05, z: 0.05 } },
  ] as PartLayout[];
  const joints: JointLayout[] = [
    { parent: 'torso', child: `upper-arm-${side}`, pivot: { x: arm, y: 1.48, z: 0 }, kind: 'ball' },
    // Elbows bend the forearm forward only.
    { parent: `upper-arm-${side}`, child: `lower-arm-${side}`, pivot: { x: arm, y: 1.2, z: 0 }, kind: { min: -2.5, max: 0 } },
    { parent: `lower-arm-${side}`, child: `hand-${side}`, pivot: { x: arm, y: 0.95, z: 0 }, kind: 'ball' },
    { parent: 'pelvis', child: `upper-leg-${side}`, pivot: { x: leg, y: 0.93, z: 0 }, kind: 'ball' },
    // Knees bend the shin backward only.
    { parent: `upper-leg-${side}`, child: `lower-leg-${side}`, pivot: { x: leg, y: 0.48, z: 0 }, kind: { min: 0, max: 2.4 } },
    { parent: `lower-leg-${side}`, child: `foot-${side}`, pivot: { x: leg, y: 0.1, z: 0 }, kind: { min: -0.7, max: 0.7 } },
  ] as JointLayout[];
  return { parts, joints };
}

const left = sided('left');
const right = sided('right');

/** The fixed standing pose every ragdoll starts from, 1.8 m tall like the capsule. */
const PARTS: readonly PartLayout[] = [
  { part: 'pelvis', shape: { kind: 'box', half: { x: 0.15, y: 0.09, z: 0.1 } }, centre: { x: 0, y: 0.98, z: 0 } },
  { part: 'torso', shape: { kind: 'box', half: { x: 0.17, y: 0.22, z: 0.11 } }, centre: { x: 0, y: 1.31, z: 0 } },
  { part: 'head', shape: { kind: 'ball', radius: 0.11 }, centre: { x: 0, y: 1.67, z: 0 } },
  ...left.parts,
  ...right.parts,
];

const JOINTS: readonly JointLayout[] = [
  { parent: 'pelvis', child: 'torso', pivot: { x: 0, y: 1.08, z: 0 }, kind: 'ball' },
  { parent: 'torso', child: 'head', pivot: { x: 0, y: 1.55, z: 0 }, kind: 'ball' },
  ...left.joints,
  ...right.joints,
];

/** Roughly the density of a body, kg/m^3, so the parts weigh about what a player's limbs do. */
const DENSITY = 1000;
/**
 * Angular damping of every part. The compat build offers no limits on spherical joints, so this
 * is what keeps shoulders, hips, neck and waist swinging rather than spinning.
 */
const ANGULAR_DAMPING = 2;
/** Parts at about this height above the feet get the full topple velocity. */
const TOPPLE_HEIGHT = 1.5;

export interface RagdollSeed {
  /** The character's ID; each part's ID is `${character}/${part}`. */
  readonly character: string;
  /** Where the feet are: the capsule's bottom. */
  readonly feet: Vec3;
  /** The capsule's facing (yaw); 0 faces +z. */
  readonly heading: number;
  /** Velocity every part starts with: the capsule's velocity at the Tackle plus the hit. */
  readonly velocity: Vec3;
  /**
   * Extra velocity for the upper body, growing from nothing at the feet to all of it at the
   * shoulders, so the character topples instead of sliding.
   */
  readonly topple: Vec3;
  /** Collision groups for every part. */
  readonly collisionGroups: number;
}

export interface Ragdoll {
  /** One moving body per part, IDs `<character>/<part>`. */
  readonly movingBodies: readonly MovingBody[];
  /**
   * The current pose of a point fixed to one part: `local` is its offset from the part's centre
   * in the part's own frame (the character's frame while standing); the part's centre if omitted.
   */
  pose(part: RagdollPart, local?: Vec3): { position: Vec3; rotation: Quat };
  /** Takes every part and joint out of the world. */
  remove(): void;
}

export function createRagdoll(rapier: Rapier, world: RAPIER.World, seed: RagdollSeed): Ragdoll {
  const yaw = { x: 0, y: Math.sin(seed.heading / 2), z: 0, w: Math.cos(seed.heading / 2) };
  const cos = Math.cos(seed.heading);
  const sin = Math.sin(seed.heading);
  // Character frame to world: turn by the heading about y, then move to the feet. The character's
  // forward (+z) maps to (sin, cos) and its left (+x) to (cos, -sin) on the field.
  const toWorld = (p: Vec3): Vec3 => ({
    x: seed.feet.x + p.x * cos + p.z * sin,
    y: seed.feet.y + p.y,
    z: seed.feet.z - p.x * sin + p.z * cos,
  });

  const bodies = new Map<RagdollPart, RAPIER.RigidBody>();
  for (const { part, shape, centre } of PARTS) {
    const at = toWorld(centre);
    const lift = Math.max(0, Math.min(1, centre.y / TOPPLE_HEIGHT));
    const body = world.createRigidBody(
      rapier.RigidBodyDesc.dynamic()
        .setTranslation(at.x, at.y, at.z)
        .setRotation(yaw)
        .setLinvel(
          seed.velocity.x + seed.topple.x * lift,
          seed.velocity.y + seed.topple.y * lift,
          seed.velocity.z + seed.topple.z * lift,
        )
        .setLinearDamping(0.05)
        .setAngularDamping(ANGULAR_DAMPING),
    );
    world.createCollider(
      colliderDesc(rapier, shape)
        .setDensity(DENSITY)
        .setFriction(0.8)
        .setRestitution(0)
        .setCollisionGroups(seed.collisionGroups),
      body,
    );
    bodies.set(part, body);
  }

  for (const { parent, child, pivot, kind } of JOINTS) {
    const a = bodies.get(parent)!;
    const b = bodies.get(child)!;
    const anchor1 = offset(pivot, centreOf(parent));
    const anchor2 = offset(pivot, centreOf(child));
    if (kind === 'ball') {
      world.createImpulseJoint(rapier.JointData.spherical(anchor1, anchor2), a, b, true);
    } else {
      const joint = world.createImpulseJoint(
        rapier.JointData.revolute(anchor1, anchor2, { x: 1, y: 0, z: 0 }),
        a,
        b,
        true,
      ) as RAPIER.RevoluteImpulseJoint;
      joint.setLimits(kind.min, kind.max);
    }
  }

  return {
    movingBodies: PARTS.map(({ part }) => ({ id: `${seed.character}/${part}`, body: bodies.get(part)! })),
    pose(part, local = { x: 0, y: 0, z: 0 }) {
      const body = bodies.get(part)!;
      const at = body.translation();
      const q = body.rotation();
      const o = rotate(q, local);
      return { position: { x: at.x + o.x, y: at.y + o.y, z: at.z + o.z }, rotation: { ...q } };
    },
    remove() {
      // Removing a body removes its colliders and joints with it.
      for (const body of bodies.values()) world.removeRigidBody(body);
      bodies.clear();
    },
  };
}

/** Rotates `v` by the unit quaternion `q`. */
function rotate(q: Quat, v: Vec3): Vec3 {
  // t = 2 (q.xyz x v); v' = v + w t + q.xyz x t
  const tx = 2 * (q.y * v.z - q.z * v.y);
  const ty = 2 * (q.z * v.x - q.x * v.z);
  const tz = 2 * (q.x * v.y - q.y * v.x);
  return {
    x: v.x + q.w * tx + (q.y * tz - q.z * ty),
    y: v.y + q.w * ty + (q.z * tx - q.x * tz),
    z: v.z + q.w * tz + (q.x * ty - q.y * tx),
  };
}

function centreOf(part: RagdollPart): Vec3 {
  return PARTS.find((p) => p.part === part)!.centre;
}

function offset(p: Vec3, from: Vec3): Vec3 {
  return { x: p.x - from.x, y: p.y - from.y, z: p.z - from.z };
}

function colliderDesc(rapier: Rapier, shape: Shape): RAPIER.ColliderDesc {
  switch (shape.kind) {
    case 'box':
      return rapier.ColliderDesc.cuboid(shape.half.x, shape.half.y, shape.half.z);
    case 'capsule':
      return rapier.ColliderDesc.capsule(shape.halfHeight, shape.radius);
    case 'ball':
      return rapier.ColliderDesc.ball(shape.radius);
  }
}
