import type { ReturnEndReason, WorldSnapshot } from '../simulation';

/** Short, readable end reasons. Adding a reason to the simulation makes this fail to compile. */
const END_REASON_LABELS: Record<ReturnEndReason, string> = {
  muff: 'Muff',
};

export interface Hud {
  /** Shows the result and the next-kick prompt while the Return has ended; hidden otherwise. */
  update(snapshot: WorldSnapshot): void;
}

export function createHud(container: HTMLElement): Hud {
  const panel = document.createElement('div');
  panel.id = 'hud';
  panel.hidden = true;
  const reason = document.createElement('div');
  reason.className = 'hud-reason';
  const yards = document.createElement('div');
  yards.className = 'hud-yards';
  const prompt = document.createElement('div');
  prompt.className = 'hud-prompt';
  prompt.textContent = 'Press Enter or click for the next kick';
  panel.append(reason, yards, prompt);
  container.appendChild(panel);

  let shown: WorldSnapshot['result'] = null;

  return {
    update(snapshot) {
      const result = snapshot.phase === 'ended' ? snapshot.result : null;
      if (result === shown) return;
      shown = result;
      panel.hidden = result === null;
      if (!result) return;
      reason.textContent = END_REASON_LABELS[result.reason];
      const unit = Math.abs(result.returnYards) === 1 ? 'Return Yard' : 'Return Yards';
      yards.textContent = `${result.returnYards} ${unit}`;
    },
  };
}
