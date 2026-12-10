import { createSimulation, STEP_SECONDS, type WorldSnapshot } from './simulation';
import { createCameraRig } from './shell/camera';
import { createInputAdapter } from './shell/input';
import { interpolateBodies } from './shell/interpolate';
import { createLocalStorageBestReturnStore } from './shell/local-storage-best-return-store';
import { createRenderer } from './shell/renderer';

/** Cap on simulation catch-up after a stall (e.g. a background tab), in steps per frame. */
const MAX_STEPS_PER_FRAME = 5;

async function boot() {
  const overlay = document.getElementById('overlay');
  if (!overlay) throw new Error('missing #overlay');

  const simulation = await createSimulation({
    seed: Math.floor(Math.random() * 2 ** 31),
    storage: createLocalStorageBestReturnStore(),
  });
  const renderer = createRenderer(document.body);
  const cameraRig = createCameraRig();
  const input = createInputAdapter(document.body, (locked) => {
    overlay.classList.toggle('hidden', locked);
  });

  let previous: WorldSnapshot = simulation.snapshot();
  let current: WorldSnapshot = previous;
  let accumulator = 0;
  let lastTime = performance.now();

  function frame(now: number) {
    accumulator += Math.min((now - lastTime) / 1000, MAX_STEPS_PER_FRAME * STEP_SECONDS);
    lastTime = now;
    while (accumulator >= STEP_SECONDS) {
      simulation.step(input.intent());
      previous = current;
      current = simulation.snapshot();
      accumulator -= STEP_SECONDS;
    }

    const bodies = interpolateBodies(previous, current, accumulator / STEP_SECONDS);
    const returner = bodies.find((b) => b.id === 'returner');
    if (returner) {
      cameraRig.place(renderer.camera, returner, input.intent().heading, input.pitch(), current);
    }
    // The Landing Marker shows only while the kick is in the air.
    const marker = current.ball.state === 'in-flight' ? current.landingMarker : null;
    renderer.draw(bodies, marker);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

void boot();
