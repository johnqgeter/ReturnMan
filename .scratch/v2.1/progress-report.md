# v2.1 progress report: Truck and hit power

Branch `v2.1` (from `v2`). Nothing pushed. Spec: `.scratch/v2.1/spec.md`.

| # | Ticket | Status | Commit | Tests |
|---|---|---|---|---|
| 01 | Hit power and Returner Ratings | Done | (see git log) | 135 |
| 02 | The Truck contest | In progress | | |
| 03 | Truck in the shell | Not started | | |

## Notes per ticket

- **01**: Defenders have hit power (0.7 × strength + 0.3 × speed, weights in tuning), derived from their Ratings so seeds and kicks are unchanged. Contact strength is closing speed × hit power; it decides Bump, Tackle, Big Hit and the wrap-up, and is what events report. Because the ragdoll impulse uses that strength, harder hitters also knock the Returner further (kept: it fits "hit power"). The Returner has fixed `returnerRatings` (1/1): speed scales run, sprint, backpedal and strafe (not Juke distance); his Truck power is ready for 02. ADR 0005 amended. New tests: `hit-power.test.ts`, `returner-ratings.test.ts`; no existing test changed. **Also:** the test timeout is raised to 30 s (`vite.config.ts`): the machine was running ~2.5× slower during this ticket (identical on the previous commit), and the kick tests, already ~4 s, timed out at the 5 s default.

## Needs you (cannot be verified headlessly)

## Open issues and decisions

- Perf numbers measured during 01 were ~2.5× higher than in v2 on both old and new code (machine load, likely battery/power mode). 11-on-11 still averages under 1 ms; the Pancake stress max step reached ~30 ms. Re-measure on mains power before judging.
