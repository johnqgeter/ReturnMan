# ReturnMan v2: orchestration report

Updated after every ticket. Branch: `v2` (from `dev`; local commits only, nothing pushed).

## Status

| # | Ticket | Status | Commit | Tests (total) |
|---|--------|--------|--------|---------------|
| 01 | Fix the Defender's one-step stall | In progress | | |
| 02 | Performance harness and F3 overlay | In progress | | |
| 03 | Solid characters, contact by touch | Not started | | |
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

## Needs you (cannot be checked by tests)

## Open issues and decisions made along the way
