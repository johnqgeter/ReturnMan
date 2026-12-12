# Spec: ReturnMan v2: toward 11-on-11

Status: ready-for-agent

## Problem Statement

v1 is fun to play alone, but it isn't yet a kick return. A real return is 11 against 11: a Kicking Team spread across the field converging on the ball, Blockers trying to open a seam, and the Returner hunting for gaps in a crowded field. Two moments that make returns memorable are also missing. A Muff simply ends the Return instead of starting a scramble for the Loose Ball. A huge hit happens once and is gone, with no replay. Playtesting also exposed two v1 contact flaws: the Defender stalls for single steps, and the Returner can run through a Defender after a Bump. With 22 players on screen, performance has to be measured, not assumed.

## Solution

The field fills up with a full classic kickoff (ADR 0004).
- **Kicking Team:** 10 Defenders plus the kicker. They line up on the kick line and sprint down their Lanes. Each Defender's aim blends toward the landing spot and then the ball carrier, more strongly as he gets closer.
- **Return Team:** 10 Blockers in two rows drop back on the kick, then each picks up the nearest unblocked Defender. A Block ends in a Hold, a Shed or a rare Pancake.
- **Solid players:** everyone is solid (ADR 0005), so the Returner has to squeeze through gaps.
- **Loose Balls:** a Muff becomes a short Loose Ball scramble. A Defender recovery is a Turnover.
- **Big Hit replay:** a Tackle above a higher threshold is a Big Hit and replays automatically in slow motion. R replays the last Tackle.
- **Performance:** a perf test suite and an in-app overlay keep 22 animated players fast.

## User Stories

### Contact and solidity

1. As a player, I want the Defenders to never pass through me, so that contact feels physical.
2. As a player, I want my own Blockers to be solid too, so that finding a gap is part of the skill.
3. As a player, I want to be able to squeeze through a gap slightly wider than my body, so that a crowded field is still playable.
4. As a player, I want a Bump to push me away without letting me run through the Defender afterwards, so that contact stays believable.
5. As a player, I want Defenders to run at a steady speed without micro-stalls, so that their pursuit is consistent and their speed Ratings mean what they say.
6. As a player, I want Tackles, Bumps and Blocks to register when players touch, so that contact matches what I see.

### Big Hit replay

7. As a player, I want an especially hard Tackle to count as a Big Hit, so that great hits stand out.
8. As a player, I want a Big Hit to replay automatically after the Return ends, so that I can enjoy the moment.
9. As a player, I want the replay to start about 3 seconds before the hit and end about 2 seconds after, so that I see the build-up and the aftermath.
10. As a player, I want the replay camera to orbit the hit in third person and slow down around the impact, so that the hit is dramatic.
11. As a player, I want any key to skip the replay, so that I can get back to playing quickly.
12. As a player, I want R to replay the most recent Tackle from the HUD after a Return, so that I can rewatch any hit.
13. As a player, I want the game to switch cleanly back to the normal camera and HUD after a replay, so that nothing is left in a strange state.
14. As a player, I want Pancakes never to trigger an automatic replay, so that replays stay special.
15. As a developer, I want replays to play back the recorder's frames without touching live physics, so that what I see is exactly what happened (ADR 0002).

### Loose Ball

16. As a player, I want a Muff to leave the ball live for a short time (about 3 seconds), so that I can try to recover it.
17. As a player, I want to recover the Loose Ball by reaching it first, so that a mistake can be undone with effort.
18. As a player, I want a Return after my Recovery to be scored from my Possession Spot, so that the scoring is fair.
19. As a player, I want a Defender who reaches the Loose Ball first to make it a Turnover that scores zero, so that the scramble has stakes.
20. As a player, I want a Loose Ball that nobody recovers in time to end the Return as a Muff with zero Return Yards, so that the scramble has an end.
21. As a player, I want Blockers to ignore the Loose Ball, so that I never suddenly control someone else.
22. As a player, I want an edge-of-screen marker pointing at the Loose Ball when it's off-screen, so that I can find it.
23. As a player, I want a ring on the ground around the Loose Ball, so that I can see exactly where it is.
24. As a player, I want a sound cue when the ball comes loose, so that I notice the Muff instantly.
25. As a player, I want a brief camera nudge toward the Loose Ball, so that my attention goes to it.
26. As a player, I want the HUD to say "Turnover" when a Defender recovers, so that I understand the result.

### Kicking Team

27. As a player, I want a full Kicking Team of 10 Defenders plus the kicker, so that the return feels like real football.
28. As a player, I want the Defenders to line up across the kick line, so that the kickoff looks right.
29. As a player, I want each Defender to run straight down his own Lane at first, so that the coverage stays spread out.
30. As a player, I want the Defenders to converge toward where the ball lands, and then toward me once someone has the ball, more strongly the closer they get, so that the coverage collapses like a real kickoff.
31. As a player, I want the kicker to trail the play as a last line of defense, so that a breakaway still has one man to beat.
32. As a player, I want Defenders to differ slightly in speed and strength, so that the coverage never looks robotic.
33. As a player, I want the first Defender to make Tackle-strength contact to make the Tackle, with everyone else stopping at the whistle, so that the end of a Return is clear.
34. As a player, I want only the tackler and me to go limp on a Tackle, so that the result is readable and performance stays good.
35. As a player, I want every Defender to be able to Bump me, so that a crowded field is dangerous.

### Blockers

36. As a player, I want 10 Blockers on my team, so that I have help.
37. As a player, I want the Blockers to start in a front row of 6 and a back row of 4, so that the formation looks like a real return.
38. As a player, I want the Blockers to drop back toward me when the ball is kicked, so that they set up in front of me.
39. As a player, I want each Blocker to pick the nearest Defender that nobody is blocking, so that blocks spread across the threats.
40. As a player, I want most Blocks to be Holds that keep a Defender out of the chase, so that Blockers are useful.
41. As a player, I want some Defenders to Shed their Block and resume the chase, so that blocking isn't a guaranteed escape.
42. As a player, I want rare Pancakes where the Defender is knocked flat and out of the Return, so that big blocks are exciting.
43. As a player, I want a Pancaked Defender to go limp, so that the knockdown looks physical.
44. As a player, I want Blockers and Defenders to have strength Ratings that decide their Blocks, so that matchups matter.
45. As a developer, I want Block outcomes to come from a seeded contest, so that a Return reproduces exactly from its seed and inputs.

### Settings and testing aids

46. As a player testing the game, I want a "Defenders" checkbox that removes the whole Kicking Team, so that I can test movement and blocking alone.
47. As a player testing the game, I want a "Blockers" checkbox that removes all Blockers, so that I can test coverage without blocking.
48. As a developer, I want team sizes, alignment depths, Lane spacing, convergence distance, Rating spreads and Block odds in tuning, so that the play can be tuned without code changes.

### Performance

49. As a developer, I want `npm run test:perf` to run full 11-on-11 Returns in Node and fail if the average simulation step exceeds 4 ms, so that performance regressions are caught.
50. As a developer, I want a stress case with many Pancakes (many ragdolls) in the perf suite, so that the worst case is measured.
51. As a player, I want F3 to toggle an overlay showing frames per second, frame time and simulation step time, so that I can check performance in the real browser.
52. As a developer, I want the perf suite kept out of `npm test`, so that timing noise never fails the normal tests.

## Implementation Decisions

- **Order:** v1 fixes first, then the perf harness (so later tickets can measure), solid contact, Big Hit replay, Loose Ball, the Kicking Team roster, then Blockers in two steps, then the 11-on-11 perf stress pass.
- **Defender stall:** find and fix the cause of the controller stalling for one step at ground seams. Movement is then within tolerance of tuned speed on every step.
- **Solid characters (ADR 0005):**
  - All character controllers collide with each other.
  - Contact is detected within a small touch distance of capsule surfaces.
  - Strength is closing speed along the line between centres. The existing Bump, Tackle and recovery rules keep their meaning.
  - The capsule radius must leave the Returner able to pass through a gap slightly wider than their body.
- **Big Hit:**
  - New tuning `bigHitThreshold` above `tackleThreshold`.
  - A Tackle at or above it also emits a Big Hit event and marks the result as a Big Hit.
  - Pancakes are never Big Hits.
- **Replay (shell, ADR 0002):**
  - A replay player reads the recorder's frames by stable ID and interpolates them. It never touches live physics.
  - Automatic only after a Big Hit, once the Return has ended. R replays the last Tackle.
  - The replay camera is separate from the gameplay camera: it orbits the contact point and slows playback around the impact.
  - Any key skips. While a replay plays, the simulation is paused or idle and the HUD hides.
  - The recorder must hold enough history (at least 3 s before the hit plus 2 s after; raise `recorderSeconds` if needed).
- **Loose Ball:**
  - After a Muff, the ball stays live for `looseBallSeconds` (about 3).
  - The Returner or any Defender recovers by touching it. Blockers are excluded.
  - A Returner Recovery moves the phase to carrying and sets the **Possession Spot**. Return Yards are measured from the Possession Spot, which replaces the catch spot.
  - A Defender Recovery ends the Return as a **Turnover** with zero Return Yards.
  - A timeout ends it as a Muff with zero.
  - The snapshot exposes the Loose Ball state so the shell can show the edge marker, ground ring, sound cue and camera nudge.
- **Kicking Team roster:**
  - The single Defender becomes a roster of `kickingTeamSize` (11) Defenders with stable IDs (for example `defender-1` to `defender-10` and `kicker`).
  - Everything keyed to the single `defender` ID is generalised: contact, ragdolls, collision groups, rendering, and the settings toggle.
  - **Lanes:** Defenders are spaced across the kick line. Each aims along his Lane blended toward a target: the landing spot while the kick is in flight, then the ball carrier or the Loose Ball. The blend weight grows from near zero far away to full pursuit within `convergeDistanceYards` (about 15).
  - **The kicker** trails as a safety net.
  - **Team Profile and Ratings:** one default Team Profile gives each player speed and strength Ratings with small seeded variation.
  - **Contact:** the first Tackle-strength contact makes the Tackle. Only the tackler and the Returner ragdoll, and the rest stand.
- **Blockers:**
  - `blockerCount` (10) Blockers with stable IDs (`blocker-1` and up), in rows of 6 and 4 at tuning depths (around the Returner's 45 and 30).
  - They drop back on the kick, then each takes the nearest Defender that nobody is blocking.
  - **Block:** a Blocker and a Defender locked in contact.
  - **Outcome:** decided by a seeded contest weighted by their strength Ratings, with odds in tuning:
    - **Hold:** the pair stays locked for a while; the Defender is out of the chase.
    - **Shed:** after a short struggle the Defender resumes pursuit.
    - **Pancake:** the Defender ragdolls and is out of the Return.
  - Pancaked ragdoll parts are recorded like any other moving body.
- **Settings:** the "Defender" checkbox becomes "Defenders" (the whole Kicking Team) plus a new "Blockers" checkbox. Either rebuilds the simulation, as now.
- **Performance:**
  - `npm run test:perf` runs a separate Vitest config over `test/perf/`, driving full Returns through the simulation seam. It asserts the average step time is under 4 ms, with a stress case for many Pancakes.
  - The F3 overlay in the shell shows frames per second, frame time and simulation step time.

## Testing Decisions

- **One seam, as in v1:** all functional tests drive the headless simulation in Node through `createSimulation`, `step`, `snapshot`, `recording` and `startNextReturn`, with seeds and scripted intents. No test imports internals or the shell.
- **Performance tests** use the same seam, live in `test/perf/`, and run only with `npm run test:perf`.
- **Behaviours to cover:**
  - Defender speed is steady (no stalled steps on the field).
  - Characters don't overlap: the Returner is stopped by a Blocker or a Defender, and can pass through a gap slightly wider than their body.
  - The Bump, Tackle and touch rules hold with solid bodies.
  - Big Hit: emitted above `bigHitThreshold` but not between the two thresholds, never on a Pancake, and the recording covers the replay window.
  - Loose Ball: Returner Recovery continues the Return and sets the Possession Spot; Return Yards are measured from it; a Defender Recovery is a Turnover scoring 0; a timeout is a Muff scoring 0; Blockers never recover.
  - Roster: 11 Defenders with stable IDs; each starts on his Lane; far from the ball a Defender's path is close to his Lane, and near it he converges. The first Tackle wins, and only two characters ragdoll.
  - Blockers: 10 in the 6 + 4 formation; they drop back on the kick; assignments go to the nearest unblocked Defender with no double-teams; Hold, Shed and Pancake frequencies match the tuned odds over many seeded Blocks; a Pancaked Defender ragdolls and is recorded.
  - Toggles: the simulation can be created with no Defenders or no Blockers.
  - Determinism: same seed and inputs give the same events.
- **Not tested automatically (verified by playing):** replay camera feel, the Loose Ball cues, the F3 overlay, and animation of 22 models.
- **Prior art:** v1's tests in `test/`, especially `defender.test.ts`, `ragdoll.test.ts`, `catching.test.ts`, `return-end.test.ts`, and the helpers in `test/support/`.

## Out of Scope

- Win condition and game structure (`.scratch/backlog/issues/01`).
- Dive and stamina (`02`).
- First-person mode (`03`, dropped).
- Wind and spin (`04`, dropped).
- The playtest harness (`05`, next after v2).
- Gang tackles (`06`).
- The hit power Rating (`07`).
- Named teams with distinct Team Profiles.
- The NFL dynamic kickoff (ADR 0004).
- Player versus player.

## Further Notes

- Use `GLOSSARY.md` vocabulary throughout: Kicking Team, Return Team, Blocker, Lane, Block, Hold, Shed, Pancake, Team Profile, Rating, Loose Ball, Recovery, Possession Spot, Turnover.
- Follow the conventions in `AGENTS.md`, and ADRs 0002 to 0005.
- Performance budget: under 4 ms average simulation step for a full 11-on-11 Return in Node. If the many-Pancakes case blows the budget, the knob is the Pancake odds or a cap on simultaneous ragdolls. Report it rather than silently degrading.
