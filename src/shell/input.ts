import type { ControlIntent } from '../simulation';

/** Radians of heading change per pixel of mouse movement. */
const DEFAULT_SENSITIVITY = 0.0025;
const MAX_PITCH = 0.6;
const MIN_PITCH = -0.35;

export interface InputAdapter {
  /** The control intent for the next simulation step. */
  intent(): ControlIntent;
  /** Camera pitch from vertical mouse movement (presentation only, not part of the intent). */
  pitch(): number;
  isLocked(): boolean;
}

/**
 * Turns the mouse and W/S/Shift into a control intent in the Returner's world terms, and owns
 * pointer lock. Clicking `lockTarget` captures the mouse. A/D (Jukes) and Esc (settings) are
 * wired by later tickets; Space is deliberately unbound.
 */
export function createInputAdapter(
  lockTarget: HTMLElement,
  onLockChange: (locked: boolean) => void,
): InputAdapter {
  const held = new Set<string>();
  // Heading 0 faces downfield (+z). Turning the mouse right turns the Returner to their right,
  // which is toward -x when facing +z.
  let heading = 0;
  let pitch = 0.15;
  let locked = false;

  lockTarget.addEventListener('click', () => {
    if (!locked) void lockTarget.requestPointerLock();
  });
  document.addEventListener('pointerlockchange', () => {
    locked = document.pointerLockElement === lockTarget;
    if (!locked) held.clear();
    onLockChange(locked);
  });
  document.addEventListener('mousemove', (e) => {
    if (!locked) return;
    heading -= e.movementX * DEFAULT_SENSITIVITY;
    pitch = Math.max(MIN_PITCH, Math.min(MAX_PITCH, pitch + e.movementY * DEFAULT_SENSITIVITY));
  });
  window.addEventListener('keydown', (e) => {
    if (locked) held.add(e.code);
  });
  window.addEventListener('keyup', (e) => held.delete(e.code));
  window.addEventListener('blur', () => held.clear());

  return {
    intent() {
      const forward = held.has('KeyW') ? 1 : 0;
      const back = held.has('KeyS') ? 1 : 0;
      return {
        heading,
        move: forward - back,
        sprint: held.has('ShiftLeft') || held.has('ShiftRight'),
        juke: 'none',
      };
    },
    pitch: () => pitch,
    isLocked: () => locked,
  };
}
