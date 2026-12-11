# Spec: ReturnMan v1 vertical slice

Status: ready-for-agent

## Problem Statement

The player wants a quick, physical, replayable football moment in the browser: field a kickoff, make the catch, and run it back as far as possible before getting flattened. Existing browser football games either abstract the action into menus and stats or feel floaty and scripted. Catching a kick and avoiding a tackler should depend on the player's positioning and timing, and getting hit should look and feel physical. Today there is nothing playable, only a design brief.

## Solution

A single-page browser game in which each Return plays out in a physically simulated 3D stadium-less field. A kick launches from the kicking team's 35-yard line with randomized distance and hang time. A Landing Marker shows where the ball will come down. The player steers the Returner from a third-person camera that blends to over the shoulder as the ball drops. The Returner's arms reach for the ball automatically. A good approach gives a clean catch, and a poor one gives a Muff. After the catch, the player runs, sprints, and Jukes past a single pursuing Defender. The Return ends on a Tackle (both bodies go limp), out of bounds, a touchdown, or a Muff, and the game shows the Return Yards and the best Return, which survives a page reload. The next kick is one keypress away. Every moving body is recorded from the start so v2 can add Big Hit replays without rework.

## User Stories

### Starting and the game loop

1. As a player, I want to open the game in a desktop browser and click to start, so that I can play with no install or account.
2. As a player, I want clicking the game to capture the mouse (pointer lock), so that mouse movement steers instead of moving a cursor.
3. As a player, I want each Return to begin automatically with a kick after I start, so that I am in the action immediately.
4. As a player, I want to see my Return Yards when a Return ends, so that I know how well I did.
5. As a player, I want to see my best Return alongside the latest one, so that I have something to beat.
6. As a player, I want my best Return to still be there after I reload the page, so that my record is not lost.
7. As a player, I want to press a key or click to get the next kick after a Return ends, so that I can retry quickly.
8. As a player, I want the game to continue indefinitely, Return after Return, so that I can keep chasing my best.
9. As a player, I want a short, readable reason for why the Return ended (Tackle, out of bounds, touchdown, Muff), so that I understand the result.

### The field and the kick

10. As a player, I want a full 100-yard field with 10-yard end zones and yard lines, so that I can judge my progress.
11. As a player, I want the kick to come from the kicking team's 35-yard line, so that it feels like a real kickoff.
12. As a player, I want the Returner to start deep, near their own 5-yard line, so that every Return has room to develop.
13. As a player, I want each kick's distance and hang time to vary within limits, so that no two Returns are the same.
14. As a player, I want kicks never to be onside kicks or go out of bounds, so that every Return gives me a fair chance to catch.
15. As a player, I want the ball's flight to be physically simulated, so that it arcs and comes down believably.

### Camera

16. As a player, I want a third-person camera behind the Returner while the ball is in the air, so that I can see the kick's arc.
17. As a player, I want the camera to blend smoothly to an over-the-shoulder view as the ball comes down, so that the ball stays on screen while I set up the catch.
18. As a player, I want the over-the-shoulder view to stay through the catch and the run, so that running feels close and immediate.
19. As a player, I want the camera to follow the Returner smoothly without clipping into the ground, so that I am never disoriented.

### Catching

20. As a player, I want a Landing Marker on the field where the kick will land, so that I know where to go.
21. As a player, I want the Landing Marker on by default, so that new players can learn to catch.
22. As an experienced player, I want to turn the Landing Marker off, so that catching becomes harder.
23. As a player, I want the Returner's arms to reach for the ball automatically as it nears, so that I only have to worry about positioning.
24. As a player, I want a well-positioned approach, moving toward the ball, to give a clean catch, so that skill is rewarded.
25. As a player, I want a poor approach (ball arriving too fast relative to the hands, at a bad angle, or while I am moving away) to give a Muff, so that positioning matters.
26. As a player, I want a ball that lands untouched to be a Muff, so that I cannot simply ignore the kick.
27. As a player, I want a Muff to end the Return with zero Return Yards, so that the consequence is clear.
28. As a player, I want to be able to move freely while the ball is in the air, so that I can get under it.
29. As a player, I want to see the ball in the Returner's hands after a clean catch, so that I know I have it.

### Running and moves

30. As a player, I want W to run in the direction the camera is facing, so that steering is done with the mouse.
31. As a player, I want S to slow me down or backpedal, so that I can adjust under a kick.
32. As a player, I want Shift to sprint with no limit, so that I can break away.
33. As a player, I want A and D to Juke sharply left or right, so that I can make the Defender miss.
34. As a player, I want a short cooldown (about one second) between Jukes, so that Jukes are a deliberate choice rather than spam.
35. As a player, I want the Returner to handle slopes and small steps smoothly, so that movement never snags.
36. As a player, I want Space to do nothing in v1, so that I do not trigger an unfinished Dive.

### The Defender and contact

37. As a player, I want one Defender to start on the kick line, so that there is an opponent to beat.
38. As a player, I want the Defender to start running forward when the ball is kicked, so that coverage is realistic.
39. As a player, I want the Defender to pursue where I am going to be rather than where I am, so that the chase is challenging.
40. As a player, I want the Defender's top speed to be slightly below my sprint, so that I can outrun them only if I play well.
41. As a player, I want a light Defender touch (a Bump) to push me without ending the Return, so that glancing contact is survivable.
42. As a player, I want strong Defender contact (a Tackle) to end the Return at that spot, so that getting hit has a real consequence.
43. As a player, I want both the Returner and the Defender to go limp on a Tackle, so that the hit looks physical.
44. As a player, I want the change from running to limp to be smooth, without a visible pop, so that the hit looks convincing.
45. As a player, I want the Returner and Defender in different uniform colors, so that I can read who is who.

### Ending the Return and scoring

46. As a player, I want running out of bounds to end the Return at the spot I crossed the sideline, so that the sidelines matter.
46a. As a player, I want going out of bounds from inside my own end zone (over the end line or a sideline) to end the Return as a Safety, with Return Yards measured to where I went out, so that retreating has a cost. (Added after playtesting.)
47. As a player, I want reaching the opponent's goal line to end the Return as a touchdown, with Return Yards measured to the goal line, so that a perfect run is recognized.
48. As a player, I want Return Yards to be measured from where I caught the ball to where the Return ended, so that the score reflects the run.
49. As a player, I want Return Yards shown as a whole number, so that the score is easy to read.
50. As a player, I want being tackled in my own end zone, behind my catch spot, to give negative Return Yards, so that the scoring is honest.
51. As a player, I want there to be no touchback option, so that every kick is a Return.

### Settings

52. As a player, I want Esc to open a settings panel and release the mouse, so that I can adjust the game or step away.
53. As a player, I want to toggle the Landing Marker in settings, so that I can choose my difficulty.
54. As a player, I want to adjust mouse sensitivity in settings, so that steering feels right on my setup.
55. As a player, I want to close settings and resume by clicking back into the game, so that I return to play quickly.

### Foundations for v2

56. As a developer, I want every moving body, including each ragdoll part, to have a stable ID, so that recorded snapshots map to the right meshes.
57. As a developer, I want the transform of every moving body recorded once per physics step into a ring buffer covering roughly the last 5 to 8 seconds, so that v2 can add replays without rework.
58. As a developer, I want the recorder never to read from or write to live physics state other than to capture transforms, so that replays stay exact (ADR 0002).
59. As a developer, I want the game rules to run headlessly in Node, so that whole Returns can be tested without a browser.
60. As a developer, I want kicks to be driven by a seed, so that a test can reproduce a specific kick.
61. As a developer, I want Tackle, Catch Score, and Defender tuning values kept in one place, so that the game can be tuned without hunting through code.

## Implementation Decisions

- **Stack:** TypeScript, Vite, Three.js, and Rapier (WebAssembly) at a fixed 60 Hz physics step, with rendering interpolated and decoupled from the simulation (ADR 0001).
- **Headless simulation core.** All game rules and physics live in a simulation module with no dependency on Three.js, the DOM, or browser input. It is the single test seam. Its interface, at the level of decisions:
  - Created with a kick seed, a tuning configuration, and a storage port for the best Return.
  - Advanced one fixed step at a time with a per-step **control intent**: desired heading (yaw), forward/backpedal, sideways movement, sprint, and a Juke request (left/right/none). Intent is expressed in the Returner's world terms, not as raw keys or mouse deltas.
  - Emits domain events in order: kick launched, Caught, Muff, Bump, Tackle, out of bounds, touchdown, and Return ended (with its reason and Return Yards).
  - Exposes a read-only world snapshot each step (every body's transform by stable ID, the ball state, the Landing Marker position, the Return phase) and read access to the recorded snapshot buffer.
  - Can start the next Return on request.
- **Return lifecycle.** A Return moves through these phases: waiting for kick, ball in flight, carrying, ended. Only one Return is live at a time. Starting the next Return resets bodies and draws a new kick from the seed sequence.
- **Kick.** Launched from the kicking team's 35-yard line with distance and hang time drawn from configured ranges. The landing point is constrained to stay in bounds. No onside kicks. The Landing Marker position comes from predicting the ball's landing point from the launch state.
- **Catching.** A pre-catch zone around the Returner triggers the automatic arm reach. A catch zone in front of the hands evaluates the Catch Score from the ball's speed relative to the hands, the contact angle, and whether the Returner was moving toward the ball. A score at or above a configured threshold is a clean catch, which attaches the ball to the Returner and records the catch spot. A score below the threshold, or a ball touching the ground first, is a Muff, which ends the Return with zero Return Yards. The Catch Score is not shown and does not affect Return Yards.
- **Character controller.** Each character moves as a capsule with ground detection, slope handling, and stair stepping. The Mixamo skeleton is visual only (ADR 0003).
- **Returner movement.** Run toward the intent heading, backpedal or slow down, unlimited sprint, and sideways movement relative to the heading (holding A/D; not boosted by sprint, and a diagonal is no faster than its faster part). Double-tapping A or D requests a Juke that applies a sharp lateral cut, on top of any movement, with a cooldown of about one second. A single tap or a hold of A/D never Jukes. Space is unbound.
- **Defender.** One Defender that starts on the kick line, releases when the ball is kicked, and steers toward the Returner's predicted position (pursuit), leading them by at most a configured time. Its top speed is a configured amount below the Returner's sprint speed, and its direction of travel turns no faster than a configured rate, so a sharp cut makes it overrun.
- **Contact.** Contact impulse between a Defender and the Returner is compared with one Tackle threshold: below is a Bump (physical push only), and at or above is a Tackle. Big Hit detection is not in v1.
- **Ragdoll.** On a Tackle, both characters switch from their capsule to a proxy ragdoll of roughly 12 to 15 jointed parts (head, torso, pelvis, upper and lower arms and legs). The ragdoll is seeded with the current animated pose and velocities so the transition does not pop (ADR 0003).
- **Scoring.** Return Yards are the downfield distance from the catch spot to the end spot, rounded to a whole number. The end spot is the Tackle spot, the spot where the Returner crossed the sideline, or the goal line for a touchdown. A result can be negative. There are no touchbacks. The best Return is the highest Return Yards so far.
- **Best Return persistence.** Accessed through a small storage port. The browser adapter uses local storage, and tests use an in-memory fake.
- **Snapshot recorder.** A ring buffer, written once per physics step, holds every moving body's transform by stable ID, including each ragdoll part. It covers about 5 to 8 seconds (configurable). It only captures, and never writes physics state (ADR 0002). There is no replay UI or replay camera in v1.
- **Tuning configuration.** One configuration object holds kick ranges, the Catch Score threshold and weights, the Tackle threshold, movement and sprint speeds, the Juke impulse and cooldown, Defender speed, turn rate and pursuit lead, and the recorder duration.
- **Browser shell (adapters around the core):**
  - Input adapter: converts the mouse and W/A/S/D/Shift into the control intent, and handles pointer lock and Esc.
  - Renderer: Three.js scene that reads only the world snapshot. It shows the low-poly field, yard lines, end zones, ball, Landing Marker, and one Mixamo model per character with two uniform material tints. Arm IK drives the hands toward the ball, and the catch clip animates only the body.
  - Camera: third person behind the Returner, blending to over the shoulder as the ball descends and staying there through the run.
  - HUD: Return Yards, best Return, the end reason, and a prompt for the next kick.
  - Settings panel (Esc): Landing Marker on/off and mouse sensitivity. These are presentation and input settings, and the Landing Marker setting only hides the marker. The simulation is unaffected.

## Testing Decisions

- **One seam:** all automated tests drive the headless simulation core in Node with Rapier. Each test seeds a kick, feeds a scripted sequence of control intents step by step, and asserts on emitted events, world snapshots, and the recorded buffer. Tests never reach into internal systems, physics handles, or private state.
- **What makes a good test:** it describes an observable Return outcome in domain terms ("seeded kick, run to the Landing Marker, expect Caught, then Tackle, then Return ended with N Return Yards"). It survives refactors of the internal systems. It uses tolerance or range assertions where physics introduces small numeric variation, and exact assertions for rules (phases, event order, Muff scoring zero).
- **Behaviors to cover through the seam:**
  - The kick lands in bounds and beyond the kick line, and the Landing Marker matches the actual landing spot within a tolerance.
  - A good approach produces Caught. Standing still under a fast ball, approaching from a bad angle, or running away produces a Muff. A ball that is ignored lands and produces a Muff.
  - A Muff ends the Return with zero Return Yards.
  - Light contact produces a Bump and the Return continues. Strong contact produces a Tackle and the Return ends at that spot.
  - Out of bounds ends the Return at the crossing spot, and a touchdown measures to the goal line.
  - A Tackle in the Returner's own end zone behind the catch spot gives negative Return Yards.
  - The Juke cooldown rejects a second Juke within about one second.
  - The Defender closes on a Returner who runs straight at walking speed, and a sprinting Returner with a head start outruns them.
  - The best Return updates only when beaten and is read back through the storage port.
  - The recorder holds every moving body (including ragdoll parts after a Tackle) with stable IDs, is bounded to the configured duration, and recording does not change the outcome of a Return (the same seed and inputs give the same events with or without reading the buffer).
  - Starting the next Return resets the phase and draws a new kick.
- **Not automatically tested:** Three.js rendering, the camera, pointer lock and the input adapter, the HUD, the settings panel, the arm IK, and the smoothness of the ragdoll transition. These are verified by playing the game.
- **Prior art:** none. This is a new codebase. The first tests through the simulation seam become the pattern for later ones.

## Out of Scope

- Big Hit detection, the replay camera, slow-motion playback, and R to replay (`.scratch/v2/issues/05-big-hit-replay.md`).
- Loose-ball recovery after a Muff, and Turnovers (`01-loose-ball-pickup.md`).
- A win condition, a game-ending structure, and player versus player (`02-win-condition-and-game-structure.md`).
- An optional first-person camera mode (`03-first-person-mode.md`).
- Dive on Space, and stamina for Jukes (`04-dive-and-juke-stamina.md`).
- Wind and spin on kicks (`06-wind-and-spin.md`).
- More than one Defender, blockers, a stadium, sound, online leaderboards, accounts, mobile controls, and full NFL rules.

## Further Notes

- Domain vocabulary follows `GLOSSARY.md`. Respect ADR 0001 (Rapier), ADR 0002 (replays are recorded playback), and ADR 0003 (capsule controller with proxy ragdoll).
- Rapier results are not guaranteed identical across platforms. Tests should rely on same-platform repeatability and tolerances, not on bit-exact positions.
- Start the physics work with placeholder capsules before bringing in the Mixamo model and ragdoll, so that movement, catching, and contact can be tuned early.
