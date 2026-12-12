import { createSimulation, STEP_SECONDS, type WorldSnapshot } from './simulation';
import { createCameraRig } from './shell/camera';
import { createHud } from './shell/hud';
import { createInputAdapter } from './shell/input';
import { interpolateBodies } from './shell/interpolate';
import { createLocalStorageBestReturnStore } from './shell/local-storage-best-return-store';
import { createPerfOverlay } from './shell/perf-overlay';
import { createRenderer } from './shell/renderer';
import { createSettingsPanel, loadSettings } from './shell/settings';

/** Cap on simulation catch-up after a stall (e.g. a background tab), in steps per frame. */
const MAX_STEPS_PER_FRAME = 5;

async function boot() {
  const overlay = document.getElementById('overlay');
  const overlayPrompt = document.getElementById('overlay-prompt');
  if (!overlay || !overlayPrompt) throw new Error('missing #overlay');

  let settings = loadSettings();
  const newSimulation = () =>
    createSimulation({
      seed: Math.floor(Math.random() * 2 ** 31),
      storage: createLocalStorageBestReturnStore(),
      defender: settings.defender,
    });
  let simulation = await newSimulation();
  const renderer = createRenderer(document.body);
  const cameraRig = createCameraRig();
  const hud = createHud(document.body);
  const perfOverlay = createPerfOverlay(document.body);
  // Losing pointer lock (Esc, or the browser releasing it) after play has begun opens settings.
  // Clicking outside the panel re-locks; clicks inside it stay in the panel.
  let hasPlayed = false;
  const input = createInputAdapter(document.body, (locked) => {
    overlay.classList.toggle('hidden', locked);
    if (locked && !hasPlayed) {
      hasPlayed = true;
      overlayPrompt.innerHTML = 'Click to resume';
      overlay.append(settingsPanel.element);
    }
  });
  input.setSensitivity(settings.mouseSensitivity);
  const settingsPanel = createSettingsPanel(settings, (next) => {
    const defenderChanged = next.defender !== settings.defender;
    settings = next;
    input.setSensitivity(settings.mouseSensitivity);
    // Toggling the Defender rebuilds the simulation with a fresh Return (testing aid).
    if (defenderChanged) {
      void newSimulation().then((rebuilt) => {
        simulation = rebuilt;
        current = simulation.snapshot();
        previous = current;
        accumulator = 0;
      });
    }
  });

  let previous: WorldSnapshot = simulation.snapshot();
  let current: WorldSnapshot = previous;
  let accumulator = 0;
  let lastTime = performance.now();

  function frame(now: number) {
    // The simulation is paused while the mouse is released (before the first click and while
    // settings are open): no time accumulates, so play resumes exactly where it stopped.
    if (input.isLocked()) {
      accumulator += Math.min((now - lastTime) / 1000, MAX_STEPS_PER_FRAME * STEP_SECONDS);
    }
    const frameMs = now - lastTime;
    lastTime = now;
    // A next-kick request counts only once the Return has ended; earlier ones are dropped.
    if (input.takeNextReturnRequest() && current.phase === 'ended') {
      simulation.startNextReturn();
      current = simulation.snapshot();
      previous = current;
    }
    let stepMs = 0;
    let steps = 0;
    while (accumulator >= STEP_SECONDS) {
      const stepStart = performance.now();
      simulation.step(input.intent());
      stepMs += performance.now() - stepStart;
      steps++;
      previous = current;
      current = simulation.snapshot();
      accumulator -= STEP_SECONDS;
    }

    const alpha = accumulator / STEP_SECONDS;
    const bodies = interpolateBodies(previous, current, alpha);
    const returner = bodies.find((b) => b.id === 'returner');
    if (returner) {
      cameraRig.place(renderer.camera, returner, input.heading(), input.pitch(), current);
    }
    // The Landing Marker shows only while the kick is in the air.
    // The Landing Marker setting only hides it; the simulation still computes it.
    const marker =
      settings.landingMarker && current.ball.state === 'in-flight' ? current.landingMarker : null;
    renderer.draw(bodies, marker, {
      snapshot: current,
      time: (previous.step + (current.step - previous.step) * alpha) * STEP_SECONDS,
    });
    hud.update(current);
    perfOverlay.frame(frameMs, stepMs, steps);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

void boot();
