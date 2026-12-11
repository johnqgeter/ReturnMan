# Project Brief: Browser Kick Return Game

## Idea

A browser-based 3D football game inspired by the classic NFL kick return game. The player controls a kick returner who catches a kickoff and runs as far as possible while a defender tries to tackle them. The score is the Return Yards the returner gains. The game uses a real physics engine with character control, ragdolls, and collisions, and records every moving body so later versions can add a "big hit" replay.

Domain terms (Return, Returner, Defender, Muff, Tackle, Bump, Big Hit, Catch Score, Landing Marker, Turnover, Juke, Dive) are defined in `GLOSSARY.md`. Key decisions are in `docs/adr/`. Deferred v2 work is in `.scratch/v2/issues/`.

## Core Gameplay (v1)

- **Game loop:** A game is an endless series of Returns. A Return is one attempt, from the kick until the play ends. The best Return is saved in the browser's local storage. There is no account or online leaderboard.
- **Score:** Return Yards, the distance from the catch spot to where the Return ends. If the Returner is tackled in their own end zone, the score is negative.
- **Field:** A real 100-yard field with 10-yard end zones. The sidelines are out of bounds.
- **Kick:** Kicked from the kicking team's 35-yard line. Distance and hang time are randomized within set limits. There are no onside kicks and no kicks out of bounds.
- **Returner:** Starts near their own 5-yard line. There are no touchbacks, so the Returner always runs.
- **Catching:** A Landing Marker on the field shows where the kick will come down. It is on by default and can be turned off. The skill is positioning: getting to the spot in time and moving toward the ball. As the ball enters the pre-catch zone, the arms reach for it automatically. The Catch Score (relative ball speed, contact angle, whether the Returner is moving toward the ball) decides between a clean catch and a Muff.
- **What ends a Return:**
  - Tackle: ends at that spot. Both the Returner and the Defender go limp.
  - Out of bounds: ends at the spot where the Returner crosses the sideline.
  - Safety: going out of bounds from inside the Returner's own end zone (over the end line or a sideline) ends the Return, with Return Yards measured to where they went out.
  - Touchdown: Return Yards are measured to the goal line.
  - Muff: the Return scores zero.
- **Contact:** Defender contact below the Tackle threshold is a Bump. It pushes the Returner but does not end the Return.
- **Defender:** One Defender. They start on the kick line, break forward when the ball is kicked, and pursue the Returner's predicted position. Their top speed is slightly below the Returner's sprint.

## Controls (v1)

- Mouse: steer and look. Click to start pointer lock.
- W: run in the direction the camera faces
- S: slow down or backpedal
- A / D: hold to move sideways left or right
- Double-tap A / D: Juke left or right, with a cooldown of about 1 second
- Shift: sprint, unlimited
- Space: no action in v1 (Dive comes in v2)
- Esc: settings panel (Landing Marker on/off, mouse sensitivity). This also releases pointer lock.

## Camera

- **Default:** Third person behind the Returner, so the kick's arc stays visible.
- **Over the shoulder:** As the ball comes down, the camera blends to over the shoulder so the ball stays on screen. It stays there through the catch and the run, which gives much of the feel of first person.
- **First person:** An optional mode in v2, not the default.
- **Replay camera:** v2. It is separate from the gameplay camera.

## Physics and Characters

- **Physics engine:** Rapier (compiled to WebAssembly) at a fixed 60 Hz step, with rendering decoupled from simulation. See ADR 0001.
- **Character controller:** A capsule for movement and collisions, with ground detection, slopes, and stair stepping.
- **Visual model:** One Mixamo character for both the Returner and the Defender, with run, idle, and catch animations. Uniforms use material tints in two colors.
- **Hands:** Arm IK drives the hands toward the ball. The catch clip animates only the body.
- **Ragdolls:** A simplified ragdoll of about 12 to 15 proxy parts takes over on a Tackle. It is seeded with the current animation pose and velocities so the switch does not pop. See ADR 0003.
- **Collisions:** Impulse-based contact events. A single threshold separates a Bump from a Tackle in v1. A higher Big Hit threshold comes in v2.

## Replay Recording (built in from the start)

- In v1, a ring buffer records the transform of every moving body (including each ragdoll part) once per physics tick, covering roughly the last 5 to 8 seconds.
- Every body has a stable ID so snapshots map to the right meshes.
- v1 has no replay UI or replay camera.
- Replays play back recorded transforms with interpolation. They never re-run the physics and never touch live physics state. See ADR 0002.

## Architecture

- **Core loop:** Owns time, the fixed-step physics tick, and the event bus.
- **World:** Holds entities (Returner, Defender, ball, field) and their snapshots.
- **Systems:** Player control, character controller, ragdoll, ball and catch, collisions and events, camera, replay recorder, scoring and game rules, settings.
- **Rendering:** Three.js, reading only from the world state.
- **Language and tooling:** TypeScript, Vite, Three.js, Rapier (confirmed).

## Assets

- One rigged Mixamo humanoid with run, idle, and catch animations.
- A simple field with yard lines and end zones, a ball model, and a Landing Marker.
- Low-poly for performance. Placeholder capsules are used only in the first physics prototype.

## Milestones

1. **v1 vertical slice:** Field, third-person and over-the-shoulder camera, Returner movement and Jukes, a randomized kick with a Landing Marker, auto-hands catching with Catch Score and Muffs, one pursuing Defender, Bump and Tackle with ragdolls, Return Yards scoring, best Return in local storage, an Esc settings panel, and snapshot recording with stable body IDs.
2. **v2:** Big Hit detection, the replay camera, slow motion, and R to replay the last hit. Also loose-ball recovery and Turnovers, Dive, Juke stamina, wind and spin, an optional first-person mode, and a win condition and game structure (possibly player versus player). See `.scratch/v2/issues/`.
3. **Later:** More Defenders, blockers, stadium, sound, and fuller UI.

## Non-Goals (for now)

- Full NFL rules, team management, or online multiplayer.
- Realistic animation beyond what Mixamo provides.
- Mobile-first controls.
