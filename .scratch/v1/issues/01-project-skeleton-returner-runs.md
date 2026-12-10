# 01: Project skeleton: a Returner that can run on the field

**What to build:** A playable page where the player clicks to capture the mouse and runs a placeholder capsule Returner around a full field from a third-person camera. Underneath, the game rules live in a headless simulation that tests drive in Node with a seed and scripted control intents. This is the single test seam for the whole project (see spec, Testing Decisions).

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] TypeScript + Vite + Three.js + Rapier project builds and runs in a desktop browser (ADR 0001)
- [ ] Headless simulation core with no Three.js/DOM dependency, advanced one fixed 60 Hz step at a time with a per-step control intent (heading, forward/backpedal, sprint, Juke request)
- [ ] Simulation exposes a read-only world snapshot (body transforms by stable ID, Return phase)
- [ ] Rendering is interpolated and decoupled from the physics step, reading only the world snapshot
- [ ] Field: 100 yards plus 10-yard end zones, yard lines, sidelines
- [ ] Returner is a capsule with ground detection, slope handling, and stair stepping, starting near their own 5-yard line
- [ ] W runs toward the camera's facing, S slows/backpedals, Shift sprints (unlimited); Space does nothing
- [ ] Click enters pointer lock; mouse steers; basic third-person camera follows the Returner
- [ ] One tuning configuration object holds movement and sprint speeds
- [ ] Test runner runs simulation tests in Node; first test: scripted forward intent for N steps moves the Returner downfield, sprint moves farther
