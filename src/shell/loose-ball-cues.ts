import * as THREE from 'three';
import type { Vec3 } from '../simulation';

/** Gap between the edge marker and the edge of the screen, in pixels. */
const EDGE_MARGIN = 36;

export interface LooseBallCues {
  /** Plays the sound cue for a Muff: the ball has come loose. */
  muff(): void;
  /**
   * Shows an arrow at the edge of the screen pointing at the Loose Ball at `ball` while it is
   * off-screen (or behind the camera); hidden when `ball` is null or on screen. Call after the
   * frame is rendered, so the camera's matrices are current.
   */
  update(camera: THREE.Camera, ball: Vec3 | null): void;
}

export function createLooseBallCues(container: HTMLElement): LooseBallCues {
  const arrow = document.createElement('div');
  arrow.id = 'loose-ball-arrow';
  arrow.textContent = '▲';
  arrow.hidden = true;
  container.appendChild(arrow);

  // Created on the first Muff, which comes after the click that captured the mouse, so the
  // browser lets it play.
  let audio: AudioContext | null = null;
  const inCamera = new THREE.Vector3();
  const projected = new THREE.Vector3();

  return {
    muff() {
      audio ??= new AudioContext();
      const now = audio.currentTime;
      // Two quick falling square-wave blips: an alarm that reads as "uh-oh".
      for (const [start, frequency] of [[0, 880], [0.12, 520]] as const) {
        const oscillator = audio.createOscillator();
        const gain = audio.createGain();
        oscillator.type = 'square';
        oscillator.frequency.value = frequency;
        gain.gain.setValueAtTime(0.12, now + start);
        gain.gain.exponentialRampToValueAtTime(0.001, now + start + 0.11);
        oscillator.connect(gain).connect(audio.destination);
        oscillator.start(now + start);
        oscillator.stop(now + start + 0.12);
      }
    },
    update(camera, ball) {
      if (!ball) {
        arrow.hidden = true;
        return;
      }
      // In camera space the screen's right is +x, up is +y, and the view looks down -z.
      inCamera.set(ball.x, ball.y, ball.z).applyMatrix4(camera.matrixWorldInverse);
      projected.set(ball.x, ball.y, ball.z).project(camera);
      const onScreen = inCamera.z < 0 && Math.abs(projected.x) <= 1 && Math.abs(projected.y) <= 1;
      arrow.hidden = onScreen;
      if (onScreen) return;
      // On screen, the ball's direction from the centre (in pixels) is along its camera-space
      // (x, y), whether it is in front of the camera or behind it; straight behind points down.
      const length = Math.hypot(inCamera.x, inCamera.y);
      const dx = length > 1e-6 ? inCamera.x / length : 0;
      const dy = length > 1e-6 ? inCamera.y / length : -1;
      const halfWidth = window.innerWidth / 2 - EDGE_MARGIN;
      const halfHeight = window.innerHeight / 2 - EDGE_MARGIN;
      const toEdge = Math.min(halfWidth / Math.max(Math.abs(dx), 1e-6), halfHeight / Math.max(Math.abs(dy), 1e-6));
      const x = window.innerWidth / 2 + dx * toEdge;
      const y = window.innerHeight / 2 - dy * toEdge;
      arrow.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%) rotate(${Math.atan2(dx, dy)}rad)`;
    },
  };
}
