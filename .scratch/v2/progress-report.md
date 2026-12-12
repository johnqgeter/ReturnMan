# ReturnMan v2: orchestration report

Updated after every ticket. Branch: `v2` (from `dev`; local commits only, nothing pushed).

## Status

| # | Ticket | Status | Commit | Tests (total) |
|---|--------|--------|--------|---------------|
| 01 | Fix the Defender's one-step stall | Done | 05d9aea | 81 |
| 02 | Performance harness and F3 overlay | Done | 150a3e4 | 86 + 1 perf |
| 03 | Solid characters, contact by touch | Done | (see git log) | 84 |
| 04 | Big Hit and replay | Not started | | |
| 05 | Loose Ball and Recovery | Not started | | |
| 06 | Kicking Team roster and Lanes | Not started | | |
| 07 | Blockers: formation, drop-back, assignment, Hold | Not started | | |
| 08 | Block outcomes: Hold, Shed, Pancake | Not started | | |

Dependencies:
- 01 and 02 start immediately, in parallel.
- 03 follows 01.
- 04 and 05 follow 03.
- 06 follows 04 and 05.
- 07 follows 06, and 08 follows 07.

Spec: `.scratch/v2/spec.md`. ADRs 0004 (classic kickoff) and 0005 (contact by touch) were written during planning.

## Notes per ticket

- **01**: **Root cause:** Rapier's character controller. Gravity was applied every step, even on the ground, so each move pushed the capsule into the floor. The zero-distance hit sometimes reported a ground normal a hair under length 1. Rapier's slope handling then treated the move as slipping and dropped all horizontal movement for that step. Snap-to-ground added smaller losses and 1–2 cm of jitter. The Returner had the same problem (21 stalls in 25 s of sprinting). **Fix,** for both Defender and Returner: gravity applies only while airborne, and snap-to-ground is removed. Speed tests now check every step, not just the fastest. **Side effect:** running down a slope now makes small hops; the field is flat, so only terrain tests see it.
- **02**: `npm run test:perf` uses a separate Vitest config over `test/perf/`, which `npm test` excludes. **Baseline 1-on-1:** about 3,200 steps, averaging 0.12–0.16 ms per step with a maximum of 1–2 ms, against the 4 ms budget. To add a scenario, call `measureReturns(options)` from `test/support/perf.ts` in a new `test/perf/*.test.ts`. F3 toggles an overlay showing fps, average and maximum frame time, and the average simulation step time.

- **03**: The character controllers now block each other. **Each move applies immediately** (`setTranslation` plus propagating positions to colliders, instead of `setNextKinematic*`), so the next character sees it where it now is; otherwise closing players overlapped by up to 8 cm. Contact counts when capsule surfaces come within 0.1 m. Contact strength uses each character's velocity from *before* the step's moves, because being blocked cuts a step short and was making head-on Tackles read too soft. Capsules settle about 0.72 m apart. The perf test still averages about 0.1 ms per step. **Watch:** the order characters move in now matters, and every move calls the propagate step (22 calls a step at 11 on 11); ticket 08 measures it.

## Needs you (cannot be checked by tests)

- Press F3 in the game and check that the performance overlay shows and updates.

## Open issues and decisions made along the way
