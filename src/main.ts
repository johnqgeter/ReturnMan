import { createSimulation, STEP_SECONDS, type Vec3, type WorldSnapshot } from './simulation';
import { createCameraRig } from './shell/camera';
import { createHud } from './shell/hud';
import { createInputAdapter } from './shell/input';
import { interpolateBodies, interpolateTruckProgress } from './shell/interpolate';
import { createLocalStorageBestReturnStore } from './shell/local-storage-best-return-store';
import { createLooseBallCues } from './shell/loose-ball-cues';
import { createPerfOverlay } from './shell/perf-overlay';
import { createRenderer } from './shell/renderer';
import { clipTackle, createReplay, SECONDS_AFTER_HIT, type Replay, type TackleClip } from './shell/replay';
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
      difficulty: settings.difficulty,
      tuning: {
        ...(settings.defenders ? {} : { kickingTeamSize: 0 }),
        ...(settings.blockers ? {} : { blockerCount: 0 }),
      },
    });
  let simulation = await newSimulation();
  const renderer = createRenderer(document.body);
  const cameraRig = createCameraRig();
  const hud = createHud(document.body);
  const perfOverlay = createPerfOverlay(document.body, settings.perfOverlay);
  const looseBallCues = createLooseBallCues(document.body);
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
    const teamsChanged =
      next.defenders !== settings.defenders ||
      next.blockers !== settings.blockers ||
      next.difficulty !== settings.difficulty;
    settings = next;
    input.setSensitivity(settings.mouseSensitivity);
    perfOverlay.setVisible(settings.perfOverlay);
    // Changing the Difficulty or toggling the Defenders or the Blockers rebuilds the simulation with a fresh Return (testing aid).
    if (teamsChanged) {
      void newSimulation().then((rebuilt) => {
        simulation = rebuilt;
        pendingTackle = null;
        lastTackle = null;
        replay = null;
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
  // The latest Tackle until its aftermath has been recorded, then clipped into lastTackle.
  let pendingTackle: { step: number; spot: Vec3; bigHit: boolean } | null = null;
  let lastTackle: TackleClip | null = null;
  // While a replay plays the simulation does not step (ADR 0002).
  let replay: Replay | null = null;

  function clipPendingTackle() {
    if (!pendingTackle) return;
    lastTackle = clipTackle(simulation.recording(), pendingTackle.step, pendingTackle.spot);
    // A Big Hit replays automatically; it is not left for the player to find.
    if (pendingTackle.bigHit) replay = createReplay(lastTackle);
    pendingTackle = null;
  }

  // Captures keys before the input adapter: during a replay any key only skips it. R replays the
  // most recent Tackle while the Return's result is showing.
  window.addEventListener(
    'keydown',
    (e) => {
      if (!input.isLocked() || e.repeat) return;
      if (replay) {
        replay = null;
        e.stopImmediatePropagation();
      } else if (e.code === 'KeyR' && current.phase === 'ended' && lastTackle) {
        replay = createReplay(lastTackle);
      }
    },
    { capture: true },
  );

  function frame(now: number) {
    // The simulation is paused while the mouse is released (before the first click and while
    // settings are open): no time accumulates, so play resumes exactly where it stopped.
    if (input.isLocked() && !replay) {
      accumulator += Math.min((now - lastTime) / 1000, MAX_STEPS_PER_FRAME * STEP_SECONDS);
    }
    const frameMs = now - lastTime;
    lastTime = now;
    // A next-kick request counts only once the Return has ended; earlier ones (and clicks during a
    // replay) are dropped.
    if (input.takeNextReturnRequest() && current.phase === 'ended' && !replay) {
      // A next kick before the Tackle's aftermath is recorded clips what there is, without a replay.
      if (pendingTackle) pendingTackle.bigHit = false;
      clipPendingTackle();
      simulation.startNextReturn();
      current = simulation.snapshot();
      previous = current;
    }
    let stepMs = 0;
    let steps = 0;
    let maxStepMs = 0;
    while (accumulator >= STEP_SECONDS && !replay) {
      const stepStart = performance.now();
      const events = simulation.step(input.intent());
      const thisStepMs = performance.now() - stepStart;
      stepMs += thisStepMs;
      maxStepMs = Math.max(maxStepMs, thisStepMs);
      steps++;
      previous = current;
      current = simulation.snapshot();
      accumulator -= STEP_SECONDS;
      for (const event of events) {
        if (event.type === 'tackle') pendingTackle = { step: current.step, spot: event.spot, bigHit: false };
        if (event.type === 'big-hit' && pendingTackle) pendingTackle.bigHit = true;
        if (event.type === 'muff') looseBallCues.muff();
        if (event.type === 'truck' && event.outcome === 'won') hud.trucked(current.step);
      }
      if (pendingTackle && current.step - pendingTackle.step >= Math.round(SECONDS_AFTER_HIT / STEP_SECONDS)) {
        clipPendingTackle();
      }
    }

    // The replay advances only while the mouse is captured, like the simulation.
    const replayed = replay?.advance(input.isLocked() ? frameMs / 1000 : 0) ?? null;
    if (!replayed) replay = null;

    const alpha = accumulator / STEP_SECONDS;
    const bodies = replayed?.bodies ?? interpolateBodies(previous, current, alpha);
    const returner = bodies.find((b) => b.id === 'returner');
    if (replay) {
      replay.placeCamera(renderer.camera);
    } else if (returner) {
      cameraRig.place(renderer.camera, returner, input.heading(), input.pitch(), current);
    }
    // The Landing Marker shows only while the kick is in the air.
    // The Landing Marker setting only hides it; the simulation still computes it.
    const marker =
      settings.landingMarker && current.ball.state === 'in-flight' ? current.landingMarker : null;
    renderer.draw(bodies, marker, {
      snapshot: current,
      time: replayed?.time ?? (previous.step + (current.step - previous.step) * alpha) * STEP_SECONDS,
      truckProgress: replayed?.truckProgress ?? interpolateTruckProgress(previous, current, alpha),
    });
    const ball = bodies.find((b) => b.id === 'ball');
    looseBallCues.update(renderer.camera, current.phase === 'loose-ball' && !replay && ball ? ball.position : null);
    hud.update(current, replay !== null, lastTackle !== null);
    perfOverlay.frame({
      frameMs,
      stepMs,
      steps,
      maxStepMs,
      context: `phase ${current.phase}, ${current.bodies.length} bodies${replay ? ', replaying' : ''}`,
    });
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

void boot();
