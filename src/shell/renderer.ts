import * as THREE from 'three';
import { FIELD, YARD, type Vec3, type WorldSnapshot } from '../simulation';
import {
  createCharacterView,
  loadCharacterModel,
  type CharacterModel,
  type CharacterTint,
  type CharacterView,
  type PartPose,
} from './character-view';
import type { InterpolatedBody } from './interpolate';

const RETURNER_COLOR = 0x1f5fbf;
const DEFENDER_COLOR = 0xc8282d;
const RETURNER_TINT: CharacterTint = { uniform: RETURNER_COLOR, trim: 0xf2f2f2 };
const DEFENDER_TINT: CharacterTint = { uniform: DEFENDER_COLOR, trim: 0x222222 };

/** The Return Team's tint for the Returner and the Blockers, or the Kicking Team's for any Defender ('defender-N' or 'kicker'). */
function tintOf(id: string): CharacterTint | undefined {
  if (id === 'returner' || id.startsWith('blocker-')) return RETURNER_TINT;
  return id === 'kicker' || id.startsWith('defender-') ? DEFENDER_TINT : undefined;
}
const BALL_COLOR = 0x7a3e12;
const LANDING_MARKER_COLOR = 0xffe14d;
const LOOSE_BALL_RING_COLOR = 0xff7a1a;

/** What the renderer needs besides the interpolated bodies. */
export interface DrawContext {
  /** The latest world snapshot (ball state, arm reach). */
  readonly snapshot: WorldSnapshot;
  /** Simulation time of the interpolated bodies, in seconds; drives the character animation. */
  readonly time: number;
  /** The Returner's Truck progress at that time (WorldSnapshot.truckProgress, interpolated). */
  readonly truckProgress: number;
}

export interface Renderer {
  readonly camera: THREE.PerspectiveCamera;
  /**
   * Places body meshes from interpolated snapshot data and shows the Landing Marker at
   * `landingMarker` (hidden when null), and a ring on the ground around a Loose Ball. Characters are placeholder capsules until the character
   * model has loaded, then animated, tinted models. The renderer never reads physics.
   */
  draw(bodies: readonly InterpolatedBody[], landingMarker: Vec3 | null, context: DrawContext): void;
  /** The visual rig of a character ('returner' or a Defender's ID), once the model has loaded. */
  characterView(id: string): CharacterView | undefined;
}

export function createRenderer(container: HTMLElement): Renderer {
  const webgl = new THREE.WebGLRenderer({ antialias: true });
  webgl.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  webgl.setSize(window.innerWidth, window.innerHeight);
  container.appendChild(webgl.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x87b5e0);
  scene.fog = new THREE.Fog(0x87b5e0, 80, 220);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x335533, 1.2));
  const sun = new THREE.DirectionalLight(0xffffff, 1.4);
  sun.position.set(30, 60, 20);
  scene.add(sun);

  scene.add(createField());

  const camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.1, 500);
  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    webgl.setSize(window.innerWidth, window.innerHeight);
  });

  const meshes = new Map<string, THREE.Object3D>();
  const views = new Map<string, CharacterView>();
  const marker = createGroundMarker(LANDING_MARKER_COLOR);
  const looseBallRing = createGroundMarker(LOOSE_BALL_RING_COLOR);
  scene.add(marker, looseBallRing);

  // Until the model arrives (or if it fails to load) characters stay as capsules.
  let characterModel: CharacterModel | null = null;
  loadCharacterModel().then(
    (model) => {
      characterModel = model;
    },
    (error: unknown) => console.warn('Character model failed to load; keeping capsules.', error),
  );

  const ballPosition = new THREE.Vector3();

  function characterViewFor(id: string): CharacterView | undefined {
    const tint = tintOf(id);
    if (!tint || !characterModel) return undefined;
    let view = views.get(id);
    if (!view) {
      view = createCharacterView(characterModel, tint);
      views.set(id, view);
      scene.add(view.root);
      const placeholder = meshes.get(id);
      if (placeholder) {
        scene.remove(placeholder);
        meshes.delete(id);
      }
    }
    return view;
  }

  return {
    camera,
    draw(bodies, landingMarker, { snapshot, time, truckProgress }) {
      marker.visible = landingMarker !== null;
      if (landingMarker) marker.position.set(landingMarker.x, landingMarker.y + 0.02, landingMarker.z);
      const ballBody = bodies.find((b) => b.id === 'ball');
      if (ballBody) ballPosition.set(ballBody.position.x, ballBody.position.y, ballBody.position.z);
      // The ring around a Loose Ball pulses so it catches the eye.
      looseBallRing.visible = snapshot.phase === 'loose-ball' && ballBody !== undefined;
      looseBallRing.position.set(ballPosition.x, 0.03, ballPosition.z);
      looseBallRing.scale.setScalar(0.8 + 0.15 * Math.sin(time * 10));
      const ragdolls = ragdollPartsByCharacter(bodies);
      // Bodies missing from this frame (ragdoll parts after the next Return starts) are hidden.
      for (const mesh of meshes.values()) mesh.visible = false;
      for (const body of bodies) {
        const [character, part] = body.id.split('/');
        const parts = ragdolls.get(body.id);
        const view = characterViewFor(character!);
        if (view && part) continue; // the view draws its ragdoll from the character's own body
        if (view && parts) {
          // Tackled: the skeleton follows the ragdoll (ADR 0003); the capsule is only an anchor.
          view.followRagdoll(parts, time);
          continue;
        }
        if (view) {
          // Only the Returner reaches for the ball: by the pre-catch zone while it flies, and
          // fully while it is held so the hands carry it.
          const weight =
            body.id !== 'returner' || !ballBody
              ? 0
              : snapshot.ball.state === 'held'
                ? 1
                : snapshot.armReach;
          view.update(
            body.position,
            body.rotation,
            time,
            weight > 0 ? { ball: ballPosition, weight } : null,
            body.id === 'returner' ? truckProgress : 0,
          );
          continue;
        }
        let mesh = meshes.get(body.id);
        if (!mesh) {
          mesh = createBodyMesh(body.id);
          meshes.set(body.id, mesh);
          scene.add(mesh);
        }
        // Without the model, a tackled character shows its ragdoll parts instead of its capsule.
        mesh.visible = !parts;
        mesh.position.set(body.position.x, body.position.y, body.position.z);
        mesh.quaternion.set(body.rotation.x, body.rotation.y, body.rotation.z, body.rotation.w);
      }
      webgl.render(scene, camera);
    },
    characterView: (id) => views.get(id),
  };
}

/** Each character's ragdoll parts this frame, by part name, keyed by the character's ID. */
function ragdollPartsByCharacter(bodies: readonly InterpolatedBody[]): Map<string, Map<string, PartPose>> {
  const result = new Map<string, Map<string, PartPose>>();
  for (const body of bodies) {
    const [character, part] = body.id.split('/');
    if (!part) continue;
    let parts = result.get(character!);
    if (!parts) result.set(character!, (parts = new Map()));
    parts.set(part, body);
  }
  return result;
}

function createBodyMesh(id: string): THREE.Object3D {
  if (id === 'ball') return createBallMesh();
  const [character, part] = id.split('/');
  if (part) {
    // Placeholder ragdoll part: a small block in the character's colour.
    const color = character === 'returner' ? RETURNER_COLOR : DEFENDER_COLOR;
    const size = part === 'torso' ? [0.34, 0.44, 0.22] : part === 'pelvis' ? [0.3, 0.18, 0.2] : part === 'head' ? [0.22, 0.22, 0.22] : [0.1, 0.25, 0.1];
    return new THREE.Mesh(new THREE.BoxGeometry(size[0], size[1], size[2]), new THREE.MeshStandardMaterial({ color }));
  }
  // Placeholder capsule matching the simulation's character capsule (radius 0.35, half height 0.55).
  const group = new THREE.Group();
  const color = tintOf(id)?.uniform ?? 0xcccccc;
  const capsule = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.35, 1.1, 6, 16),
    new THREE.MeshStandardMaterial({ color }),
  );
  // A nose so facing is readable.
  const nose = new THREE.Mesh(
    new THREE.BoxGeometry(0.15, 0.15, 0.3),
    new THREE.MeshStandardMaterial({ color: 0xffffff }),
  );
  nose.position.set(0, 0.45, 0.35);
  group.add(capsule, nose);
  return group;
}

function createBallMesh(): THREE.Object3D {
  // Placeholder football: a prolate spheroid around the simulation's 0.11 m ball.
  const ball = new THREE.Mesh(
    new THREE.SphereGeometry(0.11, 16, 12),
    new THREE.MeshStandardMaterial({ color: BALL_COLOR }),
  );
  ball.scale.set(1, 1, 1.5);
  return ball;
}

/** A flat ghost ring with a faint disc, lying on the field. */
function createGroundMarker(color: number): THREE.Object3D {
  const marker = new THREE.Group();
  const material = new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity: 0.75,
    depthWrite: false,
  });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.1, 40), material);
  const disc = new THREE.Mesh(
    new THREE.CircleGeometry(0.9, 40),
    new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.2,
      depthWrite: false,
    }),
  );
  for (const mesh of [ring, disc]) mesh.rotation.x = -Math.PI / 2;
  marker.add(ring, disc);
  marker.visible = false;
  return marker;
}

function createField(): THREE.Object3D {
  const field = new THREE.Group();
  const totalLength = FIELD.length + 2 * FIELD.endZoneDepth;
  const midZ = FIELD.length / 2;

  const surround = flat(FIELD.width + 30, totalLength + 30, 0x2c6b2f, -0.02);
  surround.position.z = midZ;
  const turf = flat(FIELD.width, FIELD.length, 0x3f8f3f, -0.01);
  turf.position.z = midZ;
  const ownEndZone = flat(FIELD.width, FIELD.endZoneDepth, 0x1f4f8f, -0.01);
  ownEndZone.position.z = -FIELD.endZoneDepth / 2;
  const opponentEndZone = flat(FIELD.width, FIELD.endZoneDepth, 0x8f1f1f, -0.01);
  opponentEndZone.position.z = FIELD.length + FIELD.endZoneDepth / 2;
  field.add(surround, turf, ownEndZone, opponentEndZone);

  // Yard lines every 5 yards (goal lines included), thicker every 10.
  for (let yards = 0; yards <= 100; yards += 5) {
    const line = flat(FIELD.width, yards % 10 === 0 ? 0.3 : 0.15, 0xffffff, 0);
    line.position.z = yards * YARD;
    field.add(line);
  }
  // Sidelines and end lines.
  for (const side of [-1, 1]) {
    const sideline = flat(0.3, totalLength, 0xffffff, 0);
    sideline.position.set((side * FIELD.width) / 2, 0, midZ);
    const endLine = flat(FIELD.width, 0.3, 0xffffff, 0);
    endLine.position.z = midZ + (side * totalLength) / 2;
    field.add(sideline, endLine);
  }
  return field;
}

function flat(width: number, length: number, color: number, y: number): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(width, length),
    new THREE.MeshStandardMaterial({ color }),
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = y + 0.001;
  return mesh;
}
