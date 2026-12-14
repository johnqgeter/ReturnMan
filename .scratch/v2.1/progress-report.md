# v2.1 progress report: Truck and hit power

**All 4 tickets are built and committed** (04, a shoulder-dip animation, added on request). 150 tests and 5 perf scenarios pass; typecheck and build pass.

Branch `v2.1` (from `v2`). Nothing pushed. Spec: `.scratch/v2.1/spec.md`.

| # | Ticket | Status | Commit | Tests |
|---|---|---|---|---|
| 01 | Hit power and Returner Ratings | Done | b280cef | 135 |
| 02 | The Truck contest | Done | febed0d | 150 + 5 perf |
| 03 | Truck in the shell | Done | ccb0ca9 | 150 |
| 04 | Truck shoulder dip animation | Done | (see git log) | 153 |

## Notes per ticket

- **01**: Defenders have hit power (0.7 × strength + 0.3 × speed, weights in tuning), derived from their Ratings so seeds and kicks are unchanged. Contact strength is closing speed × hit power; it decides Bump, Tackle, Big Hit and the wrap-up, and is what events report. Because the ragdoll impulse uses that strength, harder hitters also knock the Returner further (kept: it fits "hit power"). The Returner has fixed `returnerRatings` (1/1): speed scales run, sprint, backpedal and strafe (not Juke distance); his Truck power is ready for 02. ADR 0005 amended. New tests: `hit-power.test.ts`, `returner-ratings.test.ts`; no existing test changed. **Also:** the test timeout is raised to 30 s (`vite.config.ts`): the machine was running ~2.5× slower during this ticket (identical on the previous commit), and the kick tests, already ~4 s, timed out at the 5 s default.
- **02**: `ControlIntent.truck` (optional). Window 0.4 s at 0.85 speed, no Juke or strafe; 1 s cooldown after the window. Contest: Big Hit strength beats the Truck, Bump strength loses to it, otherwise Block-style seeded odds on their own stream. A win knocks the Defender down through the same code as a Pancake (out for the Return) and the Returner stumbles 0.3 s at half speed; a win ends the window, so **one Truck beats at most one Defender**. `truck` event (outcome, Defender, contact strength); snapshot `truck: ready | trucking | cooling-down`. **Measured:** 41% wins at equal power over 83 contests (target 50%; within sampling noise), 88% with strength 1.5 (formula predicts 91%). New Truck stress perf scenario (up to 9 ragdolls): 0.41 ms average. 15 tests in `test/truck.test.ts`.
- **03**: Space sends one Truck request per press (key repeat ignored; Space's default action blocked so it can't press a focused settings control). HUD: a small low-centre box reads "Truck" during the window and a dimmed "Truck cooling down" after, only while carrying and not in a replay; a won Truck flashes a gold "Trucked!" for 1 s (timed in steps, so it pauses with the game). Start screen lists "Space Truck". No input-adapter tests exist, so none added.
- **04**: Snapshot `truckProgress` (0→1 across the window, 0 otherwise, back to 0 the moment a win ends it), recorded in clips and interpolated in the shell. `character-view.ts` leans the freshly animated pose each frame by sin(π × progress), after the run clip and before arm IK: after playtest ("barely noticeable"): 35° spine pitch, 20° twist leading with the right shoulder, and a 20 cm hip drop with two-bone leg IK bending the knees so the feet stay where the run clip planted them. Measured on the model at the peak: hips −20 cm, head −31 cm and 17 cm forward, knees 13 cm forward, feet unmoved. A win eases upright over 0.1 s. Constants at the top of `character-view.ts`. 3 new seam tests.

## Needs you (cannot be verified headlessly)

- The shoulder dip: lean direction, depth, and whether the feet visibly sink (`TRUCK_HIPS_DROP`).

- Tapping or holding Space Trucks once; the cue's position and readability; no Truck cue over the Tackle screen after a lost Truck.

- Truck feel: the 0.4 s window, 0.85 speed, half-speed 0.3 s stumble and 1 s cooldown; whether 50% at equal power is too generous or too stingy (`truckBaseOdds`).

## Open issues and decisions

- Perf numbers measured during 01 were ~2.5× higher than in v2 on both old and new code (machine load, likely battery/power mode). 11-on-11 still averages under 1 ms; the Pancake stress max step reached ~30 ms. Re-measure on mains power before judging.
