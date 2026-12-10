import * as THREE from 'three';
import { FIELD, YARD, type Vec3 } from '../simulation';
import type { InterpolatedBody } from './interpolate';

const RETURNER_COLOR = 0x1f5fbf;
const DEFENDER_COLOR = 0xc8282d;
const BALL_COLOR = 0x7a3e12;
const LANDING_MARKER_COLOR = 0xffe14d;

export interface Renderer {
  readonly camera: THREE.PerspectiveCamera;
  /**
   * Places body meshes from interpolated snapshot data and shows the Landing Marker at
   * `landingMarker` (hidden when null). The renderer never reads physics.
   */
  draw(bodies: readonly InterpolatedBody[], landingMarker: Vec3 | null): void;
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
  const marker = createLandingMarker();
  scene.add(marker);

  return {
    camera,
    draw(bodies, landingMarker) {
      marker.visible = landingMarker !== null;
      if (landingMarker) marker.position.set(landingMarker.x, landingMarker.y + 0.02, landingMarker.z);
      for (const body of bodies) {
        let mesh = meshes.get(body.id);
        if (!mesh) {
          mesh = createBodyMesh(body.id);
          meshes.set(body.id, mesh);
          scene.add(mesh);
        }
        mesh.position.set(body.position.x, body.position.y, body.position.z);
        mesh.quaternion.set(body.rotation.x, body.rotation.y, body.rotation.z, body.rotation.w);
      }
      webgl.render(scene, camera);
    },
  };
}

function createBodyMesh(id: string): THREE.Object3D {
  if (id === 'ball') return createBallMesh();
  // Placeholder capsule matching the simulation's character capsule (radius 0.35, half height 0.55).
  const group = new THREE.Group();
  const color = id === 'returner' ? RETURNER_COLOR : id === 'defender' ? DEFENDER_COLOR : 0xcccccc;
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
function createLandingMarker(): THREE.Object3D {
  const marker = new THREE.Group();
  const material = new THREE.MeshBasicMaterial({
    color: LANDING_MARKER_COLOR,
    transparent: true,
    opacity: 0.75,
    depthWrite: false,
  });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.1, 40), material);
  const disc = new THREE.Mesh(
    new THREE.CircleGeometry(0.9, 40),
    new THREE.MeshBasicMaterial({
      color: LANDING_MARKER_COLOR,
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
