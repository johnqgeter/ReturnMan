# ReturnMan v1: orchestration report

**All 10 v1 tickets are built and committed** on the local branch `v1-slice`, one commit per ticket on top of your `1a13571`. Nothing is pushed. There are 70 tests, all passing, and `npm run typecheck` and `npm run build` pass.

**Nobody has played it in a browser yet.** The tests cover every game rule, but how it looks and feels is still unchecked. Start with the playtest checklist below.

## Start here

```
cd C:\Dev\ReturnMan
npm run dev          # open http://localhost:5173 and click to start
```

**Controls:**
- Mouse: steer
- W: run
- S: slow down or backpedal
- Shift: sprint
- A / D: Juke
- Enter or click: next kick
- Esc: settings (Landing Marker, mouse sensitivity)

## Status

| # | Ticket | Commit | Tests (total) |
|---|--------|--------|---------------|
| 01 | Project skeleton, Returner runs | 4025d73 | 11 |
| 02 | Kick, Landing Marker, camera blend | 8fe51df | 18 |
| 03 | Jukes | 09634be | 25 |
| 04 | Snapshot recorder | a47ac75 | 30 |
| 05 | Catching and the Return loop | bbf158c | 40 |
| 06 | Out of bounds, touchdowns, best Return | 98dc2e8 | 49 |
| 07 | Defender, Bump, Tackle | b40486f | 58 |
| 08 | Settings panel | d80c508 | 58 (shell only) |
| 09 | Mixamo characters and arm IK | 21dac50 | 62 |
| 10 | Ragdolls on Tackle | aba8cea | 70 |

**How each ticket was built:**
- A fresh subagent built each ticket using the `mattpocock-skills:tdd` skill.
- All tests go through the single seam from the spec: the headless simulation in `src/simulation/`, driven in Node with real Rapier physics via `createSimulation`, `step`, `snapshot`, `recording` and `startNextReturn`. No test imports internals or the browser shell.
- Before each commit I ran the tests, the type check and the build myself.
- Several agents reported a few tests that passed as soon as they were written, because earlier code already covered them. They were kept as specification tests. The recorder agent broke the code on purpose to confirm its tests fail.

## Decisions I made without you (please review)

1. **ADR 0003 amended: ragdolls are not seeded from the animation pose.** The animation exists only in the browser, while the simulation must stay headless and reproducible from a seed and inputs. So the core builds each ragdoll from its own fixed standing pose and the capsule's velocity at the Tackle, plus a push along the hit. The browser then blends each visible bone from its animated pose onto the ragdoll over 0.15 s to hide the jump. The amendment is at the bottom of `docs/adr/0003-capsule-controller-with-proxy-ragdoll.md`.
2. **The character model is `Xbot.glb` from the three.js r170 examples, not a fresh Mixamo download.** Mixamo needs an Adobe login. Xbot is a Mixamo-made character with standard `mixamorig*` bones and idle, walk and run clips, but no catch clip; the arm IK handles catching instead. Source and licence are in `public/models/README.md`. To use your own Mixamo export, replace the file; you'll need clips named the same.
3. **The game pauses whenever the mouse isn't captured** (ticket 08). That includes before your first click, so the first kick waits for you.
4. **Contact strength is closing speed, not impulse** (ticket 07). Rapier reports no impulse between the kinematic character capsules. The game uses the speed at which the two characters' centres close when they first touch: 4 m/s or more on the ball carrier is a Tackle, and anything weaker, or any contact before the catch, is a Bump.
5. **New glossary term: Pre-catch zone** (ticket 09). It is the 3 m space around the Returner in which the arms start reaching for the ball. It drives `snapshot().armReach`.

## Open questions for you

- ~~Safety or end line~~ **Resolved (playtest):** going out of bounds from inside your own end zone, over the end line or a sideline, is now a Safety. It ends the Return, with Return Yards measured to where you went out.
- **Characters pass through each other:** the capsules don't physically block each other. Contact is detected from overlap, so during the Defender's 0.6 s recovery after a Bump you can run straight through them. Is that acceptable for v1?
- **Catching may be too easy:** standing still and facing an ordinary kick is a clean catch. Muffs come only from a fast ball, a bad angle, running away, or letting the ball land. You may want to raise `catchScoreThreshold` (0.7) after playing.
- **Shoulders and hips have no joint limits:** this Rapier build offers no limits for ball joints. Elbows, knees and ankles are limited; angular damping keeps the other limbs from flailing. Watch the arms during Tackles.

## Playtest checklist (the boxes still unticked on the tickets)

All the values below are in `src/simulation/tuning.ts` unless noted.

| Area | What to check | Values to tune |
|---|---|---|
| Movement | Run 6.5 m/s and sprint 9.5 m/s feel | `runSpeed`, `sprintSpeed` |
| Juke | 1.8 m over 0.2 s, 1 s cooldown | `jukeDistance`, `jukeSeconds`, `jukeCooldownSeconds` |
| Kick | 55–70 yd, 3.8–4.6 s hang time, launches 1.5 s after the click | `kickDistanceYards`, `kickHangTimeSeconds`, `kickDelaySeconds` |
| Camera | Blend to over the shoulder after the ball's highest point; now 3.2 m back; framing with the full body | `src/shell/camera.ts` |
| Catching | Difficulty; the arm reach looks right | `catchScoreThreshold`, `catchScoreWeights`, `preCatchZoneRadius` |
| Defender | Top speed is 8.5 m/s, 1 m/s below your sprint; is it beatable but not trivial? | `defenderSpeedBelowSprint`, `tackleThreshold` |
| Tackle | Does the 0.15 s blend hide the switch? Is the hit hard enough? | `tackleMomentumTransfer` 0.5, `tackleTopple` 0.3 |
| Animation | Run and walk playback speeds (guessed: 5.5 and 1.6 m/s), uniform tint colours | `src/shell/character-view.ts` |
| HUD and settings | End reason, best Return, Esc panel, resuming with a click | |

## Housekeeping

- **npm config:** your user npm config (`C:\Users\quadg\.npmrc`) still sets `os=linux` unless you've changed it. Run `npm config delete os`, unless you set it on purpose.
- **Bundle size:** the bundle is about 4.8 MB, plus 2.9 MB for `Xbot.glb`, because Rapier's WASM is inlined. That's fine for now.
- **Line endings:** the files mix LF and CRLF, and git normalises them on commit. Add a `.gitattributes` if the warnings bother you.
- **Next steps:**
  1. Play the game.
  2. Answer the open questions.
  3. Tune the values.
  4. Push `v1-slice` and open a PR when you're happy.
  5. Plan v2 from `.scratch/v2/issues/`; Big Hit replay can build directly on the recorder.
