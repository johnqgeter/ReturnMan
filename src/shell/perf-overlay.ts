/** How often the numbers refresh, in ms; averaging over this window keeps them readable. */
const REFRESH_MS = 500;
/** A frame longer than this is a hitch: it is kept on screen and logged to the console. */
const HITCH_MS = 100;

/** What one rendered frame cost. */
export interface FrameCost {
  /** Time since the previous frame. */
  readonly frameMs: number;
  /** Time spent in `simulation.step` this frame, over `steps` steps. */
  readonly stepMs: number;
  readonly steps: number;
  /** The single slowest `simulation.step` this frame. */
  readonly maxStepMs: number;
  /** What the game was doing, for the hitch log (phase, body count). */
  readonly context: string;
}

export interface PerfOverlay {
  frame(cost: FrameCost): void;
  setVisible(visible: boolean): void;
}

/**
 * A corner readout of frames per second, frame time and simulation step time, plus the most
 * recent hitch. F3 toggles it; the settings panel can keep it on. Hitches are always logged to
 * the console, visible or not, so a freeze can be diagnosed afterwards.
 */
export function createPerfOverlay(container: HTMLElement, visible: boolean): PerfOverlay {
  const panel = document.createElement('div');
  panel.id = 'perf';
  panel.hidden = !visible;
  container.appendChild(panel);
  window.addEventListener('keydown', (e) => {
    if (e.code !== 'F3') return;
    // F3 is the browser's find-next.
    e.preventDefault();
    panel.hidden = !panel.hidden;
  });

  let frames = 0;
  let frameMs = 0;
  let maxFrameMs = 0;
  let steps = 0;
  let stepMs = 0;
  let lastHitch = 'none yet';

  return {
    frame(cost) {
      if (cost.frameMs > HITCH_MS) {
        const at = new Date().toLocaleTimeString();
        lastHitch =
          `${cost.frameMs.toFixed(0)} ms at ${at}\n` +
          `  sim ${cost.stepMs.toFixed(0)} ms / ${cost.steps} steps (worst ${cost.maxStepMs.toFixed(0)})\n` +
          `  ${cost.context}`;
        console.warn(`[perf] hitch ${lastHitch.replace(/\n {2}/g, ' | ')}`);
      }
      frames++;
      frameMs += cost.frameMs;
      maxFrameMs = Math.max(maxFrameMs, cost.frameMs);
      steps += cost.steps;
      stepMs += cost.stepMs;
      if (frameMs < REFRESH_MS) return;
      if (!panel.hidden) {
        const step = steps > 0 ? `${(stepMs / steps).toFixed(2)} ms` : 'paused';
        panel.textContent =
          `${Math.round((frames * 1000) / frameMs)} fps\n` +
          `frame ${(frameMs / frames).toFixed(1)} ms (max ${maxFrameMs.toFixed(1)})\n` +
          `sim step ${step} (avg per step)\n` +
          `last hitch (>${HITCH_MS} ms): ${lastHitch}`;
      }
      frames = frameMs = maxFrameMs = steps = stepMs = 0;
    },
    setVisible(v) {
      panel.hidden = !v;
    },
  };
}
