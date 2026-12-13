import {
  createSimulation,
  IDLE_INTENT,
  STEP_SECONDS,
  type ControlIntent,
  type ReturnEndReason,
  type SimulationOptions,
  type WorldSnapshot,
} from '../../src/simulation';
import { approachTheBall } from './catching';
import { createInMemoryBestReturnStore } from './in-memory-best-return-store';

/** Time stepped after each Return ends, so ragdolls fall and settle inside the measurement. */
const SETTLE_SECONDS = 3;
/** Guards against a scenario that never ends its Return. */
const MAX_RETURN_SECONDS = 40;

export interface StepTimes {
  readonly steps: number;
  readonly averageMs: number;
  readonly maxMs: number;
  /** How each measured Return ended, to check the scenario played out as intended. */
  readonly endReasons: readonly ReturnEndReason[];
  /** The most ragdolls in the world at once (each has 15 parts, IDs '<character>/<part>'). */
  readonly peakRagdolls: number;
}

const RUN_DOWNFIELD: ControlIntent = { heading: 0, move: 1, sprint: false, juke: 'none' };

/** Catches the kick, then carries it with `carry` (by default straight downfield into the coverage). */
function catchAndRun(approach: (s: WorldSnapshot) => ControlIntent, carry: ControlIntent) {
  return (snapshot: WorldSnapshot): ControlIntent => (snapshot.phase === 'carrying' ? carry : approach(snapshot));
}

/**
 * Plays one unmeasured warm-up Return (JIT, physics allocation), then `returns` full Returns, each
 * followed by a few seconds of ragdolls settling, timing only `sim.step`.
 */
export async function measureReturns(
  options: Omit<SimulationOptions, 'storage'>,
  carry = RUN_DOWNFIELD,
  returns = 5,
): Promise<StepTimes> {
  const sim = await createSimulation({ ...options, storage: createInMemoryBestReturnStore() });
  const control = catchAndRun(approachTheBall(), carry);
  const times: number[] = [];
  const endReasons: ReturnEndReason[] = [];
  let peakRagdollParts = 0;

  for (let r = 0; r <= returns; r++) {
    const measured = r > 0;
    let settleSteps = SETTLE_SECONDS / STEP_SECONDS;
    for (let i = 0; settleSteps > 0; i++) {
      if (i > MAX_RETURN_SECONDS / STEP_SECONDS) throw new Error(`Return did not end within ${MAX_RETURN_SECONDS} s`);
      const snapshot = sim.snapshot();
      const intent = snapshot.phase === 'ended' ? IDLE_INTENT : control(snapshot);
      const start = performance.now();
      sim.step(intent);
      if (measured) times.push(performance.now() - start);
      const after = sim.snapshot();
      peakRagdollParts = Math.max(peakRagdollParts, after.bodies.filter((b) => b.id.includes('/')).length);
      if (after.phase === 'ended') settleSteps--;
    }
    if (measured) endReasons.push(sim.snapshot().result!.reason);
    sim.startNextReturn();
  }

  return {
    steps: times.length,
    averageMs: times.reduce((sum, t) => sum + t, 0) / times.length,
    maxMs: Math.max(...times),
    endReasons,
    peakRagdolls: peakRagdollParts / 15,
  };
}
