# ReturnMan v1: orchestration progress report

Updated after every ticket. Branch: `v1-slice` (local commits only, nothing pushed).

## Status

| # | Ticket | Status | Commit | Tests (total) |
|---|--------|--------|--------|---------------|
| 01 | Project skeleton, Returner runs | Done | 4025d73 | 11 |
| 02 | Kick, Landing Marker, camera blend | Done | 8fe51df | 18 |
| 03 | Jukes | Done | 09634be | 25 |
| 04 | Snapshot recorder | Done | a47ac75 | 30 |
| 05 | Catching and the Return loop | Done | bbf158c | 40 |
| 06 | Out of bounds, touchdowns, best Return | Done | 98dc2e8 | 49 |
| 07 | Defender, Bump, Tackle | Done | b40486f | 58 |
| 08 | Settings panel | Done | d80c508 | 58 (shell only, no new tests) |
| 09 | Mixamo characters and arm IK | Done | (see git log) | 62 |
| 10 | Ragdolls on Tackle | Not started | | |

Each ticket was built by a subagent using the `tdd` skill, testing only through the headless simulation (`createSimulation` / `step` / `snapshot` / `recording`). Before each commit I ran `npm test`, `npm run typecheck` and `npm run build`; all passed.

## Notes per ticket

- **01**: TypeScript strict, Vite, Three.js, `@dimforge/rapier3d-compat`, Vitest. The core is in `src/simulation/` and the browser shell is in `src/shell/` and `src/main.ts`. Units are metres; the Returner's own goal line is at z = 0 and +z is downfield. TypeScript is pinned to ^5 because version 7 needs a native binary. The bundle is about 4.8 MB because Rapier's WASM is inlined.
- **02**: The kick launches 1.5 s after a Return starts, from a seeded generator (`random.ts`; `Math.random` is banned in the core). Distance is 55–70 yd, hang time 3.8–4.6 s, and the landing point is clamped in bounds. The Landing Marker is within 0.5 m of the real landing. The camera blends to over the right shoulder after the ball's highest point.
- **03**: A Juke moves the Returner 1.8 m sideways over 0.2 s, with a 1 s cooldown; it emits a `juked` event. A/D send one Juke per key press. **The values are first guesses; tune them when you play.**
- **04**: A ring buffer holds 6 s of every moving body by stable ID (`sim.recording()`). Anything in the simulation's `movingBodies` list is recorded automatically, which ticket 10's ragdoll parts rely on.

- **05**: Return phases, `startNextReturn()`, and the events `caught` / `muff {cause}` / `return-ended {reason, returnYards, endSpot}`. The catch zone is a sphere in front of the chest, checked against the ball's path each step so a fast ball can't skip through. Catch Score weights: 0.35 relative speed, 0.35 contact angle, 0.3 approach; threshold 0.7. Ground contact now comes from a real Rapier event. Collision groups keep the ball and characters from physically colliding. The HUD shows Return Yards and the end reason; Enter or a click starts the next kick. **Tuning concern:** standing still facing an ordinary kick is a clean catch, so catching may be too easy; only a fast ball, a bad angle, or running away gives a Muff. Rounding: nearest yard, halves round downfield.

- **06**: Out of bounds ends where the Returner's centre crosses the sideline (interpolated within the step); a touchdown ends on the goal line. If both happen in one step, out of bounds wins. `snapshot().bestReturn` is loaded from the store and saved only when beaten. Any finished Return can become the best, including a 0 or a negative result when nothing better exists. The HUD shows "Best: N".

- **07**: The Defender lines up on the kick line, pursues toward an intercept point while the ball is live, and is tinted red. Top speed is 8.5 m/s, 1 m/s below the Returner's sprint. Rapier gives no impulse between kinematic capsules, so **contact strength is the closing speed along the line between their centres** when the capsules first touch. At 4 m/s or more against the ball carrier, it's a Tackle; anything weaker, or any contact before the catch, is a Bump that shoves the Returner 0.6 m. After a Bump the Defender pauses for 0.6 s and its contact doesn't count. New events: `bump` and `tackle {contactSpeed, spot}`. A `defender: false` option lets tests run without a Defender.

- **08**: Esc releases the mouse, which opens a panel with a Landing Marker checkbox and a mouse sensitivity slider (0.25× to 3×). Clicking outside the panel resumes. Settings are stored in local storage under `returnman.settings`, separately from the best Return. **The simulation pauses whenever the mouse isn't captured**, including before your first click, so the kick no longer launches until you click in.

- **09**: Mixamo can't be downloaded without an Adobe login, so the agent used **`Xbot.glb` from the three.js r170 examples**. It is a Mixamo-made character with `mixamorig*` bones and idle, walk and run clips; there is no catch clip. Source and licence are in `public/models/README.md`; you can drop in your own Mixamo export later. The two uniforms are material tints. Two-bone arm IK reaches for the ball, driven by the new `snapshot().armReach` (0 to 1), which is tested. That value ramps up inside a 3 m **Pre-catch zone**, a new glossary term. While the Returner holds the ball, the arms reach fully, so the hands hold it. The over-the-shoulder camera moved back to 3.2 m. The capsules show until the model loads. **Guessed values to check by playing:** the run and walk animation speeds, the tint colours, the camera framing, and how the reach looks.

## Needs you (cannot be checked by tests)

- Play in a browser: run `npm run dev` and open http://localhost:5173. Check movement feel, the Juke distance, the camera blend and the Landing Marker.
- Your user npm config (`C:\Users\quadg\.npmrc`) has `os=linux`, which blocks Windows native packages. Run `npm config delete os`, unless you set it on purpose.

## Open issues and decisions made along the way

- **The two characters' capsules don't physically block each other.** Contact is detected from overlap, not from a collision response, so during the Defender's 0.6 s recovery after a Bump the Returner can run straight through them. Fine for v1 with one Defender; revisit if it looks wrong when you play.
- **Running out the back of your own end zone does not end the Return.** Only the sidelines are out of bounds. In real football that would be a safety. Decide whether the end line should end the Return (at the end line, with negative Return Yards).
