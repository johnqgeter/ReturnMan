/** How often the numbers refresh, in ms; averaging over this window keeps them readable. */
const REFRESH_MS = 500;

export interface PerfOverlay {
  /**
   * Records one rendered frame: `frameMs` since the previous frame, and `stepMs` spent in
   * `simulation.step` over `steps` steps this frame.
   */
  frame(frameMs: number, stepMs: number, steps: number): void;
}

/** F3 toggles a corner readout of frames per second, frame time and simulation step time. Off by default. */
export function createPerfOverlay(container: HTMLElement): PerfOverlay {
  const panel = document.createElement('div');
  panel.id = 'perf';
  panel.hidden = true;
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

  return {
    frame(ms, simMs, simSteps) {
      frames++;
      frameMs += ms;
      maxFrameMs = Math.max(maxFrameMs, ms);
      steps += simSteps;
      stepMs += simMs;
      if (frameMs < REFRESH_MS) return;
      if (!panel.hidden) {
        const step = steps > 0 ? `${(stepMs / steps).toFixed(2)} ms` : 'paused';
        panel.textContent =
          `${Math.round((frames * 1000) / frameMs)} fps\n` +
          `frame ${(frameMs / frames).toFixed(1)} ms (max ${maxFrameMs.toFixed(1)})\n` +
          `sim step ${step} (avg per step)`;
      }
      frames = frameMs = maxFrameMs = steps = stepMs = 0;
    },
  };
}
