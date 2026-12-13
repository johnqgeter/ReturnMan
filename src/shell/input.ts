import type { ControlIntent, JukeRequest } from '../simulation';

/** Radians of heading change per pixel of mouse movement at a sensitivity multiplier of 1. */
const BASE_SENSITIVITY = 0.0030;
const MAX_PITCH = 0.6;
const MIN_PITCH = -0.35;
/**
 * A second press of A or D within this many milliseconds of the first is a double-tap, which
 * Jukes that way. Shorter makes accidental Jukes rarer; longer makes them easier to trigger.
 */
const DOUBLE_TAP_MS = 250;
/**
 * A single mousemove reporting more than this many pixels is a known browser glitch (Chrome on
 * Windows can emit one huge spike, often right after pointer lock starts), not a real flick, so
 * it is ignored rather than snapping the camera around.
 */
const MAX_MOVEMENT_PX = 400;

/**
 * Requests pointer lock with raw, unaccelerated mouse input where the browser supports it.
 * Without it, Chrome on Windows derives movement from the hidden cursor's position, which can
 * stall ("stuck look") when that cursor reaches a screen edge, and applies OS acceleration.
 * Browsers that don't support raw input reject the option, so fall back to a plain lock.
 */
function requestRawPointerLock(target: HTMLElement): Promise<void> {
  const plain = () => Promise.resolve(target.requestPointerLock());
  try {
    return Promise.resolve(target.requestPointerLock({ unadjustedMovement: true })).catch(
      (error: unknown) =>
        error instanceof DOMException && error.name === 'NotSupportedError' ? plain() : Promise.reject(error),
    );
  } catch {
    return plain();
  }
}

export interface InputAdapter {
  /** The control intent for the next simulation step. Consumes any pending Juke or Truck request. */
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
 * Turns the mouse and W/A/S/D/Shift/Space into a control intent in the Returner's world terms, and
 * owns pointer lock. Clicking `lockTarget` captures the mouse; that click never counts as a
 * next-Return request. Holding A/D moves sideways (strafe) left/right; double-tapping A or D
 * (two presses within DOUBLE_TAP_MS) requests a Juke that way, delivered once in the next intent.
 * A single tap or a hold never Jukes. Each press of Space requests a Truck, delivered once in the
 * next intent. Esc releases pointer lock (handled by the browser; `onLockChange(false)` lets the
 * shell open settings). Enter or a click while the mouse is captured requests the next Return.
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
  // Likewise a Truck: one per press, so holding Space or its key repeat never Trucks again.
  let pendingTruck = false;
  // The last A/D press, to spot a double-tap; cleared once it has made a Juke.
  let lastSidePress: { code: string; at: number } | null = null;
  let nextReturnRequested = false;
  let sensitivity = BASE_SENSITIVITY;

  lockTarget.addEventListener('click', () => {
    // Browsers refuse a re-lock shortly after Esc; the player just clicks again.
    if (!locked) requestRawPointerLock(lockTarget).catch(() => {});
    else nextReturnRequested = true;
  });
  document.addEventListener('pointerlockchange', () => {
    locked = document.pointerLockElement === lockTarget;
    if (!locked) {
      held.clear();
      pendingJuke = 'none';
      pendingTruck = false;
      lastSidePress = null;
    }
    onLockChange(locked);
  });
  document.addEventListener('mousemove', (e) => {
    if (!locked) return;
    if (Math.abs(e.movementX) > MAX_MOVEMENT_PX || Math.abs(e.movementY) > MAX_MOVEMENT_PX) return;
    heading -= e.movementX * sensitivity;
    pitch = Math.max(MIN_PITCH, Math.min(MAX_PITCH, pitch + e.movementY * sensitivity));
  });
  window.addEventListener('keydown', (e) => {
    if (!locked) return;
    held.add(e.code);
    // Space would otherwise press whatever settings control still has focus.
    if (e.code === 'Space') e.preventDefault();
    if (e.repeat) return;
    if (e.code === 'Space') pendingTruck = true;
    if (e.code === 'KeyA' || e.code === 'KeyD') {
      const doubleTap = lastSidePress?.code === e.code && e.timeStamp - lastSidePress.at <= DOUBLE_TAP_MS;
      if (doubleTap) pendingJuke = e.code === 'KeyA' ? 'left' : 'right';
      // A third quick press starts a new double-tap rather than Juking again.
      lastSidePress = doubleTap ? null : { code: e.code, at: e.timeStamp };
    }
    if (e.code === 'Enter' || e.code === 'NumpadEnter') nextReturnRequested = true;
  });
  window.addEventListener('keyup', (e) => held.delete(e.code));
  window.addEventListener('blur', () => held.clear());

  return {
    intent() {
      const forward = held.has('KeyW') ? 1 : 0;
      const back = held.has('KeyS') ? 1 : 0;
      const right = held.has('KeyD') ? 1 : 0;
      const left = held.has('KeyA') ? 1 : 0;
      const juke = pendingJuke;
      pendingJuke = 'none';
      const truck = pendingTruck;
      pendingTruck = false;
      return {
        heading,
        move: forward - back,
        strafe: right - left,
        sprint: held.has('ShiftLeft') || held.has('ShiftRight'),
        juke,
        truck,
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
