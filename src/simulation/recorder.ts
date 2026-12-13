import type { MovingBody } from './moving-body';
import type { BodyId, RecordedFrame } from './types';

interface MutableBody {
  id: BodyId;
  position: { x: number; y: number; z: number };
  rotation: { x: number; y: number; z: number; w: number };
}

interface MutableFrame {
  step: number;
  time: number;
  bodies: MutableBody[];
  truckProgress: number;
}

/**
 * Ring buffer holding the transform of every moving body, captured once per physics step
 * (ADR 0002). It only reads transforms; it never writes physics state. Frame slots and body
 * records are reused as the ring wraps, so steady-state capture allocates no frame objects.
 */
export interface SnapshotRecorder {
  capture(step: number, time: number, bodies: readonly MovingBody[], truckProgress: number): void;
  /** Recorded frames, oldest first. */
  frames(): readonly RecordedFrame[];
}

export function createSnapshotRecorder(capacity: number): SnapshotRecorder {
  const slots: MutableFrame[] = [];
  let next = 0;

  return {
    capture(step, time, bodies, truckProgress) {
      let frame = slots[next];
      if (!frame) {
        frame = { step, time, bodies: [], truckProgress };
        slots[next] = frame;
      }
      frame.step = step;
      frame.time = time;
      frame.truckProgress = truckProgress;
      // The set of bodies may change between frames (for example, ragdoll parts appearing), so
      // each frame keeps its own list, growing or trimming the reused records to fit.
      frame.bodies.length = Math.min(frame.bodies.length, bodies.length);
      for (let i = 0; i < bodies.length; i++) {
        const { id, body } = bodies[i]!;
        let record = frame.bodies[i];
        if (!record) {
          record = { id, position: { x: 0, y: 0, z: 0 }, rotation: { x: 0, y: 0, z: 0, w: 1 } };
          frame.bodies[i] = record;
        }
        record.id = id;
        const p = body.translation();
        record.position.x = p.x;
        record.position.y = p.y;
        record.position.z = p.z;
        const q = body.rotation();
        record.rotation.x = q.x;
        record.rotation.y = q.y;
        record.rotation.z = q.z;
        record.rotation.w = q.w;
      }
      next = (next + 1) % capacity;
    },
    frames() {
      if (slots.length < capacity) return slots.slice();
      return [...slots.slice(next), ...slots.slice(0, next)];
    },
  };
}
