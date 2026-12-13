import type { ReturnEndReason, WorldSnapshot } from '../simulation';

/** How many steps "Trucked!" stays up after a winning Truck (60 steps = 1 s). */
const TRUCKED_MESSAGE_STEPS = 60;

/** Short, readable end reasons. Adding a reason to the simulation makes this fail to compile. */
const END_REASON_LABELS: Record<ReturnEndReason, string> = {
  muff: 'Muff',
  turnover: 'Turnover',
  'out-of-bounds': 'Out of bounds',
  touchback: 'Touchback',
  safety: 'Safety',
  touchdown: 'Touchdown!',
  tackle: 'Tackled',
};

export interface Hud {
  /**
   * Shows the result, the best Return and the next-kick prompt while the Return has ended; hidden
   * otherwise, and during a replay. The best already includes the Return just finished. The prompt
   * mentions R while a Tackle can be replayed.
   */
  update(snapshot: WorldSnapshot, replaying: boolean, canReplay: boolean): void;
  /** Announces a winning Truck, made at `step`, for TRUCKED_MESSAGE_STEPS. */
  trucked(step: number): void;
}

export function createHud(container: HTMLElement): Hud {
  const panel = document.createElement('div');
  panel.id = 'hud';
  panel.hidden = true;
  const reason = document.createElement('div');
  reason.className = 'hud-reason';
  const yards = document.createElement('div');
  yards.className = 'hud-yards';
  const best = document.createElement('div');
  best.className = 'hud-best';
  const prompt = document.createElement('div');
  prompt.className = 'hud-prompt';
  panel.append(reason, yards, best, prompt);
  // The Truck cue: shown only while carrying, so a lost Truck's window (still 'trucking' after the
  // Tackle ends the Return) never shows.
  const truckCue = document.createElement('div');
  truckCue.id = 'truck-cue';
  truckCue.hidden = true;
  container.append(panel, truckCue);
  let truckedUntilStep = -1;
  let shownTruckCue: string | null = null;

  let shown: WorldSnapshot['result'] = null;
  let shownCanReplay = false;

  return {
    update(snapshot, replaying, canReplay) {
      updateTruckCue(snapshot, replaying);
      const result = snapshot.phase === 'ended' && !replaying ? snapshot.result : null;
      if (result === shown && canReplay === shownCanReplay) return;
      shown = result;
      shownCanReplay = canReplay;
      panel.hidden = result === null;
      if (!result) return;
      prompt.textContent = `Press Enter or click for the next kick${canReplay ? ', R to replay the Tackle' : ''}`;
      reason.textContent = END_REASON_LABELS[result.reason];
      yards.textContent = formatYards(result.returnYards);
      best.textContent = snapshot.bestReturn === null ? '' : `Best: ${formatYards(snapshot.bestReturn)}`;
    },
    trucked(step) {
      truckedUntilStep = step + TRUCKED_MESSAGE_STEPS;
    },
  };

  function updateTruckCue(snapshot: WorldSnapshot, replaying: boolean) {
    const carrying = snapshot.phase === 'carrying' && !replaying;
    const state = !carrying ? null : snapshot.step < truckedUntilStep ? 'trucked' : snapshot.truck === 'ready' ? null : snapshot.truck;
    if (state === shownTruckCue) return;
    shownTruckCue = state;
    truckCue.hidden = state === null;
    if (!state) return;
    truckCue.className = state;
    truckCue.textContent = state === 'trucked' ? 'Trucked!' : state === 'trucking' ? 'Truck' : 'Truck cooling down';
  }
}

function formatYards(returnYards: number): string {
  return `${returnYards} ${Math.abs(returnYards) === 1 ? 'Return Yard' : 'Return Yards'}`;
}
