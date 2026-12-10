# 05: Catching and the Return loop

**What to build:** The player gets under the kick and catches it. A good approach is a clean catch and the ball is carried; a bad approach or an untouched ball is a Muff that ends the Return with zero Return Yards. When a Return ends, the HUD shows the result and the player presses a key for the next kick.

**Blocked by:** 02

**Status:** ready-for-agent

- [x] Return phases: waiting for kick, ball in flight, carrying, ended; the simulation can start the next Return, resetting bodies and drawing a new kick
- [x] Catch zone in front of the hands computes a Catch Score from ball speed relative to the hands, contact angle, and whether the Returner was moving toward the ball; threshold and weights live in the tuning configuration
- [x] At or above the threshold: Caught event, ball attached to the Returner, catch spot recorded
- [x] Below the threshold, or ball touching the ground first: Muff event, Return ended with zero Return Yards
- [x] Return Yards computed as whole-number downfield distance from the catch spot to the end spot (general mechanism used by later end conditions). Note: `scoring.ts` `returnYards` (nearest yard, halves round downfield) is wired into the Return-ended path but only reachable through the seam once 06/07 add end conditions after a catch; those tickets should test it.
- [ ] HUD shows Return Yards and the end reason, and prompts for the next kick; key/click starts the next Return
- [ ] Ball is visibly held after a clean catch
- [x] Tests: running to the Landing Marker and facing the ball gives Caught; standing still under a fast ball, approaching at a bad angle, or running away gives Muff; ignoring the ball gives Muff; Muff scores zero; next Return resets phase and draws a new kick

Note (implementation): the HUD (`src/shell/hud.ts`, Enter or click for the next kick) and the held ball (the ball body is carried in front of the Returner's chest every step) are built, typecheck and build, but are left unticked until checked in a browser.
