import type { ControlIntent, JukeRequest } from '../simulation';

/** Radians of heading change per pixel of mouse movement at a sensitivity multiplier of 1. */
const BASE_SENSITIVITY = 0.0025;
const MAX_PITCH = 0.6;
const MIN_PITCH = -0.35;

export interface InputAdapter {
  /** The control intent for the next simulation step. Consumes any pending Juke request. */
  intent(): ControlIntent;
  /** Current heading, without consuming input (for the camera). */
  heading(): number;
  /** Camera pitch from vertical mouse movement (presentation only, not part of the intent). */
  pitch(): number;
  isLocked(): boolean;
  /**
   * Whether the player asked for the next Return (Enter, or a click while playing) since the last
   * call. Consumes the request.
   */
  takeNextReturnRequest(): boolean;
  /** Sets the mouse sensitivity multiplier (1 = default) from the settings panel. */
  setSensitivity(multiplier: number): void;
}

/**
 * Turns the mouse and W/A/S/D/Shift into a control intent in the Returner's world terms, and
 * owns pointer lock. Clicking `lockTarget` captures the mouse; that click never counts as a
 * next-Return request. A/D request a Juke left/right
 * (never strafing): one request per key press, delivered in the next intent. Esc releases pointer lock
 * (handled by the browser; `onLockChange(false)` lets the shell open settings); Space is
 * deliberately unbound. Enter or a click while the mouse is captured
 * requests the next Return.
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
  // A Juke pressed since the last intent; consumed by the next intent so a held key Jukes once.
  let pendingJuke: JukeRequest = 'none';
  let nextReturnRequested = false;
  let sensitivity = BASE_SENSITIVITY;

  lockTarget.addEventListener('click', () => {
    // Browsers refuse a re-lock shortly after Esc; the player just clicks again.
    if (!locked) Promise.resolve(lockTarget.requestPointerLock()).catch(() => {});
    else nextReturnRequested = true;
  });
  document.addEventListener('pointerlockchange', () => {
    locked = document.pointerLockElement === lockTarget;
    if (!locked) {
      held.clear();
      pendingJuke = 'none';
    }
    onLockChange(locked);
  });
  document.addEventListener('mousemove', (e) => {
    if (!locked) return;
    heading -= e.movementX * sensitivity;
    pitch = Math.max(MIN_PITCH, Math.min(MAX_PITCH, pitch + e.movementY * sensitivity));
  });
  window.addEventListener('keydown', (e) => {
    if (!locked) return;
    held.add(e.code);
    if (e.repeat) return;
    if (e.code === 'KeyA') pendingJuke = 'left';
    if (e.code === 'KeyD') pendingJuke = 'right';
    if (e.code === 'Enter' || e.code === 'NumpadEnter') nextReturnRequested = true;
  });
  window.addEventListener('keyup', (e) => held.delete(e.code));
  window.addEventListener('blur', () => held.clear());

  return {
    intent() {
      const forward = held.has('KeyW') ? 1 : 0;
      const back = held.has('KeyS') ? 1 : 0;
      const juke = pendingJuke;
      pendingJuke = 'none';
      return {
        heading,
        move: forward - back,
        sprint: held.has('ShiftLeft') || held.has('ShiftRight'),
        juke,
      };
    },
    heading: () => heading,
    pitch: () => pitch,
    isLocked: () => locked,
    takeNextReturnRequest() {
      const requested = nextReturnRequested;
      nextReturnRequested = false;
      return requested;
    },
    setSensitivity(multiplier) {
      sensitivity = BASE_SENSITIVITY * multiplier;
    },
  };
}
