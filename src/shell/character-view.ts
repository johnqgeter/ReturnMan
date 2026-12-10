import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';

/**
 * The visual character: one rigged Mixamo model (see public/models/README.md), cloned per
 * character and tinted per uniform. The skeleton is visual only (ADR 0003): the simulation moves
 * the capsule, and the view follows it, picks idle/walk/run from the capsule's speed, and bends
 * the arms toward the ball with two-bone IK.
 */

/** Vite serves public/ at the site root. */
export const CHARACTER_MODEL_URL = '/models/Xbot.glb';

/** Capsule height (2 * (half height 0.55 + radius 0.35)); the model is scaled to it. */
const CHARACTER_HEIGHT = 1.8;
/** Capsule centre to its bottom; the model's feet sit there. */
const CAPSULE_CENTRE_TO_FEET = CHARACTER_HEIGHT / 2;

/** Ground speed (m/s) the walk and run clips look right at, for scaling their playback. */
const WALK_CLIP_SPEED = 1.6;
const RUN_CLIP_SPEED = 5.5;
/** How quickly the shown speed follows the measured one (per second). */
const SPEED_SMOOTHING = 10;
/** Speeds above this between two frames are teleports (a new Return), not running. */
const TELEPORT_SPEED = 30;

export interface CharacterModel {
  /** Scaled so its feet are at y = 0 and it is CHARACTER_HEIGHT tall, facing +z. */
  readonly template: THREE.Object3D;
  readonly clips: readonly THREE.AnimationClip[];
}

export async function loadCharacterModel(url = CHARACTER_MODEL_URL): Promise<CharacterModel> {
  const gltf = await new GLTFLoader().loadAsync(url);
  const model = gltf.scene;
  model.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model);
  const height = box.max.y - box.min.y;
  const scale = height > 0 ? CHARACTER_HEIGHT / height : 1;
  model.scale.multiplyScalar(scale);
  model.position.y -= box.min.y * scale;
  const template = new THREE.Group();
  template.add(model);
  const hips = model.getObjectByName('mixamorigHips');
  const rest = hips ? hips.position.clone() : new THREE.Vector3();
  return { template, clips: gltf.animations.map((clip) => inPlace(clip, rest)) };
}

/**
 * Pins the hips horizontally to their rest position so every clip plays on the spot and the clips
 * line up when blended (the capsule does the moving).
 */
function inPlace(clip: THREE.AnimationClip, rest: THREE.Vector3): THREE.AnimationClip {
  const result = clip.clone();
  for (const track of result.tracks) {
    if (!/Hips\.position$/.test(track.name)) continue;
    const values = track.values;
    for (let i = 0; i < values.length; i += 3) {
      values[i] = rest.x;
      values[i + 2] = rest.z;
    }
  }
  return result;
}

export interface CharacterTint {
  /** Jersey/body colour. */
  readonly uniform: number;
  /** Colour of the joints and trim. */
  readonly trim: number;
}

/** Where the arms should reach this frame. */
export interface ReachTarget {
  /** World position of the ball. */
  readonly ball: THREE.Vector3;
  /** 0 leaves the arms to the animation; 1 puts the hands on the ball. */
  readonly weight: number;
}

/** A bone's world pose and the velocity of its origin, for seeding a ragdoll (ADR 0003). */
export interface BoneState {
  readonly position: THREE.Vector3;
  readonly quaternion: THREE.Quaternion;
  /** World linear velocity of the bone's origin over the last rendered frame, m/s. */
  readonly velocity: THREE.Vector3;
}

export interface CharacterView {
  /** Placed at the capsule centre with the capsule's rotation; add it to the scene. */
  readonly root: THREE.Object3D;
  /** The visual skeleton (mixamorig* bone names without the colon, e.g. 'mixamorigLeftArm'). */
  readonly skeleton: THREE.Skeleton;
  bone(name: string): THREE.Bone | undefined;
  /**
   * Moves the view to the capsule pose at simulation time `time` (seconds), advances the
   * animation by the simulation time since the last update (so it freezes while paused), and
   * applies arm IK toward `reach`.
   */
  update(
    position: THREE.Vector3Like,
    rotation: THREE.QuaternionLike,
    time: number,
    reach: ReachTarget | null,
  ): void;
  /** World pose and velocity of every bone as of the last update. */
  boneStates(): ReadonlyMap<string, BoneState>;
}

export function createCharacterView(model: CharacterModel, tint: CharacterTint): CharacterView {
  const root = new THREE.Group();
  const body = SkeletonUtils.clone(model.template);
  root.add(body);

  let skeleton: THREE.Skeleton | undefined;
  body.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    object.frustumCulled = false; // skinned bounds don't follow the animation
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    const tinted = materials.map((m: THREE.Material) => {
      const copy = m.clone();
      if (copy instanceof THREE.MeshStandardMaterial) {
        copy.color.setHex(/joint/i.test(m.name) ? tint.trim : tint.uniform);
        copy.metalness = 0;
      }
      return copy;
    });
    object.material = Array.isArray(object.material) ? tinted : tinted[0]!;
    if (object instanceof THREE.SkinnedMesh) skeleton ??= object.skeleton;
  });
  if (!skeleton) throw new Error('character model has no skeleton');
  const bones = new Map(skeleton.bones.map((b) => [b.name, b]));

  const mixer = new THREE.AnimationMixer(body);
  const action = (name: string) => {
    const clip = model.clips.find((c) => c.name === name);
    if (!clip) return null;
    const a = mixer.clipAction(clip);
    a.play();
    a.setEffectiveWeight(0);
    return a;
  };
  const idle = action('idle');
  const walk = action('walk');
  const run = action('run');

  const arms = (['Left', 'Right'] as const).map((side) => ({
    side: side === 'Left' ? 1 : -1,
    upper: bones.get(`mixamorig${side}Arm`),
    lower: bones.get(`mixamorig${side}ForeArm`),
    hand: bones.get(`mixamorig${side}Hand`),
  }));

  let lastTime: number | null = null;
  const lastPosition = new THREE.Vector3();
  let speed = 0;
  let forwardness = 1;
  const states = new Map<string, { position: THREE.Vector3; quaternion: THREE.Quaternion; velocity: THREE.Vector3 }>();
  let statesTime: number | null = null;

  const scratch = {
    velocity: new THREE.Vector3(),
    forward: new THREE.Vector3(),
    target: new THREE.Vector3(),
    right: new THREE.Vector3(),
  };

  function setBlend(dt: number) {
    // Weights: idle at rest, walk at low speed, run above.
    const walkT = THREE.MathUtils.clamp(speed / WALK_CLIP_SPEED, 0, 1);
    const runT = THREE.MathUtils.clamp((speed - WALK_CLIP_SPEED) / (RUN_CLIP_SPEED - WALK_CLIP_SPEED), 0, 1);
    const weights = { idle: 1 - walkT, walk: walkT * (1 - runT), run: walkT * runT };
    // Backpedalling plays the walk in reverse instead of running.
    if (forwardness < -0.3) {
      weights.walk += weights.run;
      weights.run = 0;
    }
    idle?.setEffectiveWeight(weights.idle);
    walk?.setEffectiveWeight(weights.walk);
    run?.setEffectiveWeight(weights.run);
    const direction = forwardness < -0.3 ? -1 : 1;
    walk?.setEffectiveTimeScale(direction * THREE.MathUtils.clamp(speed / WALK_CLIP_SPEED, 0.6, 2));
    run?.setEffectiveTimeScale(THREE.MathUtils.clamp(speed / RUN_CLIP_SPEED, 0.7, 1.8));
    mixer.update(dt);
  }

  function reachArms(reach: ReachTarget) {
    const w = THREE.MathUtils.clamp(reach.weight, 0, 1);
    if (w <= 0) return;
    root.updateMatrixWorld(true);
    // Each hand goes to its own side of the ball.
    scratch.right.set(-1, 0, 0).applyQuaternion(root.quaternion);
    for (const arm of arms) {
      if (!arm.upper || !arm.lower || !arm.hand) continue;
      const hand = arm.hand.getWorldPosition(new THREE.Vector3());
      scratch.target
        .copy(reach.ball)
        .addScaledVector(scratch.right, -arm.side * 0.12)
        .sub(hand)
        .multiplyScalar(w)
        .add(hand);
      // Elbows point down, out to their side and a little back.
      const pole = arm.upper
        .getWorldPosition(new THREE.Vector3())
        .add(new THREE.Vector3(arm.side * 0.5, -1, -0.3).applyQuaternion(root.quaternion));
      solveTwoBoneIk(arm.upper, arm.lower, arm.hand, scratch.target, pole);
    }
  }

  function recordBoneStates(time: number) {
    const dt = statesTime === null ? 0 : time - statesTime;
    if (statesTime !== null && dt <= 0) return;
    for (const bone of skeleton!.bones) {
      const position = bone.getWorldPosition(new THREE.Vector3());
      const quaternion = bone.getWorldQuaternion(new THREE.Quaternion());
      const previous = states.get(bone.name);
      const velocity =
        previous && dt > 0
          ? position.clone().sub(previous.position).divideScalar(dt)
          : new THREE.Vector3();
      if (velocity.length() > TELEPORT_SPEED) velocity.set(0, 0, 0);
      states.set(bone.name, { position, quaternion, velocity });
    }
    statesTime = time;
  }

  return {
    root,
    skeleton,
    bone: (name) => bones.get(name),
    update(position, rotation, time, reach) {
      root.position.set(position.x, position.y - CAPSULE_CENTRE_TO_FEET, position.z);
      root.quaternion.set(rotation.x, rotation.y, rotation.z, rotation.w);

      const dt = lastTime === null ? 0 : Math.max(0, time - lastTime);
      if (dt > 0) {
        scratch.velocity.copy(root.position).sub(lastPosition).divideScalar(dt);
        scratch.velocity.y = 0;
        let measured = scratch.velocity.length();
        if (measured > TELEPORT_SPEED) measured = 0;
        const k = 1 - Math.exp(-SPEED_SMOOTHING * dt);
        speed += (measured - speed) * k;
        if (measured > 0.3) {
          scratch.forward.set(0, 0, 1).applyQuaternion(root.quaternion);
          const along = scratch.forward.dot(scratch.velocity) / measured;
          forwardness += (along - forwardness) * k;
        }
      }
      lastTime = time;
      lastPosition.copy(root.position);

      setBlend(dt);
      if (reach) reachArms(reach);
      root.updateMatrixWorld(true);
      recordBoneStates(time);
    },
    boneStates: () => states,
  };
}

const ik = {
  a: new THREE.Vector3(),
  b: new THREE.Vector3(),
  c: new THREE.Vector3(),
  t: new THREE.Vector3(),
  axis: new THREE.Vector3(),
  perp: new THREE.Vector3(),
  elbow: new THREE.Vector3(),
  from: new THREE.Vector3(),
  to: new THREE.Vector3(),
  delta: new THREE.Quaternion(),
};

/**
 * Analytic two-bone IK: bends `upper` and `lower` so `end` reaches `target` (clamped to the
 * arm's length), with the middle joint bent toward `pole`. Leaves twist as animated.
 */
function solveTwoBoneIk(
  upper: THREE.Bone,
  lower: THREE.Bone,
  end: THREE.Bone,
  target: THREE.Vector3,
  pole: THREE.Vector3,
) {
  upper.updateWorldMatrix(true, true);
  const { a, b, c, t, axis, perp, elbow } = ik;
  upper.getWorldPosition(a);
  lower.getWorldPosition(b);
  end.getWorldPosition(c);
  const lab = a.distanceTo(b);
  const lbc = b.distanceTo(c);
  if (lab < 1e-5 || lbc < 1e-5) return;

  axis.copy(target).sub(a);
  const lat = THREE.MathUtils.clamp(axis.length(), Math.abs(lab - lbc) + 1e-4, lab + lbc - 1e-4);
  if (axis.lengthSq() < 1e-10) return;
  axis.normalize();
  t.copy(a).addScaledVector(axis, lat);

  // Elbow: distance x along a->t, offset h toward the pole.
  const x = (lab * lab - lbc * lbc + lat * lat) / (2 * lat);
  const h = Math.sqrt(Math.max(0, lab * lab - x * x));
  perp.copy(pole).sub(a);
  perp.addScaledVector(axis, -perp.dot(axis));
  if (perp.lengthSq() < 1e-10) {
    perp.copy(b).sub(a);
    perp.addScaledVector(axis, -perp.dot(axis));
  }
  if (perp.lengthSq() < 1e-10) return;
  perp.normalize();
  elbow.copy(a).addScaledVector(axis, x).addScaledVector(perp, h);

  aimBone(upper, a, b, elbow);
  lower.updateWorldMatrix(true, true);
  end.updateWorldMatrix(true, false);
  lower.getWorldPosition(b);
  end.getWorldPosition(c);
  aimBone(lower, b, c, t);
  end.updateWorldMatrix(true, false);
}

/** Rotates `bone` (at `origin`) in world space so the point `from` swings onto `to`. */
function aimBone(bone: THREE.Bone, origin: THREE.Vector3, from: THREE.Vector3, to: THREE.Vector3) {
  ik.from.copy(from).sub(origin).normalize();
  ik.to.copy(to).sub(origin).normalize();
  ik.delta.setFromUnitVectors(ik.from, ik.to);
  // new local = inverse(parentWorld) * delta * parentWorld * local
  const parentWorld = new THREE.Quaternion();
  bone.parent?.getWorldQuaternion(parentWorld);
  const parentInverse = parentWorld.clone().invert();
  bone.quaternion.premultiply(parentWorld).premultiply(ik.delta).premultiply(parentInverse);
  bone.updateWorldMatrix(false, true);
}
